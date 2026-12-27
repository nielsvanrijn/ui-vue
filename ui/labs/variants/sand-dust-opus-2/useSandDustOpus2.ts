import type { MaybeRefOrGetter, Ref } from 'vue'
import { noise, prime, rand, smooth, snapshot, useSandStage, type Act, type Body, type Engine, type Frame, type Rgb, type SandOptions } from './stage'

export type { SandBurst, SandOptions, SandOrigin, SandPreset } from './stage'

const MAX_GRAINS = 14000
/** Tallest layer of loose sand on one column, in grains */
const DEEP = 150
const AIR = 7
/** Slope at which dry sand comes to rest */
const REST = 0.62
/** Life in seconds of grains that always land on whatever is below them */
const LANDS = 6

const HASH = new Float32Array(8192)
for (let i = 0; i < HASH.length; i++) HASH[i] = Math.random()

/** What still stands of an element, per column of 1px, over sand in its own colours */
interface Castle {
  body: Body
  back: boolean
  clock: number
  length: number
  cols: number
  rows: number
  /** Height that stands, and height up to which it is still whole rather than sand */
  stand: Float32Array
  crisp: Float32Array
  /** Height of the intact outline */
  full: Float32Array
  /** How big a slab has to come loose before it falls */
  slab: Float32Array
  uneven: Float32Array
  /** Packed colour of every grain; 0 where the element is transparent */
  sand: Uint32Array
  cx: number
  far: number
  keep: number
  rest: number
}

/** Loose sand on the ground and on top of elements: a stack of coloured grains per column */
interface Bed {
  n: number
  floor: number
  count: Int16Array
  grain: Uint32Array
  /** Height of what the sand lies on: 0 on the ground */
  under: Float32Array
  flow: Float32Array
  total: number
}

interface Flying {
  n: number
  x: Float32Array
  y: Float32Array
  vx: Float32Array
  vy: Float32Array
  age: Float32Array
  life: Float32Array
  seed: Float32Array
  rgb: Uint32Array
  /** 1: falls and lands, 0: dust on the wind */
  heavy: Uint8Array
  keep: Float32Array
}

const pack = (r: number, g: number, b: number) => ((255 << 24) | ((b > 255 ? 255 : b) << 16) | ((g > 255 ? 255 : g) << 8) | (r > 255 ? 255 : r)) >>> 0

function flyingSand(): Flying {
  const f = () => new Float32Array(MAX_GRAINS)
  return { n: 0, x: f(), y: f(), vx: f(), vy: f(), age: f(), life: f(), seed: f(), rgb: new Uint32Array(MAX_GRAINS), heavy: new Uint8Array(MAX_GRAINS), keep: f() }
}

function build(body: Body, gone: boolean): Castle {
  const cols = Math.max(1, Math.round(body.w))
  const rows = Math.max(1, Math.round(body.h))
  const img = snapshot(body.el, 1)
  const data = img.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, img.width, img.height).data
  const { page, sand: tone, own } = body.ink
  const mid = ((img.height >> 1) * img.width + Math.min(8, img.width - 1)) * 4
  const c: Castle = {
    body, back: gone, clock: 0, length: 1, cols, rows, cx: 0, far: 0, keep: 0, rest: 0,
    stand: new Float32Array(cols), crisp: new Float32Array(cols), full: new Float32Array(cols), slab: new Float32Array(cols), uneven: new Float32Array(cols), sand: new Uint32Array(cols * rows),
  }
  const seed = Math.random() * 90
  for (let x = 0; x < cols; x++) {
    const d = Math.min(x + 0.5, cols - x - 0.5)
    c.full[x] = rows - (d < body.r ? body.r - Math.sqrt(body.r ** 2 - (body.r - d) ** 2) : 0)
    c.stand[x] = c.crisp[x] = gone ? 0 : c.full[x]!
    c.slab[x] = rows * (0.07 + 0.16 * (noise(Math.floor(x / 19 + noise(x * 0.05, 3)) * 7.7, seed) * 0.5 + 0.5))
    c.uneven[x] = noise(x * 0.028, seed) * 0.09 + noise(x * 0.13, seed + 9) * 0.03
  }
  for (let i = 0; i < cols * rows; i++) {
    const x = i % cols
    const y = i / cols | 0
    const k = (Math.min(img.height - 1, y) * img.width + Math.min(img.width - 1, x)) * 4
    const a = data[k + 3]! / 255
    if (a < 0.08) continue
    const apart = (Math.abs(data[k]! - data[mid]!) + Math.abs(data[k + 1]! - data[mid + 1]!) + Math.abs(data[k + 2]! - data[mid + 2]!)) * a
    const m = !own ? 0.95 : apart > 70 ? 0.3 * Math.random() : 0.62 + 0.36 * Math.random()
    const l = 0.74 + 0.4 * Math.random()
    const at = (v: number, p: number, s: number) => (p + (v - p) * a) * (1 - m) + s * l * m
    c.sand[i] = pack(at(data[k]!, page.r, tone.r), at(data[k + 1]!, page.g, tone.g), at(data[k + 2]!, page.b, tone.b))
  }
  return c
}

function createCastle(): Engine {
  const castles = new Map<HTMLElement, Castle>()
  let bed: Bed | undefined
  let fly: Flying | undefined
  let image: ImageData | undefined
  let px = new Uint32Array(0)
  let sheet: HTMLCanvasElement | undefined
  let haze: HTMLCanvasElement | undefined
  let hazeImg: ImageData | undefined
  let dens = new Float32Array(0)
  let gw = 0
  let gh = 0
  let cw = 0
  let ch = 0
  let scale = 2
  let view = { l: 0, t: 0, r: 0, b: 0 }
  let tone: Rgb = { r: 214, g: 180, b: 122 }
  let dark = true
  let spill = 0
  /** Seconds since the last gust left sand lying about */
  let lull = 0
  let strip = 0

  function prepare(f: Frame, body?: Body) {
    scale = f.dpr
    view = f.view
    cw = f.canvas.width
    ch = f.canvas.height
    if (!image || image.width !== cw || image.height !== ch) {
      image = new ImageData(cw, ch)
      px = new Uint32Array(image.data.buffer)
      sheet ??= document.createElement('canvas')
      sheet.width = cw
      sheet.height = ch
    }
    else px.fill(0)
    const w = Math.ceil(f.w / AIR)
    const h = Math.ceil(f.h / AIR)
    if (gw !== w || gh !== h) {
      gw = w
      gh = h
      dens = new Float32Array(w * h)
      haze ??= document.createElement('canvas')
      haze.width = w
      haze.height = h
      hazeImg = new ImageData(w, h)
    }
    else dens.fill(0)
    const n = Math.ceil(f.w)
    if (!bed || bed.n !== n) bed = { n, floor: 0, count: new Int16Array(n), grain: new Uint32Array(n * DEEP), under: new Float32Array(n), flow: new Float32Array(n), total: 0 }
    if (body) bed.floor = body.y + body.h
    // The sand lies on whatever stands: the ground, or the top edge of an element
    bed.under.fill(0)
    if (body && !castles.size) ledge(body, x => outlineTop(body, x))
    for (const c of castles.values()) ledge(c.body, x => c.stand[x]!)
  }

  function ledge(b: Body, height: (x: number) => number) {
    const from = Math.round(b.x)
    const cols = Math.round(b.w)
    for (let x = 0; x < cols; x++) if (from + x >= 0 && from + x < bed!.n) bed!.under[from + x] = height(x)
  }

  function outlineTop(b: Body, x: number) {
    const d = Math.min(x + 0.5, b.w - x - 0.5)
    return b.h - (d < b.r ? b.r - Math.sqrt(Math.max(0, b.r ** 2 - (b.r - d) ** 2)) : 0)
  }

  const surface = (i: number) => bed!.under[i]! + bed!.count[i]!

  const room = (x: number, y: number) => {
    const d = Math.min(x - view.l, view.r - x, y - view.t, view.b - y)
    return d <= 0 ? 0 : d >= 30 ? 1 : d / 30
  }

  const loose = (l = rand(0.72, 1.14)) => pack(tone.r * l, tone.g * l, tone.b * l)

  function throwGrain(x: number, y: number, vx: number, vy: number, rgb: number, heavy: 0 | 1, life: number, keep = 0) {
    const f = fly ??= flyingSand()
    if (f.n >= MAX_GRAINS) return
    const i = f.n++
    f.x[i] = x
    f.y[i] = y
    f.vx[i] = vx
    f.vy[i] = vy
    f.age[i] = 0
    f.life[i] = life
    f.seed[i] = Math.random()
    f.rgb[i] = rgb
    f.heavy[i] = heavy
    f.keep[i] = keep
  }

  function lay(i: number, rgb: number) {
    const b = bed!
    if (i < 0 || i >= b.n || b.count[i]! >= DEEP - 1) return
    b.grain[i * DEEP + b.count[i]!] = rgb
    b.count[i] = b.count[i]! + 1
    b.flow[i] = 1
  }

  /** Every pass lets one grain per column roll to its lower neighbour where the slope is too steep; off a ledge it falls */
  function settle(passes: number, gentle: number, reach: (i: number) => boolean) {
    const b = bed!
    for (let pass = 0; pass < passes; pass++) {
      const left = (pass & 1) === 0
      for (let k = 3; k < b.n - 3; k++) {
        const i = left ? k : b.n - 1 - k
        const c = b.count[i]!
        if (!c) continue
        const on = b.under[i]! > 0
        const side = Math.random() < 0.5 ? 1 : -1
        for (const d of [side, -side]) {
          const drop = surface(i) - surface(i + d)
          // On a gentle slope a single grain has to be able to stay put
          const span = on ? 8 : 3
          const slope = (surface(i) - surface(Math.max(0, Math.min(b.n - 1, i + span * d)))) / span
          const lim = (on ? gentle * rand(0.75, 1.3) : REST) * (1 + 0.22 * noise(i * 0.09, 5)) * (b.flow[i]! > 0.3 ? 0.9 : 1.15)
          if (drop < 1 || (slope <= lim && drop < 4)) continue
          const rgb = b.grain[i * DEEP + c - 1]!
          b.count[i] = c - 1
          b.flow[i] = 1
          if (!reach(i + d)) break
          if (drop > 7) throwGrain(i + d + rand(0, 1), b.floor - surface(i), d * rand(14, 46), rand(-12, 20), rgb, 1, LANDS, 1)
          else lay(i + d, rgb)
          break
        }
      }
    }
  }

  /** The wind takes sand off the top, most where it stands out */
  function sweep(amount: number) {
    const b = bed!
    let left = amount
    for (let tries = 0; left > 0 && tries < amount * 14 + 500; tries++) {
      const i = Math.random() * b.n | 0
      const c = b.count[i]!
      if (!c) continue
      const lee = b.count[Math.min(b.n - 1, i + 6)]!
      if (Math.random() > 0.35 + (c - lee) * 0.06 + c * 0.01) continue
      const bite = Math.min(c, 1 + Math.random() * 3 | 0)
      for (let k = 0; k < bite; k++) {
        b.count[i] = b.count[i]! - 1
        throwGrain(i + Math.random(), b.floor - surface(i) - 1, rand(40, 200), rand(-250, -20), b.grain[i * DEEP + b.count[i]!]!, 0, rand(0.45, 1.5))
      }
      left -= bite
    }
  }

  function crumble(c: Castle, dt: number) {
    c.clock += dt
    const { cols, rows, body } = c
    const p = smooth(0, 1, (c.clock - 0.1) / c.length) * 1.12
    const lean = 6 - 5.3 * smooth(0, 0.62, p)
    const dry = smooth(0, 0.35, c.clock)
    let standing = 0
    const calm = Math.max(0, 1 - p / 0.72)
    for (let x = 0; x < cols; x++) {
      const q = Math.max(0, 1 - p - c.uneven[x]! * smooth(0, 0.2, p))
      const goal = q * q ** 0.35 * (rows + lean * c.far) - lean * Math.abs(x - c.cx)
      const now = c.stand[x]!
      if (now > 0 && goal < now && (now - goal > c.slab[x]! * calm + 1 || goal <= 0)) {
        const to = Math.max(0, goal)
        const side = x < c.cx ? -1 : 1
        // A slab keeps together at first: its grains leave at one speed and only spread as they fall
        const push = side * (18 + 70 * noise(x * 0.06, c.clock * 2) ** 2)
        for (let y = Math.floor(to); y < now; y++) {
          const rgb = c.sand[Math.min(rows - 1, rows - 1 - y < 0 ? 0 : rows - 1 - y) * cols + x]!
          if (!rgb) continue
          const luck = Math.random()
          if (luck < c.keep) throwGrain(body.x + x, bed!.floor - y, push + rand(-7, 7), rand(-6, 22), rgb, 1, 5, 1)
          else if (luck < c.keep + 0.3) throwGrain(body.x + x, bed!.floor - y, push * 1.5 + rand(-14, 14), rand(-20, 30), rgb, 1, rand(0.35, 0.9))
          else if (luck < c.keep + 0.42) throwGrain(body.x + x, bed!.floor - y, push * 0.6 + rand(-30, 30), rand(10, 190), rgb, 0, rand(0.3, 0.95))
        }
        c.stand[x] = to
      }
      c.crisp[x] = Math.min(c.crisp[x]!, c.stand[x]! - 2 - dry * (7 + 90 * c.uneven[x]! + 14 * noise(x * 0.045, c.far) + 80 * p * p))
      standing += c.stand[x]!
    }
    if (!standing) c.rest += dt
  }

  function refill(c: Castle, dt: number) {
    c.clock += dt
    const { cols, rows, body } = c
    const t = c.clock - 0.2
    const p = Math.max(0, Math.min(1, t / c.length))
    // The pour sweeps from side to side while the level rises, like filling a mould
    const swing = (at: number) => cols * (0.5 + 0.4 * Math.sin(at * 5.2 - 1) * (1 - p * 0.4))
    const nozzle = swing(c.clock)
    // The sand lands where the pour was a moment ago
    const land = swing(c.clock - 0.34 * (1 - 0.6 * p))
    const level = p * (rows + cols * 0.3)
    let whole = true
    for (let x = 0; x < cols; x++) {
      const goal = Math.min(c.full[x]!, level - Math.sqrt((x - land) ** 2 + 90) * 0.42 + c.uneven[x]! * 90 * (1 - p))
      if (goal > c.stand[x]!) c.stand[x] = Math.min(goal, c.stand[x]! + dt * rows * 2.6)
      if (p >= 1) c.stand[x] = Math.min(c.full[x]!, c.stand[x]! + dt * rows * 3)
      c.crisp[x] = Math.min(c.full[x]! + 40, c.crisp[x]! + dt * (c.crisp[x]! < c.stand[x]! - 26 || p >= 1 ? rows * 1.7 : 20))
      if (c.crisp[x]! < c.full[x]! + 34) whole = false
    }
    if (p < 0.97) {
      const n = Math.min(260, dt * (2600 + cols * 26))
      const top = Math.max(view.t + 2, body.y - 84)
      for (let k = 0; k < n; k++) {
        const x = Math.max(0, Math.min(cols - 1, nozzle + (Math.random() + Math.random() + Math.random() - 1.5) * 17))
        const at = Math.random() * rows * 0.98 | 0
        const rgb = Math.random() < 0.55 ? loose() : c.sand[at * cols + (x | 0)] || loose()
        throwGrain(body.x + x, top + rand(0, 14), rand(-9, 9), rand(190, 300), rgb, 1, 3)
      }
      // Sand that has just landed runs off to both sides over the surface
      for (let k = 0; k < n * 0.6; k++) {
        const x = Math.max(2, Math.min(cols - 3, land + rand(-1, 1) * cols * 0.4))
        const s = c.stand[x | 0]!
        if (s > 1 && s < c.full[x | 0]!) throwGrain(body.x + x, bed!.floor - s - rand(1, 3), Math.sign(x - land) * rand(40, 130), rand(-30, 0), loose(), 1, rand(0.15, 0.4))
      }
    }
    return whole
  }

  function clip(c: Castle) {
    const { cols, rows, stand, full } = c
    let path = `M-6 ${rows + 6}V${(rows - stand[0]! - (stand[0]! >= full[0]! ? 6 : 0)).toFixed(1)}`
    let last = -99
    for (let x = 0; x < cols; x++) {
      const whole = stand[x]! >= full[x]!
      const y = whole ? -6 : rows - stand[x]! + HASH[x & 8191]! * 2
      if (Math.abs(y - last) > 0.4) path += `H${x}V${y.toFixed(1)}`
      last = y
    }
    path += `H${cols + 6}V${rows + 6}z`
    c.body.veil.clip(path)
  }

  function stepFlying(dt: number, time: number) {
    const f = fly
    if (!f) return
    const b = bed!
    for (let i = f.n - 1; i >= 0; i--) {
      const age = f.age[i] = f.age[i]! + dt
      const seed = f.seed[i]!
      let x = f.x[i]!
      let y = f.y[i]!
      let done = age > f.life[i]!
      let alpha = room(x, y)
      if (f.heavy[i]) {
        f.vy[i] = Math.min(760, f.vy[i]! + 980 * dt)
        const was = y
        x += f.vx[i]! * dt
        y += f.vy[i]! * dt
        const col = x | 0
        alpha *= 1 - smooth(f.life[i]! * 0.7, f.life[i]!, age)
        if (col > 2 && col < b.n - 3) {
          const top = b.floor - surface(col)
          // What is thrown up in front of a standing element only lands once it comes down on top of it
          const solid = !b.under[col] || f.life[i] === LANDS || castles.size > 0 || was <= top + 10 + Math.abs(f.vx[i]!) * dt * 2
          if (f.vy[i]! > 0 && y >= top && solid) {
            const fall = (surface(col - 3) - surface(col + 3)) / 6
            const hit = f.vy[i]!
            if (hit > 170 && seed < 0.3 && f.life[i]! > 0.3) {
              // Impact throws a few grains back up
              y = top - 1
              f.vx[i] = f.vx[i]! * 0.4 + rand(-60, 60) + fall * 50
              f.vy[i] = -hit * rand(0.1, 0.32)
              f.seed[i] = 0.31 + seed
              if (seed < 0.05) throwGrain(x, top - 2, rand(-30, 40), rand(-60, -15), f.rgb[i]!, 0, rand(0.4, 1.1))
            }
            else if (Math.abs(fall) > 0.35) {
              // Rolls on down the slope
              y = top - 0.6
              const run = Math.max(-170, Math.min(170, f.vx[i]! + fall * 620 * dt))
              f.vx[i] = run * (1 - dt * 1.4)
              f.vy[i] = Math.max(0, fall * run * 0.7)
            }
            else if (f.keep[i] || Math.abs(f.vx[i]!) < 22) {
              if (f.keep[i]) lay(col, f.rgb[i]!)
              done = true
            }
            else {
              y = top - 0.6
              f.vx[i] = f.vx[i]! * (1 - dt * 7)
              f.vy[i] = 0
            }
          }
        }
        if (y > b.floor) done = true
      }
      else {
        const k = 1 - Math.exp(-dt * (2 + 9 * seed))
        const gust = strip * 230 + 26
        const wx = gust * (1 + 0.6 * noise(x * 0.012 - time * 1.6, y * 0.03))
        const wy = -gust * 0.26 + gust * 0.95 * noise(x * 0.016 - time * 2.1 + 20, y * 0.024 + time * 0.4) + gust * 0.5 * noise(x * 0.05 - time * 4, y * 0.07)
        f.vx[i] = f.vx[i]! + (wx - f.vx[i]!) * k
        f.vy[i] = f.vy[i]! + (wy - f.vy[i]!) * k + (1 - seed) * 70 * dt
        x += f.vx[i]! * dt
        y += f.vy[i]! * dt
        alpha *= 1 - smooth(f.life[i]! * 0.4, f.life[i]!, age)
        if (y > b.floor - 1) {
          y = b.floor - 1
          f.vy[i] = -Math.abs(f.vy[i]!) * 0.4
        }
      }
      f.x[i] = x
      f.y[i] = y
      if (done || (alpha <= 0 && (age > 0.3 || y > view.b))) {
        const e = --f.n
        for (const key of ['x', 'y', 'vx', 'vy', 'age', 'life', 'seed', 'rgb', 'heavy', 'keep'] as const) f[key][i] = f[key][e]!
        continue
      }
      const gx = x / AIR | 0
      const gy = y / AIR | 0
      if (gx >= 0 && gy >= 0 && gx < gw && gy < gh) dens[gy * gw + gx] = dens[gy * gw + gx]! + alpha * (f.heavy[i] ? 0.5 : 1.3)
      const glint = Math.sin(seed * 400 + age * (8 + seed * 18))
      plot(x, y, f.rgb[i]!, (dark ? 0.92 + 0.14 * glint : 0.98 + 0.06 * glint) * (glint > 0.97 ? 1.5 : 1), alpha, f.vx[i]!, f.vy[i]!)
    }
  }

  function tint(rgb: number, l: number, a: number) {
    const r = (rgb & 255) * l
    const g = (rgb >> 8 & 255) * l
    const b = (rgb >> 16 & 255) * l
    return ((a << 24) | ((b > 255 ? 255 : b) << 16) | ((g > 255 ? 255 : g) << 8) | (r > 255 ? 255 : r)) >>> 0
  }

  function plot(x: number, y: number, rgb: number, light: number, alpha: number, vx: number, vy: number) {
    const reach = Math.hypot(vx, vy) * 0.009 * scale
    const steps = reach < 1.6 ? 1 : Math.min(7, reach + 0.5 | 0)
    const a = Math.min(1, alpha * (steps === 1 ? 1 : 1.25 / (1 + 0.22 * steps))) * 255 | 0
    if (a < 6) return
    let fx = x * scale
    let fy = y * scale
    const dx = steps > 1 ? vx * 0.009 * scale / steps : 0
    const dy = steps > 1 ? vy * 0.009 * scale / steps : 0
    const hi = tint(rgb, light * (dark ? 1.22 : 1.12), a)
    const md = tint(rgb, light, a)
    const lo = tint(rgb, light * (dark ? 0.62 : 0.8), a)
    for (let s = 0; s < steps; s++, fx -= dx, fy -= dy) {
      const ix = fx | 0
      const iy = fy | 0
      if (ix < 0 || iy < 0 || ix >= cw - 2 || iy >= ch - 2) continue
      const at = iy * cw + ix
      if (scale < 1.5) {
        if ((px[at]! >>> 24) <= a) px[at] = md
        continue
      }
      if ((px[at]! >>> 24) <= a) px[at] = hi
      if ((px[at + 1]! >>> 24) <= a) px[at + 1] = md
      if ((px[at + cw]! >>> 24) <= a) px[at + cw] = md
      if ((px[at + cw + 1]! >>> 24) <= a) px[at + cw + 1] = lo
    }
  }

  /** A resting grain fills its whole cell, so packed sand has no gaps */
  function cell(x: number, y: number, rgb: number, light: number, a: number) {
    const s = scale
    const x0 = Math.round(x * s)
    const y0 = Math.round(y * s)
    const x1 = Math.round((x + 1) * s)
    const y1 = Math.round((y + 1) * s)
    if (x0 < 0 || y0 < 0 || x1 > cw || y1 > ch) return
    const hi = tint(rgb, light * 1.1, a)
    const lo = tint(rgb, light * (dark ? 0.8 : 0.9), a)
    for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) px[v * cw + u] = u === x0 && v === y0 ? hi : v === y1 - 1 && u === x1 - 1 ? lo : tint(rgb, light, a)
  }

  function drawBed() {
    const b = bed!
    b.total = 0
    for (let i = 4; i < b.n - 4; i++) {
      const c = b.count[i]!
      b.flow[i] = b.flow[i]! * 0.88
      if (!c) continue
      b.total += c
      const slope = ((surface(i + 4) - surface(i - 4)) / 8 + (surface(Math.min(b.n - 1, i + 9)) - surface(Math.max(0, i - 9))) / 18) / 2
      const face = (dark ? 0.88 : 0.96) + Math.max(-0.7, Math.min(0.7, slope)) * (dark ? 0.32 : 0.2)
      const base = b.floor - b.under[i]!
      const a = 255 * room(i, base - 30) | 0
      if (a < 6) continue
      for (let k = 0; k < c; k++) {
        const deep = c - 1 - k
        cell(i, base - k - 1, b.grain[i * DEEP + k]!, face * (0.76 + 0.3 * Math.exp(-deep * 0.22) + 0.06 * Math.exp(-deep * 0.02)), a)
      }
    }
  }

  /** Turns the standing part to sand from its surface down */
  function drawSkin(c: Castle) {
    const { cols, rows, body, stand, crisp, sand } = c
    for (let x = 0; x < cols; x++) {
      const s = stand[x]!
      if (s <= 0) continue
      const slope = (stand[Math.min(cols - 1, x + 5)]! - stand[Math.max(0, x - 5)]!) / 10
      const face = 1 + Math.max(-1, Math.min(1, slope)) * (dark ? 0.2 : 0.1)
      const start = Math.max(0, Math.round(rows - s))
      const end = Math.min(rows, Math.ceil(rows - crisp[x]!) + 34)
      for (let y = start; y < end; y++) {
        const into = crisp[x]! - (rows - y)
        const h = HASH[(x * 131 + y * 7919) & 8191]!
        if (into > 0 && h > Math.exp(-into * 0.11)) continue
        const rgb = sand[y * cols + x]!
        if (!rgb) continue
        const deep = y - start
        cell(body.x + x, bed!.floor - rows + y, rgb, face * (0.86 + 0.24 * Math.exp(-deep * 0.18)), 255)
      }
    }
  }

  function drawHaze(ctx: CanvasRenderingContext2D, f: Frame) {
    const out = hazeImg!.data
    let any = 0
    for (let i = 0; i < gw * gh; i++) {
      const x = i % gw
      const near = dens[i]! * 0.4 + (x ? dens[i - 1]! : 0) * 0.15 + (x < gw - 1 ? dens[i + 1]! : 0) * 0.15 + (i >= gw ? dens[i - gw]! : 0) * 0.15 + (i < gw * (gh - 1) ? dens[i + gw]! : 0) * 0.15
      any = Math.max(any, near)
      out[i * 4] = tone.r
      out[i * 4 + 1] = tone.g
      out[i * 4 + 2] = tone.b
      out[i * 4 + 3] = 255 * (1 - Math.exp(-near * 0.03)) * (dark ? 0.4 : 0.38)
    }
    if (any < 0.2) return
    haze!.getContext('2d')!.putImageData(hazeImg!, 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(haze!, 0, 0, gw * AIR * f.dpr, gh * AIR * f.dpr)
  }

  /** A trickle from above lands on the top edge, spills over and banks up against the sides */
  function pourOn(body: Body, level: number, dt: number, time: number) {
    spill += dt * (130 + 900 * level) * (0.85 + 0.3 * noise(time * 4, 7))
    const x = body.x + body.w / 2 + 5 * noise(time * 0.7, 2)
    const top = Math.max(view.t + 2, body.y - 60)
    // A heap that reaches up to the spout chokes it until it has slid off
    if (surface(x | 0) > body.h + 36) spill = 0
    while (spill > 1) {
      spill--
      throwGrain(x + (Math.random() + Math.random() - 1) * (1.4 + 3 * level), top + rand(0, 8), rand(-5, 5), rand(60, 110), loose(), 1, LANDS, 1)
    }
  }

  let subject: Body | undefined

  return {
    dissolve(body: Body, act: Act) {
      prime(body.el)
      subject = body
      let c = castles.get(body.el)
      if (!c) castles.set(body.el, c = build(body, false))
      c.back = false
      c.clock = c.rest = 0
      c.length = (1.15 + Math.min(0.8, body.w / 520)) / (0.7 + 0.3 * act.power)
      // It holds out longest away from the press
      c.cx = body.w / 2 + (body.w / 2 - act.x) * 0.45
      c.far = Math.max(c.cx, body.w - c.cx)
      c.keep = Math.min(0.4, 0.05 + 2600 / (body.w * body.h)) * act.power
    },
    restore(body: Body) {
      subject = body
      let c = castles.get(body.el)
      if (!c) castles.set(body.el, c = build(body, true))
      c.back = true
      c.clock = c.rest = 0
      c.length = 1.15 + Math.min(0.7, body.w / 520)
      for (let x = 0; x < c.cols; x++) c.crisp[x] = Math.min(c.crisp[x]!, c.stand[x]!)
    },
    gust(body: Body, act: Act) {
      subject ??= body
      tone = body.ink.sand
      lull = 0.75
      const { power } = act
      const x = body.x + act.x
      const y = body.y + act.y
      // The press kicks sand up in a crown; it rains back and rolls off the top edge
      for (let i = 0; i < 1700 * power; i++) {
        const out = rand(-1, 1)
        const v = rand(120, 370) * Math.sqrt(power) * (1 - 0.3 * Math.abs(out))
        throwGrain(x + out * 12, y - rand(0, 5), out * v * 0.62 + rand(-16, 16), -v * rand(0.7, 1), loose(), 1, rand(1.2, 2.6), Math.random() < 0.4 ? 1 : 0)
      }
      for (let i = 0; i < 900 * power; i++) throwGrain(x + rand(-10, 10), y + rand(-8, 5), rand(-200, 240), rand(-260, -10), loose(), 0, rand(0.3, 1.2))
    },
    draw(f, pour) {
      const { dt, time } = f
      const body = subject ?? pour?.body
      if (!pour && !body) return false
      prepare(f, pour?.body ?? body)
      const ink = (pour?.body ?? body)!.ink
      tone = ink.sand
      dark = ink.dark

      let blowing = false
      for (const [el, c] of castles) {
        if (c.back) {
          if (refill(c, dt)) {
            c.body.veil.show()
            c.body.state = 'solid'
            castles.delete(el)
            continue
          }
          clip(c)
          if (bed!.total) blowing = true
        }
        else {
          crumble(c, dt)
          if (c.rest) {
            if (c.body.state === 'leaving') c.body.veil.hide()
            if (c.rest > 0.32) blowing = true
          }
          else clip(c)
        }
      }
      const level = pour?.level ?? 0
      if (level) pourOn(pour!.body, level, dt, time)
      else if (!castles.size) {
        lull -= dt
        blowing = lull <= 0
      }
      strip += ((blowing ? 1 : 0) - strip) * (1 - Math.exp(-dt * 6))
      if (blowing) sweep((220 + bed!.total * 3.4) * dt * strip * 1.6)
      const width = 26 + 52 * level
      const at = pour?.body
      settle(level > 0.5 ? 7 : 4, level ? 0.12 + 0.16 * level : REST, i => !level || !at || (i > at.x - width && i < at.x + at.w + width))

      stepFlying(dt, time)
      drawBed()
      for (const c of castles.values()) drawSkin(c)
      let busy = !!fly?.n || bed!.total > 0
      for (const [el, c] of castles) {
        if (!c.back && c.rest > 0.5 && !busy) {
          c.body.state = 'gone'
          castles.delete(el)
        }
        else busy = true
      }

      const ctx = f.canvas.getContext('2d')
      if (!ctx) return false
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, cw, ch)
      drawHaze(ctx, f)
      sheet!.getContext('2d')!.putImageData(image!, 0, 0)
      ctx.drawImage(sheet!, 0, 0)
      return busy
    },
    clear() {
      castles.clear()
      bed = fly = image = sheet = haze = hazeImg = subject = undefined
      px = new Uint32Array(0)
      dens = new Float32Array(0)
      gw = gh = 0
      strip = spill = lull = 0
    },
  }
}

/** Sand under gravity: grain by grain stacking and toppling, so walls slump, slopes avalanche and heaps show their layers */
export function useSandDustOpus2(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<SandOptions> = {},
) {
  return useSandStage(canvas, target, options, createCastle())
}

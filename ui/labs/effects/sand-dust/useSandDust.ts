import type { MaybeRefOrGetter, Ref } from 'vue'
import { FALL, noise, prime, rand, smooth, snapshot, TAU, useSandStage, type Act, type Body, type Engine, type Frame, type Pour, type Rgb, type SandOptions } from './stage'
import { Wind } from './wind'

export type { SandBurst, SandOptions, SandOrigin, SandPreset } from './stage'

const MAX_GRAINS = 44000
const MAX_CELLS = 18000
const MAX_LOOSE = 7000
const AIR = 7

/** Home: still part of the element. Settled: back in place, waiting for the rest of its cell */
const HOME = 0
const FLYING = 1
const LOST = 2
const HOMING = 3
const SETTLED = 4

/** One element ground into grains, with a grid of cells that decides which part of it still stands */
interface Crumbs {
  body: Body
  clock: number
  back: boolean
  cell: number
  cols: number
  rows: number
  /** Place of each cell in the order of crumbling, 0–1 */
  rank: Float32Array
  /** Moment on the clock at which a cell lets go, or is whole again */
  due: Float32Array
  solid: Uint8Array
  standing: number
  n: number
  home: Uint16Array
  hx: Float32Array
  hy: Float32Array
  x: Float32Array
  y: Float32Array
  vx: Float32Array
  vy: Float32Array
  rgb: Uint8Array
  /** How far the grain takes on the colour of sand once it is loose */
  tint: Float32Array
  seed: Float32Array
  age: Float32Array
  arrive: Float32Array
  state: Uint8Array
  sweep: number
  /** Cells changed that the element's clip path does not show yet */
  stale: boolean
  /** Offset in the noise that folds the returning sand into sheets */
  fold: number
}

/** Sand that belongs to no element: puffs, the trickle and what the wind takes off the pile */
interface Loose {
  n: number
  x: Float32Array
  y: Float32Array
  vx: Float32Array
  vy: Float32Array
  age: Float32Array
  life: Float32Array
  seed: Float32Array
  /** 1 while falling towards the pile */
  heavy: Uint8Array
}

interface Pile {
  h: Float32Array
  flow: Float32Array
  volume: number
  spill: number
  floor: number
  /** How far below the element the floor lies */
  fall: number
  ending: boolean
}

function looseSand(): Loose {
  const f = () => new Float32Array(MAX_LOOSE)
  return { n: 0, x: f(), y: f(), vx: f(), vy: f(), age: f(), life: f(), seed: f(), heavy: new Uint8Array(MAX_LOOSE) }
}

function crumble(body: Body, act: Act, gone: boolean): Crumbs {
  const { w, h } = body
  const cell = Math.max(2, Math.sqrt(w * h / MAX_CELLS))
  const cols = Math.ceil(w / cell)
  const rows = Math.ceil(h / cell)
  const count = cols * rows
  const rank = new Float32Array(count)
  const far = Math.hypot(w, h)
  const seed = Math.random() * 90
  let lo = Infinity
  let hi = -Infinity
  for (let y = 0, i = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++, i++) {
      const px = (x + 0.5) * cell
      const py = (y + 0.5) * cell
      // The press and the lee side go first; patches of noise fray the front
      const patch = noise(px * 0.022 + seed, py * 0.026) * 0.5 + noise(px * 0.07, py * 0.07 + seed) * 0.28 + noise(px * 0.21 + seed, py * 0.21) * 0.16
      const s = 0.62 * (1 - px / w) + 0.6 * Math.hypot(px - act.x, py - act.y) / far + 0.12 * py / h + 0.34 * patch + 0.07 * Math.random()
      rank[i] = s
      lo = Math.min(lo, s)
      hi = Math.max(hi, s)
    }
  }
  for (let i = 0; i < count; i++) rank[i] = (rank[i]! - lo) / (hi - lo || 1)

  const scale = 2
  const img = snapshot(body.el, scale)
  const data = img.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, img.width, img.height).data
  const gap = Math.max(1.05, Math.sqrt(w * h / MAX_GRAINS))
  const gx = Math.floor(w / gap)
  const gy = Math.floor(h / gap)
  const cap = gx * gy
  const f = () => new Float32Array(cap)
  const c: Crumbs = {
    body, clock: 0, back: gone, cell, cols, rows, rank, due: new Float32Array(count), solid: new Uint8Array(count).fill(gone ? 0 : 1), standing: gone ? 0 : count,
    n: 0, home: new Uint16Array(cap), hx: f(), hy: f(), x: f(), y: f(), vx: f(), vy: f(), rgb: new Uint8Array(cap * 3), tint: f(), seed: f(), age: f(), arrive: f(), state: new Uint8Array(cap), sweep: 0, stale: false, fold: seed,
  }
  const { page } = body.ink
  // The commonest colour is the element's ground; what stands out from it keeps more of its own colour
  const mid = (img.height >> 1) * img.width * 4 + 4 * Math.min(img.width - 1, Math.round(8 * scale))
  const ground = [data[mid]!, data[mid + 1]!, data[mid + 2]!]
  let n = 0
  for (let j = 0; j < gy; j++) {
    for (let i = 0; i < gx; i++) {
      const x = (i + Math.random()) * w / gx
      const y = (j + Math.random()) * h / gy
      const k = (Math.min(img.height - 1, y * scale | 0) * img.width + Math.min(img.width - 1, x * scale | 0)) * 4
      const a = data[k + 3]! / 255
      if (a < 0.08) continue
      c.home[n] = Math.min(rows - 1, y / cell | 0) * cols + Math.min(cols - 1, x / cell | 0)
      c.hx[n] = x
      c.hy[n] = y
      c.rgb[n * 3] = page.r + (data[k]! - page.r) * a
      c.rgb[n * 3 + 1] = page.g + (data[k + 1]! - page.g) * a
      c.rgb[n * 3 + 2] = page.b + (data[k + 2]! - page.b) * a
      const apart = Math.abs(data[k]! - ground[0]!) + Math.abs(data[k + 1]! - ground[1]!) + Math.abs(data[k + 2]! - ground[2]!)
      c.tint[n] = !body.ink.own ? 0.96 : apart * a > 70 ? rand(0.1, 0.5) : rand(0.55, 1)
      c.seed[n] = Math.random()
      c.state[n] = gone ? LOST : HOME
      n++
    }
  }
  c.n = n
  return c
}

function createGale(): Engine {
  const crumbs = new Map<HTMLElement, Crumbs>()
  let loose: Loose | undefined
  let pile: Pile | undefined
  let wind: Wind | undefined
  let dens = new Float32Array(0)
  let lit = new Float32Array(0)
  let image: ImageData | undefined
  let px = new Uint32Array(0)
  let sheet: HTMLCanvasElement | undefined
  let haze: HTMLCanvasElement | undefined
  let hazeImg: ImageData | undefined
  const puffs: { x: number, y: number, age: number, power: number }[] = []
  let blow = 0
  let blind = false
  let sand: Rgb = { r: 214, g: 180, b: 122 }
  let dark = true
  let scale = 2
  let cw = 0
  let ch = 0
  let view = { l: 0, t: 0, r: 0, b: 0 }

  function prepare(f: Frame) {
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
    else if (!f.blind) px.fill(0)
    const w = Math.ceil(f.w / AIR)
    const h = Math.ceil(f.h / AIR)
    if (!wind || wind.w !== w || wind.h !== h) {
      wind = new Wind(w, h, AIR)
      dens = new Float32Array(w * h)
      lit = new Float32Array(w * h).fill(1)
      haze ??= document.createElement('canvas')
      haze.width = w
      haze.height = h
      hazeImg = new ImageData(w, h)
    }
  }

  /** Fades sand out before the canvas or the stage would cut it off */
  function room(x: number, y: number) {
    let d = x - view.l
    if (view.r - x < d) d = view.r - x
    if (y - view.t < d) d = y - view.t
    if (view.b - y < d) d = view.b - y
    return d <= 0 ? 0 : d >= 34 ? 1 : d / 34
  }

  /** One lit grain: a bright corner towards the light, a dark one away from it, drawn out along its path when fast */
  function plot(x: number, y: number, r: number, g: number, b: number, light: number, alpha: number, vx: number, vy: number, big: boolean) {
    if (blind) return
    const reach = Math.sqrt(vx * vx + vy * vy) * 0.011 * scale
    const steps = reach < 1.6 ? 1 : Math.min(6, reach + 0.5 | 0)
    let a = alpha * (steps === 1 ? 1 : 1.25 / (1 + 0.28 * steps))
    a = (a > 1 ? 1 : a) * 255 | 0
    if (a < 6) return
    const side = scale > 1.4 ? (big ? 3 : 2) : (big ? 2 : 1)
    const dx = steps > 1 ? vx * 0.011 * scale / steps : 0
    const dy = steps > 1 ? vy * 0.011 * scale / steps : 0
    const hi = shade(r, g, b, light * (dark ? 1.22 : 1.12), a)
    const md = shade(r, g, b, light, a)
    const lo = shade(r, g, b, light * (dark ? 0.62 : 0.8), a)
    let fx = x * scale
    let fy = y * scale
    for (let s = 0; s < steps; s++, fx -= dx, fy -= dy) {
      const ix = fx | 0
      const iy = fy | 0
      if (ix < 0 || iy < 0 || ix >= cw - 3 || iy >= ch - 3) continue
      let at = iy * cw + ix
      for (let v = 0; v < side; v++, at += cw) {
        for (let u = 0; u < side; u++) {
          if ((px[at + u]! >>> 24) > a) continue
          px[at + u] = side === 1 ? md : u + v === 0 ? hi : u + v >= side ? lo : md
        }
      }
    }
  }

  function shade(r: number, g: number, b: number, l: number, a: number) {
    const R = r * l
    const G = g * l
    const B = b * l
    return ((a << 24) | ((B > 255 ? 255 : B) << 16) | ((G > 255 ? 255 : G) << 8) | (R > 255 ? 255 : R)) >>> 0
  }

  function weigh(x: number, y: number, amount: number) {
    const gx = x / AIR | 0
    const gy = y / AIR | 0
    if (gx < 0 || gy < 0 || gx >= wind!.w || gy >= wind!.h) return
    dens[gy * wind!.w + gx] = dens[gy * wind!.w + gx]! + amount
  }

  const lightAt = (x: number, y: number) => {
    const { w, h } = wind!
    let gx = x / AIR - 0.5
    let gy = y / AIR - 0.5
    gx = gx < 0 ? 0 : gx > w - 1.001 ? w - 1.001 : gx
    gy = gy < 0 ? 0 : gy > h - 1.001 ? h - 1.001 : gy
    const xi = gx | 0
    const yi = gy | 0
    const fx = gx - xi
    const fy = gy - yi
    const j = yi * w + xi
    return (dark ? 0.54 : 0.76) + (dark ? 0.56 : 0.28) * ((lit[j]! * (1 - fx) + lit[j + 1]! * fx) * (1 - fy) + (lit[j + w]! * (1 - fx) + lit[j + w + 1]! * fx) * fy)
  }

  /** Light comes in from the top left and thins out behind dense sand, so a cloud has a lit and a shaded side */
  function shine() {
    const { w, h } = wind!
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        const a = x ? lit[i - 1]! : 1
        const b = y ? lit[i - w]! : 1
        const c = x && y ? lit[i - w - 1]! : 1
        const from = a * 0.25 + b * 0.35 + c * 0.4
        lit[i] = Math.min(1, (from + (1 - from) * 0.14) * Math.exp(-dens[i]! * 0.009))
      }
    }
  }

  function clip(c: Crumbs) {
    let path = ''
    const { cols, rows, cell, solid } = c
    for (let y = 0; y < rows; y++) {
      const top = y ? y * cell : -5
      const bottom = y === rows - 1 ? rows * cell + 5 : (y + 1) * cell
      for (let x = 0; x < cols; x++) {
        if (!solid[y * cols + x]) continue
        const from = x
        while (x < cols && solid[y * cols + x]) x++
        const l = from ? from * cell : -5
        const r = x === cols ? cols * cell + 5 : x * cell
        path += `M${l.toFixed(1)} ${top.toFixed(1)}H${r.toFixed(1)}V${bottom.toFixed(1)}H${l.toFixed(1)}z`
      }
    }
    c.body.veil.clip(path)
  }

  function stepCells(c: Crumbs) {
    for (let i = 0; i < c.solid.length; i++) {
      if (c.back ? !c.solid[i] && c.clock >= c.due[i]! : c.solid[i] && c.clock >= c.due[i]!) {
        c.solid[i] = c.back ? 1 : 0
        c.standing += c.back ? 1 : -1
        c.stale = true
      }
    }
    if (blind || !c.stale) return
    c.stale = false
    clip(c)
  }

  function block() {
    const { w, h } = wind!
    wind!.block.fill(0)
    for (const c of crumbs.values()) {
      const share = c.cell * c.cell / (AIR * AIR)
      for (let y = 0, i = 0; y < c.rows; y++) {
        const gy = (c.body.y + (y + 0.5) * c.cell) / AIR | 0
        for (let x = 0; x < c.cols; x++, i++) {
          if (!c.solid[i]) continue
          const gx = (c.body.x + (x + 0.5) * c.cell) / AIR | 0
          if (gx >= 0 && gy >= 0 && gx < w && gy < h) wind!.block[gy * w + gx] = Math.min(1, wind!.block[gy * w + gx]! + share)
        }
      }
    }
  }

  function stepCrumbs(c: Crumbs, dt: number) {
    const { body, n } = c
    c.clock += dt
    stepCells(c)
    let alive = 0
    const air = wind!
    for (let i = 0; i < n; i++) {
      let s = c.state[i]!
      if (s === LOST && !c.back) continue
      const seed = c.seed[i]!
      const cell = c.home[i]!
      const hx = body.x + c.hx[i]!
      const hy = body.y + c.hy[i]!
      let sandy = 1
      let alpha = 1
      if (s === HOME) {
        // Just before it goes, the surface dries into loose grains
        const lead = c.due[cell]! - c.clock
        if (c.back || lead > 0.34) continue
        if (lead <= 0) {
          s = c.state[i] = FLYING
          c.x[i] = hx
          c.y[i] = hy
          c.vx[i] = rand(-6, 6)
          c.vy[i] = rand(-10, 4)
          c.age[i] = 0
        }
        else {
          if (seed < lead / 0.34) continue
          const m = c.tint[i]! * (1 - lead / 0.34)
          grain(c, i, hx, hy, m, 1, lightAt(hx, hy), 0, 0)
          alive++
          continue
        }
      }
      if (s === FLYING) {
        const age = c.age[i] = c.age[i]! + dt
        air.sample(c.x[i]!, c.y[i]!)
        // Fine grains ride the wind at once, coarse ones drag behind it and sink
        const fine = seed * seed
        const catchOn = smooth(0, 0.35, age)
        const k = 1 - Math.exp(-dt * (3 + 13 * fine) * (0.12 + 0.88 * catchOn))
        c.vx[i] = c.vx[i]! + (air.x * (0.72 + 0.4 * fine) - c.vx[i]!) * k
        c.vy[i] = c.vy[i]! + (air.y - c.vy[i]!) * k + (1 - fine) * 190 * dt * catchOn
        c.x[i] = c.x[i]! + c.vx[i]! * dt
        c.y[i] = c.y[i]! + c.vy[i]! * dt
        const luck = seed * 7.3 % 1
        const life = 0.45 + 2.2 * luck ** 2.6
        alpha = room(c.x[i]!, c.y[i]!) * (1 - smooth(life * 0.6, life, age))
        if (alpha <= 0.01 && age > 0.1) {
          c.state[i] = LOST
          continue
        }
      }
      else if (s === SETTLED) {
        if (c.solid[cell]) {
          c.state[i] = HOME
          continue
        }
        grain(c, i, hx, hy, 0, 1, 1, 0, 0)
        alive++
        continue
      }
      else {
        const flight = 0.62 + 0.5 * (seed * 5.1 % 1)
        const left = c.arrive[i]! - c.clock
        if (s === LOST) {
          if (left > flight) {
            alive++
            continue
          }
          c.state[i] = HOMING
          c.age[i] = 0
          // It comes back in along the way it left
          const fold = noise(c.hx[i]! * 0.017 + 5, c.hy[i]! * 0.03 + c.fold)
          const from = hx + 110 + 90 * noise(c.hy[i]! * 0.035, c.hx[i]! * 0.012 + c.fold) + rand(-18, 26)
          // Where the room ends their paths fold back, so they don't line up along the edge
          const edge = view.r - 6
          c.x[i] = from < edge ? from : edge - (from - edge) * 0.6
          c.y[i] = Math.max(view.t + 6, Math.min(view.b - 6, hy - 18 + fold * 78 + rand(-9, 9)))
          c.vx[i] = rand(-170, -80)
          c.vy[i] = fold * 90 + rand(-12, 12)
        }
        c.age[i] = c.age[i]! + dt
        if (left <= dt * 1.2) {
          c.state[i] = c.solid[cell] ? HOME : SETTLED
          c.x[i] = hx
          c.y[i] = hy
          c.vx[i] = c.vy[i] = 0
          alive++
          continue
        }
        // Smoothest path that ends at home, standing still, right on time; the wind bends it while there is time left
        const far = Math.min(1, left / flight)
        air.sample(c.x[i]!, c.y[i]!)
        const ax = 6 * (hx - c.x[i]!) / (left * left) - 4 * c.vx[i]! / left + (air.x - c.vx[i]!) * 5 * far * far
        const ay = 6 * (hy - c.y[i]!) / (left * left) - 4 * c.vy[i]! / left + (air.y * 1.6 - c.vy[i]!) * 5 * far * far
        c.vx[i] = c.vx[i]! + ax * dt
        c.vy[i] = c.vy[i]! + ay * dt
        c.x[i] = c.x[i]! + c.vx[i]! * dt
        c.y[i] = c.y[i]! + c.vy[i]! * dt
        alpha = smooth(0, 0.22, c.age[i]!) * room(c.x[i]!, c.y[i]!)
        sandy = smooth(0.04, 0.45, left)
      }
      alive++
      weigh(c.x[i]!, c.y[i]!, alpha)
      if (blind) continue
      const glint = Math.sin(seed * 400 + c.age[i]! * (7 + seed * 16))
      const l = lightAt(c.x[i]!, c.y[i]!) * (dark ? 0.86 + 0.2 * glint : 0.98 + 0.08 * glint) * (glint > 0.965 && sandy > 0.4 ? 1.7 : 1)
      grain(c, i, c.x[i]!, c.y[i]!, c.tint[i]! * sandy, alpha, l + (1 - sandy) * (1 - l), c.vx[i]!, c.vy[i]!)
    }
    return alive
  }

  function grain(c: Crumbs, i: number, x: number, y: number, m: number, alpha: number, light: number, vx: number, vy: number) {
    const k = i * 3
    const r = c.rgb[k]!
    const g = c.rgb[k + 1]!
    const b = c.rgb[k + 2]!
    // No two grains of sand have quite the same colour
    const tone = 1 + (c.seed[i]! * 3.7 % 1 - 0.55) * 0.5 * m
    plot(x, y, r + (sand.r * tone - r) * m, g + (sand.g * tone - g) * m, b + (sand.b * tone - b) * m, light, alpha, vx, vy, m > 0.5 && c.seed[i]! < 0.09)
  }

  function spawn(x: number, y: number, vx: number, vy: number, life: number, heavy: 0 | 1) {
    const l = loose ??= looseSand()
    if (l.n >= MAX_LOOSE) return
    const i = l.n++
    l.x[i] = x
    l.y[i] = y
    l.vx[i] = vx
    l.vy[i] = vy
    l.age[i] = 0
    l.life[i] = life
    l.seed[i] = Math.random()
    l.heavy[i] = heavy
  }

  function stepLoose(dt: number) {
    const l = loose
    if (!l) return
    const air = wind!
    for (let i = l.n - 1; i >= 0; i--) {
      const age = l.age[i] = l.age[i]! + dt
      if (age < 0) continue
      const seed = l.seed[i]!
      air.sample(l.x[i]!, l.y[i]!)
      let alpha = room(l.x[i]!, l.y[i]!)
      let done = false
      if (l.heavy[i]) {
        const k = 1 - Math.exp(-dt * 1.1)
        l.vx[i] = l.vx[i]! + (air.x * 0.9 - l.vx[i]!) * k
        l.vy[i] = l.vy[i]! + 640 * dt
      }
      else {
        const k = 1 - Math.exp(-dt * (2.4 + 9 * seed))
        l.vx[i] = l.vx[i]! + (air.x - l.vx[i]!) * k
        l.vy[i] = l.vy[i]! + (air.y - l.vy[i]!) * k + (1 - seed) * 130 * dt
        alpha *= 1 - smooth(l.life[i]! * 0.35, l.life[i]!, age)
        done = age > l.life[i]!
      }
      l.x[i] = l.x[i]! + l.vx[i]! * dt
      l.y[i] = l.y[i]! + l.vy[i]! * dt
      // Once the pour has stopped, what the wind picks up does not settle again
      if (pile && (l.heavy[i] || (l.vy[i]! > 0 && !pile.ending))) {
        const col = l.x[i]! | 0
        if (col >= 1 && col < pile.h.length - 1 && l.y[i]! >= pile.floor - pile.h[col]!) {
          if (l.heavy[i] && seed < 0.16 && l.vy[i]! > 90) {
            l.y[i] = pile.floor - pile.h[col]! - 1
            l.vx[i] = rand(-70, 70)
            l.vy[i] = -rand(30, 90)
            l.seed[i] = 0.5
          }
          else {
            pile.h[col] = pile.h[col]! + 0.7
            pile.h[col - 1] = pile.h[col - 1]! + 0.35
            pile.h[col + 1] = pile.h[col + 1]! + 0.35
            pile.flow[col] = 1
            done = true
          }
        }
      }
      if (done || (alpha <= 0 && age > 0.05)) {
        const e = --l.n
        for (const key of ['x', 'y', 'vx', 'vy', 'age', 'life', 'seed', 'heavy'] as const) l[key][i] = l[key][e]!
        continue
      }
      if (!l.heavy[i]) weigh(l.x[i]!, l.y[i]!, alpha * 1.3)
      if (blind) continue
      const glint = Math.sin(seed * 400 + age * (7 + seed * 16))
      const tone = 1 + (seed * 3.7 % 1 - 0.55) * 0.5
      const light = lightAt(l.x[i]!, l.y[i]!) * (dark ? 0.88 + 0.2 * glint : 0.98 + 0.08 * glint) * (glint > 0.95 ? 1.6 : 1)
      plot(l.x[i]!, l.y[i]!, sand.r * tone, sand.g * tone, sand.b * tone, light, alpha, l.vx[i]!, l.vy[i]!, seed < 0.1)
    }
  }

  function stepPuffs(dt: number) {
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]!
      p.age += dt
      if (p.age < 0.16) wind!.puff(p.x, p.y, 16, 130 * p.power * (1 - p.age / 0.2))
      if (p.age > 0.45) puffs.splice(i, 1)
    }
  }

  function stepPile(f: Frame, pour?: Pour) {
    const { dt, time } = f
    const body = pour?.body
    const level = pour?.level ?? 0
    if (!pile) {
      if (!body || !level) return
      pile = { h: new Float32Array(Math.ceil(f.w)), flow: new Float32Array(Math.ceil(f.w)), volume: 0, spill: 0, floor: 0, fall: 0, ending: false }
    }
    const base = body ? body.y + body.h : pile.floor - pile.fall
    if (pour) pile.fall = pour.fall
    pile.ending = !level
    pile.floor = Math.min(base + pile.fall, view.b - 12)
    const drop = pile.floor - base
    const { h, flow } = pile
    const n = h.length
    if (body && level > 0) {
      // The neck runs a little unevenly, like any real trickle
      const x = body.x + body.w / 2
      pile.spill += dt * (120 + 1150 * level) * (0.85 + 0.3 * noise(time * 5, 3))
      const wide = 0.8 + 1.7 * level
      while (pile.spill > 1) {
        pile.spill--
        spawn(x + (Math.random() + Math.random() - 1) * wide * 1.6, base + rand(0, 3), rand(-5, 5), rand(40, 85), 9, 1)
      }
    }
    const peak = Math.min(drop * 0.6, 45 + drop * 0.12, (view.r - view.l) * 0.26) * (0.45 + 0.55 * level)
    const most = level > 0 ? peak * peak / 0.8 : 0
    let volume = 0
    for (let i = 0; i < n; i++) {
      volume += h[i]!
      flow[i] = flow[i]! * Math.exp(-dt * 7)
    }
    pile.volume = volume
    // What comes in on top of a full pile, the wind takes off again: first where it stands out most
    let take = Math.max(0, volume - most) * (level > 0 ? 2.2 * Math.max(1, FALL / (drop + 1)) : 2.8) * dt + (level > 0 ? 0.25 : 1.4)
    for (let tries = 0; take > 0 && tries < 260; tries++) {
      const i = 2 + Math.random() * (n - 4) | 0
      const up = h[i]!
      if (up < 0.4 || Math.random() > 0.12 + up / (peak + 1)) continue
      const bite = Math.min(up, 1.4)
      h[i] = up - bite
      take -= bite
      wind!.sample(i, pile.floor - up - 6)
      spawn(i, pile.floor - up - 0.5, wind!.x * 0.4 + rand(0, 30), rand(-55, -8), rand(0.5, 1.2), 0)
    }
    // Slopes hold up to one angle and, once sliding, run on to a lower one: small avalanches
    for (let pass = 0; pass < 10; pass++) {
      const flip = pass & 1
      for (let k = 1; k < n - 1; k++) {
        const i = flip ? n - 1 - k : k
        const d = h[i]! - h[i + 1]!
        // Sand banks up less steeply towards the foot, and nowhere quite evenly
        const up = Math.min(1, Math.min(h[i]!, h[i + 1]!) / (peak * 0.55 + 6))
        const lean = (0.3 + 0.38 * up) * (1 + 0.16 * noise(i * 0.11, time * 0.35))
        const lim = Math.max(flow[i]!, flow[i + 1]!) > 0.25 ? lean : lean * 1.3
        if (d < lim && d > -lim) continue
        const move = (Math.abs(d) - lean * 0.96) * 0.45 * Math.sign(d)
        h[i] = h[i]! - move
        h[i + 1] = h[i + 1]! + move
        flow[i] = flow[i + 1] = Math.max(flow[i]!, Math.min(1, Math.abs(move) * 3))
      }
    }
    if (!level && volume < 24) pile = undefined
  }

  /** The pile, cut open: every pixel its own grain, bedded in thin layers and lit along its slope */
  function drawPile(time: number) {
    if (!pile) return
    const { h, flow, floor } = pile
    const left = Math.max(1, Math.ceil(view.l * scale))
    const right = Math.min(cw - 1, Math.floor(Math.min(view.r, h.length - 3) * scale))
    const grit = scale > 1.4 ? 2 : 1
    for (let X = left; X < right; X++) {
      const x = X / scale
      const i = x | 0
      const t = x - i
      const top = h[i]! + (h[i + 1]! - h[i]!) * t
      if (top < 0.35) continue
      const last = h.length - 1
      const slope = (h[Math.min(last, i + 4)]! - h[Math.max(0, i - 4)]! + h[Math.min(last, i + 10)]! - h[Math.max(0, i - 10)]!) / 28
      const face = (dark ? 0.86 : 0.96) + slope * (dark ? 0.34 : 0.24) + 0.06 * noise(x * 0.09, top * 0.1)
      const gx = X / grit | 0
      const seedTop = Math.sin(gx * 12.9898) * 43758.5
      const bump = (seedTop - Math.floor(seedTop)) * 1.1
      const from = Math.round((floor - top + bump) * scale)
      const to = Math.round((floor - 1.8 * (1 - bump) * noise(x * 0.4, 4) - 2.4 * smooth(7, 0, top)) * scale)
      const slide = flow[i]!
      const fade = room(x, floor - 30)
      for (let Y = from; Y < to; Y++) {
        const deep = (Y - from) / scale
        const gy = Y / grit | 0
        // Sliding sand on the surface is new every moment, what lies under it stays put
        const roll = slide > 0.12 && deep < 3 ? (time * 24 | 0) * 7.13 : 0
        const s = Math.sin(gx * 12.9898 + gy * 78.233 + roll) * 43758.5453
        const g = s - Math.floor(s)
        const bed = 0.5 + 0.5 * Math.sin((floor - Y / scale) * 0.9 + top * 0.32)
        const skin = Math.exp(-deep * 0.5)
        let l = face * (0.66 + 0.42 * g) * (0.72 + 0.28 * Math.exp(-deep * 0.05)) + skin * 0.24 + bed * 0.05
        if (g > 0.985) l *= 1.45
        const inGrain = (X % grit) + (Y % grit)
        l *= inGrain === 0 ? 1.08 : inGrain === grit ? 0.82 : 1
        px[Y * cw + X] = shade(sand.r, sand.g, sand.b, l, 255 * fade * Math.min(1, (to - Y) / 2 + 0.4) | 0)
      }
    }
  }

  function drawHaze(ctx: CanvasRenderingContext2D, f: Frame) {
    const { w, h } = wind!
    const out = hazeImg!.data
    let any = 0
    for (let i = 0; i < w * h; i++) {
      const x = i % w
      const near = dens[i]! * 0.4 + (x ? dens[i - 1]! : 0) * 0.15 + (x < w - 1 ? dens[i + 1]! : 0) * 0.15 + (i >= w ? dens[i - w]! : 0) * 0.15 + (i < w * (h - 1) ? dens[i + w]! : 0) * 0.15
      any = Math.max(any, near)
      const l = 0.55 + 0.5 * lit[i]!
      out[i * 4] = sand.r * l
      out[i * 4 + 1] = sand.g * l
      out[i * 4 + 2] = sand.b * l
      out[i * 4 + 3] = 255 * (1 - Math.exp(-near * 0.022)) * (dark ? 0.5 : 0.42)
    }
    if (any < 0.2) return
    haze!.getContext('2d')!.putImageData(hazeImg!, 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(haze!, 0, 0, w * AIR * f.dpr, h * AIR * f.dpr)
  }

  return {
    dissolve(body, act) {
      prime(body.el)
      let c = crumbs.get(body.el)
      if (!c) crumbs.set(body.el, c = crumble(body, act, false))
      c.back = false
      c.clock = 0
      c.sweep = (0.85 + Math.min(0.9, body.w / 420)) / (0.7 + 0.3 * act.power)
      for (let i = 0; i < c.due.length; i++) c.due[i] = 0.3 + c.rank[i]! * c.sweep
      for (let i = 0; i < c.n; i++) {
        if (c.state[i] === HOMING || c.state[i] === SETTLED) {
          c.state[i] = FLYING
          c.age[i] = 0.1
        }
      }
    },
    restore(body, act) {
      let c = crumbs.get(body.el)
      if (!c) crumbs.set(body.el, c = crumble(body, act, true))
      c.back = true
      c.clock = 0
      c.sweep = 0.75 + Math.min(0.7, body.w / 480)
      for (let i = 0; i < c.due.length; i++) c.due[i] = 0.78 + (1 - c.rank[i]!) * c.sweep
      for (let i = 0; i < c.n; i++) {
        c.arrive[i] = c.due[c.home[i]!]! - 0.02 - 0.16 * Math.random() ** 2
        if (c.state[i] === HOME && !c.solid[c.home[i]!]) c.state[i] = SETTLED
        if (c.state[i] === FLYING) c.state[i] = HOMING
      }
    },
    gust(body, act) {
      const { power } = act
      const x = body.x + act.x
      const y = body.y + act.y
      if (puffs.length > 3) puffs.shift()
      puffs.push({ x, y, age: 0, power })
      const n = 3600 * power
      const reach = Math.min(body.w, 130)
      for (let i = 0; i < n; i++) {
        // Dust that lay on the element: the puff picks it up from the press outwards and throws it off downwind
        const d = Math.random() ** 1.5 * reach
        const gx = x + (Math.random() < 0.62 ? d : -d * 0.8)
        if (gx < body.x || gx > body.x + body.w) continue
        // On a tall element only what lies near the press comes off, with a frayed edge
        const top = Math.max(body.y, y - reach)
        const gy = top + Math.random() ** 1.6 * (Math.min(body.y + body.h, y + reach) - top)
        const far = Math.hypot(gx - x, Math.max(0, Math.abs(gy - y) - 16))
        if (far > reach * rand(0.5, 1.05)) continue
        const away = Math.atan2(gy - y - 5, gx - x) + rand(-0.5, 0.5)
        const v = (60 + 420 * Math.random() ** 2.2) * power * Math.exp(-d / 90)
        spawn(gx, gy, Math.cos(away) * v + 50, Math.sin(away) * v * 0.7 - rand(20, 130) * power, rand(0.35, 1.5), 0)
        loose!.age[loose!.n - 1] = -far / 520
      }
      sand = body.ink.sand
    },
    draw(f, pour) {
      const { dt, time } = f
      blind = f.blind
      prepare(f)
      let gale = 0
      for (const c of crumbs.values()) {
        sand = c.body.ink.sand
        dark = c.body.ink.dark
        gale = c.back ? -120 : 235 * smooth(0, 0.35, c.clock) * (1 - 0.35 * smooth(c.sweep + 0.4, c.sweep + 1.6, c.clock))
      }
      if (pour) {
        sand = pour.body.ink.sand
        dark = pour.body.ink.dark
      }
      const breeze = pour || pile ? (pour?.level ? 16 + 26 * (0.5 + 0.5 * noise(time * 0.45, 9)) ** 2 * 2 : 150) : puffs.length ? 190 : 95
      blow += ((gale || breeze) - blow) * (1 - Math.exp(-dt * 5))
      block()
      stepPuffs(dt)
      wind!.step(dt, time, blow, gale > 0 ? 0.24 : 0.16)
      shine()
      dens.fill(0)

      stepPile(f, pour)
      if (!blind) drawPile(time)
      let busy = !!pile
      for (const [el, c] of crumbs) {
        const alive = stepCrumbs(c, dt)
        if (c.back && c.standing === c.solid.length) {
          c.body.veil.show()
          c.body.state = 'solid'
          crumbs.delete(el)
        }
        else if (!c.back && !c.standing && c.body.state === 'leaving') {
          c.body.veil.hide()
          if (!alive) {
            c.body.state = 'gone'
            crumbs.delete(el)
          }
        }
        busy = true
      }
      stepLoose(dt)
      if (loose?.n || puffs.length) busy = true

      if (blind) return busy
      const ctx = f.canvas.getContext('2d')
      if (!ctx) return false
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, cw, ch)
      drawHaze(ctx, f)
      sheet!.getContext('2d')!.putImageData(image!, 0, 0)
      ctx.drawImage(sheet!, 0, 0)
      return busy
    },
    finish() {
      for (const { body, back } of crumbs.values()) {
        if (back) body.veil.show()
        else body.veil.hide()
        body.state = back ? 'solid' : 'gone'
      }
      crumbs.clear()
      puffs.length = 0
      if (loose) loose.n = 0
    },
    clear() {
      crumbs.clear()
      puffs.length = 0
      loose = pile = wind = image = sheet = haze = hazeImg = undefined
      px = new Uint32Array(0)
      dens = lit = new Float32Array(0)
      blow = 0
    },
  }
}

/** Sand on the wind: the element is ground into its own pixels and a small wind simulation carries every grain off */
export function useSandDust(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<SandOptions> = {},
) {
  return useSandStage(canvas, target, options, createGale())
}

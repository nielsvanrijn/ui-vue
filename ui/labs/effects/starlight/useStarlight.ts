import type { MaybeRefOrGetter, Ref } from 'vue'
import {
  clamp, distanceTo, figureAround, keep, mix, rand, rgba, smooth, sprite, TAU, topAt, useStarlightStage,
  type Engine, type Figure, type Light, type Point, type Room, type Scene, type Shape, type StarlightOptions,
} from './starlight'

interface Look {
  light: Light
  halo: HTMLCanvasElement
  core: HTMLCanvasElement
  glint: HTMLCanvasElement
  /** Fill per brightness and tint */
  fills: string[]
}

/** Dust lying on the top edge: a column of powder per bin, which slumps when it gets too steep */
interface Drift {
  shape: Shape
  n: number
  bin: number
  /** Height of the bare edge, and of the powder on it, in px */
  floor: Float32Array
  high: Float32Array
  /** Powder sliding off either end that has not become a grain yet */
  spill: [number, number]
  /** Time since anything landed */
  rest: number
  /** Seconds into the breath of wind that clears it, 0 while calm */
  gust: number
  way: 1 | -1
}

/** A star lobbed from the press that lands on the top edge and skips along it */
interface Skipper extends Point {
  vx: number
  vy: number
  age: number
  hop: number
  /** Horizontal distance of the first hop, the measure for the later ones */
  span: number
  carry: number
  /** Time since it came to rest, -1 before */
  still: number
  power: number
  shape: Shape
  room: Room
  land: () => void
}

/** A sparkler that draws the figure in dust, link by link, before it all falls */
interface Drawing extends Point {
  figure: Figure
  age: number
  /** Link being drawn, and how much of it is done in px */
  link: number
  done: number
  lit: number[]
  glow: number
  /** Age at which the last link was finished */
  ready: number
  power: number
  shape: Shape
}

interface Flash extends Point { age: number, life: number, size: number }

const MAX_GRAINS = 2600
const MAX_DOTS = 4200
const LEVELS = 6
const GRAVITY = 270
const DRAG = 2.7
const STAR_GRAVITY = 880
/** Steepest slope dust keeps */
const TALUS = 0.36
const CALM = 0.5
const GUST = 0.95
const HOLD = 0.75

// Fields of one grain
const X = 0
const Y = 1
const VX = 2
const VY = 3
const AGE = 4
const LIFE = 5
const SIZE = 6
const PHASE = 7
const TINT = 8
/** Falling, blown away by the gust, or held in the figure until its time comes */
const KIND = 9
const WAIT = 10
const STRIDE = 11
const FALL = 0
const BLOWN = 1
const HELD = 2

const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.2
const noise = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return v - Math.floor(v)
}

function lookOf(light: Light): Look {
  const { main, cool, soft, core, dark } = light
  const fills: string[] = []
  for (let level = 0; level < LEVELS; level++) {
    const t = level / (LEVELS - 1)
    for (const c of [main, cool, soft]) {
      const warm = c === main ? core : dark ? mix(c, core, 0.7) : c
      fills.push(rgba(mix(c, warm, smooth(0.45, 1, t) * 0.85), dark ? 0.1 + 0.9 * t ** 1.3 : 0.2 + 0.8 * t))
    }
  }
  return {
    light,
    fills,
    halo: sprite(96, () => main, t => (1 - t) ** 3 * 0.85),
    core: sprite(48, t => mix(core, main, smooth(0.25, 0.8, t)), t => t < 0.25 ? 1 : (1 - (t - 0.25) / 0.75) ** 2.4),
    glint: sprite(32, t => mix(core, main, smooth(0, 0.4, t)), t => 1 / (1 + (t * 5) ** 2) * (1 - t)),
  }
}

function createEngine(): Engine {
  const grains = new Float32Array(MAX_GRAINS * STRIDE)
  let count = 0
  const drifts: Drift[] = []
  const skippers: Skipper[] = []
  const drawings: Drawing[] = []
  const flashes: Flash[] = []
  let look: Look | undefined
  let room: Room | undefined
  let bloom: HTMLCanvasElement | undefined
  /** Direction of the last gust */
  let wind = 1
  /** Fewer but larger grains, for a slow device */
  let sparse = false

  // Dots of this frame, chained per fill so each fill is one path
  const dotX = new Float32Array(MAX_DOTS)
  const dotY = new Float32Array(MAX_DOTS)
  const dotSize = new Float32Array(MAX_DOTS)
  const next = new Int32Array(MAX_DOTS)
  const first = new Int32Array(LEVELS * 3)
  let dots = 0

  function clear() {
    count = 0
    for (const list of [drifts, skippers, drawings, flashes]) list.length = 0
    bloom = undefined
  }

  function grain(x: number, y: number, vx: number, vy: number, life: number, kind = FALL) {
    if (count >= MAX_GRAINS) return -1
    const i = count++ * STRIDE
    grains[i + X] = x
    grains[i + Y] = y
    grains[i + VX] = vx
    grains[i + VY] = vy
    grains[i + AGE] = 0
    grains[i + LIFE] = life
    grains[i + SIZE] = (0.62 + 0.75 * Math.random() ** 2.4) * (sparse ? 1.3 : 1)
    grains[i + PHASE] = rand(0, TAU)
    const t = Math.random()
    grains[i + TINT] = t < 0.7 ? 0 : t < 0.85 ? 1 : 2
    grains[i + KIND] = kind
    grains[i + WAIT] = 0
    return i
  }

  function driftOn(s: Shape) {
    let d = drifts.find(o => Math.abs(o.shape.x - s.x) + Math.abs(o.shape.y - s.y) + Math.abs(o.shape.w - s.w) < 1)
    if (!d) {
      const n = Math.max(8, Math.round(s.w / Math.max(sparse ? 2.2 : 1.5, s.w / 400)))
      d = { shape: s, n, bin: s.w / n, floor: new Float32Array(n), high: new Float32Array(n), spill: [0, 0], rest: 0, gust: 0, way: 1 }
      for (let i = 0; i < n; i++) d.floor[i] = topAt(s, s.x + (i + 0.5) * d.bin)!
      drifts.push(d)
    }
    return d
  }

  function flash(x: number, y: number, size: number, life: number) {
    if (flashes.length < 30) flashes.push({ x, y, size, life, age: 0 })
  }

  function play(s: Scene) {
    if (look?.light.key !== s.light.key) look = lookOf(s.light)
    room = s.room
    const { shape, at } = s
    sparse = s.sparse
    const power = s.power * (sparse ? 0.55 : 1)
    const d = driftOn(shape)
    d.rest = 0
    if (s.preset === 'twinkle') {
      flash(at.x, at.y, 1, 0.34)
      for (let i = 0; i < 270 * power; i++) {
        const a = -Math.PI / 2 + gauss() * 0.62
        const v = rand(80, 390) * (1 - 0.35 * Math.abs(a + Math.PI / 2))
        grain(at.x + gauss() * 2, at.y + gauss() * 2, Math.cos(a) * v, Math.sin(a) * v, rand(0.55, 1.35))
      }
      return
    }
    if (s.preset === 'constellation') {
      const figure = figureAround(shape, room, clamp(Math.round((shape.w + shape.h) / 42) + 1, 7, 10))
      const p = figure.stars[0]!
      for (let i = 0; i < count * STRIDE; i += STRIDE) if (grains[i + KIND] === HELD) grains[i + KIND] = FALL
      drawings.length = 0
      drawings.push({ figure, x: p.x, y: p.y, age: 0, link: 0, done: 0, lit: figure.stars.map(() => -1), glow: 0, ready: -1, power, shape })
      ignite(drawings[0]!, 0)
      return
    }
    const way = at.x < shape.x + shape.w / 2 ? 1 : -1
    const end = way > 0 ? shape.x + shape.w - Math.min(16, shape.w * 0.12) : shape.x + Math.min(16, shape.w * 0.12)
    const peak = Math.max(room.top + 16, shape.y - 66)
    const rise = Math.max(20, at.y - peak)
    const vy = -Math.sqrt(2 * STAR_GRAVITY * rise)
    const time = -vy / STAR_GRAVITY + Math.sqrt(2 * Math.max(4, shape.y - peak) / STAR_GRAVITY)
    if (skippers.length > 3) skippers.shift()
    skippers.push({ x: at.x, y: at.y, vx: (end - at.x) / time, vy, age: 0, hop: 0, span: Math.max(40, Math.abs(end - at.x)), carry: 0, still: -1, power, shape, room, land: s.land })
    flash(at.x, at.y, 0.8, 0.25)
  }

  function settle() {
    for (const o of [...skippers]) if (!o.hop && o.still < 0) o.land()
  }

  /** The powder lifts off at once; a star still on its way there goes out */
  function sweep(el?: HTMLElement) {
    const here = (s: Shape) => !el || s.el === el
    for (const d of drifts) {
      if (!here(d.shape)) continue
      wind = d.way
      for (let i = 0; i < d.n; i++) {
        for (let left = d.high[i]! * d.bin * (sparse ? 0.45 : 0.8); left > 0; left--) {
          if (Math.random() > left) continue
          const g = grain(d.shape.x + (i + Math.random()) * d.bin, d.floor[i]! - d.high[i]! * Math.random(), d.way * rand(10, 110), -rand(10, 90), rand(0.25, 0.7), BLOWN)
          if (g >= 0) grains[g + SIZE] = rand(0.65, 1.2) * (sparse ? 1.3 : 1)
        }
      }
    }
    keep(drifts, d => !here(d.shape))
    for (const o of skippers) {
      if (!here(o.shape)) continue
      o.still = Math.max(o.still, 0.35)
      o.vx = o.vy = 0
    }
  }

  /** Throws dust up from the edge where something lands */
  function splash(d: Drift, x: number, amount: number, speed: number) {
    for (let i = 0; i < amount; i++) {
      const a = -Math.PI / 2 + rand(-1.25, 1.25)
      const v = speed * rand(0.25, 1)
      const px = x + gauss() * 4
      grain(px, (topAt(d.shape, px) ?? d.shape.y) - 1.5, Math.cos(a) * v * 1.3, Math.sin(a) * v, rand(0.7, 1.6))
    }
  }

  function shed(x: number, y: number, vx: number, vy: number, life: number) {
    const a = rand(0, TAU)
    const v = 34 * Math.random()
    return grain(x + gauss(), y + gauss(), vx + Math.cos(a) * v, vy + Math.sin(a) * v, life)
  }

  function skip(o: Skipper, dt: number) {
    o.age += dt
    if (o.still >= 0) {
      o.still += dt
      o.carry += dt * 70 * o.power * Math.max(0, 1 - o.still / 0.55)
      for (; o.carry >= 1; o.carry--) {
        const a = -Math.PI / 2 + rand(-1.2, 1.2)
        const v = rand(40, 130)
        grain(o.x, o.y - 1, Math.cos(a) * v, Math.sin(a) * v, rand(0.4, 0.9))
      }
      return
    }
    const steps = Math.max(1, Math.ceil(Math.hypot(o.vx, o.vy) * dt / 3))
    const h = dt / steps
    for (let i = 0; i < steps; i++) {
      o.vy += STAR_GRAVITY * h
      o.x += o.vx * h
      o.y += o.vy * h
      o.carry += Math.hypot(o.vx, o.vy) * h * (o.hop ? 2.4 : 4.4) * o.power
      for (; o.carry >= 1; o.carry--) if (distanceTo(o.shape, o.x, o.y) > 0 || Math.random() < 0.15) shed(o.x, o.y, o.vx * rand(0.02, 0.22), o.vy * rand(0, 0.16), rand(1, 1.9))
      const top = topAt(o.shape, o.x)
      if (o.vy < 0 || top === undefined || o.y < top - 3) continue
      // It lands, throws up what lies there and skips on, lower every time
      o.y = top - 3
      const d = driftOn(o.shape)
      splash(d, o.x, [70, 34, 16][o.hop]! * o.power, [190, 130, 80][o.hop]!)
      flash(o.x, o.y, [1.2, 0.8, 0.5][o.hop]!, 0.3)
      if (!o.hop) o.land()
      o.hop++
      if (o.hop > 2) {
        o.still = 0
        o.vx = o.vy = 0
        return
      }
      const lift = Math.min(o.shape.y - o.room.top - 14, o.hop === 1 ? 27 : 9)
      o.vy = -Math.sqrt(2 * STAR_GRAVITY * Math.max(4, lift))
      const far = Math.min(o.span, 110) * (o.hop === 1 ? 0.5 : 0.24)
      o.vx = -Math.sign(o.vx) * (o.hop === 1 ? 1 : -1) * far / (-2 * o.vy / STAR_GRAVITY)
      return
    }
  }

  function ignite(o: Drawing, i: number) {
    if (o.lit[i]! >= 0) return
    o.lit[i] = o.age
    const p = o.figure.stars[i]!
    flash(p.x, p.y, 0.55 + 0.35 * p.size, 0.4)
    for (let k = 0; k < 34 * p.size * o.power; k++) {
      const g = grain(p.x + gauss() * 1.7 * p.size, p.y + gauss() * 1.7 * p.size, 0, 0, 1, HELD)
      if (g >= 0) grains[g + WAIT] = i * 0.05
    }
    for (let k = 0; k < 16 * o.power; k++) {
      const a = rand(0, TAU)
      const v = rand(30, 130)
      grain(p.x, p.y, Math.cos(a) * v, Math.sin(a) * v, rand(0.4, 1))
    }
  }

  function trace(o: Drawing, dt: number) {
    o.age += dt
    const { stars, links } = o.figure
    const line = links[o.link]
    if (!line) {
      if (o.ready < 0) o.ready = o.age
      o.glow = Math.max(0, o.glow - dt * 5)
      return
    }
    const p = stars[line[0]]!
    const q = stars[line[1]]!
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1
    const total = Math.min(0.24, 0.1 + len / 900)
    if (!o.done && o.link && (o.x - p.x) ** 2 + (o.y - p.y) ** 2 > 4) o.glow = 0
    const u = clamp(o.done / len)
    // Quick between the stars, lingering at each
    const speed = len / total * (0.25 + 1.5 * Math.sin(Math.PI * clamp(u, 0.04, 0.96)))
    const from = o.done
    o.done = Math.min(len, o.done + speed * dt)
    o.glow = Math.min(1, o.glow + dt * 14)
    const cx = (q.x - p.x) / len
    const cy = (q.y - p.y) / len
    const every = 0.72 / o.power
    for (let d = Math.ceil(from / every) * every; d < o.done; d += every) {
      const x = p.x + cx * d
      const y = p.y + cy * d
      if (distanceTo(o.shape, x, y) < 0) continue
      const g = grain(x + gauss() * 0.65, y + gauss() * 0.65, 0, 0, 1, HELD)
      if (g >= 0) grains[g + WAIT] = (o.link + d / len) * 0.05
      if (Math.random() < 0.55) shed(x, y, cx * speed * 0.08, cy * speed * 0.08, rand(0.4, 1))
    }
    o.x = p.x + cx * o.done
    o.y = p.y + cy * o.done
    if (o.done < len) return
    ignite(o, line[1])
    o.link++
    o.done = 0
  }

  function moveGrain(i: number, dt: number, time: number) {
    const kind = grains[i + KIND]!
    if (kind === HELD) {
      const o = drawings[0]
      if (o && (o.ready < 0 || o.age < o.ready + HOLD + grains[i + WAIT]! + grains[i + PHASE]! * 0.035)) return
      grains[i + KIND] = FALL
      grains[i + AGE] = 0.1
      grains[i + LIFE] = rand(0.9, 1.7)
      grains[i + VX] = rand(-9, 9)
      grains[i + VY] = rand(-14, 10)
    }
    const age = grains[i + AGE]! += dt
    const x = grains[i + X]!
    const y = grains[i + Y]!
    const k = Math.exp(-DRAG * dt)
    const sway = Math.sin(y * 0.055 + time * 2.1 + grains[i + PHASE]! * 0.35) * 46 + Math.sin(x * 0.07 - time * 1.3) * 26
    let vx = grains[i + VX]! * k
    let vy = grains[i + VY]! * k
    if (kind === BLOWN) {
      vx += (sway * 1.6 + wind * 120) * dt
      vy += (-62 + Math.sin(x * 0.05 + time * 3) * 130) * dt
    }
    else {
      vx += sway * dt
      vy += GRAVITY * dt / (0.72 + 0.4 * grains[i + SIZE]!)
    }
    let nx = x + vx * dt
    let ny = y + vy * dt
    if (kind !== BLOWN && vy > 0) {
      for (const d of drifts) {
        const b = ((nx - d.shape.x) / d.bin) | 0
        if (nx < d.shape.x || b >= d.n) continue
        const ground = d.floor[b]! - d.high[b]!
        if (y > d.floor[b]! + 1 || ny < ground) continue
        // The odd grain bounces, the rest joins the powder
        if (vy > 60 && Math.random() < 0.22) {
          vy *= -rand(0.15, 0.4)
          vx += rand(-30, 30)
          ny = ground - 0.5
          break
        }
        const size = grains[i + SIZE]!
        d.high[b] = d.high[b]! + size * size * 0.5 / d.bin
        d.rest = 0
        grains[i + AGE] = Infinity
        return
      }
    }
    if (age > 0 && nx !== x) grains[i + VX] = vx
    grains[i + VY] = vy
    grains[i + X] = nx
    grains[i + Y] = ny
  }

  function slump(d: Drift, dt: number) {
    const { n, bin, floor, high } = d
    d.rest += dt
    const busy = skippers.some(o => o.still < 0 || o.still < 0.3) || drawings.length > 0
    if (busy) d.rest = Math.min(d.rest, 0.1)
    if (!d.gust && d.rest > CALM) {
      d.gust = dt
      d.way = Math.random() < 0.5 ? 1 : -1
      wind = d.way
    }
    const limit = TALUS * bin
    const flow = Math.min(0.24, 14 * dt)
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        const h = high[i]!
        if (h <= 0) continue
        const top = floor[i]! - h
        const left = i ? floor[i - 1]! - high[i - 1]! - top : Infinity
        const right = i < n - 1 ? floor[i + 1]! - high[i + 1]! - top : Infinity
        const side = left > right ? -1 : 1
        const fall = Math.max(left, right)
        if (fall <= limit) continue
        const move = Math.min(h, (Math.min(fall, 6) - limit) * flow)
        high[i] = h - move
        const j = i + side
        if (j >= 0 && j < n) high[j] = high[j]! + move
        else {
          const e = side < 0 ? 0 : 1
          d.spill[e] = d.spill[e]! + move * bin
        }
      }
    }
    for (let e = 0; e < 2; e++) {
      for (; d.spill[e]! > 1; d.spill[e]!--) {
        const x = e ? d.shape.x + d.shape.w + rand(0.2, 1.4) : d.shape.x - rand(0.2, 1.4)
        grain(x, d.shape.y + d.shape.r * rand(0.5, 1), (e ? 1 : -1) * rand(1, 7), rand(5, 25), rand(0.5, 1.1))
      }
    }
    if (!d.gust) return
    // One breath of wind passes along the edge and takes the powder with it
    d.gust += dt
    const front = d.gust / (GUST * 0.62)
    for (let i = 0; i < n; i++) {
      const h = high[i]!
      if (h <= 0) continue
      const at = (d.way > 0 ? i : n - i) / n
      const pull = front - at
      if (pull < 0) continue
      const take = Math.min(h, (h * 9 + 3) * dt)
      high[i] = h - take
      if (Math.random() < take * bin * (sparse ? 0.45 : 0.8)) {
        const g = grain(d.shape.x + (i + Math.random()) * bin, floor[i]! - h * Math.random(), d.way * rand(20, 170), -rand(10, 120), rand(0.45, 1.25), BLOWN)
        if (g >= 0) grains[g + SIZE] = rand(0.65, 1.2) * (sparse ? 1.3 : 1)
      }
    }
  }

  function dot(x: number, y: number, size: number, level: number, tint: number) {
    if (dots >= MAX_DOTS || level < 0.04) return
    const at = Math.min(LEVELS - 1, (level * LEVELS) | 0) * 3 + tint
    dotX[dots] = x
    dotY[dots] = y
    dotSize[dots] = size
    next[dots] = first[at]!
    first[at] = dots++
  }

  /** Light from the stars, on top of the dust's own */
  function lightAt(x: number, y: number) {
    let l = 0
    for (const o of skippers) l += starLevel(o) / (1 + ((o.x - x) ** 2 + (o.y - y) ** 2) / 700)
    for (const o of drawings) l += o.glow * 0.8 / (1 + ((o.x - x) ** 2 + (o.y - y) ** 2) / 320)
    return l
  }

  const starLevel = (o: Skipper) => smooth(0, 0.06, o.age) * (o.still < 0 ? 1 : (1 - smooth(0.05, 0.75, o.still)) * (0.85 + 0.15 * Math.sin(o.still * 60)))

  function stamp(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, x: number, y: number, r: number, a: number) {
    if (a < 0.01) return
    ctx.globalAlpha = Math.min(1, a)
    ctx.drawImage(img, x - r, y - r, r * 2, r * 2)
  }

  function showGrain(ctx: CanvasRenderingContext2D, i: number, l: Look, r: Room, time: number) {
    const x = grains[i + X]!
    const y = grains[i + Y]!
    const phase = grains[i + PHASE]!
    const held = grains[i + KIND] === HELD
    const t = held ? 0 : grains[i + AGE]! / grains[i + LIFE]!
    const rim = clamp(Math.min(x - r.left, r.right - x, r.bottom - y, y - r.top) / 16)
    const fade = (1 - t ** 2.4) * rim
    if (fade <= 0) return
    const spin = Math.sin(time * (5 + phase) + phase * 9)
    const spark = Math.max(0, Math.sin(time * (2.1 + phase * 0.6) + phase * 5)) ** 40
    const level = fade * (0.4 + 0.26 * spin + spark + lightAt(x, y) * 0.75)
    dot(x, y, grains[i + SIZE]! * (1 + spark * 0.5), level, grains[i + TINT]!)
    if (spark * fade > 0.35) stamp(ctx, l.glint, x, y, 5.5 * grains[i + SIZE]!, spark * fade * (l.light.dark ? 0.9 : 0.5))
  }

  /** The powder as the grains it is made of, brightest at the surface */
  function showDrift(ctx: CanvasRenderingContext2D, d: Drift, l: Look, time: number) {
    const { n, bin, floor, high, shape } = d
    const row = sparse ? 1.7 : 1.1
    const size = sparse ? 1.9 : 1.25
    for (let i = 0; i < n; i++) {
      const h = high[i]!
      if (h < 0.05) continue
      const x = shape.x + (i + 0.5) * bin
      const lit = lightAt(x, floor[i]! - h)
      for (let j = 0; j * row < h; j++) {
        const seed = i * 7.3 + j * 131
        const a = noise(seed)
        const full = clamp((h - j * row) / row)
        const depth = clamp((h - j * row) / 5)
        const spark = Math.max(0, Math.sin(time * (1.5 + a * 3) + a * 90)) ** 60
        const px = x + (noise(seed + 3) - 0.5) * bin
        const py = floor[i]! - (j + 0.5) * row
        const tint = a < 0.8 ? 0 : a < 0.9 ? 1 : 2
        dot(px, py, size, full * (l.light.dark ? 1 : 1.35) * (0.36 + 0.36 * a - 0.24 * depth + spark + lit * 0.38), tint)
        if (spark > 0.4) stamp(ctx, l.glint, px, py, 7, spark * full * (l.light.dark ? 0.95 : 0.55))
      }
    }
  }

  function showStar(ctx: CanvasRenderingContext2D, l: Look, x: number, y: number, size: number, level: number, vx = 0, vy = 0) {
    if (level < 0.01) return
    const { dark } = l.light
    // A short burning tail against its motion
    const v = Math.hypot(vx, vy)
    if (v > 20) {
      const len = Math.min(30, v * 0.075)
      for (let k = 14; k > 0; k--) {
        const t = k / 14
        stamp(ctx, l.halo, x - vx / v * len * t, y - vy / v * len * t, size * (7 - 5 * t), level * (1 - t) * (dark ? 0.4 : 0.3))
        stamp(ctx, l.core, x - vx / v * len * t, y - vy / v * len * t, size * (2.6 - 1.9 * t), level * (1 - t) * 0.7)
      }
    }
    stamp(ctx, l.halo, x, y, 30 * size, level * (dark ? 0.5 : 0.34))
    stamp(ctx, l.halo, x, y, 11 * size, level * 0.7)
    stamp(ctx, l.core, x, y, 4.4 * size, level * 1.1)
  }

  function frame(ctx: CanvasRenderingContext2D, dt: number, time: number) {
    const l = look
    const r = room
    if (!l || !r) return false
    dots = 0
    first.fill(-1)
    for (const o of skippers) skip(o, dt)
    for (const o of drawings) trace(o, dt)
    for (let n = 0; n < count;) {
      const i = n * STRIDE
      moveGrain(i, dt, time)
      if (grains[i + AGE]! >= grains[i + LIFE]!) {
        count--
        grains.copyWithin(i, count * STRIDE, (count + 1) * STRIDE)
        continue
      }
      showGrain(ctx, i, l, r, time)
      n++
    }
    for (const d of drifts) {
      slump(d, dt)
      showDrift(ctx, d, l, time)
    }

    ctx.globalAlpha = 1
    for (let at = 0; at < first.length; at++) {
      if (first[at]! < 0) continue
      ctx.beginPath()
      for (let i = first[at]!; i >= 0; i = next[i]!) {
        const s = dotSize[i]!
        ctx.rect(dotX[i]! - s / 2, dotY[i]! - s / 2, s, s)
      }
      ctx.fillStyle = l.fills[at]!
      ctx.fill()
    }
    glow(ctx, l)

    for (const o of drawings) {
      const gone = o.ready < 0 ? 0 : o.age - o.ready - HOLD
      o.figure.stars.forEach((p, i) => {
        const age = o.age - o.lit[i]!
        if (o.lit[i]! < 0) return
        const level = smooth(0, 0.08, age) * (0.62 + 0.38 * Math.exp(-age * 5)) * (1 - smooth(0, 0.25, gone - i * 0.05)) * (0.9 + 0.1 * Math.sin(time * 19 + i * 2))
        showStar(ctx, l, p.x, p.y, 0.3 + 0.36 * p.size, level)
      })
      const line = o.figure.links[o.link]
      if (o.glow > 0 && line && distanceTo(o.shape, o.x, o.y) > 0) {
        const p = o.figure.stars[line[0]]!
        const q = o.figure.stars[line[1]]!
        showStar(ctx, l, o.x, o.y, 0.72, o.glow, (q.x - p.x) * 5, (q.y - p.y) * 5)
      }
    }
    for (const o of skippers) showStar(ctx, l, o.x, o.y, 1, starLevel(o), o.vx, o.vy)
    for (const f of flashes) {
      f.age += dt
      const t = clamp(f.age / f.life)
      stamp(ctx, l.halo, f.x, f.y, f.size * (22 + 22 * t), (1 - t) ** 2 * (l.light.dark ? 0.8 : 0.5))
    }

    keep(flashes, f => f.age < f.life)
    keep(skippers, o => o.still < 0.8)
    keep(drawings, o => o.ready < 0 || o.age < o.ready + HOLD + 0.9)
    keep(drifts, d => d.gust < GUST)
    // A new drift may be needed by grains still in the air, but an empty one is no reason to go on
    const lying = drifts.some(d => d.gust > 0 || d.high.some(h => h > 0.05))
    return count + skippers.length + drawings.length + flashes.length > 0 || lying
  }

  /** The dust lights its surroundings: the frame so far, shrunk and laid over itself */
  function glow(ctx: CanvasRenderingContext2D, l: Look) {
    const cv = ctx.canvas
    bloom ??= document.createElement('canvas')
    const w = Math.max(1, Math.round(cv.offsetWidth / 5))
    const h = Math.max(1, Math.round(cv.offsetHeight / 5))
    if (bloom.width !== w || bloom.height !== h) {
      bloom.width = w
      bloom.height = h
    }
    const c = bloom.getContext('2d')!
    c.clearRect(0, 0, w, h)
    c.imageSmoothingQuality = 'high'
    c.drawImage(cv, 0, 0, w, h)
    ctx.imageSmoothingQuality = 'high'
    ctx.globalAlpha = l.light.dark ? 0.85 : 0.5
    ctx.drawImage(bloom, 0, 0, w * 5, h * 5)
    ctx.globalAlpha = 1
  }

  return { play, frame, settle, clear, sweep }
}

/**
 * Starlight as gold dust with weight: it falls, piles up on the element's top edge, slides off its corners and
 * is blown away. The canvas overlays the target and should leave room around it.
 */
export function useStarlight(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<StarlightOptions> = {},
) {
  return useStarlightStage(canvas, target, options, createEngine())
}

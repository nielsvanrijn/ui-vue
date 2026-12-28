export const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Grid points outside the box on every side, so the surface is smooth up to its edges */
export const PAD = 2
const CELL = 8
const MAX_CELLS = 22_000
/** Noise time between two stored terrains; in between they are blended */
const KEY = 0.02


/** A box in px: centre and half size */
export interface Box { x: number, y: number, hw: number, hh: number }

export interface Peak extends Box {
  key: unknown
  /** Half the height of the element it rises under */
  under: number
  /** Reach of the slopes in px, and height as a part of the whole range */
  size: number
  height: number
  /** How far it has risen, easing towards `goal` without overshoot */
  up: number
  speed: number
  goal: number
  stay: number
  held: boolean
  turn: number
}

export interface Spot { h: number, gx: number, gy: number }

const boxDistance = (o: Box, x: number, y: number, r: number) => {
  const qx = Math.abs(x - o.x) - o.hw + r
  const qy = Math.abs(y - o.y) - o.hh + r
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
}

/** Smooth noise in x, y and time, about -1 to 1 */
let next = Math.random
function createNoise(seed: number) {
  let s = Math.floor(seed * 7919) >>> 0 || 1
  const random = () => {
    s = (s + 0x6D2B79F5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const order = new Uint8Array(512)
  const slopes = new Float32Array(256 * 3)
  for (let i = 0; i < 256; i++) {
    order[i] = i
    const z = random() * 2 - 1
    const a = random() * Math.PI * 2
    const r = Math.sqrt(1 - z * z)
    slopes.set([Math.cos(a) * r, Math.sin(a) * r, z], i * 3)
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const swap = order[i]!
    order[i] = order[j]!
    order[j] = swap
  }
  order.copyWithin(256, 0, 256)
  next = random
  const corner = (n: number, x: number, y: number, z: number) => slopes[n * 3]! * x + slopes[n * 3 + 1]! * y + slopes[n * 3 + 2]! * z
  const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
  return (x: number, y: number, z: number) => {
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    const iz = Math.floor(z)
    const fx = x - ix
    const fy = y - iy
    const fz = z - iz
    const u = ease(fx)
    const v = ease(fy)
    const w = ease(fz)
    let sum = 0
    for (let k = 0; k < 2; k++) {
      const pz = order[(iz + k) & 255]!
      const a = order[pz + (iy & 255)]!
      const b = order[pz + ((iy + 1) & 255)]!
      const z1 = fz - k
      const top = corner(order[a + (ix & 255)]!, fx, fy, z1) * (1 - u) + corner(order[a + ((ix + 1) & 255)]!, fx - 1, fy, z1) * u
      const low = corner(order[b + (ix & 255)]!, fx, fy - 1, z1) * (1 - u) + corner(order[b + ((ix + 1) & 255)]!, fx - 1, fy - 1, z1) * u
      sum += (top + (low - top) * v) * (k ? w : 1 - w)
    }
    return sum * 1.5
  }
}

/**
 * The height field on a coarse grid. Heights run from about 0 to 1. The terrain is slowly changing noise;
 * peaks push up through it. Everything follows from the seed.
 */
export class Land {
  w = 0
  h = 0
  cell = CELL
  nx = 0
  ny = 0
  heights = new Float32Array(0)
  readonly peaks: Peak[] = []
  /** Something moves faster than the slow drift */
  busy = false
  /** Size of the hills relative to a wide box */
  scale = 1
  private noise: ReturnType<typeof createNoise>
  private time: number
  private keys: [Float32Array, Float32Array, Float32Array] = [new Float32Array(0), new Float32Array(0), new Float32Array(0)]
  /** Place between the first two keys, and rows done of the third */
  private at = 0
  private rows = 0
  private surge = 0
  private calmBoxes: Box[] = []
  private calm = new Float32Array(0)
  private shelf = 0.5
  /** The level ground has yet to find its height, without a visible move */
  private fresh = true
  /** Seeded, so the same seed gives the same map and the same peaks */
  readonly random: () => number

  constructor(seed: number) {
    this.noise = createNoise(seed)
    this.random = next
    this.time = 3 + (seed % 97)
  }

  resize(w: number, h: number) {
    if (w === this.w && h === this.h) return
    this.w = w
    this.h = h
    this.cell = Math.max(CELL, Math.sqrt(w * h / MAX_CELLS))
    this.scale = 0.74 + 0.26 * smooth(360, 1100, w)
    this.nx = Math.ceil(w / this.cell) + 1 + PAD * 2
    this.ny = Math.ceil(h / this.cell) + 1 + PAD * 2
    const n = this.nx * this.ny
    this.heights = new Float32Array(n)
    this.keys = [new Float32Array(n), new Float32Array(n), new Float32Array(n)]
    this.at = 0
    this.fill(0, this.ny, this.time, this.keys[0])
    this.fill(0, this.ny, this.time + KEY, this.keys[1])
    this.rows = 0
    this.level()
  }

  /** Keeps these boxes free of lines: the terrain is level there and the contours bend round them */
  setCalm(boxes: Box[]) {
    if (boxes.length !== this.calmBoxes.length) this.fresh = true
    this.calmBoxes = boxes
    this.level()
  }

  private level() {
    this.calm = new Float32Array(this.calmBoxes.length ? this.nx * this.ny : 0)
    const reach = 84 * this.scale
    const near = new Float32Array(this.calm.length)
    for (const o of this.calmBoxes) {
      this.around(o, reach + 30, (i, x, y) => {
        near[i]! += Math.exp(-(boxDistance(o, x, y, o.hh) + 5 * Math.sin(x / 37) + 5 * Math.sin(y / 29 + 1)) / 14)
      })
    }
    // The boxes melt into one soft shape, so no contour traces their corners
    for (let i = 0; i < near.length; i++) if (near[i]) this.calm[i] = 1 - smooth(10, reach, -14 * Math.log(near[i]!))
  }

  private fill(from: number, to: number, time: number, key: Float32Array) {
    const { nx, cell, noise } = this
    const a = 1 / (205 * this.scale)
    const b = a * 2.15
    for (let j = from; j < to; j++) {
      const y = (j - PAD) * cell - this.h / 2
      for (let i = 0; i < nx; i++) {
        const x = (i - PAD) * cell - this.w / 2
        key[j * nx + i] = 0.5 + 0.62 * noise(x * a + 40.3, y * a + 17.7, time) + 0.17 * noise((x * 0.8 - y * 0.6) * b + 91.1, (x * 0.6 + y * 0.8) * b + 63.4, time * 1.4 + 31.5)
      }
    }
  }

  /** Calls back for every grid point within `reach` of a box, with its place in px */
  private around(o: Box, reach: number, each: (index: number, x: number, y: number) => void) {
    const { cell, nx, ny } = this
    const i1 = Math.min(nx - 1, Math.ceil((o.x + o.hw + reach) / cell) + PAD)
    const j1 = Math.min(ny - 1, Math.ceil((o.y + o.hh + reach) / cell) + PAD)
    for (let j = Math.max(0, Math.floor((o.y - o.hh - reach) / cell) + PAD); j <= j1; j++) {
      for (let i = Math.max(0, Math.floor((o.x - o.hw - reach) / cell) + PAD); i <= i1; i++) each(j * nx + i, (i - PAD) * cell, (j - PAD) * cell)
    }
  }

  /** Lets time run ahead for a moment, so the terrain turns into another one */
  hurry(power: number) {
    this.surge = Math.min(1.5, this.surge + power)
  }

  raise(key: unknown, box: Box, under: number, power: number, stay: number, held: boolean): Peak {
    let peak = this.peaks.find(o => o.key === key)
    if (!peak) {
      peak = { ...box, key, under, size: 0, height: 0, up: 0, speed: 0, goal: 1, stay, held, turn: this.random() * 6 }
      this.peaks.push(peak)
    }
    Object.assign(peak, box, { under, size: 66 * this.scale, height: 0.54 * power, goal: 1, stay, held })
    return peak
  }

  private drift(by: number) {
    this.at += by / KEY
    const { keys } = this
    while (this.at >= 1) {
      this.fill(this.rows, this.ny, this.time + KEY * 2, keys[2])
      this.keys = [keys[1], keys[2], keys[0]]
      ;[keys[0], keys[1], keys[2]] = this.keys
      this.time += KEY
      this.at--
      this.rows = 0
    }
    // The next terrain is worked out a few rows per frame
    const rows = Math.min(this.ny, Math.ceil((this.at + 0.1) * this.ny))
    if (rows > this.rows) this.fill(this.rows, rows, this.time + KEY * 2, keys[2])
    this.rows = Math.max(this.rows, rows)
  }

  /** Moves everything on by `dt` seconds. `rate` is the speed of the drift, 0 for none. */
  step(dt: number, rate: number, levels: number) {
    this.surge = this.surge < 0.01 ? 0 : this.surge * Math.exp(-dt * 1.5)
    if (rate || this.surge) this.drift(dt * (0.05 * rate + 0.62 * this.surge * smooth(0, 0.5, this.surge)))
    let moving = false
    for (let n = this.peaks.length - 1; n >= 0; n--) {
      const o = this.peaks[n]!
      if (o.goal && !o.held && (o.stay -= dt) <= 0) o.goal = 0
      // Critically damped: it rises and sinks smoothly, never past its goal
      const w = o.goal ? 2.6 : 1.4
      o.speed += ((o.goal - o.up) * w * w - 2 * w * o.speed) * dt
      o.up += o.speed * dt
      if (Math.abs(o.goal - o.up) + Math.abs(o.speed) > 0.01 || (o.goal && !o.held)) moving = true
      if (!o.goal && o.up < 0.004) this.peaks.splice(n, 1)
    }
    this.busy = moving || this.surge > 0
    this.compose(levels, dt)
  }

  private compose(levels: number, dt: number) {
    const { heights, calm, keys: [a, b], at } = this
    if (!calm.length) for (let i = 0; i < heights.length; i++) heights[i] = a[i]! + (b[i]! - a[i]!) * at
    else {
      let sum = 0
      let weight = 1e-6
      for (let i = 0; i < heights.length; i++) {
        if (calm[i]! < 0.9) continue
        sum += a[i]!
        weight++
      }
      // The level ground lies halfway between two lines, and only moves on once the land around it has
      const snap = this.fresh || !dt
      this.fresh = false
      const mean = (sum / weight - 0.5) * levels
      const now = (this.shelf - 0.5) * levels
      const goal = Math.abs(mean - now) > 0.85 || snap ? Math.floor(mean) + 0.5 : Math.floor(now) + 0.5
      this.shelf += (0.5 + goal / levels - this.shelf) * (snap ? 1 : 1 - Math.exp(-dt * 2.5))
      for (let i = 0; i < heights.length; i++) {
        const m = calm[i]!
        const t = a[i]! + (b[i]! - a[i]!) * at
        heights[i] = t + (this.shelf - t) * m
      }
    }
    // A peak smooths the land it stands on, so its rings close round it
    const ground = calm.length ? this.shelf : 0.5
    for (const o of this.peaks) {
      const near = this.calmAt(o.x, o.y) < 0.6 ? 26 : 0
      this.around(o, o.size * 3.4, (i, x, y) => {
        const angle = Math.atan2(y - o.y, x - o.x)
        // Slightly uneven, so the rings look like land and not like circles
        const d = Math.max(0, boxDistance(o, x, y, Math.min(o.hw, o.hh))) * (1 + 0.11 * Math.sin(2 * angle + o.turn) + 0.06 * Math.sin(3 * angle - o.turn * 2))
        // Round its own target a peak stays whole; only further out it gives way to calm ground
        const f = Math.exp(-d * d / (2 * o.size * o.size)) * o.up * (1 - (calm[i] ?? 0) * (near ? smooth(0, near, d) : 1))
        const level = 0.9 * Math.min(1, o.up) * Math.exp(-d * d / (3.4 * o.size * o.size))
        heights[i] = heights[i]! + (ground - heights[i]!) * level + o.height * f
      })
    }
  }

  /** How much a place is kept clear, 0–1 */
  calmAt(x: number, y: number) {
    return this.calm[clamp(Math.round(y / this.cell) + PAD, 0, this.ny - 1) * this.nx + clamp(Math.round(x / this.cell) + PAD, 0, this.nx - 1)] ?? 0
  }

  /** A random place away from the edges, calm ground and other peaks */
  open() {
    let best = { x: this.w / 2, y: this.h / 2 }
    let most = -Infinity
    for (let n = 0; n < 24; n++) {
      const x = this.w * (0.12 + 0.76 * this.random())
      const y = this.h * (0.16 + 0.68 * this.random())
      const room = Math.min(160, ...this.peaks.map(o => Math.hypot(o.x - x, o.y - y))) - 400 * this.calmAt(x, y)
      if (room > most) {
        most = room
        best = { x, y }
      }
    }
    return best
  }

  /** Height and slope (per px) at a place, on the same smooth surface as the shader draws */
  sample(x: number, y: number, out: Spot) {
    const px = clamp(x / this.cell + PAD, 1, this.nx - 3.001)
    const py = clamp(y / this.cell + PAD, 1, this.ny - 3.001)
    const i = Math.floor(px)
    const j = Math.floor(py)
    weigh(px - i, wx, dx)
    weigh(py - j, wy, dy)
    out.h = out.gx = out.gy = 0
    for (let m = 0; m < 4; m++) {
      let row = 0
      let slope = 0
      for (let n = 0; n < 4; n++) {
        const v = this.heights[(j + m - 1) * this.nx + i + n - 1]!
        row += v * wx[n]!
        slope += v * dx[n]!
      }
      out.h += row * wy[m]!
      out.gx += slope * wy[m]! / this.cell
      out.gy += row * dy[m]! / this.cell
    }
    return out
  }
}

const wx = new Float64Array(4)
const wy = new Float64Array(4)
const dx = new Float64Array(4)
const dy = new Float64Array(4)
/** Weights of a cubic B-spline and of its slope */
function weigh(f: number, w: Float64Array, d: Float64Array) {
  const g = 1 - f
  w[0] = g * g * g / 6
  w[1] = (3 * f * f * f - 6 * f * f + 4) / 6
  w[2] = (3 * g * g * g - 6 * g * g + 4) / 6
  w[3] = f * f * f / 6
  d[0] = -g * g / 2
  d[1] = (3 * f * f - 4 * f) / 2
  d[2] = (-3 * g * g + 4 * g) / 2
  d[3] = f * f / 2
}

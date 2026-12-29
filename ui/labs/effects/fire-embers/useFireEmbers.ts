import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { watchOnScreen } from '../../../motion'
import { createClipFade } from '../clip'
import { densityOf, pointOf, rectOf, scaleOf } from '../space'

export interface FireOptions {
  /** Any CSS colour to tint the fire with; leave empty for the fire palette */
  color?: string
  /** Scales the fire, 0–2 */
  intensity?: number
}

export interface FireOrigin {
  x: number
  y: number
}

/**
 * - `blaze`: the whole top edge catches fire, spreading from the press point
 * - `ignite`: a fuse runs round the outline from the press point both ways, setting the edge alight
 * - `flare`: a quick jet from one point on the top edge, for buttons
 * - `douse`: puts the fire out; the outline cools from orange to dark red under a puff of smoke
 */
export type FirePreset = 'blaze' | 'ignite' | 'flare' | 'douse'

export interface FireBurst {
  preset?: FirePreset
  /** Colour for this burst only; defaults to the options' colour */
  color?: string
  /** Another element under the same canvas to burn around; defaults to the composable's target */
  target?: HTMLElement
  /** Intensity for this burst only, 0–2 */
  intensity?: number
}

interface Rgb { r: number, g: number, b: number }

interface Geometry {
  w: number
  h: number
  radius: number
  perimeter: number
  /** Offset of the element inside the canvas, in CSS px */
  ox: number
  oy: number
}

interface EdgePoint { x: number, y: number, nx: number, ny: number }

/** One trigger, burning along the outline from `s0` outwards */
interface Burn {
  preset: FirePreset
  s0: number
  age: number
  dur: number
  /** px/s the fire spreads at along the outline */
  speed: number
  power: number
}

/** The burning outline of one element: fuel and coal temperature sampled along it */
interface Fire {
  el: HTMLElement
  css: string
  look: Look
  g: Geometry
  n: number
  /** Px of outline per sample */
  step: number
  x: Float32Array
  y: Float32Array
  nx: Float32Array
  ny: Float32Array
  /** How hard each sample burns right now, 0–1.5 */
  fuel: Float32Array
  /** Temperature of the glowing outline, 0–1 */
  coal: Float32Array
  burns: Burn[]
  level: number
  /** Eased smoulder level */
  heat: number
  reduced: boolean
  /** The last step changed nothing, so neither will the next */
  still: boolean
}

const TAU = Math.PI * 2
const COAL_STEPS = 64

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const mix = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })
const rgba = (c: Rgb, a: number) => `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${clamp01(a).toFixed(3)})`
const hex = (h: string): Rgb => ({ r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) })
const WHITE = { r: 255, g: 255, b: 255 }
const BLACK = { r: 0, g: 0, b: 0 }

function rampColor(stops: Rgb[], t: number): Rgb {
  const x = clamp01(t) * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(x))
  return mix(stops[i]!, stops[i + 1]!, x - i)
}

const HASH = new Float32Array(1024)
for (let i = 0; i < 1024; i++) {
  const v = Math.sin(i * 127.1 + 11.7) * 43758.5453
  HASH[i] = v - Math.floor(v)
}

/** Smooth 2D value noise, 0–1 */
function noise(x: number, y: number) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const fx = x - xi
  const fy = y - yi
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const a = HASH[(xi + yi * 57) & 1023]!
  const b = HASH[(xi + 1 + yi * 57) & 1023]!
  const c = HASH[(xi + (yi + 1) * 57) & 1023]!
  const d = HASH[(xi + 1 + (yi + 1) * 57) & 1023]!
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

/** Resolves any CSS colour (vars, oklch, …) to RGB by painting it */
function resolveColor(host: Element, css: string): Rgb | undefined {
  const probe = document.createElement('span')
  probe.style.color = css
  probe.style.display = 'none'
  host.appendChild(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  if (!computed) return undefined
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!c) return undefined
  c.fillStyle = '#000'
  c.fillStyle = computed
  c.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data
  return a ? { r: r!, g: g!, b: b! } : undefined
}

function isDark(host: Element) {
  const bg = getComputedStyle(host).getPropertyValue('--ui-bg').trim()
  const rgb = bg ? resolveColor(host, bg) : undefined
  if (rgb) return 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b < 128
  return matchMedia('(prefers-color-scheme: dark)').matches
}

/** Point and outward normal at arc length `s` along a rounded rect, clockwise from the top-left */
function edgeAt(g: Geometry, s: number): EdgePoint {
  const { w, h, radius: r } = g
  const arc = (Math.PI / 2) * r
  const segs = [w - 2 * r, arc, h - 2 * r, arc, w - 2 * r, arc, h - 2 * r, arc]
  let d = ((s % g.perimeter) + g.perimeter) % g.perimeter
  let i = 0
  while (i < 7 && d > segs[i]!) d -= segs[i++]!
  const corner = (cx: number, cy: number, from: number) => {
    const a = from + (r ? d / r : 0)
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) }
  }
  switch (i) {
    case 0: return { x: r + d, y: 0, nx: 0, ny: -1 }
    case 1: return corner(w - r, r, -Math.PI / 2)
    case 2: return { x: w, y: r + d, nx: 1, ny: 0 }
    case 3: return corner(w - r, h - r, 0)
    case 4: return { x: w - r - d, y: h, nx: 0, ny: 1 }
    case 5: return corner(r, h - r, Math.PI / 2)
    case 6: return { x: 0, y: h - r - d, nx: -1, ny: 0 }
    default: return corner(r, r, Math.PI)
  }
}

function nearestEdge(g: Geometry, x: number, y: number) {
  // Push presses inside the element out past the edge along the ray from its centre
  const dx = (x - g.w / 2) / (g.w / 2)
  const dy = (y - g.h / 2) / (g.h / 2)
  const k = 1.5 / Math.max(Math.abs(dx), Math.abs(dy), 0.01)
  if (k > 1) {
    x = g.w / 2 + dx * k * (g.w / 2)
    y = g.h / 2 + dy * k * (g.h / 2)
  }
  let best = 0
  let dist = Infinity
  for (let i = 0; i < 128; i++) {
    const s = (i / 128) * g.perimeter
    const p = edgeAt(g, s)
    const d = (p.x - x) ** 2 + (p.y - y) ** 2
    if (d < dist) {
      dist = d
      best = s
    }
  }
  return best
}

function softSprite(color: Rgb, falloff: [number, number][]) {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')!
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  for (const [at, a] of falloff) grad.addColorStop(at, rgba(color, a))
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 64)
  return c
}

/** Colour strings for the outline by temperature, dark red and faint up to near-white */
function coalStyles(stops: Rgb[]) {
  return Array.from({ length: COAL_STEPS + 1 }, (_, i) => {
    const t = i / COAL_STEPS
    return rgba(rampColor(stops, 1 - t ** 0.85), Math.min(1, t * 1.7) ** 1.2)
  })
}

function sampleOutline(f: Fire) {
  const { g } = f
  f.n = Math.max(48, Math.min(400, Math.round(g.perimeter / 3)))
  f.step = g.perimeter / f.n
  for (const key of ['x', 'y', 'nx', 'ny', 'fuel', 'coal'] as const) {
    if (f[key].length !== f.n) f[key] = new Float32Array(f.n)
  }
  for (let i = 0; i < f.n; i++) {
    const p = edgeAt(g, i * f.step)
    f.x[i] = p.x
    f.y[i] = p.y
    f.nx[i] = p.nx
    f.ny[i] = p.ny
  }
}

/** Quick catch, long uneven burn-down */
const envelope = (t: number) => t <= 0 || t >= 1 ? 0 : t < 0.14 ? smooth(0, 0.14, t) : (1 - (t - 0.14) / 0.86) ** 1.25

/** Advances the burns of one outline and leaves the result in `fuel` and `coal` */
function burnOutline(f: Fire, dt: number, time: number) {
  const { g, n } = f
  f.heat += (f.level - f.heat) * (1 - Math.exp(-dt * 3))
  if (f.level === 0 && f.heat < 0.01) f.heat = 0
  if (Math.abs(f.level - f.heat) < 0.002) f.heat = f.level
  let changed = f.heat !== f.level
  for (let k = f.burns.length - 1; k >= 0; k--) {
    const b = f.burns[k]!
    b.age += dt
    if (b.age > b.dur * 1.3 + g.perimeter / 2 / b.speed) f.burns.splice(k, 1)
  }
  // Flames from the smoulder start at about a third of its range
  const low = f.reduced ? 0 : smooth(0.25, 1, f.heat)
  for (let i = 0; i < n; i++) {
    const s = i * f.step
    const top = clamp01((-f.ny[i]! - 0.2) / 0.6)
    let fuel = 0
    if (low && top) fuel = low * top * (0.12 + 0.75 * smooth(0.35, 0.85, noise(s * 0.035 + 3, time * 0.7)))
    for (const b of f.burns) {
      if (f.reduced) continue
      let d = Math.abs(s - b.s0) % g.perimeter
      d = Math.min(d, g.perimeter - d)
      const local = b.age - d / b.speed
      if (local <= 0) continue
      if (b.preset === 'flare') fuel += b.power * envelope(local / b.dur) * Math.exp(-((d / 11) ** 2))
      else {
        const rough = 0.75 + 0.5 * noise(s * 0.05 + b.s0, 7)
        const where = b.preset === 'blaze' ? top : 0.55 + 0.45 * top
        fuel += b.power * where * envelope(local / (b.dur * rough))
      }
    }
    f.fuel[i] = Math.min(1.6, fuel)
    // Coals glow and cool in patches rather than as one even line
    const patch = noise(s * 0.11, 3)
    const shimmer = f.reduced ? 0.5 : noise(s * 0.06 + 9, time * 1.1)
    const hold = f.heat * (0.32 + 0.38 * f.heat + 0.3 * shimmer * f.heat) * (0.55 + 0.45 * clamp01(0.5 - f.ny[i]! * 0.5))
    const was = f.coal[i]!
    f.coal[i] = Math.max(was * Math.exp(-dt * (1.5 + 2.2 * patch)), hold, Math.min(1, fuel * 1.15))
    if (f.coal[i] !== was) changed = true
  }
  f.still = f.reduced && !changed
}

/** Is anything left to show on this outline? */
function burning(f: Fire) {
  if (f.level > 0 || f.heat > 0 || f.burns.length) return true
  for (let i = 0; i < f.n; i++) if (f.coal[i]! > 0.03) return true
  return false
}

/** The glowing outline in one seamless stroke: a conic gradient carries the temperature round it */
function strokeCoals(ctx: CanvasRenderingContext2D, f: Fire, passes: [width: number, alpha: number][]) {
  const { g } = f
  const cx = g.w / 2
  const cy = g.h / 2
  const grad = ctx.createConicGradient(-Math.PI / 2, g.ox + cx, g.oy + cy)
  const { coals } = f.look
  const every = Math.max(1, Math.round(5 / f.step))
  let first = 0
  let best = Infinity
  for (let i = 0; i < f.n; i += every) {
    const at = ((Math.atan2(f.y[i]! - cy, f.x[i]! - cx) + Math.PI / 2 + TAU) % TAU) / TAU
    if (at < best) {
      best = at
      first = i
    }
    grad.addColorStop(at, coals[Math.round(clamp01(f.coal[i]!) * COAL_STEPS)]!)
  }
  const seam = coals[Math.round(clamp01(f.coal[first]!) * COAL_STEPS)]!
  grad.addColorStop(0, seam)
  grad.addColorStop(1, seam)
  ctx.strokeStyle = grad
  for (const [width, alpha] of passes) {
    ctx.globalAlpha = alpha
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.roundRect(g.ox, g.oy, g.w, g.h, g.radius)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

/** Everything that depends on the palette, built once per colour */
interface Look {
  stops: Rgb[]
  coals: string[]
  /** Packed ABGR flame colour by temperature */
  flame: Uint32Array
  smoke: Uint32Array
  sprites: HTMLCanvasElement[]
}

interface Ember {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
  phase: number
  look: Look
}

const FIRE_DARK = ['#fff6d5', '#ffd76a', '#ffa127', '#f9640f', '#cf2c08', '#6b1004'].map(hex)
const FIRE_LIGHT = ['#ffd84a', '#ffb81c', '#ff8e0d', '#fb650b', '#ec420c', '#d42f10'].map(hex)

const MAX_EMBERS = 160
/** Upper bound on heat cells, so big elements get coarser cells rather than slower frames */
const MAX_CELLS = 42000
const PRESSURE_STEPS = 14
const LUT = 256

function buildLook(tint: Rgb | undefined, dark: boolean): Look {
  let stops: Rgb[]
  if (!tint) stops = dark ? FIRE_DARK : FIRE_LIGHT
  else if (dark) stops = [mix(tint, WHITE, 0.88), mix(tint, WHITE, 0.5), mix(tint, WHITE, 0.12), tint, mix(tint, BLACK, 0.35), mix(tint, BLACK, 0.7)]
  else stops = [mix(tint, WHITE, 0.4), mix(tint, WHITE, 0.15), tint, mix(tint, BLACK, 0.08), mix(tint, BLACK, 0.16), mix(tint, BLACK, 0.28)]
  const flame = new Uint32Array(LUT)
  const smoke = new Uint32Array(LUT)
  const grey = dark ? { r: 150, g: 142, b: 136 } : { r: 92, g: 84, b: 80 }
  const pack = (c: Rgb, a: number) => ((Math.round(a * 255) << 24) | ((c.b | 0) << 16) | ((c.g | 0) << 8) | (c.r | 0)) >>> 0
  for (let i = 0; i < LUT; i++) {
    const t = i / (LUT - 1)
    // A firm lower threshold gives the flames an edge instead of a haze
    flame[i] = pack(rampColor(stops, 1 - smooth(0.02, 0.95, t) ** 0.9), dark ? smooth(0.03, 0.42, t) ** 1.2 : smooth(0.05, 0.4, t) * 0.94)
    smoke[i] = pack(grey, t * (dark ? 0.6 : 0.42))
  }
  const falloff: [number, number][] = [[0, 1], [0.18, 0.5], [0.5, 0.14], [1, 0]]
  return { stops, coals: coalStyles(dark ? stops.slice(1) : stops), flame, smoke, sprites: [0.12, 0.35, 0.55, 0.75].map(t => softSprite(rampColor(stops, t), falloff)) }
}

/**
 * A small 2D gas simulation (semi-Lagrangian advection, buoyancy, vorticity confinement, pressure projection).
 * Heat and smoke live on a grid twice as fine as the velocity. Elements are solid, so the flow wraps round them.
 */
class Gas {
  heat: Float32Array
  smoke: Float32Array
  private heatNext: Float32Array
  private smokeNext: Float32Array
  u: Float32Array
  v: Float32Array
  private un: Float32Array
  private vn: Float32Array
  private p: Float32Array
  private div: Float32Array
  private curl: Float32Array
  private push: Float32Array
  /** Updraft per column, 0–1.5: burning columns pull air up with them */
  private draft: Float32Array
  private draftNext: Float32Array
  private solid: Uint8Array
  /** 0 inside an element, 1 in the open, soft at the edge */
  private open: Float32Array
  private solidKey = ''
  hot = 0
  smoky = 0
  readonly fine: HTMLCanvasElement
  readonly haze: HTMLCanvasElement
  private fineImg: ImageData
  private hazeImg: ImageData
  private finePx: Uint32Array
  private hazePx: Uint32Array

  constructor(readonly w: number, readonly h: number, readonly cell: number) {
    const n = w * h
    const m = n * 4
    this.heat = new Float32Array(m)
    this.heatNext = new Float32Array(m)
    this.open = new Float32Array(m).fill(1)
    this.smoke = new Float32Array(n)
    this.smokeNext = new Float32Array(n)
    this.u = new Float32Array(n)
    this.v = new Float32Array(n)
    this.un = new Float32Array(n)
    this.vn = new Float32Array(n)
    this.p = new Float32Array(n)
    this.div = new Float32Array(n)
    this.curl = new Float32Array(n)
    this.push = new Float32Array(n)
    this.draft = new Float32Array(w)
    this.draftNext = new Float32Array(w)
    this.solid = new Uint8Array(n)
    this.fine = document.createElement('canvas')
    this.fine.width = w * 2
    this.fine.height = h * 2
    this.haze = document.createElement('canvas')
    this.haze.width = w
    this.haze.height = h
    this.fineImg = new ImageData(w * 2, h * 2)
    this.hazeImg = new ImageData(w, h)
    this.finePx = new Uint32Array(this.fineImg.data.buffer)
    this.hazePx = new Uint32Array(this.hazeImg.data.buffer)
  }

  /** Marks the elements as solid */
  block(fires: Fire[]) {
    let key = ''
    for (const f of fires) key += `${f.g.ox.toFixed(1)},${f.g.oy.toFixed(1)},${f.g.w},${f.g.h};`
    if (key === this.solidKey || !key) return
    this.solidKey = key
    const { w, h, cell } = this
    this.open.fill(1)
    this.solid.fill(0)
    const sd = (g: Geometry, x: number, y: number) => {
      const qx = Math.abs(x - g.ox - g.w / 2) - g.w / 2 + g.radius
      const qy = Math.abs(y - g.oy - g.h / 2) - g.h / 2 + g.radius
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - g.radius
    }
    for (const { g } of fires) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (sd(g, (x + 0.5) * cell, (y + 0.5) * cell) < -cell * 0.4) this.solid[y * w + x] = 1
      for (let y = 0; y < h * 2; y++) {
        for (let x = 0; x < w * 2; x++) {
          const i = y * w * 2 + x
          this.open[i] = Math.min(this.open[i]!, smooth(-1.2, 0.4, sd(g, (x + 0.5) * cell / 2, (y + 0.5) * cell / 2)))
        }
      }
    }
  }

  /** Adds heat and momentum at a canvas position in px */
  feed(x: number, y: number, heat: number, vx: number, vy: number, dt: number) {
    const { w, h, cell } = this
    const c = cell / 2
    const fx = Math.floor(x / c)
    const fy = Math.floor(y / c)
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const gx = fx + i
        const gy = fy + j
        if (gx < 1 || gy < 1 || gx >= w * 2 - 1 || gy >= h * 2 - 1) continue
        const k = gy * w * 2 + gx
        const to = heat * (j ? 0.85 : 1)
        if (this.heat[k]! < to) this.heat[k] = this.heat[k]! + (to - this.heat[k]!) * Math.min(1, dt * 40)
      }
    }
    const cx = Math.floor(x / cell)
    const cy = Math.floor(y / cell)
    if (cx < 1 || cy < 1 || cx >= w - 1 || cy >= h - 1) return
    const k = cy * w + cx
    const a = Math.min(1, dt * 14)
    this.u[k] = this.u[k]! + (vx - this.u[k]!) * a
    this.v[k] = this.v[k]! + (vy - this.v[k]!) * a
    this.push[k] = heat * 26
    this.draftNext[cx] = Math.max(this.draftNext[cx]!, heat)
  }

  puff(x: number, y: number, amount: number, radius: number) {
    const { w, h, cell } = this
    const r = Math.ceil(radius / cell)
    const cx = Math.round(x / cell)
    const cy = Math.round(y / cell)
    for (let j = -r; j <= r; j++) {
      for (let i = -r; i <= r; i++) {
        const gx = cx + i
        const gy = cy + j
        if (gx < 1 || gy < 1 || gx >= w - 1 || gy >= h - 1) continue
        const d = Math.hypot(i, j) / (r + 0.01)
        if (d < 1 && !this.solid[gy * w + gx]) this.smoke[gy * w + gx] = Math.min(1.4, this.smoke[gy * w + gx]! + amount * (1 - d * d))
      }
    }
    if (cx > 0 && cy > 0 && cx < w && cy < h) this.v[cy * w + cx] = this.v[cy * w + cx]! - 60 * amount
  }

  /** Velocity in px/s at a canvas position */
  flow(x: number, y: number, field: Float32Array) {
    const cx = Math.max(0, Math.min(this.w - 1, Math.floor(x / this.cell)))
    const cy = Math.max(0, Math.min(this.h - 1, Math.floor(y / this.cell)))
    return field[cy * this.w + cx]!
  }

  private advect(src: Float32Array, dst: Float32Array, dt: number, damp: number) {
    const { w, h, u, v, solid } = this
    const k = dt / this.cell
    const mx = w - 1.001
    const my = h - 1.001
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        if (solid[i]) {
          dst[i] = 0
          continue
        }
        let sx = x - u[i]! * k
        let sy = y - v[i]! * k
        sx = sx < 0 ? 0 : sx > mx ? mx : sx
        sy = sy < 0 ? 0 : sy > my ? my : sy
        const xi = sx | 0
        const yi = sy | 0
        const fx = sx - xi
        const fy = sy - yi
        const j = yi * w + xi
        const a = src[j]! + (src[j + 1]! - src[j]!) * fx
        const b = src[j + w]! + (src[j + w + 1]! - src[j + w]!) * fx
        dst[i] = (a + (b - a) * fy) * damp
      }
    }
  }

  step(dt: number, time: number) {
    const { w, h, cell, solid } = this
    let { u, v } = this
    const W = w * 2

    // The updraft builds and fades slowly and spreads to neighbouring columns
    const { draft, draftNext } = this
    for (let x = 1; x < w - 1; x++) {
      const near = Math.max(draftNext[x]!, draft[x - 1]! * 0.95, draft[x + 1]! * 0.95)
      draft[x] = draft[x]! + (near - draft[x]!) * Math.min(1, dt * (near > draft[x]! ? 40 : 2.2))
    }
    draftNext.fill(0)
    for (let y = 1, i = w + 1; y < h - 1; y++, i += 2) {
      for (let x = 1; x < w - 1; x++, i++) {
        const to = -150 * draft[x]!
        if (to < -4 && !solid[i] && v[i]! > to) v[i] = v[i]! + (to - v[i]!) * Math.min(1, dt * 14)
      }
    }

    // Buoyancy, plus a slow sideways breeze that bends the flames
    for (let y = 1, i = w + 1; y < h - 1; y++, i += 2) {
      for (let x = 1; x < w - 1; x++, i++) {
        if (solid[i]) continue
        const t = this.heat[y * 2 * W + x * 2]! + this.heat[(y * 2 + 1) * W + x * 2 + 1]!
        const s = this.smoke[i]!
        if (t < 0.01 && s < 0.01) continue
        v[i] = v[i]! - (t * 760 + s * 110) * dt
        u[i] = u[i]! + (noise(x * 0.12 + 40, y * 0.1 + time * 3.4) - 0.5) * (t * 2100 + s * 220) * dt
      }
    }

    // Vorticity confinement puts back the small curls the coarse grid smooths away
    const { curl } = this
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) curl[i] = (v[i + 1]! - v[i - 1]! - u[i + w]! + u[i - w]!) * 0.5
    }
    for (let y = 2; y < h - 2; y++) {
      for (let x = 2, i = y * w + 2; x < w - 2; x++, i++) {
        if (solid[i]) continue
        const gx = Math.abs(curl[i + 1]!) - Math.abs(curl[i - 1]!)
        const gy = Math.abs(curl[i + w]!) - Math.abs(curl[i - w]!)
        const len = Math.sqrt(gx * gx + gy * gy) + 0.001
        const f = 5 * dt * curl[i]!
        u[i] = u[i]! + (gy / len) * f
        v[i] = v[i]! - (gx / len) * f
      }
    }

    const damp = Math.exp(-1.1 * dt)
    this.advect(u, this.un, dt, damp)
    this.advect(v, this.vn, dt, damp)
    this.u = this.un
    this.v = this.vn
    this.un = u
    this.vn = v
    u = this.u
    v = this.v

    // Pressure projection; solids and their neighbours exchange no flow
    const { div, p } = this
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
        // Burning gas expands, which pushes the flames up and apart
        div[i] = solid[i] ? 0 : (u[i + 1]! - u[i - 1]! + v[i + w]! - v[i - w]!) * 0.5 - this.push[i]!
        p[i] = p[i]! * 0.8
      }
    }
    for (let k = 0; k < PRESSURE_STEPS; k++) {
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
          if (solid[i]) continue
          const c = p[i]!
          const l = solid[i - 1] ? c : p[i - 1]!
          const r = solid[i + 1] ? c : p[i + 1]!
          const t = solid[i - w] ? c : p[i - w]!
          const b = solid[i + w] ? c : p[i + w]!
          p[i] = c + ((l + r + t + b - div[i]!) * 0.25 - c) * 1.5
        }
      }
    }
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
        if (solid[i]) continue
        const c = p[i]!
        u[i] = u[i]! - ((solid[i + 1] ? c : p[i + 1]!) - (solid[i - 1] ? c : p[i - 1]!)) * 0.5
        v[i] = v[i]! - ((solid[i + w] ? c : p[i + w]!) - (solid[i - w] ? c : p[i - w]!)) * 0.5
      }
    }

    this.push.fill(0)

    this.advect(this.smoke, this.smokeNext, dt, Math.exp(-1.5 * dt))
    const s = this.smoke
    this.smoke = this.smokeNext
    this.smokeNext = s

    this.burn(dt, time, cell)
  }

  /** Carries the heat along on its finer grid; it burns off fastest where the noise is thin, which frays the tips */
  private burn(dt: number, time: number, cell: number) {
    const { w, h, u, v, open, smoke } = this
    const W = w * 2
    const H = h * 2
    const src = this.heat
    const dst = this.heatNext
    const k = dt / (cell / 2)
    const mx = W - 1.001
    const my = H - 1.001
    let hot = 0
    for (let y = 0, i = 0; y < H; y++) {
      const vy = Math.max(0, Math.min(h - 1.001, (y - 0.5) / 2))
      const y0 = vy | 0
      const ty = vy - y0
      const border = Math.min(1, (y + 1) / 12)
      for (let x = 0; x < W; x++, i++) {
        const o = open[i]!
        if (o <= 0) {
          dst[i] = 0
          continue
        }
        const vx = x < 1 ? 0 : x > W - 3 ? w - 1.001 : (x - 0.5) / 2
        const x0 = vx | 0
        const tx = vx - x0
        const j = y0 * w + x0
        const ua = u[j]! + (u[j + 1]! - u[j]!) * tx
        const ub = u[j + w]! + (u[j + w + 1]! - u[j + w]!) * tx
        const va = v[j]! + (v[j + 1]! - v[j]!) * tx
        const vb = v[j + w]! + (v[j + w + 1]! - v[j + w]!) * tx
        const du = ua + (ub - ua) * ty
        const dv = va + (vb - va) * ty
        let sx = x - du * k
        let sy = y - dv * k
        sx = sx < 0 ? 0 : sx > mx ? mx : sx
        sy = sy < 0 ? 0 : sy > my ? my : sy
        const xi = sx | 0
        const yi = sy | 0
        const q = yi * W + xi
        const fx = sx - xi
        const fy = sy - yi
        const a = src[q]! + (src[q + 1]! - src[q]!) * fx
        const b = src[q + W]! + (src[q + W + 1]! - src[q + W]!) * fx
        let t = a + (b - a) * fy
        if (t < 0.004) {
          dst[i] = 0
          continue
        }
        const fray = noise(x * 0.17, y * 0.07 + time * 9)
        const was = t
        // Heat that rolls sideways cools faster, which keeps the tips pointed instead of mushrooming
        const roll = Math.min(1, Math.abs(du) / (Math.abs(dv) + 40))
        t = Math.max(0, t - dt * (0.45 + 2.4 * fray * fray) * (0.7 + 0.5 * t) * (1 + 1.8 * roll * roll)) * (border < 1 ? 1 - (1 - border) * dt * 25 : 1)
        // The last of the heat leaves as smoke
        if (was < 0.2 && x & 1 && y & 1) {
          const c = (y >> 1) * w + (x >> 1)
          smoke[c] = Math.min(1, smoke[c]! + (was - t) * 0.5)
        }
        if (t > hot) hot = t
        dst[i] = t * (o < 1 ? 1 - (1 - o) * 0.5 : 1)
      }
    }
    this.heat = dst
    this.heatNext = src
    this.hot = hot
  }

  paint(look: Look) {
    const { heat, smoke, finePx, hazePx } = this
    for (let i = 0; i < heat.length; i++) {
      const t = heat[i]!
      finePx[i] = t < 0.01 ? 0 : look.flame[Math.min(LUT - 1, (t * 210) | 0)]!
    }
    this.fine.getContext('2d')!.putImageData(this.fineImg, 0, 0)
    let smoky = 0
    const { w } = this
    for (let i = 0; i < smoke.length; i++) {
      const s = smoke[i]!
      if (s > smoky) smoky = s
      // Fades out near the top so nothing is cut off
      const fade = Math.min(1, i / w / 14)
      hazePx[i] = s < 0.01 ? 0 : look.smoke[Math.min(LUT - 1, (s * fade * 200) | 0)]!
    }
    this.haze.getContext('2d')!.putImageData(this.hazeImg, 0, 0)
    this.smoky = smoky
  }
}

/**
 * Simulated flames, embers and smoke on `canvas` around `target` (or another element under it).
 * The canvas overlays the target and should leave room around it, most of all above, for the flames.
 */
export function useFireEmbers(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<FireOptions> = {},
) {
  const active = ref(false)
  const fade = createClipFade()
  const fires: Fire[] = []
  const looks = new Map<string, Look>()
  const embers: Ember[] = []
  const pool: Ember[] = []
  let gas: Gas | undefined
  let bloom: HTMLCanvasElement | undefined
  /** The gas has one palette at a time: that of the latest burst */
  let gasLook: Look | undefined
  let dark = true
  let raf = 0
  let last = 0
  let seen = true
  let sight: (() => void) | undefined
  /** Watches for what a still picture has to follow */
  let sizes: ResizeObserver | undefined
  let zoom = 1
  let time = 0

  function clear() {
    pool.push(...embers)
    embers.length = 0
    gas = undefined
    bloom = undefined
    gasLook = undefined
  }

  function ensureGas(w: number, h: number) {
    const cell = Math.max(2.6, 2 * Math.sqrt((w * h) / MAX_CELLS))
    const gw = Math.ceil(w / cell)
    const gh = Math.ceil(h / cell)
    if (!gas || gas.w !== gw || gas.h !== gh) gas = new Gas(gw, gh, cell)
    return gas
  }

  function ember(look: Look, x: number, y: number, vx: number, vy: number, life = rand(0.7, 1.6)) {
    if (embers.length >= MAX_EMBERS) return
    const e = pool.pop() ?? { x, y, vx, vy, age: 0, life, size: 1, phase: 0, look }
    e.x = x
    e.y = y
    e.vx = vx
    e.vy = vy
    e.age = 0
    e.life = life
    e.size = rand(0.7, 1.5)
    e.phase = rand(0, TAU)
    e.look = look
    embers.push(e)
  }

  function kindle(f: Fire, preset: FirePreset, s0: number, intensity: number) {
    gasLook = f.look
    if (preset !== 'flare') return
    const p = edgeAt(f.g, s0)
    for (let i = 0; i < Math.round(14 * intensity); i++) {
      const a = -Math.PI / 2 + rand(-1.05, 1.05)
      const v = rand(120, 380)
      ember(f.look, f.g.ox + p.x, f.g.oy + p.y - 2, Math.cos(a) * v, Math.sin(a) * v, rand(0.5, 1.1))
    }
  }

  function douse(f: Fire, intensity: number) {
    const cv = canvas.value!
    zoom = scaleOf(cv)
    const box = rectOf(cv, zoom)
    gasLook ??= f.look
    const sim = ensureGas(box.width, box.height)
    sim.block(fires)
    // Quench what still burns, then let steam roll off the top edge
    for (let i = 0; i < sim.heat.length; i++) sim.heat[i] = sim.heat[i]! * 0.35
    const n = Math.max(3, Math.round(f.g.w / 16))
    for (let i = 0; i < n; i++) sim.puff(f.g.ox + ((i + Math.random()) / n) * f.g.w, f.g.oy - 4, rand(0.6, 1.2) * (0.5 + 0.5 * intensity), rand(6, 13))
    for (let i = 0; i < 5 * intensity; i++) ember(f.look, f.g.ox + rand(0, f.g.w), f.g.oy - 2, rand(-30, 30), -rand(40, 90), rand(0.4, 0.8))
  }

  function feedGas(sim: Gas, dt: number) {
    for (const f of fires) {
      if (f.reduced) continue
      const flare = f.burns.find(b => b.preset === 'flare')
      const jet = flare && flare.age < 0.26 ? flare.power : 0
      for (let i = 0; i < f.n; i++) {
        const fuel = f.fuel[i]!
        if (fuel < 0.03) continue
        // Fuel gathers in travelling clumps, each the root of a tongue
        const s = i * f.step
        const clump = 0.42 + 0.9 * smooth(0.25, 0.8, noise(s * 0.06 + time * 0.8, time * 2.8)) + 0.15 * (Math.random() - 0.5)
        const heat = Math.min(1.25, (f.burns.length ? fuel : fuel ** 0.55) * (jet ? 1.15 : clump))
        const nx = f.nx[i]!
        const ny = f.ny[i]!
        const x = f.g.ox + f.x[i]! + nx * 1.6
        const y = f.g.oy + f.y[i]! + ny * 1.6
        sim.feed(x, y, heat, nx * 55 * fuel, ny * 60 * fuel - 60 * heat - jet * fuel * 300, dt)
        // The jet of a flare is fed over some height, or a point source would only make a small ball
        const tall = 34 * jet * Math.min(1, fuel) ** 2.5 * (1 - (flare?.age ?? 0) * 2)
        for (let up = 4; up < tall; up += 3.5) sim.feed(x + rand(-1.5, 1.5), y - up, heat * (1 - 0.6 * up / tall), 0, -330 * jet, dt)
        if (Math.random() < fuel * dt * f.step * 0.16) ember(f.look, x, y, nx * 40 + rand(-25, 25), ny * 30 - rand(40, 140))
      }
      if (f.heat > 0 && Math.random() < dt * (0.6 + 7 * f.heat ** 1.5) * Math.sqrt(f.g.w / 120)) {
        ember(f.look, f.g.ox + rand(f.g.radius / 2, f.g.w - f.g.radius / 2), f.g.oy - 1, rand(-10, 10), -rand(25, 80))
      }
    }
  }

  function drawEmbers(ctx: CanvasRenderingContext2D, dt: number) {
    ctx.lineCap = 'round'
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i]!
      e.age += dt
      if (e.age > e.life) {
        embers[i] = embers[embers.length - 1]!
        embers.pop()
        pool.push(e)
        continue
      }
      // Embers ride the gas: they relax towards its velocity and keep a slight lift of their own
      const k = 1 - Math.exp(-dt * 3.2)
      const gu = gas ? gas.flow(e.x, e.y, gas.u) : 0
      const gv = gas ? gas.flow(e.x, e.y, gas.v) : 0
      e.vx += (gu * 0.9 + Math.sin(time * 3 + e.phase + e.y * 0.05) * 22 - e.vx) * k
      e.vy += (gv * 0.8 - 26 - e.vy) * k
      e.x += e.vx * dt
      e.y += e.vy * dt
      const lf = e.age / e.life
      const a = Math.min(1, lf / 0.06) * (1 - lf ** 3) * (0.75 + 0.25 * Math.sin(e.age * 23 + e.phase))
      const { sprites, stops } = e.look
      const r = e.size * (dark ? 5 : 3.5)
      ctx.globalAlpha = a * (dark ? 0.7 : 0.35)
      ctx.drawImage(sprites[Math.min(3, (lf * 4) | 0)]!, e.x - r, e.y - r, r * 2, r * 2)
      ctx.globalAlpha = a
      ctx.strokeStyle = rgba(rampColor(stops, dark ? lf * 0.6 : 0.35 + lf * 0.5), 1)
      ctx.lineWidth = e.size
      ctx.beginPath()
      ctx.moveTo(e.x - e.vx * 0.022, e.y - e.vy * 0.022)
      ctx.lineTo(e.x, e.y)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }

  function draw(ctx: CanvasRenderingContext2D, dt: number, w: number, h: number) {
    const burns = fires.some(f => !f.reduced && (f.burns.length || f.heat > 0.2))
    if (burns) ensureGas(w, h)
    const sim = gas
    if (sim) {
      sim.block(fires)
      feedGas(sim, dt)
      sim.step(dt, time)
      const look = gasLook ?? fires[0]?.look
      if (look) sim.paint(look)
      const gw = sim.w * sim.cell
      const gh = sim.h * sim.cell
      if (sim.smoky > 0.02) ctx.drawImage(sim.haze, 0, 0, gw, gh)
      ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
      if (sim.hot > 0.02) {
        // Bloom: the flames shrunk to a few pixels and stretched back, which also lights the element
        bloom ??= document.createElement('canvas')
        const bw = Math.max(1, Math.round(gw / 11))
        const bh = Math.max(1, Math.round(gh / 11))
        if (bloom.width !== bw || bloom.height !== bh) {
          bloom.width = bw
          bloom.height = bh
        }
        const bc = bloom.getContext('2d')!
        bc.clearRect(0, 0, bw, bh)
        bc.imageSmoothingQuality = 'medium'
        bc.drawImage(sim.fine, 0, 0, bw, bh)
        ctx.globalAlpha = dark ? 0.42 : 0.16
        ctx.drawImage(bloom, 0, 0, gw, gh)
        ctx.globalAlpha = 1
        ctx.drawImage(sim.fine, 0, 0, gw, gh)
      }
      if (!burns && sim.hot < 0.02 && sim.smoky < 0.02) {
        gas = undefined
        gasLook = undefined
      }
    }
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
    if (!sim) feedEmbersOnly(dt)
    for (const f of fires) strokeCoals(ctx, f, dark ? [[15, 0.045], [10, 0.06], [6, 0.1], [3.2, 0.22], [1.4, 0.95]] : [[8, 0.07], [4.5, 0.12], [1.6, 0.95]])
    drawEmbers(ctx, dt)
    return !!gas || embers.length > 0
  }

  /** A low smoulder needs no gas, only the odd ember */
  function feedEmbersOnly(dt: number) {
    for (const f of fires) {
      if (!f.reduced && Math.random() < dt * f.heat * 4) ember(f.look, f.g.ox + rand(f.g.radius / 2, f.g.w - f.g.radius / 2), f.g.oy - 1, rand(-10, 10), -rand(25, 80))
    }
  }

  function sizeCanvas(cv: HTMLCanvasElement) {
    zoom = scaleOf(cv)
    const host = rectOf(cv, zoom)
    const dpr = densityOf(zoom)
    const cw = Math.round(host.width * dpr)
    const ch = Math.round(host.height * dpr)
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw
      cv.height = ch
    }
    return host
  }

  function measure(el: HTMLElement, host: DOMRect): Geometry {
    const rect = rectOf(el, zoom)
    const w = rect.width
    const h = rect.height
    const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2)
    const perimeter = 2 * (w + h - 4 * radius) + 2 * Math.PI * radius
    return { w, h, radius, perimeter, ox: rect.left - host.left, oy: rect.top - host.top }
  }

  function lookFor(host: Element, css: string) {
    dark = isDark(host)
    const key = `${css}|${dark}`
    let look = looks.get(key)
    if (!look) {
      look = buildLook(css ? resolveColor(host, css) : undefined, dark)
      looks.set(key, look)
    }
    return look
  }

  function fireFor(cv: HTMLCanvasElement, el: HTMLElement, css: string): Fire {
    const look = lookFor(cv.parentElement ?? el, css)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    let f = fires.find(o => o.el === el && o.css === css)
    if (!f) {
      if (sizes) unhold()
      const none = new Float32Array(0)
      zoom = scaleOf(cv)
      f = { el, css, look, g: measure(el, rectOf(cv, zoom)), n: 0, step: 1, x: none, y: none, nx: none, ny: none, fuel: none, coal: none, burns: [], level: 0, heat: 0, reduced, still: false }
      sampleOutline(f)
      fires.push(f)
    }
    f.look = look
    f.reduced = reduced
    return f
  }

  /** Follows the element's layout while it burns */
  function track(f: Fire, host: DOMRect) {
    const g = measure(f.el, host)
    const near = (a: number, b: number) => Math.abs(a - b) < 0.01
    const same = near(g.w, f.g.w) && near(g.h, f.g.h) && near(g.radius, f.g.radius)
    f.g = g
    if (!same) sampleOutline(f)
  }

  function tick(now: number) {
    raf = 0
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    const dt = Math.min(0.04, (now - last) / 1000 || 0.016)
    last = now
    time += dt
    const host = sizeCanvas(cv)
    // Nothing to draw on while a parent is hidden
    if (!cv.width || !cv.height) return void (raf = requestAnimationFrame(tick))
    for (let i = fires.length - 1; i >= 0; i--) {
      const f = fires[i]!
      track(f, host)
      burnOutline(f, dt, time)
      if (!burning(f)) fires.splice(i, 1)
    }
    const dpr = cv.width / Math.max(1, host.width)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.clearRect(0, 0, cv.width, cv.height)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const busy = draw(ctx, dt, host.width, host.height)
    fade.apply(ctx)
    if (busy || fires.some(f => !f.still)) raf = requestAnimationFrame(tick)
    else if (fires.length) hold(cv)
    else stop()
  }

  /** A still smoulder is only drawn again when its place or size changes */
  function hold(cv: HTMLCanvasElement) {
    if (sizes) return
    sizes = new ResizeObserver(run)
    sizes.observe(cv)
    for (const f of fires) sizes.observe(f.el)
    document.addEventListener('scroll', run, { capture: true, passive: true })
  }

  function unhold() {
    sizes?.disconnect()
    sizes = undefined
    document.removeEventListener('scroll', run, true)
  }

  function run() {
    active.value = true
    if (canvas.value) sight ??= watchOnScreen(canvas.value, look)
    if (!raf && seen) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }

  /** Out of view a smoulder waits; bursts without one end at once */
  function look(on: boolean) {
    seen = on
    if (on) return run()
    if (!fires.some(f => f.level > 0)) return stop()
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    sight?.()
    sight = undefined
    seen = true
    if (sizes) unhold()
    fires.length = 0
    clear()
    fade.reset()
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  /**
   * Fires an effect. `origin` is in client coordinates: blaze and flare start above it on the top edge,
   * ignite from the nearest point on the outline. Without one they start from the middle of the top edge.
   */
  function trigger(origin?: FireOrigin, burst: FireBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    const opts = toValue(options)
    const preset = burst.preset ?? 'blaze'
    const intensity = Math.max(0, Math.min(2, burst.intensity ?? opts.intensity ?? 1))
    if (!intensity) return
    const f = fireFor(cv, el, burst.color ?? opts.color ?? '')
    zoom = scaleOf(cv)
    const host = rectOf(cv, zoom)
    track(f, host)
    const { g } = f
    const from = origin && pointOf(origin, zoom)
    const x = from ? from.x - host.left - g.ox : g.w / 2
    const y = from ? from.y - host.top - g.oy : 0
    const onTop = Math.max(0, Math.min(g.w - 2 * g.radius, x - g.radius))

    if (f.reduced) f.coal.fill(preset === 'douse' ? 0.4 : 0.62)
    else if (preset === 'douse') {
      for (const o of fires) if (o.el === el) o.burns.length = 0
      for (let i = 0; i < f.n; i++) f.coal[i] = Math.max(f.coal[i]!, 0.62)
      douse(f, intensity)
    }
    else {
      const power = 0.55 + 0.45 * intensity
      const s0 = preset === 'ignite' && origin ? nearestEdge(g, x, y) : onTop
      f.burns.push({
        preset, s0, power, age: 0,
        dur: preset === 'blaze' ? 1.25 : preset === 'ignite' ? 0.85 : 0.42,
        speed: preset === 'blaze' ? 650 : preset === 'ignite' ? Math.max(240, g.perimeter / 2 / 0.5) : 400,
      })
      if (f.burns.length > 6) f.burns.shift()
      kindle(f, preset, s0, intensity)
    }
    run()
  }

  /**
   * Holds a continuous fire on the outline: 0 puts it out, 1 burns hardest. Low levels are a glowing edge
   * with the odd ember; from about a third small flames rise along the top. Reduced motion keeps only the glow.
   */
  function setSmoulder(level: number, opts: Pick<FireBurst, 'color' | 'target'> = {}) {
    const cv = canvas.value
    const el = opts.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    const css = opts.color ?? toValue(options).color ?? ''
    for (const f of fires) f.level = 0
    if (level <= 0) {
      if (!seen) stop()
      else if (fires.length) run()
      return
    }
    fireFor(cv, el, css).level = Math.min(1, level)
    run()
  }

  onBeforeUnmount(stop)

  return { trigger, setSmoulder, stop, active }
}

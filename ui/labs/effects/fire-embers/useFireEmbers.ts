import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { levelOf, watchPace } from '../../../device'
import { watchOnScreen } from '../../../motion'
import { densityOf, pointOf, rectOf, scaleOf } from '../space'
import { createEdges } from './edges'
import { clamp01, Gas, LUT, noise, smooth, type Box, type Rgb } from './gas'
import { FIRE_SUPPORT } from './support'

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

/** A continuous fire on one element */
export interface FireSmoulder {
  target: HTMLElement
  /** 0–1; 0 puts it out */
  level: number
  /** Defaults to the options' colour */
  color?: string
  /** Gives this fire air of its own, round this element, so it doesn't lean towards its neighbours */
  room?: HTMLElement
}

/** An element's outline; the offset is that inside the canvas, all in CSS px */
interface Geometry extends Box {
  perimeter: number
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

/** A part of the canvas with its own gas, in CSS px */
interface Hearth {
  /** The element that burns here, when there is a hearth for each */
  target?: HTMLElement
  room?: HTMLElement
  x: number
  y: number
  w: number
  h: number
  gas?: Gas
  bloom?: HTMLCanvasElement
  /** The gas has one palette at a time: that of the latest burst */
  look?: Look
}

/** The burning outline of one element: fuel and coal temperature sampled along it */
interface Fire {
  el: HTMLElement
  css: string
  look: Look
  hearth: Hearth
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
  /** The outline's gradient, made again when the coals change */
  glow?: CanvasGradient
  burns: Burn[]
  level: number
  /** Eased smoulder level */
  heat: number
  /** Place of this fire in the noise, so neighbours don't flicker in step */
  drift: number
  reduced: boolean
  /** The last step changed nothing, so neither will the next */
  still: boolean
}

const TAU = Math.PI * 2
const COAL_STEPS = 64

const rand = (a: number, b: number) => a + Math.random() * (b - a)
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

/** Whether a background is dark, by the value of `--ui-bg` */
const darkness = new Map<string, boolean>()

function isDark(host: Element) {
  const bg = getComputedStyle(host).getPropertyValue('--ui-bg').trim()
  const known = darkness.get(bg)
  if (known !== undefined) return known
  const rgb = bg ? resolveColor(host, bg) : undefined
  if (rgb) {
    const dark = 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b < 128
    darkness.set(bg, dark)
    return dark
  }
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
    if (low && top) fuel = low * top * (0.12 + 0.75 * smooth(0.35, 0.85, noise(s * 0.035 + 3 + f.drift, time * 0.7)))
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
    const shimmer = f.reduced ? 0.5 : noise(s * 0.06 + 9 + f.drift, time * 1.1)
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

/** A conic gradient that carries the temperature round the outline */
function coalGradient(ctx: CanvasRenderingContext2D, f: Fire) {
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
  return grad
}

/** The glowing outline in one seamless stroke */
function strokeCoals(ctx: CanvasRenderingContext2D, f: Fire, passes: [width: number, alpha: number][]) {
  const { g } = f
  ctx.strokeStyle = f.glow ??= coalGradient(ctx, f)
  ctx.beginPath()
  ctx.roundRect(g.ox, g.oy, g.w, g.h, g.radius)
  for (const [width, alpha] of passes) {
    ctx.globalAlpha = alpha
    ctx.lineWidth = width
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
  hearth: Hearth
}

const FIRE_DARK = ['#fff6d5', '#ffd76a', '#ffa127', '#f9640f', '#cf2c08', '#6b1004'].map(hex)
const FIRE_LIGHT = ['#ffd84a', '#ffb81c', '#ff8e0d', '#fb650b', '#ec420c', '#d42f10'].map(hex)

const MAX_EMBERS = 160
/** Upper bound on heat cells, so big elements get coarser cells rather than slower frames */
const MAX_CELLS = 42000
/** Shortest side of a velocity cell in px */
const CELL = 2.6
/** The lighter version: a coarser grid and canvas, and fewer passes of the solver */
const LIGHT = { cells: 20000, cell: 3.8, passes: 8, density: 1.5 }
/** Width and strength of the strokes that make the outline glow */
const GLOW: Record<'dark' | 'light', [number, number][]> = {
  dark: [[15, 0.045], [10, 0.06], [6, 0.1], [3.2, 0.22], [1.4, 0.95]],
  light: [[8, 0.07], [4.5, 0.12], [1.6, 0.95]],
}
const GLOW_LIGHT: typeof GLOW = {
  dark: [[12, 0.09], [4.5, 0.26], [1.5, 0.95]],
  light: [[6, 0.16], [1.6, 0.95]],
}
/** Shortest step of the simulation in seconds: one per frame at 60 Hz, one per two at 120 Hz */
const STEP = 0.0125
/** The same for a lone glowing outline, which changes slowly */
const GLOW_STEP = 0.03
/** The same for flames that only smoulder, on a slow device */
const REST_STEP = 0.03
/** How long the layout is trusted while nothing announces a change, in ms */
const TRUST = 250
/** Events after which elements may move without a change in size */
const MOVES = ['transitionrun', 'animationstart', 'pointerdown', 'pointerup'] as const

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
 * Simulated flames, embers and smoke on `canvas` around `target` (or another element under it).
 * The canvas overlays the target and should leave room around it, most of all above, for the flames.
 */
export function useFireEmbers(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<FireOptions> = {},
) {
  const active = ref(false)
  const edges = createEdges()
  const fires: Fire[] = []
  const looks = new Map<string, Look>()
  const embers: Ember[] = []
  const pool: Ember[] = []
  /** The whole canvas; elements with a room of their own have theirs in `rooms` */
  const main: Hearth = { x: 0, y: 0, w: 0, h: 0 }
  const rooms: Hearth[] = []
  let dark = true
  let raf = 0
  let last = 0
  let seen = true
  let sight: (() => void) | undefined
  let sizes: ResizeObserver | undefined
  let zoom = 1
  let time = 0
  /** The canvas's size and place, read again when `stale` or no longer trusted */
  let host = { width: 0, height: 0 }
  let stale = true
  let readAt = 0
  /** Until when things are moving, so the layout is read at every step */
  let movingUntil = 0
  /** Time since the last step, its length and how much of it is on screen */
  let owed = 0
  let stepped = STEP
  let shown = 0
  /** On a slow device: `light` changes at once, `coarse` (grid and density) only while nothing bursts */
  let light = false
  let coarse = false
  let unwatch: (() => void) | undefined

  function weigh() {
    light = levelOf(FIRE_SUPPORT) !== 'full'
    if (light === coarse || fires.some(f => f.burns.length)) return
    coarse = light
    stale = true
    for (const o of [main, ...rooms]) {
      const old = o.gas
      if (!old) continue
      o.gas = undefined
      const sim = ensureGas(o)
      sim.adopt(old)
      sim.block(solids(o))
    }
  }

  function clear() {
    pool.push(...embers)
    embers.length = 0
    for (const o of [main, ...rooms]) o.gas = o.bloom = o.look = undefined
  }

  function ensureGas(o: Hearth) {
    const cell = Math.max(coarse ? LIGHT.cell : CELL, 2 * Math.sqrt((o.w * o.h) / (coarse ? LIGHT.cells : MAX_CELLS)))
    const gw = Math.ceil(o.w / cell)
    const gh = Math.ceil(o.h / cell)
    // A room may grow a little with its element without losing the flames
    const spare = o.gas && o.room ? o.gas.h - gh : 0
    if (!o.gas || o.gas.w !== gw || (o.room ? spare < 0 || spare > 24 : o.gas.h !== gh)) o.gas = new Gas(gw, o.room ? gh + 8 : gh, cell)
    return o.gas
  }

  /** The elements that burn in a hearth, as solids in its gas */
  const solids = (o: Hearth) => fires.filter(f => f.hearth === o).map(({ g }) => ({ ...g, ox: g.ox - o.x, oy: g.oy - o.y }))

  function ember({ look, hearth }: Fire, x: number, y: number, vx: number, vy: number, life = rand(0.7, 1.6)) {
    if (embers.length >= MAX_EMBERS || (light && Math.random() < 0.4)) return
    const e = pool.pop() ?? { x, y, vx, vy, age: 0, life, size: 1, phase: 0, look, hearth }
    e.x = x
    e.y = y
    e.vx = vx
    e.vy = vy
    e.age = 0
    e.life = life
    e.size = rand(0.7, 1.5) * (light ? 1.25 : 1)
    e.phase = rand(0, TAU)
    e.look = look
    e.hearth = hearth
    embers.push(e)
  }

  function spark(f: Fire, s0: number, intensity: number) {
    const p = edgeAt(f.g, s0)
    for (let i = 0; i < Math.round(14 * intensity); i++) {
      const a = -Math.PI / 2 + rand(-1.05, 1.05)
      const v = rand(120, 380)
      ember(f, f.g.ox + p.x, f.g.oy + p.y - 2, Math.cos(a) * v, Math.sin(a) * v, rand(0.5, 1.1))
    }
  }

  function douse(f: Fire, intensity: number) {
    const o = f.hearth
    o.look ??= f.look
    const sim = ensureGas(o)
    sim.block(solids(o))
    // Quench what still burns, then let steam roll off the top edge
    sim.quench()
    const n = Math.max(3, Math.round(f.g.w / 16))
    for (let i = 0; i < n; i++) sim.puff(f.g.ox - o.x + ((i + Math.random()) / n) * f.g.w, f.g.oy - o.y - 4, rand(0.6, 1.2) * (0.5 + 0.5 * intensity), rand(6, 13))
    for (let i = 0; i < 5 * intensity; i++) ember(f, f.g.ox + rand(0, f.g.w), f.g.oy - 2, rand(-30, 30), -rand(40, 90), rand(0.4, 0.8))
  }

  function feedGas(o: Hearth, sim: Gas, dt: number) {
    for (const f of fires) {
      if (f.reduced || f.hearth !== o) continue
      const flare = f.burns.find(b => b.preset === 'flare')
      const jet = flare && flare.age < 0.26 ? flare.power : 0
      for (let i = 0; i < f.n; i++) {
        const fuel = f.fuel[i]!
        if (fuel < 0.03) continue
        // Fuel gathers in travelling clumps, each the root of a tongue
        const s = i * f.step
        const clump = 0.42 + 0.9 * smooth(0.25, 0.8, noise(s * 0.06 + time * 0.8 + f.drift, time * 2.8)) + 0.15 * (Math.random() - 0.5)
        const heat = Math.min(1.25, (f.burns.length ? fuel : fuel ** 0.55) * (jet ? 1.15 : clump))
        const nx = f.nx[i]!
        const ny = f.ny[i]!
        const x = f.g.ox + f.x[i]! + nx * 1.6
        const y = f.g.oy + f.y[i]! + ny * 1.6
        sim.feed(x - o.x, y - o.y, heat, nx * 55 * fuel, ny * 60 * fuel - 60 * heat - jet * fuel * 300, dt)
        // The jet of a flare is fed over some height, or a point source would only make a small ball
        const tall = 34 * jet * Math.min(1, fuel) ** 2.5 * (1 - (flare?.age ?? 0) * 2)
        for (let up = 4; up < tall; up += 3.5) sim.feed(x - o.x + rand(-1.5, 1.5), y - o.y - up, heat * (1 - 0.6 * up / tall), 0, -330 * jet, dt)
        if (Math.random() < fuel * dt * f.step * 0.16) ember(f, x, y, nx * 40 + rand(-25, 25), ny * 30 - rand(40, 140))
      }
      if (f.heat > 0 && Math.random() < dt * (0.6 + 7 * f.heat ** 1.5) * Math.sqrt(f.g.w / 120)) {
        ember(f, f.g.ox + rand(f.g.radius / 2, f.g.w - f.g.radius / 2), f.g.oy - 1, rand(-10, 10), -rand(25, 80))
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
      const { gas, x, y } = e.hearth
      const gu = gas ? gas.flowX(e.x - x, e.y - y) : 0
      const gv = gas ? gas.flowY(e.x - x, e.y - y) : 0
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

  /** Advances the fires, and the gas while there are flames */
  function advance(dt: number) {
    time += dt
    for (let i = fires.length - 1; i >= 0; i--) {
      const f = fires[i]!
      burnOutline(f, dt, time)
      f.glow = undefined
      if (!burning(f)) fires.splice(i, 1)
    }
    for (const o of [main, ...rooms]) {
      const own = fires.filter(f => f.hearth === o)
      const burns = own.some(f => !f.reduced && (f.burns.length || f.heat > 0.2))
      const sim = burns ? ensureGas(o) : o.gas
      if (!sim) {
        for (const f of own) smoulderOnly(f, dt)
        continue
      }
      sim.block(solids(o))
      feedGas(o, sim, dt)
      const look = o.look ?? own[0]?.look
      sim.passes = light ? LIGHT.passes : 14
      if (look) sim.step(dt, time, look.flame, look.smoke, own.some(f => f.burns.length) ? Infinity : 2)
      if (sim.hot > 0.02) blur(o, sim)
      if (!burns && sim.hot < 0.02 && sim.smoky < 0.02) o.gas = o.look = undefined
    }
  }

  /** A low smoulder needs no gas, only the odd ember */
  function smoulderOnly(f: Fire, dt: number) {
    if (!f.reduced && Math.random() < dt * f.heat * 4) ember(f, f.g.ox + rand(f.g.radius / 2, f.g.w - f.g.radius / 2), f.g.oy - 1, rand(-10, 10), -rand(25, 80))
  }

  /** Bloom: the flames shrunk to a few pixels and stretched back, which also lights the element */
  function blur(o: Hearth, sim: Gas) {
    const bloom = o.bloom ??= document.createElement('canvas')
    const bw = Math.max(1, Math.round(sim.w * sim.cell / 11))
    const bh = Math.max(1, Math.round(sim.h * sim.cell / 11))
    if (bloom.width !== bw || bloom.height !== bh) {
      bloom.width = bw
      bloom.height = bh
    }
    const bc = bloom.getContext('2d')!
    bc.clearRect(0, 0, bw, bh)
    bc.imageSmoothingQuality = 'medium'
    bc.drawImage(sim.flames(1), 0, 0, bw, bh)
  }

  function drawGas(ctx: CanvasRenderingContext2D, { x, y, gas, bloom }: Hearth, part: number) {
    if (!gas) return
    const gw = gas.w * gas.cell
    const gh = gas.h * gas.cell
    ctx.globalCompositeOperation = 'source-over'
    if (gas.smoky > 0.02) ctx.drawImage(gas.haze, x, y, gw, gh)
    if (gas.hot <= 0.02 || !bloom) return
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
    ctx.globalAlpha = dark ? 0.42 : 0.16
    ctx.drawImage(bloom, x, y, gw, gh)
    ctx.globalAlpha = 1
    ctx.drawImage(gas.flames(part), x, y, gw, gh)
  }

  /** Draws the flames `part` of the way through the latest step; the embers move on by `dt` */
  function draw(ctx: CanvasRenderingContext2D, dt: number, part: number) {
    drawGas(ctx, main, part)
    for (const o of rooms) drawGas(ctx, o, part)
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
    for (const f of fires) strokeCoals(ctx, f, (light ? GLOW_LIGHT : GLOW)[dark ? 'dark' : 'light'])
    drawEmbers(ctx, dt)
  }

  /** Reads the layout: the canvas's size and scale, what clips it and where the elements are */
  function place(cv: HTMLCanvasElement, now: number) {
    stale = false
    readAt = now
    zoom = scaleOf(cv)
    const box = rectOf(cv, zoom)
    host = box
    const dpr = densityOf(zoom, coarse ? LIGHT.density : 3)
    const cw = Math.round(box.width * dpr)
    const ch = Math.round(box.height * dpr)
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw
      cv.height = ch
    }
    edges.measure(cv, box, zoom)
    settle(box)
    for (let i = fires.length - 1; i >= 0; i--) {
      const f = fires[i]!
      if (!f.el.isConnected) fires.splice(i, 1)
      else if (track(f, box)) movingUntil = now + TRUST * 2
    }
  }

  /** Puts the hearths in place */
  function settle(box: DOMRect) {
    main.w = box.width
    main.h = box.height
    for (let i = rooms.length - 1; i >= 0; i--) {
      const o = rooms[i]!
      if (!o.room?.isConnected) {
        rooms.splice(i, 1)
        continue
      }
      // As much space round the room as the canvas has round its parent
      const r = rectOf(o.room, zoom)
      const inner = rectOf(canvas.value!.parentElement!, zoom)
      o.x = r.left - inner.left
      o.y = r.top - inner.top
      o.w = r.width + box.width - inner.width
      o.h = r.height + box.height - inner.height
    }
  }

  function measure(el: HTMLElement, box: DOMRect): Geometry {
    const rect = rectOf(el, zoom)
    const w = rect.width
    const h = rect.height
    const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2)
    const perimeter = 2 * (w + h - 4 * radius) + 2 * Math.PI * radius
    return { w, h, radius, perimeter, ox: rect.left - box.left, oy: rect.top - box.top }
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
      const none = new Float32Array(0)
      zoom = scaleOf(cv)
      f = { el, css, look, hearth: rooms.find(o => o.target === el) ?? main, g: measure(el, rectOf(cv, zoom)), n: 0, step: 1, x: none, y: none, nx: none, ny: none, fuel: none, coal: none, burns: [], level: 0, heat: 0, drift: rand(0, 50), reduced, still: false }
      sampleOutline(f)
      fires.push(f)
      sizes?.observe(el)
    }
    f.look = look
    f.reduced = reduced
    f.still = false
    return f
  }

  /** Follows the element's layout; true when it changed */
  function track(f: Fire, box: DOMRect) {
    const g = measure(f.el, box)
    const near = (a: number, b: number) => Math.abs(a - b) < 0.01
    const same = near(g.w, f.g.w) && near(g.h, f.g.h) && near(g.radius, f.g.radius)
    const put = near(g.ox, f.g.ox) && near(g.oy, f.g.oy)
    if (same && put) return false
    f.g = g
    f.glow = undefined
    if (!same) sampleOutline(f)
    return true
  }

  const gassy = () => !!main.gas || rooms.some(o => o.gas)

  function tick(now: number) {
    raf = 0
    weigh()
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    const dt = Math.min(0.04, Math.max(0, now - last) / 1000)
    last = now
    owed += dt
    shown += dt
    const loose = gassy() || embers.length > 0 || fires.some(f => f.burns.length)
    if (loose) unwatch ??= watchPace()
    else unwatch = void unwatch?.()
    const rests = light && fires.some(f => f.level > 0) && !fires.some(f => f.burns.length)
    const due = owed >= (!loose ? GLOW_STEP : rests ? REST_STEP : STEP)
    // Between two steps of a lone glow nothing moves, and a slow device draws no more than its steps
    if (!due && (light || !loose) && !stale) return void (raf = requestAnimationFrame(tick))
    if (stale || (due && (now < movingUntil || now - readAt > TRUST || fires.some(f => f.burns.length)))) place(cv, now)
    // Nothing to draw on while a parent is hidden
    if (!cv.width || !cv.height) {
      stale = true
      return void (raf = requestAnimationFrame(tick))
    }
    if (due) {
      advance(Math.min(0.04, owed))
      stepped = owed
      shown = dt
      owed = 0
    }
    const dpr = cv.width / Math.max(1, host.width)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.clearRect(0, 0, cv.width, cv.height)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    draw(ctx, !light ? dt : due ? Math.min(0.04, stepped) : 0, light ? 1 : Math.min(1, shown / stepped))
    edges.paint(ctx)
    if (gassy() || embers.length || fires.some(f => !f.still)) raf = requestAnimationFrame(tick)
    else if (!fires.length) stop()
  }

  /** The layout may have changed; a still smoulder is drawn again for it */
  function moved() {
    stale = true
    run()
  }

  /** The same for changes that go on for a while, such as a transition */
  function moving() {
    movingUntil = performance.now() + TRUST * 2
    moved()
  }

  function listen(cv: HTMLCanvasElement) {
    if (sizes) return
    sizes = new ResizeObserver(moved)
    sizes.observe(cv)
    for (const f of fires) sizes.observe(f.el)
    document.addEventListener('scroll', moved, { capture: true, passive: true })
    for (const type of MOVES) document.addEventListener(type, moving, { capture: true, passive: true })
  }

  function unlisten() {
    sizes?.disconnect()
    sizes = undefined
    document.removeEventListener('scroll', moved, true)
    for (const type of MOVES) document.removeEventListener(type, moving, true)
  }

  function run() {
    active.value = true
    if (canvas.value) {
      sight ??= watchOnScreen(canvas.value, look)
      listen(canvas.value)
    }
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
    unwatch = void unwatch?.()
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    stale = true
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    unwatch = void unwatch?.()
    sight?.()
    sight = undefined
    seen = true
    if (sizes) unlisten()
    fires.length = 0
    clear()
    edges.reset()
    stale = true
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
    weigh()
    const f = fireFor(cv, el, burst.color ?? opts.color ?? '')
    zoom = scaleOf(cv)
    const box = rectOf(cv, zoom)
    host = box
    settle(box)
    track(f, box)
    stale = true
    const { g } = f
    const from = origin && pointOf(origin, zoom)
    const x = from ? from.x - box.left - g.ox : g.w / 2
    const y = from ? from.y - box.top - g.oy : 0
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
      f.hearth.look = f.look
      if (preset === 'flare') spark(f, s0, intensity)
    }
    run()
  }

  /**
   * Holds a continuous fire on the outline: 0 puts it out, 1 burns hardest. Low levels are a glowing edge
   * with the odd ember; from about a third small flames rise along the top. Reduced motion keeps only the glow.
   */
  function setSmoulder(level: number, opts: Pick<FireBurst, 'color' | 'target'> = {}) {
    const el = opts.target ?? target()
    if (el) setSmoulders([{ ...opts, target: el, level }])
  }

  /** The same for several elements under one canvas; those not in the list go out */
  function setSmoulders(list: FireSmoulder[]) {
    const cv = canvas.value
    if (!cv || typeof window === 'undefined') return
    for (const f of fires) {
      f.level = 0
      f.still = false
    }
    for (const { target: el, level, color, room } of list) {
      const own = rooms.find(o => o.target === el)
      if (own) own.room = room
      else if (room) rooms.push({ target: el, room, x: 0, y: 0, w: 0, h: 0 })
      if (level > 0) fireFor(cv, el, color ?? toValue(options).color ?? '').level = Math.min(1, level)
    }
    if (!seen && !fires.some(f => f.level > 0)) stop()
    else if (fires.length) run()
  }

  onBeforeUnmount(stop)

  return { trigger, setSmoulder, setSmoulders, stop, active }
}

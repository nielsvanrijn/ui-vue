import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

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
    f.coal[i] = Math.max(f.coal[i]! * Math.exp(-dt * (1.5 + 2.2 * patch)), hold, Math.min(1, fuel * 1.15))
  }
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
  /** Thread colour by temperature bucket, hottest first */
  inks: string[]
  halo: HTMLCanvasElement
  smoke: HTMLCanvasElement
}

/** A spark or smoke wisp with the light it has drawn so far */
interface Thread {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  width: number
  /** How strongly the wind takes hold of it, per second */
  drag: number
  lift: number
  /** Share of the wind it follows, 0–1 */
  gust: number
  phase: number
  smoke: boolean
  /** Splits into a small star when it dies */
  crackle: boolean
  look: Look
  /** Ring buffer of past positions and the moment each was drawn */
  tx: Float32Array
  ty: Float32Array
  tt: Float32Array
  head: number
  count: number
}

interface Flash {
  x: number
  y: number
  age: number
  life: number
  r: number
  look: Look
}

const FIRE_DARK = ['#fffbea', '#ffe39a', '#ffb23e', '#fb7418', '#d93a0c', '#7a1707'].map(hex)
const FIRE_LIGHT = ['#ffb70a', '#ff9f05', '#ff8408', '#fd690c', '#f5520f', '#e8411a'].map(hex)

const MAX_THREADS = 340
const TRAIL = 40
/** Seconds of exposure: how long a drawn stretch stays lit */
const EXPOSURE = 0.42
const SMOKE_EXPOSURE = 0.95
const INKS = 10
/** Threads are spread over a few layers so that crossings still add up to brighter light */
const LAYERS = 4
/** Stretches per thread, each with its own colour and width */
const PARTS = 5

function buildLook(tint: Rgb | undefined, dark: boolean): Look {
  let stops: Rgb[]
  if (!tint) stops = dark ? FIRE_DARK : FIRE_LIGHT
  else if (dark) stops = [mix(tint, WHITE, 0.92), mix(tint, WHITE, 0.6), mix(tint, WHITE, 0.2), tint, mix(tint, BLACK, 0.35), mix(tint, BLACK, 0.7)]
  else stops = [mix(tint, WHITE, 0.25), mix(tint, WHITE, 0.1), tint, mix(tint, BLACK, 0.12), mix(tint, BLACK, 0.25), mix(tint, BLACK, 0.45)]
  const inks = Array.from({ length: INKS }, (_, i) => rgba(rampColor(stops, i / (INKS - 1)), 1))
  return {
    stops,
    coals: coalStyles(dark ? stops.slice(1) : stops),
    inks,
    halo: softSprite(rampColor(stops, 0.3), [[0, 1], [0.12, 0.6], [0.4, 0.16], [1, 0]]),
    smoke: softSprite(dark ? { r: 150, g: 145, b: 142 } : { r: 110, g: 104, b: 101 }, [[0, 1], [0.5, 0.45], [1, 0]]),
  }
}

/**
 * Sparks drawn as long-exposure light threads on `canvas` around `target` (or another element under it).
 * The canvas overlays the target and should leave room around it, most of all above, for the threads.
 */
export function useFireEmbersOpus3(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<FireOptions> = {},
) {
  const active = ref(false)
  const fires: Fire[] = []
  const looks = new Map<string, Look>()
  const threads: Thread[] = []
  const pool: Thread[] = []
  let flashes: Flash[] = []
  let bloom: HTMLCanvasElement | undefined
  let dark = true
  let raf = 0
  let last = 0
  let time = Math.random() * 40

  function clear() {
    pool.push(...threads)
    threads.length = 0
    flashes = []
    bloom = undefined
  }

  function thread(look: Look, x: number, y: number, vx: number, vy: number, life: number): Thread | undefined {
    if (threads.length >= MAX_THREADS) return undefined
    const t = pool.pop() ?? {
      x, y, vx, vy, age: 0, life, width: 1, drag: 3, lift: 0, gust: 1, phase: 0, smoke: false, crackle: false, look,
      tx: new Float32Array(TRAIL), ty: new Float32Array(TRAIL), tt: new Float32Array(TRAIL), head: 0, count: 0,
    }
    t.x = x
    t.y = y
    t.vx = vx
    t.vy = vy
    t.age = 0
    t.life = life
    t.width = rand(0.7, 1.3)
    t.drag = rand(2.4, 4.2)
    t.lift = rand(45, 105)
    t.gust = 1
    t.phase = rand(0, TAU)
    t.smoke = false
    t.crackle = Math.random() < 0.1
    t.look = look
    t.head = 0
    t.count = 0
    threads.push(t)
    return t
  }

  function kindle(f: Fire, preset: FirePreset, s0: number, intensity: number) {
    const p = edgeAt(f.g, s0)
    const x = f.g.ox + p.x
    const y = f.g.oy + p.y
    if (preset === 'ignite') return
    if (preset === 'blaze') {
      flashes.push({ x, y, age: 0, life: 0.3, r: 34, look: f.look })
      return
    }
    flashes.push({ x, y, age: 0, life: 0.26, r: 42, look: f.look })
    // A fountain: the fastest sparks go straightest, so the fan has a pointed heart
    for (let i = 0; i < Math.round(34 * intensity); i++) {
      const side = rand(-1, 1)
      const a = -Math.PI / 2 + side * Math.abs(side) * 1.15
      const v = rand(110, 430) * (1 - 0.45 * Math.abs(side))
      const t = thread(f.look, x + rand(-4, 4), y - 1, Math.cos(a) * v, Math.sin(a) * v, rand(0.3, 0.85))
      if (!t) break
      t.drag = rand(3, 5)
      t.gust = 0.4
      t.crackle = Math.random() < 0.22
    }
  }

  function douse(f: Fire, intensity: number) {
    for (const t of threads) t.life = Math.min(t.life, t.age + rand(0.05, 0.3))
    // The smoke is drawn the same way: slow grey threads that curl on the same wind
    const n = Math.round((3 + f.g.w / 14) * (0.5 + 0.5 * intensity))
    for (let i = 0; i < n; i++) {
      const t = thread(f.look, f.g.ox + rand(0, f.g.w), f.g.oy - 1, rand(-8, 8), -rand(20, 60), rand(0.8, 1.7))
      if (!t) break
      t.smoke = true
      t.crackle = false
      t.width = rand(3, 6.5)
      t.drag = 5
      t.lift = rand(30, 60)
      t.age = -rand(0, 0.25)
    }
  }

  function emit(f: Fire, dt: number) {
    if (f.reduced) return
    const { g } = f
    for (let i = 0; i < f.n; i++) {
      const fuel = f.fuel[i]!
      if (fuel < 0.02) continue
      const s = i * f.step
      // Sparks leave in bunches that share a path, which braids them into ropes of light
      const bunch = smooth(0.35, 0.75, noise(s * 0.055 + 20, time * 1.8))
      if (Math.random() > dt * f.step * fuel * (0.12 + 1.5 * bunch)) continue
      const nx = f.nx[i]!
      const ny = f.ny[i]!
      const t = thread(f.look, g.ox + f.x[i]!, g.oy + f.y[i]!, nx * rand(10, 70) + rand(-12, 12), ny * rand(10, 60) - rand(10, 60), rand(0.35, 1.05) * (0.6 + 0.4 * Math.min(1.2, fuel)))
      if (t) t.lift *= 0.55 + 0.75 * fuel * (0.4 + bunch)
    }
    // Loose embers over a smoulder
    if (f.heat > 0 && Math.random() < dt * (0.8 + 6 * f.heat ** 1.5) * Math.sqrt(g.w / 120)) {
      const t = thread(f.look, g.ox + rand(g.radius / 2, g.w - g.radius / 2), g.oy - 1, rand(-6, 6), -rand(10, 40), rand(0.9, 1.9))
      if (t) t.lift = rand(40, 75)
    }
    for (const b of f.burns) {
      if (b.preset !== 'ignite' || b.age * b.speed > g.perimeter / 2) continue
      // The two fuse heads grind along the edge and throw sparks back the way they came
      for (const dir of [-1, 1]) {
        const p = edgeAt(g, b.s0 + dir * b.age * b.speed)
        const tx = -p.ny * dir
        const ty = p.nx * dir
        const n = dt * 80 * b.power
        for (let k = n; k > 0; k--) {
          if (Math.random() > k) break
          const v = rand(60, 260)
          const out = rand(0.35, 1)
          const t = thread(f.look, g.ox + p.x, g.oy + p.y, (-tx * (1 - out * 0.5) + p.nx * out) * v, (-ty * (1 - out * 0.5) + p.ny * out) * v, rand(0.2, 0.6))
          if (t) t.lift *= 0.5
        }
      }
    }
  }

  function crackle(t: Thread) {
    const n = 3 + Math.round(Math.random() * 3)
    const turn = rand(0, TAU)
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * TAU + rand(-0.4, 0.4)
      const v = rand(45, 120)
      const c = thread(t.look, t.x, t.y, Math.cos(a) * v, Math.sin(a) * v, rand(0.12, 0.26))
      if (!c) break
      c.width = 0.8
      c.lift = 0
      c.crackle = false
    }
    flashes.push({ x: t.x, y: t.y, age: 0, life: 0.14, r: 9, look: t.look })
  }

  function move(t: Thread, dt: number) {
    // The wind is the curl of a drifting noise field: it swirls without ever bunching up or thinning out
    const f = t.smoke ? 0.034 : 0.021
    const e = 0.35
    const nx = t.x * f
    const ny = t.y * f + time * 0.85
    const here = noise(nx, ny) + 0.4 * noise(nx * 2.6 + 9, ny * 2.6)
    const du = (noise(nx, ny + e) + 0.4 * noise(nx * 2.6 + 9, (ny + e) * 2.6) - here) / e
    const dv = (noise(nx + e, ny) + 0.4 * noise((nx + e) * 2.6 + 9, ny * 2.6) - here) / e
    const gust = t.smoke ? 85 : 150 * t.gust
    const k = 1 - Math.exp(-dt * t.drag)
    t.vx += (du * gust + Math.sin(t.phase + time * 5) * 8 - t.vx) * k
    t.vy += (Math.min(-dv * gust * 0.8, t.lift * 0.7) - t.lift - t.vy) * k
    t.x += t.vx * dt
    t.y += t.vy * dt
    const before = (t.head + TRAIL - 1) % TRAIL
    if (t.count && (t.x - t.tx[before]!) ** 2 + (t.y - t.ty[before]!) ** 2 < 5) return
    t.tx[t.head] = t.x
    t.ty[t.head] = t.y
    t.tt[t.head] = time
    t.head = (t.head + 1) % TRAIL
    t.count = Math.min(TRAIL, t.count + 1)
  }

  // Stretches to draw this frame, sorted into one list per ink and layer
  const lists = Array.from({ length: INKS * LAYERS }, () => [] as number[])

  function sortThreads() {
    for (const l of lists) l.length = 0
    for (let i = 0; i < threads.length; i++) {
      const t = threads[i]!
      if (t.smoke || t.count < 2 || t.age < 0) continue
      const burnt = clamp01(t.age / t.life)
      for (let part = 0; part < PARTS; part++) {
        // Hot at the head, cooling back along the thread and with the spark's own age
        const heat = Math.min(INKS - 1, Math.round((0.06 + burnt * 0.5 + ((part + 0.5) / PARTS) * 0.6) * (INKS - 1)))
        lists[heat * LAYERS + (i % LAYERS)]!.push(i * PARTS + part)
      }
    }
  }

  /** Adds one stretch of a thread to the path, clipped to what is still exposed */
  function tracePart(ctx: CanvasRenderingContext2D, t: Thread, part: number, length: number) {
    const from = Math.floor((part / PARTS) * length)
    const to = Math.floor(((part + 1) / PARTS) * length)
    if (to <= from) return
    if (from === 0 && t.age < t.life) ctx.moveTo(t.x, t.y)
    else {
      const j = (t.head - 1 - from + TRAIL * 2) % TRAIL
      ctx.moveTo(t.tx[j]!, t.ty[j]!)
    }
    for (let q = from; q <= to; q++) {
      const j = (t.head - 1 - q + TRAIL * 2) % TRAIL
      ctx.lineTo(t.tx[j]!, t.ty[j]!)
    }
  }

  function exposed(t: Thread) {
    const span = t.smoke ? SMOKE_EXPOSURE : EXPOSURE
    let n = 0
    while (n < t.count && time - t.tt[(t.head - 1 - n + TRAIL) % TRAIL]! < span) n++
    return n - 1
  }

  const lengths = new Int16Array(MAX_THREADS)

  /** Smoke follows its thread as soft puffs that widen and thin out towards the tail */
  function drawSmoke(ctx: CanvasRenderingContext2D) {
    for (let i = 0; i < threads.length; i++) {
      const t = threads[i]!
      const length = lengths[i]!
      if (!t.smoke || t.age < 0 || length < 2) continue
      const lf = clamp01(t.age / (t.life + SMOKE_EXPOSURE))
      const level = smooth(0, 0.15, lf) * (1 - lf) ** 1.3 * (dark ? 0.15 : 0.13)
      for (let q = 0; q <= length; q++) {
        const j = (t.head - 1 - q + TRAIL * 2) % TRAIL
        const along = (q + 0.5) / (length + 1)
        const r = t.width * (0.7 + 1.1 * along + 1.3 * lf)
        ctx.globalAlpha = level * Math.sin(Math.PI * along ** 0.7)
        ctx.drawImage(t.look.smoke, t.tx[j]! - r, t.ty[j]! - r, r * 2, r * 2)
      }
    }
    ctx.globalAlpha = 1
  }

  function drawThreads(ctx: CanvasRenderingContext2D) {
    for (let i = 0; i < threads.length; i++) lengths[i] = exposed(threads[i]!)
    drawSmoke(ctx)
    sortThreads()
    ctx.lineJoin = 'round'
    ctx.lineCap = 'butt'
    for (let l = 0; l < lists.length; l++) {
      const list = lists[l]!
      if (!list.length) continue
      const ink = Math.floor(l / LAYERS)
      const cool = ink / INKS
      for (const pass of [0, 1]) {
        ctx.globalAlpha = (pass ? 1 : dark ? 0.13 : 0.1) * (1 - cool) ** (dark ? 0.8 : 0.9)
        ctx.lineWidth = pass ? (dark ? 1.35 - 0.85 * cool : 2.1 - 1.4 * cool) : dark ? 4.5 : 7
        let look = threads[Math.floor(list[0]! / PARTS)]!.look
        ctx.strokeStyle = look.inks[ink]!
        ctx.beginPath()
        for (const id of list) {
          const i = Math.floor(id / PARTS)
          const t = threads[i]!
          if (t.look !== look) {
            ctx.stroke()
            look = t.look
            ctx.strokeStyle = look.inks[ink]!
            ctx.beginPath()
          }
          if (lengths[i]! > 0) tracePart(ctx, t, id % PARTS, lengths[i]!)
        }
        ctx.stroke()
      }
    }
    // A bright point at every head
    for (const t of threads) {
      if (t.smoke || t.age < 0 || t.age > t.life) continue
      const lf = t.age / t.life
      const a = (1 - lf * lf) * (0.75 + 0.25 * Math.sin(t.age * 31 + t.phase))
      const r = t.width * (dark ? 4.6 : 3.6)
      ctx.globalAlpha = a * (dark ? 0.75 : 0.8)
      ctx.drawImage(t.look.halo, t.x - r, t.y - r, r * 2, r * 2)
    }
    ctx.globalAlpha = 1
  }

  function drawFlashes(ctx: CanvasRenderingContext2D, dt: number) {
    for (let i = flashes.length - 1; i >= 0; i--) {
      const l = flashes[i]!
      l.age += dt
      if (l.age >= l.life) {
        flashes.splice(i, 1)
        continue
      }
      const q = l.age / l.life
      ctx.globalAlpha = (1 - q) ** 2 * (dark ? 0.9 : 0.5)
      const r = l.r * (0.6 + 0.4 * q)
      ctx.drawImage(l.look.halo, l.x - r, l.y - r, r * 2, r * 2)
    }
    for (const f of fires) {
      for (const b of f.burns) {
        if (f.reduced || b.preset !== 'ignite' || b.age * b.speed > f.g.perimeter / 2) continue
        for (const dir of [-1, 1]) {
          const p = edgeAt(f.g, b.s0 + dir * b.age * b.speed)
          const r = rand(13, 19)
          ctx.globalAlpha = dark ? 1 : 0.8
          ctx.drawImage(f.look.halo, f.g.ox + p.x - r, f.g.oy + p.y - r, r * 2, r * 2)
        }
      }
    }
    ctx.globalAlpha = 1
  }

  function draw(ctx: CanvasRenderingContext2D, dt: number, w: number, h: number) {
    for (const f of fires) emit(f, dt)
    for (let i = threads.length - 1; i >= 0; i--) {
      const t = threads[i]!
      const alive = t.age < t.life
      t.age += dt
      if (t.age < 0) continue
      if (t.age < t.life) move(t, dt)
      else if (alive && t.crackle) crackle(t)
      // A spent spark stays until its last stretch has faded
      if (t.age > t.life + (t.smoke ? SMOKE_EXPOSURE : EXPOSURE)) {
        threads[i] = threads[threads.length - 1]!
        threads.pop()
        pool.push(t)
      }
    }
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
    for (const f of fires) strokeCoals(ctx, f, dark ? [[13, 0.04], [8, 0.07], [4, 0.15], [1.3, 0.95]] : [[7, 0.08], [4, 0.12], [1.5, 0.95]])
    drawThreads(ctx)
    drawFlashes(ctx, dt)
    if (dark && threads.length) {
      // Bloom: the whole picture shrunk to a few pixels and laid back over itself
      bloom ??= document.createElement('canvas')
      const bw = Math.max(1, Math.round(w / 7))
      const bh = Math.max(1, Math.round(h / 7))
      if (bloom.width !== bw || bloom.height !== bh) {
        bloom.width = bw
        bloom.height = bh
      }
      const bc = bloom.getContext('2d')!
      bc.clearRect(0, 0, bw, bh)
      bc.imageSmoothingQuality = 'medium'
      bc.drawImage(ctx.canvas, 0, 0, bw, bh)
      ctx.globalAlpha = 0.4
      ctx.drawImage(bloom, 0, 0, w, h)
      ctx.globalAlpha = 1
    }
    // Threads run out of sight towards the borders instead of being cut off
    ctx.globalCompositeOperation = 'destination-out'
    for (const [x0, y0, x1, y1] of [[0, 0, 0, 34], [0, 0, 22, 0], [w, 0, w - 22, 0], [0, h, 0, h - 16]] as const) {
      const fade = ctx.createLinearGradient(x0, y0, x1, y1)
      fade.addColorStop(0, '#000')
      fade.addColorStop(1, 'transparent')
      ctx.fillStyle = fade
      ctx.fillRect(x1 < x0 ? x1 : 0, y1 < y0 ? y1 : 0, x1 === x0 ? w : 22, y1 === y0 ? h : Math.abs(y1 - y0))
    }
    ctx.globalCompositeOperation = 'source-over'
    return threads.length + flashes.length > 0
  }

  function sizeCanvas(cv: HTMLCanvasElement) {
    const host = cv.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const cw = Math.round(host.width * dpr)
    const ch = Math.round(host.height * dpr)
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw
      cv.height = ch
    }
    return host
  }

  function measure(el: HTMLElement, host: DOMRect): Geometry {
    const rect = el.getBoundingClientRect()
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
      const none = new Float32Array(0)
      f = { el, css, look, g: measure(el, cv.getBoundingClientRect()), n: 0, step: 1, x: none, y: none, nx: none, ny: none, fuel: none, coal: none, burns: [], level: 0, heat: 0, reduced }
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
    const same = g.w === f.g.w && g.h === f.g.h && g.radius === f.g.radius
    f.g = g
    if (!same) sampleOutline(f)
  }

  function tick(now: number) {
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    const dt = Math.min(0.04, (now - last) / 1000 || 0.016)
    last = now
    time += dt
    const host = sizeCanvas(cv)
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
    if (draw(ctx, dt, host.width, host.height) || fires.length) raf = requestAnimationFrame(tick)
    else stop()
  }

  function run() {
    active.value = true
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    fires.length = 0
    clear()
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
    const host = cv.getBoundingClientRect()
    track(f, host)
    const { g } = f
    const x = origin ? origin.x - host.left - g.ox : g.w / 2
    const y = origin ? origin.y - host.top - g.oy : 0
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
    if (level <= 0) return
    fireFor(cv, el, css).level = Math.min(1, level)
    run()
  }

  onBeforeUnmount(stop)

  return { trigger, setSmoulder, stop, active }
}

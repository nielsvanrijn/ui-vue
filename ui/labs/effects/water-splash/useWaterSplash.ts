import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { levelOf, watchPace } from '../../../device'
import { watchOnScreen } from '../../../motion'
import { createClipFade } from '../clip'
import { densityOf, pointOf, rectOf, scaleOf } from '../space'
import { WATER_SUPPORT } from './support'

export interface WaterSplashOptions {
  /** Any CSS colour, `var(--ui-info)` included */
  color?: string
  /** Scales the amount of water, 0–2 */
  intensity?: number
  /** Radius in px a ripple grows to; by default it follows the element's size */
  radius?: number
}

export interface WaterSplashOrigin {
  x: number
  y: number
}

/**
 * - `splash`: the outline heaves up under the press, throws off drops and sends waves round the element
 * - `drip`: swells run down the outline, gather underneath and pinch off in drops
 * - `ripple`: rings spread from the origin and rock the outline as they pass it
 * - `rain`: a short shower that dents the top edge and sets it rippling
 */
export type WaterSplashPreset = 'splash' | 'drip' | 'ripple' | 'rain'

export interface WaterSplashBurst {
  preset?: WaterSplashPreset
  /** Colour for this burst only; defaults to the options' colour */
  color?: string
  /** Another element under the same canvas to draw around; defaults to the composable's target */
  target?: HTMLElement
  /** Intensity for this burst only, 0–2 */
  intensity?: number
  /** Radius in px for this ripple only; it never grows past the canvas */
  radius?: number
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

const WHITE: Rgb = { r: 255, g: 255, b: 255 }
const BLACK: Rgb = { r: 0, g: 0, b: 0 }

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const mix = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })
const rgba = (c: Rgb, a = 1) => `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${clamp(a)})`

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

const EDGE: EdgePoint = { x: 0, y: 0, nx: 0, ny: 0 }

function setEdge(x: number, y: number, nx: number, ny: number) {
  EDGE.x = x
  EDGE.y = y
  EDGE.nx = nx
  EDGE.ny = ny
  return EDGE
}

function corner(cx: number, cy: number, r: number, a: number) {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return setEdge(cx + c * r, cy + s * r, c, s)
}

/**
 * Point and outward normal at arc length `s` along a rounded rect, clockwise from the top-left.
 * Returns one shared object, overwritten by the next call.
 */
function edgeAt(g: Geometry, s: number): EdgePoint {
  const { w, h, radius: r } = g
  const top = w - 2 * r
  const side = h - 2 * r
  const arc = (Math.PI / 2) * r
  const q = Math.PI / 2
  let d = ((s % g.perimeter) + g.perimeter) % g.perimeter
  if (d <= top) return setEdge(r + d, 0, 0, -1)
  d -= top
  if (d < arc) return corner(w - r, r, r, d / r - q)
  d -= arc
  if (d <= side) return setEdge(w, r + d, 1, 0)
  d -= side
  if (d < arc) return corner(w - r, h - r, r, d / r)
  d -= arc
  if (d <= top) return setEdge(w - r - d, h, 0, 1)
  d -= top
  if (d < arc) return corner(r, h - r, r, d / r + q)
  d -= arc
  if (d <= side) return setEdge(0, h - r - d, -1, 0)
  d -= side
  return r ? corner(r, r, r, d / r + Math.PI) : setEdge(0, 0, 0, -1)
}

/** Arc length of the outline point nearest to (x, y), in element coordinates */
function nearestEdge(g: Geometry, x: number, y: number) {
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

/** Arc length on outline `to` of the point that sits at `s` on `from`: the same part of the same side or corner */
function carry(from: Geometry, to: Geometry, s: number) {
  const parts = (g: Geometry) => [g.w - 2 * g.radius, (Math.PI / 2) * g.radius, g.h - 2 * g.radius, (Math.PI / 2) * g.radius]
  const a = parts(from)
  const b = parts(to)
  let d = ((s % from.perimeter) + from.perimeter) % from.perimeter
  let start = 0
  for (let i = 0; i < 8; i++) {
    const long = a[i % 4]!
    if (d <= long && long > 0) return start + (d / long) * b[i % 4]!
    d -= long
    start += b[i % 4]!
  }
  return 0
}

/** Height of the top edge at x (element coordinates), following the corner radius */
function topAt(g: Geometry, x: number) {
  const r = g.radius
  const d = x < r ? r - x : x > g.w - r ? x - (g.w - r) : 0
  return d ? r - Math.sqrt(Math.max(0, r * r - d * d)) : 0
}

interface Paint {
  /** Soft round glows in the colour and in the hot core colour */
  halo: HTMLCanvasElement
  hot: HTMLCanvasElement
  body: string
  line: string
  core: Rgb
}

/** The outline as a taut water surface: a closed string of points that swing along their normal */
interface Surface {
  el: HTMLElement
  g: Geometry
  n: number
  /** Distance between points in px */
  ds: number
  bx: Float32Array
  by: Float32Array
  nx: Float32Array
  ny: Float32Array
  /** Height above the outline, and its speed */
  h: Float32Array
  v: Float32Array
  /** Height as drawn, with the swells added, and the resulting points */
  top: Float32Array
  x: Float32Array
  y: Float32Array
  /** Brightness level per point, 0 to LEVELS */
  level: Uint8Array
  /** Drops its crests may still throw off */
  spray: number
  still: boolean
  paint: Paint
}

/** A bulge of water travelling along the surface */
interface Swell {
  on: Surface
  s: number
  dir: 1 | -1
  v: number
  size: number
  age: number
  /** Time spent gathering at the bottom, -1 while still running */
  hang: number
}

interface Drop {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  /** Negative while waiting to start */
  age: number
  life: number
  /** The surface it can fall back on, and the point it is still tied to by a thread, or -1 */
  on: Surface | undefined
  tie: number
  /** Splashes up smaller drops when it lands */
  burst: boolean
  paint: Paint
}

interface Ring { x: number, y: number, radius: number, width: number, age: number, life: number, seed: number, on: Surface, paint: Paint }
interface Flash { x: number, y: number, radius: number, age: number, life: number, paint: Paint }
interface Shower { on: Surface, age: number, life: number, rate: number, carry: number }
interface Sheen { el: HTMLElement, g: Geometry, age: number, life: number, paint: Paint }

const STEP = 1 / 240
const GRAVITY = 820
/** Wave speed in px/s, pull back to rest and damping of the surface */
const WAVE = 235
const PULL = 150
const DAMP = 2.6
const LEVELS = 14
const MAX_DROPS = 160
/** Longest a thread between a drop and the surface gets, in px and seconds */
const THREAD = 20
const THREAD_TIME = 0.16
// Width and alpha of the soft strokes under a line of light
const HALO = [[13, 0.05], [9, 0.08], [5.5, 0.14], [2.8, 0.34]] as const
const LIGHT_HALO = [[9, 0.12], [3.4, 0.42]] as const
/** Shortest time in ms between two pictures of the lighter version */
const LIGHT_GAP = 12

function keep<T>(list: T[], alive: (item: T) => boolean) {
  let n = 0
  for (const item of list) if (alive(item)) list[n++] = item
  list.length = n
}

/**
 * Turns the outline of `target` (or another element under the canvas) into a surface of luminous
 * water, drawn on `canvas`. The canvas overlays the target and should leave room around it.
 */
export function useWaterSplash(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<WaterSplashOptions> = {},
) {
  const active = ref(false)
  let dark = true
  /** The version for slow devices: fewer pixels, points and strokes. Read when the canvas opens */
  let light = false
  let paced: (() => void) | undefined
  let dpr = 1
  let cw = 0
  let ch = 0
  let raf = 0
  let sight: (() => void) | undefined
  let last = 0
  let zoom = 1
  let clock = 0
  const surfaces: Surface[] = []
  const swells: Swell[] = []
  const drops: Drop[] = []
  const rings: Ring[] = []
  const flashes: Flash[] = []
  const showers: Shower[] = []
  const sheens: Sheen[] = []
  const fade = createClipFade()

  function clear() {
    for (const list of [surfaces, swells, drops, rings, flashes, showers, sheens]) list.length = 0
    clock = 0
  }

  function sprite(c: Rgb) {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 64
    const ctx = cv.getContext('2d')!
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    for (const [at, a] of [[0, 1], [0.14, 0.78], [0.3, 0.38], [0.52, 0.13], [0.76, 0.03], [1, 0]] as const) grad.addColorStop(at, rgba(c, a))
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 64, 64)
    return cv
  }

  function paintOf(c: Rgb): Paint {
    const core = dark ? mix(c, WHITE, 0.88) : mix(c, BLACK, 0.26)
    return { halo: sprite(c), hot: sprite(core), body: rgba(c), line: rgba(core), core }
  }

  /** A flat surface along this outline */
  function layOut(g: Geometry) {
    const n = Math.round(clamp(g.perimeter / (light ? 2.6 : 1.7), 40, light ? 420 : 720))
    const make = () => new Float32Array(n)
    const o = {
      g, n, ds: g.perimeter / n, bx: make(), by: make(), nx: make(), ny: make(), h: make(), v: make(), top: make(), x: make(), y: make(),
      level: new Uint8Array(n),
    }
    for (let i = 0; i < n; i++) {
      const p = edgeAt(g, i * o.ds)
      o.bx[i] = g.ox + p.x
      o.by[i] = g.oy + p.y
      o.nx[i] = p.nx
      o.ny[i] = p.ny
    }
    return o
  }

  /** The surface for this element, still swinging if there is one already */
  function surfaceOf(el: HTMLElement, g: Geometry, paint: Paint) {
    const found = surfaces.find(o => o.el === el)
    if (found) {
      follow(found, g)
      found.paint = paint
      found.still = false
      return found
    }
    const o: Surface = { el, ...layOut(g), spray: 0, still: false, paint }
    surfaces.push(o)
    return o
  }

  /** Lays the surface along the element's outline as it is now, with its waves, swells and rings */
  function follow(o: Surface, g: Geometry) {
    const from = o.g
    const grown = Math.abs(g.w - from.w) + Math.abs(g.h - from.h) + Math.abs(g.radius - from.radius) > 0.1
    const dx = g.ox - from.ox
    const dy = g.oy - from.oy
    if (!grown && Math.abs(dx) + Math.abs(dy) < 0.1) return
    for (const r of rings) {
      if (r.on !== o) continue
      r.x = g.ox + (r.x - from.ox) * g.w / from.w
      r.y = g.oy + (r.y - from.oy) * g.h / from.h
    }
    // A surface that rises past a drop takes it along
    for (const d of drops) {
      const lx = d.x - g.ox
      if (d.on !== o || lx < 0 || lx > g.w) continue
      const above = d.y <= from.oy + topAt(from, clamp(d.x - from.ox, 0, from.w))
      if (above) d.y = Math.min(d.y, g.oy + topAt(g, lx))
    }
    if (!grown) {
      for (let i = 0; i < o.n; i++) {
        o.bx[i]! += dx
        o.by[i]! += dy
      }
      o.g = g
      return
    }
    const { n, ds, h, v } = o
    const next = layOut(g)
    // Being stretched calms the waves, so a quick series of splashes on a rising level doesn't pile up
    const keeps = Math.exp(-(Math.abs(g.w - from.w) + Math.abs(g.h - from.h)) / 70)
    for (let i = 0; i < next.n; i++) {
      const at = carry(g, from, i * next.ds) / ds
      const a = Math.floor(at) % n
      const b = (a + 1) % n
      const t = at - Math.floor(at)
      next.h[i] = (h[a]! + (h[b]! - h[a]!) * t) * keeps
      next.v[i] = (v[a]! + (v[b]! - v[a]!) * t) * keeps
    }
    for (const w of swells) if (w.on === o) w.s = carry(from, g, w.s)
    for (const d of drops) {
      if (d.tie >= 0 && (d.on ?? surfaces[0]) === o) d.tie = Math.round(carry(from, g, d.tie * ds) / next.ds) % next.n
    }
    Object.assign(o, next)
  }

  /** Kicks the surface around arc length `s`: outwards when positive */
  function kick(o: Surface, s: number, width: number, speed: number) {
    const mid = s / o.ds
    const reach = Math.ceil((width * 2.4) / o.ds)
    for (let k = -reach; k <= reach; k++) {
      const i = (((Math.round(mid) + k) % o.n) + o.n) % o.n
      o.v[i]! += speed * Math.exp(-(((k * o.ds) / width) ** 2))
    }
    o.still = false
  }

  function drop(x: number, y: number, vx: number, vy: number, r: number, life: number, paint: Paint, more: Partial<Drop> = {}) {
    if (drops.length < MAX_DROPS) drops.push({ x, y, vx, vy, r, life, age: 0, on: undefined, tie: -1, burst: false, paint, ...more })
  }

  function flash(x: number, y: number, radius: number, life: number, paint: Paint) {
    if (flashes.length < 40) flashes.push({ x, y, radius, age: 0, life, paint })
  }

  function spawn(preset: WaterSplashPreset, el: HTMLElement, g: Geometry, x: number, y: number, at: boolean, paint: Paint, k: number, radius?: number) {
    const o = surfaceOf(el, g, paint)
    if (preset === 'rain') showers.push({ on: o, age: 0, life: 0.5 + 0.35 * k, rate: 26 + 30 * k, carry: 0 })
    else if (preset === 'ripple') spawnRipple(o, x, y, k, radius)
    else if (preset === 'drip') spawnDrip(o, at ? (x - g.ox) / g.w : 0.5, k)
    else spawnSplash(o, x, k)
  }

  function spawnSplash(o: Surface, x: number, k: number) {
    const { g, paint } = o
    const lx = clamp(x - g.ox, g.radius * 0.6, g.w - g.radius * 0.6)
    const s = nearestEdge(g, lx, topAt(g, lx) - 1)
    const px = g.ox + lx
    const py = g.oy + topAt(g, lx)
    const cap = Math.sqrt(2 * GRAVITY * Math.max(8, py - 12))
    kick(o, s, 7, 780 * (0.7 + 0.3 * k))
    kick(o, s + 17, 5, -260)
    kick(o, s - 17, 5, -260)
    o.spray = Math.round(12 * k)
    const n = Math.max(6, Math.round(17 * k))
    for (let i = 0; i < n; i++) {
      const lean = ((i + 0.5) / n) * 2 - 1 + rand(-0.12, 0.12)
      const a = -Math.PI / 2 + lean * 1.02
      const v = Math.min(cap, rand(190, 370) * (1 - 0.15 * Math.abs(lean)))
      const from = s + lean * 9
      drop(px + lean * 9, py - 1, Math.cos(a) * v, Math.sin(a) * v, 0.8 + 1.7 * Math.random() ** 2, rand(0.8, 1.2), paint, {
        age: -rand(0, 0.05), on: o, tie: Math.random() < 0.65 ? (((Math.round(from / o.ds) % o.n) + o.n) % o.n) : -1,
      })
    }
    for (let i = 0; i < Math.round(12 * k); i++) {
      const a = -Math.PI / 2 + rand(-1.3, 1.3)
      const v = Math.min(cap, rand(140, 400))
      drop(px, py, Math.cos(a) * v, Math.sin(a) * v, rand(0.5, 0.9), rand(0.3, 0.6), paint, { age: -rand(0, 0.06) })
    }
    // The rebound, once the surface has sunk back
    for (let i = 0; i < 2; i++) drop(px, py, rand(-12, 12), -Math.min(cap, 230 + i * 60), 2.1 - i * 0.6, 1, paint, { age: -0.16, on: o })
    flash(px, py, 34, 0.26, paint)
  }

  function spawnRipple(o: Surface, x: number, y: number, k: number, radius?: number) {
    const { g, paint } = o
    const room = Math.min(x, cw - x, y, ch - y) - 8
    const reach = Math.max(14, Math.min(radius ?? Math.max(g.w, g.h) * 0.5 + 20, room))
    const n = k > 1.3 ? 4 : 3
    for (let i = 0; i < n; i++) rings.push({ x, y, radius: reach * (1 - i * 0.12), width: 1.8 - i * 0.3, age: -i * 0.17, life: 1.15, seed: rand(0, 6), on: o, paint })
    flash(x, y, 20, 0.3, paint)
  }

  function spawnDrip(o: Surface, side: number, k: number) {
    const { g } = o
    const n = Math.max(2, Math.round((g.perimeter < 200 ? 3 : 6) * k))
    for (let i = 0; i < n; i++) {
      const right = i === 0 ? side >= 0.5 : i === 1 ? side < 0.5 : Math.random() < clamp(side, 0.3, 0.7)
      const out = rand(-10, Math.min(40, g.h * 0.4))
      const s = right ? nearestEdge(g, g.w - g.radius, 0) + out : nearestEdge(g, g.radius, 0) - out
      swells.push({ on: o, s, dir: right ? 1 : -1, v: rand(50, 100), size: rand(2.4, 3.6), age: -i * 0.16, hang: -1 })
    }
    for (let i = 0; i < 6; i++) kick(o, rand(0, g.perimeter), 8, rand(40, 80))
    sheens.push({ el: o.el, g, age: 0, life: 0.5, paint: o.paint })
  }

  function rainDrop(sh: Shower) {
    const { on } = sh
    drop(on.g.ox + rand(4, on.g.w - 4), rand(-8, 4), rand(-14, 6), rand(400, 540), rand(1, 1.7), 1.2, on.paint, { on, burst: true })
  }

  function land(d: Drop, o: Surface) {
    const { g } = o
    const s = nearestEdge(g, d.x - g.ox, d.y - g.oy)
    kick(o, s, 4.5, -(d.burst ? 150 : 120) * Math.min(1.6, d.r))
    flash(d.x, d.y, 6 + d.r * 5, 0.24, d.paint)
    if (!d.burst) return
    o.spray = Math.max(o.spray, 1)
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + rand(-1, 1)
      const v = rand(90, 190)
      drop(d.x, d.y - 1, Math.cos(a) * v, Math.sin(a) * v, rand(0.55, 0.95), rand(0.24, 0.4), d.paint)
    }
  }

  function stepSurface(o: Surface) {
    const { n, h, v } = o
    const tension = (WAVE / o.ds) ** 2 * STEP
    const smooth = 0.05
    let left = v[n - 1]!
    const first = v[0]!
    let motion = 0
    for (let i = 0; i < n; i++) {
      const a = i ? i - 1 : n - 1
      const b = i < n - 1 ? i + 1 : 0
      const own = v[i]!
      const right = i < n - 1 ? v[b]! : first
      const bend = h[a]! + h[b]! - 2 * h[i]!
      v[i] = own + bend * tension - (PULL * h[i]! + DAMP * own) * STEP + (left + right - 2 * own) * smooth
      left = own
      motion = Math.max(motion, Math.abs(own) * 0.03)
    }
    // Water is only moved about, so the level as a whole creeps back
    let mean = 0
    for (let i = 0; i < n; i++) mean += h[i]!
    mean = (mean / n) * 0.006
    for (let i = 0; i < n; i++) {
      h[i]! += v[i]! * STEP - mean
      motion = Math.max(motion, Math.abs(h[i]!))
    }
    o.still = motion < 0.25
  }

  function stepSwell(w: Swell) {
    w.age += STEP
    if (w.age < 0.1) return
    const p = edgeAt(w.on.g, w.s)
    if (w.hang < 0) {
      w.v += (GRAVITY * 0.5 * Math.max(0.3, Math.abs(p.nx)) - w.v * 2.6) * STEP
      w.s += w.dir * w.v * STEP
      if (edgeAt(w.on.g, w.s).ny > 0.94) w.hang = 0
      return
    }
    w.hang += STEP
    w.v *= 1 - 5 * STEP
    w.s += w.dir * w.v * STEP
    if (w.hang < 0.42) return
    // Pinches off: the drop falls and the surface snaps back
    const { g, paint } = w.on
    const x = g.ox + p.x
    const y = g.oy + p.y + w.size * 2.6
    const tie = Math.round((((w.s % g.perimeter) + g.perimeter) % g.perimeter) / w.on.ds) % w.on.n
    drop(x, y, rand(-3, 3), 55, w.size * 0.5, 1.1, paint, { tie })
    drop(x, y - 4, rand(-6, 6), 22, w.size * 0.24, 0.7, paint, { age: -0.05 })
    kick(w.on, w.s, 5, 170)
    flash(x, y - 3, 9, 0.2, paint)
    w.age = Infinity
  }

  function stepDrop(d: Drop) {
    d.age += STEP
    if (d.age < 0) return
    const drag = 1 - 0.6 * STEP
    d.vx *= drag
    d.vy = d.vy * drag + GRAVITY * STEP
    const from = d.y
    d.x += d.vx * STEP
    d.y += d.vy * STEP
    if (d.y > ch + 12) d.age = Infinity
    const o = d.on
    if (!o || d.vy <= 0) return
    const lx = d.x - o.g.ox
    if (lx < 1 || lx > o.g.w - 1) return
    const floor = o.g.oy + topAt(o.g, lx)
    if (from <= floor && d.y >= floor) {
      d.y = floor
      land(d, o)
      d.age = Infinity
    }
  }

  function step() {
    for (const o of surfaces) if (!o.still) stepSurface(o)
    for (const w of swells) stepSwell(w)
    for (let i = 0, n = drops.length; i < n; i++) stepDrop(drops[i]!)
    for (const sh of showers) {
      sh.age += STEP
      if (sh.age > sh.life) continue
      sh.carry += STEP * sh.rate * (0.35 + 0.65 * Math.sin((Math.PI * sh.age) / sh.life))
      for (; sh.carry >= 1; sh.carry--) rainDrop(sh)
    }
  }

  const ringRadius = (r: Ring) => r.radius * (1 - (1 - clamp(r.age / r.life)) ** 2.4)

  /** A passing ring lifts the points of the outline it is crossing */
  function rock(r: Ring, dt: number) {
    const o = r.on
    const front = ringRadius(r)
    const push = 1500 * dt * (1 - r.age / r.life)
    if (push <= 0) return
    for (let i = 0; i < o.n; i++) {
      const d = Math.hypot(o.bx[i]! - r.x, o.by[i]! - r.y) - front
      if (d > -7 && d < 7) o.v[i]! += push * (1 - Math.abs(d) / 7)
    }
    o.still = false
  }

  /** Works out where the surface is drawn and how bright each point is */
  function shape(o: Surface) {
    const { n, ds, h, v, top, level } = o
    for (let i = 0; i < n; i++) top[i] = h[i]! > 0 ? h[i]! : h[i]! * 0.45
    for (const w of swells) {
      if (w.on !== o || w.age < 0 || w.age === Infinity) continue
      const grow = clamp(w.age / 0.16)
      const t = w.hang > 0 ? clamp(w.hang / 0.42) : 0
      // Longer behind than in front while it runs; tall and narrow just before it lets go
      const tall = w.size * grow * (0.8 + 2.2 * t ** 2.5)
      const wide = 6.5 - 2.6 * t
      const mid = Math.round(w.s / ds)
      const reach = Math.ceil(34 / ds)
      for (let k = -reach; k <= reach; k++) {
        const d = k * ds * w.dir
        const span = d < 0 ? wide + Math.min(9, w.v * 0.06) : wide * 0.8
        const i = (((mid + k) % n) + n) % n
        top[i]! += tall * Math.exp(-((d / span) ** 2))
      }
    }
    let shed = o.spray > 0
    for (let i = 0; i < n; i++) {
      const a = top[i ? i - 1 : n - 1]!
      const b = top[i < n - 1 ? i + 1 : 0]!
      const t = top[i]!
      // Points lean towards a crest, which sharpens it
      const lean = clamp((b - a) / (2 * ds), -1.2, 1.2) * Math.min(2.2, Math.abs(h[i]!) * 0.3)
      o.x[i] = o.bx[i]! + o.nx[i]! * t - o.ny[i]! * lean
      o.y[i] = o.by[i]! + o.ny[i]! * t + o.nx[i]! * lean
      level[i] = Math.min(LEVELS, Math.round(clamp(Math.abs(t) / 4.5 + Math.abs(v[i]!) / 230 - 0.07) ** 0.8 * LEVELS))
      if (shed && t > 4.5 && t > a && t >= b && v[i]! > 70 && Math.random() < 0.3) {
        shed = false
        o.spray--
        const speed = v[i]! * 0.7 + 60
        const side = rand(-0.5, 0.5) * speed
        drop(o.x[i]!, o.y[i]!, o.nx[i]! * speed - o.ny[i]! * side, o.ny[i]! * speed + o.nx[i]! * side, rand(0.8, 1.5), rand(0.5, 0.9), o.paint, { tie: i })
      }
    }
  }

  function drawSurface(ctx: CanvasRenderingContext2D, o: Surface) {
    const { n, x, y, level, paint } = o
    // The film between the outline and the raised surface
    ctx.beginPath()
    for (let i = 0; i < n; i++) ctx.lineTo(x[i]!, y[i]!)
    ctx.closePath()
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(o.bx[i]!, o.by[i]!)
    ctx.closePath()
    ctx.fillStyle = paint.body
    ctx.globalAlpha = dark ? 0.34 : 0.26
    ctx.fill('evenodd')
    for (let l = 1; l <= LEVELS; l++) {
      let any = false
      let pen = false
      ctx.beginPath()
      for (let i = 0; i < n; i++) {
        if (level[i] !== l) {
          pen = false
          continue
        }
        const j = i < n - 1 ? i + 1 : 0
        if (!pen) ctx.moveTo(x[i]!, y[i]!)
        pen = true
        ctx.lineTo(x[j]!, y[j]!)
        any = true
      }
      if (any) line(ctx, paint, l / LEVELS, 0.75 + 0.75 * (l / LEVELS))
    }
  }

  /** Strokes the current path as light: soft halo, colour body, bright core */
  function line(ctx: CanvasRenderingContext2D, paint: Paint, level: number, width: number) {
    ctx.strokeStyle = paint.body
    for (const [w, a] of light ? LIGHT_HALO : HALO) {
      ctx.globalAlpha = level * a * (dark ? 1 : 0.7)
      ctx.lineWidth = w * (0.6 + 0.4 * level)
      ctx.stroke()
    }
    ctx.strokeStyle = paint.line
    ctx.globalAlpha = Math.min(1, level * 1.1)
    ctx.lineWidth = width
    ctx.stroke()
  }

  function glow(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, x: number, y: number, radius: number, alpha: number) {
    if (alpha < 0.01) return
    ctx.globalAlpha = Math.min(1, alpha)
    ctx.drawImage(img, x - radius, y - radius, radius * 2, radius * 2)
  }

  const edgeFade = (x: number, y: number) => clamp(Math.min(x, cw - x, y, ch - y) / 18)

  /** A drop is a soft orb of light, stretched along its path and quivering after it lets go */
  function drawDrop(ctx: CanvasRenderingContext2D, d: Drop) {
    if (d.age < 0 || d.age > d.life) return
    const t = d.age / d.life
    const alpha = Math.min(1, (1 - t) * 2.6) * edgeFade(d.x, d.y)
    if (alpha < 0.02) return
    const { paint, r } = d
    const o = surfaces[0]
    if (d.tie >= 0) {
      const from = d.on ?? o
      const ax = from?.x[d.tie]
      const ay = from?.y[d.tie]
      const gap = ax === undefined || ay === undefined ? Infinity : Math.hypot(d.x - ax, d.y - ay)
      if (gap > THREAD || d.age > THREAD_TIME) d.tie = -1
      else {
        const k = 1 - gap / THREAD
        ctx.beginPath()
        ctx.moveTo(ax!, ay!)
        ctx.lineTo(d.x, d.y)
        line(ctx, paint, alpha * (0.25 + 0.75 * k), 0.4 + r * 0.9 * k)
      }
    }
    const speed = Math.hypot(d.vx, d.vy)
    const quiver = 0.22 * Math.sin(d.age * 46) * Math.exp(-d.age * 5)
    const long = 1 + Math.min(1.9, speed / 210) + quiver
    const c = d.vx / (speed || 1)
    const s = d.vy / (speed || 1)
    ctx.save()
    ctx.transform(c, s, -s, c, d.x, d.y)
    ctx.globalAlpha = alpha * (dark ? 0.8 : 0.42)
    const w = r * 4.6 + 2
    ctx.drawImage(paint.halo, -w * long * 0.95, -w, w * long * 1.65, w * 2)
    ctx.globalAlpha = alpha
    const q = r * (light ? 2.5 : 2.1) * (1 - quiver * 0.5)
    // Twice, for a dense core with a soft rim
    for (let i = light ? 1 : 0; i < 2; i++) ctx.drawImage(paint.hot, -q * long * 1.2, -q, q * long * 2.1, q * 2)
    ctx.restore()
  }

  function drawRing(ctx: CanvasRenderingContext2D, o: Ring) {
    const t = o.age / o.life
    const rx = Math.max(0.5, ringRadius(o))
    const a = (1 - t) ** 1.4
    const light = ctx.createConicGradient(0, o.x, o.y)
    for (let i = 0; i <= 20; i++) {
      const u = (i / 20) * Math.PI * 2
      light.addColorStop(i / 20, rgba(o.paint.core, clamp(0.5 + 0.36 * Math.sin(u * 2 + o.seed + o.age * 6) + 0.22 * Math.sin(u * 5 - o.seed * 2 - o.age * 9))))
    }
    // A bright crest with a fainter echo just behind it
    for (let echo = 0; echo < 2; echo++) {
      const base = Math.max(0.5, rx - echo * (3 + 5 * t))
      const level = a * (echo ? 0.4 : 1)
      ctx.beginPath()
      for (let i = 0; i < 80; i++) {
        const u = (i / 80) * Math.PI * 2
        const k = base * (1 + 0.012 * Math.sin(u * 6 + o.seed + o.age * 8 + echo))
        ctx.lineTo(o.x + Math.cos(u) * k, o.y + Math.sin(u) * k)
      }
      ctx.closePath()
      ctx.strokeStyle = o.paint.body
      for (const [w, al] of light ? LIGHT_HALO : HALO) {
        ctx.globalAlpha = level * al * (dark ? 0.9 : 0.6)
        ctx.lineWidth = w
        ctx.stroke()
      }
      ctx.strokeStyle = light
      ctx.globalAlpha = level
      ctx.lineWidth = o.width * (1 - 0.4 * t)
      ctx.stroke()
    }
  }

  function draw(ctx: CanvasRenderingContext2D, dt: number) {
    for (const r of rings) {
      r.age += dt
      if (r.age > 0 && r.age < r.life) rock(r, dt)
    }
    for (clock += dt; clock >= STEP; clock -= STEP) step()

    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
    ctx.lineCap = 'butt'
    ctx.lineJoin = 'round'

    for (const o of sheens) {
      o.age += dt
      const k = clamp(1 - o.age / o.life) ** 2 * clamp(o.age / 0.06)
      ctx.beginPath()
      ctx.roundRect(o.g.ox, o.g.oy, o.g.w, o.g.h, o.g.radius)
      line(ctx, o.paint, k * 0.8, 1.1)
    }
    for (const o of flashes) {
      o.age += dt
      const t = o.age / o.life
      if (t < 1) glow(ctx, o.paint.halo, o.x, o.y, o.radius * (0.7 + 0.5 * t), (1 - t) ** 2 * (dark ? 0.9 : 0.4))
    }
    for (const r of rings) if (r.age > 0 && r.age < r.life) drawRing(ctx, r)
    for (const o of surfaces) {
      shape(o)
      drawSurface(ctx, o)
    }
    ctx.lineCap = 'round'
    for (const d of drops) drawDrop(ctx, d)
    ctx.globalAlpha = 1

    keep(drops, d => d.age < d.life)
    keep(swells, w => w.age !== Infinity)
    keep(rings, r => r.age < r.life)
    keep(flashes, o => o.age < o.life)
    keep(showers, o => o.age < o.life)
    keep(sheens, o => o.age < o.life)
    const busy = drops.length + swells.length + rings.length + flashes.length + showers.length + sheens.length > 0
    if (!busy && surfaces.every(o => o.still)) surfaces.length = 0
    return busy || surfaces.length > 0
  }

  function sizeCanvas(cv: HTMLCanvasElement) {
    zoom = scaleOf(cv)
    const host = rectOf(cv, zoom)
    if (!cv.width) light = levelOf(WATER_SUPPORT) === 'lighter'
    dpr = densityOf(zoom, light ? 1.5 : 3)
    cw = host.width
    ch = host.height
    const pw = Math.round(cw * dpr)
    const ph = Math.round(ch * dpr)
    if (cv.width !== pw || cv.height !== ph) {
      cv.width = pw
      cv.height = ph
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

  /** Keeps everything on its element while that moves or resizes; what belongs to one that is gone, goes */
  function track(cv: HTMLCanvasElement) {
    const host = sizeCanvas(cv)
    const seen = new Map<HTMLElement, Geometry>()
    const at = (el: HTMLElement) => {
      let g = seen.get(el)
      if (!g) seen.set(el, g = measure(el, host))
      return g
    }
    const gone = (o: Surface) => !at(o.el).w || !at(o.el).h
    for (const o of surfaces) if (!gone(o)) follow(o, at(o.el))
    for (const o of sheens) o.g = at(o.el)
    if (!surfaces.some(gone)) return
    for (const d of drops) if (d.on && gone(d.on)) d.on = undefined
    keep(swells, w => !gone(w.on))
    keep(rings, r => !gone(r.on))
    keep(showers, s => !gone(s.on))
    keep(surfaces, o => !gone(o))
  }

  function tick(now: number) {
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    if (light && now - last < LIGHT_GAP) return void (raf = requestAnimationFrame(tick))
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016)
    last = now
    track(cv)
    const busy = draw(ctx, dt)
    fade.apply(ctx)
    if (busy) raf = requestAnimationFrame(tick)
    else stop()
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    paced?.()
    paced = undefined
    sight?.()
    sight = undefined
    clear()
    fade.reset()
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  /**
   * Fires an effect. `origin` is in client coordinates; without one the effect starts at the
   * element's centre, and a drip all round.
   */
  function trigger(origin?: WaterSplashOrigin, burst: WaterSplashBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    const opts = toValue(options)
    const preset = burst.preset ?? 'splash'
    const intensity = clamp(burst.intensity ?? opts.intensity ?? 1, 0, 2)
    const host = cv.parentElement ?? el
    dark = isDark(host)
    const paint = paintOf(resolveColor(host, burst.color ?? opts.color ?? 'var(--ui-info)') ?? { r: 56, g: 152, b: 236 })
    const hostRect = sizeCanvas(cv)
    const g = measure(el, hostRect)
    if (!g.w || !g.h) return
    const from = origin && pointOf(origin, zoom)
    const x = from ? from.x - hostRect.left : g.ox + g.w / 2
    const y = from ? from.y - hostRect.top : g.oy + g.h / 2

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) sheens.push({ el, g, age: 0, life: 0.5, paint })
    else spawn(preset, el, g, x, y, !!origin, paint, intensity, burst.radius ?? opts.radius)

    active.value = true
    paced ??= watchPace()
    sight ??= watchOnScreen(cv, on => on || stop())
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }

  onBeforeUnmount(stop)

  return { trigger, stop, active }
}

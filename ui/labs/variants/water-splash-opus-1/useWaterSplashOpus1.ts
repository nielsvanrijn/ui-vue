import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

export interface WaterSplashOptions {
  /** Any CSS colour, `var(--ui-info)` included */
  color?: string
  /** Scales the amount of water, 0–2 */
  intensity?: number
}

export interface WaterSplashOrigin {
  x: number
  y: number
}

/**
 * - `splash`: a crown of light trails thrown up from the origin, that falls and glints along the bottom edge
 * - `drip`: glowing drops run down the outline with a trail behind them and drip off the bottom
 * - `ripple`: shimmering rings of light with a little mist, from the origin
 * - `rain`: a short shower of light streaks that burst on the element's top edge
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

/** Height of the top edge at x (element coordinates), following the corner radius */
function topAt(g: Geometry, x: number) {
  const r = g.radius
  const d = x < r ? r - x : x > g.w - r ? x - (g.w - r) : 0
  return d ? r - Math.sqrt(Math.max(0, r * r - d * d)) : 0
}

interface Paint {
  /** Soft round glow, blitted for every halo */
  halo: HTMLCanvasElement
  /** The same glow in the hot core colour */
  hot: HTMLCanvasElement
  body: string
  /** Core colours from fresh and hot to old and cool */
  cores: string[]
  core: Rgb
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
  drag: number
  gravity: number
  /** Canvas y where the drop lands, NaN for none, and the x range it can land on */
  floor: number
  x0: number
  x1: number
  /** The element it lands on, and whether it bursts there, as rain does */
  host: Geometry | undefined
  burst: boolean
  /** Next drop of the crown while a strand of light still ties them together */
  link: Drop | undefined
  /** The head is gone and only the trail runs out */
  done: boolean
  tx: Float32Array
  ty: Float32Array
  head: number
  count: number
  length: number
  paint: Paint
}

interface Runner {
  g: Geometry
  s: number
  dir: 1 | -1
  v: number
  r: number
  age: number
  /** Trail length in px along the outline */
  trail: number
  /** Time spent gathering at the bottom edge, -1 while still running */
  hang: number
  gone: boolean
  paint: Paint
}

interface Mote { x: number, y: number, vx: number, vy: number, size: number, age: number, life: number, seed: number, paint: Paint }
interface Ring { x: number, y: number, radius: number, flat: number, width: number, age: number, life: number, seed: number, paint: Paint }
interface Glint { g: Geometry, s: number, reach: number, age: number, life: number, paint: Paint }
interface Flash { x: number, y: number, radius: number, age: number, life: number, paint: Paint }
interface Shower { g: Geometry, age: number, life: number, rate: number, carry: number, paint: Paint }
interface Sheen { g: Geometry, age: number, life: number, paint: Paint }

const STEP = 1 / 120
const TRAIL = 12
/** Longest visible trail in px */
const MAX_TRAIL = 24
const GRAVITY = 900
const MAX_DROPS = 220
const MAX_MOTES = 90
const STRAND = 0.17
// Width and alpha of the soft strokes under a ring and under the wet outline
const RING_HALO = [[9, 0.05], [6, 0.08], [3.4, 0.14]] as const
const SHEEN = [[14, 0.05], [10, 0.07], [7, 0.09], [4, 0.13]] as const

// Scratch ribbon: centre line and half widths of the trail being drawn
const px = new Float32Array(TRAIL + 1)
const py = new Float32Array(TRAIL + 1)

function keep<T>(list: T[], alive: (item: T) => boolean) {
  let n = 0
  for (const item of list) if (alive(item)) list[n++] = item
  list.length = n
}

/**
 * Draws water as long-exposure light on `canvas` around `target` (or another element under it).
 * The canvas overlays the target and should leave room around it for the drops.
 */
export function useWaterSplashOpus1(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<WaterSplashOptions> = {},
) {
  const active = ref(false)
  let dark = true
  let dpr = 1
  let cw = 0
  let ch = 0
  let raf = 0
  let last = 0
  let clock = 0
  let steps = 0
  const drops: Drop[] = []
  const runners: Runner[] = []
  const motes: Mote[] = []
  const rings: Ring[] = []
  const glints: Glint[] = []
  const flashes: Flash[] = []
  const showers: Shower[] = []
  const sheens: Sheen[] = []

  function clear() {
    for (const list of [drops, runners, motes, rings, glints, flashes, showers, sheens]) list.length = 0
    clock = 0
  }

  function sprite(c: Rgb) {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 64
    const ctx = cv.getContext('2d')!
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    for (const [at, a] of [[0, 1], [0.12, 0.72], [0.28, 0.36], [0.5, 0.13], [0.75, 0.03], [1, 0]] as const) grad.addColorStop(at, rgba(c, a))
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 64, 64)
    return cv
  }

  function paintOf(c: Rgb): Paint {
    const cores = dark
      ? [mix(c, WHITE, 0.95), mix(c, WHITE, 0.85), mix(c, WHITE, 0.68), mix(c, WHITE, 0.45)]
      : [mix(c, BLACK, 0.3), mix(c, BLACK, 0.24), mix(c, BLACK, 0.14), c]
    return { halo: sprite(c), hot: sprite(cores[1]!), body: rgba(dark ? c : mix(c, WHITE, 0.15)), cores: cores.map(k => rgba(k)), core: cores[1]! }
  }

  function drop(x: number, y: number, vx: number, vy: number, r: number, life: number, paint: Paint, o: Partial<Drop> = {}) {
    if (drops.length >= MAX_DROPS) return
    const d: Drop = {
      x, y, vx, vy, r, life, paint,
      age: 0, drag: 0.5, gravity: 1, floor: NaN, x0: -Infinity, x1: Infinity,
      host: undefined, burst: false, link: undefined, done: false,
      tx: new Float32Array(TRAIL), ty: new Float32Array(TRAIL), head: 0, count: 0, length: 7,
      ...o,
    }
    drops.push(d)
    return d
  }

  function mist(x: number, y: number, n: number, speed: number, paint: Paint, from = -Math.PI, to = 0) {
    for (let i = 0; i < n && motes.length < MAX_MOTES; i++) {
      const a = rand(from, to)
      const v = speed * rand(0.25, 1)
      motes.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8, size: rand(5, 13), age: -rand(0, 0.08), life: rand(0.45, 0.95), seed: rand(0, 6), paint })
    }
  }

  function runner(g: Geometry, s: number, r: number, delay: number, paint: Paint) {
    if (runners.length >= 24) return
    const p = edgeAt(g, s)
    const dir: 1 | -1 = Math.abs(p.nx) > 0.2 ? (p.nx > 0 ? 1 : -1) : (p.x >= g.w / 2 ? 1 : -1)
    runners.push({ g, s, dir, v: rand(60, 120), r, age: -delay, trail: 0, hang: p.ny > 0.85 ? 0 : -1, gone: false, paint })
  }

  function spawn(preset: WaterSplashPreset, g: Geometry, x: number, y: number, at: boolean, paint: Paint, k: number) {
    if (preset === 'rain') showers.push({ g, age: 0, life: 0.5 + 0.35 * k, rate: 34 + 40 * k, carry: 0, paint })
    else if (preset === 'ripple') spawnRipple(g, x, y, paint, k)
    else if (preset === 'drip') spawnDrip(g, at ? (x - g.ox) / g.w : 0.5, paint, k)
    else spawnSplash(g, x, y, paint, k)
  }

  function spawnSplash(g: Geometry, x: number, y: number, paint: Paint, k: number) {
    const land = { floor: g.oy + g.h, x0: g.ox + g.radius * 0.4, x1: g.ox + g.w - g.radius * 0.4, host: g }
    // The highest a drop can be thrown without leaving the canvas
    const cap = Math.sqrt(2 * GRAVITY * Math.max(8, y - 10))
    const n = Math.max(7, Math.round(15 * k))
    const turn = rand(0, 1)
    const crown: Drop[] = []
    for (let i = 0; i < n; i++) {
      // A ring seen from slightly above: the near side is bigger and lower
      const a = ((i + turn + rand(-0.3, 0.3)) / n) * Math.PI * 2
      const near = Math.sin(a)
      const out = rand(95, 150)
      const up = Math.min(cap, rand(235, 330)) - near * 42
      const d = drop(x + Math.cos(a) * 5, y + near * 2, Math.cos(a) * out, -up, rand(0.9, 1.5) + near * 0.35, rand(0.75, 1.15), paint, { ...land, age: -rand(0, 0.015), length: 9 })
      if (d) crown.push(d)
    }
    crown.forEach((d, i) => (d.link = crown[(i + 1) % crown.length]))
    // Finer spray inside the crown
    for (let i = 0; i < Math.round(12 * k); i++) {
      const a = -Math.PI / 2 + (Math.random() + Math.random() - 1) * 1.1
      const v = Math.min(cap, rand(150, 390))
      drop(x, y, Math.cos(a) * v, Math.sin(a) * v, rand(0.45, 0.85), rand(0.4, 0.8), paint, { ...land, age: -rand(0, 0.05), length: 6 })
    }
    // The rebound: a late jet straight up from the middle
    for (let i = 0; i < 3; i++) {
      drop(x + rand(-1, 1), y, rand(-10, 10), -Math.min(cap, 255 + i * 48), 1.7 - i * 0.3, 0.95, paint, { ...land, age: -0.13 - (2 - i) * 0.012, length: 10 })
    }
    mist(x, y, Math.round(14 * k), 190, paint)
    flashes.push({ x, y, radius: 34, age: 0, life: 0.24, paint })
    ring(x, y, 24 + 6 * k, 0.36, 0.5, 1.5, 0, paint)
    ring(x, y, 36 + 8 * k, 0.36, 0.7, 1, 0.07, paint)
  }

  function ring(x: number, y: number, radius: number, flat: number, life: number, width: number, delay: number, paint: Paint) {
    rings.push({ x, y, radius, flat, width, age: -delay, life, seed: rand(0, 6), paint })
  }

  function spawnRipple(g: Geometry, x: number, y: number, paint: Paint, k: number) {
    const room = Math.min(x, cw - x, y, ch - y) - 8
    const reach = Math.max(14, Math.min(Math.max(g.w, g.h) * 0.5 + 20, room))
    const n = k > 1.3 ? 5 : 4
    for (let i = 0; i < n; i++) ring(x, y, reach * (1 - i * 0.1), 1, 1.15, 1.7 - i * 0.25, i * 0.13, paint)
    flashes.push({ x, y, radius: 22, age: 0, life: 0.3, paint })
    mist(x, y, Math.round(16 * k), reach * 2.6, paint, -Math.PI, Math.PI)
  }

  function spawnDrip(g: Geometry, side: number, paint: Paint, k: number) {
    const n = Math.max(4, Math.round(8 * k))
    const right = g.w - g.radius
    for (let i = 0; i < n; i++) {
      // Around the upper corners, more of them on the pressed side
      const onRight = Math.random() < clamp(side, 0.3, 0.7)
      const out = rand(-16, Math.min(40, g.h * 0.5))
      const s = onRight ? nearestEdge(g, right, 0) + out : nearestEdge(g, g.radius, 0) - out
      runner(g, s, rand(1.1, 1.9), i * 0.05 + rand(0, 0.06), paint)
    }
    sheens.push({ g, age: 0, life: 0.55, paint })
  }

  function rainDrop(sh: Shower) {
    const { g } = sh
    const lx = rand(3, g.w - 3)
    drop(g.ox + lx + 6, rand(-10, 2), -30, rand(400, 560), rand(0.8, 1.4), 1.2, sh.paint, {
      floor: g.oy + topAt(g, lx), x0: g.ox, x1: g.ox + g.w, host: g, burst: true, length: 6,
    })
  }

  function land(d: Drop) {
    const { host, paint } = d
    if (!host) return
    if (d.burst) {
      const n = 3 + (Math.random() < 0.5 ? 1 : 0)
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + rand(-1.15, 1.15)
        const v = rand(80, 185)
        drop(d.x, d.floor - 0.5, Math.cos(a) * v, Math.sin(a) * v, rand(0.45, 0.8), rand(0.2, 0.34), paint, { length: 5 })
      }
      flashes.push({ x: d.x, y: d.floor, radius: 11, age: 0, life: 0.2, paint })
      glint(host, d.x - host.ox, d.floor - host.oy, 13, paint)
      if (Math.random() < 0.3) mist(d.x, d.floor - 1, 1, 60, paint)
      // Only near the sides, where it soon runs down
      if (Math.min(d.x - host.ox, host.ox + host.w - d.x) < 44 && Math.random() < 0.4) runner(host, nearestEdge(host, d.x - host.ox, d.floor - host.oy), rand(1, 1.6), 0, paint)
      return
    }
    flashes.push({ x: d.x, y: d.floor, radius: 6 + d.r * 5, age: 0, life: 0.22, paint })
    glint(host, d.x - host.ox, d.floor - host.oy, 8 + d.r * 14, paint)
    if (d.r > 0.8 && Math.random() < 0.6) mist(d.x, d.floor - 1, 2, 80, paint)
  }

  function glint(g: Geometry, x: number, y: number, reach: number, paint: Paint) {
    if (glints.length < 40) glints.push({ g, s: nearestEdge(g, x, y), reach, age: 0, life: 0.34, paint })
  }

  /** One fixed step, so trails look the same at any frame rate */
  function step() {
    steps++
    for (let i = 0, n = drops.length; i < n; i++) {
      const d = drops[i]!
      d.age += STEP
      if (d.age < 0) continue
      if (d.done || d.age > d.life) {
        d.done = true
        if (steps % 2 === 0 && d.count) d.count--
        continue
      }
      if (steps % 2 === 0) {
        d.head = (d.head + 1) % TRAIL
        d.tx[d.head] = d.x
        d.ty[d.head] = d.y
        if (d.count < d.length) d.count++
      }
      const drag = 1 - d.drag * STEP
      d.vx *= drag
      d.vy = d.vy * drag + GRAVITY * d.gravity * STEP
      const from = d.y
      d.x += d.vx * STEP
      d.y += d.vy * STEP
      if (d.vy > 0 && from <= d.floor && d.y >= d.floor && d.x >= d.x0 && d.x <= d.x1) {
        d.y = d.floor
        d.done = true
        land(d)
      }
      else if (d.y > ch + 12) d.done = true
    }
    for (const m of motes) {
      m.age += STEP
      if (m.age < 0) continue
      const drag = 1 - 4.2 * STEP
      m.vx = m.vx * drag + Math.sin(m.age * 9 + m.seed) * 0.5
      m.vy = m.vy * drag + 26 * STEP
      m.x += m.vx * STEP
      m.y += m.vy * STEP
    }
    for (const b of runners) stepRunner(b)
    for (const sh of showers) {
      sh.age += STEP
      if (sh.age > sh.life) continue
      sh.carry += STEP * sh.rate * (0.35 + 0.65 * Math.sin((Math.PI * sh.age) / sh.life))
      for (; sh.carry >= 1; sh.carry--) rainDrop(sh)
    }
  }

  function stepRunner(b: Runner) {
    b.age += STEP
    if (b.age < 0.12) return
    if (b.hang < 0) {
      const pull = Math.max(0.3, Math.abs(edgeAt(b.g, b.s).nx))
      b.v += (GRAVITY * 0.42 * pull - b.v * 2.4) * STEP
      b.s += b.dir * b.v * STEP
      b.trail = Math.min(46, b.trail + b.v * STEP * 0.8)
      if (edgeAt(b.g, b.s).ny > 0.9) b.hang = 0
      return
    }
    // Slides on a little along the bottom while it gathers, then lets go
    b.hang += STEP
    b.v *= 1 - 7 * STEP
    if (!b.gone) b.s += b.dir * b.v * STEP
    b.trail = Math.max(0, b.trail - 90 * STEP)
    if (b.gone || b.hang < 0.3) return
    b.gone = true
    const p = edgeAt(b.g, b.s)
    drop(b.g.ox + p.x, b.g.oy + p.y + 3, rand(-4, 4), 60, b.r * 0.95, 1, b.paint, { length: 9 })
    flashes.push({ x: b.g.ox + p.x, y: b.g.oy + p.y + 2, radius: 10, age: 0, life: 0.25, paint: b.paint })
  }

  /** Fades light out near the canvas edge instead of cutting it off */
  const edgeFade = (x: number, y: number) => clamp(Math.min(x, cw - x, y, ch - y) / 18)

  function glow(ctx: CanvasRenderingContext2D, paint: Paint, x: number, y: number, radius: number, alpha: number) {
    if (alpha < 0.01) return
    ctx.globalAlpha = Math.min(1, alpha)
    ctx.drawImage(paint.halo, x - radius, y - radius, radius * 2, radius * 2)
  }

  /** Fills the scratch centre line as one tapered ribbon with a round head */
  function ribbon(ctx: CanvasRenderingContext2D, n: number, width: number) {
    ctx.beginPath()
    let hx = 0
    let hy = 0
    for (let side = 1; side >= -1; side -= 2) {
      for (let j = 0; j < n; j++) {
        const i = side > 0 ? j : n - 1 - j
        const a = Math.max(0, i - 1)
        const b = Math.min(n - 1, i + 1)
        const dx = px[a]! - px[b]!
        const dy = py[a]! - py[b]!
        const len = Math.hypot(dx, dy) || 1
        const w = (width * (1 - i / (n - 1)) ** 0.8 * side) / len
        if (!i) {
          hx = dx / len
          hy = dy / len
        }
        ctx.lineTo(px[i]! - dy * w, py[i]! + dx * w)
      }
    }
    const from = Math.atan2(-hx, hy)
    ctx.arc(px[0]!, py[0]!, width, from, from + Math.PI)
    ctx.fill()
  }

  function drawDrop(ctx: CanvasRenderingContext2D, d: Drop) {
    if (d.age < 0 || !d.count) return
    const t = clamp(d.age / d.life)
    const alpha = Math.min(1, (1 - t) * 2.4) * edgeFade(d.x, d.y)
    if (alpha < 0.02) return
    let n = 0
    if (!d.done) {
      px[n] = d.x
      py[n++] = d.y
    }
    // Fast drops keep a shorter history, so a falling drop stays a drop and not a needle
    let room = MAX_TRAIL
    for (let i = 0; i < d.count && room > 0; i++) {
      const k = (d.head - (d.done ? d.length - d.count : 0) - i + TRAIL * 2) % TRAIL
      px[n] = d.tx[k]!
      py[n] = d.ty[k]!
      if (n) room -= Math.hypot(px[n]! - px[n - 1]!, py[n]! - py[n - 1]!)
      n++
    }
    if (n < 2) return
    const { paint, r } = d
    const mid = n >> 1
    if (!d.done) glow(ctx, paint, d.x, d.y, 3 + r * 8, alpha * (dark ? 0.72 : 0.34))
    glow(ctx, paint, px[mid]!, py[mid]!, r * 6, alpha * (dark ? 0.26 : 0.14))
    ctx.globalAlpha = alpha * (dark ? 0.42 : 0.3)
    ctx.fillStyle = paint.body
    ribbon(ctx, n, r * 1.75)
    ctx.globalAlpha = alpha
    ctx.fillStyle = paint.cores[Math.min(3, Math.floor(t * 4.5))]!
    ribbon(ctx, n, r * 0.8)
  }

  /** The strand of light between two neighbours in the crown; thins as they part and snaps */
  function drawStrand(ctx: CanvasRenderingContext2D, d: Drop) {
    const e = d.link
    if (!e || d.age < 0 || e.age < 0) return
    if (d.age > STRAND || d.done || e.done) {
      d.link = undefined
      return
    }
    const k = 1 - d.age / STRAND
    const mx = (d.x + e.x) / 2 - (d.vx + e.vx) * 0.012
    const my = (d.y + e.y) / 2 - (d.vy + e.vy) * 0.016
    ctx.beginPath()
    ctx.moveTo(d.x, d.y)
    ctx.quadraticCurveTo(mx, my, e.x, e.y)
    ctx.strokeStyle = d.paint.body
    ctx.globalAlpha = k * (dark ? 0.3 : 0.2)
    ctx.lineWidth = 4.5 * k + 1
    ctx.stroke()
    ctx.strokeStyle = d.paint.cores[1]!
    ctx.globalAlpha = k * 0.85
    ctx.lineWidth = 0.4 + 0.9 * k
    ctx.stroke()
  }

  function drawRing(ctx: CanvasRenderingContext2D, o: Ring) {
    const t = o.age / o.life
    const rx = Math.max(0.5, o.radius * (1 - (1 - t) ** 3))
    const a = (1 - t) ** 1.5
    const w = o.width * (1 - 0.4 * t)
    // Two waves of light running round the ring in opposite directions
    const light = ctx.createConicGradient(0, o.x, o.y)
    for (let i = 0; i <= 20; i++) {
      const u = (i / 20) * Math.PI * 2
      light.addColorStop(i / 20, rgba(o.paint.core, clamp(0.52 + 0.34 * Math.sin(u * 3 + o.seed + o.age * 7) + 0.2 * Math.sin(u * 5 - o.seed * 2 - o.age * 10))))
    }
    ctx.beginPath()
    for (let i = 0; i < 72; i++) {
      const u = (i / 72) * Math.PI * 2
      const k = rx * (1 + 0.016 * Math.sin(u * 5 + o.seed + o.age * 9) + 0.012 * Math.sin(u * 8 - o.seed - o.age * 6))
      ctx.lineTo(o.x + Math.cos(u) * k, o.y + Math.sin(u) * k * o.flat)
    }
    ctx.closePath()
    ctx.strokeStyle = o.paint.body
    for (const [width, alpha] of RING_HALO) {
      ctx.globalAlpha = a * alpha * (dark ? 1 : 0.7)
      ctx.lineWidth = w * width
      ctx.stroke()
    }
    ctx.globalAlpha = a
    ctx.strokeStyle = light
    ctx.lineWidth = w * 0.9
    ctx.stroke()
  }

  /** Strokes the outline from arc length `a` to `b` */
  function edgeLine(ctx: CanvasRenderingContext2D, g: Geometry, a: number, b: number) {
    const n = Math.max(1, Math.ceil(Math.abs(b - a) / 2.5))
    ctx.beginPath()
    for (let i = 0; i <= n; i++) {
      const p = edgeAt(g, a + ((b - a) * i) / n)
      ctx.lineTo(g.ox + p.x, g.oy + p.y)
    }
    ctx.stroke()
  }

  /** Light that spreads along the outline from where a drop landed */
  function drawGlint(ctx: CanvasRenderingContext2D, o: Glint) {
    const t = o.age / o.life
    const reach = o.reach * (0.5 + 0.9 * (1 - (1 - t) ** 2))
    const p = edgeAt(o.g, o.s)
    ctx.save()
    ctx.translate(o.g.ox + p.x, o.g.oy + p.y)
    ctx.rotate(Math.atan2(p.nx, -p.ny))
    ctx.globalAlpha = (1 - t) * (dark ? 0.7 : 0.45)
    ctx.drawImage(o.paint.halo, -reach * 1.5, -5, reach * 3, 10)
    ctx.globalAlpha = 1 - t
    ctx.drawImage(o.paint.hot, -reach, -1.6, reach * 2, 3.2)
    ctx.restore()
  }

  function drawRunner(ctx: CanvasRenderingContext2D, b: Runner) {
    if (b.age < 0) return
    const { g, paint } = b
    const grow = clamp(b.age / 0.14)
    // The trail in stretches that dim towards its end
    const parts = 5
    if (b.trail > 1) {
      for (let i = 0; i < parts; i++) {
        const k = 1 - i / parts
        const from = b.s - (b.dir * b.trail * i) / parts
        const to = b.s - (b.dir * b.trail * (i + 1)) / parts
        ctx.strokeStyle = paint.body
        ctx.globalAlpha = k * (dark ? 0.32 : 0.22)
        ctx.lineWidth = b.r * 3.4 * k
        edgeLine(ctx, g, from, to)
        ctx.strokeStyle = paint.cores[i < 2 ? 1 : 2]!
        ctx.globalAlpha = k * 0.95
        ctx.lineWidth = b.r * 1.3 * k
        edgeLine(ctx, g, from, to)
      }
    }
    if (b.gone) return
    const swell = b.hang > 0 ? clamp(b.hang / 0.3) : 0
    const p = edgeAt(g, b.s)
    const r = b.r * grow * (1 + 0.3 * swell)
    const x = g.ox + p.x + p.nx * r * 0.4
    const y = g.oy + p.y + p.ny * r * 0.4 + swell * swell * 3.5
    glow(ctx, paint, x, y, r * (7 + swell * 2), dark ? 0.7 : 0.4)
    ctx.globalAlpha = 1
    ctx.fillStyle = paint.cores[0]!
    ctx.beginPath()
    ctx.ellipse(x, y, r * (0.85 - 0.15 * swell), r * (0.85 + 0.5 * swell), 0, 0, Math.PI * 2)
    ctx.fill()
  }

  function draw(ctx: CanvasRenderingContext2D, dt: number) {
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
      ctx.strokeStyle = o.paint.body
      for (const [w, a] of SHEEN) {
        ctx.globalAlpha = k * a * (dark ? 1 : 0.7)
        ctx.lineWidth = w
        ctx.stroke()
      }
      ctx.strokeStyle = o.paint.cores[2]!
      ctx.globalAlpha = k * 0.85
      ctx.lineWidth = 1.1
      ctx.stroke()
    }
    for (const o of flashes) {
      o.age += dt
      if (o.age > o.life) continue
      const k = (1 - o.age / o.life) ** 2
      glow(ctx, o.paint, o.x, o.y, o.radius * (0.7 + 0.5 * (o.age / o.life)), k * (dark ? 0.9 : 0.4))
    }
    for (const o of rings) {
      o.age += dt
      if (o.age > 0 && o.age < o.life) drawRing(ctx, o)
    }
    for (const o of glints) {
      o.age += dt
      if (o.age < o.life) drawGlint(ctx, o)
    }
    for (const b of runners) drawRunner(ctx, b)
    for (const m of motes) {
      if (m.age < 0 || m.age > m.life) continue
      const t = m.age / m.life
      const a = Math.sin(Math.PI * Math.sqrt(t)) * edgeFade(m.x, m.y)
      glow(ctx, m.paint, m.x, m.y, m.size * (0.8 + t), a * (dark ? 0.24 : 0.16))
      ctx.globalAlpha = a * (0.55 + 0.45 * Math.sin(m.age * 24 + m.seed))
      ctx.fillStyle = m.paint.cores[2]!
      ctx.beginPath()
      ctx.arc(m.x, m.y, 0.45, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.lineCap = 'round'
    for (const d of drops) drawStrand(ctx, d)
    for (const d of drops) drawDrop(ctx, d)
    ctx.globalAlpha = 1

    keep(drops, d => !d.done || d.count > 0)
    keep(runners, b => !b.gone || b.trail > 1)
    keep(motes, m => m.age < m.life)
    keep(rings, o => o.age < o.life)
    keep(glints, o => o.age < o.life)
    keep(flashes, o => o.age < o.life)
    keep(showers, o => o.age < o.life)
    keep(sheens, o => o.age < o.life)
    return drops.length + runners.length + motes.length + rings.length + glints.length + flashes.length + showers.length + sheens.length > 0
  }

  function sizeCanvas(cv: HTMLCanvasElement) {
    const host = cv.getBoundingClientRect()
    dpr = Math.min(window.devicePixelRatio || 1, 3)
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
    const rect = el.getBoundingClientRect()
    const w = rect.width
    const h = rect.height
    const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2)
    const perimeter = 2 * (w + h - 4 * radius) + 2 * Math.PI * radius
    return { w, h, radius, perimeter, ox: rect.left - host.left, oy: rect.top - host.top }
  }

  function tick(now: number) {
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016)
    last = now
    if (draw(ctx, dt)) raf = requestAnimationFrame(tick)
    else stop()
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    clear()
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
    const x = origin ? origin.x - hostRect.left : g.ox + g.w / 2
    const y = origin ? origin.y - hostRect.top : g.oy + g.h / 2

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) sheens.push({ g, age: 0, life: 0.5, paint })
    else spawn(preset, g, x, y, !!origin, paint, intensity)

    active.value = true
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }

  onBeforeUnmount(stop)

  return { trigger, stop, active }
}

import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'

export interface FireOptions {
  /** Any CSS colour to tint the flames with; leave empty for the fire palette */
  color?: string
  /** Scales the flames and embers, 0–2 */
  intensity?: number
}

export interface FireOrigin {
  x: number
  y: number
}

/**
 * - `blaze`: flame tongues lick up along the top edge, spreading from the press point, with a shower of embers
 * - `ignite`: a fuse runs round the outline from the press point both ways, setting the edge alight
 * - `flare`: a quick jet of flame and a fan of embers from one point on the top edge, for buttons
 * - `douse`: the outline cools from orange to dark red under a puff of smoke, a few embers die out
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

/** Colour ramp from hottest (0) to coolest (1), with pre-rendered soft sprites along it */
interface Ramp {
  stops: Rgb[]
  sprites: HTMLCanvasElement[]
  smoke: HTMLCanvasElement
}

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

const FLAME = 0
const EMBER = 1
const SMOKE = 2

interface Particle {
  kind: number
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
  /** Upward acceleration, px/s² (negative sinks) */
  lift: number
  phase: number
  /** Ramp position at birth, 0 hottest */
  heat: number
  smoke: number
  ramp: Ramp
}

interface Emitter {
  x: number
  y: number
  nx: number
  ny: number
  /** Spacing to the next emitter, for spreading spawns along the edge */
  span: number
  delay: number
  dur: number
  age: number
  power: number
  size: number
  embers: number
  carry: number
  phase: number
  ramp: Ramp
}

/** A glowing stretch of outline that lights up from `s0` outwards and then cools */
interface Edge {
  g: Geometry
  s0: number
  /** Half the length to cover on each side of s0 */
  span: number
  /** px/s the glow spreads at; Infinity lights it all at once */
  speed: number
  cool: number
  heat: number
  age: number
  ramp: Ramp
  /** Draws bright heads at the spreading ends */
  fuse: boolean
}

interface Smoulder {
  level: number
  el: HTMLElement
  css: string
  ramp: Ramp
  reduced: boolean
  carryEmbers: number
  carryFlames: number
}

const MAX_PARTICLES = 900
const SPRITES = 24
const SPRITE_PX = 64
const TAU = Math.PI * 2

const FIRE_DARK = ['#fffbe6', '#ffe58a', '#ffb52e', '#ff7417', '#e8380d', '#8f1607']
const FIRE_LIGHT = ['#ffc21a', '#ffa00f', '#f76d0c', '#e2420e', '#b81d12', '#5c130b']

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const mix = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })
const rgba = (c: Rgb, a: number) => `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${clamp01(a)})`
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

function isDark(host: Element) {
  const bg = getComputedStyle(host).getPropertyValue('--ui-bg').trim()
  const rgb = bg ? resolveColor(host, bg) : undefined
  if (rgb) return 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b < 128
  return matchMedia('(prefers-color-scheme: dark)').matches
}

function softSprite(color: Rgb, falloff: [number, number][]) {
  const c = document.createElement('canvas')
  c.width = c.height = SPRITE_PX
  const ctx = c.getContext('2d')!
  const r = SPRITE_PX / 2
  const grad = ctx.createRadialGradient(r, r, 0, r, r, r)
  for (const [at, a] of falloff) grad.addColorStop(at, rgba(color, a))
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, SPRITE_PX, SPRITE_PX)
  return c
}

function buildRamp(tint: Rgb | undefined, dark: boolean): Ramp {
  let stops: Rgb[]
  if (!tint) stops = (dark ? FIRE_DARK : FIRE_LIGHT).map(hex)
  else if (dark) stops = [mix(tint, WHITE, 0.9), mix(tint, WHITE, 0.55), mix(tint, WHITE, 0.15), tint, mix(tint, BLACK, 0.35), mix(tint, BLACK, 0.7)]
  else stops = [mix(tint, WHITE, 0.3), mix(tint, WHITE, 0.1), tint, mix(tint, BLACK, 0.2), mix(tint, BLACK, 0.45), mix(tint, BLACK, 0.7)]
  // Light backgrounds need firmer edges to read as flame rather than haze
  const falloff: [number, number][] = dark ? [[0, 1], [0.35, 0.75], [0.7, 0.22], [1, 0]] : [[0, 1], [0.4, 0.8], [0.72, 0.28], [1, 0]]
  const sprites = Array.from({ length: SPRITES }, (_, i) => softSprite(rampColor(stops, i / (SPRITES - 1)), falloff))
  const smoke = softSprite(dark ? { r: 120, g: 116, b: 112 } : { r: 96, g: 92, b: 88 }, [[0, 1], [0.5, 0.5], [1, 0]])
  return { stops, sprites, smoke }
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

/** Arc-length range of the top edge, the upper halves of both top corners included */
function topRange(g: Geometry): [number, number] {
  const q = (Math.PI / 4) * g.radius
  return [-q, g.w - 2 * g.radius + q]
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

/**
 * Draws flames, embers and smoke on `canvas` around `target` (or another element under it).
 * The canvas overlays the target and should leave room around it, most of all above, for the flames.
 */
export function useFireEmbers(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<FireOptions> = {},
) {
  const active = ref(false)
  const parts: Particle[] = []
  const pool: Particle[] = []
  let emitters: Emitter[] = []
  let edges: Edge[] = []
  let smoulder: Smoulder | undefined
  const ramps = new Map<string, Ramp>()
  let dark = true
  let raf = 0
  let last = 0
  let time = 0

  function sizeCanvas(cv: HTMLCanvasElement) {
    const host = cv.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const cw = Math.round(host.width * dpr)
    const ch = Math.round(host.height * dpr)
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw
      cv.height = ch
    }
    cv.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0)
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

  function rampFor(host: Element, css: string | undefined) {
    dark = isDark(host)
    const key = `${css ?? ''}|${dark}`
    let ramp = ramps.get(key)
    if (!ramp) {
      ramp = buildRamp(css ? resolveColor(host, css) : undefined, dark)
      ramps.set(key, ramp)
    }
    return ramp
  }

  function spawn(kind: number, ramp: Ramp): Particle | undefined {
    if (parts.length >= MAX_PARTICLES) return undefined
    const p = pool.pop() ?? { kind, x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 1, size: 1, lift: 0, phase: 0, heat: 0, smoke: 0, ramp }
    p.kind = kind
    p.ramp = ramp
    p.age = 0
    p.phase = rand(0, TAU)
    p.heat = 0
    p.smoke = 0
    parts.push(p)
    return p
  }

  /** One flame puff leaving the edge at (x, y); `strength` 0–1.5 sets its speed, height and size */
  function flame(x: number, y: number, nx: number, ny: number, strength: number, size: number, ramp: Ramp, smoke = 0.12) {
    const p = spawn(FLAME, ramp)
    if (!p) return
    const v = rand(20, 70) * (0.4 + strength)
    // Flames on the underside curl back over the element, so keep them low
    const under = ny > 0.5
    p.x = x
    p.y = y
    p.vx = nx * v * 0.8 + rand(-14, 14)
    p.vy = ny * v * 0.8 - rand(20, 70) * strength * (under ? 0.2 : 1)
    p.lift = rand(220, 380) * (under ? 0.25 : 1)
    p.life = rand(0.26, 0.5) * (0.45 + 0.75 * strength) * (under ? 0.6 : 1)
    p.size = size * rand(0.75, 1.2) * (0.65 + 0.45 * Math.min(1.2, strength))
    p.heat = rand(0.04, 0.16)
    p.smoke = smoke
  }

  function ember(x: number, y: number, ramp: Ramp, speed: number, spreadX = 30) {
    const p = spawn(EMBER, ramp)
    if (!p) return
    p.x = x
    p.y = y
    p.vx = rand(-spreadX, spreadX)
    p.vy = -rand(0.5, 1) * speed
    p.lift = rand(10, 60)
    p.life = rand(0.8, 1.5)
    p.size = rand(0.8, 1.7)
    p.heat = rand(0.05, 0.25)
  }

  function smokePuff(x: number, y: number, size: number, ramp: Ramp, life = rand(0.7, 1.2)) {
    const p = spawn(SMOKE, ramp)
    if (!p) return
    p.x = x
    p.y = y
    p.vx = rand(-12, 12)
    p.vy = -rand(18, 45)
    p.lift = rand(10, 30)
    p.life = life
    p.size = size
  }

  function emitter(g: Geometry, s: number, span: number, ramp: Ramp, o: { delay: number, dur: number, power: number, size: number, embers: number }): Emitter {
    const p = edgeAt(g, s)
    return { x: g.ox + p.x, y: g.oy + p.y, nx: p.nx, ny: p.ny, span, carry: 0, phase: rand(0, TAU), age: 0, ramp, ...o }
  }

  /** Emitters every ~10 px along [from, to], `delayOf` per arc length */
  function lineOfEmitters(g: Geometry, from: number, to: number, ramp: Ramp, each: (s: number) => Parameters<typeof emitter>[4]) {
    const n = Math.max(1, Math.round((to - from) / 10))
    const step = (to - from) / n
    for (let i = 0; i <= n; i++) {
      const s = from + i * step
      emitters.push(emitter(g, s, step, ramp, each(s)))
    }
  }

  function spawnBlaze(g: Geometry, ramp: Ramp, originX: number | undefined, intensity: number) {
    const [from, to] = topRange(g)
    const cx = originX ?? g.w / 2
    lineOfEmitters(g, from, to, ramp, (s) => {
      const x = edgeAt(g, s).x
      return {
        delay: Math.abs(x - cx) / 700 + rand(0, 0.05),
        dur: rand(0.75, 1.05),
        power: rand(0.7, 1.15) * (0.6 + 0.4 * intensity),
        size: 9,
        embers: 3.5 * intensity,
      }
    })
    edges.push({ g, s0: (from + to) / 2, span: (to - from) / 2, speed: Infinity, cool: 1, heat: 0.25, age: 0, ramp, fuse: false })
    for (let i = 0; i < Math.round(12 * intensity); i++) {
      const p = edgeAt(g, rand(from, to))
      ember(g.ox + p.x, g.oy + p.y, ramp, rand(110, 230), 45)
    }
  }

  function spawnIgnite(g: Geometry, ramp: Ramp, s0: number, intensity: number) {
    const half = g.perimeter / 2
    // Round the whole outline in about half a second, whatever its size
    const speed = Math.max(260, half / 0.45)
    lineOfEmitters(g, s0 - half, s0 + half, ramp, (s) => {
      const top = edgeAt(g, s).ny < -0.5
      return {
        delay: Math.abs(s - s0) / speed,
        dur: rand(0.4, 0.6),
        power: rand(0.6, 0.95) * (top ? 1 : 0.6) * (0.6 + 0.4 * intensity),
        size: top ? 10 : 7,
        embers: (top ? 2.2 : 0.8) * intensity,
      }
    })
    edges.push({ g, s0, span: half, speed, cool: 0.9, heat: 0.1, age: 0, ramp, fuse: true })
  }

  function spawnFlare(g: Geometry, ramp: Ramp, originX: number | undefined, intensity: number) {
    const [from, to] = topRange(g)
    const x = Math.max(g.radius, Math.min(g.w - g.radius, originX ?? g.w / 2))
    const s = x - g.radius
    lineOfEmitters(g, Math.max(from, s - 14), Math.min(to, s + 14), ramp, () => ({
      delay: rand(0, 0.03), dur: rand(0.3, 0.42), power: 1.1 + 0.2 * intensity, size: 8, embers: 2,
    }))
    const y = g.oy
    // A jet: fast, tall puffs straight up from the point
    for (let i = 0; i < Math.round(16 * intensity); i++) {
      const p = spawn(FLAME, ramp)
      if (!p) break
      p.x = g.ox + x + rand(-8, 8)
      p.y = y
      p.vx = rand(-30, 30)
      p.vy = -rand(160, 300)
      p.lift = rand(120, 220)
      p.life = rand(0.25, 0.45)
      p.size = rand(5, 8.5)
      p.heat = rand(0.08, 0.2)
      p.smoke = 0.1
      p.age = -rand(0, 0.06)
    }
    for (let i = 0; i < Math.round(9 * intensity); i++) {
      const p = parts.length < MAX_PARTICLES ? spawn(EMBER, ramp) : undefined
      if (!p) break
      const a = -Math.PI / 2 + rand(-1.1, 1.1)
      const v = rand(110, 240)
      p.x = g.ox + x
      p.y = y
      p.vx = Math.cos(a) * v
      p.vy = Math.sin(a) * v
      p.lift = rand(-40, 40)
      p.life = rand(0.6, 1.1)
      p.size = rand(0.8, 1.5)
      p.heat = rand(0, 0.15)
    }
    edges.push({ g, s0: s, span: 26, speed: Infinity, cool: 0.45, heat: 0.15, age: 0, ramp, fuse: false })
  }

  function spawnDouse(g: Geometry, ramp: Ramp, intensity: number) {
    edges.push({ g, s0: 0, span: g.perimeter / 2, speed: Infinity, cool: 0.8, heat: 0.4, age: 0, ramp, fuse: false })
    const [from, to] = topRange(g)
    const n = Math.max(4, Math.round(((to - from) / 14) * (0.6 + 0.4 * intensity)))
    for (let i = 0; i < n; i++) {
      const p = edgeAt(g, from + ((i + Math.random()) / n) * (to - from))
      smokePuff(g.ox + p.x, g.oy + p.y - 2, rand(7, 12), ramp, rand(0.8, 1.3))
      const s = parts[parts.length - 1]
      if (s?.kind === SMOKE) s.age = -rand(0, 0.15)
    }
    for (let i = 0; i < Math.round(6 * intensity); i++) {
      const p = edgeAt(g, rand(from, to))
      const e = spawn(EMBER, ramp)
      if (!e) break
      e.x = g.ox + p.x
      e.y = g.oy + p.y
      e.vx = rand(-25, 25)
      e.vy = -rand(30, 80)
      // Dying embers sink back down
      e.lift = -rand(120, 200)
      e.life = rand(0.45, 0.8)
      e.size = rand(0.8, 1.3)
      e.heat = rand(0.35, 0.5)
    }
  }

  function runEmitters(dt: number) {
    for (let i = emitters.length - 1; i >= 0; i--) {
      const e = emitters[i]!
      e.age += dt
      const t = (e.age - e.delay) / e.dur
      if (t < 0) continue
      if (t > 1) {
        emitters[i] = emitters[emitters.length - 1]!
        emitters.pop()
        continue
      }
      // Quick catch, long burn-down; the product of two waves gives each tongue its own rhythm
      const env = t < 0.12 ? t / 0.12 : (1 - (t - 0.12) / 0.88) ** 1.3
      // Neighbours share a travelling wave, so the fire gathers into separate tongues
      const wave = 0.5 + 0.5 * Math.sin(e.x * 0.11 + time * 4.3) * Math.cos(e.x * 0.047 - time * 2.9 + 1)
      const flick = 0.25 + wave ** 1.5 + 0.15 * Math.sin(e.age * 17 + e.phase)
      const strength = e.power * env * flick
      e.carry += dt * 120 * strength
      while (e.carry >= 1) {
        e.carry--
        const k = rand(-0.5, 0.5) * e.span
        flame(e.x - e.ny * k, e.y + e.nx * k, e.nx, e.ny, strength * rand(0.7, 1.3), e.size, e.ramp)
      }
      if (Math.random() < e.embers * env * dt) ember(e.x, e.y, e.ramp, rand(70, 170))
    }
  }

  function runSmoulder(ctx: CanvasRenderingContext2D, dt: number) {
    const s = smoulder!
    const cv = canvas.value!
    // Follows layout and scroll while it lasts
    const g = measure(s.el, sizeCanvas(cv))
    const l = s.level
    const shimmer = s.reduced ? 1 : 0.85 + 0.15 * Math.sin(time * 9) * Math.sin(time * 5.3 + 1)
    ctx.beginPath()
    ctx.roundRect(g.ox, g.oy, g.w, g.h, g.radius)
    const cool = dark ? 0.85 : 0.6
    // Hottest along the top, fading towards the bottom, as heat rises
    const fade = (heat: number, a: number) => {
      const grad = ctx.createLinearGradient(0, g.oy, 0, g.oy + g.h)
      grad.addColorStop(0, rgba(rampColor(s.ramp.stops, heat), a * shimmer))
      grad.addColorStop(1, rgba(rampColor(s.ramp.stops, heat + 0.15), a * shimmer * 0.35))
      return grad
    }
    ctx.strokeStyle = fade(cool - 0.35 * l, (0.08 + 0.27 * l) * (dark ? 1 : 0.75))
    ctx.lineWidth = 3 + 7 * l
    ctx.stroke()
    ctx.strokeStyle = fade(cool - 0.13 - 0.4 * l, 0.25 + 0.5 * l)
    ctx.lineWidth = 1.2 + 0.6 * l
    ctx.stroke()
    if (s.reduced) return
    const [from, to] = topRange(g)
    s.carryEmbers += dt * (0.8 + 8 * l ** 1.5) * ((to - from) / 120) ** 0.5
    while (s.carryEmbers >= 1) {
      s.carryEmbers--
      const p = edgeAt(g, rand(from, to))
      ember(g.ox + p.x, g.oy + p.y, s.ramp, rand(50, 110) * (0.6 + 0.6 * l), 20)
    }
    // Small flames only once it really burns
    const f = clamp01((l - 0.35) / 0.65)
    if (f <= 0) return
    s.carryFlames += dt * (0.3 + 0.7 * f) * (to - from) * 3
    while (s.carryFlames >= 1) {
      s.carryFlames--
      const sAt = rand(from, to)
      const p = edgeAt(g, sAt)
      // Tongues rise in clumps, not as an even sheet
      const clump = 0.5 + 0.5 * Math.sin(sAt * 0.09 + time * 2.3) * Math.sin(sAt * 0.041 - time * 1.4)
      if (clump < 0.35) continue
      flame(g.ox + p.x, g.oy + p.y, p.nx, p.ny, (0.35 + 0.7 * f) * (0.3 + clump), 5 + 3 * f, s.ramp, 0.05)
    }
  }

  function edgeStyle(e: Edge, since: number, pass: number) {
    const h = since / e.cool
    const a = (1 - h) ** 1.6 * Math.min(1, since / 0.05 + 0.2)
    return rgba(rampColor(e.ramp.stops, e.heat + h * (0.95 - e.heat)), pass ? a * 0.95 : a * (dark ? 0.35 : 0.25))
  }

  function drawEdge(ctx: CanvasRenderingContext2D, e: Edge) {
    const { g } = e
    const segLen = 6
    const n = Math.max(2, Math.ceil((e.span * 2) / segLen))
    const step = (e.span * 2) / n
    const whole = e.speed === Infinity
    if (whole && e.age >= e.cool) return
    // Soft halo first, then a thin bright line
    for (const pass of [0, 1]) {
      ctx.lineWidth = pass ? 1.4 : 6
      if (whole) {
        // Lit all at once: one path, so the line has no seams
        ctx.strokeStyle = edgeStyle(e, e.age, pass)
        ctx.beginPath()
        if (e.span * 2 >= g.perimeter - 1) ctx.roundRect(g.ox, g.oy, g.w, g.h, g.radius)
        else {
          for (let i = 0; i <= n; i++) {
            const p = edgeAt(g, e.s0 - e.span + i * step)
            if (i) ctx.lineTo(g.ox + p.x, g.oy + p.y)
            else ctx.moveTo(g.ox + p.x, g.oy + p.y)
          }
        }
        ctx.stroke()
        continue
      }
      // A spreading glow: short pieces that each cool on their own clock
      ctx.lineCap = 'butt'
      let prev = edgeAt(g, e.s0 - e.span)
      for (let i = 1; i <= n; i++) {
        const s = e.s0 - e.span + i * step
        const p = edgeAt(g, s)
        const since = e.age - Math.abs(s - step / 2 - e.s0) / e.speed
        if (since >= 0 && since < e.cool) {
          ctx.strokeStyle = edgeStyle(e, since, pass)
          ctx.beginPath()
          ctx.moveTo(g.ox + prev.x, g.oy + prev.y)
          ctx.lineTo(g.ox + p.x, g.oy + p.y)
          ctx.stroke()
        }
        prev = p
      }
      ctx.lineCap = 'round'
    }
    if (!e.fuse) return
    const reach = e.age * e.speed
    if (reach > e.span) return
    for (const dir of [-1, 1]) {
      const p = edgeAt(g, e.s0 + dir * reach)
      const r = 10
      ctx.globalAlpha = 0.95
      ctx.drawImage(e.ramp.sprites[0]!, g.ox + p.x - r, g.oy + p.y - r, r * 2, r * 2)
      ctx.globalAlpha = 1
    }
  }

  function draw(ctx: CanvasRenderingContext2D, dt: number) {
    const cv = ctx.canvas
    time += dt
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, cv.width, cv.height)
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.lineCap = 'round'

    runEmitters(dt)

    // Physics, and smoke behind everything with normal blending
    ctx.globalCompositeOperation = 'source-over'
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]!
      p.age += dt
      if (p.age > p.life) {
        if (p.kind === FLAME && Math.random() < p.smoke) {
          const s = spawn(SMOKE, p.ramp)
          if (s) {
            s.x = p.x
            s.y = p.y
            s.vx = p.vx * 0.3
            s.vy = Math.min(-15, p.vy * 0.3)
            s.lift = rand(10, 30)
            s.life = rand(0.6, 1)
            s.size = p.size * 0.6
          }
        }
        parts[i] = parts[parts.length - 1]!
        parts.pop()
        pool.push(p)
        continue
      }
      if (p.age < 0) continue
      const drag = p.kind === EMBER ? 1.4 : p.kind === SMOKE ? 1.2 : 2.4
      const k = Math.exp(-drag * dt)
      // A wavy updraft that drifts with height and time
      const sway = p.kind === FLAME ? 70 : p.kind === EMBER ? 150 : 40
      p.vx = p.vx * k + Math.sin(time * (p.kind === EMBER ? 3.1 : 6) + p.y * 0.045 + p.phase) * sway * dt
      p.vy = p.vy * k - p.lift * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      if (p.kind !== SMOKE) continue
      const lf = p.age / p.life
      const a = Math.min(1, lf / 0.15) * (1 - lf) ** 1.5 * (dark ? 0.22 : 0.08)
      const r = p.size * (1 + lf * 1.8)
      ctx.globalAlpha = a
      ctx.drawImage(p.ramp.smoke, p.x - r, p.y - r, r * 2, r * 2)
    }
    ctx.globalAlpha = 1

    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
    for (const e of edges) {
      e.age += dt
      drawEdge(ctx, e)
    }
    edges = edges.filter(e => e.age < e.span / e.speed + e.cool)

    if (smoulder) runSmoulder(ctx, dt)

    for (const p of parts) {
      if (p.age < 0 || p.kind === SMOKE) continue
      const lf = p.age / p.life
      const { sprites } = p.ramp
      if (p.kind === FLAME) {
        // Grows in quickly, then shrinks to a point as it rises and cools: a tapering tongue
        const r = p.size * (lf < 0.15 ? 0.55 + lf * 3 : 1 - (lf - 0.15) * 0.8)
        const heat = Math.min(1, p.heat + lf * 1.05)
        const a = Math.min(1, lf / 0.12) * (1 - lf) ** (dark ? 0.9 : 1.4) * (dark ? 0.55 : 0.65)
        ctx.globalAlpha = a
        ctx.drawImage(sprites[Math.round(heat * (SPRITES - 1))]!, p.x - r, p.y - r * 1.45, r * 2, r * 2.6)
        continue
      }
      const heat = Math.min(1, p.heat + lf * 0.85)
      const twinkle = 0.7 + 0.3 * Math.sin(p.age * 28 + p.phase)
      const a = Math.min(1, lf / 0.05) * (1 - lf ** 2) * twinkle
      const glow = p.size * 4.5
      ctx.globalAlpha = a * (dark ? 0.55 : 0.2)
      ctx.drawImage(sprites[Math.round(heat * (SPRITES - 1))]!, p.x - glow, p.y - glow, glow * 2, glow * 2)
      ctx.globalAlpha = a
      ctx.fillStyle = rgba(rampColor(p.ramp.stops, dark ? heat * 0.8 : 0.3 + heat * 0.6), 1)
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size)
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    return !!smoulder || parts.length + emitters.length + edges.length > 0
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
    pool.push(...parts)
    parts.length = 0
    emitters = []
    edges = []
    smoulder = undefined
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
    const host = cv.parentElement ?? el
    const ramp = rampFor(host, burst.color ?? opts.color)
    const hostRect = sizeCanvas(cv)
    const g = measure(el, hostRect)
    const local = origin ? { x: origin.x - hostRect.left - g.ox, y: origin.y - hostRect.top - g.oy } : undefined

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      edges.push({ g, s0: 0, span: g.perimeter / 2, speed: Infinity, cool: preset === 'flare' ? 0.35 : 0.6, heat: preset === 'douse' ? 0.45 : 0.2, age: 0, ramp, fuse: false })
    }
    else if (preset === 'ignite') {
      spawnIgnite(g, ramp, local ? nearestEdge(g, local.x, local.y) : topRange(g)[0] + (g.w - 2 * g.radius) / 2, intensity)
    }
    else if (preset === 'flare') spawnFlare(g, ramp, local?.x, intensity)
    else if (preset === 'douse') spawnDouse(g, ramp, intensity)
    else spawnBlaze(g, ramp, local?.x, intensity)
    run()
  }

  /**
   * Holds a continuous fire on the outline: 0 puts it out, 1 burns hardest. Low levels are a glowing edge
   * with the odd ember; from about 0.35 small flames lick along the top. Reduced motion keeps only the glow.
   */
  function setSmoulder(level: number, opts: Pick<FireBurst, 'color' | 'target'> = {}) {
    const cv = canvas.value
    const el = opts.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    if (level <= 0) {
      smoulder = undefined
      return
    }
    const css = opts.color ?? toValue(options).color ?? ''
    const same = smoulder && smoulder.css === css && smoulder.el === el
    smoulder = {
      level: Math.min(1, level),
      el,
      css,
      // Resolving a colour paints a probe, so only do it when the colour or target changes
      ramp: same ? smoulder!.ramp : rampFor(cv.parentElement ?? el, css || undefined),
      reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      carryEmbers: smoulder?.carryEmbers ?? 0,
      carryFlames: smoulder?.carryFlames ?? 0,
    }
    sizeCanvas(cv)
    run()
  }

  onBeforeUnmount(stop)

  return { trigger, setSmoulder, stop, active }
}

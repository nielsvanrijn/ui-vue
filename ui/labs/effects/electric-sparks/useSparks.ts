import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { watchOnScreen } from '../../../motion'
import { createClipFade } from '../clip'
import { pointOf, rectOf, scaleOf } from '../space'
import { createPace } from './pace'

export interface SparksOptions {
  /** Any CSS colour, `var(--ui-primary)` included */
  color?: string
  /** Scales the number of sparks and arcs, 0–2 */
  intensity?: number
}

export interface SparksOrigin {
  x: number
  y: number
}

/**
 * - `burst`: sparks, crawling arcs and an edge flicker, from the edge nearest the origin
 * - `trace`: jagged lightning along the whole outline, with shards flying off
 * - `zap`: one or two short arcs on the outline, for small repeats
 * - `tick`: a fan of small sparks and a flash from the origin point itself, e.g. a caret
 * - `jolt`: a shake of the target with a stepped edge flicker, arcs and falling sparks
 * - `fizzle`: a fading outline glow and a few dying sparks, e.g. a charge let go too early
 */
export type SparksPreset = 'burst' | 'trace' | 'zap' | 'tick' | 'jolt' | 'fizzle'

export interface SparksBurst {
  preset?: SparksPreset
  /** Colour for this burst only; defaults to the options' colour */
  color?: string
  /** Another element under the same canvas to draw around; defaults to the composable's target */
  target?: HTMLElement
  /** Intensity for this burst only, 0–2 */
  intensity?: number
}

interface Rgb { r: number, g: number, b: number }
interface Paint { color: Rgb, core: Rgb }
interface Pt { x: number, y: number }
interface EdgePoint extends Pt { nx: number, ny: number }

interface Geometry {
  w: number
  h: number
  radius: number
  perimeter: number
  /** Offset of the element inside the canvas, in CSS px */
  ox: number
  oy: number
}

interface Spark {
  /** Canvas coordinates */
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  width: number
  ember: boolean
  gravity: number
  paint: Paint
}

interface Arc {
  g: Geometry
  start: number
  length: number
  dir: 1 | -1
  /** How far the head travels, in arc lengths */
  crawl: number
  jitter: number
  delay: number
  age: number
  life: number
  fork: number
  points: Pt[]
  paint: Paint
}

interface Edge {
  g: Geometry
  el: HTMLElement
  kind: 'flicker' | 'glow'
  age: number
  life: number
  /** Shake amplitude in px, 0 for none */
  shake: number
  paint: Paint
}

interface Charge {
  level: number
  el: HTMLElement
  g: Geometry
  css: string
  base: Paint
  reduced: boolean
  /** Fractional spawns carried to the next frame */
  carryArcs: number
  carrySparks: number
}

interface Line {
  level: number
  g: Geometry
  css: string
  el: HTMLElement
  base: Paint
  reduced: boolean
  carry: number
}

interface Glow extends Pt {
  radius: number
  age: number
  life: number
  paint: Paint
}

const GRAVITY = 320
const DRAG = 3.2
const FLICKER = 0.26
const JOLT = 0.45
const GLOW = 0.34
// Stepped on/off levels for the edge flicker, one per 30 ms
const FLICKER_STEPS = [1, 0.25, 0.9, 0.5, 1, 0.15, 0.75, 0.35, 0.6]

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const mix = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })
const rgba = (c: Rgb, a: number) => `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${Math.max(0, Math.min(1, a))})`

/** Damped wobble, first move to the left */
const shakeAt = (t: number, amp: number) => -amp * Math.exp(-t * 8) * Math.sin(2 * Math.PI * 9 * t)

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
  for (let i = 0; i < 96; i++) {
    const s = (i / 96) * g.perimeter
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
 * Draws sparks, lightning and edge flickers on `canvas` around `target` (or another element under it).
 * The canvas overlays the target and should leave room around it for the sparks.
 */
export function useSparks(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<SparksOptions> = {},
) {
  const active = ref(false)
  const pace = createPace()
  const fade = createClipFade()
  let sparks: Spark[] = []
  let arcs: Arc[] = []
  let edges: Edge[] = []
  let glows: Glow[] = []
  let charge: Charge | undefined
  let line: Line | undefined
  let dark = true
  let raf = 0
  let sight: (() => void) | undefined
  let seen = true
  let frame = 0
  let last = 0
  let zoom = 1
  let dpr = 1

  function sizeCanvas(cv: HTMLCanvasElement) {
    zoom = scaleOf(cv)
    const host = rectOf(cv, zoom)
    dpr = pace.density(cv, zoom)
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
    const rect = rectOf(el, zoom)
    const w = rect.width
    const h = rect.height
    const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2)
    const perimeter = 2 * (w + h - 4 * radius) + 2 * Math.PI * radius
    // While a jolt shakes the element its rect is off by the shake; the edge adds the shake itself
    const shift = edges.reduce((sum, e) => sum + (e.el === el && e.shake ? shakeAt(e.age, e.shake) : 0), 0)
    return { w, h, radius, perimeter, ox: rect.left - host.left - shift, oy: rect.top - host.top }
  }

  function paintOf(color: Rgb): Paint {
    const white = { r: 255, g: 255, b: 255 }
    const black = { r: 0, g: 0, b: 0 }
    return { color, core: dark ? mix(color, white, 0.85) : mix(color, black, 0.3) }
  }

  /** A spark leaving the outline at arc length `s`, mostly along the normal */
  function shard(g: Geometry, s: number, paint: Paint, speed: [number, number], life: [number, number], width: [number, number], gravity: number, scatter = 0.7) {
    const p = edgeAt(g, s)
    const v = rand(...speed)
    const side = rand(-scatter, scatter)
    sparks.push({
      x: g.ox + p.x, y: g.oy + p.y,
      vx: (p.nx - p.ny * side) * v,
      vy: (p.ny + p.nx * side) * v,
      age: -rand(0, 0.05),
      life: rand(...life),
      width: rand(...width),
      ember: false,
      gravity,
      paint,
    })
  }

  function spawnBurst(g: Geometry, paint: Paint, origin: number | undefined, intensity: number) {
    const count = Math.round(30 * intensity)
    const pick = () => origin === undefined ? rand(0, g.perimeter) : origin + (Math.random() + Math.random() + Math.random() - 1.5) * g.perimeter * 0.22
    for (let i = 0; i < count; i++) {
      if (Math.random() < 0.18) {
        const p = edgeAt(g, pick())
        const v = rand(40, 120)
        sparks.push({
          x: g.ox + p.x, y: g.oy + p.y,
          vx: p.nx * v, vy: p.ny * v - rand(0, 80),
          age: -rand(0, 0.06), life: rand(0.7, 1.1), width: rand(1.4, 2.2),
          ember: true, gravity: 0.35, paint,
        })
      }
      else {
        shard(g, pick(), paint, [140, 460], [0.25, 0.6], [1, 1.8], 1)
        sparks[sparks.length - 1]!.vy -= rand(0, 80)
      }
    }
    for (let i = 0; i < Math.max(1, Math.round(5 * intensity)); i++) {
      arcs.push(arc(g, paint, pick(), rand(18, 56), { crawl: 1.6, delay: rand(0, 0.09), life: rand(0.07, 0.17) }))
    }
  }

  function arc(g: Geometry, paint: Paint, start: number, length: number, o: { crawl: number, delay: number, life: number, jitter?: number, fork?: number }): Arc {
    return {
      g, start, length, paint,
      dir: Math.random() < 0.5 ? 1 : -1,
      crawl: o.crawl,
      jitter: o.jitter ?? 3.2,
      delay: o.delay,
      age: 0,
      life: o.life,
      fork: o.fork ?? (Math.random() < 0.45 ? rand(8, 22) : 0),
      points: [],
    }
  }

  /** Lightning around the whole outline in overlapping pieces, plus shards */
  function spawnTrace(g: Geometry, paint: Paint, intensity: number) {
    const pieces = Math.max(4, Math.round(g.perimeter / 46))
    const step = g.perimeter / pieces
    for (let i = 0; i < pieces; i++) {
      arcs.push(arc(g, paint, i * step + rand(-6, 6), step * rand(1.1, 1.5), {
        crawl: 0.35, delay: rand(0, 0.05), life: rand(0.14, 0.24), jitter: 2.6, fork: Math.random() < 0.3 ? rand(6, 16) : 0,
      }))
    }
    const count = Math.round(rand(10, 15) * intensity)
    for (let i = 0; i < count; i++) shard(g, rand(0, g.perimeter), paint, [90, 280], [0.22, 0.48], [1, 1.6], 0.3, 0.5)
    for (let i = 0; i < 3; i++) {
      const p = edgeAt(g, rand(0, g.perimeter))
      glows.push({ x: g.ox + p.x, y: g.oy + p.y, radius: rand(5, 8), age: -rand(0, 0.08), life: rand(0.18, 0.3), paint })
    }
  }

  function spawnZap(g: Geometry, paint: Paint) {
    const s = rand(0, g.perimeter)
    for (let i = 0; i < 2; i++) {
      arcs.push(arc(g, paint, s + rand(-16, 16), rand(22, 40), { crawl: 0.8, delay: rand(0, 0.04), life: rand(0.1, 0.16), jitter: 3, fork: Math.random() < 0.4 ? rand(6, 12) : 0 }))
    }
    for (let i = 0; i < 4; i++) shard(g, s + rand(-12, 12), paint, [80, 200], [0.18, 0.32], [1, 1.4], 0.3, 0.6)
    const p = edgeAt(g, s)
    glows.push({ x: g.ox + p.x, y: g.oy + p.y, radius: 9, age: 0, life: 0.16, paint })
  }

  /** A fan of sparks thrown up from a point, with a flash */
  function spawnTick(x: number, y: number, paint: Paint, intensity: number) {
    const count = Math.max(3, Math.round(8 * intensity))
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + rand(-1.3, 1.3)
      const v = rand(110, 280)
      sparks.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        age: -rand(0, 0.025),
        life: rand(0.22, 0.42),
        width: rand(1.1, 1.7),
        ember: false,
        gravity: 1,
        paint,
      })
    }
    glows.push({ x, y, radius: 14, age: 0, life: 0.16, paint })
  }

  /** New jittered polyline along the edge; its head moves with age, so the arc crawls */
  function rollArc(a: Arc, local: number) {
    const { g } = a
    const progress = Math.min(1, local / a.life)
    const head = a.start + a.dir * a.length * progress * a.crawl
    const pts: Pt[] = []
    const steps = Math.max(4, Math.round(a.length / 5))
    for (let i = 0; i <= steps; i++) {
      const p = edgeAt(g, head - a.dir * (a.length * i) / steps)
      const j = i === 0 || i === steps ? 0 : rand(-a.jitter, a.jitter)
      pts.push({ x: p.x + p.nx * j, y: p.y + p.ny * j })
    }
    a.points = pts
    if (a.fork) {
      const p = edgeAt(g, head)
      const forkPts = [{ x: p.x, y: p.y }]
      for (let i = 1; i <= 3; i++) {
        const t = (a.fork * i) / 3
        forkPts.push({ x: p.x + p.nx * t + rand(-4, 4), y: p.y + p.ny * t + rand(-4, 4) })
      }
      a.points.push({ x: NaN, y: NaN }, ...forkPts)
    }
  }

  function strokePoly(ctx: CanvasRenderingContext2D, ox: number, oy: number, pts: Pt[]) {
    ctx.beginPath()
    let pen = false
    for (const p of pts) {
      if (Number.isNaN(p.x)) {
        pen = false
        continue
      }
      if (pen) ctx.lineTo(ox + p.x, oy + p.y)
      else ctx.moveTo(ox + p.x, oy + p.y)
      pen = true
    }
    ctx.stroke()
  }

  /** Wide colour glow, a colour body and a bright core */
  function strokeBolt(ctx: CanvasRenderingContext2D, paint: Paint, level: number, path: () => void) {
    const passes: [Rgb, number, number][] = dark
      ? [[paint.color, 0.22, 9], [paint.color, 0.55, 3.2], [paint.core, 1, 1.3]]
      : [[paint.color, 0.14, 6], [paint.core, 1, 1.6]]
    // One halo less
    if (pace.light && dark) passes.splice(0, 2, [paint.color, 0.5, 4.2])
    for (const [c, a, w] of passes) {
      ctx.strokeStyle = rgba(c, level * a)
      ctx.lineWidth = w
      path()
    }
  }

  function drawEdge(ctx: CanvasRenderingContext2D, e: Edge) {
    const { g } = e
    const t = e.age
    const level = e.kind === 'glow'
      ? Math.max(0, 1 - t / e.life) ** 2
      : FLICKER_STEPS[Math.floor(t / 0.03) % FLICKER_STEPS.length]! * (1 - t / e.life)
    if (level <= 0) return
    const dx = e.shake ? shakeAt(t, e.shake) : 0
    ctx.beginPath()
    ctx.roundRect(g.ox + dx, g.oy, g.w, g.h, g.radius)
    ctx.strokeStyle = rgba(e.paint.color, level * (dark ? 0.3 : 0.2))
    ctx.lineWidth = 7
    ctx.stroke()
    ctx.strokeStyle = rgba(e.paint.core, level * 0.9)
    ctx.lineWidth = 1.25
    ctx.stroke()
  }

  /** Steady outline glow plus arcs and sparks whose rate, length and brightness follow the level */
  function drawCharge(ctx: CanvasRenderingContext2D, c: Charge, dt: number) {
    const { g, level: l } = c
    const white = { r: 255, g: 255, b: 255 }
    const paint = { color: c.base.color, core: dark ? mix(c.base.core, white, l) : c.base.core }
    const shimmer = c.reduced ? 1 : rand(0.8, 1)
    ctx.beginPath()
    ctx.roundRect(g.ox, g.oy, g.w, g.h, g.radius)
    ctx.strokeStyle = rgba(paint.color, (0.08 + 0.4 * l) * shimmer * (dark ? 1 : 0.7))
    ctx.lineWidth = 3 + 7 * l
    ctx.stroke()
    ctx.strokeStyle = rgba(paint.core, (0.25 + 0.65 * l) * shimmer)
    ctx.lineWidth = 1.2
    ctx.stroke()
    if (c.reduced) return
    c.carryArcs += dt * (6 + 90 * l * l) * (pace.light ? 0.6 : 1)
    while (c.carryArcs >= 1) {
      c.carryArcs--
      arcs.push(arc(g, paint, rand(0, g.perimeter), rand(14, 24 + 50 * l), { crawl: 0.6, delay: 0, life: rand(0.07, 0.14), jitter: 2 + 3 * l, fork: Math.random() < 0.4 * l ? rand(6, 16) : 0 }))
    }
    c.carrySparks += dt * (12 + 220 * l * l) * (pace.light ? 0.6 : 1)
    while (c.carrySparks >= 1) {
      c.carrySparks--
      shard(g, rand(0, g.perimeter), paint, [80 + 160 * l, 180 + 320 * l], [0.18, 0.35 + 0.25 * l], [1, 1.3 + 0.9 * l], 0.6)
    }
  }

  /** Outline from the top centre down both sides, `level` of the way round, with bright tips */
  function drawLine(ctx: CanvasRenderingContext2D, c: Line, dt: number) {
    const { g, level } = c
    const top = g.w / 2 - g.radius
    const half = (level * g.perimeter) / 2
    const steps = Math.max(2, Math.ceil(half / 3))
    const pts: Pt[] = []
    for (let i = -steps; i <= steps; i++) pts.push(edgeAt(g, top + (half * i) / steps))
    const white = { r: 255, g: 255, b: 255 }
    const tip = dark ? mix(c.base.core, white, 0.6) : c.base.core
    strokeBolt(ctx, c.base, 0.9, () => strokePoly(ctx, g.ox, g.oy, pts))
    for (const end of [pts[0]!, pts[pts.length - 1]!]) {
      const x = g.ox + end.x
      const y = g.oy + end.y
      const grad = ctx.createRadialGradient(x, y, 0, x, y, 9)
      grad.addColorStop(0, rgba(tip, 0.95))
      grad.addColorStop(0.3, rgba(c.base.color, 0.5))
      grad.addColorStop(1, rgba(c.base.color, 0))
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(x, y, 9, 0, Math.PI * 2)
      ctx.fill()
    }
    if (c.reduced || level >= 1) return
    c.carry += dt * 7
    while (c.carry >= 1) {
      c.carry--
      const s = top + (Math.random() < 0.5 ? -half : half)
      shard(g, s, { color: c.base.color, core: tip }, [50, 130], [0.1, 0.22], [0.8, 1.1], 0.4, 0.9)
    }
  }

  function draw(ctx: CanvasRenderingContext2D, dt: number) {
    const cv = ctx.canvas
    ctx.clearRect(0, 0, cv.width / dpr, cv.height / dpr)
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    for (const e of edges) {
      e.age += dt
      if (e.age <= e.life) drawEdge(ctx, e)
    }

    for (const p of glows) {
      p.age += dt
      if (p.age < 0 || p.age > p.life) continue
      const a = (1 - p.age / p.life) ** 2
      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius)
      grad.addColorStop(0, rgba(p.paint.core, a))
      grad.addColorStop(0.35, rgba(p.paint.color, a * 0.6))
      grad.addColorStop(1, rgba(p.paint.color, 0))
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2)
      ctx.fill()
    }

    if (charge) drawCharge(ctx, charge, dt)
    if (line) drawLine(ctx, line, dt)

    for (const a of arcs) {
      a.age += dt
      const local = a.age - a.delay
      if (local < 0 || local > a.life) continue
      // Hold the shape for two frames at a time: reads as crackle, not wobble
      if (!a.points.length || frame % 2 === 0) rollArc(a, local)
      // Pieces drop out now and then, so the lightning flickers
      if (Math.random() < 0.18) continue
      const fade = 1 - (local / a.life) ** 2
      strokeBolt(ctx, a.paint, fade, () => strokePoly(ctx, a.g.ox, a.g.oy, a.points))
    }

    for (const s of sparks) {
      s.age += dt
      if (s.age < 0 || s.age > s.life) continue
      const k = Math.exp(-DRAG * dt)
      s.vx *= k
      s.vy = s.vy * k + GRAVITY * dt * s.gravity
      s.x += s.vx * dt
      s.y += s.vy * dt
      const life = s.age / s.life
      const alpha = (1 - life) ** 1.4 * (s.ember ? (Math.random() < 0.3 ? 0.25 : 1) : 1)
      const { color, core } = s.paint
      if (s.ember) {
        ctx.fillStyle = rgba(color, alpha * 0.4)
        ctx.beginPath()
        ctx.arc(s.x, s.y, s.width * 2, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = rgba(core, alpha)
        ctx.beginPath()
        ctx.arc(s.x, s.y, s.width * 0.7, 0, Math.PI * 2)
        ctx.fill()
        continue
      }
      // Streak length follows speed, so sparks shorten as they slow and fall
      const tail = 0.03
      ctx.beginPath()
      ctx.moveTo(s.x, s.y)
      ctx.lineTo(s.x - s.vx * tail, s.y - s.vy * tail)
      ctx.strokeStyle = rgba(color, alpha * 0.45)
      ctx.lineWidth = s.width * 2.6
      ctx.stroke()
      ctx.strokeStyle = rgba(life < 0.3 ? core : mix(core, color, 0.5), alpha)
      ctx.lineWidth = s.width * (1 - life * 0.5)
      ctx.stroke()
    }
    sparks = sparks.filter(s => s.age <= s.life)
    arcs = arcs.filter(a => a.age <= a.delay + a.life)
    edges = edges.filter(e => e.age <= e.life)
    glows = glows.filter(p => p.age <= p.life)
    return sparks.length + arcs.length + edges.length + glows.length > 0
  }

  function tick(now: number) {
    raf = 0
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    if (pace.skips(now - last)) return void (raf = requestAnimationFrame(tick))
    // Out of sight the sparks are gone at once, and what is held waits
    if (!seen) {
      sparks = []
      arcs = []
      edges = []
      glows = []
      if (!charge && !line) stop()
      return pace.rest()
    }
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016)
    last = now
    frame++
    const busy = draw(ctx, dt)
    fade.apply(ctx)
    // A closed line and the glow for reduced motion stand still, so they need no loop
    if (busy || (charge && !charge.reduced) || (line && !line.reduced && line.level < 1)) raf = requestAnimationFrame(tick)
    else if (!charge && !line) stop()
    else pace.rest()
  }

  function wake() {
    active.value = true
    if (canvas.value) {
      sight ??= watchOnScreen(canvas.value, (on) => {
        seen = on
        if (on) wake()
      })
    }
    pace.start()
    if (raf) return
    last = performance.now()
    raf = requestAnimationFrame(tick)
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    pace.rest()
    sight?.()
    sight = undefined
    seen = true
    sparks = []
    arcs = []
    edges = []
    glows = []
    charge = undefined
    line = undefined
    fade.reset()
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  function shake(el: HTMLElement, amp: number) {
    const steps = 18
    const frames = Array.from({ length: steps + 1 }, (_, i) => ({ transform: `translateX(${shakeAt((i / steps) * JOLT, amp).toFixed(2)}px)` }))
    el.animate(frames, { duration: JOLT * 1000, composite: 'add' })
  }

  /**
   * Fires an effect. `origin` is in client coordinates: a burst starts from the nearest point on the edge,
   * a tick from the point itself (the element's centre without one).
   */
  function trigger(origin?: SparksOrigin, burst: SparksBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    const opts = toValue(options)
    const preset = burst.preset ?? 'burst'
    const intensity = Math.max(0, Math.min(2, burst.intensity ?? opts.intensity ?? 1))
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const host = cv.parentElement ?? el
    dark = isDark(host)
    const color = resolveColor(host, burst.color ?? opts.color ?? 'var(--ui-primary)') ?? { r: 96, g: 165, b: 250 }
    const paint = paintOf(color)
    // Sparks already in flight keep going
    const hostRect = sizeCanvas(cv)
    const g = measure(el, hostRect)
    const from = origin && pointOf(origin, zoom)
    const local = from
      ? { x: from.x - hostRect.left - g.ox, y: from.y - hostRect.top - g.oy }
      : { x: g.w / 2, y: g.h / 2 }

    if (preset === 'tick') {
      const at = { x: g.ox + local.x, y: g.oy + local.y }
      if (reduced) glows.push({ ...at, radius: 12, age: 0, life: 0.3, paint })
      else spawnTick(at.x, at.y, paint, intensity)
    }
    else if (preset === 'zap') {
      // Idle repeats are decoration only
      if (reduced) return
      spawnZap(g, paint)
    }
    else if (reduced) {
      edges.push({ g, el, kind: 'glow', age: 0, life: GLOW, shake: 0, paint })
    }
    else if (preset === 'fizzle') {
      edges.push({ g, el, kind: 'glow', age: 0, life: 0.3, shake: 0, paint })
      arcs.push(arc(g, paint, rand(0, g.perimeter), rand(12, 24), { crawl: 0.5, delay: 0, life: 0.08, jitter: 2, fork: 0 }))
      for (let i = 0; i < Math.round(10 * intensity); i++) shard(g, rand(0, g.perimeter), paint, [20, 90], [0.3, 0.6], [0.8, 1.3], 1.2, 1)
    }
    else if (preset === 'jolt') {
      edges.push({ g, el, kind: 'flicker', age: 0, life: JOLT * 0.7, shake: 6, paint })
      for (let i = 0; i < 4; i++) arcs.push(arc(g, paint, rand(0, g.perimeter), rand(16, 40), { crawl: 1, delay: rand(0, 0.08), life: rand(0.08, 0.14) }))
      for (let i = 0; i < Math.round(8 * intensity); i++) shard(g, rand(0, g.perimeter), paint, [60, 200], [0.25, 0.45], [1, 1.5], 1)
      shake(el, 6)
    }
    else if (preset === 'trace') {
      edges.push({ g, el, kind: 'flicker', age: 0, life: 0.2, shake: 0, paint })
      spawnTrace(g, paint, intensity)
    }
    else {
      edges.push({ g, el, kind: 'flicker', age: 0, life: FLICKER, shake: 0, paint })
      spawnBurst(g, paint, origin ? nearestEdge(g, local.x, local.y) : undefined, intensity)
    }
    wake()
  }

  /**
   * Holds a continuous charge on the outline: 0 ends it, 1 is the most intense. Call it as the level changes,
   * e.g. every frame of a hold. Reduced motion keeps only the outline glow.
   */
  function setCharge(level: number, opts: Pick<SparksBurst, 'color' | 'target'> = {}) {
    const cv = canvas.value
    const el = opts.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    if (level <= 0) {
      charge = undefined
      if (active.value) wake()
      return
    }
    const css = opts.color ?? toValue(options).color ?? 'var(--ui-primary)'
    let base = charge?.base
    // Resolving a colour paints a probe, so only do it when the colour or target changes
    if (!charge || charge.css !== css || charge.el !== el) {
      const host = cv.parentElement ?? el
      dark = isDark(host)
      base = paintOf(resolveColor(host, css) ?? { r: 96, g: 165, b: 250 })
    }
    charge = {
      level: Math.min(1, level),
      el,
      g: measure(el, sizeCanvas(cv)),
      css,
      base: base!,
      reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      carryArcs: charge?.carryArcs ?? 0,
      carrySparks: charge?.carrySparks ?? 0,
    }
    wake()
  }

  /**
   * Draws a calm progress outline that grows from the top centre down both sides and closes at the
   * bottom at 1; 0 removes it. Its tips throw an occasional tiny spark, except with reduced motion.
   */
  function setProgress(level: number, opts: Pick<SparksBurst, 'color' | 'target'> = {}) {
    const cv = canvas.value
    const el = opts.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    if (level <= 0) {
      line = undefined
      if (active.value) wake()
      return
    }
    const css = opts.color ?? toValue(options).color ?? 'var(--ui-primary)'
    let base = line?.base
    if (!line || line.css !== css || line.el !== el) {
      const host = cv.parentElement ?? el
      dark = isDark(host)
      base = paintOf(resolveColor(host, css) ?? { r: 96, g: 165, b: 250 })
    }
    line = {
      level: Math.min(1, level),
      g: measure(el, sizeCanvas(cv)),
      css,
      el,
      base: base!,
      reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      carry: line?.carry ?? 0,
    }
    wake()
  }

  onBeforeUnmount(stop)

  return { trigger, setCharge, setProgress, stop, active }
}

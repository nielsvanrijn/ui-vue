import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { watchOnScreen } from '../../../motion'
import { createClipFade } from '../clip'
import { pointOf, rectOf, scaleOf } from '../space'
import { createPace } from './pace'
import type { SparksBurst, SparksOptions, SparksOrigin, SparksPreset } from './useSparks'

export interface Rgb { r: number, g: number, b: number }

/** One colour spread over the temperatures of a discharge, from the core to the last afterglow */
export interface Ink {
  css: string
  dark: boolean
  rgb: { core: Rgb, hot: Rgb, color: Rgb, deep: Rgb }
  core: string
  hot: string
  color: string
  deep: string
  /** Soft round light, white-hot in the middle */
  sprite: HTMLCanvasElement
}

export interface Geometry {
  w: number
  h: number
  radius: number
  perimeter: number
  /** Offset of the element inside the canvas, in CSS px */
  ox: number
  oy: number
  /** Size of the canvas, in CSS px */
  cw: number
  ch: number
}

export interface Shot {
  preset: SparksPreset
  el: HTMLElement
  g: Geometry
  ink: Ink
  intensity: number
  /** Origin in canvas coordinates; the element's centre without one */
  x: number
  y: number
  /** Arc length on the outline nearest the origin, if there was one */
  s: number | undefined
}

export interface Held {
  level: number
  el: HTMLElement
  g: Geometry
  ink: Ink
  reduced: boolean
}

export interface Scene {
  spawn: (shot: Shot) => void
  /** Draws one frame, at less cost when `lighter`, and says whether anything is still alive */
  frame: (ctx: CanvasRenderingContext2D, dt: number, charge: Held | undefined, line: Held | undefined, lighter: boolean) => boolean
  clear: () => void
}

interface Calm {
  g: Geometry
  ink: Ink
  age: number
  life: number
  /** Radius of a point glow; 0 glows along the outline */
  radius: number
  x: number
  y: number
}

export const JOLT = 0.45
/** Seconds an afterglow gets to settle */
const SETTLE = 0.6
export const rand = (a: number, b: number) => a + Math.random() * (b - a)
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

/** Damped wobble, first move to the left */
export const shakeAt = (t: number, amp: number) => t < 0 || t > JOLT ? 0 : -amp * Math.exp(-t * 8) * Math.sin(2 * Math.PI * 9 * t)

const mix = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })
const css = (c: Rgb, a = 1) => `rgba(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)},${a})`
const WHITE = { r: 255, g: 255, b: 255 }
const BLACK = { r: 0, g: 0, b: 0 }

/** Resolves any CSS colour (vars, oklch, …) to RGB by painting it */
function resolveColor(host: Element, value: string): Rgb | undefined {
  const probe = document.createElement('span')
  probe.style.color = value
  probe.style.display = 'none'
  host.appendChild(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  const c = computed ? document.createElement('canvas').getContext('2d', { willReadFrequently: true }) : null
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

/** Turns the hue `k` of the way to `to` degrees, over the shortest side; greys stay grey */
function turn(c: Rgb, to: number, k: number): Rgb {
  const max = Math.max(c.r, c.g, c.b)
  const min = Math.min(c.r, c.g, c.b)
  const span = max - min
  if (span < 12) return c
  const hue = 60 * (max === c.r ? ((c.g - c.b) / span + 6) % 6 : max === c.g ? (c.b - c.r) / span + 2 : (c.r - c.g) / span + 4)
  const next = (hue + (((to - hue + 540) % 360) - 180) * k + 360) % 360
  const channel = (n: number) => {
    const q = (n + next / 60) % 6
    return max - span * Math.max(0, Math.min(q, 4 - q, 1))
  }
  return { r: channel(5), g: channel(3), b: channel(1) }
}

function makeInk(value: string, base: Rgb, dark: boolean): Ink {
  // Pale dark-mode tints look like chalk once light adds up, so deepen them first
  const top = Math.max(base.r, base.g, base.b)
  const pure = (c: number) => Math.max(0, top - (top - c) * 1.3)
  const color = dark ? { r: pure(base.r), g: pure(base.g), b: pure(base.b) } : base
  // Warm colours heat up to yellow and cool to red, cold ones go from cyan to violet
  const warm = color.r >= color.b
  const hotHue = turn(color, warm ? 48 : 190, warm ? 0.3 : 0.45)
  const deepHue = turn(color, warm ? 350 : 268, 0.5)
  const rgb = dark
    ? { core: mix(hotHue, WHITE, 0.88), hot: mix(hotHue, WHITE, 0.3), color, deep: mix(deepHue, BLACK, 0.12) }
    : { core: mix(color, BLACK, 0.38), hot: mix(color, BLACK, 0.12), color, deep: deepHue }
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = 64
  const c = sprite.getContext('2d')
  if (c) {
    const grad = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    grad.addColorStop(0, css(rgb.core, dark ? 1 : 0.8))
    grad.addColorStop(0.1, css(rgb.hot, 0.75))
    grad.addColorStop(0.28, css(color, 0.3))
    grad.addColorStop(0.6, css(rgb.deep, 0.08))
    grad.addColorStop(1, css(rgb.deep, 0))
    c.fillStyle = grad
    c.fillRect(0, 0, 64, 64)
  }
  return { css: value, dark, rgb, core: css(rgb.core), hot: css(rgb.hot), color: css(color), deep: css(rgb.deep), sprite }
}

export interface EdgePoint { x: number, y: number, nx: number, ny: number }

/** Point (canvas coordinates) and outward normal at arc length `s`, clockwise from the top-left; reuses `out` */
export function edgeAt(g: Geometry, s: number, out: EdgePoint): EdgePoint {
  const { w, h, radius: r } = g
  const arc = (Math.PI / 2) * r
  const across = w - 2 * r
  const down = h - 2 * r
  let d = ((s % g.perimeter) + g.perimeter) % g.perimeter
  let i = 0
  for (; i < 7; i++) {
    const seg = i % 2 ? arc : i % 4 ? down : across
    if (d <= seg) break
    d -= seg
  }
  let x = 0
  let y = 0
  let nx = 0
  let ny = 0
  if (i % 2) {
    const a = ((i - 1) / 2 - 1) * (Math.PI / 2) + (r ? d / r : 0)
    nx = Math.cos(a)
    ny = Math.sin(a)
    x = (i === 1 || i === 3 ? w - r : r) + nx * r
    y = (i === 1 || i === 7 ? r : h - r) + ny * r
  }
  else if (i === 0) { x = r + d; ny = -1 }
  else if (i === 2) { x = w; y = r + d; nx = 1 }
  else if (i === 4) { x = w - r - d; y = h; ny = 1 }
  else { y = h - r - d; nx = -1 }
  out.x = g.ox + x
  out.y = g.oy + y
  out.nx = nx
  out.ny = ny
  return out
}

/** Arc length nearest a point; points inside are first pushed out along the ray from the centre */
function nearestEdge(g: Geometry, px: number, py: number) {
  const dx = (px - g.ox - g.w / 2) / (g.w / 2)
  const dy = (py - g.oy - g.h / 2) / (g.h / 2)
  const k = Math.max(1, 1.5 / Math.max(Math.abs(dx), Math.abs(dy), 0.01))
  const x = g.ox + g.w / 2 + dx * k * (g.w / 2)
  const y = g.oy + g.h / 2 + dy * k * (g.h / 2)
  const p: EdgePoint = { x: 0, y: 0, nx: 0, ny: 0 }
  let best = 0
  let dist = Infinity
  for (let i = 0; i < 96; i++) {
    const s = (i / 96) * g.perimeter
    edgeAt(g, s, p)
    const d = (p.x - x) ** 2 + (p.y - y) ** 2
    if (d < dist) {
      dist = d
      best = s
    }
  }
  return best
}

/** Outline path of the element, grown by `grow` px */
export function outline(ctx: CanvasRenderingContext2D, g: Geometry, dx = 0, grow = 0) {
  ctx.beginPath()
  ctx.roundRect(g.ox + dx - grow, g.oy - grow, g.w + grow * 2, g.h + grow * 2, g.radius + grow)
}

/** Draws the ink's light sprite around a point */
export function light(ctx: CanvasRenderingContext2D, ink: Ink, x: number, y: number, radius: number, alpha: number) {
  if (alpha <= 0.004) return
  ctx.globalAlpha = Math.min(1, alpha)
  ctx.drawImage(ink.sprite, x - radius, y - radius, radius * 2, radius * 2)
}

/**
 * Canvas, clock and colours around a scene: sizes the canvas while something is alive, releases it after,
 * and replaces everything by a calm glow for reduced motion.
 */
export function useOverlay(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<SparksOptions>,
  scene: Scene,
) {
  const active = ref(false)
  const pace = createPace()
  const fade = createClipFade()
  let calm: Calm[] = []
  let shakes: { el: HTMLElement, amp: number, at: number }[] = []
  let charge: Held | undefined
  let line: Held | undefined
  let raf = 0
  let sight: (() => void) | undefined
  let seen = true
  /** Seconds in which nothing but the afterglow has changed */
  let quiet = 0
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
    // A shaking element is measured at rest
    const now = performance.now()
    let shift = 0
    for (const s of shakes) if (s.el === el) shift += shakeAt((now - s.at) / 1000, s.amp)
    return {
      w, h, radius,
      perimeter: 2 * (w + h - 4 * radius) + 2 * Math.PI * radius,
      ox: rect.left - host.left - shift,
      oy: rect.top - host.top,
      cw: host.width,
      ch: host.height,
    }
  }

  function inkFor(cv: HTMLCanvasElement, el: HTMLElement, value: string) {
    const host = cv.parentElement ?? el
    return makeInk(value, resolveColor(host, value) ?? { r: 96, g: 165, b: 250 }, isDark(host))
  }

  function drawCalm(ctx: CanvasRenderingContext2D, dt: number) {
    if (charge?.reduced) glowOutline(ctx, charge.g, charge.ink, 0.3 + 0.7 * charge.level)
    for (const c of calm) {
      c.age += dt
      const a = clamp01(1 - c.age / c.life) ** 2
      if (c.radius) light(ctx, c.ink, c.x, c.y, c.radius, a)
      else glowOutline(ctx, c.g, c.ink, a)
    }
    calm = calm.filter(c => c.age < c.life)
    ctx.globalAlpha = 1
  }

  function glowOutline(ctx: CanvasRenderingContext2D, g: Geometry, ink: Ink, a: number) {
    outline(ctx, g)
    ctx.strokeStyle = ink.color
    ctx.globalAlpha = a * 0.12
    ctx.lineWidth = 14
    ctx.stroke()
    ctx.globalAlpha = a * 0.28
    ctx.lineWidth = 6
    ctx.stroke()
    ctx.strokeStyle = ink.hot
    ctx.globalAlpha = a * 0.9
    ctx.lineWidth = 1.3
    ctx.stroke()
  }

  function tick(now: number) {
    raf = 0
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    if (pace.skips(now - last)) return void (raf = requestAnimationFrame(tick))
    // Out of sight the sparks are gone at once, and what is held waits
    if (!seen) {
      calm = []
      scene.clear()
      if (!charge && !line) stop()
      return pace.rest()
    }
    const dt = Math.max(0.001, Math.min(0.05, (now - last) / 1000 || 0.016))
    last = now
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.clearRect(0, 0, cv.width / dpr, cv.height / dpr)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const alive = scene.frame(ctx, dt, charge?.reduced ? undefined : charge, line, pace.light)
    drawCalm(ctx, dt)
    fade.apply(ctx)
    if (!charge && !line && !alive && !calm.length) return stop()
    // A closed line and the glow for reduced motion stand still, so once the afterglow has settled they need no loop
    const moving = alive || calm.length || (charge && !charge.reduced) || (line && !line.reduced && line.level < 1)
    quiet = moving ? 0 : quiet + dt
    if (quiet < SETTLE) raf = requestAnimationFrame(tick)
    else pace.rest()
  }

  function run() {
    active.value = true
    quiet = 0
    if (canvas.value) {
      sight ??= watchOnScreen(canvas.value, (on) => {
        seen = on
        if (on) run()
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
    calm = []
    shakes = []
    charge = undefined
    line = undefined
    scene.clear()
    fade.reset()
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  function shake(el: HTMLElement, amp: number) {
    const at = performance.now()
    shakes = shakes.filter(s => at - s.at < JOLT * 1000)
    shakes.push({ el, amp, at })
    const frames = Array.from({ length: 19 }, (_, i) => ({ transform: `translateX(${shakeAt((i / 18) * JOLT, amp).toFixed(2)}px)` }))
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
    // Idle repeats are decoration only
    if (reduced && preset === 'zap') return
    const ink = inkFor(cv, el, burst.color ?? opts.color ?? 'var(--ui-primary)')
    const host = sizeCanvas(cv)
    const g = measure(el, host)
    const from = origin && pointOf(origin, zoom)
    const x = from ? from.x - host.left : g.ox + g.w / 2
    const y = from ? from.y - host.top : g.oy + g.h / 2
    if (reduced) {
      calm.push({ g, ink, age: 0, life: 0.45, radius: preset === 'tick' ? 18 : 0, x, y })
    }
    else {
      scene.spawn({ preset, el, g, ink, intensity, x, y, s: origin ? nearestEdge(g, x, y) : undefined })
      if (preset === 'jolt') shake(el, 6)
    }
    run()
  }

  function hold(previous: Held | undefined, level: number, opts: Pick<SparksBurst, 'color' | 'target'>): Held | undefined {
    const cv = canvas.value
    const el = opts.target ?? target()
    if (!cv || !el || level <= 0) return undefined
    const value = opts.color ?? toValue(options).color ?? 'var(--ui-primary)'
    // Resolving a colour paints a probe, so only do it when the colour or target changes
    const ink = previous && previous.ink.css === value && previous.el === el ? previous.ink : inkFor(cv, el, value)
    return {
      level: Math.min(1, level),
      el,
      g: measure(el, sizeCanvas(cv)),
      ink,
      reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    }
  }

  /** Holds a continuous charge on the outline: 0 ends it, 1 is the most intense. Call it as the level changes. */
  function setCharge(level: number, opts: Pick<SparksBurst, 'color' | 'target'> = {}) {
    if (typeof window === 'undefined') return
    charge = hold(charge, level, opts)
    if (charge || active.value) run()
  }

  /** Draws a calm progress outline from the top centre down both sides, closed at 1; 0 removes it. */
  function setProgress(level: number, opts: Pick<SparksBurst, 'color' | 'target'> = {}) {
    if (typeof window === 'undefined') return
    line = hold(line, level, opts)
    if (line || active.value) run()
  }

  onBeforeUnmount(stop)

  return { trigger, setCharge, setProgress, stop, active }
}

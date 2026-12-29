// The API types and canvas plumbing behind the effect.
import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { levelOf, watchPace } from '../../../device'
import { watchOnScreen } from '../../../motion'
import { clipsOf, densityOf, openPart, pointOf, rectOf, scaleOf } from '../space'
import { STARLIGHT_SUPPORT } from './support'

export interface StarlightOptions {
  /** Any CSS colour, `var(--ui-primary)` included; leave empty for starlight gold with blue and lilac */
  color?: string
  /** Amount and brightness of the dust, 0–2 */
  intensity?: number
  /** A `wish` came down on the top edge of `target` for the first time */
  onLand?: (target: HTMLElement) => void
}

export interface StarlightOrigin {
  x: number
  y: number
}

/**
 * - `wish`: a shooting star leaves the press point, arcs over the element and sheds a trail of dust
 * - `twinkle`: a small, quick sparkle at the press point, for ticks and likes
 * - `constellation`: stars appear around the element, are joined into a figure and dissolve
 */
export type StarlightPreset = 'wish' | 'twinkle' | 'constellation'

export interface StarlightBurst {
  preset?: StarlightPreset
  /** Colour for this burst only; defaults to the options' colour */
  color?: string
  /** Another element under the same canvas to draw around; defaults to the composable's target */
  target?: HTMLElement
  /** Intensity for this burst only, 0–2 */
  intensity?: number
}

export interface Rgb { r: number, g: number, b: number }
export interface Point { x: number, y: number }

/** The light of one burst: a main colour, two accents and the white-hot (on light: deepest) core */
export interface Light {
  key: string
  dark: boolean
  main: Rgb
  cool: Rgb
  soft: Rgb
  core: Rgb
}

/** The element in canvas coordinates */
export interface Shape { el: HTMLElement, x: number, y: number, w: number, h: number, r: number }

/** The part of the canvas no ancestor clips */
export interface Room { left: number, top: number, right: number, bottom: number }

export interface Scene {
  preset: StarlightPreset
  shape: Shape
  room: Room
  light: Light
  /** The press, or the element's centre without one */
  at: Point
  power: number
  /** For a slow device: fewer, larger grains */
  sparse: boolean
  /** To be called when a `wish` first lands */
  land: () => void
}

export interface Engine {
  play: (scene: Scene) => void
  /** Lets go of the dust that has settled, on one element or everywhere */
  sweep: (el?: HTMLElement) => void
  /** Advances and draws one frame on a cleared canvas in CSS px; returns false once nothing is left */
  frame: (ctx: CanvasRenderingContext2D, dt: number, time: number) => boolean
  /** Reports the stars that are still on their way as landed */
  settle: () => void
  clear: () => void
}

export const TAU = Math.PI * 2
export const WHITE: Rgb = { r: 255, g: 255, b: 255 }
export const rand = (a: number, b: number) => a + Math.random() * (b - a)
export const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })
export const rgba = (c: Rgb, a = 1) => `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${clamp(a)})`

/** Resolves any CSS colour (vars, oklch, …) to RGB by painting it */
function resolveColor(host: Element, css: string): Rgb | undefined {
  const probe = document.createElement('span')
  probe.style.color = css
  probe.style.display = 'none'
  host.appendChild(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!computed || !c) return undefined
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

/** Adjusts a colour in OKLCH: `l` and `c` are new values from the old ones, `turn` rotates the hue in degrees */
function shade(rgb: Rgb, l: (l: number) => number, c: (c: number) => number, turn = 0): Rgb {
  const lin = (v: number) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  const [r, g, b] = [lin(rgb.r), lin(rgb.g), lin(rgb.b)]
  const L = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const M = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const S = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const light = l(0.2104542553 * L + 0.793617785 * M - 0.0040720468 * S)
  const oa = 1.9779984951 * L - 2.428592205 * M + 0.4505937099 * S
  const ob = 0.0259040371 * L + 0.7827717662 * M - 0.808675766 * S
  const chroma = c(Math.hypot(oa, ob))
  const hue = Math.atan2(ob, oa) + turn * Math.PI / 180
  const A = Math.cos(hue) * chroma
  const B = Math.sin(hue) * chroma
  const l3 = (light + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m3 = (light - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s3 = (light - 0.0894841775 * A - 1.291485548 * B) ** 3
  const out = (v: number) => 255 * clamp(v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
  return {
    r: out(4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3),
    g: out(-1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3),
    b: out(-0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3),
  }
}

const GOLD: Rgb = { r: 252, g: 211, b: 77 }
const BLUE: Rgb = { r: 158, g: 197, b: 255 }
const LILAC: Rgb = { r: 201, g: 178, b: 255 }

function lightOf(host: Element, css: string | undefined): Light {
  const dark = isDark(host)
  const own = css ? resolveColor(host, css) : undefined
  const base = own ?? GOLD
  const pale = (turn: number) => shade(base, l => Math.max(l, 0.82), c => c * 0.62, turn)
  const cool = own ? pale(42) : BLUE
  const soft = own ? pale(-42) : LILAC
  const key = `${css}|${dark}`
  if (dark) return { key, dark, main: base, cool, soft, core: mix(base, WHITE, 0.86) }
  // Pale starlight is invisible on white: each hue gets deep enough to read, and yellows lean to amber
  const yellow = base.r > base.b * 1.6 && base.g > base.b * 1.4
  const deep = (c: Rgb, l: number, chroma: number, turn = 0) => shade(c, v => Math.min(v, l), v => clamp(v * 1.5, 0, chroma), turn)
  return {
    key,
    dark,
    main: deep(base, 0.74, 0.17, yellow ? -14 : 0),
    cool: deep(cool, 0.64, 0.16),
    soft: deep(soft, 0.64, 0.17),
    core: deep(base, 0.62, 0.17, yellow ? -22 : 0),
  }
}

/** Distance from the outline: negative inside the element */
export function distanceTo(s: Shape, x: number, y: number) {
  const qx = Math.abs(x - s.x - s.w / 2) - s.w / 2 + s.r
  const qy = Math.abs(y - s.y - s.h / 2) - s.h / 2 + s.r
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - s.r
}

/** Height of the top edge at canvas position x, following the corner radius; undefined beside the element */
export function topAt(s: Shape, x: number) {
  const lx = x - s.x
  if (lx < 0 || lx > s.w) return undefined
  const d = lx < s.r ? s.r - lx : lx > s.w - s.r ? lx - (s.w - s.r) : 0
  return s.y + (d ? s.r - Math.sqrt(Math.max(0, s.r * s.r - d * d)) : 0)
}

/** A round light prerendered on its own canvas; `color` and `falloff` (alpha) run from the middle, 0, to the rim, 1 */
export function sprite(size: number, color: (t: number) => Rgb, falloff: (t: number) => number) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  for (let i = 0; i <= 24; i++) grad.addColorStop(i / 24, rgba(color(i / 24), i === 24 ? 0 : falloff(i / 24)))
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)
  return c
}

/** Removes the finished items in place */
export function keep<T>(list: T[], alive: (item: T) => boolean) {
  let n = 0
  for (let i = 0; i < list.length; i++) if (alive(list[i]!)) list[n++] = list[i]!
  list.length = n
}

export interface Star extends Point { size: number }
export interface Figure { stars: Star[], links: [number, number][] }

/**
 * An irregular figure of stars around the element: a chain that wanders round it at changing distances,
 * left open somewhere, with a branch or two. Stars keep to the room there is.
 */
export function figureAround(s: Shape, room: Room, count: number, margin = 16): Figure {
  const far = Math.min(72, 34 + s.h * 0.3)
  const left = Math.max(room.left + margin, s.x - far)
  const right = Math.min(room.right - margin, s.x + s.w + far)
  const top = Math.max(room.top + margin, s.y - far)
  const bottom = Math.min(room.bottom - margin, s.y + s.h + far)
  const cx = s.x + s.w / 2
  const cy = s.y + s.h / 2
  const place = (turn: number, reach: number): Star => {
    // Walks the ring between the element and the room by perimeter, so wide elements are covered evenly
    const w = s.w + 20
    const h = s.h + 20
    let d = ((turn % 1) + 1) % 1 * 2 * (w + h)
    let x = 0
    let y = 0
    if (d < w) [x, y] = [d - w / 2, -h / 2]
    else if ((d -= w) < h) [x, y] = [w / 2, d - h / 2]
    else if ((d -= h) < w) [x, y] = [w / 2 - d, h / 2]
    else [x, y] = [-w / 2, h / 2 - (d - w)]
    const len = Math.hypot(x, y)
    x += x / len * reach
    y += y / len * reach * 1.1
    return { x: clamp(cx + x, left, right), y: clamp(cy + y, top, bottom), size: rand(0.62, 1) }
  }
  const from = Math.random()
  const way = Math.random() < 0.5 ? 1 : -1
  const stars: Star[] = []
  const links: [number, number][] = []
  const chain = count - 2
  for (let i = 0; i < chain; i++) {
    const reach = far * (i % 2 ? rand(0.62, 0.95) : rand(0.05, 0.4))
    stars.push(place(from + way * (i + rand(-0.24, 0.24)) / (chain + 0.35), reach))
    if (i) links.push([i - 1, i])
  }
  for (const i of [1, chain - 3]) {
    const p = stars[i]
    if (!p) continue
    const dx = p.x - cx
    const dy = p.y - cy
    const len = Math.hypot(dx, dy) || 1
    const lean = rand(0.5, 0.9) * (Math.random() < 0.5 ? 1 : -1)
    const reach = rand(26, 40)
    const q = {
      x: clamp(p.x + (dx / len - dy / len * lean) * reach, left, right),
      y: clamp(p.y + (dy / len + dx / len * lean) * reach, top, bottom),
      size: rand(0.5, 0.75),
    }
    if (stars.some(o => Math.hypot(o.x - q.x, o.y - q.y) < 17) || distanceTo(s, q.x, q.y) < 8) continue
    links.push([i, stars.push(q) - 1])
  }
  // The brightest one leads
  stars[Math.floor(rand(1, chain - 1))]!.size = 1.3
  return { stars, links }
}

interface Calm { shape: Shape, at: Point, light: Light, point: boolean, age: number }
const CALM = 0.9

/** Reduced motion: the outline, or the pressed point, lights up and fades. Nothing moves */
function drawCalm(ctx: CanvasRenderingContext2D, c: Calm) {
  const { shape: s, light, at } = c
  const a = smooth(0, 0.14, c.age) * (1 - smooth(0.25, CALM, c.age))
  if (c.point) {
    const grad = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, 26)
    for (const [stop, k] of [[0, 0.75], [0.25, 0.36], [0.6, 0.09], [1, 0]] as const) grad.addColorStop(stop, rgba(light.main, k * a))
    ctx.fillStyle = grad
    ctx.fillRect(at.x - 26, at.y - 26, 52, 52)
    return
  }
  for (const [width, k] of [[16, 0.05], [10, 0.08], [5, 0.16], [1.4, 0.9]] as const) {
    ctx.beginPath()
    ctx.roundRect(s.x, s.y, s.w, s.h, s.r)
    ctx.lineWidth = width
    ctx.strokeStyle = rgba(width < 2 ? light.core : light.main, a * k)
    ctx.stroke()
  }
}

/** Sizes the canvas, runs `engine` while it has something to draw and releases everything afterwards */
export function useStarlightStage(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<StarlightOptions>,
  engine: Engine,
) {
  const active = ref(false)
  const calm: Calm[] = []
  let raf = 0
  let sight: (() => void) | undefined
  let last = 0
  let time = 0
  let dark = true
  let zoom = 1
  /** Decided when the dust starts to fly, until it has settled */
  let light = false
  let unwatch: (() => void) | undefined

  function size(cv: HTMLCanvasElement) {
    zoom = scaleOf(cv)
    const box = rectOf(cv, zoom)
    const dpr = densityOf(zoom, light ? 1.5 : 3)
    const w = Math.round(cv.offsetWidth * dpr)
    const h = Math.round(cv.offsetHeight * dpr)
    if (cv.width !== w || cv.height !== h) {
      cv.width = w
      cv.height = h
    }
    return box
  }

  function roomOf(cv: HTMLCanvasElement, box: DOMRect): Room {
    const [left, top, right, bottom] = openPart(box, clipsOf(cv), zoom)
    return { left, top, right, bottom }
  }

  function tick(now: number) {
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    if (light && now - last < 12) return void (raf = requestAnimationFrame(tick))
    const dt = clamp((now - last) / 1000, 0.001, 0.04)
    last = now
    time += dt
    const dpr = cv.width / Math.max(1, cv.offsetWidth)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.clearRect(0, 0, cv.width, cv.height)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
    let busy = engine.frame(ctx, dt, time)
    ctx.globalAlpha = 1
    for (const c of calm) {
      c.age += dt
      if (c.age < CALM) drawCalm(ctx, c)
    }
    keep(calm, c => c.age < CALM)
    busy ||= calm.length > 0
    if (busy) raf = requestAnimationFrame(tick)
    else stop()
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    unwatch = void unwatch?.()
    sight?.()
    sight = undefined
    calm.length = 0
    engine.clear()
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  /** Fires an effect. `origin` is in client coordinates; without one it starts at the element's centre */
  function trigger(origin?: StarlightOrigin, burst: StarlightBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    const opts = toValue(options)
    const power = clamp(burst.intensity ?? opts.intensity ?? 1, 0, 2)
    if (!power) return
    if (!raf) light = levelOf(STARLIGHT_SUPPORT) !== 'full'
    const box = size(cv)
    const rect = rectOf(el, zoom)
    if (!rect.width || !rect.height) return
    const shades = lightOf(cv.parentElement ?? el, burst.color ?? opts.color)
    dark = shades.dark
    const shape: Shape = {
      el,
      x: rect.left - box.left,
      y: rect.top - box.top,
      w: rect.width,
      h: rect.height,
      r: Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, rect.width / 2, rect.height / 2),
    }
    const from = origin && pointOf(origin, zoom)
    const at = from
      ? { x: from.x - box.left, y: from.y - box.top }
      : { x: shape.x + shape.w / 2, y: shape.y + shape.h / 2 }
    const preset = burst.preset ?? 'wish'
    const land = () => toValue(options).onLand?.(el)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      calm.length = 0
      calm.push({ shape, at, light: shades, point: preset === 'twinkle', age: 0 })
      if (preset === 'wish') land()
    }
    else engine.play({ preset, shape, room: roomOf(cv, box), light: shades, at, power, sparse: light, land })
    active.value = true
    // Out of view it ends at once; a star still in the air counts as landed
    sight ??= watchOnScreen(cv, (on) => {
      if (on) return
      engine.settle()
      stop()
    })
    if (!raf) {
      last = performance.now()
      unwatch = watchPace()
      raf = requestAnimationFrame(tick)
    }
  }

  onBeforeUnmount(stop)

  return { trigger, sweep: engine.sweep, stop, active }
}

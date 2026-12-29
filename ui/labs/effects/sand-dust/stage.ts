import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { levelOf, watchPace } from '../../../device'
import { watchOnScreen } from '../../../motion'
import { shade } from '../shades'
import { createClips, densityOf, openPart, pointOf, rectOf, scaleOf } from '../space'
import { SAND_SUPPORT } from './support'

export interface SandOptions {
  /** Any CSS colour; without one an element crumbles in its own colours and loose sand is #d6b47a */
  color?: string
  /** Amount of sand and strength of the wind, 0–2 */
  intensity?: number
}

export interface SandOrigin {
  x: number
  y: number
}

/**
 * - `dissolve`: the element crumbles into sand and blows away; it stays hidden until it is restored
 * - `restore`: the grains come back and rebuild the element
 * - `gust`: a puff of dust blows off the press point
 */
export type SandPreset = 'dissolve' | 'restore' | 'gust'

export interface SandBurst {
  preset?: SandPreset
  /** Colour for this burst only; defaults to the options' colour */
  color?: string
  /** Another element under the same canvas to act on; defaults to the composable's target */
  target?: HTMLElement
  /** Intensity for this burst only, 0–2 */
  intensity?: number
}

export interface SandEvents {
  /** Nothing of an element stands any more; its grains may still be in the air */
  crumbled?: (el: HTMLElement) => void
  /** An element is whole again */
  restored?: (el: HTMLElement) => void
}

export interface Rgb { r: number, g: number, b: number }

export interface Ink {
  dark: boolean
  /** Loose sand, readable on the current background */
  sand: Rgb
  /** Page background */
  page: Rgb
  /** Whether grains start out in the element's own colours */
  own: boolean
}

/** An element the sand acts on, in canvas px */
export interface Body {
  el: HTMLElement
  x: number
  y: number
  w: number
  h: number
  ink: Ink
  veil: Veil
  state: 'solid' | 'leaving' | 'gone' | 'returning'
  /** Hides it for good, and shows all of it again; both tell the outside */
  gone: () => void
  whole: () => void
}

export interface Frame {
  canvas: HTMLCanvasElement
  dt: number
  time: number
  /** A step on the way to this frame's picture: moves everything, draws nothing */
  blind: boolean
  w: number
  h: number
  dpr: number
  /** Coarser sand and air, for slow devices */
  light: boolean
  /** Part of the canvas that no scroll container or window edge cuts off */
  view: { l: number, t: number, r: number, b: number }
}

export interface Pour {
  body: Body
  level: number
  /** Px from the element down to the ground */
  fall: number
}

export interface Act { x: number, y: number, power: number, light: boolean }

export interface Engine {
  dissolve: (body: Body, act: Act) => void
  restore: (body: Body, act: Act) => void
  gust: (body: Body, act: Act) => void
  /** Steps and draws one frame and says whether anything is still alive */
  draw: (f: Frame, pour?: Pour) => boolean
  /** Brings every element to the end of its way at once; a pile stays */
  finish: () => void
  clear: () => void
}

export const SAND = '#d6b47a'
/** Px the pour falls by default */
export const FALL = 74
/** Longest step in seconds the sand stays steady at, and how many a slow frame may take */
const STEP = 0.034
const STEPS = 3
/** Shortest time in ms between two pictures of the lighter version, and that while sand only trickles */
const LIGHT_GAP = 12
const CALM_GAP = 28

export const rand = (a: number, b: number) => a + Math.random() * (b - a)
export const clamp01 = (x: number) => x < 0 ? 0 : x > 1 ? 1 : x
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })

const HASH = new Float32Array(1024)
for (let i = 0; i < 1024; i++) {
  const v = Math.sin(i * 113.3 + 2.7) * 31415.9265
  HASH[i] = v - Math.floor(v)
}

/** Smooth 2D value noise, -1 to 1 */
export function noise(x: number, y: number) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const fx = x - xi
  const fy = y - yi
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const a = HASH[(xi + yi * 61) & 1023]!
  const b = HASH[(xi + 1 + yi * 61) & 1023]!
  const c = HASH[(xi + (yi + 1) * 61) & 1023]!
  const d = HASH[(xi + 1 + (yi + 1) * 61) & 1023]!
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1
}

/** `noise(x0 + i * dx, y)` for the first `n` places of `out`: neighbours on a row share most of the work */
export function noiseRow(out: Float32Array, n: number, x0: number, dx: number, y: number) {
  const yi = Math.floor(y)
  const fy = y - yi
  const v = fy * fy * (3 - 2 * fy)
  let xi = NaN
  let from = 0
  let to = 0
  for (let i = 0; i < n; i++) {
    const x = x0 + i * dx
    const cell = Math.floor(x)
    if (cell !== xi) {
      xi = cell
      const a = HASH[(xi + yi * 61) & 1023]!
      const b = HASH[(xi + 1 + yi * 61) & 1023]!
      from = a + (HASH[(xi + (yi + 1) * 61) & 1023]! - a) * v
      to = b + (HASH[(xi + 1 + (yi + 1) * 61) & 1023]! - b) * v
    }
    const fx = x - xi
    out[i] = (from + (to - from) * fx * fx * (3 - 2 * fx)) * 2 - 1
  }
}

let paint: CanvasRenderingContext2D | null | undefined

/** Resolves CSS colours (vars, oklch, …) to RGB by painting them */
function resolve(host: Element, ...colours: string[]): (Rgb | undefined)[] {
  const probes = colours.map((css) => {
    const probe = document.createElement('span')
    probe.style.color = css
    return probe
  })
  const box = document.createElement('span')
  box.style.display = 'none'
  box.append(...probes)
  host.appendChild(box)
  const computed = probes.map(p => p.style.color && getComputedStyle(p).color)
  box.remove()
  const c = paint ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  return computed.map((colour) => {
    if (!c || !colour) return undefined
    c.clearRect(0, 0, 1, 1)
    c.fillStyle = colour
    c.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data
    return a ? { r: r!, g: g!, b: b! } : undefined
  })
}

function mixInk(host: Element, css?: string): Ink {
  const [bg, own] = resolve(host, 'var(--ui-bg)', css ?? SAND)
  const dark = bg ? 0.2126 * bg.r + 0.7152 * bg.g + 0.0722 * bg.b < 128 : matchMedia('(prefers-color-scheme: dark)').matches
  const base = own ?? { r: 214, g: 180, b: 122 }
  const [r, g, b] = shade([base.r, base.g, base.b], l => l * 0.88, c => c * 1.2, -5)
  const sand = dark ? base : { r, g, b }
  return { dark, sand, page: bg ?? (dark ? { r: 10, g: 10, b: 10 } : { r: 255, g: 255, b: 255 }), own: !css }
}

/** Clips or hides an element through one paused animation, so its own styles stay as they are */
class Veil {
  private anim?: Animation
  private hidden = false

  constructor(private el: HTMLElement) {}

  /** The animation stands still at its end, so the browser reads one keyframe */
  private set(frame: Keyframe) {
    this.hidden = 'visibility' in frame
    if (this.anim) return (this.anim.effect as KeyframeEffect).setKeyframes([frame])
    this.anim = this.el.animate([frame], { duration: 1, fill: 'both' })
    this.anim.pause()
    this.anim.currentTime = 1
  }

  /** Shows only the part inside an SVG path, in the element's own px */
  clip(path: string) {
    this.set({ clipPath: path ? `path("${path}")` : 'inset(50%)' })
  }

  /** Whether it was not hidden yet */
  hide() {
    if (this.hidden) return false
    this.set({ visibility: 'hidden' })
    return true
  }

  show() {
    this.anim?.cancel()
    this.anim = undefined
    this.hidden = false
  }
}

const pictures = new Map<string, HTMLImageElement>()

function picture(src: string) {
  let img = pictures.get(src)
  if (!img) {
    if (pictures.size > 60) pictures.clear()
    img = new Image()
    img.src = src
    pictures.set(src, img)
  }
  return img.complete && img.naturalWidth ? img : undefined
}

function svgSource(svg: SVGSVGElement, style: CSSStyleDeclaration, w: number, h: number) {
  const copy = svg.cloneNode(true) as SVGSVGElement
  const from = svg.querySelectorAll('*')
  copy.querySelectorAll('*').forEach((node, i) => {
    const s = getComputedStyle(from[i]!)
    node.setAttribute('stroke-width', s.strokeWidth)
  })
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  copy.setAttribute('width', `${w}`)
  copy.setAttribute('height', `${h}`)
  copy.setAttribute('style', `color:${style.color}`)
  copy.removeAttribute('class')
  return `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`
}

/** Icons turn into images asynchronously, so this asks for them ahead of the first snapshot */
export function prime(el: HTMLElement) {
  const zoom = scaleOf(el)
  for (const svg of el.querySelectorAll('svg')) {
    const box = rectOf(svg, zoom)
    if (box.width) picture(svgSource(svg, getComputedStyle(svg), box.width, box.height))
  }
}

function usable(img: CanvasImageSource) {
  const probe = document.createElement('canvas')
  probe.width = probe.height = 1
  const c = probe.getContext('2d', { willReadFrequently: true })!
  try {
    c.drawImage(img, 0, 0, 1, 1)
    c.getImageData(0, 0, 1, 1)
    return true
  }
  catch {
    return false
  }
}

/** Redraws an element from its boxes, borders, text and icons: close enough to crumble it in its own look */
export function snapshot(el: HTMLElement, scale: number): HTMLCanvasElement {
  const zoom = scaleOf(el)
  const home = rectOf(el, zoom)
  const cv = document.createElement('canvas')
  cv.width = Math.max(1, Math.round(home.width * scale))
  cv.height = Math.max(1, Math.round(home.height * scale))
  const ctx = cv.getContext('2d', { willReadFrequently: true })!
  ctx.scale(cv.width / home.width, cv.height / home.height)
  ctx.translate(-home.left, -home.top)
  // A hidden element is one of ours on its way back
  const veiled = getComputedStyle(el).visibility === 'hidden'
  const range = document.createRange()

  const box = (r: DOMRect, radius: number, inset = 0) => {
    ctx.beginPath()
    ctx.roundRect(r.left + inset, r.top + inset, Math.max(0, r.width - inset * 2), Math.max(0, r.height - inset * 2), Math.max(0, radius - inset))
  }

  function text(node: Text, style: CSSStyleDeclaration) {
    const value = node.data
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    ctx.fillStyle = style.color
    ctx.textBaseline = 'alphabetic'
    if ('letterSpacing' in ctx) ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing
    const rise = ctx.measureText('x').fontBoundingBoxAscent
    for (const word of value.matchAll(/\S+/g)) {
      range.setStart(node, word.index)
      range.setEnd(node, word.index + word[0].length)
      const r = rectOf(range, zoom)
      if (!r.width) continue
      const shown = style.textTransform === 'uppercase' ? word[0].toUpperCase() : word[0]
      ctx.fillText(shown, r.left, r.top + rise)
    }
  }

  function walk(node: Element, alpha: number) {
    const style = getComputedStyle(node)
    if (style.display === 'none' || (!veiled && style.visibility === 'hidden')) return
    const r = rectOf(node, zoom)
    const a = alpha * Number(style.opacity)
    if (a < 0.02 || (r.width <= 1 && r.height <= 1 && style.position === 'absolute')) return
    ctx.globalAlpha = a
    if (node instanceof SVGSVGElement) {
      const img = picture(svgSource(node, style, r.width, r.height))
      if (img) ctx.drawImage(img, r.left, r.top, r.width, r.height)
      return
    }
    const radius = Math.min(parseFloat(style.borderTopLeftRadius) || 0, r.width / 2, r.height / 2)
    ctx.fillStyle = style.backgroundColor
    box(r, radius)
    ctx.fill()
    const edge = parseFloat(style.borderTopWidth)
    if (edge && style.borderTopStyle !== 'none') {
      ctx.strokeStyle = style.borderTopColor
      ctx.lineWidth = edge
      box(r, radius, edge / 2)
      ctx.stroke()
    }
    // Tailwind rings are box shadows without blur
    for (const [, color, spread, inset] of style.boxShadow.matchAll(/((?:[a-z-]+\([^)]*\)|#\w+)) 0px 0px 0px (\d*\.?\d+)px( inset)?/g)) {
      const width = parseFloat(spread!)
      if (!width) continue
      ctx.strokeStyle = color!
      ctx.lineWidth = width
      box(r, radius, inset ? width / 2 : -width / 2)
      ctx.stroke()
    }
    if (node instanceof HTMLImageElement || node instanceof HTMLCanvasElement) {
      if (r.width && usable(node)) {
        ctx.save()
        box(r, radius)
        ctx.clip()
        ctx.drawImage(node, r.left, r.top, r.width, r.height)
        ctx.restore()
      }
      return
    }
    // What a box cuts off, like the end of a long line, is not there to crumble
    const cut = style.overflowX !== 'visible'
    if (cut) {
      ctx.save()
      box(r, radius)
      ctx.clip()
    }
    for (const child of node.childNodes) {
      if (child instanceof Text) {
        ctx.globalAlpha = a
        if (child.data.trim()) text(child, style)
      }
      else if (child instanceof Element) walk(child, a)
    }
    if (cut) ctx.restore()
  }

  if (home.width && home.height) walk(el, 1)
  return cv
}

/**
 * Everything around the drawing: canvas, loop, colours, hiding and showing the element, and the calm
 * version for reduced motion, which is plain CSS. The engine only moves and draws the sand.
 */
export function useSandStage(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<SandOptions>,
  engine: Engine,
  events: SandEvents = {},
) {
  const active = ref(false)
  const bodies = new Map<HTMLElement, Body>()
  /** The fades of reduced motion, one per element, and glows */
  const fades = new Map<HTMLElement, Animation>()
  const glows = new Set<Animation>()
  let pour: Pour & { css?: string, goal: number } | undefined
  let still: Animation | undefined
  let raf = 0
  let last = 0
  let time = 0
  let zoom = 1
  let seen = true
  let light = false
  let paced: (() => void) | undefined
  /** Until when a puff may still be in the air */
  let puffed = 0
  let sight: (() => void) | undefined
  const clips = createClips()
  let themes: MutationObserver | undefined

  /** No sand but plain CSS: by preference, or because there is nothing to draw on */
  const plain = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !canvas.value?.getContext('2d')

  function measure(b: Body, host: DOMRect) {
    const r = rectOf(b.el, zoom)
    b.x = r.left - host.left
    b.y = r.top - host.top
    b.w = r.width
    b.h = r.height
  }

  function bodyFor(cv: HTMLCanvasElement, el: HTMLElement, css?: string): Body {
    let b = bodies.get(el)
    const ink = mixInk(cv.parentElement ?? el, css)
    if (!b) {
      const veil = new Veil(el)
      const gone = () => void (veil.hide() && events.crumbled?.(el))
      const whole = () => {
        veil.show()
        b!.state = 'solid'
        events.restored?.(el)
      }
      bodies.set(el, b = { el, x: 0, y: 0, w: 0, h: 0, ink, veil, state: 'solid', gone, whole })
    }
    b.ink = ink
    zoom = scaleOf(cv)
    measure(b, rectOf(cv, zoom))
    return b
  }

  function viewOf(cv: HTMLCanvasElement, host: DOMRect) {
    const [l, t, r, b] = openPart(host, clips.of(cv), zoom)
    return { l, t, r, b }
  }

  /** Nothing but a trickle, or nothing at all */
  const calm = () => performance.now() > puffed && [...bodies.values()].every(b => b.state === 'solid' || b.state === 'gone')

  /** Grains and pixels change size with the level, so it only changes while no element is on its way */
  function pick() {
    if (calm()) light = levelOf(SAND_SUPPORT) === 'lighter'
  }

  function unpace() {
    paced?.()
    paced = undefined
  }

  function tick(now: number) {
    raf = 0
    const cv = canvas.value
    if (!cv) return stop()
    if (light && now - last < (calm() ? CALM_GAP : LIGHT_GAP)) return void (raf = requestAnimationFrame(tick))
    if (pour) pick()
    const passed = Math.min(STEP * STEPS, Math.max(0.001, (now - last) / 1000))
    last = now
    zoom = scaleOf(cv)
    const host = rectOf(cv, zoom)
    const dpr = densityOf(zoom, light ? 1.25 : 2)
    const cw = Math.round(host.width * dpr)
    const ch = Math.round(host.height * dpr)
    // Nothing to draw on while a parent is hidden
    if (!cw || !ch) return void (raf = requestAnimationFrame(tick))
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw
      cv.height = ch
    }
    for (const b of bodies.values()) measure(b, host)
    const steps = Math.ceil(passed / STEP)
    const dt = passed / steps
    const view = viewOf(cv, host)
    let alive = false
    try {
      for (let i = 1; i <= steps; i++) {
        time += dt
        if (pour) {
          pour.level += (pour.goal - pour.level) * (1 - Math.exp(-dt * 5))
          if (Math.abs(pour.goal - pour.level) < 0.004) pour.level = pour.goal
        }
        alive = engine.draw({ canvas: cv, dt, time, blind: i < steps, w: host.width, h: host.height, dpr, light, view }, pour)
      }
    }
    catch {
      // Whatever goes wrong with the drawing, elements end up hidden or whole
      pour = undefined
      for (const b of bodies.values()) {
        if (b.state === 'leaving') calmly(b, 'dissolve')
        else if (b.state === 'returning') calmly(b, 'restore')
      }
    }
    if (pour && !pour.goal && !pour.level && !alive) pour = undefined
    if (alive || pour) raf = requestAnimationFrame(tick)
    else rest()
  }

  function run() {
    active.value = true
    if (!themes) {
      themes = new MutationObserver(() => {
        const host = canvas.value?.parentElement
        if (host && pour) pour.body.ink = mixInk(host, pour.css)
      })
      themes.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
    }
    if (canvas.value) sight ??= watchOnScreen(canvas.value, look)
    if (!seen) return leave()
    paced ??= watchPace()
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }

  function look(on: boolean) {
    seen = on
    if (on) run()
    else leave()
  }

  /** Out of view elements are gone or whole at once; a pour waits and goes on later */
  function leave() {
    engine.finish()
    if (!pour?.goal) {
      pour = undefined
      return rest()
    }
    unpace()
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  /** Lets go of the canvas and the loop; elements that dissolved stay hidden */
  function rest() {
    unpace()
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    sight?.()
    sight = undefined
    seen = true
    themes?.disconnect()
    themes = undefined
    engine.clear()
    clips.reset()
    for (const [el, b] of bodies) if (b.state === 'solid') bodies.delete(el)
    active.value = fades.size + glows.size > 0
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  function stop() {
    pour = undefined
    still?.cancel()
    still = undefined
    for (const a of [...fades.values(), ...glows]) a.cancel()
    fades.clear()
    glows.clear()
    rest()
    for (const b of bodies.values()) b.veil.show()
    bodies.clear()
  }

  const css = (c: Rgb, a: number) => `rgb(${c.r} ${c.g} ${c.b} / ${a})`

  function calmly(b: Body, preset: SandPreset) {
    const { el } = b
    const settle = () => {
      if (b.state === 'solid' && !fades.has(el)) bodies.delete(el)
      if (!raf && !fades.size && !glows.size) active.value = false
    }
    active.value = true
    if (preset === 'gust') {
      const glow = el.animate([{ boxShadow: `0 0 0 1px ${css(b.ink.sand, 0.8)}, 0 0 22px ${css(b.ink.sand, 0.45)}` }, { boxShadow: `0 0 0 1px ${css(b.ink.sand, 0)}, 0 0 22px ${css(b.ink.sand, 0)}` }], { duration: 700, easing: 'ease-out', composite: 'add' })
      glows.add(glow)
      glow.onfinish = () => {
        glows.delete(glow)
        settle()
      }
      return
    }
    const away = preset === 'dissolve'
    b.state = away ? 'gone' : 'solid'
    b.veil.show()
    // A fade that is turned round halfway goes on from there
    const running = fades.get(el)
    const from = running ? Number(getComputedStyle(el).opacity) : away ? 1 : 0
    running?.cancel()
    const fade = el.animate([{ opacity: from }, { opacity: away ? 0 : 1 }], { duration: 320, easing: 'ease-out' })
    fades.set(el, fade)
    fade.onfinish = () => {
      fades.delete(el)
      if (away) b.gone()
      else b.whole()
      settle()
    }
  }

  /** Fires an effect. `origin` is in client coordinates; without one it starts at the element's centre. */
  function trigger(origin?: SandOrigin, burst: SandBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    const opts = toValue(options)
    const power = Math.max(0, Math.min(2, burst.intensity ?? opts.intensity ?? 1))
    const preset = burst.preset ?? 'dissolve'
    const state = bodies.get(el)?.state ?? 'solid'
    const away = state === 'gone' || state === 'leaving'
    if (preset === 'dissolve' ? away : preset === 'restore' ? !away : !power || state === 'gone') {
      // Nothing to do, but whoever waits for it hears that it is so
      if (fades.has(el)) return
      if (preset === 'dissolve' && state === 'gone') events.crumbled?.(el)
      if (preset === 'restore' && state === 'solid') events.restored?.(el)
      return
    }
    const b = bodyFor(cv, el, burst.color ?? opts.color)
    if (plain()) return calmly(b, preset)
    pick()
    const host = rectOf(cv, zoom)
    const from = origin && pointOf(origin, zoom)
    const act = {
      x: from ? Math.max(0, Math.min(b.w, from.x - host.left - b.x)) : b.w / 2,
      y: from ? Math.max(0, Math.min(b.h, from.y - host.top - b.y)) : b.h / 2,
      power: 0.4 + power * 0.6,
      light,
    }
    try {
      engine[preset](b, act)
    }
    catch {
      // The element can't be read into grains, e.g. because of a picture from another site
      return calmly(b, preset)
    }
    if (preset === 'gust') puffed = performance.now() + 1600
    else b.state = preset === 'dissolve' ? 'leaving' : 'returning'
    run()
  }

  /**
   * Keeps sand trickling at the element: 0 lets it run out, 1 pours hardest. `fall` is how far down the ground
   * lies, in px. Reduced motion keeps a still glow.
   */
  function setPour(level: number, opts: Pick<SandBurst, 'color' | 'target'> & { fall?: number } = {}) {
    const cv = canvas.value
    const el = opts.target ?? target()
    if (typeof window === 'undefined') return
    still?.cancel()
    still = undefined
    if (!cv || !el || level <= 0) {
      if (pour) pour.goal = 0
      if (!seen) leave()
      return
    }
    const color = opts.color ?? toValue(options).color
    if (plain()) {
      const { sand } = mixInk(cv.parentElement ?? el, color)
      const glow = { boxShadow: `0 ${6 + 6 * level}px ${14 + 10 * level}px -6px ${css(sand, 0.25 + 0.4 * level)}` }
      still = el.animate([glow, glow], { duration: 1, fill: 'both', composite: 'add' })
      still.pause()
      return
    }
    const body = bodyFor(cv, el, color)
    pick()
    const next = { body, css: color, goal: clamp01(level), fall: Math.max(0, opts.fall ?? FALL) }
    if (pour) Object.assign(pour, next)
    else pour = { ...next, level: 0 }
    run()
  }

  onBeforeUnmount(stop)

  return { trigger, setPour, stop, active }
}

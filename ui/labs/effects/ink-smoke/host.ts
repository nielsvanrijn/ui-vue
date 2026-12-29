import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { watchOnScreen } from '../../../motion'
import { createClips, densityOf, openPart, pointOf, rectOf, scaleOf } from '../space'
import type { Grade } from './support'

export interface InkOptions {
  /** Any CSS colour; `currentcolor` (the text colour) by default */
  color?: string
  /** Amount of ink, 0–2 */
  intensity?: number
}

export interface InkOrigin {
  x: number
  y: number
}

/**
 * - `drop`: a drop of ink lands on the origin and unfolds
 * - `swirl`: smoke wraps round the outline and curls away
 * - `vanish`: the element dissolves from the origin outwards and stays gone until the next trigger or `end()`
 */
export type InkPreset = 'drop' | 'swirl' | 'vanish'

export interface InkBurst {
  preset?: InkPreset
  /** Colour for this burst only; defaults to the options' colour */
  color?: string
  /** Another element under the same canvas to act on; defaults to the composable's target */
  target?: HTMLElement
  /** Intensity for this burst only, 0–2 */
  intensity?: number
}

export interface Rgb { r: number, g: number, b: number }

/** An element with its outline in canvas px and what is asked of it */
export interface Subject {
  el: HTMLElement
  css: string
  ink: Rgb
  dark: boolean
  x: number
  y: number
  w: number
  h: number
  r: number
  perimeter: number
  /** Eased drift level */
  drift: number
  driftGoal: number
  /** Halo for reduced motion, 0–1 */
  calm: number
  reduced: boolean
  veil?: Veil
}

/** The dissolving of one element; it outlives the drawing, as the element stays hidden */
export interface Veil {
  /** Origin in the element's own px */
  x: number
  y: number
  w: number
  h: number
  seed: number
  /** How far it has dissolved, 0–1 */
  p: number
  dir: 1 | -1
  anim?: Animation
  /** When its mask was last drawn */
  at?: number
}

export interface Burst {
  preset: InkPreset
  /** Origin in canvas px */
  x: number
  y: number
  power: number
  seed: number
}

export interface Frame {
  ctx: CanvasRenderingContext2D
  dt: number
  time: number
  w: number
  h: number
  /** Part of the canvas that no clipping parent or window side cuts off: left, top, right, bottom */
  view: [number, number, number, number]
}

export interface Engine {
  /** False while the engine is still getting itself ready; everything waits for that */
  ready: () => boolean
  /** How sharp the picture is, and the least ms between two pictures and between two masks */
  tune: () => { grade: Grade, gap: number, veil: number }
  /** Seconds the element takes to dissolve */
  dissolve: number
  /** Mask that leaves what is still there of the element at `v.p` */
  mask: (v: Veil) => string
  begin: (s: Subject, b: Burst) => void
  /** Draws one frame and says whether any ink is left */
  draw: (f: Frame, subjects: Subject[]) => boolean
  clear: () => void
  dispose?: () => void
}

export const TAU = Math.PI * 2
const RETURN = 0.6

export const rand = (a: number, b: number) => a + Math.random() * (b - a)
export const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t })
export const rgba = (c: Rgb, a: number) => `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${clamp(a).toFixed(3)})`

/** Signed distance to an element's outline, negative inside */
export function distance(s: Subject, x: number, y: number) {
  const qx = Math.abs(x - s.x - s.w / 2) - s.w / 2 + s.r
  const qy = Math.abs(y - s.y - s.h / 2) - s.h / 2 + s.r
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - s.r
}

/** Point and outward normal at arc length `d` on the outline in canvas px, clockwise from the top left */
export function edgeAt(s: Subject, d: number, out: { x: number, y: number, nx: number, ny: number }) {
  const { w, h, r } = s
  const arc = Math.PI / 2 * r
  const a = w - 2 * r
  const b = h - 2 * r
  const half = s.perimeter / 2
  d = ((d % s.perimeter) + s.perimeter) % s.perimeter
  // The second half is the first one turned by 180°
  const sign = d >= half ? -1 : 1
  if (sign < 0) d -= half
  let x = w / 2
  let y = -h / 2
  let nx = 0
  let ny = -1
  if (d <= a) x = d - a / 2
  else if (d > a + arc && d <= a + arc + b) {
    y = d - a - arc - b / 2
    nx = 1
    ny = 0
  }
  else {
    const top = d <= a + arc
    const t = (top ? -Math.PI / 2 : 0) + (r ? (d - a - (top ? 0 : arc + b)) / r : 0)
    nx = Math.cos(t)
    ny = Math.sin(t)
    x = a / 2 + nx * r
    y = (top ? -b / 2 : b / 2) + ny * r
  }
  out.x = s.x + w / 2 + x * sign
  out.y = s.y + h / 2 + y * sign
  out.nx = nx * sign
  out.ny = ny * sign
}

const probePoint = { x: 0, y: 0, nx: 0, ny: 0 }

/** Arc length of the outline point nearest to a canvas position */
export function nearestEdge(s: Subject, x: number, y: number) {
  let best = 0
  let dist = Infinity
  for (let i = 0; i < 128; i++) {
    const d = i / 128 * s.perimeter
    edgeAt(s, d, probePoint)
    const q = (probePoint.x - x) ** 2 + (probePoint.y - y) ** 2
    if (q < dist) {
      dist = q
      best = d
    }
  }
  return best
}

/** Resolves any CSS colour (vars, oklch, …) to RGB by painting it */
function resolve(host: Element, css: string): Rgb | undefined {
  const probe = document.createElement('span')
  probe.style.color = css
  probe.style.display = 'none'
  host.appendChild(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!c || !computed) return undefined
  c.fillStyle = computed
  c.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data
  return a ? { r: r!, g: g!, b: b! } : undefined
}

/** Chrome before 120 only knows the prefixed mask, which an animation can't set */
function oldMask(el: HTMLElement, image: string) {
  if (CSS.supports('mask-image', 'none')) return
  el.style.webkitMaskImage = image
  el.style.webkitMaskComposite = image && 'source-in'
}

function isDark(host: Element) {
  const bg = getComputedStyle(host).getPropertyValue('--ui-bg').trim() ? resolve(host, 'var(--ui-bg)') : undefined
  return bg ? 0.2126 * bg.r + 0.7152 * bg.g + 0.0722 * bg.b < 128 : matchMedia('(prefers-color-scheme: dark)').matches
}

/**
 * Everything around the drawing: canvas, loop, colours, hiding and returning the element, and the still
 * halo for reduced motion. The engine only draws the ink.
 */
export function useInkHost(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<InkOptions>,
  engine: Engine,
) {
  const active = ref(false)
  const subjects: Subject[] = []
  const veils = new Map<HTMLElement, Veil>()
  let wish: { el: HTMLElement, css: string, level: number } | undefined
  let raf = 0
  let last = 0
  let time = rand(0, 100)
  const clips = createClips()
  let zoom = 1
  let themes: MutationObserver | undefined
  let sizes: ResizeObserver | undefined
  let sight: (() => void) | undefined
  let seen = true

  function measure(s: Subject, host: DOMRect) {
    const rect = rectOf(s.el, zoom)
    s.x = rect.left - host.left
    s.y = rect.top - host.top
    if (s.w === rect.width && s.h === rect.height) return
    s.w = rect.width
    s.h = rect.height
    s.r = Math.min(parseFloat(getComputedStyle(s.el).borderTopLeftRadius) || 0, s.w / 2, s.h / 2)
    s.perimeter = 2 * (s.w + s.h - 4 * s.r) + TAU * s.r
  }

  function colour(s: Subject, host: Element) {
    s.dark = isDark(host)
    s.ink = resolve(host, s.css) ?? (s.dark ? { r: 237, g: 237, b: 237 } : { r: 10, g: 10, b: 10 })
  }

  function subjectFor(cv: HTMLCanvasElement, el: HTMLElement, css: string): Subject {
    let s = subjects.find(o => o.el === el && o.css === css)
    if (!s) {
      s = { el, css, ink: { r: 0, g: 0, b: 0 }, dark: false, x: 0, y: 0, w: 0, h: 0, r: 0, perimeter: 0, drift: 0, driftGoal: 0, calm: 0, reduced: false }
      colour(s, cv.parentElement ?? el)
      subjects.push(s)
    }
    s.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    s.veil = veils.get(el)
    zoom = scaleOf(cv)
    measure(s, rectOf(cv, zoom))
    return s
  }

  /** Shows what is left of the element, through an animation so its own styles stay as they are */
  function showVeil(s: Subject, v: Veil) {
    let frame: Keyframe
    let mask = ''
    if (v.p >= 1) frame = { opacity: 0, visibility: 'hidden' }
    else if (v.dir < 0 || s.reduced) frame = { opacity: 1 - v.p, filter: s.reduced ? 'none' : `blur(${(v.p * 7).toFixed(2)}px)` }
    else {
      mask = engine.mask(v)
      frame = { maskImage: mask, maskComposite: 'intersect' }
    }
    oldMask(s.el, mask)
    const { anim } = v
    v.anim = s.el.animate([frame, frame], { duration: 1, fill: 'both' })
    v.anim.pause()
    anim?.cancel()
  }

  /** Advances the dissolving; false once the element is fully gone or fully back */
  function stepVeil(s: Subject, v: Veil, dt: number, gap = 0) {
    const from = v.p
    v.p = clamp(v.p + v.dir * dt / (s.reduced ? 0.3 : v.dir > 0 ? engine.dissolve : RETURN))
    if (v.dir < 0 && v.p === 0) {
      v.anim?.cancel()
      veils.delete(s.el)
      s.veil = undefined
      return false
    }
    if (v.p !== from && (v.p === 1 || !gap || last - (v.at ?? 0) >= gap)) {
      v.at = last
      showVeil(s, v)
    }
    return v.p < 1
  }

  function halo(ctx: CanvasRenderingContext2D, s: Subject, level: number) {
    ctx.globalCompositeOperation = 'source-over'
    for (const [width, alpha] of [[26, 0.03], [18, 0.04], [11, 0.06], [5, 0.1], [1.5, 0.35]] as const) {
      ctx.beginPath()
      ctx.roundRect(s.x, s.y, s.w, s.h, s.r)
      ctx.lineWidth = width
      ctx.strokeStyle = rgba(s.ink, alpha * level)
      ctx.stroke()
    }
  }

  function tick(now: number) {
    raf = 0
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    if (!seen) return settle()
    if (subjects.some(s => !s.reduced) && !engine.ready()) {
      last = now
      raf = requestAnimationFrame(tick)
      return
    }
    const { grade, gap, veil } = engine.tune()
    if (gap && now - last < gap) {
      raf = requestAnimationFrame(tick)
      return
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000))
    last = now
    time += dt
    zoom = scaleOf(cv)
    const host = rectOf(cv, zoom)
    // The ink is soft, but the line of a still halo is not
    const dpr = subjects.some(s => s.reduced) ? densityOf(zoom) : Math.min(densityOf(zoom), grade.density, Math.sqrt(grade.area / (host.width * host.height || 1)))
    const cw = Math.round(host.width * dpr)
    const ch = Math.round(host.height * dpr)
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw
      cv.height = ch
    }
    let busy = false
    let held = false
    for (const s of subjects) {
      measure(s, host)
      if (s.veil && stepVeil(s, s.veil, dt, veil)) busy = true
      const goal = s.veil && s.veil.dir > 0 ? 0 : s.driftGoal
      s.drift += (goal - s.drift) * (1 - Math.exp(-dt * 3))
      if (Math.abs(goal - s.drift) < 0.004) s.drift = goal
      s.calm = Math.max(0, s.calm - dt / 0.8)
      if (s.drift && s.reduced) held = true
      // A still halo needs no loop
      if (s.calm || s.drift !== goal || (s.drift && !s.reduced)) busy = true
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, cw, ch)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    for (const s of subjects) if (s.reduced) halo(ctx, s, Math.max(smooth(0, 1, s.calm), s.drift * 0.7))
    if (engine.draw({ ctx, dt, time, w: host.width, h: host.height, view: openPart(host, clips.of(cv), zoom) }, subjects)) busy = true
    if (busy) raf = requestAnimationFrame(tick)
    else if (!held) stop()
  }

  /** Ends everything at once: elements are gone or back, and only a drift stays. Also for out of sight, where nothing is drawn */
  function settle() {
    for (const s of subjects) {
      if (s.veil) stepVeil(s, s.veil, Infinity)
      s.drift = s.veil ? 0 : s.driftGoal
      s.calm = 0
    }
    engine.clear()
    if (!subjects.some(s => s.drift)) stop()
  }

  function run() {
    active.value = true
    if (!themes) {
      clips.reset()
      // A theme switch recolours a drift that is already there
      themes = new MutationObserver(() => {
        const host = canvas.value?.parentElement
        if (!host) return
        for (const s of subjects) colour(s, host)
        run()
      })
      themes.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
      sizes = new ResizeObserver(() => active.value && run())
      if (canvas.value) {
        sizes.observe(canvas.value)
        sight = watchOnScreen(canvas.value, (on) => {
          seen = on
          if (on) run()
        })
      }
    }
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }

  /** Stops drawing; a vanished element stays hidden */
  function stop() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    themes?.disconnect()
    sizes?.disconnect()
    sight?.()
    themes = sizes = sight = undefined
    seen = true
    subjects.length = 0
    engine.clear()
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  function applyDrift() {
    const cv = canvas.value
    for (const s of subjects) s.driftGoal = 0
    if (cv && wish?.level && !(veils.get(wish.el)?.dir === 1)) subjectFor(cv, wish.el, wish.css).driftGoal = wish.level
    if (subjects.length) run()
  }

  /** Brings one vanished element back; without an argument the composable's target */
  function end(el = target()) {
    const v = el && veils.get(el)
    const cv = canvas.value
    if (!v || !cv || v.dir < 0) return false
    v.dir = -1
    subjectFor(cv, el, toValue(options).color ?? 'currentcolor')
    applyDrift()
    run()
    return true
  }

  /**
   * Fires an effect. `origin` is in client coordinates; without one it starts from the element's centre.
   * On a vanished element any trigger brings it back first, and `vanish` does only that.
   */
  function trigger(origin?: InkOrigin, burst: InkBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (typeof window === 'undefined' || !cv || !el) return
    const opts = toValue(options)
    const power = clamp(burst.intensity ?? opts.intensity ?? 1, 0, 2)
    let preset = burst.preset ?? 'drop'
    const v = veils.get(el)
    // A second press while the element is still dissolving should not undo it
    if (v && v.dir > 0 && v.p < 1 && preset === 'vanish') return
    const returned = end(el)
    const s = subjectFor(cv, el, burst.color ?? opts.color ?? 'currentcolor')
    const host = rectOf(cv, zoom)
    const from = origin && pointOf(origin, zoom)
    const b: Burst = {
      preset,
      x: clamp(from ? from.x - host.left : Infinity, s.x, s.x + s.w),
      y: clamp(from ? from.y - host.top : Infinity, s.y, s.y + s.h),
      power,
      seed: Math.random() * 100,
    }
    if (!origin) {
      b.x = s.x + s.w / 2
      b.y = s.y + s.h / 2
    }
    if (returned && preset === 'vanish') {
      // It comes back out of a last thin curl of smoke
      preset = b.preset = 'swirl'
      b.power *= 0.4
    }
    if (preset === 'vanish') {
      s.veil = { x: b.x - s.x, y: b.y - s.y, w: s.w, h: s.h, seed: b.seed, p: 0, dir: 1 }
      veils.get(el)?.anim?.cancel()
      veils.set(el, s.veil)
    }
    else if (s.reduced) s.calm = 1
    if (!s.reduced && power) engine.begin(s, b)
    run()
  }

  /** Holds a slow wisp of smoke on the element: 0 lets it die away, 1 is the densest. Reduced motion keeps a still halo. */
  function setDrift(level: number, opts: Pick<InkBurst, 'color' | 'target'> = {}) {
    const el = opts.target ?? target()
    if (typeof window === 'undefined' || !el) return
    wish = { el, css: opts.color ?? toValue(options).color ?? 'currentcolor', level: clamp(level) }
    applyDrift()
  }

  onBeforeUnmount(() => {
    stop()
    engine.dispose?.()
    for (const [el, v] of veils) {
      v.anim?.cancel()
      oldMask(el, '')
    }
    veils.clear()
  })

  return { trigger, setDrift, end, stop: settle, active }
}

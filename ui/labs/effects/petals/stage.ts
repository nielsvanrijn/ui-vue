import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { levelOf, watchPace } from '../../../device'
import { shade } from '../shades'
import { createClips, densityOf, openPart, pointOf, rectOf, scaleOf } from '../space'
import { PETALS_SUPPORT } from './support'

export interface PetalsOptions {
  /** Any CSS colour, `var(--ui-primary)` included */
  color?: string
  /** Amount of flowers, 0–2 */
  intensity?: number
  /** Whether a bloom stays open until it is scattered or released */
  hold?: boolean
}

export interface PetalsOrigin {
  x: number
  y: number
}

/**
 * - `bloom`: flowers open round the outline from the origin, stay a while and close, or stay with `hold`
 * - `scatter`: a gust takes them apart and carries them off; a bare element flowers in a hurry first
 * - `settle`: a few come down and rest on the top edge
 */
export type PetalsPreset = 'bloom' | 'scatter' | 'settle'

export interface PetalsBurst {
  preset?: PetalsPreset
  /** Colour for this burst only; defaults to the options' colour */
  color?: string
  /** Another element under the same canvas to act on; defaults to the composable's target */
  target?: HTMLElement
  /** Intensity for this burst only, 0–2 */
  intensity?: number
  /** Keeps this bloom open until it is scattered or released; defaults to the options' hold */
  hold?: boolean
}

export interface Rgb { r: number, g: number, b: number }
export interface Ink { css: string, dark: boolean, pale: Rgb, base: Rgb, deep: Rgb }
export interface Point { x: number, y: number }

/** The element the flowers grow on. Positions are in canvas px. */
export interface Bed {
  el: HTMLElement
  ink: Ink
  /** Centre and size of the element, its corner radius and outline length */
  x: number
  y: number
  w: number
  h: number
  r: number
  round: number
  /** Scale of the details: 1 on a card, about half on a switch */
  k: number
  /** Where a bloom starts, from the element's centre */
  from: Point
  power: number
  held: boolean
  reduced: boolean
  /** Fewer and simpler pieces, for a slow device */
  lite: boolean
  /** Reduced motion fades a still picture: its goal, level and seconds left */
  still: number
  alpha: number
  left: number
}

export interface Frame {
  ctx: CanvasRenderingContext2D
  dt: number
  time: number
  w: number
  h: number
  dpr: number
  lite: boolean
  /** Part of the canvas that no clipping parent or window side cuts off: left, top, right, bottom */
  view: [number, number, number, number]
}

export interface Engine {
  /** The natural colour of the flowers */
  color: string
  bloom: (bed: Bed) => void
  scatter: (bed: Bed) => void
  settle: (bed: Bed) => void
  retreat: (bed: Bed) => void
  /** One loose piece on the breeze */
  drift: (bed: Bed) => void
  /** The element changed size */
  fit: (bed: Bed) => void
  /** Reduced motion: everything open, or lying down, without a transition */
  pose: (bed: Bed, preset: PetalsPreset) => void
  wipe: (bed: Bed) => void
  /** Moves on and draws; returns the seconds until something moves again, Infinity when nothing will */
  draw: (f: Frame, beds: Bed[]) => number
  /** `all` leaves out what only the breeze brought */
  empty: (all?: boolean) => boolean
  clear: () => void
}

export const TAU = Math.PI * 2
const STILL = 3.2
const FADE = 0.6

export const rand = (a: number, b: number) => a + Math.random() * (b - a)
export const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Signed distance to the outline, negative inside */
export function distance(bed: Bed, x: number, y: number) {
  const qx = Math.abs(x - bed.x) - bed.w / 2 + bed.r
  const qy = Math.abs(y - bed.y) - bed.h / 2 + bed.r
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - bed.r
}

export interface EdgePoint extends Point { nx: number, ny: number }

/** Point and outward normal at arc length `d` on the outline, from the element's centre, clockwise from the top left */
export function edgeAt(bed: Bed, d: number): EdgePoint {
  const { w, h, r } = bed
  const arc = Math.PI / 2 * r
  const a = w - 2 * r
  const b = h - 2 * r
  const half = bed.round / 2
  d = ((d % bed.round) + bed.round) % bed.round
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
  return { x: x * sign, y: y * sign, nx: nx * sign, ny: ny * sign }
}

/** Arc length of the outline point nearest to a position from the element's centre */
export function nearestEdge(bed: Bed, p: Point) {
  let best = 0
  let least = Infinity
  for (let i = 0; i < 160; i++) {
    const d = i / 160 * bed.round
    const e = edgeAt(bed, d)
    const q = (e.x - p.x) ** 2 + (e.y - p.y) ** 2
    if (q < least) {
      least = q
      best = d
    }
  }
  return best
}

/** Resolves any CSS colour (vars, oklch, …) to RGB by painting it */
function resolve(host: Element, css: string): Rgb | undefined {
  const probe = document.createElement('span')
  probe.style.color = css
  if (!probe.style.color) return undefined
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

function mixInk(host: Element, css: string, natural: string): Ink {
  const bg = getComputedStyle(host).getPropertyValue('--ui-bg').trim() ? resolve(host, 'var(--ui-bg)') : undefined
  const dark = bg ? 0.2126 * bg.r + 0.7152 * bg.g + 0.0722 * bg.b < 128 : matchMedia('(prefers-color-scheme: dark)').matches
  const base = resolve(host, css) ?? resolve(host, natural) ?? { r: 244, g: 166, b: 192 }
  const tone = (l: (l: number) => number, c: (c: number) => number, turn = 0): Rgb => {
    const [r, g, b] = shade([base.r, base.g, base.b], l, c, turn)
    return { r, g, b }
  }
  return {
    css,
    dark,
    base,
    pale: dark ? tone(l => l + (1 - l) * 0.72, c => c * 0.34) : tone(l => l + (1 - l) * 0.5, c => c * 0.62),
    deep: tone(l => l * 0.72, c => c * 1.35, 4),
  }
}

/**
 * Everything around the drawing: canvas, loop, colours, waiting and waking, the breeze's timing and the
 * still picture for reduced motion. The engine grows, moves and draws the flowers.
 */
export function usePetalsStage(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<PetalsOptions>,
  engine: Engine,
) {
  const active = ref(false)
  const beds: Bed[] = []
  let running = false
  let raf = 0
  let nap: ReturnType<typeof setTimeout> | undefined
  let slept = 0
  let last = 0
  /** The lighter version: chosen while nothing grows, so a bloom never changes on the way */
  let lite = false
  let due = 0
  let unwatch: (() => void) | undefined
  let time = Math.random() * 100
  let seen = true
  const clips = createClips()
  let zoom = 1
  let themes: MutationObserver | undefined
  let sizes: ResizeObserver | undefined
  let sight: IntersectionObserver | undefined
  let wish: { el: HTMLElement, css: string, level: number } | undefined
  let gust: ReturnType<typeof setTimeout> | undefined

  function measure(bed: Bed, host: DOMRect) {
    const rect = rectOf(bed.el, zoom)
    bed.x = rect.left + rect.width / 2 - host.left
    bed.y = rect.top + rect.height / 2 - host.top
    if (Math.abs(rect.width - bed.w) < 0.6 && Math.abs(rect.height - bed.h) < 0.6) return false
    bed.w = rect.width
    bed.h = rect.height
    bed.r = Math.min(parseFloat(getComputedStyle(bed.el).borderTopLeftRadius) || 0, bed.w / 2, bed.h / 2)
    bed.round = 2 * (bed.w + bed.h - 4 * bed.r) + TAU * bed.r
    bed.k = clamp(Math.sqrt(Math.min(bed.w, bed.h) / 90), 0.5, 1)
    return true
  }

  function bedFor(cv: HTMLCanvasElement, el: HTMLElement, css: string) {
    let bed = beds.find(o => o.el === el)
    const host = cv.parentElement ?? el
    if (engine.empty(true)) {
      lite = levelOf(PETALS_SUPPORT) !== 'full'
      for (const o of beds) o.lite = lite
    }
    if (!bed) {
      bed = {
        el, ink: mixInk(host, css, engine.color), x: 0, y: 0, w: 0, h: 0, r: 0, round: 0, k: 1,
        from: { x: 0, y: 0 }, power: 1, held: false, reduced: false, lite, still: 0, alpha: 1, left: 0,
      }
      beds.push(bed)
      sizes?.observe(el)
    }
    else if (bed.ink.css !== css) bed.ink = mixInk(host, css, engine.color)
    bed.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    zoom = scaleOf(cv)
    measure(bed, rectOf(cv, zoom))
    return bed
  }

  /** Fades the still picture; true while it changes */
  function fade(bed: Bed, dt: number) {
    if (!bed.reduced) {
      bed.alpha = 1
      return false
    }
    if (bed.still && !bed.held && (bed.left -= dt) <= 0) bed.still = 0
    const before = bed.alpha
    bed.alpha += clamp(bed.still - bed.alpha, -dt / FADE, dt / FADE)
    if (!bed.alpha && !bed.still) engine.wipe(bed)
    return bed.alpha !== before || (bed.still > 0 && !bed.held)
  }

  function tick(now: number) {
    raf = 0
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    if (lite) {
      // A faster screen gets no more than 60 pictures a second
      if (now < due - 4) {
        raf = requestAnimationFrame(tick)
        return
      }
      due = Math.max(due + 1000 / 60, now)
    }
    const dt = clamp((now - last) / 1000, 0.001, 0.045)
    last = now
    time += dt
    zoom = scaleOf(cv)
    const host = rectOf(cv, zoom)
    const dpr = densityOf(zoom, lite ? 1.5 : 2)
    const cw = Math.round(host.width * dpr)
    const ch = Math.round(host.height * dpr)
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw
      cv.height = ch
    }
    let busy = false
    for (const bed of beds) {
      if (measure(bed, host)) engine.fit(bed)
      if (fade(bed, dt)) busy = true
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, cw, ch)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const wait = engine.draw({ ctx, dt, time, w: host.width, h: host.height, dpr, lite, view: openPart(host, clips.of(cv), zoom) }, beds)
    if (engine.empty(true)) active.value = false
    if (engine.empty()) return stop()
    if (busy || wait <= 0) raf = requestAnimationFrame(tick)
    // Nothing moves: the picture stays on the canvas without a loop until something is due
    else {
      calm()
      if (wait < Infinity) {
        slept = performance.now()
        nap = setTimeout(run, wait * 1000)
      }
    }
  }

  function calm() {
    unwatch?.()
    unwatch = undefined
  }

  /** A phone may have dropped the picture of a resting bloom while the page was hidden */
  function wake() {
    if (!document.hidden) run()
  }

  function run() {
    if (!running) {
      running = true
      document.addEventListener('visibilitychange', wake)
      clips.reset()
      // A theme switch recolours flowers that are already there
      themes = new MutationObserver(() => {
        const host = canvas.value?.parentElement
        if (!host) return
        for (const bed of beds) bed.ink = mixInk(host, bed.ink.css, engine.color)
        run()
      })
      themes.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
      sizes = new ResizeObserver(() => {
        clips.reset()
        run()
      })
      for (const bed of beds) sizes.observe(bed.el)
      sight = new IntersectionObserver((entries) => {
        seen = !!entries.at(-1)?.isIntersecting
        if (seen) run()
        else pause()
      })
      if (canvas.value) {
        sizes.observe(canvas.value)
        sight.observe(canvas.value)
      }
    }
    if (nap) {
      clearTimeout(nap)
      nap = undefined
      time += (performance.now() - slept) / 1000
    }
    if (!raf && seen) {
      last = performance.now()
      due = 0
      unwatch ??= watchPace()
      raf = requestAnimationFrame(tick)
    }
  }

  function pause() {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    clearTimeout(nap)
    nap = undefined
    calm()
  }

  function stop() {
    pause()
    document.removeEventListener('visibilitychange', wake)
    themes?.disconnect()
    sizes?.disconnect()
    sight?.disconnect()
    themes = sizes = sight = undefined
    running = false
    seen = true
    beds.length = 0
    engine.clear()
    active.value = false
    // Release the backing store while idle
    if (canvas.value) canvas.value.width = canvas.value.height = 0
  }

  /** Fires a preset. `origin` is in client coordinates; without one the flowers start at the lower left. */
  function trigger(origin?: PetalsOrigin, burst: PetalsBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    if (!cv || !el || typeof window === 'undefined') return
    const opts = toValue(options)
    const power = clamp(burst.intensity ?? opts.intensity ?? 1, 0, 2)
    if (!power) return
    const preset = burst.preset ?? 'bloom'
    const bed = bedFor(cv, el, burst.color ?? opts.color ?? engine.color)
    const host = rectOf(cv, zoom)
    const from = origin && pointOf(origin, zoom)
    bed.power = power
    bed.from = from ? { x: from.x - host.left - bed.x, y: from.y - host.top - bed.y } : { x: -bed.w * 0.4, y: bed.h }
    if (preset !== 'settle') bed.held = preset === 'bloom' && !!(burst.hold ?? opts.hold)
    if (bed.reduced) {
      // A scatter fades the still picture out; on a bare element it fades in first
      const shown = bed.still > 0
      if (!shown) {
        engine.wipe(bed)
        engine.pose(bed, preset)
        bed.alpha = 0
      }
      bed.still = 1
      bed.left = preset === 'scatter' ? (shown ? 0 : 1) : STILL
    }
    else engine[preset](bed)
    active.value = true
    run()
  }

  /** Lets a held bloom close, on one element or on all */
  function release(el?: HTMLElement) {
    for (const bed of beds) {
      if (!bed.held || (el && bed.el !== el)) continue
      bed.held = false
      bed.left = 0
      if (!bed.reduced) engine.retreat(bed)
    }
    if (beds.length) run()
  }

  function nextGust(soon = false) {
    clearTimeout(gust)
    if (!wish?.level) return
    const pause = lerp(6.5, 0.9, Math.sqrt(wish.level)) * rand(0.6, 1.4)
    gust = setTimeout(() => {
      const cv = canvas.value
      if (!cv || !wish) return
      if (!document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        engine.drift(bedFor(cv, wish.el, wish.css))
        run()
      }
      nextGust()
    }, (soon ? Math.min(pause, 0.5) : pause) * 1000)
  }

  /** A loose piece now and then, 0–1; nothing runs in between. 0 stops it. */
  function setBreeze(level: number, opts: Pick<PetalsBurst, 'color' | 'target'> = {}) {
    if (typeof window === 'undefined') return
    const el = opts.target ?? target()
    const was = wish?.level ?? 0
    wish = el ? { el, css: opts.color ?? toValue(options).color ?? engine.color, level: clamp(level) } : undefined
    nextGust(!was)
  }

  onBeforeUnmount(() => {
    clearTimeout(gust)
    wish = undefined
    stop()
  })

  return { trigger, release, setBreeze, stop, active }
}

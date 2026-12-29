import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { levelOf, watchPace } from '../../../device'
import { clipsOf, densityOf, pointOf, rectOf, scaleOf, type Clip } from '../space'
import { isDark, papers, type Rgb } from './colour'
import { clamp, randomFrom, type Random } from './math'
import { sharedPainter, type Frame, type Painter } from './render'
import { CONFETTI_SUPPORT } from './support'

/**
 * - `cannon`: a short burst from the button or click point
 * - `rain`: tissue paper that drifts down through the depth of the scene
 * - `popper`: a directed pop with curling streamers and a little foil
 */
export type ConfettiKind = 'cannon' | 'rain' | 'popper'

export interface ConfettiOptions {
  kind?: ConfettiKind
  /** One CSS colour, `var(--ui-primary)` included: paper in tints of it */
  color?: string
  /** The papers, as CSS colours; goes before `color` */
  colors?: string[]
  /** Amount of paper, 0–2 */
  intensity?: number
  /** Direction in degrees: 0 is to the right, -90 straight up */
  angle?: number
  /** Repeats the same pattern every time */
  seed?: number
  /** Room in px around the element; without it as much as the effect needs, up to what clips it */
  spread?: number
}

export interface ConfettiOrigin {
  x: number
  y: number
}

/**
 * - `burst`: the full effect, for a moment that counts
 * - `light`: small and short, for frequent use
 * - `grand`: a lot of paper, for a rare occasion
 */
export type ConfettiPreset = 'burst' | 'light' | 'grand'

export interface ConfettiBurst extends Omit<ConfettiOptions, 'spread'> {
  preset?: ConfettiPreset
  /** Another element under the same canvas to act on; defaults to the composable's target */
  target?: HTMLElement
}

/** An element the paper can land on: centre, size and corner radius in px from the wrapper's top left */
export interface Box { el: HTMLElement, x: number, y: number, w: number, h: number, r: number }

/** The part of the page the canvas covers, in px from the wrapper's top left */
export interface View { l: number, t: number, r: number, b: number }

export interface Burst {
  box: Box
  preset: ConfettiPreset
  power: number
  /** Fewer, slightly larger pieces, for a slow device */
  lite: boolean
  /** Where it starts */
  at: { x: number, y: number }
  /** Direction in radians, if one was given */
  angle: number | undefined
  tints: Rgb[]
  rnd: Random
  phase: number
}

export interface Engine {
  colors: string[]
  /** Room it needs around the element; Infinity takes the whole view */
  room: number
  start: (b: Burst, view: View) => void
  /** Reduced motion: a still picture that fades in and out */
  pose: (b: Burst) => void
  step: (h: number, view: View) => void
  /** `ahead` is the time in seconds since the last step */
  draw: (painter: Painter, f: Frame, ahead: number) => void
  /** Removes what is done; true while something is left */
  sweep: (view: View) => boolean
  clear: () => void
}

/** How far a shot from `at` can go before the top of the view cuts it off, and what it needs to clear the element */
export function rangeOf(b: Burst, view: View, way: number, reach: number, clear: number) {
  const up = -Math.sin(way)
  if (up < 0.2) return reach
  const top = b.box.y - b.box.h / 2
  const over = Math.abs(b.at.x - b.box.x) < b.box.w / 2 ? (b.at.y - top) / up * clear : 0
  return Math.max(60, Math.min(Math.max(reach, over), (b.at.y - view.t - 10) / up * 0.88))
}

/** Fixed steps, so a seed gives the same flight at every frame rate */
const STEP = 1 / 120
const PIXELS = 2_200_000
const LITE_PIXELS = 1_000_000

/** Canvas, loop, measuring and colours; an engine per kind moves and draws the paper */
export function useConfettiStage(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<ConfettiOptions>,
  make: Record<ConfettiKind, () => Engine>,
) {
  const active = ref(false)
  const engines: Partial<Record<ConfettiKind, Engine>> = {}
  /** The engines with paper in the air */
  const busy = new Set<Engine>()
  const boxes: Box[] = []
  const view: View = { l: 0, t: 0, r: 0, b: 0 }
  let fades: [number, number, number, number] = [0, 0, 0, 0]
  let painter: Painter | undefined
  let clips: Clip[] = []
  let looked = 0
  let raf = 0
  let last = 0
  let lag = 0
  let zoom = 1
  let dark = false
  /** The lighter version: chosen when the first burst starts */
  let lite = false
  let due = 0
  let unwatch: (() => void) | undefined
  let theme: MutationObserver | undefined
  let sight: IntersectionObserver | undefined

  /** Lays the canvas over the visible room round the element, so it never widens the page */
  function place(cv: HTMLCanvasElement) {
    const parent = cv.parentElement!
    const now = performance.now()
    if (now - looked > 400) {
      looked = now
      zoom = scaleOf(parent)
      clips = clipsOf(parent)
    }
    const host = rectOf(parent, zoom)
    const room = toValue(options).spread ?? Math.max(...[...busy].map(e => e.room))
    const all = room === Infinity
    const page = rectOf(document.documentElement, zoom)
    const tall = innerHeight / zoom
    let l = Math.max(host.left - room, 0)
    let r = Math.min(host.right + room, document.documentElement.clientWidth / zoom)
    let t = Math.max(host.top - room, all ? 0 : page.top)
    let b = Math.min(host.bottom + room, all ? tall : Math.max(page.bottom, tall))
    for (const { el, x, y } of clips) {
      const rect = rectOf(el, zoom)
      if (x) [l, r] = [Math.max(l, rect.left), Math.min(r, rect.right)]
      if (y) [t, b] = [Math.max(t, rect.top), Math.min(b, rect.bottom)]
    }
    const w = Math.max(1, Math.round(r - l))
    const h = Math.max(1, Math.round(b - t))
    const left = Math.round(l - host.left)
    const top = Math.round(t - host.top)
    if (left !== view.l || top !== view.t || w !== view.r - view.l || h !== view.b - view.t || !cv.width) {
      Object.assign(view, { l: left, t: top, r: left + w, b: top + h })
      Object.assign(cv.style, { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` })
    }
    const dpr = Math.min(densityOf(zoom, lite ? 1.5 : 2), Math.sqrt((lite ? LITE_PIXELS : PIXELS) / (w * h)))
    const cw = Math.round(w * dpr)
    const ch = Math.round(h * dpr)
    if (cv.width !== cw) cv.width = cw
    if (cv.height !== ch) cv.height = ch
    const soft = (gap: number, most: number) => clamp(gap * 0.4, 0, most)
    fades = [soft(-left, 26), soft(-top, 18), soft(left + w - host.width, 26), soft(top + h - host.height, 44)]

    for (const box of boxes) {
      const rect = rectOf(box.el, zoom)
      box.x = rect.left + rect.width / 2 - host.left
      box.y = rect.top + rect.height / 2 - host.top
      if (rect.width === box.w && rect.height === box.h) continue
      box.w = rect.width
      box.h = rect.height
      const radius = getComputedStyle(box.el).borderTopLeftRadius
      const limit = Math.min(box.w, box.h) / 2
      box.r = Math.min(limit, (parseFloat(radius) || 0) * (radius.endsWith('%') ? limit / 50 : 1))
    }
    return dpr
  }

  function frame(now: number) {
    raf = 0
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv?.parentElement || !ctx || !painter) return stop()
    if (lite) {
      // A faster screen gets no more than 60 pictures a second
      if (now < due - 4) {
        raf = requestAnimationFrame(frame)
        return
      }
      due = Math.max(due + 1000 / 60, now)
    }
    if (painter.lost) {
      painter.leave()
      painter = sharedPainter()
      painter.users++
    }
    lag += clamp((now - last) / 1000, 0, 0.05)
    last = now
    const dpr = place(cv)
    while (lag >= STEP) {
      for (const e of busy) e.step(STEP, view)
      lag -= STEP
    }
    for (const e of busy) if (!e.sweep(view)) busy.delete(e)
    if (!busy.size) return stop()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, cv.width, cv.height)
    for (const e of busy) e.draw(painter, { ctx, dpr, view, fades, boxes, dark, lite }, lag)
    raf = requestAnimationFrame(frame)
  }

  function stop() {
    cancelAnimationFrame(raf)
    raf = 0
    unwatch?.()
    unwatch = undefined
    theme?.disconnect()
    sight?.disconnect()
    theme = sight = undefined
    for (const e of busy) e.clear()
    busy.clear()
    boxes.length = 0
    painter?.leave()
    painter = undefined
    active.value = false
    const cv = canvas.value
    // Release the backing store while idle
    if (cv) {
      cv.width = cv.height = 0
      cv.style.width = cv.style.height = '0px'
    }
  }

  /** Fires a preset. `origin` is in client coordinates; without one it starts at the element's centre. */
  function trigger(origin?: ConfettiOrigin, burst: ConfettiBurst = {}) {
    const cv = canvas.value
    const host = cv?.parentElement
    const el = burst.target ?? target()
    const opts = toValue(options)
    const power = clamp(burst.intensity ?? opts.intensity ?? 1, 0, 2)
    if (!cv || !host || !el || !power) return
    if (!active.value) lite = levelOf(CONFETTI_SUPPORT) !== 'full'
    let box = boxes.find(o => o.el === el)
    if (!box) boxes.push(box = { el, x: 0, y: 0, w: 0, h: 0, r: 0 })
    const kind = burst.kind ?? opts.kind ?? 'cannon'
    const engine = engines[kind] ??= make[kind]()
    busy.add(engine)
    looked = 0
    place(cv)
    const rect = rectOf(host, zoom)
    const from = origin && pointOf(origin, zoom)
    const rnd = randomFrom(burst.seed ?? opts.seed ?? Math.random() * 2 ** 32)
    // The colours of a single burst go before those of the options
    const own = burst.colors || burst.color ? burst : opts
    const angle = burst.angle ?? opts.angle
    const b: Burst = {
      box, power, rnd, lite,
      preset: burst.preset ?? 'burst',
      at: from ? { x: from.x - rect.left, y: from.y - rect.top } : { x: box.x, y: box.y },
      angle: angle === undefined ? undefined : angle * Math.PI / 180,
      tints: papers(host, own.colors, own.color, engine.colors),
      phase: rnd() * 50,
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) engine.pose(b)
    else engine.start(b, view)
    if (active.value) return
    active.value = true
    dark = isDark(host)
    painter = sharedPainter()
    painter.users++
    theme = new MutationObserver(() => dark = isDark(host))
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
    // Paper that falls out of sight is not picked up again later
    sight = new IntersectionObserver((entries) => {
      if (!entries.at(-1)?.isIntersecting) stop()
    })
    sight.observe(cv)
    last = performance.now()
    lag = 0
    due = 0
    unwatch ??= watchPace()
    raf = requestAnimationFrame(frame)
  }

  onBeforeUnmount(stop)

  return { trigger, stop, active }
}

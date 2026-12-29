import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { levelOf, watchPace } from '../../../device'
import { clipsOf, densityOf, pointOf, rectOf, scaleOf } from '../space'
import { WARM, tones } from './colour'
import { develop } from './light'
import { aim, trace, type Glass, type Point } from './optics'
import { LASERS_SUPPORT } from './support'

/**
 * - `refract`: a beam comes in, bends through the element as if it were glass and leaves on the other side
 * - `hit`: two pulses fly in and strike the element at the point
 */
export type LasersPreset = 'refract' | 'hit'
export type LasersOrigin = Point

export interface LasersOptions {
  /** Any CSS colour */
  color?: string
  /** Brightness, 0–2 */
  intensity?: number
  /** Direction the light travels in without a point to aim at, in degrees: 0 is to the right, negative rises */
  angle?: number
  /** A `refract` beam stays lit until it is released */
  hold?: boolean
}

export interface LasersBurst {
  preset?: LasersPreset
  /** Colour for this shot only */
  color?: string
  /** Brightness for this shot only, 0–2 */
  intensity?: number
  /** Another element inside the wrapper to light up */
  target?: HTMLElement
  /** Direction for this shot, instead of the one that follows from the origin */
  angle?: number
}

interface Shot {
  el: HTMLElement
  hit: boolean
  color: string | undefined
  power: number
  angle: number | undefined
  /** Where it strikes, from the element's centre */
  at: Point | undefined
  seed: number
  age: number
  /** Age at which it starts to fade */
  end: number
  held: boolean
  nudge: Point | undefined
  draw: ReturnType<typeof develop> | undefined
}

/** Room in px around the element for the light, where nothing clips it sooner */
const ROOM = 640
const PIXELS = 4_200_000
/** The same on a slow device, which also gets less dust */
const PIXELS_LIGHT = 1_100_000
const LIT = 1.35
const PULSED = 0.75
const FADE = 0.38
const ECHO = 0.2
const LIMIT = 6

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))

/** Laser light through any element, on a canvas over the room around it. See `Lasers.vue` for a wrapper. */
export function useLasers(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<LasersOptions> = {},
) {
  const active = ref(false)
  const shots: Shot[] = []
  const box = { left: 0, top: 0, w: 0, h: 0 }
  let moved = 0
  let fades: { x: number, y: number, w: number, h: number, paint: CanvasGradient }[] = []
  let raf = 0
  let last = 0
  let clock = 0
  let zoom = 1
  let seen = true
  let reduced = false
  /** Decided when the light goes on, for as long as it is lit */
  let light = false
  let unwatch: (() => void) | undefined
  let theme: MutationObserver | undefined
  let sizes: ResizeObserver | undefined
  let sight: IntersectionObserver | undefined

  /** Covers the visible room round the element, so the canvas never widens the page, and fades out along its sides */
  function place(cv: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
    const parent = cv.parentElement!
    zoom = scaleOf(parent)
    const host = rectOf(parent, zoom)
    const root = document.documentElement
    const page = rectOf(root, zoom)
    const free = ROOM * 0.4
    let [l, t, r, b] = [host.left - ROOM, host.top - ROOM, host.right + ROOM, host.bottom + ROOM]
    let [fl, ft, fr, fb] = [free, free, free, free]
    const soft = (gap: number) => clamp(gap * 0.4, 0, 72)
    const cutX = (left: number, right: number) => {
      if (left > l) [l, fl] = [left, soft(host.left - left)]
      if (right < r) [r, fr] = [right, soft(right - host.right)]
    }
    const cutY = (top: number, bottom: number) => {
      if (top > t) [t, ft] = [top, soft(host.top - top)]
      if (bottom < b) [b, fb] = [bottom, soft(bottom - host.bottom)]
    }
    cutX(0, root.clientWidth / zoom)
    cutY(page.top, Math.max(page.bottom, innerHeight / zoom))
    for (const { el, x, y } of clipsOf(parent)) {
      const rect = rectOf(el, zoom)
      if (x) cutX(rect.left, rect.right)
      if (y) cutY(rect.top, rect.bottom)
    }
    const w = Math.max(1, Math.round(r - l))
    const h = Math.max(1, Math.round(b - t))
    Object.assign(box, { left: l, top: t, w, h })
    Object.assign(cv.style, { left: `${l - host.left}px`, top: `${t - host.top}px`, width: `${w}px`, height: `${h}px` })
    const dpr = Math.min(densityOf(zoom, light ? 2 : 3), Math.sqrt((light ? PIXELS_LIGHT : PIXELS) / (w * h)))
    const cw = Math.round(w * dpr)
    const ch = Math.round(h * dpr)
    if (cv.width !== cw) cv.width = cw
    if (cv.height !== ch) cv.height = ch
    ctx.setTransform(cw / w, 0, 0, ch / h, 0, 0)

    const side = (x0: number, y0: number, x1: number, y1: number) => {
      const paint = ctx.createLinearGradient(x0, y0, x1, y1)
      for (const [stop, a] of [[0, 1], [0.3, 0.8], [0.7, 0.2], [1, 0]] as const) paint.addColorStop(stop, `rgba(0,0,0,${a})`)
      return paint
    }
    fades = [
      { x: 0, y: 0, w: fl, h, paint: side(0, 0, fl, 0) },
      { x: w - fr, y: 0, w: fr, h, paint: side(w, 0, w - fr, 0) },
      { x: 0, y: 0, w, h: ft, paint: side(0, 0, 0, ft) },
      { x: 0, y: h - fb, w, h: fb, paint: side(0, h, 0, h - fb) },
    ].filter(f => f.w > 1 && f.h > 1)
  }

  function prepare(ctx: CanvasRenderingContext2D, s: Shot) {
    const host = ctx.canvas.parentElement!
    const rect = rectOf(s.el, zoom)
    s.draw = undefined
    if (!rect.width || !rect.height) return
    const radius = getComputedStyle(s.el).borderTopLeftRadius
    const limit = Math.min(rect.width, rect.height) / 2
    const g: Glass = {
      x: rect.left + rect.width / 2 - box.left,
      y: rect.top + rect.height / 2 - box.top,
      w: rect.width,
      h: rect.height,
      r: Math.min(limit, (parseFloat(radius) || 0) * (radius.endsWith('%') ? limit / 50 : 1)),
    }
    const opts = toValue(options)
    const turn = Math.PI / 180
    const at = s.at && { x: g.x + s.at.x, y: g.y + s.at.y }
    const way = aim(g, at, s.angle === undefined ? undefined : s.angle * turn, (opts.angle ?? -12) * turn)
    const path = trace(g, { x: box.w, y: box.h }, way, s.hit)
    if (s.nudge) s.nudge = way.out
    s.draw = develop(ctx, g, path, tones(host, s.color ?? opts.color ?? WARM), s.seed, light)
  }

  /** The element gives a little when a pulse lands */
  function nudge(s: Shot) {
    const d = s.nudge!
    s.nudge = undefined
    const push = 1.6 * Math.min(s.power, 1.3)
    const to = (a: number) => ({ transform: `translate(${(d.x * push * a).toFixed(2)}px, ${(d.y * push * a).toFixed(2)}px)` })
    s.el.animate([to(0), { ...to(1), offset: 0.18 }, { ...to(-0.3), offset: 0.55 }, to(0)], { duration: 260, easing: 'ease-out', composite: 'add' })
  }

  function frame(now: number) {
    raf = 0
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return stop()
    const settled = shots.every(s => s.held && s.age > 1.2) && now - moved > 300
    if (settled) unwatch = void unwatch?.()
    else unwatch ??= watchPace()
    // A held beam only glitters, which a third of the frames are enough for
    if ((settled && now - last < 40) || (light && now - last < 12)) return next()
    const dt = clamp((now - last) / 1000, 0, 0.05)
    last = now
    clock += dt
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i]!
      s.age += dt
      if (s.age >= s.end + FADE || !s.draw) shots.splice(i, 1)
    }
    if (!shots.length) return stop()
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, box.w, box.h)
    for (const s of shots) {
      const level = s.power * Math.min(1, s.age / (reduced ? 0.25 : 0.042)) * (1 - Math.max(0, (s.age - s.end) / FADE)) ** 1.5
      const shown = { time: s.age, clock, level, pulsed: s.hit && !reduced, still: reduced }
      if (reduced) s.draw!({ ...shown, time: 10, level: level * 0.8 })
      else {
        s.draw!(shown)
        if (s.hit && s.age > ECHO) s.draw!({ ...shown, time: s.age - ECHO, level: level * 0.8 })
      }
      if (s.nudge && s.age > 0.115) nudge(s)
    }
    ctx.globalCompositeOperation = 'destination-out'
    ctx.globalAlpha = 1
    for (const f of fades) {
      ctx.fillStyle = f.paint
      ctx.fillRect(f.x, f.y, f.w, f.h)
    }
    // A still picture needs no loop
    if (!(reduced && shots.every(s => s.held && s.age > 0.3))) next()
    else unwatch = void unwatch?.()
  }

  function next() {
    if (!raf && seen) raf = requestAnimationFrame(frame)
  }

  function wake() {
    if (!raf) last = performance.now()
    next()
  }

  /** Draws the paths up again after a change of size, theme or options */
  function refresh() {
    const cv = canvas.value
    const ctx = cv?.getContext('2d')
    if (!shots.length || !cv?.parentElement || !ctx) return
    place(cv, ctx)
    for (const s of shots) prepare(ctx, s)
    wake()
  }

  function watchPage(cv: HTMLCanvasElement) {
    theme = new MutationObserver(refresh)
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
    sizes = new ResizeObserver(refresh)
    sizes.observe(document.documentElement)
    sizes.observe(cv.parentElement!)
    // The element, not the canvas: the canvas has no size yet
    sight = new IntersectionObserver(([entry]) => {
      seen = !!entry?.isIntersecting
      if (seen) wake()
      else if (shots.some(s => s.held)) {
        cancelAnimationFrame(raf)
        raf = 0
        unwatch = void unwatch?.()
      }
      else stop()
    })
    sight.observe(cv.parentElement!)
  }

  function stop() {
    cancelAnimationFrame(raf)
    raf = 0
    unwatch = void unwatch?.()
    theme?.disconnect()
    sizes?.disconnect()
    sight?.disconnect()
    theme = sizes = sight = undefined
    seen = true
    shots.length = fades.length = 0
    active.value = false
    const cv = canvas.value
    // Release the backing store while idle
    if (cv) {
      cv.width = cv.height = 0
      cv.style.width = cv.style.height = '0px'
    }
  }

  /** Fires a preset. `origin` is in client coordinates: the light comes from its side and runs through it to the centre. */
  function trigger(origin?: LasersOrigin, burst: LasersBurst = {}) {
    const cv = canvas.value
    const el = burst.target ?? target()
    const opts = toValue(options)
    const power = clamp(burst.intensity ?? opts.intensity ?? 1, 0, 2)
    if (!cv?.parentElement || !el || !power) return
    reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const hit = burst.preset === 'hit'
    const held = !hit && !!opts.hold
    zoom = scaleOf(cv.parentElement)
    const rect = rectOf(el, zoom)
    const from = origin && pointOf(origin, zoom)
    if (!hit || reduced) {
      // A new beam takes over from the one that is still lit
      for (const s of shots) if (s.el === el && (!s.hit || reduced)) Object.assign(s, { held: false, end: Math.min(s.end, s.age) })
    }
    shots.push({
      el, hit, power, held, color: burst.color, angle: burst.angle,
      at: from && { x: from.x - rect.left - rect.width / 2, y: from.y - rect.top - rect.height / 2 },
      seed: Math.random() * 2 ** 31, age: 0, end: held ? Infinity : hit && !reduced ? PULSED : LIT,
      nudge: hit && !reduced ? { x: 0, y: 0 } : undefined, draw: undefined,
    })
    if (shots.length > LIMIT) shots.shift()
    if (!active.value) {
      active.value = true
      light = levelOf(LASERS_SUPPORT) !== 'full'
      watchPage(cv)
    }
    refresh()
  }

  /** Moves held beams so they pass through a new point, in client coordinates */
  function steer(origin: LasersOrigin) {
    const ctx = canvas.value?.getContext('2d')
    if (!ctx) return
    const from = pointOf(origin, zoom)
    for (const s of shots) {
      if (!s.held || s.hit) continue
      const r = rectOf(s.el, zoom)
      s.at = { x: from.x - r.left - r.width / 2, y: from.y - r.top - r.height / 2 }
      prepare(ctx, s)
    }
    moved = performance.now()
    wake()
  }

  /** Lets held beams fade */
  function release() {
    for (const s of shots) {
      if (!s.held) continue
      s.held = false
      s.end = s.age
    }
    if (!shots.length) return
    if (seen) wake()
    else stop()
  }

  onBeforeUnmount(stop)

  return { trigger, aim: steer, release, refresh, stop, active }
}

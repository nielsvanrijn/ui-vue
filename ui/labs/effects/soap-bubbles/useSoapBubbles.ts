import { onBeforeUnmount, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { watchPace } from '../../../device'
import { createClips, densityOf, pointOf, rectOf, scaleOf } from '../space'
import { isDark, tintsOf } from './colour'
import { bubble, joinPainter, type Bubble, type Outline, type Painter, type Rgb } from './film'
import { between, clamp, lerp, randomFrom, smooth, TAU, type Random } from './math'
import { Mist, tearTime } from './mist'
import { FULL, gradeOf } from './support'

/**
 * - `soft`: a handful of bubbles, for a normal press
 * - `light`: a few small ones, for frequent use
 * - `grand`: a dozen, some of them large and longer in the air
 */
export type SoapBubblesPreset = 'soft' | 'light' | 'grand'

export interface SoapBubblesOptions {
  /** One CSS colour as a tint of the film */
  color?: string
  /** Several tints, one per bubble; goes before `color` */
  colors?: string[]
  /** Strength of the film, 0–2 */
  intensity?: number
  /** Number of bubbles, up to 16 */
  count?: number
  /** Width in px of the largest bubble */
  size?: number
  /** Repeats the same bubbles every time */
  seed?: number
  /** Room in px above the element for the bubbles to rise in */
  spread?: number
  /** Keeps blowing until it is released */
  hold?: boolean
}

export interface SoapBubblesOrigin { x: number, y: number }

export interface SoapBubblesBurst extends Omit<SoapBubblesOptions, 'spread'> {
  preset?: SoapBubblesPreset
  /** Another element under the same canvas to blow from */
  target?: HTMLElement
}

const PRESETS: Record<SoapBubblesPreset, { count: number, size: number, life: [number, number] }> = {
  soft: { count: 6, size: 46, life: [1.7, 4] },
  light: { count: 3, size: 24, life: [1.1, 2.2] },
  grand: { count: 12, size: 70, life: [2.4, 5.6] },
}

interface Edge { el: HTMLElement, x: number, y: number, w: number, h: number, r: number }

interface Ball {
  film: Bubble
  edge: Edge
  /** Place on the element's edge, from its left and top */
  ex: number
  ey: number
  r: number
  state: 'wait' | 'blow' | 'free' | 'torn'
  /** Seconds in this state, and how long it lasts */
  t: number
  span: number
  vx: number
  vy: number
  rise: number
  drift: [number, number, number]
  /** Strength and phase of the wobble */
  shake: number
  beat: number
  power: number
}

const STEP = 1 / 120
const MOST = 16

export function useSoapBubbles(
  canvas: Ref<HTMLCanvasElement | null | undefined>,
  target: () => HTMLElement | null | undefined,
  options: MaybeRefOrGetter<SoapBubblesOptions> = {},
  onPop?: () => void,
) {
  const active = ref(false)
  const balls: Ball[] = []
  const edges: Edge[] = []
  const mist = new Mist()
  const clips = createClips()
  const view = { l: 0, t: 0, r: 0, b: 0 }
  let painter: Painter | undefined
  let grade = FULL
  let unwatch: (() => void) | undefined
  let theme: MutationObserver | undefined
  let sight: IntersectionObserver | undefined
  let raf = 0
  let last = 0
  let lag = 0
  let zoom = 1
  let dark = false
  let rnd: Random = Math.random
  /** Set while it keeps blowing: seconds to the next bubble, and how it is made */
  let supply: { left: number, make: () => void } | undefined
  /** Reduced motion: seconds since the still picture came up */
  let still = -1

  /** Lays the canvas over the open room round the element, so it never widens the page */
  function place(cv: HTMLCanvasElement) {
    const parent = cv.parentElement!
    zoom = scaleOf(parent)
    const host = rectOf(parent, zoom)
    const page = rectOf(document.documentElement, zoom)
    const up = Math.max(60, toValue(options).spread ?? 280)
    const beside = Math.min(110, up)
    let l = Math.max(host.left - beside, 0)
    let r = Math.min(host.right + beside, document.documentElement.clientWidth / zoom)
    let t = Math.max(host.top - up, page.top)
    let b = Math.min(host.bottom + 30, Math.max(page.bottom, innerHeight / zoom))
    for (const { el, x, y } of clips.of(cv)) {
      const rect = rectOf(el, zoom)
      if (x) [l, r] = [Math.max(l, rect.left), Math.min(r, rect.right)]
      if (y) [t, b] = [Math.max(t, rect.top), Math.min(b, rect.bottom)]
    }
    const w = Math.max(1, Math.round(r - l))
    const h = Math.max(1, Math.round(b - t))
    const left = Math.round(l - host.left)
    const top = Math.round(t - host.top)
    Object.assign(view, { l: left, t: top, r: left + w, b: top + h })
    const dpr = densityOf(zoom, grade.density)
    const cw = Math.round(w * dpr)
    const ch = Math.round(h * dpr)
    if (cv.width !== cw) cv.width = cw
    if (cv.height !== ch) cv.height = ch
    const css = { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` }
    for (const [key, value] of Object.entries(css) as [keyof typeof css, string][]) if (cv.style[key] !== value) cv.style[key] = value
    for (const e of edges) measure(e, host)
    return dpr
  }

  function measure(e: Edge, host: DOMRect) {
    const rect = rectOf(e.el, zoom)
    e.x = rect.left - host.left
    e.y = rect.top - host.top
    if (rect.width === e.w && rect.height === e.h) return
    e.w = rect.width
    e.h = rect.height
    const radius = getComputedStyle(e.el).borderTopLeftRadius
    const half = Math.min(e.w, e.h) / 2
    e.r = Math.min(half, (parseFloat(radius) || 0) * (radius.endsWith('%') ? half / 50 : 1))
  }

  /** Height of the element's upper edge at x, from its top */
  function drop(e: Edge, x: number) {
    const side = Math.max(0, e.r - Math.min(x, e.w - x))
    return e.r - Math.sqrt(Math.max(0, e.r * e.r - side * side))
  }

  /** How far from the corners a ring still rests on the flat part of the edge */
  const insetOf = (e: Edge, r: number) => Math.min(r * 0.62 + e.r * 0.7, e.w / 2)

  /** Finds a place that no bubble is using yet, close to where it was pressed */
  function findSpot(e: Edge, r: number, near: number) {
    const inset = insetOf(e, r)
    let best = clamp(near, inset, e.w - inset)
    let room = -Infinity
    const reach = Math.max(e.w * 0.4, 26)
    for (let i = 0; i < 9; i++) {
      const x = clamp(near + between(rnd, -1, 1) * reach * (0.5 + i / 9), inset, e.w - inset)
      let free = -Math.abs(x - near) * 0.12
      for (const o of balls) if (o.edge === e && (o.state === 'wait' || o.state === 'blow')) free = Math.min(free, Math.abs(o.ex - x) - o.r - r)
      if (free > room) [best, room] = [x, free]
    }
    return best
  }

  function add(e: Edge, r: number, near: number, wait: number, life: number, power: number, tint: Rgb | undefined) {
    const waiting = balls.filter(o => o.state !== 'torn')
    // The oldest makes room
    if (waiting.length >= MOST) burst(waiting.find(o => o.state === 'free') ?? waiting[0]!)
    const ex = findSpot(e, r, near)
    balls.push({
      film: bubble({ seed: rnd() * 90, flow: rnd() * 40, thick: between(rnd, 400, 540), power, tint }),
      edge: e, ex, ey: drop(e, ex), r, state: 'wait', t: -wait, span: life,
      vx: 0, vy: 0, rise: between(rnd, 34, 58) * (0.8 + 7 / (r + 12)), drift: [rnd() * TAU, between(rnd, 0.5, 0.9), between(rnd, 9, 19)],
      shake: 0, beat: 0, power,
    })
  }

  const outline = (e: Edge): Outline => ({ x: e.x + e.w / 2, y: e.y + e.h / 2, hw: e.w / 2, hh: e.h / 2, r: e.r })
  const blowTime = (r: number) => 0.3 + r * 0.011

  /** Shapes the film while it still hangs on the edge */
  function blow(o: Ball) {
    const { film, r, edge } = o
    const p = clamp(o.t / blowTime(r))
    // The element may have changed size since, as a button does with another label
    const inset = insetOf(edge, r)
    o.ex = clamp(o.ex, inset, edge.w - inset)
    o.ey = drop(edge, o.ex)
    const ring = r * 0.62
    let far: number
    if (p < 0.6) {
      // A cap on a ring, as film on a wand: it starts flat and swells past a half ball
      const h = 1.785 * r * smooth(-0.15, 1.05, p / 0.6)
      film.hw = film.hh = (ring * ring + h * h) / (2 * h || 1)
      far = h - film.hh
      film.stem = { far, waist: 0.5, foot: ring + 1.5, from: outline(edge) }
    }
    else {
      const q = (p - 0.6) / 0.4
      const e = q * q
      film.hw = film.hh = r
      far = r * lerp(0.785, 1.5, e)
      film.stem = { far, waist: Math.max(0.25, ring * 0.75 * (1 - q) ** 1.6), foot: lerp(ring + 1.5, r * 0.3, e), from: outline(edge) }
    }
    film.x = edge.x + o.ex
    film.y = edge.y + o.ey - far
    film.alpha = smooth(0, 0.14, p)
    if (p < 1) return
    film.stem = undefined
    o.state = 'free'
    o.t = 0
    const speed = Math.min(80, 0.715 * r / (0.2 * blowTime(r)))
    o.vx = 0
    o.vy = -speed
    film.ovalAt = film.triAt = -Math.PI / 2
    o.shake = 0.13
    o.beat = 0
  }

  function burst(o: Ball, from?: { x: number, y: number }) {
    if (o.state === 'torn') return
    if (o.state === 'wait') return void balls.splice(balls.indexOf(o), 1)
    const { film } = o
    film.stem = undefined
    // It tears where it is touched, and otherwise at the top, where the film is thinnest
    let x = from ? (from.x - film.x) / film.hw : between(rnd, -0.45, 0.45)
    let y = from ? (from.y - film.y) / film.hh : -0.8
    const l = Math.hypot(x, y)
    if (l > 0.95) [x, y] = [x / l * 0.95, y / l * 0.95]
    film.hole = [x, y, Math.sqrt(1 - x * x - y * y), 0.01]
    mist.burst(film, rnd, grade.mist)
    o.state = 'torn'
    o.t = 0
    onPop?.()
  }

  function step(h: number) {
    if (supply) {
      supply.left -= h
      if (supply.left <= 0) {
        supply.left = between(rnd, 0.35, 0.8) / grade.count
        supply.make()
      }
    }
    for (let i = balls.length - 1; i >= 0; i--) {
      const o = balls[i]!
      const { film } = o
      o.t += h
      film.flow += h * (o.state === 'blow' ? 2.4 : 1)
      if (o.state === 'wait' && o.t >= 0) {
        o.state = 'blow'
        o.t = 0
      }
      if (o.state === 'blow') blow(o)
      else if (o.state === 'free') {
        const [phase, pace, reach] = o.drift
        const ease = 1 - Math.exp(-h * 2.2)
        o.vx += (Math.sin(o.t * pace * 2 + phase) * reach + Math.sin(o.t * pace * 0.83 + phase * 2) * reach * 0.6 - o.vx) * ease
        o.vy += (-o.rise * (1 + 0.22 * Math.sin(o.t * pace * 1.7 + phase * 3)) - o.vy) * ease
        film.x += o.vx * h
        film.y += o.vy * h
        // Surface tension pulls a small bubble straight faster than a large one
        o.beat += h * TAU * clamp(120 / film.hh, 5, 13)
        o.shake *= Math.exp(-h * clamp(170 / film.hh, 6, 14))
        film.oval = o.shake * Math.cos(o.beat)
        film.tri = o.shake * 0.35 * Math.cos(o.beat * 1.9)
        film.drain = 0.9 * smooth(o.span - 0.9, o.span, o.t)
        if (o.t > o.span || film.y - film.hh < view.t + 6 || film.x - film.hw < view.l + 3 || film.x + film.hw > view.r - 3) burst(o)
      }
      else if (o.state === 'torn') {
        film.hole[3] = Math.PI * o.t / tearTime(film.hh)
        if (film.hole[3] >= Math.PI) balls.splice(i, 1)
      }
    }
    apart()
    mist.step(h)
  }

  /** Bubbles that touch slide past each other */
  function apart() {
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i]!
      if (a.state !== 'free' && a.state !== 'blow') continue
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j]!
        if (b.state !== 'free' && b.state !== 'blow') continue
        const dx = b.film.x - a.film.x
        const dy = b.film.y - a.film.y
        const d = Math.hypot(dx, dy) || 1
        const deep = a.film.hh + b.film.hh - d
        if (deep <= 0) continue
        const share = a.state !== 'free' ? 0 : b.state !== 'free' ? 1 : b.r ** 2 / (a.r ** 2 + b.r ** 2)
        const [nx, ny] = [dx / d, dy / d]
        for (const [o, k] of [[a, -share], [b, 1 - share]] as const) {
          if (o.state !== 'free') continue
          o.film.x += nx * deep * k * 0.12
          o.film.y += ny * deep * k * 0.12
          o.vx += nx * deep * k * 1.6
          o.vy += ny * deep * k * 1.6
          if (o.shake < 0.02) {
            o.shake = 0.035
            o.beat = Math.PI
            o.film.ovalAt = o.film.triAt = Math.atan2(ny, nx)
          }
        }
      }
    }
  }

  function draw(cv: HTMLCanvasElement, dpr: number) {
    if (painter?.lost) {
      painter.leave()
      painter = joinPainter()
    }
    const ctx = cv.getContext('2d')
    if (!ctx || !painter) return
    // The canvas has its own top left; between two steps a bubble glides on
    const shown = balls.filter(o => o.state !== 'wait').map(({ film, vx, vy }) => ({
      ...film,
      x: film.x - view.l + vx * lag,
      y: film.y - view.t + vy * lag,
      stem: film.stem && { ...film.stem, from: { ...film.stem.from, x: film.stem.from.x - view.l, y: film.stem.from.y - view.t } },
    }))
    mist.show(-view.l, -view.t)
    painter.draw({ ctx, w: view.r - view.l, h: view.b - view.t, dpr, dark }, shown, mist)
  }

  function frame(now: number) {
    raf = 0
    const cv = canvas.value
    if (!cv?.parentElement) return stop()
    if (grade.gap && now - last < grade.gap) {
      raf = requestAnimationFrame(frame)
      return
    }
    const dt = clamp((now - last) / 1000, 0, 0.05)
    last = now
    const dpr = place(cv)
    if (still >= 0) {
      still += dt
      const level = Math.min(smooth(0, 0.4, still), 1 - smooth(2, 2.6, still))
      for (const o of balls) o.film.alpha = level
      if (still > 2.6) return stop()
    }
    else {
      lag += dt
      while (lag >= STEP) {
        step(STEP)
        lag -= STEP
      }
      if (!balls.length && !mist.busy && !supply) return stop()
    }
    draw(cv, dpr)
    raf = requestAnimationFrame(frame)
  }

  /** A click on a bubble pops it; what lies behind gets the click as usual */
  function onPress(e: PointerEvent) {
    const host = canvas.value?.parentElement
    if (!host || still >= 0) return
    const rect = rectOf(host, zoom)
    const p = pointOf({ x: e.clientX, y: e.clientY }, zoom)
    const at = { x: p.x - rect.left, y: p.y - rect.top }
    const hit = balls.findLast(o => o.state === 'free' && Math.hypot(at.x - o.film.x, at.y - o.film.y) < o.film.hh + 4)
    if (hit) burst(hit, at)
  }

  function stop() {
    cancelAnimationFrame(raf)
    raf = 0
    still = -1
    supply = undefined
    theme?.disconnect()
    sight?.disconnect()
    theme = sight = undefined
    if (typeof window !== 'undefined') window.removeEventListener('pointerdown', onPress, true)
    balls.length = edges.length = 0
    mist.clear()
    clips.reset()
    unwatch?.()
    unwatch = undefined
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

  /** Blows bubbles from the element's upper edge. `origin` is in client coordinates; without one it is the middle. */
  function trigger(origin?: SoapBubblesOrigin, shot: SoapBubblesBurst = {}) {
    const cv = canvas.value
    const host = cv?.parentElement
    const el = shot.target ?? target()
    if (!cv || !host || !el) return
    if (!active.value) {
      grade = gradeOf()
      mist.coarse = grade.drop
    }
    const o = toValue(options)
    const preset = PRESETS[shot.preset ?? 'soft']
    const power = clamp(shot.intensity ?? o.intensity ?? 1, 0, 2)
    const count = clamp(Math.round(shot.count ?? o.count ?? Math.ceil(preset.count * grade.count)), 0, MOST)
    if (!power || !count) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) stop()
    rnd = randomFrom(shot.seed ?? o.seed ?? Math.random() * 2 ** 32)
    let edge = edges.find(e => e.el === el)
    if (!edge) edges.push(edge = { el, x: 0, y: 0, w: 0, h: 0, r: 0 })
    place(cv)
    const rect = rectOf(host, zoom)
    const near = origin ? clamp(pointOf(origin, zoom).x - rect.left - edge.x, 0, edge.w) : edge.w / 2
    const own = shot.colors || shot.color ? shot : o
    const tints = tintsOf(host, own.colors, own.color)
    const largest = Math.max(6, shot.size ?? o.size ?? preset.size) / 2
    const [soon, late] = preset.life
    const e = edge
    // One or two large ones and mostly small, as a wand gives
    const radius = (i: number) => Math.min(largest * (i === 1 ? 1 : lerp(0.36, 0.82, rnd() ** 1.4)), Math.max(8, e.w * 0.4))
    let wait = 0
    for (let i = 0; i < count; i++) {
      const r = radius(i)
      add(e, r, near, wait, lerp(soon, late, (i + rnd()) / count), power, tints.length ? tints[i % tints.length] : undefined)
      wait += between(rnd, 0.12, 0.32)
    }
    let made = count
    supply = !reduced && (shot.hold ?? o.hold)
      ? { left: wait + 0.4, make: () => add(e, radius(made++ % 5), near, 0, between(rnd, soon, late), power, tints.length ? tints[made % tints.length] : undefined) }
      : undefined
    if (reduced) pose()
    if (active.value) return
    active.value = true
    dark = isDark(host)
    painter = joinPainter()
    if (!reduced) unwatch = watchPace()
    theme = new MutationObserver(() => dark = isDark(host))
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
    // Bubbles that float out of sight are not picked up again later
    sight = new IntersectionObserver((entries) => {
      if (!entries.at(-1)?.isIntersecting) stop()
    })
    sight.observe(cv)
    window.addEventListener('pointerdown', onPress, true)
    last = performance.now()
    lag = 0
    raf = requestAnimationFrame(frame)
  }

  /** Reduced motion: they already hang above the element, and only fade in and out */
  function pose() {
    still = 0
    for (const [i, o] of balls.entries()) {
      o.state = 'free'
      o.film.hw = o.film.hh = o.r
      o.film.x = o.edge.x + clamp(o.ex, 0, o.edge.w)
      o.film.y = Math.max(view.t + o.r + 4, o.edge.y - o.r - 14 - i * 11)
      o.film.alpha = 0
    }
    for (let i = 0; i < 80; i++) apart()
  }

  /** Ends the blowing; what floats lives on */
  function release() {
    supply = undefined
  }

  /** Pops every bubble, one just after the other */
  function pop() {
    release()
    if (still >= 0) return stop()
    let wait = 0
    for (const o of [...balls]) {
      if (o.state === 'wait') burst(o)
      else if (o.state === 'blow') o.span = 0
      else if (o.state === 'free') {
        o.span = o.t + wait
        wait += between(rnd, 0.03, 0.13)
      }
    }
  }

  onBeforeUnmount(stop)

  return { trigger, release, pop, stop, active }
}

import type { ObjectDirective } from 'vue'

/** A place within its parent, in percent of the parent's width: the left edge and, for a bar, the width */
export interface Spot { x: number, w?: number }

interface Trip { from: Spot, to: Spot, run?: Animation }
const trips = new WeakMap<Element, Trip>()

const styleOf = ({ x, w }: Spot) => ({ left: `${x}%`, ...(w == null ? {} : { width: `${w}%` }) })
const quiet = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Where the element is drawn right now */
export function spotOf(el: Element): Spot | undefined {
  const t = trips.get(el)
  if (!t) return undefined
  const k = t.run?.effect?.getComputedTiming().progress ?? 1
  const part = (a: number, b: number) => a + (b - a) * k
  return { x: part(t.from.x, t.to.x), w: t.to.w == null ? undefined : part(t.from.w ?? t.to.w, t.to.w) }
}

interface Plan { to: Spot, ms: number, from?: Spot, easing?: string, place?: boolean }
const waiting = new Map<HTMLElement, Plan>()

/** Reads everything first and then moves everything, so the page is measured once */
function flush() {
  const calm = quiet()
  const all = [...waiting].map(([el, plan]) => ({ el, plan, from: plan.from ?? spotOf(el) ?? plan.to, across: el.parentElement?.clientWidth ?? 0 }))
  waiting.clear()
  for (const { el, plan: { to, ms, easing = 'linear', place }, from, across } of all) {
    if (place) Object.assign(el.style, styleOf(to))
    trips.get(el)?.run?.cancel()
    const trip: Trip = { from, to }
    trips.set(el, trip)
    const scale = to.w && from.w != null ? from.w / to.w : 1
    if (!ms || !across || (from.x === to.x && scale === 1) || !el.animate || calm) continue
    trip.run = el.animate({
      translate: [`${((from.x - to.x) / 100 * across).toFixed(3)}px`, '0px'],
      ...(scale === 1 ? {} : { scale: [`${scale.toFixed(5)} 1`, '1 1'] }),
    }, { duration: ms, easing })
  }
}

/**
 * For an element that is already laid out at `to`: carries it there from where it was drawn, with one transform animation,
 * so a slowly moving or growing bar needs no layout or paint per frame. Give a bar `transform-origin: 0 0`.
 */
export function glide(el: HTMLElement, to: Spot, ms: number, options: Omit<Plan, 'to' | 'ms'> = {}) {
  if (!waiting.size) queueMicrotask(flush)
  waiting.set(el, { to, ms, ...options })
}

export interface GlideValue extends Spot {
  /** Another value places it at once */
  key?: unknown
}

const same = (a: GlideValue, b: GlideValue) => a.x === b.x && a.w === b.w && a.key === b.key

/** `v-glide="{ x, w }"`: does what `transition: left, width` would do, off the main thread. Lay it out at the same place */
export function glider(ms: number, easing?: string): ObjectDirective<HTMLElement, GlideValue> {
  return {
    mounted: (el, { value }) => glide(el, value, 0),
    updated(el, { value, oldValue: old }) {
      if (old && same(value, old)) return
      const jump = value.key !== old?.key
      glide(el, value, jump ? 0 : ms, { easing, from: jump ? value : undefined })
    },
  }
}

interface Stream { value: GlideValue, next: GlideValue, to: Spot, at: number, timer?: ReturnType<typeof setTimeout> }
/** How long a growing bar glides on before it is given its next place, in ms */
const HOLD = 200
/** How far ahead of the last value it is sent, in ms, so that it trails no more than a short transition would */
const LEAD = 100
/** A step up to this many percent is a bar growing along, a larger one a new place */
const SMALL = 4

/**
 * As `glider`, for values that change many times a second: small steps are taken together and glide on evenly.
 * It sets `left` and `width` itself, so leave them out of the element's styles. With 0 ms it only places the element,
 * never past the bar that glides.
 */
export function streamGlider(ms: number, easing?: string): ObjectDirective<HTMLElement, GlideValue> {
  const streams = new WeakMap<Element, Stream>()
  function send(el: HTMLElement, s: Stream, to: Spot, time: number, ease?: string, from?: Spot) {
    clearTimeout(s.timer)
    s.timer = undefined
    s.value = s.next
    s.at = performance.now()
    s.to = to
    glide(el, to, time, { easing: ease, from, place: true })
  }
  function ahead({ value, next }: Stream, since: number): Spot {
    const on = (a: number, b: number) => b + (b - a) / since * LEAD
    const x = Math.max(0, on(value.x, next.x))
    return next.w == null ? { x } : { x, w: Math.max(0, Math.min(Math.max(100, next.x + next.w) - x, on(value.w ?? next.w, next.w))) }
  }
  return {
    getSSRProps: ({ value }) => ({ style: styleOf(value) }),
    created(el, { value }) {
      Object.assign(el.style, styleOf(value))
      streams.set(el, { value, next: value, to: value, at: performance.now() })
    },
    mounted: (el, { value }) => glide(el, value, 0),
    updated(el, { value }) {
      const s = streams.get(el)
      if (!s || same(value, s.next)) return
      s.next = value
      const since = performance.now() - s.at
      const settle = () => send(el, s, s.next, ms && 120)
      if (value.key !== s.value.key) return send(el, s, value, 0, undefined, value)
      const small = Math.abs(value.x - s.value.x) + Math.abs((value.w ?? 0) - (s.value.w ?? 0)) <= SMALL
      if (!small || since > HOLD * 2.5) send(el, s, value, ms, easing)
      else if (since < HOLD - 20) {
        s.timer ??= setTimeout(settle, HOLD * 1.6 - since)
        return
      }
      else send(el, s, ms ? ahead(s, since) : s.to.x === value.x ? s.value : value, ms && HOLD * 1.2)
      // The last step of all: to exactly where it belongs
      s.timer = setTimeout(settle, Math.max(HOLD * 1.6, small ? 0 : ms))
    },
    beforeUnmount: el => clearTimeout(streams.get(el)?.timer),
  }
}

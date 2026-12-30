import { onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import type { ComputedRef, InjectionKey, Ref } from 'vue'

/** A value on its way from one to another, in ms on the page's timeline; at rest `ms` is 0 */
export interface Glide {
  from: number
  to: number
  start: number
  ms: number
  /** Keeps its speed past `to`, until told otherwise */
  on?: boolean
}

/** Where everything on the axis is; changes only when the clock changes its pace or the axis its range */
export interface TraceAxis {
  clock: Readonly<Ref<Glide>>
  /** Ms across the full width */
  range: Readonly<Ref<Glide>>
  /** Width of a lane in px */
  lane: Readonly<Ref<number>>
  /** The labels after the bars are on show */
  chips: ComputedRef<boolean>
  /** Id of the run on show */
  run: Readonly<Ref<string>>
}
export const traceAxisKey: InjectionKey<TraceAxis> = Symbol('trace-axis')

export const RESCALE = 700
/** The shortest time between two layouts of a bar, in ms */
const HOLD = 120
export const still = (to: number): Glide => ({ from: to, to, start: 0, ms: 0 })
export const timeNow = () => Number(document.timeline?.currentTime ?? performance.now())
function part(g: Glide, t: number) {
  const k = g.ms ? Math.max(0, (t - g.start) / g.ms) : 1
  return g.on ? k : Math.min(1, k)
}

/** The clock as drawn at time t */
export const clockAt = (g: Glide, t: number) => g.from + (g.to - g.from) * part(g, t)
/** The axis as drawn at time t */
export function rangeAt(g: Glide, t: number) {
  const k = part(g, t)
  return g.from + (g.to - g.from) * (k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2)
}
const speedOf = (g: Glide) => (g.ms ? (g.to - g.from) / g.ms : 0)

export interface Place {
  /** Left edge of a bar; left out, only a position at `end` */
  start?: number
  /** Without one it moves with the clock */
  end?: number
  /** Px after the position */
  gap?: number
  /** Laid out as wide as it gets before the next plan, instead of moving along; not while the axis changes */
  ahead?: boolean
}

/** The place as styles, with the clock and the axis where they are heading */
export function placeStyle({ clock, range }: TraceAxis, { start, end = Math.max(start ?? 0, clock.value.to), gap }: Place, across = range.value.to) {
  const pct = (ms: number) => `${(ms / across) * 100}%`
  return start == null ? { left: gap ? `calc(${pct(end)} + ${gap}px)` : pct(end) } : { left: pct(start), width: `max(2px, ${pct(end - start)})` }
}

/**
 * Lays the element out at its place and lets one long transform animation carry it from there,
 * so nothing has to be drawn while the clock runs steadily. `place` gives null to leave it as it is.
 * Returns the element's styles.
 */
export function usePlace(el: Ref<HTMLElement | undefined>, axis: TraceAxis, place: () => Place | null, first: Place) {
  const { clock, range, lane } = axis
  const laid = shallowRef(placeStyle(axis, first))
  let going: Animation | undefined
  let again: ReturnType<typeof setTimeout> | undefined

  function plan() {
    const p = place()
    if (!p || !el.value) return
    clearTimeout(again)
    going?.cancel()
    going = undefined
    const now = timeNow()
    const speed = speedOf(clock.value)
    const bar = p.start != null
    const px = (ms: number, across: number) => (ms / across) * lane.value
    const drawn = (t: number) => Math.min(p.end ?? Infinity, Math.max(p.start ?? 0, clockAt(clock.value, t)))
    const behind = p.end == null || drawn(now) < p.end

    // How long this layout holds: a bar is laid out anew before its corners and glow look stretched
    const left = Math.max(0, range.value.start + range.value.ms - now)
    const growing = p.end == null && clock.value.on
    // While the axis changes it has to move along with the bar
    const ahead = p.ahead && !left
    let ms = left
    if (behind && speed) {
      const across = range.value.to
      const width = bar ? px(drawn(now) - p.start!, across) : Infinity
      const holds = Math.min(8000, Math.max(HOLD, Math.max(4, width * 0.25) / px(speed, across)))
      ms = bar && growing ? holds : Math.max(ms, p.end != null ? (p.end - drawn(now)) / speed : growing ? holds : clock.value.start + clock.value.ms - now)
    }
    if (bar && left > HOLD && Math.abs(range.value.to / rangeAt(range.value, now) - 1) > 0.15) ms = Math.min(ms, HOLD)
    if ((growing && speed) || ms < left) again = setTimeout(plan, ms)
    // Halfway its stretch
    const laidRange = bar && ms < left ? rangeAt(range.value, now + ms / 2) : range.value.to
    const rest = p.end ?? drawn(ahead ? now + ms : bar ? now + ms / 2 : now)
    // At once, in step with the animation; the ref keeps later renders from undoing it
    laid.value = placeStyle(axis, { ...p, end: rest }, laidRange)
    Object.assign(el.value.style, laid.value)
    if (ms <= 0 || !lane.value || !el.value.animate || ahead) return

    const wide = (time: number, across: number) => Math.max(2, px(time - p.start!, across))
    const at = (t: number) => {
      const across = rangeAt(range.value, t)
      const time = drawn(t)
      const x = bar ? px(p.start!, across) - px(p.start!, laidRange) : px(time, across) - px(rest, laidRange)
      return { translate: `${x.toFixed(2)}px`, ...(bar ? { scale: `${(wide(time, across) / wide(rest, laidRange)).toFixed(4)} 1` } : {}) }
    }
    // Some more than needed, for a plan that comes late
    const total = ms + (again ? 400 : 0)
    const curve = Math.min(total, Math.max(0, range.value.start + range.value.ms - now))
    const times = curve ? Array.from({ length: Math.ceil(curve / 25) }, (_, i) => i * 25) : [0]
    going = el.value.animate([...times, total].map(t => ({ offset: t / total, ...at(now + t) })), { duration: total })
    going.startTime = now
  }

  onMounted(plan)
  watch([clock, range, lane, () => JSON.stringify(place())], plan, { flush: 'post' })
  onBeforeUnmount(() => {
    clearTimeout(again)
    going?.cancel()
  })
  return laid
}

import { onBeforeUnmount, onMounted, readonly, ref, toValue, watch } from 'vue'
import type { MaybeRefOrGetter, Ref } from 'vue'

type Target = MaybeRefOrGetter<Element | null | undefined>

const seen = new Map<Element, Set<(v: boolean) => void>>()
let observer: IntersectionObserver | undefined

function observe(el: Element, set: (v: boolean) => void) {
  observer ??= new IntersectionObserver((entries) => {
    for (const e of entries) seen.get(e.target)?.forEach(f => f(e.isIntersecting))
  }, { rootMargin: '100px' })
  const all = seen.get(el) ?? new Set()
  // Observing again gives a listener that joins later its first answer
  if (all.size) observer.unobserve(el)
  seen.set(el, all.add(set))
  observer.observe(el)
  return () => {
    all.delete(set)
    if (all.size) return
    seen.delete(el)
    observer?.unobserve(el)
  }
}

/** Follows whether an element is in (or just outside) view and the tab is visible. For code outside a component */
export function watchOnScreen(el: Element, change: (on: boolean) => void) {
  let near: boolean | undefined
  let last: boolean | undefined
  const update = () => {
    if (near === undefined) return
    const now = near && !document.hidden
    if (now !== last) change(last = now)
  }
  const stop = observe(el, (v) => {
    near = v
    update()
  })
  document.addEventListener('visibilitychange', update)
  return () => {
    stop()
    document.removeEventListener('visibilitychange', update)
  }
}

/** True while the element is in (or just outside) view and the tab is visible; true until that is known */
export function useOnScreen(target: Target): Readonly<Ref<boolean>> {
  const on = ref(true)
  let stop: (() => void) | undefined
  onMounted(() => watch(() => toValue(target), (el) => {
    stop?.()
    stop = el ? watchOnScreen(el, v => (on.value = v)) : undefined
  }, { immediate: true, flush: 'post' }))
  onBeforeUnmount(() => stop?.())
  return readonly(on)
}

interface Ticker { step: number, due: number, last: number, tick: (dt: number, now: number) => void }

const tickers = new Set<Ticker>()
let frame = 0
let timer: ReturnType<typeof setTimeout> | undefined

function wake() {
  clearTimeout(timer)
  timer = undefined
  if (!frame) frame = requestAnimationFrame(run)
}

function run(now: number) {
  frame = 0
  let next = Infinity
  for (const t of tickers) {
    if (now >= t.due) {
      const dt = Math.max(0, now - t.last)
      t.last = now
      // A little early, so that a frame which lands just before its time still counts
      t.due = now + t.step - Math.min(6, t.step / 5)
      t.tick(dt, now)
    }
    next = Math.min(next, t.due)
  }
  if (!tickers.size || frame) return
  // Slow clocks sleep in between instead of asking for every frame
  if (next - now > 20) timer = setTimeout(wake, Math.max(0, next - performance.now() - 3))
  else wake()
}

/** Calls `tick` at most `fps` times a second from one loop for the whole page. Returns a stop function */
export function addTicker(tick: (dt: number, now: number) => void, fps = 60) {
  const now = performance.now()
  const step = 1000 / fps
  // Tickers of one speed share their frames
  const due = [...tickers].find(t => t.step === step)?.due ?? now
  const t: Ticker = { step, due, last: now, tick }
  tickers.add(t)
  wake()
  return () => {
    tickers.delete(t)
  }
}

/**
 * Calls `tick(dt, now)` in ms while the element is on screen and `active` is true. `dt` leaves out the time it stood still.
 * 10 fps is enough for a clock that shows tenths, 30 for a slowly growing bar, 60 for movement.
 */
export function useTicker(
  target: Target,
  tick: (dt: number, now: number) => void,
  options: { fps?: MaybeRefOrGetter<number>, active?: MaybeRefOrGetter<boolean> } = {},
) {
  const on = useOnScreen(target)
  let stop: (() => void) | undefined
  onMounted(() => watch(() => on.value && toValue(options.active ?? true) && toValue(options.fps ?? 60), (fps) => {
    stop?.()
    stop = fps ? addTicker(tick, fps) : undefined
  }, { immediate: true }))
  onBeforeUnmount(() => {
    stop?.()
    stop = undefined
  })
  return on
}

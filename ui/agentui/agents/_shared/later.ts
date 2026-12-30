import { onBeforeUnmount, watch } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import { useOnScreen } from '../../../motion'

interface Wait { left: number, since: number, timer?: ReturnType<typeof setTimeout>, fn: () => void }

/** Timeouts for a story that plays by itself: out of view they stand still, back in view they go on where they were */
export function useLater(target: MaybeRefOrGetter<Element | null | undefined>) {
  const on = useOnScreen(target)
  const waits = new Set<Wait>()
  function start(w: Wait) {
    w.since = performance.now()
    w.timer = setTimeout(() => {
      waits.delete(w)
      w.fn()
    }, w.left)
  }
  watch(on, (v) => {
    for (const w of waits) {
      if (v) {
        start(w)
        continue
      }
      clearTimeout(w.timer)
      w.left = Math.max(0, w.left - (performance.now() - w.since))
    }
  }, { flush: 'sync' })
  function clear() {
    for (const w of waits) clearTimeout(w.timer)
    waits.clear()
  }
  onBeforeUnmount(clear)
  /** Runs `fn` after `ms` in view; returns a function that cancels it */
  function later(ms: number, fn: () => void) {
    const w: Wait = { left: ms, since: 0, fn }
    waits.add(w)
    if (on.value) start(w)
    return () => {
      clearTimeout(w.timer)
      waits.delete(w)
    }
  }
  return { later, clear, on }
}

import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Ref } from 'vue'

const OPENING = 15
const FOLDING = 19
const MAX_BLUR = 4

/**
 * Runs one value between 0 (folded) and 1 (open) on a spring and writes it to the element as
 * `--fold`, with the speed as `--fold-blur`: a click half-way turns round from where it is.
 */
export function useFold(el: Ref<HTMLElement | undefined>, open: () => boolean) {
  const moving = ref(false)
  let at = open() ? 1 : 0
  let speed = 0
  let frame = 0
  let last = 0

  /** For the element's `:style`; not reactive, so a render never sets it back */
  function style() {
    return {
      '--fold': String(Math.round(at * 1e4) / 1e4),
      '--fold-blur': `${Math.min(MAX_BLUR, Math.abs(speed) * 0.8).toFixed(2)}px`,
    }
  }
  function write() {
    for (const [name, value] of Object.entries(style())) el.value?.style.setProperty(name, value)
  }
  function settle() {
    cancelAnimationFrame(frame)
    frame = 0
    at = open() ? 1 : 0
    speed = 0
    moving.value = false
    write()
  }
  function step(now: number) {
    const dt = Math.min(0.032, Math.max(0, (now - last) / 1000))
    last = now
    const goal = open() ? 1 : 0
    const w = goal ? OPENING : FOLDING
    // Critically damped, solved exactly for the step
    const off = at - goal
    const k = speed + w * off
    const decay = Math.exp(-w * dt)
    at = goal + (off + k * dt) * decay
    speed = (speed - w * k * dt) * decay
    if (Math.abs(at - goal) < 0.0015 && Math.abs(speed) < 0.05) return settle()
    write()
    frame = requestAnimationFrame(step)
  }

  onMounted(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    watch(open, () => {
      if (reduced.matches) return settle()
      if (frame) return
      moving.value = true
      last = performance.now()
      frame = requestAnimationFrame(step)
    }, { flush: 'post' })
  })
  onBeforeUnmount(() => cancelAnimationFrame(frame))

  return { style, moving }
}

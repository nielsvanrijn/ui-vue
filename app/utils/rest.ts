import { onBeforeUnmount, onMounted, toValue, watch } from 'vue'
import type { MaybeRefOrGetter } from 'vue'

function mark(root: Element) {
  for (const a of root.getAnimations({ subtree: true })) {
    const effect = a.effect as KeyframeEffect | null
    // Finite ones play on, so they keep in step with the timers beside them
    if (a instanceof CSSAnimation && effect?.getTiming().iterations === Infinity) effect.target?.setAttribute('data-rest', '')
  }
}

/** Pauses the endless CSS animations in a stage while `resting` is true */
export function useRest(stage: MaybeRefOrGetter<HTMLElement | null | undefined>, resting: MaybeRefOrGetter<boolean>) {
  let el: HTMLElement | null | undefined
  const started = (e: AnimationEvent) => mark(e.target as Element)
  const wake = () => {
    el?.removeEventListener('animationstart', started)
    el?.querySelectorAll('[data-rest]').forEach(e => e.removeAttribute('data-rest'))
  }
  onMounted(() => watch(() => toValue(resting), (rest) => {
    wake()
    el = toValue(stage)
    if (!rest || !el) return
    mark(el)
    el.addEventListener('animationstart', started)
  }, { immediate: true }))
  onBeforeUnmount(wake)
}

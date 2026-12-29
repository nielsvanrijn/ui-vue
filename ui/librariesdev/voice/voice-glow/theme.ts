import { computed, onBeforeUnmount, onMounted, ref, toValue, watch } from 'vue'
import type { MaybeRefOrGetter, Ref } from 'vue'
import type { VoiceBeamTheme } from './types'

function ancestorTheme(el: Element | null): boolean | null {
  for (let node = el; node; node = node.parentElement) {
    const attr = node.getAttribute('data-theme')
    if (attr === 'dark' || attr === 'light') return attr === 'dark'
    if (node.classList.contains('dark')) return true
    if (node.classList.contains('light')) return false
  }
  return null
}

/** The theme to draw in: the prop, else an ancestor's `data-theme`, `.dark` or `.light`, else the system's. Dark until mounted. */
export function useResolvedTheme(theme: MaybeRefOrGetter<VoiceBeamTheme>, host: Readonly<Ref<Element | null>>) {
  const auto = ref(true)
  let mq: MediaQueryList | null = null
  let observer: MutationObserver | null = null

  function resolve() {
    auto.value = ancestorTheme(host.value) ?? mq?.matches ?? true
  }
  function stop() {
    mq?.removeEventListener('change', resolve)
    observer?.disconnect()
    observer = null
  }
  function start() {
    stop()
    if (toValue(theme) !== 'auto') return
    mq = matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', resolve)
    observer = new MutationObserver(resolve)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'], subtree: true })
    resolve()
  }

  onMounted(() => {
    start()
    watch(() => toValue(theme), start)
  })
  onBeforeUnmount(stop)

  return computed<'dark' | 'light'>(() => {
    const given = toValue(theme)
    return given === 'auto' ? (auto.value ? 'dark' : 'light') : given
  })
}

/** Live `prefers-reduced-motion`; false until mounted */
export function useReducedMotion() {
  const reduced = ref(false)
  let mq: MediaQueryList | null = null
  const read = () => { reduced.value = !!mq?.matches }
  onMounted(() => {
    mq = matchMedia('(prefers-reduced-motion: reduce)')
    mq.addEventListener('change', read)
    read()
  })
  onBeforeUnmount(() => mq?.removeEventListener('change', read))
  return reduced
}

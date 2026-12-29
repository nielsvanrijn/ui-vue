// Theme resolution: explicit prop → ancestor data-theme/.dark|.light
// class (watched live) → prefers-color-scheme (subscribed live).
// SSR-safe: everything runs once mounted; the pre-mount fallback is dark.

import type { MaybeRefOrGetter, Ref } from 'vue'
import { onBeforeUnmount, onMounted, ref, toValue, watch } from 'vue'
import type { OrbTheme } from './types'

function ancestorTheme(el: Element | null): boolean | null {
  let node: Element | null = el
  while (node) {
    const attr = node.getAttribute('data-theme')
    if (attr === 'dark') return true
    if (attr === 'light') return false
    if (node.classList.contains('dark')) return true
    if (node.classList.contains('light')) return false
    node = node.parentElement
  }
  return null
}

function systemDark(): boolean {
  return typeof matchMedia === 'undefined' || matchMedia('(prefers-color-scheme: dark)').matches
}

/** Resolve the effective dark/light substrate for a mounted element. */
export function useResolvedDark(theme: MaybeRefOrGetter<OrbTheme>, host: Readonly<Ref<Element | null>>): Ref<boolean> {
  const dark = ref(true)
  let stop: (() => void) | undefined

  function follow() {
    stop?.()
    stop = undefined
    const mode = toValue(theme)
    if (mode !== 'auto') {
      dark.value = mode === 'dark'
      return
    }

    const resolve = () => {
      dark.value = ancestorTheme(host.value) ?? systemDark()
    }
    resolve()

    // live OS/browser theme switches
    const mq = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-color-scheme: dark)') : null
    mq?.addEventListener('change', resolve)

    // live app-level toggles: watch class/data-theme flips on ancestors
    let mo: MutationObserver | null = null
    if (typeof MutationObserver !== 'undefined' && host.value) {
      mo = new MutationObserver(resolve)
      mo.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class', 'data-theme'],
        subtree: true,
      })
    }

    stop = () => {
      mq?.removeEventListener('change', resolve)
      mo?.disconnect()
    }
  }

  onMounted(() => {
    follow()
    watch(() => toValue(theme), follow)
  })
  onBeforeUnmount(() => stop?.())

  return dark
}

/** Live `prefers-reduced-motion`: reduced users get a static frame. */
export function useReducedMotion(): Ref<boolean> {
  const reduced = ref(false)
  let mq: MediaQueryList | undefined
  const on = (e: MediaQueryListEvent) => {
    reduced.value = e.matches
  }
  onMounted(() => {
    if (typeof matchMedia === 'undefined') return
    mq = matchMedia('(prefers-reduced-motion: reduce)')
    reduced.value = mq.matches
    mq.addEventListener('change', on)
  })
  onBeforeUnmount(() => mq?.removeEventListener('change', on))
  return reduced
}

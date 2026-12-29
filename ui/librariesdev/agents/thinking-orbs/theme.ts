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

interface Follower { host: Element, resolve: () => void }

// One media query and one observer for every orb on the page
const followers = new Set<Follower>()
let unwatch: (() => void) | undefined

function watchTheme() {
  // live OS/browser theme switches
  const mq = matchMedia('(prefers-color-scheme: dark)')
  const all = () => followers.forEach(f => f.resolve())
  mq.addEventListener('change', all)

  // live app-level toggles: watch class/data-theme flips on ancestors
  const mo = new MutationObserver((records) => {
    const changed = new Set(records.map(r => r.target))
    for (const f of followers) if ([...changed].some(node => node.contains(f.host))) f.resolve()
  })
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'], subtree: true })

  return () => {
    mq.removeEventListener('change', all)
    mo.disconnect()
  }
}

function followTheme(follower: Follower) {
  followers.add(follower)
  unwatch ??= watchTheme()
  return () => {
    followers.delete(follower)
    if (followers.size) return
    unwatch?.()
    unwatch = undefined
  }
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
    if (host.value) stop = followTheme({ host: host.value, resolve })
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

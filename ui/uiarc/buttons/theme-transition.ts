import { nextTick, onBeforeUnmount, onMounted, readonly, ref } from 'vue'

export type Theme = 'light' | 'dark'
export type ThemeSwitchVariant = 'reveal' | 'eclipse' | 'split' | 'rise'

/** On <html> while a page transition runs; the keyframes in ThemeSwitch.vue hang on it */
const MARK = 'data-arc-theme'

const read = (): Theme => document.documentElement.classList.contains('dark') ? 'dark' : 'light'

function apply(theme: Theme) {
  const html = document.documentElement
  html.classList.remove(theme === 'dark' ? 'light' : 'dark')
  html.classList.add(theme)
}

let running: ViewTransition | undefined

/**
 * Switches the `dark` class on <html> and lets the next appearance open over the page: `split` from a seam
 * in the middle, `rise` from the bottom. Switches at once for the other variants, with reduced motion
 * and without View Transitions.
 */
export function runThemeTransition(next: Theme, variant: ThemeSwitchVariant) {
  const moves = variant === 'split' || variant === 'rise'
  if (!moves || !document.startViewTransition || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if (!running) return apply(next)
    // The one that still runs switches first, whether it got to that or not
    running.skipTransition()
    return void running.updateCallbackDone.then(() => apply(next))
  }
  const html = document.documentElement
  html.setAttribute(MARK, variant)
  // Starting a transition ends the one before it, which then must leave the mark alone
  const own = running = document.startViewTransition(async () => {
    apply(next)
    await nextTick()
  })
  const done = () => {
    if (running !== own) return
    running = undefined
    html.removeAttribute(MARK)
  }
  own.ready.catch(() => {})
  own.finished.then(done, done)
}

/** The page's theme, read from <html> after mount and followed when anything else changes it, and the way to change it */
export function usePageTheme() {
  const theme = ref<Theme>('light')
  let observer: MutationObserver | undefined
  onMounted(() => {
    const sync = () => (theme.value = read())
    sync()
    observer = new MutationObserver(sync)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  })
  onBeforeUnmount(() => observer?.disconnect())
  return { theme: readonly(theme), change: runThemeTransition }
}

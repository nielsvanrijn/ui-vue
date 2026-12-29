import { onMounted, watch } from 'vue'
import { textMaskDataUrl } from './engine/textMask'
import { resolveTarget } from './types'
import type { MetalFxTarget } from './types'

function attach(el: HTMLElement) {
  let alive = true
  let maskedText: string | null = null

  // Tells the engine to light letterforms: mirrored metal only, without a rim or border highlight
  el.setAttribute('data-metal-fx-text', '')

  const apply = () => {
    const layer = el.querySelector<HTMLElement>(':scope > [data-metal-fx-reflection]')
    const url = alive && layer && textMaskDataUrl(el, el)
    if (!url) return
    maskedText = el.textContent
    const mask = `url("${url}") 0 0 / 100% 100% no-repeat`
    layer.style.setProperty('-webkit-mask', mask)
    layer.style.setProperty('mask', mask)
    // A mirror replaces what is under it; adding light would push pale text to white
    layer.style.mixBlendMode = 'normal'
  }

  apply()
  document.fonts?.ready.then(apply)
  const resize = new ResizeObserver(apply)
  resize.observe(el)
  // The layer is put in again with every change of theme or targets, and each new one needs the mask
  const changes = new MutationObserver((records) => {
    const added = records.some(r => [...r.addedNodes].some(n => n instanceof HTMLElement && n.hasAttribute('data-metal-fx-reflection')))
    if (added || el.textContent !== maskedText) apply()
  })
  changes.observe(el, { childList: true, characterData: true, subtree: true })

  return () => {
    alive = false
    resize.disconnect()
    changes.disconnect()
    el.removeAttribute('data-metal-fx-text')
  }
}

/** Keeps a reflection inside the glyphs of a text element that is one of the `reflectionTargets` */
export function useMetalTextReflection(target: MetalFxTarget) {
  onMounted(() => {
    watch(() => resolveTarget(target), (el, _, onCleanup) => {
      if (el) onCleanup(attach(el))
    }, { immediate: true, flush: 'post' })
  })
}

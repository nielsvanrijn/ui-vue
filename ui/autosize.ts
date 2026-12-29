import type { ObjectDirective } from 'vue'

type Field = HTMLTextAreaElement | HTMLInputElement

const fields = new WeakMap<Field, { text?: string, width?: number, observer?: ResizeObserver }>()

function fit(el: Field) {
  if (el instanceof HTMLInputElement) {
    el.style.width = '0'
    el.style.width = `${el.scrollWidth + 1}px`
    return
  }
  // The margin holds the field's place, so a scroller around it does not jump
  el.style.marginBottom = `${el.offsetHeight}px`
  el.style.height = '0'
  const height = el.scrollHeight
  el.style.height = height ? `${height}px` : ''
  el.style.marginBottom = ''
}

function update(el: Field) {
  const f = fields.get(el)
  const text = el.value || el.placeholder
  if (!f || f.text === text) return
  f.text = text
  fit(el)
}

/** `field-sizing: content` for browsers without it: a textarea grows in height, an input in width. Set the limits in CSS */
export const vAutosize: ObjectDirective<Field> = {
  mounted(el) {
    if (CSS.supports('field-sizing', 'content')) return
    const f: { text?: string, width?: number, observer?: ResizeObserver } = {}
    fields.set(el, f)
    update(el)
    if (el instanceof HTMLInputElement) return
    // Another width wraps the text differently
    f.observer = new ResizeObserver(() => {
      if (el.offsetWidth === f.width) return
      f.width = el.offsetWidth
      fit(el)
    })
    f.observer.observe(el)
  },
  updated: update,
  beforeUnmount(el) {
    fields.get(el)?.observer?.disconnect()
  },
}

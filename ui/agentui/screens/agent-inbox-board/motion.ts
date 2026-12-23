import { onMounted, ref, type CSSProperties } from 'vue'

const EASE = 'cubic-bezier(0.32, 0.72, 0.24, 1)'
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** A fill that slides under the picked tab; the tab draws its own fill until it has been measured */
export function useFill(find: () => HTMLElement | null | undefined) {
  const style = ref<CSSProperties>()
  function place(animate = true) {
    const el = find()
    if (!el) return
    style.value = { width: `${el.offsetWidth}px`, transform: `translate(${el.offsetLeft}px, ${el.offsetTop}px)`, transition: animate && !reduced() ? undefined : 'none' }
  }
  onMounted(() => place(false))
  return { style, place }
}

/** FLIP for elements marked data-flip="<id>": call snap() before the DOM changes and play() after */
export function useFlip(root: () => HTMLElement | null | undefined) {
  let before: Map<string, DOMRect> | null = null
  const all = () => [...(root()?.querySelectorAll<HTMLElement>('[data-flip]') ?? [])]
  function snap() {
    if (reduced()) return
    before = new Map(all().map(el => [el.dataset.flip!, el.getBoundingClientRect()]))
  }
  function play() {
    const prev = before
    before = null
    if (!prev) return
    for (const el of all()) {
      const r = el.getBoundingClientRect()
      const p = prev.get(el.dataset.flip!)
      if (!p) {
        el.animate([{ transform: 'translateY(6px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: EASE })
        continue
      }
      // Rects are on screen; the docs stage may scale the screen
      const k = el.offsetWidth ? r.width / el.offsetWidth : 1
      const dx = (p.left - r.left) / k
      const dy = (p.top - r.top) / k
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5)
        el.animate([{ transform: `translate(${dx}px, ${dy}px)`, zIndex: 2 }, { transform: 'none', zIndex: 2 }], { duration: 560, easing: EASE })
    }
  }
  return { snap, play }
}

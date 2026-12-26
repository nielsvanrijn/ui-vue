import { watch } from 'vue'
import type { Ref, WatchSource } from 'vue'

const CLIPS = /hidden|clip|auto|scroll/

/** The box the element can show in: its clipping ancestors, and the viewport sideways */
function roomOf(el: HTMLElement) {
  const room = { top: -Infinity, bottom: Infinity, left: 0, right: document.documentElement.clientWidth }
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const s = getComputedStyle(p)
    const y = CLIPS.test(s.overflowY)
    const x = CLIPS.test(s.overflowX)
    if (!x && !y) continue
    const r = p.getBoundingClientRect()
    if (y) {
      room.top = Math.max(room.top, r.top)
      room.bottom = Math.min(room.bottom, r.bottom)
    }
    if (x) {
      room.left = Math.max(room.left, r.left)
      room.right = Math.min(room.right, r.right)
    }
  }
  return room
}

/**
 * Keeps an absolutely placed pop-out inside whatever clips it (the stage, a scroller):
 * flips it to the other side of its anchor when that side has room, else slides it in.
 * Works through CSS `translate`, on top of the component's own placement and animations.
 */
export function useKeepInside(
  el: Ref<HTMLElement | undefined | null>,
  source: WatchSource | WatchSource[],
  opts: {
    anchor?: () => Element | null | undefined
    gap?: number
    margin?: number
    /** Only slide it sideways: the component places it vertically */
    sideways?: boolean
  } = {},
) {
  // Only something that is cut off moves, and then this far from the edge
  const m = opts.margin ?? 8
  function fit() {
    const node = el.value
    if (!node || typeof window === 'undefined') return
    node.style.translate = ''
    const box = node.getBoundingClientRect()
    if (!box.height) return
    // Scaled ancestors (a zoomed preview) turn local pixels into fewer screen pixels; sizes come
    // from layout, so an enter transition's scale doesn't hide an overflow
    const host = node.offsetParent as HTMLElement | null
    const k = host?.offsetWidth ? host.getBoundingClientRect().width / host.offsetWidth : 1
    const r = { top: box.top, left: box.left, height: node.offsetHeight * k, bottom: box.top + node.offsetHeight * k, right: box.left + node.offsetWidth * k }
    const room = roomOf(node)
    const a = opts.anchor?.()?.getBoundingClientRect()
    const gap = (opts.gap ?? 6) * k
    let dy = 0
    if (!opts.sideways && r.bottom > room.bottom + 0.5) {
      const above = a && r.top >= a.bottom - 1 ? a.top - gap - r.height : NaN
      dy = above >= room.top + m ? above - r.top : room.bottom - m - r.bottom
    }
    else if (!opts.sideways && r.top < room.top - 0.5) {
      const below = a && r.bottom <= a.top + 1 ? a.bottom + gap : NaN
      dy = below + r.height <= room.bottom - m ? below - r.top : room.top + m - r.top
    }
    // Taller than the room: keep its top in view
    if (!opts.sideways && r.top + dy < room.top - 0.5) dy = room.top + m - r.top
    let dx = 0
    if (r.right > room.right + 0.5) dx = room.right - m - r.right
    if (r.left + dx < room.left - 0.5) dx = room.left + m - r.left
    if (!dx && !dy) return
    // Added to a translate the element already has (e.g. Tailwind's -translate-y-full)
    const t = getComputedStyle(node).translate
    const [tx = '0px', ty = '0px'] = t === 'none' ? [] : t.split(' ')
    node.style.translate = `calc(${tx} + ${Math.round(dx / k)}px) calc(${ty} + ${Math.round(dy / k)}px)`
  }
  watch(source, fit, { flush: 'post' })
  return fit
}

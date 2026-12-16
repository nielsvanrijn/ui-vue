export type TooltipSide = 'top' | 'bottom' | 'left' | 'right'
export type TooltipAlign = 'start' | 'center' | 'end'

/** The top layer, so no overflow cuts it and no z-index fights it */
export function showLayer(el: HTMLElement) {
  if ('showPopover' in el && !el.matches(':popover-open')) el.showPopover()
}
export function hideLayer(el: HTMLElement) {
  if ('hidePopover' in el && el.isConnected && el.matches(':popover-open')) el.hidePopover()
}

/**
 * Puts the fixed label next to the trigger: on the preferred side, or the other one when that has more room (beside
 * it with no room either way: above or under it); it is pushed inside the window as a last resort
 */
export function place(el: HTMLElement, trigger: HTMLElement, side: TooltipSide, align: TooltipAlign, gap: number) {
  const pad = 8
  const r = trigger.getBoundingClientRect()
  const vw = document.documentElement.clientWidth || window.innerWidth
  const vh = window.innerHeight
  const w = el.offsetWidth
  const h = el.offsetHeight
  const room = { bottom: vh - r.bottom - gap - pad, top: r.top - gap - pad, right: vw - r.right - gap - pad, left: r.left - gap - pad }
  const flip = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const
  let s: TooltipSide = side
  if (room[s] < (s === 'top' || s === 'bottom' ? h : w) && room[flip[s]] > room[s]) s = flip[s]
  if ((s === 'left' || s === 'right') && room[s] < w) s = room.top >= h || room.top >= room.bottom ? 'top' : 'bottom'
  // start and end follow the reading direction above and below
  const rtl = getComputedStyle(trigger).direction === 'rtl'
  const a = (s === 'top' || s === 'bottom') && rtl && align !== 'center' ? (align === 'start' ? 'end' : 'start') : align
  let top: number
  let left: number
  if (s === 'top' || s === 'bottom') {
    top = s === 'bottom' ? r.bottom + gap : r.top - gap - h
    left = a === 'start' ? r.left : a === 'end' ? r.right - w : r.left + r.width / 2 - w / 2
    left = Math.min(Math.max(pad, left), vw - pad - w)
  }
  else {
    left = s === 'right' ? r.right + gap : r.left - gap - w
    top = a === 'start' ? r.top : a === 'end' ? r.bottom - h : r.top + r.height / 2 - h / 2
    top = Math.min(Math.max(pad, top), Math.max(pad, vh - pad - h))
  }
  el.style.top = `${Math.round(top)}px`
  el.style.left = `${Math.round(left)}px`
  el.dataset.side = s
}

import type { Component, InjectionKey, Ref } from 'vue'

export interface DropdownMenuItem {
  label: string
  /** A second line in a lighter color */
  description?: string
  /** Iconify name for the 16px glyph before the label, e.g. "i-hugeicons-copy-01" */
  icon?: string
  /** A brand mark (Gmail, Slack …) in place of the icon, in its own colors */
  logo?: Component
  /** Shows a check – the item becomes a choice (true or false; leave it out for a plain action) */
  checked?: boolean
  /** How a choice is announced: one of a set (radio, the default) or on/off on its own (checkbox) */
  type?: 'radio' | 'checkbox'
  /** Red text and icon, e.g. Delete */
  danger?: boolean
  /** A keyboard shortcut on the right, e.g. "⌥⌘R" – shown only, wire the keys up yourself */
  shortcut?: string
  /** A line above this item, to group the ones after it */
  divider?: boolean
  /** Shown, but can't be picked; the arrow keys skip it */
  disabled?: boolean
  /** The menu stays open after a pick – for checkboxes you tick several of */
  keepOpen?: boolean
  /** More items that open to the side on hover, →, Enter or Space */
  submenu?: DropdownMenuItem[]
  onSelect?: () => void
}

export type FocusBack = boolean | 'now'

/** The rows of one level that can be focused – not separators, not disabled ones, not a submenu's */
export const itemsOf = (menu: Element | null | undefined) =>
  menu ? [...menu.querySelectorAll<HTMLElement>(':scope > [role^="menuitem"]:not([aria-disabled="true"])')] : []

export function focusRow(row: HTMLElement | null | undefined) {
  if (!row) return
  row.focus({ preventScroll: true })
  row.scrollIntoView?.({ block: 'nearest' })
}

/** The element the panels teleport into instead of the top layer (Nuxt UI's portal target), or null */
export const menuFrameKey: InjectionKey<Ref<HTMLElement | null>> = Symbol('dmc-frame')

/** The top layer, so no overflow cuts it and no z-index fights it */
/** The trigger: the anchor's first control that isn't inside the menu */
export function triggerOf(anchor: HTMLElement | null | undefined, panel: HTMLElement | null | undefined) {
  if (!anchor) return null
  for (const el of anchor.querySelectorAll<HTMLElement>('button, [href], input, [tabindex]')) if (!panel?.contains(el)) return el
  return null
}

/** After a pick the menu is gone – the trigger takes the focus back, unless the pick moved it somewhere (a rename field) */
export const refocus = (trigger: HTMLElement | null) =>
  setTimeout(() => {
    const at = document.activeElement
    if (trigger?.isConnected && (!at || at === document.body)) trigger.focus({ preventScroll: true })
  })

export function showLayer(el: HTMLElement) {
  if ('showPopover' in el && !el.matches(':popover-open')) el.showPopover()
}
export function hideLayer(el: HTMLElement) {
  if ('hidePopover' in el && el.isConnected && el.matches(':popover-open')) el.hidePopover()
}

/**
 * Puts a fixed panel next to a rectangle: on the preferred side, or the other one when that has more room; the
 * edge it lines up with switches when it would stick out, and it is pushed inside the window as a last resort.
 * Too tall for the room it gets: it scrolls.
 */
export function place(el: HTMLElement, rect: DOMRect, side: 'top' | 'bottom' | 'left' | 'right', align: 'start' | 'end', gap: number, frame?: HTMLElement | null) {
  const pad = 8
  // In a frame (possibly scaled) the panel works in the frame's own pixels and stays within its box
  let r = rect
  let [x0, y0, vw, vh] = [0, 0, document.documentElement.clientWidth || window.innerWidth, window.innerHeight]
  if (frame) {
    // A fixed probe beside the panel finds its containing block's origin; the panel itself may be mid-animation
    const probe = document.createElement('div')
    probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0'
    el.before(probe)
    const o = probe.getBoundingClientRect()
    probe.remove()
    const f = frame.getBoundingClientRect()
    const k = frame.offsetWidth ? f.width / frame.offsetWidth : 1
    r = new DOMRect((rect.left - o.left) / k, (rect.top - o.top) / k, rect.width / k, rect.height / k)
    ;[x0, y0, vw, vh] = [(f.left - o.left) / k, (f.top - o.top) / k, (f.right - o.left) / k, (f.bottom - o.top) / k]
  }
  // The trigger's width, for a menu as wide as its field: min-width: var(--dmc-trigger-w)
  el.style.setProperty('--dmc-trigger-w', `${Math.round(r.width)}px`)
  el.style.maxHeight = ''
  const w = el.offsetWidth
  const h = el.offsetHeight
  const room = { bottom: vh - r.bottom - gap - pad, top: r.top - y0 - gap - pad, right: vw - r.right - gap - pad, left: r.left - x0 - gap - pad }
  const flip = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const
  let s: keyof typeof room = side
  let a = align
  let top: number
  let left: number
  const vertical = s === 'top' || s === 'bottom'
  if (room[s] < (vertical ? h : w) && room[flip[s]] > room[s]) s = flip[s]
  if (!vertical && room[s] < w) {
    // No room beside it on a narrow screen: under the row, a little indented
    s = 'bottom'
    top = r.bottom - 2
    left = Math.min(Math.max(x0 + pad, r.left + 16), vw - pad - w)
    el.style.maxHeight = `${Math.max(120, vh - top - pad)}px`
  }
  else if (s === 'top' || s === 'bottom') {
    const fit = Math.min(h, Math.max(120, room[s]))
    top = s === 'bottom' ? r.bottom + gap : r.top - gap - fit
    left = a === 'start' ? r.left : r.right - w
    if (a === 'start' && left + w > vw - pad && r.right - w >= x0 + pad) {
      a = 'end'
      left = r.right - w
    }
    else if (a === 'end' && left < x0 + pad && r.left + w <= vw - pad) {
      a = 'start'
      left = r.left
    }
    left = Math.min(Math.max(x0 + pad, left), vw - pad - w)
    if (h > fit) el.style.maxHeight = `${fit}px`
  }
  else {
    left = s === 'right' ? r.right + gap : r.left - gap - w
    top = a === 'start' ? r.top : r.bottom - h
    if (top + h > vh - pad) top = Math.max(y0 + pad, vh - pad - h)
    if (top < y0 + pad) top = y0 + pad
    if (h > vh - y0 - 2 * pad) el.style.maxHeight = `${vh - y0 - 2 * pad}px`
  }
  el.style.top = `${Math.round(top)}px`
  el.style.left = `${Math.round(left)}px`
  el.dataset.side = s
  el.dataset.align = a
}

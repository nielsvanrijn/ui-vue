<script lang="ts">
/** How long a finger rests before the menu opens, and how far it may drift meanwhile */
const PRESS = 500
const SLOP = 10

/** Shift F10 and the menu key open it from the keyboard */
const isMenuKey = (e: KeyboardEvent) => e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')

const FOCUSABLE = 'button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])'

/** Text fields keep the browser's menu – paste, spelling, autofill */
const editable = (el: Element | null) => !!el?.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')

/** After a pick the menu is gone – the focus goes back to where it was, unless the pick moved it somewhere */
const refocus = (back: HTMLElement | null) =>
  setTimeout(() => {
    const at = document.activeElement
    if (back?.isConnected && (!at || at === document.body)) back.focus({ preventScroll: true })
  })

interface At { x: number, y: number, target: HTMLElement, back: HTMLElement | null, keyboard: boolean, n: number }
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, shallowRef, useAttrs, useId, watch } from 'vue'
import ContextMenuLevel from './ContextMenuLevel.vue'
import { focusRow, hideLayer, itemsOf, place, showLayer, type ContextMenuItem, type FocusBack } from './menu'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
  /**
   * The items – or a function that builds them for the element under the pointer (or the focused one), so one menu
   * can cover a whole list. No items: the browser's own menu shows
   */
  items: ContextMenuItem[] | ((target: HTMLElement) => ContextMenuItem[])
  /** A small heading above the items – it also names the menu */
  title?: string
  /** Names the menu when there is no title */
  ariaLabel?: string
  /** Never opens – the browser's own menu shows */
  disabled?: boolean
  /** The menu's width – by default it fits its items (at least 168px) */
  width?: number | string
  /** Classes on the menu panel */
  menuClass?: string
  /** The element of the area it opens on; the slot goes inside */
  as?: string
}>(), { ariaLabel: 'Actions', as: 'div' })
const emit = defineEmits<{
  /** When it opens (with the element it opened on) and when it closes – e.g. to mark the row it is about */
  openChange: [open: boolean, target: HTMLElement | null]
}>()
defineSlots<{ default?: () => unknown }>()

const attrs = useAttrs()
const uid = useId()
const area = shallowRef<HTMLElement>()
const panel = shallowRef<HTMLElement>()
const at = shallowRef<At | null>(null)
let count = 0
// The keyboard and a long press open it themselves – the browser's contextmenu event that may follow is swallowed
let handled = 0
let press: { timer: ReturnType<typeof setTimeout>, x: number, y: number } | null = null

function build(target: HTMLElement) {
  const list = typeof props.items === 'function' ? props.items(target) : props.items
  return Array.isArray(list) ? list.filter(Boolean) : []
}
const list = computed(() => (at.value ? build(at.value.target) : []))

function openAt(x: number, y: number, target: HTMLElement, keyboard = false) {
  if (props.disabled || !build(target).length) return false
  const now = document.activeElement as HTMLElement | null
  const root = area.value
  // The focus comes back here when it closes: what had it inside the area, or the control that was clicked, or the area
  const hit = target.closest<HTMLElement>(FOCUSABLE)
  const back = now && root?.contains(now) ? now : hit && root?.contains(hit) ? hit : root && root.tabIndex >= 0 ? root : null
  at.value = { x, y, target, back, keyboard, n: ++count }
  emit('openChange', true, target)
  return true
}

function close(focusBack: FocusBack) {
  const back = at.value?.back ?? null
  if (focusBack === 'now') back?.focus({ preventScroll: true })
  at.value = null
  emit('openChange', false, null)
  if (focusBack === true) refocus(back)
}

function endPress() {
  clearTimeout(press?.timer)
  press = null
}

function onContextmenu(e: MouseEvent) {
  if (Date.now() - handled < 600) return e.preventDefault()
  const target = e.target as HTMLElement
  if (e.defaultPrevented || props.disabled || editable(target)) return
  // Android sends its own contextmenu on a long press – the press timer then stands down
  const touch = !!press
  endPress()
  if (openAt(e.clientX, e.clientY, target)) {
    e.preventDefault()
    if (touch) handled = Date.now()
  }
}
function onKeydown(e: KeyboardEvent) {
  if (e.defaultPrevented || !isMenuKey(e) || props.disabled) return
  const target = e.target as HTMLElement
  if (editable(target)) return
  // Opens at the focused element, a little in from its corner
  const r = target.getBoundingClientRect()
  const rtl = getComputedStyle(target).direction === 'rtl'
  const x = rtl ? r.right - Math.min(12, r.width / 2) : r.left + Math.min(12, r.width / 2)
  if (openAt(x, r.top + Math.min(r.height, 26), target, true)) {
    e.preventDefault()
    handled = Date.now()
  }
}
// A long press on a touch screen
function onPointerdown(e: PointerEvent) {
  endPress()
  if (e.defaultPrevented || e.pointerType !== 'touch' || props.disabled || editable(e.target as Element)) return
  const target = e.target as HTMLElement
  const { clientX: x, clientY: y } = e
  press = {
    x,
    y,
    timer: setTimeout(() => {
      press = null
      if (openAt(x, y, target)) handled = Date.now()
    }, PRESS),
  }
}
function onPointermove(e: PointerEvent) {
  if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > SLOP) endPress()
}
// The tap that ends a long press doesn't also press what is under the finger
function onClickCapture(e: MouseEvent) {
  if (Date.now() - handled < 600) {
    e.preventDefault()
    e.stopPropagation()
  }
}

/* The open menu: into the top layer at the pointer, its corner on the point or turned to whichever side has room */
let detach: (() => void) | undefined
function attach() {
  const el = panel.value
  const a = at.value
  if (!el || !a) return
  showLayer(el)
  const rtl = getComputedStyle(a.target).direction === 'rtl'
  const update = () => place(el, new DOMRect(a.x, a.y, 0, 0), 'bottom', rtl ? 'end' : 'start', 0)
  update()
  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
  ro?.observe(el)

  // The focus moves in: onto the menu after a pointer (nothing looks picked yet), onto the first item from the keyboard
  const menu = el.querySelector<HTMLElement>(':scope > .ctxc__list')
  if (menu) {
    if (a.keyboard) focusRow(itemsOf(menu)[0] ?? menu)
    else menu.focus({ preventScroll: true })
  }

  // A press elsewhere, a scroll that moves the area, resizing or leaving the window closes it
  const inside = (t: EventTarget | null) => t instanceof Node && el.contains(t)
  const down = (e: PointerEvent) => !inside(e.target) && close(false)
  const scroll = (e: Event) => {
    const t = e.target
    if (inside(t)) return
    if (t === document || (t instanceof Node && t.contains(a.target))) close(false)
  }
  const away = () => close(false)
  document.addEventListener('pointerdown', down, true)
  window.addEventListener('scroll', scroll, true)
  window.addEventListener('resize', away)
  window.addEventListener('blur', away)
  detach = () => {
    ro?.disconnect()
    document.removeEventListener('pointerdown', down, true)
    window.removeEventListener('scroll', scroll, true)
    window.removeEventListener('resize', away)
    window.removeEventListener('blur', away)
    hideLayer(el)
    detach = undefined
  }
}
watch(at, () => {
  detach?.()
  if (at.value) nextTick(attach)
})
onBeforeUnmount(() => {
  detach?.()
  endPress()
})

// It sits beside the area in the tree – its clicks and right-clicks stop here instead of reaching the area's parents
const stop = (e: Event) => e.stopPropagation()
function onPanelContextmenu(e: MouseEvent) {
  e.preventDefault()
  e.stopPropagation()
}

const areaStyle = computed(() => (props.disabled ? undefined : { WebkitTouchCallout: 'none' }))

defineExpose({
  /** Opens the menu at a point (window coordinates) for an element in the area, e.g. for a demo or a ⋯ button */
  open: (target: HTMLElement, x?: number, y?: number) => {
    const r = target.getBoundingClientRect()
    return openAt(x ?? r.left + r.width / 2, y ?? r.top + r.height / 2, target)
  },
  close: () => at.value && close(false),
})
</script>

<template>
  <component
    :is="as"
    v-bind="attrs"
    ref="area"
    :style="areaStyle"
    @contextmenu="onContextmenu"
    @keydown="onKeydown"
    @pointerdown="onPointerdown"
    @pointermove="onPointermove"
    @pointerup="endPress"
    @pointercancel="endPress"
    @click.capture="onClickCapture"
  >
    <slot />
  </component>
  <div
    v-if="at && list.length"
    :key="at.n"
    ref="panel"
    class="ctxc ctxc__panel"
    :class="menuClass"
    popover="manual"
    :style="width != null ? { width: typeof width === 'number' ? `${width}px` : width, maxWidth: 'calc(100vw - 16px)' } : undefined"
    @click="stop"
    @dblclick="stop"
    @pointerdown="stop"
    @mousedown="stop"
    @contextmenu="onPanelContextmenu"
  >
    <span v-if="title" :id="`${uid}-title`" class="ctxc__title">{{ title }}</span>
    <ContextMenuLevel
      :id="`${uid}-menu`"
      :items="list"
      :labelled-by="title ? `${uid}-title` : undefined"
      :label="title ? undefined : ariaLabel"
      :on-pick="() => close(true)"
      :on-close="close"
    />
  </div>
</template>

<style>
/* Colors and motion as variables – override them on .ctxc */
.ctxc {
  --ctxc-surface: #fff;
  --ctxc-ink: rgba(0, 0, 0, 0.88);
  --ctxc-text: rgba(0, 0, 0, 0.61);
  --ctxc-icon: rgba(0, 0, 0, 0.45);
  --ctxc-faint: rgba(0, 0, 0, 0.27);
  --ctxc-line: rgba(0, 0, 0, 0.06);
  --ctxc-glow: rgba(0, 0, 0, 0.035);
  --ctxc-danger: #f04438;
  --ctxc-danger-glow: color-mix(in srgb, #f04438 8%, transparent);
  --ctxc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 12px 32px -8px rgba(0, 0, 0, 0.16);
  --ctxc-focus: rgba(0, 96, 226, 0.7);
  --ctxc-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --ctxc-radius: 12px;
  --ctxc-row-radius: 8px;
}
.dark .ctxc {
  --ctxc-surface: #1b1b1e;
  --ctxc-ink: rgba(255, 255, 255, 0.9);
  --ctxc-text: rgba(255, 255, 255, 0.62);
  --ctxc-icon: rgba(255, 255, 255, 0.45);
  --ctxc-faint: rgba(255, 255, 255, 0.28);
  --ctxc-line: rgba(255, 255, 255, 0.08);
  --ctxc-glow: rgba(255, 255, 255, 0.06);
  --ctxc-danger: #ff6b5f;
  --ctxc-danger-glow: color-mix(in srgb, #ff6b5f 14%, transparent);
  --ctxc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 12px 32px -8px rgba(0, 0, 0, 0.6);
  --ctxc-focus: rgba(77, 141, 255, 0.8);
  color-scheme: dark;
}

/* The menu: a white card in the top layer, a 0.5px edge and a soft drop */
.ctxc__panel {
  position: fixed;
  inset: auto;
  z-index: 1000;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  min-width: 168px;
  /* Fits its content up to 320px – long items shorten with … instead of stretching it; the width prop lifts the cap */
  max-width: min(320px, calc(100vw - 16px));
  max-height: calc(100dvh - 16px);
  margin: 0;
  padding: 4px;
  border: 0;
  border-radius: var(--ctxc-radius);
  background: var(--ctxc-surface);
  box-shadow: var(--ctxc-shadow);
  color: var(--ctxc-ink);
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  text-align: start;
  overflow: visible;
  -webkit-font-smoothing: antialiased;
  transform-origin: top left;
  animation: ctxc-in 220ms var(--ctxc-ease) backwards;
}
.ctxc__panel::backdrop { display: none; }
.ctxc__panel[data-align="end"] { transform-origin: top right; }
.ctxc__panel[data-side="top"] { transform-origin: bottom left; animation-name: ctxc-in-up; }
.ctxc__panel[data-side="top"][data-align="end"] { transform-origin: bottom right; }
.ctxc__panel[data-side="right"] { transform-origin: top left; animation-name: ctxc-in-side; animation-duration: 160ms; }
.ctxc__panel[data-side="left"] { transform-origin: top right; animation-name: ctxc-in-side; animation-duration: 160ms; }

.ctxc__title { display: block; flex: none; padding: 6px 10px 4px; font-size: 12px; line-height: 16px; font-weight: 500; color: var(--ctxc-faint); }

.ctxc__list {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
  gap: 1px;
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
.ctxc__list:focus { outline: none; }

/* One soft highlight that glides between the rows */
.ctxc__glow {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  border-radius: var(--ctxc-row-radius);
  background: var(--ctxc-glow);
  pointer-events: none;
  transition: transform 180ms var(--ctxc-ease), height 180ms var(--ctxc-ease), background-color 120ms ease;
}
.ctxc__glow[data-danger] { background: var(--ctxc-danger-glow); }

.ctxc__item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 9px;
  box-sizing: border-box;
  min-width: 0;
  min-height: 32px;
  padding: 0 10px;
  border-radius: var(--ctxc-row-radius);
  color: var(--ctxc-text);
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: color 120ms ease;
}
.ctxc__item[data-rich] { min-height: 44px; padding: 6px 10px; }
.ctxc__item:focus { outline: none; color: var(--ctxc-ink); }
.ctxc__item:focus-visible { outline: 2px solid var(--ctxc-focus); outline-offset: -2px; }
/* The item whose submenu is open keeps a highlight while the focus is in the submenu */
.ctxc__item[data-open] { color: var(--ctxc-ink); }
.ctxc__item[data-open]:not(:focus) { background: var(--ctxc-glow); }
.ctxc__item[aria-checked="true"] { color: var(--ctxc-ink); font-weight: 500; }
.ctxc__item[data-danger], .ctxc__item[data-danger]:focus { color: var(--ctxc-danger); }
.ctxc__item[aria-disabled="true"] { color: var(--ctxc-faint); cursor: default; }

.ctxc__icon { display: grid; flex: none; place-items: center; width: 16px; height: 16px; color: var(--ctxc-icon); transition: color 120ms ease; }
.ctxc__icon > svg, .ctxc__icon > .iconify { display: block; width: 15px; height: 15px; }
.ctxc__icon[data-logo] > svg, .ctxc__icon[data-logo] > img { width: 14px; height: 14px; }
.ctxc__item:focus .ctxc__icon:not([data-logo]), .ctxc__item[data-open] .ctxc__icon:not([data-logo]) { color: var(--ctxc-ink); }
.ctxc__item[data-danger] .ctxc__icon { color: var(--ctxc-danger); }
.ctxc__item[aria-disabled="true"] .ctxc__icon { opacity: 0.5; color: var(--ctxc-icon); }

/* Long names stay on one line – the full name on hover */
.ctxc__label { display: grid; flex: 1; gap: 1px; min-width: 0; }
.ctxc__text, .ctxc__desc { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.ctxc__desc { font-size: 12px; line-height: 16px; font-weight: 400; color: var(--ctxc-faint); }

.ctxc__kbd { flex: none; padding-left: 16px; font: inherit; font-size: 12px; font-weight: 400; letter-spacing: 0.04em; color: var(--ctxc-faint); }
.ctxc__more, .ctxc__check { display: grid; flex: none; place-items: center; width: 14px; height: 14px; }
.ctxc__more { color: var(--ctxc-faint); }
.ctxc__check { color: var(--ctxc-ink); }
.ctxc__more > .iconify, .ctxc__check > svg { display: block; width: 14px; height: 14px; }
.ctxc__tick { stroke-dasharray: 1; animation: ctxc-draw 280ms 40ms var(--ctxc-ease) backwards; }

.ctxc__sep { display: block; height: 1px; margin: 4px 6px; background: var(--ctxc-line); }

@keyframes ctxc-in { from { opacity: 0; transform: scale(0.96) translateY(-4px); } }
@keyframes ctxc-in-up { from { opacity: 0; transform: scale(0.96) translateY(4px); } }
@keyframes ctxc-in-side { from { opacity: 0; transform: scale(0.98); } }
@keyframes ctxc-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }

@media (pointer: coarse) {
  .ctxc__item { min-height: 40px; }
  .ctxc__item[data-rich] { min-height: 48px; }
}
@media (prefers-reduced-motion: reduce) {
  .ctxc__panel, .ctxc__tick { animation-duration: 1ms; }
  .ctxc__glow, .ctxc__item, .ctxc__icon { transition-duration: 1ms; }
}
</style>

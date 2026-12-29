<script lang="ts">
export type PopoverSide = 'bottom' | 'top' | 'right' | 'left'
export type PopoverAlign = 'start' | 'center' | 'end'

export interface PopoverProps {
  /** Controlled open state, for v-model:open */
  open?: boolean
  defaultOpen?: boolean
  /** Where it opens; it flips to the other side when there is no room */
  side?: PopoverSide
  /** Which edges line up: start (left, or top beside it) · center · end */
  align?: PopoverAlign
  /** Gap to the trigger in px */
  offset?: number
  /** The element it is attached to – by default its parent element (wrap trigger and Popover in one element) */
  anchor?: HTMLElement | null
  /** A heading at the top – it also names the popover; the title slot overrides it */
  title?: string
  /** A quiet line under the title – read out with it */
  description?: string
  /** The card's width – by default it fits its content, up to 360px */
  width?: number | string
  /** Moves the focus to the first control inside when it opens (or onto the card when there is none) */
  focusOnOpen?: boolean
  /** Only the placing and the open/close: no card, padding or type of its own – your class draws it */
  unstyled?: boolean
  role?: string
}

/** The first control inside that is shown and reachable by Tab */
function firstControl(root: Element) {
  return [...root.querySelectorAll<HTMLElement>('input, textarea, select, button, [href], [tabindex]')].find(
    el => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled && el.getClientRects().length > 0,
  )
}

/** The trigger: the anchor itself when it is a control, or its first control that isn't inside the popover */
function triggerOf(anchor: HTMLElement | null, panel: HTMLElement | null | undefined) {
  if (!anchor) return null
  if (anchor.matches('button, [href], input, [tabindex]')) return anchor
  for (const el of anchor.querySelectorAll<HTMLElement>('button, [href], input, [tabindex]')) if (!panel?.contains(el)) return el
  return null
}

/** Back to the trigger – unless something inside moved the focus somewhere on purpose */
function refocus(trigger: HTMLElement | null) {
  setTimeout(() => {
    const at = document.activeElement
    if (trigger?.isConnected && (!at || at === document.body)) trigger.focus({ preventScroll: true })
  })
}

/** The top layer, so no overflow cuts it and no z-index fights it */
function showLayer(el: HTMLElement) {
  if ('showPopover' in el && !el.matches(':popover-open')) el.showPopover()
}
function hideLayer(el: HTMLElement) {
  if ('hidePopover' in el && el.isConnected && el.matches(':popover-open')) el.hidePopover()
}

/**
 * Puts the fixed card next to a rectangle: on the preferred side, or the other one when that has more room; the edge
 * it lines up with switches when it would stick out, and it is pushed inside the window as a last resort. Too tall
 * for the room it gets: it scrolls.
 */
function place(el: HTMLElement, r: DOMRect, side: PopoverSide, align: PopoverAlign, gap: number) {
  const pad = 8
  const vw = document.documentElement.clientWidth || window.innerWidth
  const vh = window.innerHeight
  el.style.maxHeight = ''
  const w = el.offsetWidth
  const h = el.offsetHeight
  const room = { bottom: vh - r.bottom - gap - pad, top: r.top - gap - pad, right: vw - r.right - gap - pad, left: r.left - gap - pad }
  const flip = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const
  let s: PopoverSide = side
  let a = align
  if (room[s] < (s === 'top' || s === 'bottom' ? h : w) && room[flip[s]] > room[s]) s = flip[s]
  // Beside it but no room either way (a phone): under it instead
  if ((s === 'left' || s === 'right') && room[s] < w) s = room.bottom >= room.top ? 'bottom' : 'top'
  let top: number
  let left: number
  if (s === 'top' || s === 'bottom') {
    const fit = Math.min(h, Math.max(120, room[s]))
    top = s === 'bottom' ? r.bottom + gap : r.top - gap - fit
    left = a === 'start' ? r.left : a === 'end' ? r.right - w : r.left + r.width / 2 - w / 2
    if (a === 'start' && left + w > vw - pad && r.right - w >= pad) {
      a = 'end'
      left = r.right - w
    }
    else if (a === 'end' && left < pad && r.left + w <= vw - pad) {
      a = 'start'
      left = r.left
    }
    left = Math.min(Math.max(pad, left), vw - pad - w)
    if (h > fit) el.style.maxHeight = `${fit}px`
  }
  else {
    left = s === 'right' ? r.right + gap : r.left - gap - w
    top = a === 'start' ? r.top : a === 'end' ? r.bottom - h : r.top + r.height / 2 - h / 2
    if (a === 'start' && top + h > vh - pad && r.bottom - h >= pad) {
      a = 'end'
      top = r.bottom - h
    }
    else if (a === 'end' && top < pad && r.top + h <= vh - pad) {
      a = 'start'
      top = r.top
    }
    top = Math.min(Math.max(pad, top), Math.max(pad, vh - pad - h))
    if (h > vh - 2 * pad) el.style.maxHeight = `${vh - 2 * pad}px`
  }
  el.style.top = `${Math.round(top)}px`
  el.style.left = `${Math.round(left)}px`
  el.dataset.side = s
  el.dataset.align = a
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useAttrs, useId, useSlots, watch } from 'vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<PopoverProps>(), {
  open: undefined,
  defaultOpen: false,
  side: 'bottom',
  align: 'start',
  offset: 6,
  anchor: undefined,
  focusOnOpen: true,
  unstyled: false,
  role: 'dialog',
})
const emit = defineEmits<{
  'update:open': [open: boolean]
  /** A press outside, Escape, or the focus leaving trigger and popover */
  'close': []
}>()
const slots = useSlots()
defineSlots<{ default?: () => unknown, title?: () => unknown, description?: () => unknown }>()
// class, style and aria-* go on the card
const attrs = useAttrs()

const uid = useId()
const titleId = `${uid}-title`
const descId = `${uid}-desc`
const panel = shallowRef<HTMLDivElement>()
const own = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? own.value)
const mounted = ref(false)
// Open from the start (a demo, a restored view) leaves the focus where it is – only an opening moves it
let wasClosed = !isOpen.value

function close() {
  if (props.open === undefined) own.value = false
  emit('update:open', false)
  emit('close')
}

const anchorEl = () => props.anchor ?? panel.value?.parentElement ?? null
const inside = (n: Node | null) => !!n && (!!panel.value?.contains(n) || !!anchorEl()?.contains(n))

let detach: (() => void) | undefined
function attach() {
  const el = panel.value
  if (!el) return
  // Into the top layer and next to the anchor; it follows on scroll and resize
  showLayer(el)
  const update = () => {
    const a = anchorEl()
    if (a) place(el, a.getBoundingClientRect(), props.side, props.align, props.offset)
  }
  update()
  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
  ro?.observe(el)

  // The focus moves in; however it closes, if the focus was inside, the trigger gets it back
  if (props.focusOnOpen && wasClosed && !el.contains(document.activeElement)) (firstControl(el) ?? el).focus({ preventScroll: true })
  wasClosed = false
  const trigger = triggerOf(anchorEl(), el)
  let within = el.contains(document.activeElement)
  const into = () => (within = true)
  const away = (e: FocusEvent) => (within = !!e.relatedTarget && el.contains(e.relatedTarget as Node))

  const down = (e: PointerEvent) => {
    if (!inside(e.target as Node)) close()
  }
  // Caught first (window, capture), so a page's own Escape doesn't fire as well
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return
    // A menu or another popover opened from inside this one closes first
    const layer = (e.target as Element | null)?.closest?.('[popover]')
    if (layer && layer !== el && el.contains(layer)) return
    e.preventDefault()
    e.stopPropagation()
    const back = inside(document.activeElement)
    const t = triggerOf(anchorEl(), el)
    close()
    if (back) t?.focus({ preventScroll: true })
  }
  // Tabbing out of the trigger and the popover closes it
  const out = (e: FocusEvent) => {
    const to = e.relatedTarget as Node | null
    if (inside(e.target as Node) && to && !inside(to)) close()
  }

  window.addEventListener('resize', update)
  window.addEventListener('scroll', update, true)
  el.addEventListener('focusin', into)
  el.addEventListener('focusout', away)
  document.addEventListener('pointerdown', down, true)
  window.addEventListener('keydown', key, true)
  document.addEventListener('focusout', out)
  detach = () => {
    window.removeEventListener('resize', update)
    window.removeEventListener('scroll', update, true)
    el.removeEventListener('focusin', into)
    el.removeEventListener('focusout', away)
    document.removeEventListener('pointerdown', down, true)
    window.removeEventListener('keydown', key, true)
    document.removeEventListener('focusout', out)
    ro?.disconnect()
    hideLayer(el)
    if (within) refocus(trigger)
  }
}
function release() {
  detach?.()
  detach = undefined
}

// Runs before the DOM update, so a closing card is still there to clean up
watch([isOpen, mounted], async ([open, ready]) => {
  release()
  if (!open) wasClosed = true
  if (!open || !ready) return
  await nextTick()
  if (isOpen.value && !detach) attach()
}, { immediate: true })
watch(() => [props.side, props.align, props.offset], () => {
  const el = panel.value
  const a = anchorEl()
  if (el && a && detach) place(el, a.getBoundingClientRect(), props.side, props.align, props.offset)
})

onMounted(() => (mounted.value = true))
onBeforeUnmount(release)

const hasTitle = computed(() => !!props.title || !!slots.title)
const hasDesc = computed(() => !!props.description || !!slots.description)
const panelStyle = computed(() => [
  props.width != null ? { width: typeof props.width === 'number' ? `${props.width}px` : props.width, maxWidth: 'calc(100vw - 16px)' } : undefined,
  attrs.style as never,
])
</script>

<template>
  <div
    v-if="isOpen && mounted"
    v-bind="attrs"
    ref="panel"
    class="popc"
    :data-unstyled="unstyled || undefined"
    :role="role"
    :aria-labelledby="hasTitle ? titleId : (attrs['aria-labelledby'] as string | undefined)"
    :aria-describedby="hasDesc ? descId : (attrs['aria-describedby'] as string | undefined)"
    tabindex="-1"
    popover="manual"
    :data-side="side"
    :data-align="align"
    :style="panelStyle"
  >
    <div v-if="hasTitle || hasDesc" class="popc__head">
      <p v-if="hasTitle" :id="titleId" class="popc__title">
        <slot name="title">{{ title }}</slot>
      </p>
      <p v-if="hasDesc" :id="descId" class="popc__desc">
        <slot name="description">{{ description }}</slot>
      </p>
    </div>
    <slot />
  </div>
</template>

<style>
/* Colors and motion as variables – override them on .popc */
.popc {
  --popc-surface: #ffffff;
  --popc-strong: #000000;
  --popc-ink: rgba(0, 0, 0, 0.88);
  --popc-muted: rgba(0, 0, 0, 0.45);
  --popc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 12px 32px -8px rgba(0, 0, 0, 0.16);
  --popc-ease: cubic-bezier(0.22, 1, 0.36, 1);

  /* A card in the top layer: a 0.5px edge and a soft drop */
  position: fixed;
  inset: auto;
  z-index: 1000;
  display: block;
  box-sizing: border-box;
  max-height: calc(100dvh - 16px);
  margin: 0;
  border: 0;
  transform-origin: top left;
  animation: popc-in 220ms var(--popc-ease) backwards;
  max-width: calc(100vw - 16px);
}
.dark .popc {
  --popc-surface: #1b1b1e;
  --popc-strong: #ffffff;
  --popc-ink: rgba(255, 255, 255, 0.9);
  --popc-muted: rgba(255, 255, 255, 0.46);
  --popc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 12px 32px -8px rgba(0, 0, 0, 0.6);
  color-scheme: dark;
}
/* Unstyled: the browser's popover look switched off at no weight, so any class of yours wins */
:where(.popc) { padding: 0; background: none; color: inherit; overflow: visible; }
.popc:not([data-unstyled]) {
  /* Fits its content up to 360px – the width prop lifts the cap */
  max-width: min(360px, calc(100vw - 16px));
  padding: 14px;
  border-radius: 12px;
  background: var(--popc-surface);
  box-shadow: var(--popc-shadow);
  color: var(--popc-ink);
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  text-align: start;
  overflow: auto;
  overscroll-behavior: contain;
  -webkit-font-smoothing: antialiased;
}
.popc::backdrop { display: none; }
.popc:focus { outline: none; }
.popc *, .popc *::before, .popc *::after { box-sizing: border-box; }

/* It grows out of the side and edge it is attached to */
.popc[data-align="end"] { transform-origin: top right; }
.popc[data-align="center"] { transform-origin: top center; }
.popc[data-side="top"] { transform-origin: bottom left; animation-name: popc-in-up; }
.popc[data-side="top"][data-align="end"] { transform-origin: bottom right; }
.popc[data-side="top"][data-align="center"] { transform-origin: bottom center; }
.popc[data-side="right"] { transform-origin: top left; animation-name: popc-in-right; }
.popc[data-side="right"][data-align="end"] { transform-origin: bottom left; }
.popc[data-side="right"][data-align="center"] { transform-origin: center left; }
.popc[data-side="left"] { transform-origin: top right; animation-name: popc-in-left; }
.popc[data-side="left"][data-align="end"] { transform-origin: bottom right; }
.popc[data-side="left"][data-align="center"] { transform-origin: center right; }

.popc__head { display: grid; gap: 2px; min-width: 0; }
.popc__head:not(:last-child) { margin-bottom: 12px; }
.popc__title { margin: 0; font-weight: 500; color: var(--popc-strong); overflow-wrap: anywhere; }
.popc__desc { margin: 0; font-size: 12px; line-height: 16px; color: var(--popc-muted); overflow-wrap: anywhere; }

@keyframes popc-in { from { opacity: 0; transform: scale(0.96) translateY(-4px); } }
@keyframes popc-in-up { from { opacity: 0; transform: scale(0.96) translateY(4px); } }
@keyframes popc-in-right { from { opacity: 0; transform: scale(0.96) translateX(-4px); } }
@keyframes popc-in-left { from { opacity: 0; transform: scale(0.96) translateX(4px); } }

@media (pointer: coarse) {
  .popc { padding: 16px; font-size: 15px; line-height: 22px; }
  .popc__desc { font-size: 13px; line-height: 18px; }
}
@media (prefers-reduced-motion: reduce) {
  .popc { animation-duration: 1ms; }
}
</style>

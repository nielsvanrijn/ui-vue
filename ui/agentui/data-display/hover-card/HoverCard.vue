<script lang="ts">
export type HoverCardSide = 'top' | 'bottom' | 'left' | 'right'
export type HoverCardAlign = 'start' | 'center' | 'end'
type Side = HoverCardSide
type Align = HoverCardAlign

export interface HoverCardProps {
  /** Where it opens; it flips to the other side when there is no room */
  side?: Side
  /** Which edges line up: start (left, or top beside it) · center · end – start and end follow the reading direction */
  align?: Align
  /** Gap to the trigger in px */
  offset?: number
  /** How long the pointer rests (or the keyboard focus stays) before it opens, in ms */
  openDelay?: number
  /** How long it stays after the pointer leaves trigger and card, in ms */
  closeDelay?: number
  /** The card's width – by default it fits its content, up to 320px */
  width?: number | string
  /** Never opens */
  disabled?: boolean
  /** Controlled open state, for v-model:open */
  open?: boolean
  defaultOpen?: boolean
}
interface Point { x: number, y: number }

/** Only one card at a time on the page */
const group: { current: { close: () => void } | null } = { current: null }

/** The convex hull of a few points (monotone chain) – the corridor from the exit point to the card */
function hull(points: Point[]) {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
  const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const lower: Point[] = []
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, q) <= 0) lower.pop()
    lower.push(q)
  }
  const upper: Point[] = []
  for (const q of [...p].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, q) <= 0) upper.pop()
    upper.push(q)
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1))
}

/** Inside the convex polygon, with a few px to spare for a shaky hand */
function inHull(poly: Point[], x: number, y: number) {
  if (poly.length < 3) return false
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!
    const b = poly[(i + 1) % poly.length]!
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
    if (((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)) / len < -4) return false
  }
  return true
}

/** The top layer, so no overflow cuts it and no z-index fights it */
function showLayer(el: HTMLElement) {
  if ('showPopover' in el && !el.matches(':popover-open')) el.showPopover()
}
function hideLayer(el: HTMLElement) {
  if ('hidePopover' in el && el.isConnected && el.matches(':popover-open')) el.hidePopover()
}

/**
 * Puts the fixed card next to the trigger: on the preferred side, or the other one when that has more room; the edge
 * it lines up with switches when it would stick out, and it is pushed inside the window as a last resort.
 */
function place(el: HTMLElement, trigger: HTMLElement, side: Side, align: Align, gap: number) {
  const pad = 8
  const r = trigger.getBoundingClientRect()
  const vw = document.documentElement.clientWidth || window.innerWidth
  const vh = window.innerHeight
  el.style.maxHeight = ''
  const w = el.offsetWidth
  const h = el.offsetHeight
  const room = { bottom: vh - r.bottom - gap - pad, top: r.top - gap - pad, right: vw - r.right - gap - pad, left: r.left - gap - pad }
  const flip = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const
  let s: Side = side
  if (room[s] < (s === 'top' || s === 'bottom' ? h : w) && room[flip[s]] > room[s]) s = flip[s]
  if ((s === 'left' || s === 'right') && room[s] < w) s = room.bottom >= room.top ? 'bottom' : 'top'
  // start and end follow the reading direction above and below
  const rtl = getComputedStyle(trigger).direction === 'rtl'
  let a: Align = (s === 'top' || s === 'bottom') && rtl && align !== 'center' ? (align === 'start' ? 'end' : 'start') : align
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
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useAttrs, useSlots, watch } from 'vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<HoverCardProps>(), {
  side: 'bottom',
  align: 'start',
  offset: 8,
  openDelay: 600,
  closeDelay: 300,
  disabled: false,
  open: undefined,
  defaultOpen: false,
})
const emit = defineEmits<{ 'update:open': [open: boolean] }>()
const slots = useSlots()
defineSlots<{
  /** Exactly one element that takes focus – usually a link or a button with a name */
  default: () => unknown
  /** What the card shows – a name, a line, a few facts, a link to the full page */
  content?: () => unknown
}>()
// class and style go on the card
const attrs = useAttrs()

const anchor = shallowRef<HTMLElement>()
const card = shallowRef<HTMLElement>()
const shown = ref(props.defaultOpen)
const mounted = ref(false)
const isOpen = computed(() => !props.disabled && !!slots.content && (props.open ?? shown.value))
let timer = 0
// On its way into the card: the corridor from where the pointer left the trigger to the card's far edges
let corridor: Point[] | null = null
// After a press or Escape it stays closed until the pointer leaves or the focus goes
let blocked = false

/** The trigger: the first element in the slot */
const trigger = () => (anchor.value?.firstElementChild as HTMLElement | null) ?? null
const inTrigger = (n: unknown) => n instanceof Node && !!anchor.value?.contains(n)
const inCard = (n: unknown) => n instanceof Node && !!card.value?.contains(n)

function change(v: boolean) {
  window.clearTimeout(timer)
  corridor = null
  const was = isOpen.value
  if (props.open === undefined) shown.value = v
  if (v !== was) emit('update:open', v)
}
const me = { close: () => change(false) }

function show() {
  window.clearTimeout(timer)
  if (props.disabled || !slots.content || blocked || isOpen.value) return
  timer = window.setTimeout(() => change(true), Math.max(0, props.openDelay))
}
function hide() {
  window.clearTimeout(timer)
  if (!isOpen.value) return
  timer = window.setTimeout(() => change(false), Math.max(0, props.closeDelay))
}
function stay() {
  window.clearTimeout(timer)
  corridor = null
}

/** Leaving trigger or card: toward the card the corridor keeps it open, anywhere else the close delay starts */
function leave(e: PointerEvent, fromTrigger: boolean) {
  blocked = false
  if (e.pointerType === 'touch') return
  if (inCard(e.relatedTarget) || inTrigger(e.relatedTarget)) return stay()
  const r = card.value?.getBoundingClientRect()
  if (fromTrigger && isOpen.value && r) {
    corridor = hull([{ x: e.clientX, y: e.clientY }, { x: r.left, y: r.top }, { x: r.right, y: r.top }, { x: r.right, y: r.bottom }, { x: r.left, y: r.bottom }])
    if (inHull(corridor, e.clientX, e.clientY)) return window.clearTimeout(timer)
  }
  corridor = null
  if (isOpen.value) hide()
  else window.clearTimeout(timer)
}

// The trigger's own handlers run first (they sit lower); one that calls preventDefault keeps the card out of it
function onTriggerOver(e: PointerEvent) {
  if (e.defaultPrevented || inTrigger(e.relatedTarget) || e.pointerType === 'touch') return
  if (isOpen.value) stay()
  else show()
}
function onTriggerOut(e: PointerEvent) {
  if (e.defaultPrevented || inTrigger(e.relatedTarget)) return
  leave(e, true)
}
// A press means the link is followed or the button acts – the card gets out of the way
function onTriggerDown(e: PointerEvent) {
  if (e.defaultPrevented) return
  blocked = true
  change(false)
}
// Keyboard focus opens it after the same wait; a click's focus does not
function onTriggerFocus(e: FocusEvent) {
  if (e.defaultPrevented) return
  let visible = true
  try {
    visible = (e.target as HTMLElement).matches(':focus-visible')
  }
  catch {}
  if (visible) show()
}
function onTriggerBlur(e: FocusEvent) {
  if (e.defaultPrevented) return
  blocked = false
  // Tab goes on into the card (it follows the trigger) – it stays open for its links
  if (inCard(e.relatedTarget) || inTrigger(e.relatedTarget)) return
  if (isOpen.value) change(false)
  else window.clearTimeout(timer)
}
function onCardBlur(e: FocusEvent) {
  if (inCard(e.relatedTarget) || inTrigger(e.relatedTarget)) return
  change(false)
}

/* Opened: into the top layer next to the trigger, one card at a time, and the page's listeners for Escape and presses */
let detach: (() => void) | undefined
function attach() {
  const el = card.value
  if (!el) return
  if (group.current && group.current !== me) group.current.close()
  group.current = me
  showLayer(el)
  const update = () => {
    const t = trigger()
    if (t) place(el, t, props.side, props.align, props.offset)
  }
  update()
  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
  ro?.observe(el)
  // Escape closes it first – caught early, so a dialog around it stays open
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return
    e.preventDefault()
    e.stopPropagation()
    blocked = true
    const back = inCard(document.activeElement)
    change(false)
    if (back) trigger()?.focus({ preventScroll: true })
  }
  // The grace area: inside the corridor it stays; out of it (and off trigger and card) the close delay starts
  const move = (e: PointerEvent) => {
    if (!corridor || e.pointerType === 'touch') return
    if (!inHull(corridor, e.clientX, e.clientY)) {
      corridor = null
      hide()
    }
  }
  // A tap or press anywhere else closes it at once (on touch, nothing else would)
  const down = (e: PointerEvent) => {
    if (!inCard(e.target) && !inTrigger(e.target)) change(false)
  }
  window.addEventListener('resize', update)
  window.addEventListener('scroll', update, true)
  window.addEventListener('keydown', key, true)
  document.addEventListener('pointermove', move)
  document.addEventListener('pointerdown', down, true)
  detach = () => {
    window.removeEventListener('resize', update)
    window.removeEventListener('scroll', update, true)
    window.removeEventListener('keydown', key, true)
    document.removeEventListener('pointermove', move)
    document.removeEventListener('pointerdown', down, true)
    ro?.disconnect()
    hideLayer(el)
    if (group.current === me) group.current = null
  }
}
function release() {
  detach?.()
  detach = undefined
}

watch([isOpen, mounted], async ([open, ready]) => {
  release()
  if (!open || !ready) return
  await nextTick()
  if (isOpen.value) attach()
}, { immediate: true })
watch(() => [props.side, props.align, props.offset], () => {
  if (!detach) return
  release()
  attach()
})

onMounted(() => {
  mounted.value = true
})
onBeforeUnmount(() => {
  window.clearTimeout(timer)
  release()
})

const cardStyle = computed(() => [
  props.width != null ? { width: typeof props.width === 'number' ? `${props.width}px` : props.width, maxWidth: 'calc(100vw - 16px)' } : undefined,
  attrs.style as never,
])
</script>

<template>
  <span
    ref="anchor"
    class="hvcc-anchor"
    @pointerover="onTriggerOver"
    @pointerout="onTriggerOut"
    @pointerdown="onTriggerDown"
    @focusin="onTriggerFocus"
    @focusout="onTriggerBlur"
  ><slot /></span>
  <div
    v-if="isOpen && mounted"
    ref="card"
    class="hvcc"
    :class="attrs.class as never"
    popover="manual"
    :data-side="side"
    :data-align="align"
    :style="cardStyle"
    @pointerenter="(e: PointerEvent) => e.pointerType !== 'touch' && stay()"
    @pointerleave="(e: PointerEvent) => leave(e, false)"
    @focusout="onCardBlur"
  >
    <slot name="content" />
  </div>
</template>

<style>
/* The trigger keeps its own box – the wrapper only listens */
.hvcc-anchor { display: contents; }

/* Colors and motion as variables – override them on .hvcc */
.hvcc {
  --hvcc-surface: #ffffff;
  --hvcc-ink: rgba(0, 0, 0, 0.88);
  --hvcc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 12px 32px -8px rgba(0, 0, 0, 0.16);
  --hvcc-focus: rgba(0, 96, 226, 0.7);
  --hvcc-ease: cubic-bezier(0.22, 1, 0.36, 1);

  /* A white card in the top layer: a 0.5px edge and a soft drop. It fits its content up to 320px; width lifts the cap */
  position: fixed;
  inset: auto;
  z-index: 1000;
  display: block;
  box-sizing: border-box;
  width: max-content;
  max-width: min(320px, calc(100vw - 16px));
  max-height: calc(100dvh - 16px);
  margin: 0;
  padding: 14px;
  border: 0;
  border-radius: 12px;
  background: var(--hvcc-surface);
  box-shadow: var(--hvcc-shadow);
  color: var(--hvcc-ink);
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  text-align: start;
  overflow: auto;
  overflow-wrap: anywhere;
  overscroll-behavior: contain;
  -webkit-font-smoothing: antialiased;
  transform-origin: top left;
  animation: hvcc-in 200ms var(--hvcc-ease) backwards;
}
.dark .hvcc {
  --hvcc-surface: #1b1b1e;
  --hvcc-ink: rgba(255, 255, 255, 0.9);
  --hvcc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 12px 32px -8px rgba(0, 0, 0, 0.6);
  --hvcc-focus: rgba(77, 141, 255, 0.8);
  color-scheme: dark;
}
.hvcc::backdrop { display: none; }
.hvcc *, .hvcc *::before, .hvcc *::after { box-sizing: border-box; }
/* Links and buttons you put inside get the library's ring */
.hvcc :is(a, button, [tabindex]):focus-visible { outline: 2px solid var(--hvcc-focus); outline-offset: 2px; }

/* It grows out of the side and edge it is attached to */
.hvcc[data-align="end"] { transform-origin: top right; }
.hvcc[data-align="center"] { transform-origin: top center; }
.hvcc[data-side="top"] { transform-origin: bottom left; animation-name: hvcc-in-up; }
.hvcc[data-side="top"][data-align="end"] { transform-origin: bottom right; }
.hvcc[data-side="top"][data-align="center"] { transform-origin: bottom center; }
.hvcc[data-side="right"] { transform-origin: top left; animation-name: hvcc-in-right; }
.hvcc[data-side="right"][data-align="end"] { transform-origin: bottom left; }
.hvcc[data-side="right"][data-align="center"] { transform-origin: center left; }
.hvcc[data-side="left"] { transform-origin: top right; animation-name: hvcc-in-left; }
.hvcc[data-side="left"][data-align="end"] { transform-origin: bottom right; }
.hvcc[data-side="left"][data-align="center"] { transform-origin: center right; }

@keyframes hvcc-in { from { opacity: 0; transform: scale(0.97) translateY(-4px); } }
@keyframes hvcc-in-up { from { opacity: 0; transform: scale(0.97) translateY(4px); } }
@keyframes hvcc-in-right { from { opacity: 0; transform: scale(0.97) translateX(-4px); } }
@keyframes hvcc-in-left { from { opacity: 0; transform: scale(0.97) translateX(4px); } }

@media (pointer: coarse) {
  .hvcc { padding: 16px; font-size: 15px; line-height: 22px; }
}
@media (prefers-reduced-motion: reduce) {
  .hvcc { animation: none; }
}
</style>

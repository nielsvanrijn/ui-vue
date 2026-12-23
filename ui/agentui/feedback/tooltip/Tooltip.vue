<script lang="ts">
import type { TooltipAlign, TooltipSide } from './place'

export interface TooltipProps {
  /** The label – a few words; it wraps at about 240px. Empty: only the trigger is rendered */
  content?: string
  /** A keyboard shortcut shown after the label, e.g. "⌘K" */
  shortcut?: string
  /** Where it shows; it flips to the other side when there is no room */
  side?: TooltipSide
  /** Which edges line up: start · center · end (start is the left, or the right in RTL) */
  align?: TooltipAlign
  /** Gap to the trigger in px */
  offset?: number
  /** How long the pointer rests on the trigger before it shows, in ms – keyboard focus shows it at once */
  delay?: number
  /** false: it always waits the full delay, also right after a neighbour's label (no skip-delay window) */
  skipDelay?: boolean
  /** Never shows it, e.g. when a label is not cut off */
  disabled?: boolean
  /** Controls it from outside, for v-model:open; leave it out and it opens on its own */
  open?: boolean
}

/** A neighbour that opens within this many ms of the last one closing shows at once */
const SKIP = 300
/** The pointer may cross the gap onto the label without it closing (so it can be read under a magnifier) */
const GRACE = 120

/** Only one label at a time on the page – and the skip-delay window that makes neighbours show at once */
const group: { current: { close: () => void } | null, warmUntil: number } = { current: null, warmUntil: 0 }
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useAttrs, useId, useSlots, watch } from 'vue'
import { hideLayer, place, showLayer } from './place'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<TooltipProps>(), {
  side: 'top',
  align: 'center',
  offset: 6,
  delay: 500,
  skipDelay: true,
  disabled: false,
  open: undefined,
})
const emit = defineEmits<{ 'update:open': [open: boolean] }>()
/** default: exactly one element that takes focus – a button, a link, an Icon Button · content: a richer label */
defineSlots<{ default?: () => unknown, content?: () => unknown }>()

const attrs = useAttrs()
const slots = useSlots()
const uid = useId()
const tipId = `${uid}-tip`
const keysId = `${uid}-keys`
const anchor = ref<HTMLElement>()
const tip = ref<HTMLElement>()
let timer: ReturnType<typeof setTimeout> | undefined
// After a click or Escape it stays closed until the pointer leaves or the focus goes
let blocked = false
const shown = ref(false)
const instant = ref(false)
const quiet = ref(false)
const empty = computed(() => !props.content && !slots.content)
const isOpen = computed(() => !props.disabled && !empty.value && (props.open ?? shown.value))

const trigger = () => (anchor.value?.firstElementChild as HTMLElement | null) ?? null

function change(v: boolean) {
  clearTimeout(timer)
  if (props.open === undefined) shown.value = v
  if (v !== isOpen.value) emit('update:open', v)
}
const me = { close: () => change(false) }

function show(now: boolean) {
  clearTimeout(timer)
  const el = trigger()
  if (props.disabled || empty.value || blocked || !el || el.getAttribute('aria-expanded') === 'true') return
  // A neighbour is open, or one just closed: no wait and no fade
  const warm = props.skipDelay && ((group.current && group.current !== me) || Date.now() < group.warmUntil)
  if (now || warm) {
    instant.value = !!warm
    change(true)
  }
  else {
    timer = setTimeout(() => {
      instant.value = false
      change(true)
    }, Math.max(0, props.delay))
  }
}
function hide(later = false) {
  clearTimeout(timer)
  if (later) timer = setTimeout(() => change(false), GRACE)
  else change(false)
}

// The trigger's own events, caught on the wrapper; pointerenter/leave are rebuilt from over/out
function onOver(e: PointerEvent) {
  const el = trigger()
  if (!el || (e.relatedTarget instanceof Node && el.contains(e.relatedTarget))) return
  if (e.pointerType !== 'touch') show(false)
}
function onOut(e: PointerEvent) {
  const el = trigger()
  if (!el || (e.relatedTarget instanceof Node && el.contains(e.relatedTarget))) return
  blocked = false
  if (e.pointerType !== 'touch') hide(true)
}
function onPress(e: Event) {
  if (e.defaultPrevented) return
  blocked = true
  hide()
}
// Keyboard focus shows it at once; a click's focus does not
function onFocus(e: FocusEvent) {
  let visible = true
  try {
    visible = (e.target as HTMLElement).matches(':focus-visible')
  }
  catch {}
  if (visible) show(true)
}
function onBlur() {
  blocked = false
  hide()
}

// The label describes the trigger while it shows; when it just repeats the trigger's name, only the shortcut does
let ownDescribedBy: string | null = null
function describe(open: boolean) {
  const el = trigger()
  if (!el) return
  if (open) {
    ownDescribedBy = el.getAttribute('aria-describedby')
    const id = quiet.value ? (props.shortcut ? keysId : null) : tipId
    const ids = [ownDescribedBy, id].filter(Boolean).join(' ')
    if (ids) el.setAttribute('aria-describedby', ids)
  }
  else {
    if (ownDescribedBy) el.setAttribute('aria-describedby', ownDescribedBy)
    else el.removeAttribute('aria-describedby')
  }
}

function update() {
  const el = tip.value
  const a = trigger()
  if (el && a) place(el, a, props.side, props.align, props.offset)
}
let ro: ResizeObserver | undefined
// Escape closes it first – caught early, so a dialog around it stays open
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  e.preventDefault()
  e.stopPropagation()
  blocked = true
  change(false)
}
function teardown() {
  window.removeEventListener('resize', update)
  window.removeEventListener('scroll', update, true)
  window.removeEventListener('keydown', onKey, true)
  ro?.disconnect()
  ro = undefined
}

// One at a time: opening this one closes the other; closing opens the skip-delay window
async function sync(open: boolean) {
  teardown()
  if (!open) {
    describe(false)
    if (group.current === me) {
      group.current = null
      group.warmUntil = Date.now() + SKIP
    }
    return
  }
  if (group.current && group.current !== me) group.current.close()
  group.current = me
  const el = trigger()
  const name = (el?.getAttribute('aria-label') || el?.textContent || '').trim()
  quiet.value = !!props.content && props.content.trim() === name
  describe(true)
  await nextTick()
  if (!tip.value) return
  showLayer(tip.value)
  update()
  window.addEventListener('resize', update)
  window.addEventListener('scroll', update, true)
  window.addEventListener('keydown', onKey, true)
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(update)
    ro.observe(tip.value)
  }
}
watch(isOpen, sync, { flush: 'post' })
// Opened from outside before it mounted
onMounted(() => isOpen.value && sync(true))
function keep() {
  clearTimeout(timer)
}
watch(() => [props.side, props.align, props.offset], () => isOpen.value && update())

onBeforeUnmount(() => {
  clearTimeout(timer)
  teardown()
  if (tip.value) hideLayer(tip.value)
  if (group.current === me) group.current = null
})
</script>

<template>
  <span
    ref="anchor"
    class="tipc-anchor"
    @pointerover="onOver"
    @pointerout="onOut"
    @pointerdown="onPress"
    @click="onPress"
    @focusin="onFocus"
    @focusout="onBlur"
  ><slot /></span>
  <span
    v-if="isOpen"
    :id="tipId"
    ref="tip"
    role="tooltip"
    class="tipc"
    :class="attrs.class as never"
    popover="manual"
    :data-side="side"
    :data-instant="instant || undefined"
    @pointerenter="keep"
    @pointerleave="hide(true)"
  >
    <span class="tipc__text" dir="auto"><slot name="content">{{ content }}</slot></span>
    <kbd v-if="shortcut" :id="keysId" class="tipc__keys">{{ shortcut }}</kbd>
  </span>
</template>

<style>
.tipc-anchor { display: contents; }
/* Colors and motion as variables – override them on .tipc */
.tipc {
  --tipc-bg: rgba(24, 24, 27, 0.92);
  --tipc-ink: #fcfcfc;
  --tipc-muted: rgba(255, 255, 255, 0.6);
  --tipc-shadow: 0 4px 12px -4px rgba(0, 0, 0, 0.24);
  --tipc-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --tipc-duration: 140ms;

  /* A small dark label in the top layer – it fits its text and wraps at 240px */
  position: fixed;
  inset: auto;
  z-index: 1001;
  display: flex;
  align-items: baseline;
  gap: 6px;
  box-sizing: border-box;
  width: max-content;
  max-width: min(240px, calc(100vw - 16px));
  margin: 0;
  padding: 4px 8px;
  border: 0;
  border-radius: 6px;
  background: var(--tipc-bg);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
  box-shadow: var(--tipc-shadow);
  color: var(--tipc-ink);
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  text-align: start;
  white-space: normal;
  overflow: visible;
  -webkit-font-smoothing: antialiased;
  animation: tipc-in var(--tipc-duration) var(--tipc-ease) backwards;
}
/* Dark mode: a light label */
.dark .tipc {
  --tipc-bg: rgba(250, 250, 250, 0.94);
  --tipc-ink: #111113;
  --tipc-muted: rgba(0, 0, 0, 0.5);
  --tipc-shadow: 0 4px 12px -4px rgba(0, 0, 0, 0.6);
  color-scheme: dark;
}
.tipc::backdrop { display: none; }
.tipc__text { min-width: 0; overflow-wrap: anywhere; }
/* The shortcut: quieter, never broken across lines */
.tipc__keys {
  flex: none;
  margin: 0;
  font: inherit;
  font-feature-settings: "tnum";
  letter-spacing: 0.02em;
  color: var(--tipc-muted);
  white-space: nowrap;
}

/* It drifts in 2px from the trigger's side; a neighbour in the skip-delay window shows at once */
.tipc[data-side="bottom"] { animation-name: tipc-in-down; }
.tipc[data-side="left"] { animation-name: tipc-in-left; }
.tipc[data-side="right"] { animation-name: tipc-in-right; }
.tipc[data-instant] { animation: none; }
@keyframes tipc-in { from { opacity: 0; transform: translateY(2px); } }
@keyframes tipc-in-down { from { opacity: 0; transform: translateY(-2px); } }
@keyframes tipc-in-left { from { opacity: 0; transform: translateX(2px); } }
@keyframes tipc-in-right { from { opacity: 0; transform: translateX(-2px); } }

@media (pointer: coarse) {
  .tipc { padding: 5px 9px; font-size: 13px; line-height: 18px; }
}
@media (prefers-reduced-motion: reduce) {
  .tipc { animation: none; }
}
</style>

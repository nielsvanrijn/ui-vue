<script lang="ts">
type Axis = 'y' | 'x'
const AXES = ['y', 'x'] as const
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useAttrs } from 'vue'

export interface ScrollAreaProps {
  /** Which way it scrolls – vertical, horizontal or both */
  orientation?: 'vertical' | 'horizontal' | 'both'
  /** When the scrollbar shows: on hover and while scrolling · only while scrolling · always (when there is more) */
  type?: 'hover' | 'scroll' | 'always'
  /** Soft fades at the edges where there is more to scroll */
  fade?: boolean
  /** The most it grows before it scrolls – or give it a height with a class or style */
  maxHeight?: number | string
}

const props = withDefaults(defineProps<ScrollAreaProps>(), {
  orientation: 'vertical',
  type: 'hover',
  fade: false,
})
const emit = defineEmits<{ scroll: [event: Event] }>()
defineSlots<{ default?: () => unknown }>()
defineOptions({ inheritAttrs: false })

// aria-label / aria-labelledby name the element that scrolls; everything else goes on the root
const attrs = useAttrs()
const rootAttrs = computed(() => {
  const { 'aria-label': _l, 'aria-labelledby': _lb, ...rest } = attrs
  return rest
})
const ariaLabel = computed(() => attrs['aria-label'] as string | undefined)
const ariaLabelledby = computed(() => attrs['aria-labelledby'] as string | undefined)

const root = ref<HTMLDivElement>()
const viewport = ref<HTMLDivElement>()
const content = ref<HTMLDivElement>()
const thumbY = ref<HTMLDivElement>()
const thumbX = ref<HTMLDivElement>()
// The box is a Tab stop only while it actually overflows
const scrolls = ref(false)
const wantY = computed(() => props.orientation !== 'horizontal')
const wantX = computed(() => props.orientation !== 'vertical')
const rootStyle = computed(() => {
  if (props.maxHeight == null) return undefined
  return { maxHeight: typeof props.maxHeight === 'number' ? `${props.maxHeight}px` : props.maxHeight }
})

const thumb = (axis: Axis) => (axis === 'y' ? thumbY.value : thumbX.value)

/** Sizes and moves the thumbs and sets the fades – straight on the elements, no re-render */
function update() {
  const v = viewport.value
  const r = root.value
  if (!v || !r) return
  const cs = getComputedStyle(r)
  const rtl = cs.direction === 'rtl'
  const cap = Number.parseFloat(cs.getPropertyValue('--sac-fade')) || 24
  const has = { y: wantY.value && v.scrollHeight - v.clientHeight > 1, x: wantX.value && v.scrollWidth - v.clientWidth > 1 }
  for (const axis of AXES) {
    r.toggleAttribute(`data-scroll-${axis}`, has[axis])
    const t = thumb(axis)
    const bar = t?.parentElement
    if (!has[axis] || !t || !bar) {
      r.style.setProperty(`--sac-${axis}-start`, '0px')
      r.style.setProperty(`--sac-${axis}-end`, '0px')
      continue
    }
    const size = axis === 'y' ? v.clientHeight : v.clientWidth
    const full = axis === 'y' ? v.scrollHeight : v.scrollWidth
    const pos = Math.abs(axis === 'y' ? v.scrollTop : v.scrollLeft)
    const track = axis === 'y' ? bar.clientHeight : bar.clientWidth
    const len = Math.max(Math.min(24, track), Math.round((track * size) / full))
    const at = full - size > 0 ? ((track - len) * Math.min(pos, full - size)) / (full - size) : 0
    if (axis === 'y') {
      t.style.height = `${len}px`
      t.style.transform = `translate3d(0, ${at}px, 0)`
    }
    else {
      t.style.width = `${len}px`
      t.style.transform = `translate3d(${rtl ? -at : at}px, 0, 0)`
    }
    // Distance from each end, capped – the fades shrink as you reach an end
    const end = full - size - pos
    r.style.setProperty(`--sac-${axis}-start`, `${Math.min(pos, cap)}px`)
    r.style.setProperty(`--sac-${axis}-end`, `${Math.min(Math.max(end, 0), cap)}px`)
  }
  scrolls.value = has.x || has.y
}

let ro: ResizeObserver | undefined
let idle: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  update()
  if (typeof ResizeObserver === 'undefined') return
  ro = new ResizeObserver(() => update())
  if (viewport.value) ro.observe(viewport.value)
  if (content.value) ro.observe(content.value)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  clearTimeout(idle)
})

function onScroll(e: Event) {
  update()
  // Shown while it moves, faded out a moment after the last scroll
  const r = root.value
  if (r) {
    r.setAttribute('data-scrolling', '')
    clearTimeout(idle)
    idle = setTimeout(() => r.removeAttribute('data-scrolling'), 800)
  }
  emit('scroll', e)
}

let drag: { axis: Axis, from: number, start: number, per: number } | null = null

// Dragging the thumb: the pointer's way along the track, turned into the content's way
function grab(axis: Axis, e: PointerEvent) {
  const v = viewport.value
  const t = thumb(axis)
  const bar = t?.parentElement
  if (e.button !== 0 || !v || !t || !bar) return
  e.preventDefault()
  e.stopPropagation()
  // A zoomed or scaled card: pointer pixels vs. layout pixels
  const rect = bar.getBoundingClientRect()
  const scale = axis === 'y' ? rect.height / (bar.offsetHeight || 1) : rect.width / (bar.offsetWidth || 1)
  const track = axis === 'y' ? bar.clientHeight : bar.clientWidth
  const len = axis === 'y' ? t.offsetHeight : t.offsetWidth
  const room = axis === 'y' ? v.scrollHeight - v.clientHeight : v.scrollWidth - v.clientWidth
  drag = { axis, from: axis === 'y' ? e.clientY : e.clientX, start: axis === 'y' ? v.scrollTop : v.scrollLeft, per: room / Math.max(1, track - len) / (scale || 1) }
  t.setPointerCapture(e.pointerId)
  root.value?.setAttribute('data-dragging', '')
}
function move(e: PointerEvent) {
  const v = viewport.value
  if (!drag || !v) return
  const by = ((drag.axis === 'y' ? e.clientY : e.clientX) - drag.from) * drag.per
  if (drag.axis === 'y') v.scrollTop = drag.start + by
  else v.scrollLeft = drag.start + by
}
function drop() {
  drag = null
  root.value?.removeAttribute('data-dragging')
}

// A press on the track pages towards it, like the browser's own bar
function page(axis: Axis, e: PointerEvent) {
  const v = viewport.value
  const t = thumb(axis)
  if (e.button !== 0 || !v || !t || e.target === t) return
  e.preventDefault()
  const tr = t.getBoundingClientRect()
  const rtl = getComputedStyle(v).direction === 'rtl'
  const before = axis === 'y' ? e.clientY < tr.top : rtl ? e.clientX > tr.right : e.clientX < tr.left
  const step = (axis === 'y' ? v.clientHeight : v.clientWidth) * 0.9 * (before ? -1 : 1)
  const smooth = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  v.scrollBy({ [axis === 'y' ? 'top' : 'left']: step * (axis === 'x' && rtl ? -1 : 1), behavior: smooth ? 'smooth' : 'auto' })
}

/** The element that scrolls – for scrollTo, scrollTop or an observer */
defineExpose({ viewport })
</script>

<template>
  <div
    ref="root"
    v-bind="rootAttrs"
    class="sac"
    :data-orientation="orientation"
    :data-type="type"
    :data-fade="fade ? '' : undefined"
    :style="rootStyle"
  >
    <div
      ref="viewport"
      class="sac-viewport"
      :tabindex="scrolls ? 0 : undefined"
      :role="ariaLabel || ariaLabelledby ? 'region' : undefined"
      :aria-label="ariaLabel"
      :aria-labelledby="ariaLabelledby"
      @scroll="onScroll"
    >
      <div ref="content" class="sac-content">
        <slot />
      </div>
    </div>
    <div v-if="wantY" class="sac-bar" data-axis="y" aria-hidden="true" @pointerdown="page('y', $event)">
      <div
        ref="thumbY"
        class="sac-thumb"
        @pointerdown="grab('y', $event)"
        @pointermove="move"
        @pointerup="drop"
        @pointercancel="drop"
        @lostpointercapture="drop"
      />
    </div>
    <div v-if="wantX" class="sac-bar" data-axis="x" aria-hidden="true" @pointerdown="page('x', $event)">
      <div
        ref="thumbX"
        class="sac-thumb"
        @pointerdown="grab('x', $event)"
        @pointermove="move"
        @pointerup="drop"
        @pointercancel="drop"
        @lostpointercapture="drop"
      />
    </div>
  </div>
</template>

<style>
/* The fades' lengths animate as you near an end */
@property --sac-y-start { syntax: "<length>"; inherits: true; initial-value: 0px; }
@property --sac-y-end { syntax: "<length>"; inherits: true; initial-value: 0px; }
@property --sac-x-start { syntax: "<length>"; inherits: true; initial-value: 0px; }
@property --sac-x-end { syntax: "<length>"; inherits: true; initial-value: 0px; }

.sac {
  --sac-thumb: rgba(0, 0, 0, 0.2);
  --sac-thumb-hover: rgba(0, 0, 0, 0.34);
  --sac-thumb-active: rgba(0, 0, 0, 0.45);
  --sac-size: 5px;
  --sac-size-hover: 7px;
  --sac-inset: 2px;
  --sac-fade: 24px;
  --sac-focus: rgba(0, 96, 226, 0.7);
  --sac-ease: cubic-bezier(0.22, 1, 0.36, 1);
  /* A column, so a height or max-height on the box is what the viewport fills */
  position: relative;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
.dark .sac {
  --sac-thumb: rgba(255, 255, 255, 0.2);
  --sac-thumb-hover: rgba(255, 255, 255, 0.34);
  --sac-thumb-active: rgba(255, 255, 255, 0.46);
  --sac-focus: rgba(77, 141, 255, 0.8);
}
.sac *, .sac *::before, .sac *::after { box-sizing: border-box; }

/* The browser's own scrolling with its bar hidden – ours is drawn on top */
.sac-viewport {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  border-radius: inherit;
  overflow: hidden;
  overscroll-behavior: contain;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}
.sac-viewport::-webkit-scrollbar { display: none; }
.sac[data-orientation="vertical"] > .sac-viewport { overflow-y: auto; }
.sac[data-orientation="horizontal"] > .sac-viewport { overflow-x: auto; }
.sac[data-orientation="both"] > .sac-viewport { overflow: auto; }
.sac-viewport:focus { outline: none; }
.sac-viewport:focus-visible { outline: 2px solid var(--sac-focus); outline-offset: -2px; }

/* Sideways the content keeps its natural width, so a wide row really overflows */
.sac:not([data-orientation="vertical"]) .sac-content { min-width: fit-content; }

/* A mask, so the fades work on any background */
.sac[data-fade][data-scroll-y] > .sac-viewport {
  -webkit-mask-image: linear-gradient(to bottom, transparent, #000 var(--sac-y-start), #000 calc(100% - var(--sac-y-end)), transparent);
  mask-image: linear-gradient(to bottom, transparent, #000 var(--sac-y-start), #000 calc(100% - var(--sac-y-end)), transparent);
}
.sac[data-fade][data-scroll-x]:not([data-scroll-y]) > .sac-viewport {
  -webkit-mask-image: linear-gradient(to right, transparent, #000 var(--sac-x-start), #000 calc(100% - var(--sac-x-end)), transparent);
  mask-image: linear-gradient(to right, transparent, #000 var(--sac-x-start), #000 calc(100% - var(--sac-x-end)), transparent);
}
.sac[data-fade][dir="rtl"][data-scroll-x]:not([data-scroll-y]) > .sac-viewport,
[dir="rtl"] .sac[data-fade][data-scroll-x]:not([data-scroll-y]) > .sac-viewport {
  -webkit-mask-image: linear-gradient(to left, transparent, #000 var(--sac-x-start), #000 calc(100% - var(--sac-x-end)), transparent);
  mask-image: linear-gradient(to left, transparent, #000 var(--sac-x-start), #000 calc(100% - var(--sac-x-end)), transparent);
}
.sac[data-fade] {
  transition: --sac-y-start 160ms ease, --sac-y-end 160ms ease, --sac-x-start 160ms ease, --sac-x-end 160ms ease;
}

/* A 10px strip over the content's edge, hidden until there is something to scroll */
.sac-bar {
  position: absolute;
  z-index: 1;
  display: none;
  opacity: 0;
  touch-action: none;
  user-select: none;
  pointer-events: none;
  transition: opacity 280ms var(--sac-ease);
}
.sac-bar[data-axis="y"] { top: var(--sac-inset); bottom: var(--sac-inset); inset-inline-end: 0; width: 10px; }
.sac-bar[data-axis="x"] { left: var(--sac-inset); right: var(--sac-inset); bottom: 0; height: 10px; }
.sac[data-scroll-y][data-scroll-x] > .sac-bar[data-axis="y"] { bottom: 10px; }
.sac[data-scroll-y][data-scroll-x] > .sac-bar[data-axis="x"] { inset-inline-end: 10px; }
.sac[data-scroll-y] > .sac-bar[data-axis="y"], .sac[data-scroll-x] > .sac-bar[data-axis="x"] { display: block; }

.sac-thumb {
  position: absolute;
  border-radius: 999px;
  background: var(--sac-thumb);
  cursor: default;
  transition: background-color 150ms ease, width 150ms var(--sac-ease), height 150ms var(--sac-ease);
  will-change: transform;
}
/* A wider, invisible grab area around the thin thumb */
.sac-thumb::before { content: ""; position: absolute; inset: -4px; }
.sac-bar[data-axis="y"] > .sac-thumb { top: 0; inset-inline-end: var(--sac-inset); width: var(--sac-size); }
.sac-bar[data-axis="x"] > .sac-thumb { inset-inline-start: 0; bottom: var(--sac-inset); height: var(--sac-size); }
.sac-bar[data-axis="y"]:hover > .sac-thumb, .sac[data-dragging] > .sac-bar[data-axis="y"] > .sac-thumb { width: var(--sac-size-hover); }
.sac-bar[data-axis="x"]:hover > .sac-thumb, .sac[data-dragging] > .sac-bar[data-axis="x"] > .sac-thumb { height: var(--sac-size-hover); }
.sac-bar:hover > .sac-thumb { background: var(--sac-thumb-hover); }
.sac[data-dragging] .sac-thumb { background: var(--sac-thumb-active); }
.sac[data-dragging] { user-select: none; }

/* hover: while the pointer is over the box or it scrolls · scroll: only while it scrolls · always */
.sac[data-type="always"] > .sac-bar,
.sac[data-scrolling] > .sac-bar,
.sac[data-dragging] > .sac-bar { opacity: 1; pointer-events: auto; transition-duration: 120ms; }
@media (hover: hover) {
  .sac[data-type="hover"]:hover > .sac-bar { opacity: 1; pointer-events: auto; transition-duration: 120ms; }
}
/* Touch: the finger scrolls the content – the bar only shows where you are */
@media (pointer: coarse) {
  .sac { --sac-size: 4px; --sac-size-hover: 4px; }
  .sac > .sac-bar { pointer-events: none !important; }
}
@media (prefers-reduced-motion: reduce) {
  .sac-bar, .sac-thumb, .sac[data-fade] { transition-duration: 1ms !important; }
}
@media (forced-colors: active) {
  .sac-thumb { background: CanvasText; }
}
</style>

<script lang="ts">
export interface SegmentOption<T extends string = string> {
  value: T
  label?: string
  /** Iconify name; the `icon` slot overrides it */
  icon?: string
  /** A small gray number after the label, e.g. unread items */
  count?: number | string
  /** A small tinted tag after the label, e.g. "Save 20%" */
  badge?: string
  disabled?: boolean
  /** Accessible name – needed when the option only shows an icon */
  ariaLabel?: string
  /** With kind="tabs": the id of the panel this tab shows */
  controls?: string
}

/** 1284 → "1,284"; NaN and Infinity show nothing */
function countText(c: number | string | undefined) {
  return typeof c === 'number' ? (Number.isFinite(c) ? c.toLocaleString('en-US') : null) : c
}
</script>

<script setup lang="ts" generic="T extends string">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

export interface SegmentedControlProps<V extends string = string> {
  options: SegmentOption<V>[]
  /** Controlled value, for v-model */
  modelValue?: V
  /** Starting value when uncontrolled – defaults to the first enabled option */
  defaultValue?: V
  size?: 'sm' | 'md' | 'lg'
  /** buttons: separate chips, the active one filled · tray: light track with a raised pill · underline: text tabs with a sliding line */
  variant?: 'buttons' | 'tray' | 'underline'
  /** Fill the container with equal segments */
  fullWidth?: boolean
  /** radio: a radiogroup · tabs: a tablist that switches panels */
  kind?: 'radio' | 'tabs'
  /** stretch: the edges glide apart and the pill shrinks while pressed · slide: one 340ms slide of position and width, no press shrink */
  motion?: 'stretch' | 'slide'
  disabled?: boolean
  ariaLabel?: string
  ariaLabelledby?: string
}

const props = withDefaults(defineProps<SegmentedControlProps<T>>(), {
  modelValue: undefined,
  size: 'md',
  variant: 'buttons',
  fullWidth: false,
  kind: 'radio',
  motion: 'stretch',
  disabled: false,
})
const emit = defineEmits<{ 'update:modelValue': [value: T], 'change': [value: T] }>()
defineSlots<{ icon?: (p: { option: SegmentOption<T>, active: boolean }) => unknown }>()

// Gaps and repeated values are dropped – one value, one option
const options = computed(() => {
  const seen = new Set<string>()
  return (Array.isArray(props.options) ? props.options : []).filter((o) => {
    if (!o || o.value == null || seen.has(String(o.value))) return false
    seen.add(String(o.value))
    return true
  })
})
const size = computed(() => (props.size === 'sm' || props.size === 'lg' ? props.size : 'md'))
const variant = computed(() => (props.variant === 'tray' || props.variant === 'underline' ? props.variant : 'buttons'))
const inner = ref<T | undefined>(props.defaultValue ?? options.value.find(o => !o.disabled)?.value)
const current = computed(() => (props.modelValue !== undefined ? props.modelValue : inner.value))
const activeIndex = computed(() => options.value.findIndex(o => o.value === current.value))
const tabbable = computed(() => (activeIndex.value >= 0 ? activeIndex.value : options.value.findIndex(o => !o.disabled)))
const isTabs = computed(() => props.kind === 'tabs')

const root = ref<HTMLDivElement>()
const scroller = ref<HTMLDivElement>()
const track = ref<HTMLDivElement>()
const pill = ref<HTMLSpanElement>()
// Latest value without waiting for a render – a drag can pick several options in one frame
let latest = current.value
watch(current, (v) => { latest = v })
let gliding = false
let glideTimer: ReturnType<typeof setTimeout> | undefined
let press: { id: number, touch: boolean, drag: boolean, x: number, moved: boolean } | null = null

const buttons = () => Array.from(track.value?.querySelectorAll<HTMLElement>(':scope > .segc-opt') ?? [])

function select(v: T) {
  const opt = options.value.find(o => o.value === v)
  if (!opt || opt.disabled || props.disabled || v === latest) return
  latest = v
  if (props.modelValue === undefined) inner.value = v
  emit('update:modelValue', v)
  emit('change', v)
}

/** Buttons get the width of their content, so a changed label or count glides to the new size */
function measure() {
  const els = buttons()
  if (!els.length || !track.value) return
  const cs = getComputedStyle(els[0]!)
  const pad = Number.parseFloat(cs.paddingLeft) + Number.parseFloat(cs.paddingRight)
  const widths = els.map(b => (b.firstElementChild as HTMLElement).offsetWidth + pad)
  if (props.fullWidth) {
    track.value.style.setProperty('--segc-min', `${Math.max(...widths)}px`)
    els.forEach(b => (b.style.width = ''))
  }
  else {
    els.forEach((b, i) => (b.style.width = `${widths[i]}px`))
  }
}

/** Moves the pill (or line) under the active option; without `animate` it jumps – unless a glide still runs */
function place(animate: boolean) {
  const t = track.value
  const p = pill.value
  if (!t || !p) return
  const btn = t.querySelector<HTMLElement>(':scope > .segc-opt[data-active]')
  if (!btn || !btn.offsetWidth) {
    p.style.opacity = '0'
    return
  }
  let x = btn.offsetLeft
  let w = btn.offsetWidth
  // The line sits under the text only
  if (variant.value === 'underline') {
    const content = btn.firstElementChild as HTMLElement
    x += content.offsetLeft
    w = content.offsetWidth
  }
  const instant = !p.dataset.ready || (!animate && !gliding)
  p.style.opacity = '1'
  if (props.motion === 'slide') {
    if (instant) p.style.transition = 'none'
    p.style.left = p.style.right = ''
    p.style.transform = `translateX(${x}px)`
    p.style.width = `${w}px`
    if (instant) {
      p.dataset.ready = '1'
      void p.offsetWidth
      p.style.transition = ''
    }
    return
  }
  const prev = Number.parseFloat(p.style.left) || 0
  // The edge facing the target leads, the other trails – the stretch
  if (!instant && x !== prev) p.dataset.dir = x > prev ? 'right' : 'left'
  if (instant) p.style.transition = 'none'
  p.style.left = `${x}px`
  p.style.right = `${t.clientWidth - x - w}px`
  if (instant) {
    p.dataset.ready = '1'
    void p.offsetWidth
    p.style.transition = ''
  }
}

/** Soft edges only on the sides that can scroll */
function fades() {
  const s = scroller.value
  if (!s) return
  const max = s.scrollWidth - s.clientWidth
  root.value?.toggleAttribute('data-overflow', max > 1)
  s.style.setProperty('--segc-fade-l', s.scrollLeft > 1 ? '24px' : '0px')
  s.style.setProperty('--segc-fade-r', s.scrollLeft < max - 1 ? '24px' : '0px')
}

/** Keeps the active option in view when the control scrolls */
function reveal(smooth: boolean) {
  const s = scroller.value
  const t = track.value
  const btn = t?.querySelector<HTMLElement>(':scope > .segc-opt[data-active]')
  if (!s || !t || !btn || s.scrollWidth <= s.clientWidth + 1) return
  const left = t.offsetLeft + btn.offsetLeft - (s.clientWidth - btn.offsetWidth) / 2
  s.scrollTo({ left: Math.max(0, left), behavior: smooth ? 'smooth' : 'auto' })
}

let ro: ResizeObserver | undefined
let frame = 0
let readyFrame = 0
function sync() {
  measure()
  place(false)
  fades()
}
function observe() {
  ro?.disconnect()
  const t = track.value
  const s = scroller.value
  if (!t || !s) return
  sync()
  // One frame later, so setting widths inside the observer never loops
  ro = new ResizeObserver(() => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(sync)
  })
  ro.observe(s)
  ro.observe(t)
  t.querySelectorAll('.segc-opt, .segc-content').forEach(el => ro!.observe(el))
}
onMounted(() => {
  observe()
  reveal(false)
  // Width transitions only after the first measure, so nothing grows in on load
  readyFrame = requestAnimationFrame(() => root.value?.setAttribute('data-ready', ''))
})
watch(() => [options.value.length, props.fullWidth, variant.value, size.value, props.motion], () => nextTick(observe))
onBeforeUnmount(() => {
  ro?.disconnect()
  cancelAnimationFrame(frame)
  cancelAnimationFrame(readyFrame)
  clearTimeout(glideTimer)
})

// A new value: the pill glides there, focus follows if it was inside, and a scrolling control brings it into view
watch(current, async () => {
  gliding = true
  clearTimeout(glideTimer)
  glideTimer = setTimeout(() => (gliding = false), props.motion === 'slide' ? 360 : 240)
  await nextTick()
  place(true)
  reveal(true)
  const t = track.value
  if (t && t.contains(document.activeElement)) buttons()[activeIndex.value]?.focus({ preventScroll: true })
}, { flush: 'post' })

function onKeydown(e: KeyboardEvent) {
  const enabled = options.value.filter(o => !o.disabled)
  if (!enabled.length || props.disabled) return
  const prevKeys = isTabs.value ? ['ArrowLeft'] : ['ArrowLeft', 'ArrowUp']
  const nextKeys = isTabs.value ? ['ArrowRight'] : ['ArrowRight', 'ArrowDown']
  const at = enabled.findIndex(o => o.value === latest)
  let target: SegmentOption<T> | undefined
  if (prevKeys.includes(e.key)) target = enabled[(at - 1 + enabled.length) % enabled.length]
  else if (nextKeys.includes(e.key)) target = enabled[(at + 1) % enabled.length]
  else if (e.key === 'Home') target = enabled[0]
  else if (e.key === 'End') target = enabled[enabled.length - 1]
  if (!target) return
  e.preventDefault()
  select(target.value)
  buttons()[options.value.indexOf(target)]?.focus()
}

/** The option under (or nearest to) a horizontal pointer position */
function optionAt(clientX: number) {
  let best = -1
  let dist = Infinity
  buttons().forEach((b, i) => {
    const r = b.getBoundingClientRect()
    const d = clientX < r.left ? r.left - clientX : clientX > r.right ? clientX - r.right : 0
    if (d < dist) {
      dist = d
      best = i
    }
  })
  return options.value[best]
}
function endPress() {
  press = null
  root.value?.removeAttribute('data-pressed')
}
function onPointerdown(e: PointerEvent) {
  if (props.disabled || e.button !== 0) return
  const opt = optionAt(e.clientX)
  if (!opt || opt.disabled) return
  const touch = e.pointerType === 'touch'
  // Touch picks on lift (so a swipe to scroll doesn't pick), but the pill itself drags right away
  const drag = !touch || opt.value === latest
  press = { id: e.pointerId, touch, drag, x: e.clientX, moved: false }
  if (drag) root.value?.setAttribute('data-pressed', '')
  if (!touch) {
    select(opt.value)
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    }
    catch { /* capture is a nicety */ }
  }
}
function onPointermove(e: PointerEvent) {
  if (!press || press.id !== e.pointerId) return
  if (!press.moved && Math.abs(e.clientX - press.x) < (press.touch ? 8 : 3)) return
  press.moved = true
  if (!press.drag) return
  const opt = optionAt(e.clientX)
  if (opt && !opt.disabled) select(opt.value)
}
function onPointerup(e: PointerEvent) {
  if (!press || press.id !== e.pointerId) return
  if (press.touch && !press.moved) {
    const opt = optionAt(e.clientX)
    if (opt) select(opt.value)
  }
  endPress()
}
</script>

<template>
  <div
    ref="root"
    class="segc"
    :data-size="size"
    :data-variant="variant"
    :data-motion="motion === 'slide' ? 'slide' : undefined"
    :data-full="fullWidth || undefined"
    :data-disabled="disabled || undefined"
  >
    <div ref="scroller" class="segc-scroller" @scroll="fades">
      <div
        ref="track"
        class="segc-track"
        :role="isTabs ? 'tablist' : 'radiogroup'"
        :aria-label="ariaLabel"
        :aria-labelledby="ariaLabelledby"
        :aria-disabled="disabled || undefined"
        :aria-orientation="isTabs ? 'horizontal' : undefined"
        @keydown="onKeydown"
        @pointerdown="onPointerdown"
        @pointermove="onPointermove"
        @pointerup="onPointerup"
        @pointercancel="endPress"
        @lostpointercapture="endPress"
      >
        <span ref="pill" class="segc-pill" aria-hidden="true" />
        <button
          v-for="(o, i) in options"
          :key="String(o.value)"
          type="button"
          class="segc-opt"
          :role="isTabs ? 'tab' : 'radio'"
          :aria-checked="isTabs ? undefined : i === activeIndex"
          :aria-selected="isTabs ? i === activeIndex : undefined"
          :aria-controls="isTabs ? o.controls : undefined"
          :aria-label="o.ariaLabel"
          :data-active="i === activeIndex || undefined"
          :disabled="o.disabled || disabled"
          :tabindex="i === tabbable ? 0 : -1"
          @click="select(o.value)"
        >
          <span class="segc-content">
            <span v-if="o.icon || $slots.icon" class="segc-icon">
              <slot name="icon" :option="o" :active="i === activeIndex"><UIcon v-if="o.icon" :name="o.icon" /></slot>
            </span>
            <!-- One weight for both states – only the color changes, so nothing shifts -->
            <span v-if="o.label != null || !o.icon" class="segc-label" dir="auto">{{ o.label ?? String(o.value) }}</span>
            <span v-if="countText(o.count) != null && countText(o.count) !== ''" :key="String(o.count)" class="segc-count">{{ countText(o.count) }}</span>
            <span v-if="o.badge != null" class="segc-badge">{{ o.badge }}</span>
          </span>
        </button>
      </div>
    </div>
  </div>
</template>

<style>
@property --segc-min { syntax: "<length>"; inherits: true; initial-value: 0px; }
@property --segc-fade-l { syntax: "<length>"; inherits: false; initial-value: 0px; }
@property --segc-fade-r { syntax: "<length>"; inherits: false; initial-value: 0px; }

.segc {
  --segc-ink: rgba(0, 0, 0, 0.88);
  --segc-text: rgba(0, 0, 0, 0.61);
  --segc-hover-text: rgba(0, 0, 0, 0.75);
  --segc-icon-color: rgba(0, 0, 0, 0.447);
  --segc-line: rgba(0, 0, 0, 0.06);
  --segc-wash: rgba(0, 0, 0, 0.03);
  --segc-fill: rgba(0, 0, 0, 0.06);
  --segc-track: rgba(0, 0, 0, 0.04);
  --segc-card: #fff;
  --segc-card-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --segc-accent: rgba(0, 96, 226, 0.765);
  --segc-accent-soft: rgba(0, 96, 226, 0.08);
  --segc-focus: rgba(0, 96, 226, 0.7);
  --segc-ease: cubic-bezier(0.25, 0.9, 0.3, 1);
  --segc-h: 28px;
  --segc-px: 10px;
  --segc-fs: 13px;
  --segc-lh: 20px;
  --segc-icon: 16px;
  --segc-gap: 8px;
  --segc-pad: 2px;
  --segc-ring: 4px;
  box-sizing: border-box;
  display: inline-flex;
  max-width: 100%;
  min-width: 0;
  vertical-align: middle;
  border-radius: 8px;
  font-size: var(--segc-fs);
  font-weight: 500;
  line-height: var(--segc-lh);
  color: var(--segc-text);
  -webkit-font-smoothing: antialiased;
}
.dark .segc {
  --segc-ink: rgba(255, 255, 255, 0.9);
  --segc-text: rgba(255, 255, 255, 0.62);
  --segc-hover-text: rgba(255, 255, 255, 0.78);
  --segc-icon-color: rgba(255, 255, 255, 0.46);
  --segc-line: rgba(255, 255, 255, 0.08);
  --segc-wash: rgba(255, 255, 255, 0.04);
  --segc-fill: rgba(255, 255, 255, 0.08);
  --segc-track: rgba(255, 255, 255, 0.05);
  --segc-card: #2c2c2f;
  --segc-card-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --segc-accent: #4fb0fe;
  --segc-accent-soft: rgba(77, 141, 255, 0.14);
  --segc-focus: rgba(77, 141, 255, 0.8);
}
.segc[data-size="sm"] { --segc-h: 24px; --segc-px: 8px; --segc-fs: 12px; --segc-lh: 16px; --segc-icon: 14px; --segc-gap: 6px; }
.segc[data-size="lg"] { --segc-h: 32px; --segc-px: 12px; }
.segc[data-full] { display: flex; width: 100%; }
.segc[data-disabled] { opacity: 0.5; pointer-events: none; }
.segc *, .segc *::before, .segc *::after { box-sizing: border-box; }

/* Scrolls sideways only when it doesn't fit; the padding keeps focus rings from being cut off */
.segc-scroller {
  position: relative;
  flex: 1;
  min-width: 0;
  overflow-x: auto;
  overflow-y: hidden;
  padding: var(--segc-pad);
  border-radius: inherit;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  -webkit-mask-image: linear-gradient(to right, transparent, #000 var(--segc-fade-l), #000 calc(100% - var(--segc-fade-r)), transparent);
  mask-image: linear-gradient(to right, transparent, #000 var(--segc-fade-l), #000 calc(100% - var(--segc-fade-r)), transparent);
  transition: --segc-fade-l 160ms ease, --segc-fade-r 160ms ease;
}
.segc-scroller::-webkit-scrollbar { display: none; }
.segc-track {
  position: relative;
  display: flex;
  width: max-content;
  min-width: 100%;
  /* Horizontal drags move the indicator; vertical ones still scroll the page */
  touch-action: pan-y;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}
.segc[data-overflow] .segc-track { touch-action: pan-x pan-y; }
.segc[data-full] .segc-track { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(var(--segc-min), 1fr); }
.segc[data-ready] .segc-track { transition: --segc-min 200ms var(--segc-ease); }

.segc-opt {
  position: relative;
  z-index: 1;
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  height: var(--segc-h);
  padding: 0 var(--segc-px);
  overflow: clip;
  border-radius: 6px;
  white-space: nowrap;
  cursor: pointer;
  transition: color 90ms ease, background-color 90ms ease;
}
.segc[data-ready]:not([data-full]) .segc-opt { transition: color 90ms ease, background-color 90ms ease, width 200ms var(--segc-ease); }
.segc-opt[data-active] { color: var(--segc-ink); }
.segc-opt:disabled { opacity: 0.4; cursor: not-allowed; }
.segc-opt:focus-visible { outline: 2px solid var(--segc-focus); outline-offset: -2px; }
@media (hover: hover) {
  .segc-opt:not([data-active]):not(:disabled):hover { background-color: var(--segc-wash); }
}

.segc-content { display: inline-flex; flex: none; align-items: center; gap: 6px; }
.segc[data-size="sm"] .segc-content { gap: 5px; }
.segc-icon { display: grid; place-items: center; width: var(--segc-icon); height: var(--segc-icon); overflow: hidden; color: var(--segc-icon-color); transition: color 90ms ease; --icon-stroke: 1.6; }
.segc-opt[data-active] .segc-icon { color: var(--segc-ink); }
.segc-icon > * { width: 100%; height: 100%; }
.segc-label { display: block; }

.segc-count {
  display: inline-grid;
  place-items: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 5px;
  background: var(--segc-fill);
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
  font-variant-numeric: tabular-nums;
  color: var(--segc-text);
  animation: segc-in 200ms var(--segc-ease) backwards;
}
.segc-opt[data-active] .segc-count { background: var(--segc-card); box-shadow: 0 0 0 0.5px var(--segc-line); color: var(--segc-ink); }
.segc[data-size="sm"] .segc-count { min-width: 14px; height: 14px; padding: 0 3px; border-radius: 4px; font-size: 10px; line-height: 14px; }
.segc-badge {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--segc-accent-soft);
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
  color: var(--segc-accent);
}
.segc[data-size="sm"] .segc-badge { height: 16px; padding: 0 5px; font-size: 10px; }

/* Left and right edges slide separately – the one facing the target leads a touch */
.segc-pill {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  right: 100%;
  z-index: 0;
  border-radius: 6px;
  background: var(--segc-fill);
  opacity: 0;
  pointer-events: none;
  transition: left 200ms var(--segc-ease), right 200ms var(--segc-ease), scale 120ms var(--segc-ease), opacity 120ms ease;
}
.segc-pill[data-dir="right"] { transition-duration: 220ms, 160ms, 120ms, 120ms; }
.segc-pill[data-dir="left"] { transition-duration: 160ms, 220ms, 120ms, 120ms; }
.segc[data-pressed]:not([data-variant="underline"]):not([data-motion]) .segc-pill { scale: 0.97; }
.segc[data-motion="slide"] .segc-pill { right: auto; transition: transform 340ms cubic-bezier(0.22, 1, 0.36, 1), width 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 120ms ease; }

/* Buttons: reaches a few px past its box so focus rings are never clipped, yet lines up with its neighbours */
.segc[data-variant="buttons"] { --segc-pad: var(--segc-ring); margin: calc(var(--segc-ring) * -1); max-width: calc(100% + var(--segc-ring) * 2); }
.segc[data-variant="buttons"][data-full] { width: calc(100% + var(--segc-ring) * 2); }
.segc[data-variant="buttons"] .segc-track { gap: var(--segc-gap); }
.segc[data-variant="buttons"] .segc-opt { box-shadow: inset 0 0 0 0.5px var(--segc-line); }
.segc[data-variant="buttons"] .segc-opt:focus-visible { outline-offset: 2px; }

.segc[data-variant="tray"] { background: var(--segc-track); }
.segc[data-variant="tray"] .segc-opt { height: calc(var(--segc-h) - var(--segc-pad) * 2); }
.segc[data-variant="tray"] .segc-pill { background: var(--segc-card); box-shadow: var(--segc-card-shadow); }

.segc[data-variant="underline"] { --segc-px: 2px; --segc-gap: 20px; border-radius: 0; box-shadow: inset 0 -0.5px 0 var(--segc-line); }
.segc[data-variant="underline"] .segc-scroller { padding: 0; }
.segc[data-variant="underline"]:not([data-full]) .segc-track { gap: var(--segc-gap); }
.segc[data-variant="underline"][data-full] { --segc-px: 10px; }
.segc[data-variant="underline"] .segc-opt { height: calc(var(--segc-h) + 6px); }
.segc[data-variant="underline"] .segc-opt:focus-visible { outline-offset: -2px; }
.segc[data-variant="underline"] .segc-pill { top: auto; height: 1.5px; border-radius: 1.5px 1.5px 0 0; background: var(--segc-ink); }
@media (hover: hover) {
  .segc[data-variant="underline"] .segc-opt:not([data-active]):not(:disabled):hover { background-color: transparent; color: var(--segc-hover-text); }
}

@keyframes segc-in { from { opacity: 0; transform: translateY(2px); filter: blur(2px); } to { opacity: 1; transform: none; filter: none; } }

/* Touch screens: every option at least 40px tall */
@media (hover: none) and (pointer: coarse) {
  .segc[data-size] { --segc-h: 40px; }
  .segc[data-size="lg"] { --segc-h: 44px; }
  .segc[data-variant="tray"][data-size] { --segc-h: 44px; }
  .segc[data-variant="underline"] .segc-opt { height: var(--segc-h); }
}
@media (prefers-reduced-motion: reduce) {
  .segc *, .segc *::before, .segc *::after { animation: none !important; transition: none !important; }
}
</style>

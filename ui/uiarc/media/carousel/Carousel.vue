<script lang="ts">
import { Comment, Fragment, Text } from 'vue'
import type { VNode } from 'vue'

/** Movement before a press counts as a drag or is left to the page as a vertical scroll, in px */
const SLOP = 6
/** Release speed in px/s that always moves at least one slide */
const FLICK = 360

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
/** Where a flick would come to rest, at the rate of a paging scroll view */
const project = (speed: number) => (speed / 1000) * 0.995 / 0.005
/** Past an edge every pixel costs more */
const rubber = (over: number, size: number) => (over * size * 0.55) / (size + 0.55 * over)
const unrubber = (by: number, size: number) => (by * size) / (0.55 * Math.max(1, size - by))

function speedOf(samples: [t: number, x: number][], now: number) {
  const recent = samples.filter(([t]) => now - t <= 90)
  const first = recent[0]
  const last = recent.at(-1)
  if (!first || !last || now - last[0] > 50 || last[0] <= first[0]) return 0
  return (last[1] - first[1]) / ((last[0] - first[0]) / 1000)
}

/** The slot's elements, one per slide, also out of `v-for` and `v-if` */
function flatten(nodes: VNode[], path = ''): { key: string, node: VNode }[] {
  return nodes.flatMap((node, i) => {
    const key = `${path}/${node.key == null ? i : `k${String(node.key)}`}`
    if (node.type === Fragment) return flatten((Array.isArray(node.children) ? node.children : []) as VNode[], key)
    if (node.type === Comment || (node.type === Text && !String(node.children).trim())) return []
    return { key, node }
  })
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'

const props = withDefaults(defineProps<{
  /** Names the carousel for screen readers, e.g. "From the autumn collection" */
  label: string
  /** Slide at the start when `v-model:index` is not used */
  defaultIndex?: number
  /** Width of one slide as a CSS length; `cqw` is a share of the carousel's width */
  slideSize?: string
  /** Names each slide and its indicator */
  slideLabel?: (index: number, count: number) => string
  /** Milliseconds per slide. Adds a play button; rotation pauses on hover, keyboard focus and drag, and is off with reduced motion */
  interval?: number
  /** Starts rotating on mount */
  autoplay?: boolean
}>(), {
  defaultIndex: 0,
  slideSize: 'min(80cqw, 340px)',
  slideLabel: (index: number, count: number) => `${index + 1} of ${count}`,
  interval: undefined,
  autoplay: false,
})
const model = defineModel<number>('index')
const slots = defineSlots<{
  /** One element per slide */
  default: () => VNode[]
}>()

const root = useTemplateRef<HTMLElement>('root')
const viewport = useTemplateRef<HTMLElement>('viewport')
const track = useTemplateRef<HTMLElement>('track')
const tabs = useTemplateRef<HTMLElement>('tabs')
const play = useTemplateRef<HTMLElement>('play')
const id = useId()

const slides = computed(() => flatten(slots.default()))
const count = computed(() => slides.value.length)
const last = computed(() => Math.max(0, count.value - 1))
const own = ref(props.defaultIndex)
const index = computed(() => clamp(model.value ?? own.value, 0, last.value))
/** The slide of the first render */
const asked = model.value ?? props.defaultIndex
const start = computed(() => clamp(asked, 0, last.value))

const playing = ref(props.autoplay)
const hovered = ref(false)
const focused = ref(false)
const dragging = ref(false)
const moving = ref(false)
const reduced = ref(false)
const said = ref('')
const canRotate = computed(() => !!props.interval && count.value > 1 && !reduced.value)
const running = computed(() => canRotate.value && playing.value && !hovered.value && !focused.value && !dragging.value)

const STIFF = stiffnessFor(0.24)
let x = 0
let speed = 0
/** From one slide to the next, in px */
let step = 0
let width = 0
let target = 0
/** How far each indicator has run out, 0 to 1. A pill keeps its own while it shrinks away */
let drains: number[] = []

interface Drag { pointer: number, startX: number, startY: number, origin: number, from: number, locked?: 'x' | 'y', caught: boolean, samples: [t: number, x: number][] }
let drag: Drag | null = null
let swipe: { raw: number, timer: ReturnType<typeof setTimeout> } | null = null
let swallow = false

const near = (i: number, at: number) => Math.max(0, 1 - Math.abs(at - i))

/** Everything reads the track's place: the size and dim of the slides, and the pill */
function paint() {
  if (!step || !track.value) return
  const at = -x / step
  track.value.style.transform = `translateX(${x.toFixed(2)}px)`
  for (const [i, el] of [...track.value.children].entries()) (el as HTMLElement).style.setProperty('--near', near(i, at).toFixed(4))
  const pill = clamp(at, 0, last.value)
  for (const [i, el] of [...tabs.value?.children ?? []].entries()) {
    (el as HTMLElement).style.setProperty('--near', near(i, pill).toFixed(4))
    if (drains[i] && i !== target && Math.abs(at - i) >= 1) drain(i, 0)
  }
}
function drain(i: number, part: number) {
  drains[i] = part
  ;(tabs.value?.children[i] as HTMLElement | undefined)?.style.setProperty('--spent', part.toFixed(4))
}

const band = (raw: number) => {
  const min = -last.value * step
  return raw > 0 ? rubber(raw, width) : raw < min ? min - rubber(min - raw, width) : raw
}
const unband = (at: number) => {
  const min = -last.value * step
  return at > 0 ? unrubber(at, width) : at < min ? min - unrubber(min - at, width) : at
}

function halt() {
  moving.value = false
  speed = 0
}
function glide(to: number) {
  halt()
  if (reduced.value) {
    x = -to * step
    paint()
  }
  else moving.value = true
}
useTicker(root, (ms) => {
  const goal = -target * step
  ;[x, speed] = pull(x, speed, goal, STIFF, Math.min(ms, 64))
  if (Math.abs(goal - x) < 0.1 && Math.abs(speed) < 2) {
    x = goal
    halt()
  }
  paint()
}, { active: moving })

useTicker(root, (ms) => {
  const part = Math.min(1, (drains[index.value] ?? 0) + ms / props.interval!)
  drain(index.value, part)
  if (part >= 1) select(index.value >= last.value ? 0 : index.value + 1, false)
}, { active: running, fps: 30 })

function select(to: number, announce = true) {
  target = clamp(to, 0, last.value)
  glide(target)
  if (target === index.value) return
  own.value = model.value = target
  if (announce) said.value = props.slideLabel(target, count.value)
  // Back when the parent keeps its own index
  void nextTick(follow)
}
function follow() {
  if (target === index.value) return
  target = index.value
  glide(target)
}

function measure() {
  const first = track.value?.firstElementChild
  if (!first || !viewport.value) return
  // The computed width keeps the sub-pixels and leaves out scale
  const next = Number.parseFloat(getComputedStyle(first).width) + Number.parseFloat(getComputedStyle(track.value!).columnGap)
  width = viewport.value.clientWidth || 1
  // From here on the script places the track instead of the stylesheet
  track.value!.dataset.measured = ''
  if (next !== step && !drag) {
    step = next
    halt()
    x = -target * step
  }
  paint()
}

/* A sideways trackpad swipe moves the track along and settles once it has run out */
function wheel(e: WheelEvent) {
  if (count.value < 2 || drag || !step) return
  if (!swipe && Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
  e.preventDefault()
  if (!swipe) halt()
  const raw = (swipe?.raw ?? unband(x)) - e.deltaX * (e.deltaMode === 1 ? 16 : 1)
  clearTimeout(swipe?.timer)
  x = band(raw)
  paint()
  swipe = {
    raw,
    timer: setTimeout(() => {
      swipe = null
      select(Math.round(-x / step))
    }, 120),
  }
}

function down(e: PointerEvent) {
  if (count.value < 2 || drag || !step || (e.pointerType === 'mouse' && e.button)) return
  swallow = false
  // A press catches a track in flight; one that has nearly landed is left alone, so a tap still selects
  const caught = moving.value && Math.abs(x + target * step) > 12
  if (caught) halt()
  drag = { pointer: e.pointerId, startX: e.clientX, startY: e.clientY, origin: 0, from: target, caught, samples: [] }
}
function move(e: PointerEvent) {
  if (drag?.pointer !== e.pointerId) return
  if (!drag.locked) {
    const dx = Math.abs(e.clientX - drag.startX)
    const dy = Math.abs(e.clientY - drag.startY)
    if (dx < SLOP && dy < SLOP) return
    drag.locked = dy > dx ? 'y' : 'x'
    if (dy > dx) return
    halt()
    // The slop is not made up for, so the track leaves without a jump
    drag.startX = e.clientX
    drag.origin = unband(x)
    viewport.value!.setPointerCapture(e.pointerId)
    dragging.value = true
  }
  if (drag.locked === 'y') return
  x = band(drag.origin + e.clientX - drag.startX)
  paint()
  drag.samples.push([e.timeStamp, e.clientX])
  if (drag.samples.length > 16) drag.samples.shift()
}
function finish(e: PointerEvent) {
  if (drag?.pointer !== e.pointerId) return
  const { locked, caught, from, samples } = drag
  const cancelled = e.type === 'pointercancel'
  drag = null
  if (locked === 'x') {
    swallow = true
    dragging.value = false
    const v = cancelled ? 0 : speedOf(samples, e.timeStamp)
    let to = Math.round(-(x + project(v)) / step)
    const way = v < 0 ? 1 : -1
    if (Math.abs(v) > FLICK && (to - from) * way < 1) to = from + way
    select(to)
  }
  else if (caught) {
    swallow = true
    select(Math.round(-x / step))
  }
  else if (cancelled) select(target)
  else if (!locked) {
    const hit = [...track.value!.children].findIndex((el) => {
      const r = el.getBoundingClientRect()
      return e.clientX >= r.left && e.clientX <= r.right
    })
    if (hit < 0 || hit === target) return
    swallow = true
    select(hit)
  }
}
/** The click after a drag does not reach a link in the slide */
function click(e: MouseEvent) {
  if (!swallow) return
  swallow = false
  e.preventDefault()
  e.stopPropagation()
}

function key(e: KeyboardEvent) {
  if (e.altKey || e.ctrlKey || e.metaKey || count.value < 2) return
  const el = e.target as HTMLElement
  if (el.closest('input, textarea, select, [contenteditable]')) return
  const to = { ArrowLeft: target - 1, ArrowRight: target + 1, Home: 0, End: last.value }[e.key]
  if (to === undefined) return
  e.preventDefault()
  select(to)
  if (el.getAttribute('role') === 'tab') (tabs.value?.children[target] as HTMLElement | undefined)?.focus({ preventScroll: true })
  else if (track.value?.contains(el)) viewport.value?.focus({ preventScroll: true })
}

function toggle() {
  playing.value = !playing.value
  // Pausing refills the pill: this slide stays until the viewer moves on
  if (!playing.value) drain(index.value, 0)
}
function focusin(e: FocusEvent) {
  const el = e.target as HTMLElement
  focused.value = el !== play.value && el.matches(':focus-visible')
}
function focusout(e: FocusEvent) {
  if (!root.value?.contains(e.relatedTarget as Node | null)) focused.value = false
}

let sizes: ResizeObserver | undefined
let reduce: MediaQueryList | undefined
const readReduced = () => (reduced.value = !!reduce?.matches)
onMounted(() => {
  reduce = matchMedia('(prefers-reduced-motion: reduce)')
  reduce.addEventListener('change', readReduced)
  readReduced()
  target = index.value
  measure()
  // Not in setup: a slot may only be read from the first render on
  watch(index, follow)
  watch([slides, () => props.slideSize], measure, { flush: 'post' })
  sizes = new ResizeObserver(measure)
  sizes.observe(viewport.value!)
  viewport.value!.addEventListener('wheel', wheel, { passive: false })
})
onBeforeUnmount(() => {
  reduce?.removeEventListener('change', readReduced)
  sizes?.disconnect()
  viewport.value?.removeEventListener('wheel', wheel)
  clearTimeout(swipe?.timer)
  drag = null
})
</script>

<template>
  <section
    ref="root"
    class="uca"
    aria-roledescription="carousel"
    :aria-label="label"
    :style="{ '--carousel-slide': slideSize, '--carousel-start': start }"
    @keydown="key"
    @focusin="focusin"
    @focusout="focusout"
  >
    <div
      ref="viewport"
      class="uca-viewport"
      role="group"
      aria-label="Slides"
      tabindex="0"
      :data-dragging="dragging || undefined"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="finish"
      @pointercancel="finish"
      @pointerenter="hovered = $event.pointerType === 'mouse'"
      @pointerleave="hovered = false"
      @click.capture="click"
      @dragstart.prevent
    >
      <div ref="track" class="uca-track">
        <div
          v-for="(slide, i) in slides"
          :id="`${id}-slide-${i}`"
          :key="slide.key"
          class="uca-slide"
          role="tabpanel"
          aria-roledescription="slide"
          :aria-label="slideLabel(i, count)"
          :inert="i !== index"
          :style="{ '--near0': near(i, start) }"
        >
          <component :is="slide.node" />
        </div>
      </div>
    </div>

    <div v-if="count > 1" class="uca-controls">
      <button v-if="canRotate" ref="play" type="button" class="uca-btn" :aria-label="playing ? 'Pause slide rotation' : 'Start slide rotation'" @click="toggle">
        <Transition name="uca-swap">
          <UIcon :key="playing ? 'pause' : 'play'" :name="playing ? 'i-hugeicons-pause' : 'i-hugeicons-play'" class="col-start-1 row-start-1 size-3.5" />
        </Transition>
      </button>
      <div ref="tabs" class="uca-tabs" role="tablist" aria-label="Choose a slide" :data-playing="playing || undefined">
        <button
          v-for="(slide, i) in slides"
          :key="slide.key"
          type="button"
          class="uca-tab"
          role="tab"
          :aria-selected="i === index"
          :aria-controls="`${id}-slide-${i}`"
          :aria-label="slideLabel(i, count)"
          :tabindex="i === index ? 0 : -1"
          :style="{ '--near0': near(i, start) }"
          @click="select(i)"
        >
          <span class="uca-dot" aria-hidden="true" />
        </button>
      </div>
      <div class="uca-arrows">
        <button type="button" class="uca-btn" aria-label="Previous slide" :aria-disabled="index === 0" @click="target > 0 && select(target - 1)">
          <UIcon name="i-hugeicons-arrow-left-01" class="size-4.5" />
        </button>
        <button type="button" class="uca-btn" aria-label="Next slide" :aria-disabled="index === last" @click="target < last && select(target + 1)">
          <UIcon name="i-hugeicons-arrow-right-01" class="size-4.5" />
        </button>
      </div>
    </div>
    <span class="sr-only" aria-live="polite" aria-atomic="true">{{ said }}</span>
  </section>
</template>

<style>
/* The root is the size container: slide widths, side padding and controls share one measure */
.uca {
  --carousel-gap: 1rem;
  --icon-stroke: 1.6;
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
  width: 100%;
  min-width: 0;
  container-type: inline-size;
}
/* Only sideways, so a focus ring inside the slide keeps its top and bottom */
.uca-viewport {
  position: relative;
  min-width: 0;
  overflow-x: clip;
  overflow-y: visible;
  border-radius: 1.25rem;
  cursor: grab;
  touch-action: pan-y;
  -webkit-tap-highlight-color: transparent;
}
.uca-viewport[data-dragging] { cursor: grabbing; }
/* The side padding centres the first and last slide */
.uca-track {
  display: flex;
  gap: var(--carousel-gap);
  padding-inline: calc((100cqw - var(--carousel-slide)) / 2);
  user-select: none;
  -webkit-user-select: none;
}
.uca-track:not([data-measured]) { translate: calc(var(--carousel-start) * -1 * (var(--carousel-slide) + var(--carousel-gap))) 0; }
.uca-slide {
  flex: 0 0 var(--carousel-slide);
  min-width: 0;
  transform: scale(calc(0.9 + 0.1 * var(--near, var(--near0))));
  opacity: calc(0.5 + 0.5 * var(--near, var(--near0)));
  will-change: transform, opacity;
}
.uca-slide img { -webkit-user-drag: none; }

/* The controls line up with the centred slide */
.uca-controls { display: flex; min-width: 0; align-items: center; gap: 0.5rem; padding-inline: calc((100cqw - var(--carousel-slide)) / 2); }
.uca-tabs { display: flex; min-width: 0; align-items: center; }
.uca-tab {
  display: grid;
  flex: none;
  place-items: center;
  height: 2rem;
  padding: 0 5px;
  border-radius: 9999px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.uca-dot {
  position: relative;
  display: block;
  width: calc(6px + 16px * var(--near, var(--near0)));
  height: 6px;
  overflow: hidden;
  border-radius: 9999px;
  background: var(--ui-border-accented);
  transition: background-color 0.14s var(--arc-ease-standard);
}
.uca-dot::before, .uca-dot::after { content: ''; position: absolute; inset: 0; }
.uca-dot::before { background: var(--arc-accent); opacity: var(--near, var(--near0)); }
/* Runs out from the left while the slides rotate */
.uca-dot::after { background: var(--ui-border-accented); transform: scaleX(var(--spent, 0)); transform-origin: 100% 50%; }
.uca-tabs:not([data-playing]) .uca-dot::after { transition: transform 0.18s var(--arc-ease-standard); }

.uca-arrows { display: flex; flex: none; gap: 0.5rem; margin-left: auto; }
.uca-btn {
  --uca-step: black;
  position: relative;
  display: grid;
  flex: none;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border: 1px solid color-mix(in oklab, var(--ui-border) 65%, var(--ui-bg));
  border-radius: 13px;
  background: var(--ui-bg);
  color: var(--ui-text-highlighted);
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition: color 0.14s var(--arc-ease-standard), background-color 0.14s var(--arc-ease-standard), border-color 0.14s var(--arc-ease-standard), opacity 0.14s var(--arc-ease-standard), transform 0.08s var(--arc-ease-standard);
}
.dark .uca-btn { --uca-step: white; }
.uca-btn[aria-disabled='true'] { color: var(--ui-text-muted); cursor: default; opacity: 0.5; }
.uca-btn:active:not([aria-disabled='true']) { transform: scale(0.97); background: var(--ui-bg-muted); }
@media (hover: hover) and (pointer: fine) {
  .uca-tab:hover .uca-dot { background: var(--ui-text-muted); }
  .uca-btn:hover {
    background: color-mix(in oklab, var(--ui-bg) 95.5%, var(--uca-step));
    border-color: color-mix(in oklab, var(--ui-border) 91%, var(--uca-step));
  }
}

:is(.uca-viewport, .uca-tab, .uca-btn):focus { outline: none; }
:is(.uca-viewport, .uca-tab, .uca-btn):focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); outline-offset: 2px; }
.uca-viewport:focus-visible { outline-offset: 4px; }
.uca-tab:focus-visible { outline-offset: -4px; }

.uca-swap-enter-active { transition: scale 0.24s var(--arc-ease-spring), opacity 0.14s var(--arc-ease-enter), filter 0.14s var(--arc-ease-enter); }
.uca-swap-leave-active { transition: scale 0.14s var(--arc-ease-standard), opacity 0.14s var(--arc-ease-standard), filter 0.14s var(--arc-ease-standard); }
.uca-swap-enter-from, .uca-swap-leave-to { opacity: 0; scale: 0.85; filter: blur(2px); }

@container (max-width: 340px) {
  .uca-controls { gap: 0.25rem; padding-inline: max(0px, calc((100cqw - var(--carousel-slide)) / 2 - 0.5rem)); }
  .uca-arrows { gap: 0.25rem; }
  .uca-tab { padding: 0 4px; }
}
/* On touch the indicators get their own row and every target is 44px */
@media (pointer: coarse) {
  .uca-controls { flex-wrap: wrap; justify-content: center; padding-inline: 0; }
  .uca-tabs { order: 1; flex-basis: 100%; flex-wrap: wrap; justify-content: center; }
  .uca-tab { min-width: 44px; min-height: 44px; }
  .uca-arrows { margin-left: 0; }
  .uca-btn { width: 44px; height: 44px; }
}
@media (prefers-reduced-motion: reduce) {
  .uca-dot, .uca-dot::after, .uca-btn { transition: none !important; }
  .uca-btn:active { transform: none !important; }
  [class*='uca-swap-'] { transition: opacity 0.08s; scale: none; filter: none; }
}
</style>

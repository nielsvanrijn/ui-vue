<script lang="ts">
export type Range = [number, number]

/** Rubber-band travel past a limit, and the reach of a bar edge on release, both in px */
const STRETCH = 10
const BIN_SNAP = 9

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const rubber = (by: number) => Math.sign(by) * (1 - 1 / ((Math.abs(by) * 0.55) / STRETCH + 1)) * STRETCH
/** How far a release still carries, from a scroll-like deceleration */
const project = (speed: number) => speed * 0.099
const decimalsOf = (v: number) => (String(v).split('.')[1] ?? '').length
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, ref, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import { histogram } from './histogram'

const props = withDefaults(defineProps<{
  /** Visible label. The thumbs are named from it unless `thumbLabels` is set */
  label: string
  /** Raw values the histogram counts, such as every listing's price */
  data: number[]
  /** Range at the start when `v-model:value` is not used; `[min, max]` by default */
  defaultValue?: Range
  /** The smallest data value (or 0) by default */
  min?: number
  /** The largest data value by default */
  max?: number
  step?: number
  /** How many bars the histogram draws */
  bins?: number
  /** A thumb released near a bar edge settles on it, so the range never cuts a bar in half */
  snapToBins?: boolean
  /** Closest the two thumbs may sit, in steps */
  minStepsBetweenThumbs?: number
  /** Formats the readout and the spoken values */
  format?: (value: number) => string
  /** Names of the two thumbs; "<label>, minimum" and "<label>, maximum" by default */
  thumbLabels?: [string, string]
  /** Submits the range with a form, one hidden input per thumb */
  name?: string
  disabled?: boolean
}>(), {
  defaultValue: undefined,
  min: undefined,
  max: undefined,
  step: 1,
  bins: 32,
  snapToBins: true,
  minStepsBetweenThumbs: 1,
  format: undefined,
  thumbLabels: undefined,
  name: undefined,
  disabled: false,
})
const model = defineModel<Range>('value')
const emit = defineEmits<{
  /** A drag was released or a key changed the range */
  valueCommit: [value: Range]
}>()

const root = useTemplateRef<HTMLElement>('root')
const track = useTemplateRef<HTMLElement>('track')
const lit = useTemplateRef<HTMLElement>('lit')
const fill = useTemplateRef<HTMLElement>('fill')
const layers = useTemplateRef<HTMLElement[]>('layers')
const thumbs = useTemplateRef<HTMLElement[]>('thumbs')
const labelId = useId()

const by = computed(() => props.step > 0 ? props.step : 1)
const low = computed(() => props.min ?? Math.floor(Math.min(...props.data, 0)))
const high = computed(() => props.max ?? Math.ceil(Math.max(...props.data, low.value + by.value)))
const span = computed(() => high.value - low.value || 1)
const decimals = computed(() => Math.max(decimalsOf(by.value), decimalsOf(low.value)))
const gap = computed(() => props.minStepsBetweenThumbs * by.value)

const own = ref<Range>(props.defaultValue ?? [low.value, high.value])
const values = computed<Range>(() => model.value ?? own.value)
const text = (v: number) => props.format?.(v)
  ?? v.toLocaleString('en-US', { minimumFractionDigits: decimals.value, maximumFractionDigits: decimals.value })

const bars = computed(() => {
  const counts = histogram(props.data, low.value, high.value, props.bins)
  const most = Math.max(1, ...counts)
  return counts.map(n => `${n ? Math.max(4, (n / most) * 100) : 0}%`)
})

const pct = (v: number) => ((v - low.value) / span.value) * 100
const valueAt = (at: number) => low.value + (at / 100) * span.value
const snap = (v: number) => Number((low.value + Math.round((v - low.value) / by.value) * by.value).toFixed(decimals.value))
const lowOf = (i: number, range: Range) => i ? range[0] + gap.value : low.value
const highOf = (i: number, range: Range) => i ? high.value : range[1] - gap.value
const settle = (i: number, v: number, range: Range) => clamp(snap(clamp(v, low.value, high.value)), lowOf(i, range), highOf(i, range))

/**
 * A thumb in % of the track. `at` springs to `goal`, or follows the pointer while held;
 * `lag` is what a press still has to catch up
 */
interface Thumb { at: number, speed: number, goal: number, lag: number, lagSpeed: number }
interface Drag { pointer: number, i: number | null, grab: number, x: number, raw: number, samples: { t: number, at: number }[] }

const STIFF = stiffnessFor(0.16)
const state = values.value.map((v): Thumb => ({ at: pct(v), speed: 0, goal: pct(v), lag: 0, lagSpeed: 0 }))
/** The range as the last gesture left it, ahead of the next render */
let latest = values.value
let drag: Drag | null = null
let reduce: MediaQueryList | undefined
const still = () => reduce?.matches ?? false

const awake = ref(false)
const held = ref<number | null>(null)
const lastActive = ref(1)

const shift = (at: number) => `translateX(${(at - 100).toFixed(4)}%)`
const cut = (a: number, b: number) => `inset(0 ${(100 - clamp(b, 0, 100)).toFixed(3)}% 0 ${clamp(a, 0, 100).toFixed(3)}%)`
// For the first render only; after that `paint` places everything
const startCut = { clipPath: cut(state[0]!.at, state[1]!.at) }
const startShift = state.map(s => ({ transform: shift(s.at) }))

const shown = (i: number) => state[i]!.at + state[i]!.lag

/** One clip for the lit bars and the track, so both cut at the thumb on the same frame */
function paint() {
  const clip = cut(shown(0), shown(1))
  if (lit.value) lit.value.style.clipPath = clip
  if (fill.value) fill.value.style.clipPath = clip
  layers.value?.forEach((el, i) => (el.style.transform = shift(shown(i))))
}

// A render puts the start styles back
onUpdated(paint)

useTicker(root, (ms) => {
  const dt = Math.min(ms, 64)
  let moving = false
  state.forEach((s, i) => {
    if (drag?.i !== i) {
      [s.at, s.speed] = pull(s.at, s.speed, s.goal, STIFF, dt)
      if (Math.abs(s.goal - s.at) < 0.002 && Math.abs(s.speed) < 0.02) stop(s, s.goal)
      else moving = true
    }
    if (s.lag) {
      [s.lag, s.lagSpeed] = pull(s.lag, s.lagSpeed, 0, STIFF, dt)
      if (Math.abs(s.lag) < 0.002 && Math.abs(s.lagSpeed) < 0.02) s.lag = s.lagSpeed = 0
      else moving = true
    }
  })
  paint()
  if (!moving) awake.value = false
}, { active: awake })

function stop(s: Thumb, at: number) {
  s.at = at
  s.speed = s.lag = s.lagSpeed = 0
}
/** Springs a thumb to a place from where it is drawn now */
function glide(i: number, to: number) {
  const s = state[i]!
  s.goal = to
  stop(s, still() ? to : shown(i))
  if (still()) paint()
  else awake.value = true
}
/** Follows the range from outside, also back when the parent keeps its own value */
function sync() {
  latest = values.value
  latest.forEach((v, i) => {
    if (drag?.i !== i && state[i]!.goal !== pct(v)) glide(i, pct(v))
  })
}
watch([values, low, high], sync)

function change(i: number, v: number) {
  if (latest[i] === v) return
  latest = i ? [latest[0], v] : [v, latest[1]]
  own.value = latest
  model.value = latest
}
function commit() {
  emit('valueCommit', latest)
  void nextTick(sync)
}

const nearest = (at: number) => {
  const [a, b] = latest.map(v => Math.abs(at - pct(v))) as Range
  if (a === b) return at < pct(latest[0]) ? 0 : 1
  return a < b ? 0 : 1
}
const place = (e: PointerEvent) => {
  const r = track.value!.getBoundingClientRect()
  return { at: ((e.clientX - r.left) / (r.width || 1)) * 100, width: r.width || 1 }
}
const focus = (i: number) => thumbs.value?.[i]?.focus({ preventScroll: true })

function begin(d: Drag, i: number, at: number, e: PointerEvent, press: boolean) {
  const from = shown(i)
  d.i = i
  d.grab = press ? 0 : at - from
  stop(state[i]!, from)
  held.value = lastActive.value = i
  focus(i)
  if (press) follow(d, at, e)
  if (press && !still()) {
    state[i]!.lag = from - state[i]!.at
    awake.value = true
    paint()
  }
  d.samples = [{ t: e.timeStamp, at: state[i]!.at }]
}
function follow(d: Drag, at: number, e: PointerEvent) {
  if (d.i === null) return
  const { width } = place(e)
  const raw = at - d.grab
  const edge = clamp(raw, pct(lowOf(d.i, latest)), pct(highOf(d.i, latest)))
  const to = still() ? edge : edge + (rubber(((raw - edge) / 100) * width) / width) * 100
  state[d.i]!.at = to
  d.raw = raw
  d.samples.push({ t: e.timeStamp, at: to })
  if (d.samples.length > 6) d.samples.shift()
  paint()
  change(d.i, settle(d.i, valueAt(raw), latest))
}

function down(e: PointerEvent) {
  if (props.disabled || e.button || !e.isPrimary) return
  const { at } = place(e)
  const grabbed = (e.target as HTMLElement).closest<HTMLElement>('[data-thumb]')
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  drag = { pointer: e.pointerId, i: null, grab: 0, x: e.clientX, raw: at, samples: [] }
  // Thumbs on top of each other wait for the first movement to tell which one is meant
  if (grabbed && latest[1] - latest[0] <= gap.value) return focus(Number(grabbed.dataset.thumb))
  begin(drag, grabbed ? Number(grabbed.dataset.thumb) : nearest(at), at, e, !grabbed)
}
function move(e: PointerEvent) {
  if (drag?.pointer !== e.pointerId) return
  const { at, width } = place(e)
  if (drag.i === null) {
    const dx = e.clientX - drag.x
    if (Math.abs(dx) < 2) return
    begin(drag, dx < 0 ? 0 : 1, at - (dx / width) * 100, e, false)
  }
  follow(drag, at, e)
}
function end(e: PointerEvent) {
  if (drag?.pointer !== e.pointerId) return
  const { i, raw, samples } = drag
  const { width } = place(e)
  drag = null
  if (i === null) return
  const first = samples[0]!
  const last = samples.at(-1)!
  const elapsed = (last.t - first.t) / 1000
  const speed = (elapsed > 0.008 && e.timeStamp - last.t < 60 ? (last.at - first.at) / elapsed : 0) + state[i]!.lagSpeed
  // Momentum carries at most one bar further; then a nearby bar edge claims the thumb
  const bin = 100 / props.bins
  const landing = clamp(raw + (e.type === 'pointerup' ? clamp(project(speed), -bin, bin) : 0), 0, 100)
  const edge = Math.round(landing / bin) * bin
  const near = props.snapToBins && (Math.abs(edge - landing) / 100) * width <= BIN_SNAP
  const next = settle(i, valueAt(near ? edge : landing), latest)
  glide(i, pct(next))
  change(i, next)
  held.value = null
  commit()
}

const KEYS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 2, PageDown: -2 }
function key(i: number, e: KeyboardEvent) {
  if (props.disabled) return
  const now = latest[i]!
  const way = KEYS[e.key]
  let want: number
  if (e.key === 'Home') want = lowOf(i, latest)
  else if (e.key === 'End') want = highOf(i, latest)
  else if (!way) return
  else if (Math.abs(way) === 2 || e.shiftKey) {
    // To the next bar edge in that direction
    const bar = span.value / props.bins
    const at = (now - low.value) / bar
    want = low.value + (way > 0 ? Math.floor(at + 1e-6) + 1 : Math.ceil(at - 1e-6) - 1) * bar
  }
  else want = now + way * by.value
  e.preventDefault()
  lastActive.value = i
  const next = settle(i, want, latest)
  if (next === now) return
  change(i, next)
  commit()
}

onMounted(() => {
  reduce = matchMedia('(prefers-reduced-motion: reduce)')
})
onBeforeUnmount(() => {
  drag = null
})

const names = computed(() => props.thumbLabels ?? [`${props.label}, minimum`, `${props.label}, maximum`])
</script>

<template>
  <div
    ref="root"
    class="urh grid w-full min-w-0 gap-3 text-[13px]/[1.45] tracking-[-0.005em] text-highlighted select-none"
    role="group"
    :aria-labelledby="labelId"
    :data-disabled="disabled || undefined"
    :data-dragging="held !== null || undefined"
  >
    <div class="flex min-w-0 items-baseline justify-between gap-4">
      <span :id="labelId" class="min-w-0 font-medium">{{ label }}</span>
      <span class="inline-flex flex-none items-baseline gap-[0.3em] font-medium whitespace-nowrap text-(--arc-link) tabular-nums" aria-hidden="true">
        {{ text(values[0]) }}<span class="text-muted">–</span>{{ text(values[1]) }}
      </span>
    </div>
    <div
      class="urh-control relative grid cursor-pointer touch-pan-y"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="end"
      @pointercancel="end"
      @lostpointercapture="end"
      @mousedown.prevent
    >
      <div class="urh-chart relative" aria-hidden="true">
        <div class="absolute inset-0 flex items-end gap-0.5">
          <span v-for="(h, i) in bars" :key="i" class="urh-bar" :style="{ height: h }" />
        </div>
        <div ref="lit" class="urh-lit absolute inset-0 flex items-end gap-0.5" :style="startCut">
          <span v-for="(h, i) in bars" :key="i" class="urh-bar" :style="{ height: h }" />
        </div>
      </div>
      <div class="relative h-8">
        <div ref="track" class="urh-track absolute top-1/2 rounded-full">
          <div ref="fill" class="absolute inset-0 rounded-[inherit] bg-(--arc-accent)" :style="startCut" />
        </div>
        <div class="urh-thumbs pointer-events-none absolute inset-y-0">
          <!-- As wide as the track, so a percentage places the thumb without measuring -->
          <div v-for="(v, i) in values" :key="i" ref="layers" class="absolute inset-0" :class="lastActive === i ? 'z-2' : 'z-1'" :style="startShift[i]">
            <span class="urh-guide" :data-on="held === i || undefined" aria-hidden="true" />
            <div
              ref="thumbs"
              class="urh-thumb"
              role="slider"
              :data-thumb="i"
              :data-held="held === i || undefined"
              :tabindex="disabled ? -1 : 0"
              :aria-label="names[i]"
              :aria-valuemin="lowOf(i, values)"
              :aria-valuemax="highOf(i, values)"
              :aria-valuenow="v"
              :aria-valuetext="text(v)"
              aria-orientation="horizontal"
              :aria-disabled="disabled || undefined"
              @keydown="key(i, $event)"
            />
          </div>
        </div>
      </div>
    </div>
    <template v-if="name">
      <input v-for="(v, i) in values" :key="i" type="hidden" :name="name" :value="v" :disabled="disabled">
    </template>
  </div>
</template>

<style>
/* Chart and track share an inset of half a thumb, so every bar sits over the values it counts */
:where(.urh) {
  --histogram-height: 76px;
  --histogram-thumb: 22px;
  --histogram-track: 4px;
  --urh-track: oklch(91% 0 0);
  --urh-knob: #fff;
  --urh-shadow: 0 0 0 0.5px oklch(0% 0 0 / 0.07), 0 1px 2px oklch(0% 0 0 / 0.14), 0 2px 6px oklch(0% 0 0 / 0.06);
}
:where(.dark .urh) {
  --urh-track: oklch(31% 0 0);
  --urh-knob: oklch(97% 0 0);
  --urh-shadow: 0 0 0 0.5px oklch(0% 0 0 / 0.3), 0 1px 2px oklch(0% 0 0 / 0.35), 0 2px 6px oklch(0% 0 0 / 0.2);
}

.urh-control { -webkit-tap-highlight-color: transparent; }
.urh-chart { height: var(--histogram-height); margin: 0 calc(var(--histogram-thumb) / 2); }
.urh-bar {
  flex: 1 1 0;
  min-width: 0;
  border-radius: 3px 3px 1px 1px;
  background: color-mix(in oklab, var(--ui-text-highlighted) 11%, transparent);
}
.urh-lit .urh-bar { background: var(--arc-accent); }
.urh-track {
  right: calc(var(--histogram-thumb) / 2);
  left: calc(var(--histogram-thumb) / 2);
  height: var(--histogram-track);
  margin-top: calc(var(--histogram-track) / -2);
  background: var(--urh-track);
}
.urh-thumbs { right: calc(var(--histogram-thumb) / 2); left: calc(var(--histogram-thumb) / 2); }

/* A hairline from a held thumb through the chart shows where the range cuts */
.urh-guide {
  position: absolute;
  right: 0;
  bottom: 50%;
  width: 1px;
  height: calc(var(--histogram-height) + 50% + 2px);
  translate: 50% 0;
  background: var(--arc-accent);
  opacity: 0;
  transform: scaleY(0.6);
  transform-origin: 50% 100%;
  transition: opacity 0.14s var(--arc-ease-standard), transform 0.18s var(--arc-ease-enter);
}
.urh-guide[data-on] { opacity: 1; transform: none; }
.urh-thumb {
  position: absolute;
  top: 50%;
  right: 0;
  width: var(--histogram-thumb);
  height: var(--histogram-thumb);
  translate: 50% -50%;
  border-radius: 9999px;
  background: var(--urh-knob);
  box-shadow: var(--urh-shadow);
  pointer-events: auto;
  cursor: grab;
  transition: transform 0.24s var(--arc-ease-spring);
}
.urh-thumb[data-held] { transform: scale(0.97); }
.urh-thumb::after { content: ''; position: absolute; inset: -11px; border-radius: inherit; }
.urh-thumb:focus { outline: none; }
.urh-thumb:focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); outline-offset: 2px; }

.urh[data-dragging] :is(.urh-control, .urh-thumb) { cursor: grabbing; }
.urh[data-disabled] { opacity: 0.5; }
.urh[data-disabled] :is(.urh-control, .urh-thumb) { cursor: not-allowed; }
@media (prefers-reduced-motion: reduce) {
  .urh-guide, .urh-thumb { transition: none; }
  .urh-guide, .urh-thumb[data-held] { transform: none; }
}
</style>

<script lang="ts">
/** How far the tape may be pulled past an end, and how far a tap may wander before it is a drag, in px */
const STRETCH = 44
const TAP_SLOP = 4
/** A scroll-like throw: seconds of travel per unit of speed, and the time constant of its slowing down in ms */
const POWER = 0.42
const TIME_CONSTANT = 260

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const rubber = (by: number) => Math.sign(by) * (1 - 1 / ((Math.abs(by) * 0.55) / STRETCH + 1)) * STRETCH
const decimalsOf = (v: number) => (String(v).split('.')[1] ?? '').length
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, ref, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import RulerReadout from './RulerReadout.vue'

const props = withDefaults(defineProps<{
  /** Visible label; it also names the control */
  label: string
  /** Value at the start when `v-model:value` is not used; `min` by default */
  defaultValue?: number
  min?: number
  max?: number
  /** The value of one small tick. The tape always rests on a tick */
  step?: number
  /** Distance of PageUp, PageDown and Shift with an arrow; one labelled tick by default */
  largeStep?: number
  /** Small ticks between labelled ticks */
  majorEvery?: number
  /** Pixels between small ticks. Wider spacing gives finer control */
  spacing?: number
  /** Formats the readout, the tick labels and the spoken value */
  format?: (value: number) => string
  /** Unit after the readout, also spoken, such as "cm" */
  unit?: string
  /** Submits the value with a form */
  name?: string
  disabled?: boolean
}>(), {
  defaultValue: undefined,
  min: 0,
  max: 100,
  step: 1,
  largeStep: undefined,
  majorEvery: 10,
  spacing: 10,
  format: undefined,
  unit: undefined,
  name: undefined,
  disabled: false,
})
/** Changes with every tick that passes the needle, also while the tape coasts */
const model = defineModel<number>('value')
const emit = defineEmits<{
  /** A drag, flick, tap, scroll or key has chosen a value */
  valueCommit: [value: number]
}>()

const view = useTemplateRef<HTMLElement>('view')
const tape = useTemplateRef<HTMLElement>('tape')
const labelId = useId()

const by = computed(() => props.step > 0 ? props.step : 1)
const decimals = computed(() => Math.max(decimalsOf(by.value), decimalsOf(props.min)))
const perUnit = computed(() => props.spacing / by.value)
const large = computed(() => props.largeStep ?? by.value * props.majorEvery)
const snap = (v: number) => clamp(Number((props.min + Math.round((v - props.min) / by.value) * by.value).toFixed(decimals.value)), props.min, props.max)

const own = ref(props.defaultValue ?? props.min)
const current = computed(() => snap(model.value ?? own.value))

const text = computed(() => props.format?.(current.value)
  ?? current.value.toLocaleString('en-US', { minimumFractionDigits: decimals.value, maximumFractionDigits: decimals.value }))
const majors = computed(() => {
  const step = by.value * props.majorEvery
  // Only the decimals their own spacing needs, so a scale of halves reads 30, 35, 40
  const maximumFractionDigits = decimalsOf(Number(step.toFixed(decimals.value)))
  return Array.from({ length: Math.floor((props.max - props.min) / step + 1e-9) + 1 }, (_, i) => {
    const mark = Number((props.min + i * step).toFixed(decimals.value))
    return { mark, left: `${i * props.spacing * props.majorEvery}px`, text: props.format?.(mark) ?? mark.toLocaleString('en-US', { maximumFractionDigits }) }
  })
})

/** Moves the tape by itself: a spring to a value, or a throw that slows down from `from` */
type Flight = { to: number, stiffness: number, land?: () => void } | { to: number, from: number, time: number, land: () => void }
interface Drag { pointer: number, x: number, from: number, moved: boolean, caught: boolean, samples: { t: number, at: number }[] }

const GLIDE = stiffnessFor(0.16)
const HOME = stiffnessFor(0.24)
/** The value under the needle with its fraction, and its speed per second */
let at = current.value
let speed = 0
/** The value as the last gesture left it, ahead of the next render */
let latest = current.value
let flight: Flight | null = null
let drag: Drag | null = null
let pause: ReturnType<typeof setTimeout> | undefined
const awake = ref(false)
const dragging = ref(false)
const reduced = ref(false)

const shift = () => `translateX(${(-(at - props.min) * perUnit.value).toFixed(3)}px)`
const startShift = shift()
const paint = () => {
  if (tape.value) tape.value.style.transform = shift()
}
// A render puts the start style back
onUpdated(paint)

const onScreen = useTicker(view, (ms) => {
  const f = flight
  if (!f) return void (awake.value = false)
  const dt = Math.min(ms, 64)
  if ('time' in f) {
    f.time += dt
    const left = (f.from - f.to) * Math.exp(-f.time / TIME_CONSTANT)
    at = f.to + left
    speed = (-left / TIME_CONSTANT) * 1000
    if (Math.abs(left) <= by.value / 200) return land()
  }
  else {
    [at, speed] = pull(at, speed, f.to, f.stiffness, dt)
    if (Math.abs(f.to - at) < by.value / 200 && Math.abs(speed) < by.value / 20) return land()
  }
  paint()
  if (f.land) change(snap(at))
}, { active: awake })

function land() {
  const f = flight
  if (!f) return
  at = f.to
  halt()
  paint()
  f.land?.()
}
function halt() {
  flight = null
  speed = 0
  awake.value = false
}
function fly(f: Flight) {
  flight = f
  if (reduced.value || !onScreen.value || at === f.to) land()
  else awake.value = true
}
// Out of view nobody sees the tape coast, but the value still has to arrive
watch(onScreen, on => on || land())

function change(v: number) {
  if (latest === v) return
  latest = own.value = v
  model.value = v
}
function commit(v: number) {
  emit('valueCommit', v)
  // Back when the parent keeps its own value
  void nextTick(sync)
}
/** Keeps the speed the tape already has */
function glide(to: number) {
  change(to)
  fly({ to, stiffness: GLIDE })
  commit(to)
}
function sync() {
  if (current.value === latest) return
  latest = current.value
  if (!drag) fly({ to: latest, stiffness: GLIDE })
}
watch(current, sync)
watch([() => props.min, perUnit], paint, { flush: 'post' })

function wheel(e: WheelEvent) {
  // Vertical scrolling is for the page
  if (props.disabled || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
  e.preventDefault()
  if (drag) return
  halt()
  at = clamp(at + e.deltaX / perUnit.value, props.min, props.max)
  paint()
  change(snap(at))
  clearTimeout(pause)
  pause = setTimeout(() => drag || glide(snap(at)), 120)
}

function down(e: PointerEvent) {
  if (props.disabled || e.button || !e.isPrimary) return
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  el.focus({ preventScroll: true })
  // Catches a coasting tape where it is, like a finger on a spinning wheel
  const caught = !!flight
  halt()
  drag = { pointer: e.pointerId, x: e.clientX, from: at, moved: false, caught, samples: [{ t: e.timeStamp, at }] }
}
function move(e: PointerEvent) {
  const d = drag
  if (d?.pointer !== e.pointerId) return
  const dx = e.clientX - d.x
  if (!d.moved && Math.abs(dx) < TAP_SLOP) return
  d.moved = dragging.value = true
  const raw = d.from - dx / perUnit.value
  const edge = clamp(raw, props.min, props.max)
  at = reduced.value ? edge : edge + rubber((raw - edge) * perUnit.value) / perUnit.value
  paint()
  d.samples.push({ t: e.timeStamp, at })
  if (d.samples.length > 6) d.samples.shift()
  change(snap(edge))
}
function end(e: PointerEvent) {
  const d = drag
  if (d?.pointer !== e.pointerId) return
  drag = null
  dragging.value = false
  const up = e.type === 'pointerup'
  if (!d.moved) {
    if (up) {
      const r = view.value!.getBoundingClientRect()
      glide(snap(at + (e.clientX - (r.left + r.width / 2)) / perUnit.value))
    }
    // The page took the gesture to scroll; a tape caught between two ticks still has to land
    else if (d.caught) glide(snap(at))
    return
  }
  const first = d.samples[0]!
  const last = d.samples.at(-1)!
  const elapsed = (last.t - first.t) / 1000
  const thrown = up && elapsed > 0.008 && e.timeStamp - last.t < 60 ? (last.at - first.at) / elapsed : 0
  const arrive = () => {
    change(snap(at))
    commit(latest)
  }
  if (at < props.min || at > props.max) fly({ to: clamp(at, props.min, props.max), stiffness: HOME, land: arrive })
  else fly({ to: snap(at + (reduced.value ? 0 : POWER * thrown)), from: at, time: 0, land: arrive })
}

const WAY: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 1, PageDown: -1 }
function key(e: KeyboardEvent) {
  if (props.disabled) return
  const way = WAY[e.key]
  let want: number
  if (e.key === 'Home') want = props.min
  else if (e.key === 'End') want = props.max
  else if (way) want = latest + way * (e.shiftKey || e.key.startsWith('Page') ? large.value : by.value)
  else return
  e.preventDefault()
  const next = snap(want)
  if (next !== latest) glide(next)
}

let query: MediaQueryList | undefined
const follow = () => (reduced.value = query!.matches)
onMounted(() => {
  query = matchMedia('(prefers-reduced-motion: reduce)')
  query.addEventListener('change', follow)
  follow()
})
onBeforeUnmount(() => {
  query?.removeEventListener('change', follow)
  clearTimeout(pause)
  drag = flight = null
})
</script>

<template>
  <div
    class="arc-rul grid w-full min-w-0 justify-items-center gap-1 text-[13px]/[1.45] tracking-[-0.065px] text-highlighted select-none"
    :class="disabled && 'opacity-50'"
  >
    <span :id="labelId" class="text-toned">{{ label }}</span>
    <div class="mb-3 inline-flex items-baseline gap-[0.3em] text-[15px]/[1.1] font-medium text-(--arc-link) tabular-nums" aria-hidden="true">
      <RulerReadout :value="current" :text="text" :reduced="reduced" />
      <span v-if="unit" class="text-[13px]/[1.1] text-toned">{{ unit }}</span>
    </div>
    <div
      ref="view"
      class="arc-rul-view relative w-full touch-pan-y overflow-hidden rounded-[14px] border border-default/70 bg-default dark:border-default"
      :class="disabled ? 'cursor-not-allowed' : dragging ? 'cursor-grabbing' : 'cursor-grab'"
      role="slider"
      :tabindex="disabled ? -1 : 0"
      :aria-labelledby="labelId"
      :aria-valuemin="min"
      :aria-valuemax="max"
      :aria-valuenow="current"
      :aria-valuetext="unit ? `${text} ${unit}` : text"
      aria-orientation="horizontal"
      :aria-disabled="disabled || undefined"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="end"
      @pointercancel="end"
      @lostpointercapture="end"
      @keydown="key"
      @wheel="wheel"
    >
      <div class="arc-rul-fade absolute inset-0">
        <div
          ref="tape"
          class="arc-rul-tape absolute inset-y-0 will-change-transform"
          :style="{
            '--arc-rul-by-major': `${spacing * majorEvery}px`,
            '--arc-rul-by-half': majorEvery % 2 ? '0px' : `${(spacing * majorEvery) / 2}px`,
            '--arc-rul-by-one': `${spacing}px`,
            'width': `${(max - min) * perUnit + 1}px`,
            'transform': startShift,
          }"
        >
          <span class="arc-rul-ticks absolute inset-x-0 top-0 h-7" />
          <span v-for="m in majors" :key="m.mark" class="pointer-events-none absolute top-9 -translate-x-1/2 text-xs/[1.45] whitespace-nowrap text-muted tabular-nums" :style="{ left: m.left }">{{ m.text }}</span>
        </div>
      </div>
      <span class="pointer-events-none absolute top-0 left-[calc(50%-1px)] h-9 w-0.5 rounded-b-full bg-(--arc-accent)" aria-hidden="true" />
    </div>
    <input v-if="name" type="hidden" :name="name" :value="current" :disabled="disabled">
  </div>
</template>

<style>
:where(.arc-rul) {
  --ruler-height: 4.5rem;
  --arc-rul-tick: color-mix(in oklab, var(--ui-text) 20%, transparent);
  --arc-rul-major: color-mix(in oklab, var(--ui-text) 48%, transparent);
}
.arc-rul-view { height: var(--ruler-height); -webkit-tap-highlight-color: transparent; }
.arc-rul-view:focus { outline: none; }
.arc-rul-view:focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); outline-offset: 2px; }
.arc-rul-fade { mask-image: linear-gradient(to right, transparent, #000 22%, #000 78%, transparent); }
/* Half a pixel back, so that a tick of one pixel stands right under the needle */
.arc-rul-tape { left: calc(50% - 0.5px); }
.arc-rul-ticks {
  background-image:
    linear-gradient(to right, var(--arc-rul-major) 0 1px, transparent 1px),
    linear-gradient(to right, var(--arc-rul-tick) 0 1px, transparent 1px),
    linear-gradient(to right, var(--arc-rul-tick) 0 1px, transparent 1px);
  background-repeat: repeat-x;
  background-size: var(--arc-rul-by-major) 1.75rem, var(--arc-rul-by-half) 1.25rem, var(--arc-rul-by-one) 0.75rem;
}
</style>

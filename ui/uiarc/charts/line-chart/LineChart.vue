<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, onUpdated, ref, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import { axisPicks, clamp, curveFor, easeInOut, formatCompact, formatGrouped, niceScale, sharedXs, valueAt } from './line'
import type { LineChartDatum, LineChartSeries, Point, Scale } from './line'

const props = withDefaults(defineProps<{
  data: LineChartDatum[]
  series: LineChartSeries[]
  /** What is measured; names the chart for screen readers */
  label: string
  /** Unit after each value in the tooltip and table, such as "ms" */
  unit?: string
  /** Height of the plot in px; the width follows the container */
  height?: number
  /** Values in the tooltip and table */
  formatValue?: (value: number, series: LineChartSeries) => string
  /** Values on the axis */
  formatTick?: (value: number) => string
  /** Hidden series at first, without `v-model:hiddenSeries` */
  defaultHiddenSeries?: string[]
  /** Dims the lines while the next range loads; a skeleton without data */
  loading?: boolean
  emptyLabel?: string
  /** Series toggles above the plot; on by default with more than one series */
  legend?: boolean
  /** Heading of the first column in the hidden table, and part of the plot's name */
  categoryLabel?: string
  /** Curves that never swing past the data, or straight segments */
  curve?: 'smooth' | 'linear'
}>(), {
  unit: '',
  height: 220,
  formatValue: formatGrouped,
  formatTick: formatCompact,
  defaultHiddenSeries: undefined,
  emptyLabel: 'No data for this range',
  legend: undefined,
  categoryLabel: 'Date',
  curve: 'smooth',
})
const emit = defineEmits<{
  /** As the crosshair moves, and with nulls when it leaves */
  activeChange: [index: number | null, datum: LineChartDatum | null]
}>()
/** Keys of hidden series */
const hiddenSeries = defineModel<string[]>('hiddenSeries')

/** Room above the top gridline */
const TOP = 12
/** Between the crosshair and the tooltip */
const GAP = 14
const SETTLE = stiffnessFor(0.24)
const GLIDE = stiffnessFor(0.16)
const DRAW = 280
const PALETTE = ['var(--arc-accent)', 'color-mix(in oklab, var(--ui-text) 46%, var(--ui-bg))', 'color-mix(in oklab, var(--ui-text) 26%, var(--ui-bg))']

const root = useTemplateRef<HTMLElement>('root')
const plot = useTemplateRef<HTMLElement>('plot')
const tip = useTemplateRef<HTMLElement>('tip')
const clip = useTemplateRef<SVGRectElement>('clip')
const crosshair = useTemplateRef<SVGLineElement>('crosshair')
const linesEl = useTemplateRef<SVGGElement>('linesEl')
const dotsEl = useTemplateRef<SVGGElement>('dotsEl')
defineExpose({ root })
const uid = useId()

const width = ref(0)
const awake = ref(false)
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const last = computed(() => props.data.length - 1)
const empty = computed(() => !props.data.length)
const colorOf = (line: LineChartSeries) => line.color ?? PALETTE[clamp(props.series.indexOf(line), 0, 2)]!
const valueOf = (datum: LineChartDatum | undefined, line: LineChartSeries) => datum?.values[line.key] ?? 0

const ownHidden = ref(props.defaultHiddenSeries ?? [])
const hidden = computed(() => hiddenSeries.value ?? ownHidden.value)
const visible = computed(() => props.series.filter(s => !hidden.value.includes(s.key)))
function toggle(key: string) {
  const next = hidden.value.includes(key) ? hidden.value.filter(k => k !== key) : [...hidden.value, key]
  ownHidden.value = next
  hiddenSeries.value = next
}

/** Changes only with the numbers, so a parent that passes a new array with the same data starts nothing */
const signature = computed(() => JSON.stringify([props.curve, props.series.map(s => s.key), props.data.map(d => [d.key, ...props.series.map(s => valueOf(d, s))])]))
/** Fits the series on show, and stays when there are none */
const scale = computed<Scale>((old) => {
  const values = visible.value.flatMap(s => props.data.map(d => valueOf(d, s)))
  if (!values.length) return old ?? niceScale(0, 100)
  const next = niceScale(Math.min(...values), Math.max(...values))
  return old?.min === next.min && old.max === next.max ? old : next
})

const active = ref<number | null>(null)
const index = computed(() => active.value === null || empty.value ? null : Math.min(active.value, last.value))
const reading = computed(() => index.value === null ? undefined : props.data[index.value])
/** What the tooltip shows; stays while it fades out */
const told = computed<LineChartDatum | undefined>(old => reading.value ?? props.data.find(d => d.key === old?.key) ?? props.data[last.value])

/* Drawn state, kept out of Vue: springs that hold their speed when the goal changes halfway */
interface Spring { at: number, speed: number, to: number }
const springAt = (at: number): Spring => ({ at, speed: 0, to: at })
function jump(s: Spring, to: number) {
  s.at = s.to = to
  s.speed = 0
}
/** False once it is at rest */
function move(s: Spring, stiffness: number, ms: number, rest: number) {
  if (s.at === s.to && !s.speed) return false
  ;[s.at, s.speed] = pull(s.at, s.speed, s.to, stiffness, ms)
  if (Math.abs(s.to - s.at) < rest && Math.abs(s.speed) < rest * 20) jump(s, s.to)
  return true
}

/** A line on its way: `off` and `speed` are how far each point was from its goal, and how fast it went, when the morph began */
interface Morph { goal: Point[], off: number[], speed: number[] }
interface Track { shape: Point[], presence: Spring, morph?: Morph }
const tracks = new Map<string, Track>()
/** One spring moves all points: what is left of the distance, and what the first speed still adds */
let away = springAt(0)
let drift = springAt(0)

const low = springAt(scale.value.min)
const high = springAt(scale.value.max)
const cursor = springAt(1)
const tipX = springAt(0)
const tipY = springAt(0)
let tipSize = [0, 0]
let drawn = 0
let drawing = false

const yOf = (v: number, min: number, max: number) => TOP + (1 - (v - min) / (max - min || 1)) * (props.height - TOP)
const rowY = (v: number, min = scale.value.min, max = scale.value.max) => Math.round(yOf(v, min, max)) + 0.5

function paint() {
  const w = width.value
  if (!w) return
  const h = props.height
  const at = cursor.at
  const heights: number[] = []
  props.series.forEach((line, i) => {
    const track = tracks.get(line.key)
    const group = linesEl.value?.children[i] as SVGGElement | undefined
    if (!track || !group) return
    const p = track.presence.at
    const y = (v: number) => yOf(low.at + (v - low.at) * p, low.at, high.at)
    const path = track.shape.length ? `M${track.shape.map(([x, v]) => `${(x * w).toFixed(1)},${y(v).toFixed(1)}`).join('L')}` : ''
    group.style.opacity = String(p)
    group.querySelector('.arc-ln-line')?.setAttribute('d', path)
    group.querySelector('.arc-ln-area')?.setAttribute('d', path && `${path}L${w},${h}L0,${h}Z`)
    if (!path) return
    const cy = y(valueAt(track.shape, at))
    const dot = dotsEl.value?.children[i]
    dot?.setAttribute('cx', (at * w).toFixed(1))
    dot?.setAttribute('cy', cy.toFixed(1))
    if (p > 0.5) heights.push(cy)
  })
  root.value?.querySelectorAll<HTMLElement | SVGElement>('[data-row]').forEach((el) => {
    const y = rowY(Number(el.dataset.row), low.at, high.at)
    if (el instanceof SVGElement) {
      el.setAttribute('y1', String(y))
      el.setAttribute('y2', String(y))
    }
    else el.style.transform = `translateY(${y}px)`
  })
  clip.value?.setAttribute('width', String(easeInOut(drawn) * (w + 16)))
  const cx = Math.round(at * w) + 0.5
  crosshair.value?.setAttribute('x1', String(cx))
  crosshair.value?.setAttribute('x2', String(cx))
  // Beside the crosshair, on the other side where it would leave the plot, and level with the points it describes
  const [tw, th] = tipSize as [number, number]
  const middle = heights.length ? heights.reduce((sum, v) => sum + v, 0) / heights.length : h / 2
  tipX.to = clamp(cx + GAP + tw > w ? cx - GAP - tw : cx + GAP, 0, Math.max(0, w - tw))
  tipY.to = clamp(middle - th / 2, 0, Math.max(0, h - th))
}
function paintTip() {
  if (tip.value) tip.value.style.transform = `translate(${tipX.at.toFixed(2)}px, ${tipY.at.toFixed(2)}px)`
}
function placeTip() {
  jump(tipX, tipX.to)
  jump(tipY, tipY.to)
  paintTip()
}
/** Paints the present state and runs the clock for what still has to move */
function refresh() {
  if (!width.value) return
  if (tip.value) tipSize = [tip.value.offsetWidth, tip.value.offsetHeight]
  paint()
  if (still()) placeTip()
  awake.value = true
}

useTicker(root, (elapsed) => {
  const ms = Math.min(elapsed, 64)
  let moving = false
  if (drawing) {
    drawn = Math.min(1, drawn + ms / DRAW)
    drawing = drawn < 1
    moving = true
  }
  const morphing = [...tracks.values()].filter(t => t.morph)
  if (morphing.length) {
    const left = [move(away, SETTLE, ms, 0.0005), move(drift, SETTLE, ms, 0.00005)].includes(true)
    for (const track of morphing) {
      const { goal, off, speed } = track.morph!
      track.shape = goal.map(([x, v], i) => [x, v + off[i]! * away.at + speed[i]! * drift.at])
      if (!left) track.morph = undefined
    }
    moving = true
  }
  const rest = (high.to - low.to) * 0.0005
  const springs = [
    move(low, SETTLE, ms, rest),
    move(high, SETTLE, ms, rest),
    move(cursor, GLIDE, ms, 0.0001),
    ...[...tracks.values()].map(t => move(t.presence, SETTLE, ms, 0.001)),
  ]
  moving ||= springs.includes(true)
  // Before the crosshair is drawn: the tooltip chases where it was
  const following = [move(tipX, GLIDE, ms, 0.05), move(tipY, GLIDE, ms, 0.05)].includes(true)
  if (moving) paint()
  if (following) paintTip()
  if (!moving && !following) awake.value = false
}, { active: awake })

/** New data morphs every line from the shape on screen */
function aim() {
  const keys = new Set(props.series.map(s => s.key))
  for (const key of tracks.keys()) if (!keys.has(key)) tracks.delete(key)
  const fresh: [Track, Morph][] = []
  for (const line of props.series) {
    const target = curveFor(props.data.map(d => valueOf(d, line)), props.curve === 'smooth')
    const track = tracks.get(line.key)
    if (!track) tracks.set(line.key, { shape: target, presence: springAt(hidden.value.includes(line.key) ? 0 : 1) })
    else if (!track.shape.length || !target.length || still()) {
      track.shape = target
      track.morph = undefined
    }
    else {
      const { shape, morph } = track
      const goal = sharedXs(target).map((x): Point => [x, valueAt(target, x)])
      const speeds = morph?.goal.map(([x], i): Point => [x, morph.off[i]! * away.speed + morph.speed[i]! * drift.speed]) ?? []
      fresh.push([track, { goal, off: goal.map(([x, v]) => valueAt(shape, x) - v), speed: goal.map(([x]) => valueAt(speeds, x)) }])
    }
  }
  for (const [track, morph] of fresh) track.morph = morph
  away = { at: 1, speed: 0, to: 0 }
  drift = { at: 0, speed: 1, to: 0 }
}
aim()

watch(signature, () => (active.value = null))
watch(signature, () => {
  aim()
  refresh()
}, { flush: 'post' })
watch([scale, () => hidden.value.join('|')], () => {
  const now = still()
  const goals: [Spring, number][] = [[low, scale.value.min], [high, scale.value.max]]
  for (const [key, track] of tracks) goals.push([track.presence, hidden.value.includes(key) ? 0 : 1])
  for (const [s, to] of goals) {
    if (now) jump(s, to)
    else s.to = to
  }
  refresh()
}, { flush: 'post' })

/** The crosshair appears on the first point and glides between the ones after it */
watch(index, (i, before) => {
  emit('activeChange', i, i === null ? null : props.data[i] ?? null)
  if (i === null) return
  const to = last.value > 0 ? i / last.value : 0.5
  if (before === null || still()) {
    jump(cursor, to)
    refresh()
    placeTip()
  }
  else cursor.to = to
  awake.value = true
}, { flush: 'post' })
// Vue may have set the goal of a row that is still moving
onUpdated(refresh)

/* Pointer and keyboard */
function read(e: PointerEvent) {
  const box = plot.value!.getBoundingClientRect()
  active.value = box.width ? clamp(Math.round(((e.clientX - box.left) / box.width) * last.value), 0, last.value) : last.value
}
function down(e: PointerEvent) {
  if (empty.value) return
  if (e.pointerType !== 'mouse') plot.value!.setPointerCapture(e.pointerId)
  read(e)
}
function over(e: PointerEvent) {
  if (!empty.value && (e.pointerType === 'mouse' || e.buttons)) read(e)
}
/** A finger reads while it is down, a mouse while it is over the plot */
function release(e: PointerEvent) {
  if ((e.type === 'pointerup') !== (e.pointerType === 'mouse')) active.value = null
}
function focus() {
  if (!empty.value && plot.value!.matches(':focus-visible')) active.value ??= last.value
}
function key(e: KeyboardEvent) {
  if (empty.value || (e.key === 'Escape' && index.value === null)) return
  const from = index.value ?? last.value + 1
  const forward = index.value === null ? last.value : from + 1
  const page = Math.max(1, Math.round(props.data.length / 6))
  const next = ({
    ArrowLeft: from - 1,
    ArrowDown: from - 1,
    ArrowRight: forward,
    ArrowUp: forward,
    PageDown: from - page,
    PageUp: from + page,
    Home: 0,
    End: last.value,
    Escape: null,
  } as Record<string, number | null>)[e.key]
  if (next === undefined) return
  e.preventDefault()
  active.value = next === null ? null : clamp(next, 0, last.value)
}

/* Text */
const format = (v: number, line: LineChartSeries) => `${props.formatValue(v, line)}${props.unit ? ` ${props.unit}` : ''}`
const said = computed(() => {
  if (reading.value) return `${reading.value.label}: ${visible.value.map(s => `${s.label} ${format(valueOf(reading.value, s), s)}`).join(', ')}`
  return empty.value ? props.emptyLabel : `${visible.value.length} of ${props.series.length} series shown`
})
const summary = computed(() => empty.value
  ? `${props.label}. ${props.emptyLabel}.`
  : `${props.label}, ${props.data[0]!.label} to ${props.data[last.value]!.label}. ${visible.value.map(s => `${s.label}, latest ${format(valueOf(props.data[last.value], s), s)}`).join('. ')}.`)
const labels = computed(() => axisPicks(props.data, width.value).map(i => ({ datum: props.data[i]!, share: last.value > 0 ? i / last.value : 0.5 })))
const message = computed(() => {
  if (props.loading) return ''
  return empty.value ? props.emptyLabel : visible.value.length ? '' : 'Choose a series to show'
})

const seen = ref(false)
/** The lines draw from left to right the first time the chart is seen with data */
watch(() => seen.value && !empty.value, (ready) => {
  if (!ready || drawn === 1) return
  if (still()) drawn = 1
  else drawing = true
  refresh()
}, { flush: 'post' })

let sizes: ResizeObserver | undefined
let view: IntersectionObserver | undefined
onMounted(() => {
  const measure = () => {
    width.value = plot.value!.clientWidth
    refresh()
  }
  measure()
  placeTip()
  sizes = new ResizeObserver(measure)
  sizes.observe(plot.value!)
  sizes.observe(tip.value!)
  view = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting && !still()) return
    view?.disconnect()
    seen.value = true
  }, { threshold: 0.3 })
  view.observe(root.value!)
})
onBeforeUnmount(() => {
  sizes?.disconnect()
  view?.disconnect()
})
</script>

<template>
  <figure ref="root" class="arc-ln relative grid min-w-0 gap-4 text-sm/[20.3px] tracking-[-0.07px] text-highlighted" :aria-label="label" :aria-busy="loading || undefined">
    <div v-if="legend ?? series.length > 1" class="-mx-2 flex min-w-0 flex-wrap gap-x-1 gap-y-0.5" role="group" :aria-label="`${label} series`">
      <button
        v-for="s in series"
        :key="s.key"
        type="button"
        class="arc-ln-toggle inline-flex min-h-8 cursor-pointer items-center gap-2 rounded-full pr-2.5 pl-2 text-[13px]/[18.85px] text-toned pointer-coarse:min-h-11"
        :aria-pressed="!hidden.includes(s.key)"
        :style="{ '--series': colorOf(s) }"
        @click="toggle(s.key)"
      >
        <span class="arc-ln-swatch relative h-2.5 w-3.5 flex-none" :data-dashed="s.dashed || undefined" aria-hidden="true" />
        <span class="arc-ln-name whitespace-nowrap">{{ s.label }}</span>
      </button>
    </div>

    <div class="relative grid min-w-0 grid-cols-[minmax(0,1fr)_48px] grid-rows-[auto_26px]" :data-scrubbing="index !== null || undefined" :data-loading="loading || undefined">
      <div
        ref="plot"
        class="relative col-start-1 row-start-1 min-w-0 touch-pan-y select-none"
        :style="{ height: `${height}px` }"
        role="slider"
        :tabindex="empty ? -1 : 0"
        :aria-label="`${label}, explore by ${categoryLabel.toLowerCase()}`"
        aria-orientation="horizontal"
        :aria-valuemin="1"
        :aria-valuemax="Math.max(1, data.length)"
        :aria-valuenow="(index ?? last) + 1"
        :aria-valuetext="said"
        @pointerdown="down"
        @pointermove="over"
        @pointerup="release"
        @pointerleave="release"
        @pointercancel="active = null"
        @keydown="key"
        @focus="focus"
        @blur="active = null"
      >
        <svg class="block overflow-visible" width="100%" :height="height" aria-hidden="true" focusable="false">
          <defs>
            <clipPath :id="`${uid}-draw`" clipPathUnits="userSpaceOnUse"><rect ref="clip" x="-8" y="-16" width="0" :height="height + 32" /></clipPath>
          </defs>
          <TransitionGroup tag="g" name="arc-ln-fade">
            <line v-for="v in scale.ticks.slice(1)" :key="v" class="arc-ln-rule" :data-row="v" x1="0" x2="100%" :y1="rowY(v)" :y2="rowY(v)" />
          </TransitionGroup>
          <line class="arc-ln-rule arc-ln-strong" x1="0" x2="100%" :y1="height - 0.5" :y2="height - 0.5" />
          <line ref="crosshair" class="arc-ln-rule arc-ln-strong arc-ln-cross" :y1="TOP - 4" :y2="height" />
          <g ref="linesEl" class="arc-ln-lines" :clip-path="`url(#${uid}-draw)`">
            <g v-for="(s, i) in series" :key="s.key" :style="{ '--series': colorOf(s) }">
              <path v-if="s.area ?? i === 0" class="arc-ln-area" />
              <path class="arc-ln-line" :data-dashed="s.dashed || undefined" />
            </g>
          </g>
          <g ref="dotsEl">
            <circle v-for="s in series" :key="s.key" class="arc-ln-dot" r="4" :data-hidden="hidden.includes(s.key) || undefined" :style="{ '--series': colorOf(s) }" />
          </g>
        </svg>
        <div ref="tip" class="arc-ln-tip pointer-events-none absolute top-0 left-0 z-1 grid max-w-[min(220px,100%)] min-w-35 gap-1 rounded-[14px] border border-default px-3 py-2.5" aria-hidden="true">
          <p class="mb-0.5 text-xs/[17.4px] whitespace-nowrap text-toned tabular-nums">
            {{ told?.label }}
          </p>
          <p v-for="s in visible" :key="s.key" class="flex min-w-0 items-center gap-2 text-[13px]/[18.85px]" :style="{ '--series': colorOf(s) }">
            <span class="arc-ln-mark h-[2.5px] w-2.5 flex-none rounded-xs" :data-dashed="s.dashed || undefined" />
            <span class="min-w-0 flex-1 truncate text-toned">{{ s.label }}</span>
            <span class="ml-2 flex-none font-medium whitespace-nowrap tabular-nums">{{ format(valueOf(told, s), s) }}</span>
          </p>
        </div>
        <Transition name="arc-ln-note">
          <p v-if="message" :key="message" class="pointer-events-none absolute inset-0 grid place-items-center text-[13px] text-muted">
            {{ message }}
          </p>
        </Transition>
        <Transition name="arc-ln-note">
          <span v-if="loading && empty" class="arc-ln-skeleton absolute inset-x-0 top-[30%] bottom-[25%] rounded-xl" aria-hidden="true" />
        </Transition>
      </div>

      <div class="relative col-start-2 row-start-1 min-w-0" aria-hidden="true">
        <TransitionGroup name="arc-ln-fade">
          <span v-for="v in scale.ticks" :key="v" class="pointer-events-none absolute top-0 left-2.5 h-0 whitespace-nowrap" :data-row="v" :style="{ transform: `translateY(${rowY(v)}px)` }">
            <span class="block -translate-y-1/2 text-xs/none text-muted tabular-nums">{{ formatTick(v) }}</span>
          </span>
        </TransitionGroup>
      </div>
      <div class="relative col-start-1 row-start-2 min-w-0" aria-hidden="true">
        <TransitionGroup name="arc-ln-fade">
          <span v-for="l in labels" :key="`${l.datum.key}:${l.datum.axisLabel}`" class="absolute top-2 text-xs/none whitespace-nowrap text-muted tabular-nums" :style="{ left: `${l.share * 100}%`, transform: `translateX(${-l.share * 100}%)` }">{{ l.datum.axisLabel }}</span>
        </TransitionGroup>
      </div>
    </div>

    <p class="sr-only">
      {{ summary }}
    </p>
    <div v-if="!empty" v-memo="[signature, data, series, label, unit, categoryLabel, formatValue]" class="sr-only">
      <table>
        <caption>{{ label }}</caption>
        <thead>
          <tr>
            <th scope="col">
              {{ categoryLabel }}
            </th>
            <th v-for="s in series" :key="s.key" scope="col">
              {{ s.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="d in data" :key="d.key">
            <th scope="row">
              {{ d.label }}
            </th>
            <td v-for="s in series" :key="s.key">
              {{ format(valueOf(d, s), s) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="sr-only" aria-live="polite" aria-atomic="true">
      {{ loading ? 'Loading' : '' }}
    </p>
  </figure>
</template>

<style>
.arc-ln :focus { outline: none; }
.arc-ln :focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); outline-offset: 2px; }

/* A hidden series keeps its place: its swatch empties and its name steps back */
.arc-ln-toggle { transition: color 0.14s var(--arc-ease-standard), background-color 0.14s var(--arc-ease-standard), transform 0.08s var(--arc-ease-standard); -webkit-tap-highlight-color: transparent; }
.arc-ln-toggle:active { transform: scale(0.97); }
.arc-ln-name { transition: opacity 0.14s var(--arc-ease-standard); }
.arc-ln-swatch::before {
  content: '';
  position: absolute;
  top: 50%;
  left: 0;
  width: 100%;
  height: 2.5px;
  border-radius: 2px;
  background: var(--series);
  transform: translateY(-50%);
  transform-origin: left;
  transition: transform 0.18s var(--arc-ease-spring), opacity 0.14s var(--arc-ease-standard);
}
.arc-ln-swatch[data-dashed]::before { background: repeating-linear-gradient(to right, var(--series) 0 4px, transparent 4px 7px); }
.arc-ln-toggle[aria-pressed='false'] { color: var(--ui-text-muted); }
.arc-ln-toggle[aria-pressed='false'] .arc-ln-name { opacity: 0.72; text-decoration: line-through; text-decoration-color: color-mix(in oklab, currentColor 55%, transparent); }
.arc-ln-toggle[aria-pressed='false'] .arc-ln-swatch::before { opacity: 0.45; transform: translateY(-50%) scaleX(0.35); }
@media (hover: hover) and (pointer: fine) {
  .arc-ln-toggle:hover { background: color-mix(in oklab, var(--ui-text) 5%, transparent); color: var(--ui-text-highlighted); }
}

.arc-ln-rule { stroke: var(--ui-border); stroke-width: 1; shape-rendering: crispEdges; }
.arc-ln-strong { stroke: var(--ui-border-accented); }
.arc-ln-lines { transition: opacity 0.18s var(--arc-ease-standard); }
.arc-ln-line { fill: none; stroke: var(--series); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; transition: stroke 0.18s var(--arc-ease-standard); }
.arc-ln-line[data-dashed] { stroke-dasharray: 4 5; stroke-width: 1.75; }
.arc-ln-area { fill: color-mix(in oklab, var(--series) 9%, transparent); }
.arc-ln-dot { fill: var(--series); stroke: var(--ui-bg); stroke-width: 2; }
.arc-ln-cross, .arc-ln-dot { opacity: 0; transition: opacity 0.08s var(--arc-ease-standard); }
[data-scrubbing] :is(.arc-ln-cross, .arc-ln-dot:not([data-hidden])) { opacity: 1; }

.arc-ln-tip { background: var(--ui-bg); box-shadow: var(--arc-shadow-floating); opacity: 0; scale: 0.96; transition: opacity 0.14s var(--arc-ease-standard), scale 0.14s var(--arc-ease-standard); }
.dark .arc-ln-tip { background: color-mix(in oklab, var(--ui-bg), var(--ui-text-highlighted) 2.5%); }
[data-scrubbing] .arc-ln-tip { opacity: 1; scale: 1; }
.arc-ln-mark { background: var(--series); }
.arc-ln-mark[data-dashed] { background: repeating-linear-gradient(to right, var(--series) 0 3px, transparent 3px 5px); }

.arc-ln-skeleton { background: linear-gradient(to bottom, transparent, color-mix(in oklab, var(--ui-text) 5%, transparent)); }
[data-loading] .arc-ln-lines { opacity: 0.32; }
.arc-ln-skeleton, [data-loading] .arc-ln-lines { animation: arc-ln-breathe 1.4s var(--arc-ease-in-out) infinite alternate; }
@keyframes arc-ln-breathe { from { opacity: 0.22; } to { opacity: 0.45; } }

.arc-ln-fade-enter-active { transition: opacity 0.18s var(--arc-ease-standard); }
.arc-ln-note-enter-active { transition: opacity 0.3s ease; }
.arc-ln-fade-leave-active, .arc-ln-note-leave-active { transition: opacity 0.08s var(--arc-ease-standard); }
.arc-ln :is(.arc-ln-fade-enter-from, .arc-ln-fade-leave-to, .arc-ln-note-enter-from, .arc-ln-note-leave-to) { opacity: 0; }

@media (prefers-reduced-motion: reduce) {
  .arc-ln :is(.arc-ln-toggle, .arc-ln-name, .arc-ln-line, .arc-ln-lines, .arc-ln-cross, .arc-ln-dot, .arc-ln-tip), .arc-ln-swatch::before { transition: none; }
  .arc-ln-skeleton, [data-loading] .arc-ln-lines { animation: none; }
}
</style>

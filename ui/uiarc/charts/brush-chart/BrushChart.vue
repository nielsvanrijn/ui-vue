<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, onUpdated, ref, shallowRef, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import { DAY, clamp, clean, formatCompact, formatFull, formatGrouped, formatShort, linePath, lowerBound, niceTop, smoothen, time, timeTicks } from './brush'
import type { BrushAnnotation, BrushDatum, Span } from './brush'

const props = withDefaults(defineProps<{
  /** Points in ascending time order */
  data: BrushDatum[]
  /** What is measured; names the chart for screen readers */
  label: string
  /** Unit after values in the tooltip and table */
  unit?: string
  /** Values in the tooltip and table */
  formatValue?: (value: number) => string
  /** Values on the axis */
  formatTick?: (value: number) => string
  /** Dates in the tooltip and announcements */
  formatDate?: (date: Date) => string
  /** Events drawn as markers on both charts; labels show where they fit */
  annotations?: BrushAnnotation[]
  /** First window, as epoch milliseconds; the whole series by default */
  defaultRange?: Span
  /** Smallest window in milliseconds */
  minSpan?: number
  /** Height of the main plot in px */
  height?: number
  /** Height of the overview strip in px */
  overviewHeight?: number
  /** Shown with fewer than two points */
  emptyLabel?: string
}>(), {
  unit: '',
  formatValue: formatGrouped,
  formatTick: formatCompact,
  formatDate: formatFull,
  annotations: () => [],
  defaultRange: undefined,
  minSpan: 7 * DAY,
  height: 240,
  overviewHeight: 52,
  emptyLabel: 'No data yet',
})
/** The window as epoch milliseconds; a new value glides it there */
const range = defineModel<Span>('range')

const TOP = 28
/** Between the crosshair and the tooltip */
const GAP = 14
const SETTLE = stiffnessFor(0.24)
const FOLLOW = stiffnessFor(0.16)

const root = useTemplateRef<HTMLElement>('root')
const plot = useTemplateRef<HTMLElement>('plot')
const strip = useTemplateRef<HTMLElement>('strip')
const tip = useTemplateRef<HTMLElement>('tip')
const uid = useId()
defineExpose({ root })

const still = ref(false)
const width = ref(0)
const awake = ref(false)

const points = computed(() => props.data.map(d => ({ t: time(d.date), value: d.value })))
const smooth = computed(() => smoothen(points.value))
const events = computed(() => props.annotations.map(a => ({ ...a, t: time(a.date) })).sort((a, b) => a.t - b.t))
const empty = computed(() => points.value.length < 2)
const first = computed(() => points.value[0]?.t ?? 0)
const last = computed(() => points.value.at(-1)?.t ?? 1)
const whole = computed<Span>(() => [first.value, last.value])
const least = computed(() => Math.min(props.minSpan, last.value - first.value))

function fit([start, end]: Span): Span {
  const span = clamp(end - start, least.value, last.value - first.value)
  const s = clamp(start, first.value, last.value - span)
  return [s, s + span]
}

/* The window follows the pointer 1:1 and glides when it is set from outside or reset */
const view = shallowRef<Span>(range.value ?? props.defaultRange ?? whole.value)
let flight: { from: Span, to: Span, at: number, speed: number } | undefined
const same = (a: Span, b: Span) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) <= 1000

function glide(to: Span) {
  if (still.value) {
    view.value = to
    return
  }
  flight = { from: view.value, to, at: 0, speed: 0 }
  awake.value = true
}
function commit(next: Span, smoothly = false) {
  const to = fit(next)
  flight = undefined
  if (smoothly) glide(to)
  else view.value = to
  range.value = to
}
const reset = () => {
  if (!empty.value) commit(whole.value, true)
}
watch(() => range.value?.join(), () => {
  if (!range.value || empty.value) return
  const to = fit(range.value)
  if (!same(to, flight?.to ?? view.value)) glide(to)
})
// Data that no longer covers the window pulls it back inside
watch([first, last], () => {
  if (empty.value) return
  flight = undefined
  view.value = fit(view.value)
})

const start = computed(() => view.value[0])
const end = computed(() => view.value[1])
const span = computed(() => Math.max(1, end.value - start.value))
const from = computed(() => Math.max(0, lowerBound(points.value, start.value) - 1))
const to = computed(() => Math.min(points.value.length, lowerBound(points.value, end.value) + 1))
const scale = computed(() => {
  let peak = 0
  for (let i = from.value; i < to.value; i++) peak = Math.max(peak, points.value[i]!.value)
  return niceTop(peak * 1.04)
})
/** The value at the top of the plot, on its way to `scale.top` */
const top = ref(scale.value.top)
let topSpeed = 0
watch(() => scale.value.top, (to) => {
  if (still.value) top.value = to
  else awake.value = true
})

const x = (t: number) => ((t - start.value) / span.value) * width.value
const y = (v: number) => TOP + (1 - v / (top.value || 1)) * (props.height - TOP)
/** How much of the raw line shows: all of it past about four pixels a point, none below about three */
const detail = computed(() => {
  if (empty.value) return 1
  const px = (width.value * (last.value - first.value)) / (points.value.length - 1) / span.value
  return clamp((px - 2.75) / 1.5, 0, 1)
})
const drawable = computed(() => width.value > 0 && !empty.value)
const line = computed(() => drawable.value && detail.value > 0 ? linePath(points.value, from.value, to.value, x, y, width.value) : '')
const area = computed(() => line.value && `${line.value}L${x(points.value[to.value - 1]!.t).toFixed(1)},${props.height}L${x(points.value[from.value]!.t).toFixed(1)},${props.height}Z`)
const averaged = computed(() => drawable.value && detail.value < 1)
const trend = computed(() => averaged.value ? linePath(smooth.value, from.value, to.value, x, y, width.value * 4) : '')
const band = computed(() => {
  if (!averaged.value) return ''
  const edge = (read: (p: { low: number, high: number }) => number) => linePath(smooth.value, from.value, to.value, x, y, width.value * 4, read)
  return `${edge(p => p.high)}L${edge(p => p.low).slice(1).split('L').reverse().join('L')}Z`
})
const ticks = computed(() => Array.from({ length: Math.round(scale.value.top / scale.value.step) + 1 }, (_, i) => clean(i * scale.value.step)))
const dates = computed(() => drawable.value ? timeTicks(start.value, end.value, width.value) : [])
const shift = (px: number) => px < 24 ? 0 : px > width.value - 24 ? -100 : -50

/* Overview: the whole series, drawn once per width */
const ox = (t: number) => ((t - first.value) / (last.value - first.value || 1)) * width.value
const overview = computed(() => {
  if (!drawable.value) return { line: '', area: '', marks: [] }
  const h = props.overviewHeight
  const max = niceTop(smooth.value.reduce((m, p) => Math.max(m, p.value), 0)).top || 1
  const oy = (v: number) => 4 + (1 - v / max) * (h - 4)
  const path = linePath(smooth.value, 0, smooth.value.length, ox, oy, width.value * 4)
  return {
    line: path,
    area: `${path}L${width.value},${h}L0,${h}Z`,
    marks: events.value.map(e => ({ x: ox(e.t), y: oy(smooth.value[clamp(lowerBound(smooth.value, e.t), 0, smooth.value.length - 1)]!.value) })),
  }
})
const left = computed(() => ox(start.value))
const right = computed(() => ox(end.value))

/* The line draws in from the left once, the first time it is seen */
const reveal = ref(0)
let revealSpeed = 0
const seen = ref(false)

/* Crosshair on the nearest point in view */
const active = ref<number>()
const hovered = ref<number>()
const index = computed(() => active.value !== undefined && active.value >= from.value && active.value < to.value ? active.value : undefined)
const reading = computed(() => index.value === undefined ? undefined : points.value[index.value])
const onDay = (t: number) => events.value.find(e => Math.abs(e.t - t) < DAY / 2)
const eventAt = computed(() => reading.value && onDay(reading.value.t))
const shownEvent = computed(() => hovered.value === undefined ? undefined : events.value[hovered.value])
const on = computed(() => !!reading.value || !!shownEvent.value)
const cx = computed(() => reading.value ? x(reading.value.t) : 0)
const cy = computed(() => {
  if (!reading.value) return 0
  const average = smooth.value[index.value!]!.value
  return y(average + (reading.value.value - average) * detail.value)
})

const format = (v: number) => `${props.formatValue(v)}${props.unit ? ` ${props.unit}` : ''}`
interface Note { title: string, value: string, notes: string[], event?: string }
/** Text of the tooltip; the last one stays while it fades out */
const note = computed<Note | undefined>((old) => {
  const event = shownEvent.value
  if (event) return { title: props.formatDate(new Date(event.t)), value: event.label, notes: event.description ? [event.description] : [] }
  const p = reading.value
  if (!p) return old
  const notes: string[] = []
  if (detail.value < 1) notes.push(`${props.formatValue(Math.round(smooth.value[index.value!]!.value))} seven day average`)
  const before = points.value[index.value! - 7]?.value
  if (before) {
    const change = ((p.value - before) / before) * 100
    notes.push(`${change >= 0 ? '+' : '\u2212'}${Math.abs(change).toFixed(1)}% vs a week earlier`)
  }
  return { title: props.formatDate(new Date(p.t)), value: format(p.value), notes, event: eventAt.value?.label }
})

const place = { x: 0, y: 0, vx: 0, vy: 0, toX: 0, toY: 0, on: false }
const putTip = () => {
  if (tip.value) tip.value.style.transform = `translate(${place.x.toFixed(2)}px, ${place.y.toFixed(2)}px)`
}
/** Beside the crosshair, and never outside the plot */
function aim() {
  const el = tip.value
  if (!on.value || !el || !width.value) {
    place.on = false
    return
  }
  const ax = shownEvent.value ? x(shownEvent.value.t) : cx.value
  const ay = shownEvent.value ? TOP : cy.value
  const w = el.offsetWidth
  const h = el.offsetHeight
  const beside = ax + GAP + w > width.value ? ax - GAP - w : ax + GAP
  const above = ay - h - GAP < 0 ? ay + GAP : ay - h - GAP
  place.toX = clamp(beside, 0, Math.max(0, width.value - w))
  place.toY = clamp(above, 0, Math.max(0, props.height - h))
  if (!place.on || still.value) {
    Object.assign(place, { x: place.toX, y: place.toY, vx: 0, vy: 0 })
    putTip()
  }
  else if (place.x !== place.toX || place.y !== place.toY) awake.value = true
  place.on = true
}
onUpdated(aim)

useTicker(root, (ms) => {
  const dt = Math.min(ms, 64)
  let moving = false
  if (flight) {
    const { from, to } = flight
    ;[flight.at, flight.speed] = pull(flight.at, flight.speed, 1, SETTLE, dt)
    const k = flight.at
    if (1 - k < 0.001 && Math.abs(flight.speed) < 0.01) {
      flight = undefined
      view.value = to
    }
    else {
      view.value = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k]
      moving = true
    }
  }
  const goal = scale.value.top
  if (top.value !== goal) {
    [top.value, topSpeed] = pull(top.value, topSpeed, goal, SETTLE, dt)
    if (Math.abs(goal - top.value) < goal * 0.0005 && Math.abs(topSpeed) < goal * 0.005) {
      top.value = goal
      topSpeed = 0
    }
    else moving = true
  }
  if (seen.value && !empty.value && reveal.value < 1) {
    [reveal.value, revealSpeed] = pull(reveal.value, revealSpeed, 1, SETTLE, dt)
    if (reveal.value > 0.999) reveal.value = 1
    else moving = true
  }
  if (place.on && (place.x !== place.toX || place.y !== place.toY)) {
    [place.x, place.vx] = pull(place.x, place.vx, place.toX, FOLLOW, dt)
    ;[place.y, place.vy] = pull(place.y, place.vy, place.toY, FOLLOW, dt)
    if (Math.hypot(place.toX - place.x, place.toY - place.y) < 0.05 && Math.hypot(place.vx, place.vy) < 1) Object.assign(place, { x: place.toX, y: place.toY, vx: 0, vy: 0 })
    else moving = true
    putTip()
  }
  if (!moving) awake.value = false
}, { active: awake })

function nearest(clientX: number) {
  const box = plot.value!.getBoundingClientRect()
  if (!box.width || empty.value) return
  const t = start.value + ((clientX - box.left) / box.width) * span.value
  const all = points.value
  const i = clamp(lowerBound(all, t), 1, all.length - 1)
  return clamp(t - all[i - 1]!.t < all[i]!.t - t ? i - 1 : i, from.value, to.value - 1)
}
function overPlot(e: PointerEvent) {
  if (e.pointerType === 'mouse' || e.buttons) active.value = nearest(e.clientX)
}
function pressPlot(e: PointerEvent) {
  if (e.pointerType === 'mouse') return
  plot.value!.setPointerCapture(e.pointerId)
  active.value = nearest(e.clientX)
}
/** A finger reads while it is down, a mouse while it is over the plot */
function release(e: PointerEvent) {
  if ((e.type === 'pointerup') !== (e.pointerType === 'mouse')) active.value = undefined
}
function focusPlot() {
  if (!empty.value && plot.value!.matches(':focus-visible')) active.value ??= to.value - 1
}
function plotKey(e: KeyboardEvent) {
  if (empty.value) return
  if (e.key === 'Escape') {
    if (index.value === undefined) return
    e.preventDefault()
    active.value = undefined
    return
  }
  const end = to.value - 1
  const now = index.value ?? end
  const page = Math.max(1, Math.round((to.value - from.value) / 8))
  const next = ({
    ArrowLeft: now - 1,
    ArrowRight: now + 1,
    PageDown: now - page,
    PageUp: now + page,
    Home: from.value,
    End: end,
  } as Record<string, number>)[e.key]
  if (next === undefined) return
  e.preventDefault()
  active.value = clamp(next, from.value, end)
}

/* Overview: grab an edge to resize, the window to pan, or empty track to draw a new window. A tap recentres */
let drag: { mode: 'start' | 'end' | 'pan' | 'new', x: number, from: Span, anchor: number, moved: boolean } | undefined
function toTime(clientX: number) {
  const box = strip.value!.getBoundingClientRect()
  return first.value + clamp((clientX - box.left) / (box.width || 1), 0, 1) * (last.value - first.value)
}
function down(e: PointerEvent) {
  if (empty.value || e.button > 0) return
  const box = strip.value!.getBoundingClientRect()
  const px = (e.clientX - box.left) * (width.value / (box.width || 1))
  const grip = e.pointerType === 'touch' ? 22 : 14
  const mode = Math.abs(px - left.value) <= grip && px <= (left.value + right.value) / 2
    ? 'start'
    : Math.abs(px - right.value) <= grip ? 'end' : px > left.value && px < right.value ? 'pan' : 'new'
  flight = undefined
  drag = { mode, x: e.clientX, from: view.value, anchor: toTime(e.clientX), moved: false }
  strip.value!.setPointerCapture(e.pointerId)
}
function move(e: PointerEvent) {
  if (!drag || (!drag.moved && Math.abs(e.clientX - drag.x) < 3)) return
  drag.moved = true
  const t = toTime(e.clientX)
  const { mode, anchor, from: [s, e0] } = drag
  if (mode === 'pan') commit([s + t - anchor, e0 + t - anchor])
  else if (mode === 'start') commit([clamp(t, first.value, e0 - least.value), e0])
  else if (mode === 'end') commit([s, clamp(t, s + least.value, last.value)])
  else commit(t >= anchor ? [anchor, Math.max(t, anchor + least.value)] : [Math.min(t, anchor - least.value), anchor])
}
function up() {
  const { mode, moved, anchor } = drag ?? {}
  drag = undefined
  if (moved || mode !== 'new') return
  const half = (end.value - start.value) / 2
  commit([anchor! - half, anchor! + half], true)
}

const step = computed(() => Math.max(DAY, (last.value - first.value) / Math.max(1, points.value.length - 1)))
function stripKey(e: KeyboardEvent, edge: 'start' | 'end' | 'window') {
  const [s, n] = view.value
  const size = n - s
  const big = e.shiftKey || e.key.startsWith('Page')
  const pan = edge === 'window'
  const way = ({ ArrowLeft: -1, ArrowDown: -1, PageDown: -1, ArrowRight: 1, ArrowUp: 1, PageUp: 1 } as Record<string, number>)[e.key]
  let next: Span | undefined
  if (e.key === 'Escape' || e.key === '0') next = whole.value
  else if (pan && (e.key === '+' || e.key === '=')) next = [s + size / 4, n - size / 4]
  else if (pan && (e.key === '-' || e.key === '_')) next = [s - size / 2, n + size / 2]
  else if (e.key === 'Home') next = edge === 'end' ? [s, s + least.value] : [first.value, pan ? first.value + size : n]
  else if (e.key === 'End') next = edge === 'start' ? [n - least.value, n] : [pan ? last.value - size : s, last.value]
  else if (way) {
    const by = way * (pan ? size * (big ? 0.5 : 0.1) : step.value * (big ? 10 : 1))
    next = pan ? [s + by, n + by] : edge === 'start' ? [clamp(s + by, first.value, n - least.value), n] : [s, clamp(n + by, s + least.value, last.value)]
  }
  if (!next) return
  e.preventDefault()
  commit(next)
}

/** Events in the window. Labels are placed from left to right and left out where they would collide */
const inWindow = computed(() => {
  const list = events.value.map((e, i) => ({ ...e, i, x: x(e.t), labelled: false, flip: false })).filter(e => e.t >= start.value && e.t <= end.value)
  let edge = -Infinity
  list.forEach((e, i) => {
    const w = e.label.length * 6.2 + 4
    const before = list[i - 1]
    const next = list[i + 1] ? list[i + 1]!.x - 10 : width.value
    if (e.x + 14 >= edge && e.x + 14 + w <= next) {
      e.labelled = true
      edge = e.x + 14 + w + 8
    }
    else if (e.x - 14 - w >= Math.max(0, edge) && (!before || e.x - 14 - w >= before.x + 12)) {
      e.labelled = e.flip = true
      edge = e.x + 12
    }
    else edge = Math.max(edge, e.x + 12)
  })
  return list
})
const lit = (t: number) => shownEvent.value?.t === t || eventAt.value?.t === t || undefined

const windowText = computed(() => `${formatShort(start.value)} to ${formatShort(end.value)}`)
const announced = computed(() => reading.value ? `${props.formatDate(new Date(reading.value.t))}, ${format(reading.value.value)}${eventAt.value ? `. ${eventAt.value.label}` : ''}` : '')

/** The window once it has come to rest; the hidden table follows this one instead of every frame */
const rested = shallowRef(view.value)
let rest: ReturnType<typeof setTimeout> | undefined
watch(view, () => {
  clearTimeout(rest)
  rest = setTimeout(() => (rested.value = view.value), 250)
})
const table = computed(() => ({
  caption: `${props.label}, ${formatShort(rested.value[0])} to ${formatShort(rested.value[1])}`,
  rows: points.value.slice(lowerBound(points.value, rested.value[0]), lowerBound(points.value, rested.value[1] + 1)).map((p) => {
    const e = onDay(p.t)
    return { t: p.t, value: format(p.value), event: e ? `${e.label}${e.description ? `. ${e.description}` : ''}` : '' }
  }),
}))

let sizes: ResizeObserver | undefined
let sight: IntersectionObserver | undefined
onMounted(() => {
  still.value = matchMedia('(prefers-reduced-motion: reduce)').matches
  const measure = () => (width.value = plot.value?.clientWidth ?? 0)
  measure()
  sizes = new ResizeObserver(measure)
  sizes.observe(plot.value!)
  if (still.value) {
    reveal.value = 1
    return
  }
  sight = new IntersectionObserver(([e]) => {
    if (!e?.isIntersecting) return
    sight?.disconnect()
    seen.value = true
  }, { threshold: 0.3 })
  sight.observe(root.value!)
})
watch([seen, empty], () => {
  if (seen.value && !empty.value && reveal.value < 1) awake.value = true
})
onBeforeUnmount(() => {
  sizes?.disconnect()
  sight?.disconnect()
  clearTimeout(rest)
})
</script>

<template>
  <figure ref="root" class="uibr min-w-0 text-sm tracking-[-0.005em] text-highlighted" :aria-label="label">
    <div class="relative grid grid-cols-[minmax(0,1fr)_44px] grid-rows-[auto_28px_auto]" :data-active="on || undefined">
      <div
        ref="plot"
        class="relative col-start-1 row-start-1 min-w-0 cursor-crosshair touch-pan-y select-none"
        :style="{ height: `${height}px` }"
        role="group"
        :tabindex="empty ? -1 : 0"
        aria-roledescription="chart"
        :aria-label="`${label}, ${windowText}. Use left and right arrows to read values.`"
        @pointermove="overPlot"
        @pointerdown="pressPlot"
        @pointerup="release"
        @pointerleave="release"
        @pointercancel="active = undefined"
        @keydown="plotKey"
        @focus="focusPlot"
        @blur="active = undefined"
        @dblclick="reset"
      >
        <svg class="block overflow-visible" width="100%" :height="height" aria-hidden="true">
          <defs>
            <clipPath :id="`${uid}-plot`"><rect x="0" y="-8" :width="width * reveal" :height="height + 16" /></clipPath>
          </defs>
          <line v-for="v in ticks.slice(1)" :key="v" class="uibr-rule" x1="0" x2="100%" :y1="Math.round(y(v)) + 0.5" :y2="Math.round(y(v)) + 0.5" />
          <line class="uibr-rule uibr-strong" x1="0" x2="100%" :y1="height - 0.5" :y2="height - 0.5" />
          <line v-for="e in inWindow" :key="e.i" class="uibr-rule uibr-strong uibr-event-rule" :x1="Math.round(e.x) + 0.5" :x2="Math.round(e.x) + 0.5" :y1="TOP - 10" :y2="height" :data-lit="lit(e.t)" />
          <g :clip-path="`url(#${uid}-plot)`">
            <path class="uibr-band" :d="band" :style="{ opacity: 1 - detail }" />
            <path class="uibr-area" :d="area" :style="{ opacity: detail }" />
            <path class="uibr-line" :d="trend" :style="{ opacity: 1 - detail }" />
            <path class="uibr-line" :d="line" :style="{ opacity: detail }" />
          </g>
          <line class="uibr-rule uibr-cross" :x1="Math.round(cx) + 0.5" :x2="Math.round(cx) + 0.5" :y1="TOP - 10" :y2="height" />
          <circle class="uibr-dot" :cx="cx" :cy="cy" r="4" />
        </svg>
        <span
          v-for="e in inWindow"
          :key="e.i"
          class="uibr-event absolute top-1.5 flex min-h-6 cursor-default items-center gap-1.5 text-xs/none whitespace-nowrap text-toned"
          :class="e.flip ? '-translate-x-[calc(100%-12px)] flex-row-reverse pl-1.5' : '-ml-3 pr-1.5'"
          :style="{ left: `${e.x}px` }"
          :data-lit="lit(e.t)"
          aria-hidden="true"
          @pointerenter="hovered = e.i"
          @pointerleave="hovered = undefined"
          @pointerdown.stop
        >
          <span class="uibr-mark grid size-6 flex-none place-items-center" />
          <span class="uibr-name" :class="e.labelled ? '' : 'opacity-0'">{{ e.label }}</span>
        </span>
        <div ref="tip" class="uibr-tip uibr-raised pointer-events-none absolute top-0 left-0 z-2 grid max-w-[min(220px,100%)] min-w-33 gap-0.5 rounded-[14px] border border-default px-3 py-2.5 text-xs/[1.45] tabular-nums" aria-hidden="true">
          <template v-if="note">
            <p class="mb-0.5 whitespace-nowrap text-toned">{{ note.title }}</p>
            <p class="text-sm/[1.45] font-medium">{{ note.value }}</p>
            <p v-for="n in note.notes" :key="n" class="text-muted">{{ n }}</p>
            <p v-if="note.event" class="mt-1 flex items-center gap-1.5"><span class="size-1.75 flex-none rounded-full bg-(--arc-series-2)" />{{ note.event }}</p>
          </template>
        </div>
        <p v-if="empty" class="pointer-events-none absolute inset-0 grid place-items-center text-[13px] text-muted">
          {{ emptyLabel }}
        </p>
      </div>

      <div class="relative col-start-2 row-start-1 text-xs/none text-muted tabular-nums" aria-hidden="true">
        <span v-for="v in ticks" :key="v" class="pointer-events-none absolute left-2.5 -translate-y-1/2 whitespace-nowrap" :style="{ top: `${y(v)}px` }">{{ formatTick(v) }}</span>
      </div>
      <div class="relative col-start-1 row-start-2 min-w-0 text-xs/none text-muted tabular-nums" aria-hidden="true">
        <span v-for="d in dates" :key="d.t" class="absolute top-2.25 whitespace-nowrap" :style="{ left: `${x(d.t)}px`, translate: `${shift(x(d.t))}% 0` }">{{ d.label }}</span>
      </div>

      <div
        ref="strip"
        class="relative col-start-1 row-start-3 mt-2 min-w-0 cursor-crosshair touch-pan-y rounded-[10px] bg-(--ui-text-highlighted)/2.5 select-none"
        :style="{ height: `${overviewHeight}px` }"
        @pointerdown="down"
        @pointermove="move"
        @pointerup="up"
        @pointercancel="drag = undefined"
        @dblclick="reset"
      >
        <svg class="uibr-overview block" width="100%" :height="overviewHeight" aria-hidden="true">
          <defs>
            <clipPath :id="`${uid}-window`"><rect :x="left" y="-2" :width="Math.max(0, right - left)" :height="overviewHeight + 4" /></clipPath>
          </defs>
          <path class="uibr-all-area" :d="overview.area" />
          <path class="uibr-all-line" :d="overview.line" />
          <g :clip-path="`url(#${uid}-window)`">
            <path class="uibr-in-area" :d="overview.area" />
            <path class="uibr-in-line" :d="overview.line" />
          </g>
          <circle v-for="(m, i) in overview.marks" :key="i" class="uibr-all-event" :cx="m.x" :cy="m.y" r="2.5" />
        </svg>
        <template v-if="!empty">
          <div class="pointer-events-none absolute inset-y-0 left-0 rounded-l-[10px] bg-default/45" :style="{ width: `${Math.max(0, left)}px` }" />
          <div class="pointer-events-none absolute inset-y-0 right-0 rounded-r-[10px] bg-default/45" :style="{ left: `${right}px` }" />
          <div
            class="uibr-window absolute inset-y-0 cursor-grab rounded-[10px] active:cursor-grabbing"
            :style="{ left: `${left}px`, width: `${Math.max(0, right - left)}px` }"
            role="slider"
            tabindex="0"
            :aria-label="`${label} window`"
            aria-roledescription="range window"
            :aria-valuemin="first"
            :aria-valuemax="last"
            :aria-valuenow="Math.round(start)"
            :aria-valuetext="windowText"
            @keydown="stripKey($event, 'window')"
          />
          <div
            v-for="edge in (['start', 'end'] as const)"
            :key="edge"
            class="uibr-handle absolute top-1/2 -ml-3.5 grid h-11 w-7 -translate-y-1/2 cursor-ew-resize touch-none place-items-center pointer-coarse:-ml-5.5 pointer-coarse:w-11"
            :style="{ left: `${edge === 'start' ? left : right}px` }"
            role="slider"
            tabindex="0"
            :aria-label="`Window ${edge}`"
            :aria-valuemin="edge === 'start' ? first : Math.round(start)"
            :aria-valuemax="edge === 'start' ? Math.round(end) : last"
            :aria-valuenow="Math.round(edge === 'start' ? start : end)"
            :aria-valuetext="formatShort(edge === 'start' ? start : end)"
            @keydown="stripKey($event, edge)"
          >
            <span class="uibr-grip uibr-raised h-5.5 w-1.5 rounded-[3px]" />
          </div>
        </template>
      </div>
    </div>

    <p class="sr-only" aria-live="polite" aria-atomic="true">
      {{ announced }}
    </p>
    <p class="sr-only">
      {{ empty ? `${label}. ${emptyLabel}.` : `${label}, ${formatShort(first)} to ${formatShort(last)}. Showing ${windowText}.` }}
    </p>
    <div v-if="!empty" v-memo="[table]" class="sr-only">
      <table>
        <caption>{{ table.caption }}</caption>
        <thead>
          <tr>
            <th scope="col">
              Date
            </th>
            <th scope="col">
              {{ label }}
            </th>
            <th scope="col">
              Event
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in table.rows" :key="r.t">
            <th scope="row">
              {{ formatShort(r.t) }}
            </th>
            <td>{{ r.value }}</td>
            <td>{{ r.event }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </figure>
</template>

<style>
.uibr { --uibr-hue: var(--arc-accent); --uibr-raised: var(--ui-bg); }
.dark .uibr { --uibr-raised: color-mix(in oklab, var(--ui-bg), var(--ui-bg-elevated) 30%); }
.uibr-raised { background: var(--uibr-raised); }

.uibr :focus { outline: none; }
.uibr :focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); outline-offset: 2px; }

.uibr-rule { stroke: var(--ui-border); shape-rendering: crispEdges; }
.uibr-strong { stroke: var(--ui-border-accented); }
.uibr-event-rule { transition: stroke 0.14s var(--arc-ease-standard); }
.uibr-event-rule[data-lit] { stroke: var(--arc-series-2); }
.uibr-line { fill: none; stroke: var(--uibr-hue); stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }
.uibr-area { fill: color-mix(in oklab, var(--uibr-hue) 10%, transparent); }
.uibr-band { fill: color-mix(in oklab, var(--uibr-hue) 14%, transparent); }
.uibr-cross { stroke: var(--ui-text-highlighted); stroke-opacity: 0.45; }
.uibr-dot { fill: var(--uibr-hue); stroke: var(--ui-bg); stroke-width: 2; }
.uibr-cross, .uibr-dot { opacity: 0; pointer-events: none; transition: opacity 0.08s var(--arc-ease-standard); }
[data-active] > * > svg > :is(.uibr-cross, .uibr-dot) { opacity: 1; }

.uibr-mark::before {
  content: '';
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--arc-series-2);
  box-shadow: 0 0 0 2px var(--ui-bg);
  transition: transform 0.14s var(--arc-ease-standard);
}
.uibr-event[data-lit] .uibr-mark::before { transform: scale(1.3); }
.uibr-name { transition: opacity 0.14s var(--arc-ease-standard), color 0.14s var(--arc-ease-standard); }
.uibr-event[data-lit] .uibr-name { color: var(--ui-text-highlighted); }

.uibr-tip {
  box-shadow: var(--arc-shadow-floating);
  opacity: 0;
  scale: 0.96;
  transition: opacity 0.14s var(--arc-ease-standard), scale 0.14s var(--arc-ease-standard);
}
[data-active] > * > .uibr-tip { opacity: 1; scale: 1; }

/* The handles may stick out of the strip, the drawing may not */
.uibr-overview { clip-path: inset(0 round 10px); }
.uibr-all-line, .uibr-in-line { fill: none; stroke-linejoin: round; }
.uibr-all-line { stroke: color-mix(in oklab, var(--ui-text-highlighted) 28%, var(--ui-bg)); }
.uibr-all-area { fill: color-mix(in oklab, var(--ui-text-highlighted) 4%, transparent); }
.uibr-in-line { stroke: var(--uibr-hue); }
.uibr-in-area { fill: color-mix(in oklab, var(--uibr-hue) 12%, transparent); }
.uibr-all-event { fill: var(--arc-series-2); stroke: var(--ui-bg); stroke-width: 1.5; }
.uibr-window { box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--uibr-hue) 45%, transparent); }
.uibr-grip {
  box-shadow: 0 0 0 1px color-mix(in oklab, var(--ui-text-highlighted) 26%, transparent), var(--arc-shadow-resting);
  transition: transform 0.08s var(--arc-ease-standard), background-color 0.14s var(--arc-ease-standard);
}
.uibr-handle:active .uibr-grip { transform: scaleY(1.12); }
@media (hover: hover) and (pointer: fine) {
  .uibr-handle:hover .uibr-grip { background: color-mix(in oklab, var(--arc-link) 13%, var(--ui-bg)); }
  .dark .uibr-handle:hover .uibr-grip { background: color-mix(in oklab, var(--arc-link) 20%, var(--ui-bg)); }
}
@media (prefers-reduced-motion: reduce) {
  .uibr :is(.uibr-cross, .uibr-dot, .uibr-tip, .uibr-event-rule, .uibr-name, .uibr-grip), .uibr-mark::before { transition: none; }
}
</style>

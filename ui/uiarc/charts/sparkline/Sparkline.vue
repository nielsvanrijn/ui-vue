<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import RollText from './RollText.vue'
import { curveOf, drawingOf, penAt, penEase, valueAt } from './spark'
import type { Point } from './spark'

const props = withDefaults(defineProps<{
  /** Points in order, oldest first */
  data: number[]
  /** What is measured; names the chart */
  label: string
  /** Headline at rest; while scrubbing it shows the point under the cursor */
  value?: string
  /** Aside at rest, such as "+4.1%" */
  change?: string
  /** Colour of the change */
  tone?: 'accent' | 'success' | 'warning' | 'danger'
  /** Width of the drawing; with `height` it sets the proportions */
  width?: number
  height?: number
  /** One label per point, such as a date; it replaces the change while scrubbing */
  labels?: string[]
  /** Formats a scrubbed point; a grouped number by default */
  formatValue?: (value: number, index: number) => string
  /** A quiet fill under the line */
  area?: boolean
  /** Scrubbing with the pointer and the keyboard */
  interactive?: boolean
}>(), {
  value: undefined,
  change: undefined,
  tone: 'accent',
  width: 160,
  height: 52,
  labels: undefined,
  formatValue: undefined,
  area: true,
  interactive: true,
})

const DRAW = 280
/** Half the width of the line */
const CAP = 1.25
const MORPH = stiffnessFor(0.24)
const FOLLOW = stiffnessFor(0.16)
const GRID = Array.from({ length: 161 }, (_, i) => i / 160)

const root = useTemplateRef<HTMLElement>('root')
const plot = useTemplateRef<HTMLElement>('plot')
const fillEl = useTemplateRef<SVGPathElement>('fillEl')
const trailEl = useTemplateRef<SVGPathElement>('trailEl')
const lineEl = useTemplateRef<SVGPathElement>('lineEl')
const dotEl = useTemplateRef<SVGPathElement>('dotEl')
const cursorEl = useTemplateRef<SVGLineElement>('cursorEl')
const fillClip = useTemplateRef<SVGRectElement>('fillClip')
const lineClip = useTemplateRef<SVGRectElement>('lineClip')
const trailClip = useTemplateRef<SVGRectElement>('trailClip')
const id = `arc-spk-${useId()}`

const points = computed(() => props.data.length > 1 ? props.data : [props.data[0] ?? 0, props.data[0] ?? 0])
const last = computed(() => points.value.length - 1)
const box = ref({ w: props.width, h: props.height })
const landed = ref(false)
const awake = ref(false)
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/* Scrubbing */
const scrubbed = ref<number | null>(null)
const index = computed(() => scrubbed.value === null ? null : Math.min(scrubbed.value, last.value))
const way = ref(1)
watch(index, (now, before) => (way.value = now === null || before === null || now > before ? 1 : -1))

const grouped = new Intl.NumberFormat('en-US')
const format = (i: number) => props.formatValue ? props.formatValue(points.value[i]!, i) : grouped.format(points.value[i]!)
const point = computed(() => format(index.value ?? last.value))
const when = computed(() => props.labels?.[index.value ?? last.value])
const headline = computed(() => props.value === undefined || index.value === null ? props.value : point.value)
const aside = computed(() => {
  if (index.value === null) return props.change ?? ''
  if (props.value === undefined) return [point.value, when.value].filter(Boolean).join(' · ')
  return when.value ?? `${index.value + 1} of ${last.value + 1}`
})
const TONES = { accent: 'text-(--arc-accent-strong)', success: 'text-(--arc-success)', warning: 'text-(--arc-warning)', danger: 'text-(--arc-danger)' }

/* Drawn state: the line on screen with the speed of each point, the cursor and the pen */
let line = curveOf(points.value)
let goal = line
let speed: Point[] = []
const cursor = { at: 1, speed: 0, to: 1 }
let drawing = false
let drawn = 0
const first = drawingOf(line, props.width, props.height, 1)

function paint() {
  const { w, h } = box.value
  const now = drawingOf(line, w, h, cursor.at)
  const pen = penEase(Math.min(1, drawn / DRAW))
  fillEl.value?.setAttribute('d', now.fill)
  trailEl.value?.setAttribute('d', now.path)
  dotEl.value?.setAttribute('d', now.dot)
  cursorEl.value?.setAttribute('transform', `translate(${now.x.toFixed(2)} 0)`)
  lineClip.value?.setAttribute('width', (now.x + CAP + 16).toFixed(2))
  trailClip.value?.setAttribute('x', (now.x + CAP).toFixed(2))
  fillClip.value?.setAttribute('width', (drawn >= DRAW ? w + 32 : penAt(now.points, pen) + 16).toFixed(2))
  if (!lineEl.value) return
  lineEl.value.setAttribute('d', now.path)
  lineEl.value.style.strokeDasharray = drawn >= DRAW ? '' : `${pen} 2`
  lineEl.value.style.opacity = pen > 0.001 ? '1' : '0'
}

useTicker(root, (elapsed) => {
  const ms = Math.min(elapsed, 64)
  let moving = false
  if (drawing) {
    drawn += ms
    moving = drawn < DRAW
    if (!moving) {
      drawing = false
      landed.value = true
    }
  }
  if (line !== goal) {
    let far = false
    const next: Point[] = []
    speed = line.map(([x, y], i): Point => {
      const to = valueAt(goal, x)
      const [at, v] = pull(y, speed[i]![1], to, MORPH, ms)
      next.push([x, at])
      far ||= Math.abs(to - at) > 0.0005 || Math.abs(v) > 0.01
      return [x, v]
    })
    line = far ? next : goal
    moving ||= far
  }
  if (cursor.at !== cursor.to) {
    [cursor.at, cursor.speed] = pull(cursor.at, cursor.speed, cursor.to, FOLLOW, ms)
    if (Math.abs(cursor.to - cursor.at) > 0.0002 || Math.abs(cursor.speed) > 0.004) moving = true
    else {
      cursor.at = cursor.to
      cursor.speed = 0
    }
  }
  paint()
  if (!moving) awake.value = false
}, { active: awake })

/** New data: the line moves on from the shape on screen, over points that both shapes share */
watch(() => points.value.join(), () => {
  const from = line
  const pace = line === goal ? undefined : speed
  goal = curveOf(points.value)
  if (still()) {
    line = goal
    paint()
    return
  }
  const xs = [...new Set([...GRID, ...goal.map(([x]) => x)])].sort((a, b) => a - b)
  line = xs.map((x): Point => [x, valueAt(from, x)])
  speed = xs.map((x): Point => [x, pace ? valueAt(pace, x) : 0])
  awake.value = true
}, { flush: 'post' })

watch([index, last], () => {
  cursor.to = index.value === null ? 1 : index.value / last.value
  if (still()) {
    cursor.at = cursor.to
    cursor.speed = 0
    paint()
  }
  else awake.value = true
}, { flush: 'post' })
watch([box, () => props.area], paint, { flush: 'post' })

/* Input */
function read(e: PointerEvent) {
  if (!props.interactive || (e.type === 'pointermove' && e.pointerType !== 'mouse' && !e.buttons)) return
  const r = plot.value!.getBoundingClientRect()
  if (r.width) scrubbed.value = Math.max(0, Math.min(last.value, Math.round(((e.clientX - r.left) / r.width) * last.value)))
}
function up(e: PointerEvent) {
  if (e.pointerType !== 'mouse') scrubbed.value = null
}
function key(e: KeyboardEvent) {
  if (!props.interactive) return
  const from = index.value ?? last.value
  const page = Math.max(1, Math.round((last.value + 1) / 6))
  const to = { ArrowLeft: from - 1, ArrowDown: from - 1, ArrowRight: from + 1, ArrowUp: from + 1, PageDown: from - page, PageUp: from + page, Home: 0, End: last.value }[e.key]
  if (to === undefined && (e.key !== 'Escape' || index.value === null)) return
  e.preventDefault()
  scrubbed.value = to === undefined ? null : Math.max(0, Math.min(last.value, to))
}
const slider = computed(() => props.interactive
  ? {
      'role': 'slider',
      'tabindex': 0,
      'aria-label': `${props.label}, explore values`,
      'aria-valuemin': 1,
      'aria-valuemax': last.value + 1,
      'aria-valuenow': (index.value ?? last.value) + 1,
      'aria-valuetext': `${when.value ?? (index.value === null ? 'Latest' : `Point ${index.value + 1} of ${last.value + 1}`)}: ${point.value}`,
    }
  : {})

let sizes: ResizeObserver | undefined
let seen: IntersectionObserver | undefined
onMounted(() => {
  // Drawn in its own pixels, so that strokes and dots keep their size
  const measure = () => {
    const w = plot.value!.clientWidth
    if (w && Math.abs(w - box.value.w) >= 0.5) box.value = { w, h: (w * props.height) / props.width }
  }
  measure()
  sizes = new ResizeObserver(measure)
  sizes.observe(plot.value!)
  seen = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting && !still()) return
    seen?.disconnect()
    if (still()) {
      drawn = DRAW
      landed.value = true
      paint()
      return
    }
    drawing = true
    awake.value = true
  }, { threshold: 0.5 })
  seen.observe(root.value!)
})
onBeforeUnmount(() => {
  sizes?.disconnect()
  seen?.disconnect()
})
watch([() => props.width, () => props.height], () => {
  const w = plot.value?.clientWidth || props.width
  box.value = { w, h: (w * props.height) / props.width }
})
</script>

<template>
  <figure ref="root" class="arc-spk grid min-w-0 gap-3 text-sm/[20.3px] tracking-[-0.07px] text-highlighted" :aria-label="`${label}: ${value ?? points[last]}. ${change ?? ''}`.trim()">
    <figcaption class="flex min-w-0 items-baseline gap-2 text-[13px]/[18.85px] text-toned">
      <span class="min-w-0 overflow-hidden whitespace-nowrap"><RollText :text="label" whole /></span>
      <strong v-if="headline !== undefined" class="ml-auto text-sm/[20.3px] font-medium text-highlighted tabular-nums"><RollText :text="headline" glide /></strong>
      <small class="flex-none text-xs/[17.4px] font-medium tabular-nums">
        <RollText :text="aside" :direction="index === null ? undefined : way" :tone="index === null ? TONES[tone] : 'text-toned'" glide />
      </small>
    </figcaption>
    <div
      ref="plot"
      class="arc-spk-plot relative min-w-0 rounded-lg"
      :class="interactive && 'touch-pan-y select-none'"
      v-bind="slider"
      @pointerdown="read"
      @pointermove="read"
      @pointerup="up"
      @pointerleave="scrubbed = null"
      @pointercancel="scrubbed = null"
      @blur="scrubbed = null"
      @keydown="key"
    >
      <svg class="block h-auto w-full overflow-visible" :viewBox="`0 0 ${box.w} ${box.h}`" :data-scrub="index !== null || undefined" :data-landed="landed || undefined" aria-hidden="true" focusable="false">
        <defs>
          <clipPath :id="`${id}-line`"><rect ref="lineClip" x="-16" y="-16" :width="first.x + CAP + 16" :height="box.h + 32" /></clipPath>
          <clipPath :id="`${id}-trail`"><rect ref="trailClip" :x="first.x + CAP" y="-16" :width="box.w + 32" :height="box.h + 32" /></clipPath>
          <clipPath :id="`${id}-fill`"><rect ref="fillClip" x="-16" y="-16" width="0" :height="box.h + 32" /></clipPath>
        </defs>
        <path v-if="area" ref="fillEl" class="arc-spk-fill" :d="first.fill" :clip-path="`url(#${id}-fill)`" />
        <line class="arc-spk-base" x1="0" :y1="box.h - 0.5" :x2="box.w" :y2="box.h - 0.5" />
        <!-- After the cursor the line turns grey, as if the later points have yet to happen -->
        <path ref="trailEl" class="arc-spk-trail" :d="first.path" :clip-path="`url(#${id}-trail)`" />
        <path ref="lineEl" class="arc-spk-line" :d="first.path" pathLength="1" opacity="0" :clip-path="`url(#${id}-line)`" />
        <line ref="cursorEl" class="arc-spk-cursor" x1="0" x2="0" y1="0" :y2="box.h" />
        <path ref="dotEl" class="arc-spk-dot" :d="first.dot" />
      </svg>
    </div>
  </figure>
</template>

<style>
.arc-spk-plot { outline: none; outline-offset: 8px; }
.arc-spk-plot:focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); }
.arc-spk-fill { fill: color-mix(in oklab, var(--arc-accent) 9%, transparent); }
.arc-spk-base { stroke: color-mix(in oklab, var(--ui-border) 65%, var(--ui-bg)); }
.dark .arc-spk-base { stroke: var(--ui-border); }
.arc-spk-line, .arc-spk-trail { fill: none; stroke: var(--arc-accent); stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
.arc-spk-trail, .arc-spk-cursor { stroke: var(--ui-border-accented); opacity: 0; transition: opacity 0.14s var(--arc-ease-standard); }
.arc-spk [data-scrub] .arc-spk-cursor, .arc-spk [data-scrub][data-landed] .arc-spk-trail { opacity: 1; }
.arc-spk-dot { fill: none; stroke: var(--arc-accent); stroke-width: 0; stroke-linecap: round; opacity: 0; transition: opacity 0.14s var(--arc-ease-standard), stroke-width 0.16s var(--arc-ease-spring); }
.arc-spk [data-landed] .arc-spk-dot { stroke-width: 7px; opacity: 1; }
.arc-spk [data-landed][data-scrub] .arc-spk-dot { stroke-width: 10px; }
@media (prefers-reduced-motion: reduce) {
  .arc-spk :is(.arc-spk-trail, .arc-spk-cursor, .arc-spk-dot) { transition: none; }
}
</style>

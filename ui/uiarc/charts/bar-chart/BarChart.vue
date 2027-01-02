<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import BarNumber from './BarNumber.vue'
import { barPath, clamp, fittingLabels, scaleFor, TOP, widthOf } from './bar'
import type { BarItem } from './bar'

const props = withDefaults(defineProps<{
  /** Bars in order, the latest last */
  data: BarItem[]
  /** What is measured, such as "Active minutes"; names the chart */
  label: string
  /** The range on show, such as "Sep 15–21, 2026"; rests under the headline */
  period: string
  /** Unit after each value, such as "min" */
  unit?: string
  /** Headline label at rest, above the average */
  averageLabel?: string
  /** Headline label while a bar is scrubbed */
  valueLabel?: string
  /** Header of the first column in the table for screen readers */
  categoryLabel?: string
  /** Draws the average as a reference line */
  showAverage?: boolean
  /** Height of the plot in pixels */
  height?: number
  /** Formats values and ticks; a grouped number by default */
  formatValue?: (value: number) => string
}>(), {
  unit: '',
  averageLabel: 'Daily average',
  valueLabel: 'Total',
  categoryLabel: 'Day',
  showAverage: true,
  height: 176,
  formatValue: undefined,
})

const MORPH = stiffnessFor(0.24)
const SINK = stiffnessFor(0.18)
const FOLLOW = stiffnessFor(0.16)
/** Milliseconds between two bars that grow, and between the first and the last */
const STEP = 35
const SPREAD = 80

const root = useTemplateRef<HTMLElement>('root')
const plot = useTemplateRef<HTMLElement>('plot')
const gutter = useTemplateRef<HTMLElement>('gutter')
const axis = useTemplateRef<HTMLElement>('axis')
const ruler = useTemplateRef<HTMLElement>('ruler')
const cursorEl = useTemplateRef<SVGLineElement>('cursorEl')
const meanEl = useTemplateRef<SVGLineElement>('meanEl')
const meanText = useTemplateRef<HTMLElement>('meanText')
const titleId = useId()

const width = ref(0)
const seen = ref(false)
const awake = ref(false)
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const format = (v: number) => props.formatValue ? props.formatValue(v) : grouped.format(v)
const withUnit = (v: number) => `${format(v)}${props.unit ? ` ${props.unit}` : ''}`

const last = computed(() => props.data.length - 1)
const count = computed(() => Math.max(props.data.length, 1))
const average = computed(() => props.data.reduce((sum, d) => sum + d.value, 0) / count.value)
const scale = computed(() => scaleFor(Math.max(0, ...props.data.map(d => d.value))))

/* Scrubbing */
const scrubbed = ref<number | null>(null)
const index = computed(() => scrubbed.value === null || last.value < 0 ? null : Math.min(scrubbed.value, last.value))
const reading = computed(() => index.value === null ? undefined : props.data[index.value])
/** The headline moves the way the data did: a later day comes from below, an earlier one from above */
const way = ref(1)
watch(index, (now, before) => {
  way.value = now === null || before === null || now >= before ? 1 : -1
})

/* Drawn state: springs that keep their place and speed when their goal changes halfway */
interface Spring { at: number, speed: number, to: number }
/** Places count back from the latest bar, so a longer range zooms out to the left */
interface Bar { place: Spring, amount: Spring, wait: number, gone: boolean }
const spring = (at: number, to = at): Spring => ({ at, speed: 0, to })
function jump(s: Spring, to: number) {
  s.at = s.to = to
  s.speed = 0
}
/** Returns whether it is still on its way; `near` is the distance that counts as arrived */
function move(s: Spring, stiffness: number, ms: number, near: number) {
  if (s.at === s.to) return false
  ;[s.at, s.speed] = pull(s.at, s.speed, s.to, stiffness, ms)
  if (Math.abs(s.to - s.at) > near || Math.abs(s.speed) > near * 20) return true
  jump(s, s.to)
  return false
}

const bars = new Map<string, Bar>()
/** Keys of the bars on screen, with those that still sink away */
const drawn = shallowRef<string[]>([])
/** Share of the width that one bar has */
const share = spring(1 / count.value)
const top = spring(scale.value.top)
const mean = spring(0)
const cursor = spring(0)

const signature = () => props.data.map(d => d.key).join('|')
let known = signature()
const changes = ref(0)

function sync() {
  const now = signature()
  if (now !== known) {
    known = now
    changes.value++
    scrubbed.value = null
  }
  const first = !bars.size
  const keys = new Set(props.data.map(d => d.key))
  // Bars that join grow outward from the ones that stayed; the first ones from left to right
  const fresh = props.data.filter(d => !bars.has(d.key)).map(d => d.key)
  if (!first) fresh.reverse()
  const step = Math.min(STEP, SPREAD / Math.max(1, fresh.length))

  for (const [key, bar] of bars) {
    if (keys.has(key)) continue
    bar.gone = true
    bar.wait = 0
    bar.amount.to = 0
  }
  props.data.forEach((item, i) => {
    const place = last.value - i
    const to = seen.value ? item.value : 0
    const bar = bars.get(item.key)
    if (!bar) {
      bars.set(item.key, { place: spring(place), amount: spring(0, to), wait: fresh.indexOf(item.key) * step, gone: false })
      return
    }
    if (seen.value && (bar.gone || (bar.amount.to !== to && bar.amount.to))) bar.wait = 0
    bar.gone = false
    bar.place.to = place
    bar.amount.to = to
  })
  share.to = 1 / count.value
  top.to = scale.value.top
  mean.to = seen.value ? average.value : 0
  drawn.value = [...bars.keys()]
}
sync()

/** Without motion everything is where it belongs at once */
function settle() {
  for (const [key, bar] of bars) {
    if (bar.gone) bars.delete(key)
    jump(bar.place, bar.place.to)
    jump(bar.amount, bar.amount.to)
  }
  for (const s of [share, top, mean, cursor]) jump(s, s.to)
  drawn.value = [...bars.keys()]
}
function wake() {
  if (still()) settle()
  else awake.value = true
}

const centreOf = (place: number) => width.value - (place + 0.5) * width.value * share.at
const rowOf = (value: number) => Math.round(props.height - (value / top.at) * (props.height - TOP)) + 0.5
function setRow(line: SVGLineElement, y: number) {
  line.setAttribute('y1', String(y))
  line.setAttribute('y2', String(y))
}

function paint() {
  if (!width.value || !plot.value) return
  const meanY = rowOf(mean.at)
  const size = widthOf(width.value * share.at)
  for (const path of plot.value.querySelectorAll<SVGPathElement>('.arc-bar-bar')) {
    const bar = bars.get(path.dataset.key!)
    if (bar) path.setAttribute('d', barPath(centreOf(bar.place.at) - size / 2, size, (bar.amount.at / top.at) * (props.height - TOP), props.height))
  }
  // Rows and labels that fade out are still in the DOM and move along
  for (const line of plot.value.querySelectorAll<SVGLineElement>('.arc-bar-grid')) setRow(line, rowOf(Number(line.dataset.value)))
  for (const tick of gutter.value!.querySelectorAll<HTMLElement>('.arc-bar-tick[data-value]')) {
    const y = rowOf(Number(tick.dataset.value))
    tick.style.transform = `translateY(${y}px)`
    // A tick makes way for the label of the average
    const text = tick.firstElementChild as HTMLElement
    text.style.opacity = props.showAverage ? String(clamp((Math.abs(y - meanY) - 10) / 6, 0, 1)) : ''
  }
  for (const label of axis.value!.querySelectorAll<HTMLElement>('.arc-bar-label')) {
    const bar = bars.get(label.dataset.key!)
    if (bar) label.style.transform = `translateX(${(centreOf(bar.place.at) + Number(label.dataset.offset)).toFixed(2)}px)`
  }
  const x = String(Math.round(centreOf(cursor.at)) + 0.5)
  cursorEl.value?.setAttribute('x1', x)
  cursorEl.value?.setAttribute('x2', x)
  if (!meanEl.value || !meanText.value) return
  setRow(meanEl.value, meanY)
  meanText.value.parentElement!.style.transform = `translateY(${meanY}px)`
  const text = `Avg ${format(Math.round(mean.at))}`
  if (meanText.value.textContent !== text) meanText.value.textContent = text
}

useTicker(root, (elapsed) => {
  const ms = Math.min(elapsed, 64)
  const near = top.to * 1e-4
  let moving = false
  let left = false
  for (const [key, bar] of bars) {
    if (move(bar.place, MORPH, ms, 0.001)) moving = true
    if (bar.amount.at !== bar.amount.to && bar.wait > 0) {
      bar.wait -= ms
      moving = true
    }
    else if (move(bar.amount, bar.gone ? SINK : MORPH, ms, near)) moving = true
    else if (bar.gone) left = bars.delete(key)
  }
  for (const s of [top, mean]) if (move(s, MORPH, ms, near)) moving = true
  if (move(share, MORPH, ms, 1e-5)) moving = true
  if (move(cursor, FOLLOW, ms, 0.001)) moving = true
  paint()
  if (left) drawn.value = [...bars.keys()]
  if (!moving) awake.value = false
}, { active: awake })

watch([() => props.data.map(d => `${d.key} ${d.value}`).join('|'), seen], () => {
  sync()
  wake()
})

/* The cursor appears on the first bar and glides between the ones after it */
watch([index, last], ([now], [before]) => {
  if (now === null) return
  cursor.to = last.value - now
  if (before === null || still()) jump(cursor, cursor.to)
  else awake.value = true
  paint()
}, { flush: 'post' })

/* Axis labels thin out where they would collide */
const texts = computed(() => [...new Set(props.data.flatMap(d => d.axisLabel || []))])
const sizes = shallowRef<Record<string, number>>({})
const labels = computed(() => {
  const fitting = fittingLabels(props.data, width.value, sizes.value)
  return props.data.flatMap(d => fitting.has(d.key) ? [{ key: d.key, text: d.axisLabel!, offset: fitting.get(d.key)! }] : [])
})
function measure() {
  width.value = plot.value!.clientWidth
  const now = Object.fromEntries([...ruler.value!.children].map(el => [el.textContent!, (el as HTMLElement).offsetWidth]))
  if (Object.entries(now).some(([text, size]) => sizes.value[text] !== size)) sizes.value = now
}
watch(texts, (now, before) => {
  if (now.join('\n') !== before.join('\n')) measure()
}, { flush: 'post' })
watch([drawn, width, labels, scale, () => props.height, () => props.showAverage, () => props.formatValue], paint, { flush: 'post' })

/* Input */
function read(e: PointerEvent) {
  const r = plot.value!.getBoundingClientRect()
  if (last.value < 0 || !r.width) return
  scrubbed.value = clamp(last.value - Math.floor(((r.right - e.clientX) / r.width) * count.value), 0, last.value)
}
function down(e: PointerEvent) {
  if (e.pointerType !== 'mouse') (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  read(e)
}
function pointerMove(e: PointerEvent) {
  if (e.pointerType === 'mouse' || e.buttons) read(e)
}
function up(e: PointerEvent) {
  if (e.pointerType !== 'mouse') scrubbed.value = null
}
function leave(e: PointerEvent) {
  if (e.pointerType === 'mouse') scrubbed.value = null
}
function focus(e: FocusEvent) {
  if (last.value >= 0 && (e.currentTarget as HTMLElement).matches(':focus-visible')) scrubbed.value ??= last.value
}
function key(e: KeyboardEvent) {
  if (last.value < 0 || (e.key === 'Escape' && index.value === null)) return
  const from = index.value ?? last.value + 1
  const page = Math.min(7, count.value)
  const to = { ArrowLeft: from - 1, ArrowDown: from - 1, ArrowRight: from + 1, ArrowUp: from + 1, PageDown: from - page, PageUp: from + page, Home: 0, End: last.value, Escape: null }[e.key]
  if (to === undefined) return
  e.preventDefault()
  scrubbed.value = to === null ? null : clamp(to, 0, last.value)
}

/* Text for screen readers */
const averageText = computed(() => `${props.averageLabel} ${withUnit(Math.round(average.value))}.`)
const valueText = computed(() => {
  const item = reading.value ?? props.data[last.value]
  return item ? `${item.label}: ${withUnit(item.value)}` : 'No data'
})
const summary = computed(() => {
  const parts = [`${props.label}, ${props.period}.`, averageText.value]
  const [first, ...rest] = props.data
  if (first) {
    const highest = rest.reduce((best, d) => d.value > best.value ? d : best, first)
    const lowest = rest.reduce((best, d) => d.value < best.value ? d : best, first)
    parts.push(`Highest ${highest.label}, ${withUnit(highest.value)}.`)
    if (lowest !== highest) parts.push(`Lowest ${lowest.label}, ${withUnit(lowest.value)}.`)
  }
  return parts.join(' ')
})

let resized: ResizeObserver | undefined
let viewed: IntersectionObserver | undefined
onMounted(() => {
  measure()
  resized = new ResizeObserver(measure)
  resized.observe(plot.value!)
  resized.observe(ruler.value!)
  if (still()) {
    seen.value = true
    return
  }
  viewed = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting) return
    viewed?.disconnect()
    seen.value = true
  }, { threshold: 0.35 })
  viewed.observe(root.value!)
})
onBeforeUnmount(() => {
  resized?.disconnect()
  viewed?.disconnect()
})
</script>

<template>
  <figure ref="root" class="relative grid min-w-0 gap-4.5 text-sm/[20.3px] tracking-[-0.07px] text-highlighted" :aria-labelledby="titleId">
    <figcaption :id="titleId" class="sr-only">
      {{ label }}, {{ period }}
    </figcaption>

    <!-- The headline is the readout; each line keeps its height, so the plot never moves -->
    <div class="grid min-w-0 gap-0.5" aria-hidden="true">
      <span class="relative block h-[18.85px] min-w-0 text-[13px]/[18.85px] text-toned">
        <Transition name="arc-bar-swap">
          <span :key="reading ? valueLabel : averageLabel" class="block truncate">{{ reading ? valueLabel : averageLabel }}</span>
        </Transition>
      </span>
      <span class="flex min-w-0 items-baseline gap-1.5 text-2xl/[26.4px] font-medium tracking-[-0.72px] tabular-nums">
        <BarNumber :value="reading ? reading.value : average" :text="format(reading ? reading.value : Math.round(average))" />
        <span v-if="unit" class="text-sm/[15.4px] font-normal tracking-[-0.07px] text-toned">{{ unit }}</span>
      </span>
      <span class="relative block h-[18.85px] min-w-0 text-[13px]/[18.85px] text-muted" :style="{ '--way': way }">
        <Transition name="arc-bar-swap">
          <span :key="reading ? reading.label : period" class="block truncate">{{ reading ? reading.label : period }}</span>
        </Transition>
      </span>
    </div>

    <div class="arc-bar relative grid min-w-0 grid-cols-[minmax(0,1fr)_52px] grid-rows-[auto_26px]" :data-scrub="!!reading || undefined" :data-seen="seen || undefined">
      <div ref="plot" class="relative min-w-0" :style="{ height: `${height}px` }">
        <svg class="block overflow-hidden" width="100%" :height="height" role="img" :aria-label="summary">
          <TransitionGroup tag="g" name="arc-bar-fade">
            <line v-for="value in scale.ticks.slice(1)" :key="value" class="arc-bar-grid" :data-value="value" x1="0" x2="100%" />
          </TransitionGroup>
          <line ref="cursorEl" class="arc-bar-cursor" :y1="TOP" :y2="height" />
          <path v-for="k in drawn" :key="k" class="arc-bar-bar" :data-key="k" :data-active="reading?.key === k || undefined" />
          <line class="arc-bar-base" x1="0" x2="100%" :y1="height - 0.5" :y2="height - 0.5" />
          <line v-if="showAverage" ref="meanEl" class="arc-bar-mean" x1="0" x2="100%" />
        </svg>
      </div>
      <div ref="gutter" class="relative min-w-0 text-xs/none text-muted tabular-nums" aria-hidden="true">
        <TransitionGroup name="arc-bar-fade">
          <span v-for="value in scale.ticks" :key="value" class="arc-bar-tick" :data-value="value"><span>{{ format(value) }}</span></span>
        </TransitionGroup>
        <span v-if="showAverage" class="arc-bar-tick arc-bar-mean-label font-medium text-highlighted"><span ref="meanText" /></span>
      </div>
      <div ref="axis" class="relative min-w-0 overflow-hidden text-xs/none whitespace-nowrap text-muted tabular-nums" aria-hidden="true">
        <TransitionGroup name="arc-bar-fade">
          <span v-for="l in labels" :key="`${l.key}:${l.text}`" class="arc-bar-label absolute top-2 left-0" :data-key="l.key" :data-offset="l.offset">{{ l.text }}</span>
        </TransitionGroup>
        <span ref="ruler" class="pointer-events-none invisible absolute top-0 left-0 flex"><span v-for="text in texts" :key="text" class="flex-none">{{ text }}</span></span>
      </div>
      <!-- Lies over the plot and its axes; vertical swipes still scroll the page -->
      <div
        class="arc-bar-scrubber absolute inset-0 touch-pan-y rounded-[7px] select-none"
        role="slider"
        tabindex="0"
        aria-orientation="horizontal"
        :aria-label="`${label}, explore by ${categoryLabel.toLowerCase()}`"
        :aria-valuemin="1"
        :aria-valuemax="count"
        :aria-valuenow="(index ?? count - 1) + 1"
        :aria-valuetext="valueText"
        @pointerdown="down"
        @pointermove="pointerMove"
        @pointerup="up"
        @pointercancel="scrubbed = null"
        @pointerleave="leave"
        @keydown="key"
        @focus="focus"
        @blur="scrubbed = null"
      />
    </div>

    <div class="sr-only">
      <table>
        <caption>{{ label }}, {{ period }}</caption>
        <thead>
          <tr>
            <th scope="col">
              {{ categoryLabel }}
            </th>
            <th scope="col">
              {{ label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in data" :key="item.key">
            <th scope="row">
              {{ item.label }}
            </th>
            <td>{{ withUnit(item.value) }}</td>
          </tr>
        </tbody>
      </table>
      <p aria-live="polite" aria-atomic="true">
        {{ changes ? `${period}. ${averageText}` : '' }}
      </p>
    </div>
  </figure>
</template>

<style>
.arc-bar line { stroke-width: 1; shape-rendering: crispEdges; }
.arc-bar-grid { stroke: color-mix(in oklab, var(--ui-border) 65%, var(--ui-bg)); }
.dark .arc-bar-grid { stroke: var(--ui-border); }
.arc-bar-base, .arc-bar-cursor { stroke: var(--ui-border-accented); }
.arc-bar-cursor { opacity: 0; transition: opacity 0.08s var(--arc-ease-standard); }
.arc-bar[data-scrub] .arc-bar-cursor { opacity: 1; }
.arc-bar-mean { stroke: var(--ui-text-toned); stroke-dasharray: 3 3; }
.arc-bar-mean, .arc-bar-mean-label { opacity: 0; transition: opacity 0.18s cubic-bezier(0.25, 0.1, 0.35, 1); }
.arc-bar[data-seen] :is(.arc-bar-mean, .arc-bar-mean-label) { opacity: 1; }

/* The scrubbed bar takes the full accent while its neighbours step back */
.arc-bar-bar { fill: var(--arc-accent); transition: fill 0.14s var(--arc-ease-standard); }
.arc-bar[data-scrub] .arc-bar-bar:not([data-active]) { fill: color-mix(in oklab, var(--arc-accent) 24%, var(--ui-bg)); }
.dark .arc-bar[data-scrub] .arc-bar-bar:not([data-active]) { fill: color-mix(in oklab, var(--arc-accent) 34%, var(--ui-bg)); }

.arc-bar-tick { position: absolute; top: 0; left: 10px; display: block; height: 0; white-space: nowrap; }
.arc-bar-tick > span { display: block; transform: translateY(-50%); }

.arc-bar-scrubber { outline: none; outline-offset: 2px; -webkit-tap-highlight-color: transparent; }
.arc-bar-scrubber:focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); }

.arc-bar-fade-enter-active { transition: opacity 0.18s var(--arc-ease-standard); }
.arc-bar-fade-leave-active { transition: opacity 0.08s var(--arc-ease-standard); }
.arc-bar-fade-enter-from, .arc-bar-fade-leave-to { opacity: 0; }

/* Changed text rises from a soft blur the way it moved, and leaves a little faster than it arrives */
.arc-bar-swap-enter-active { transition: opacity 0.18s var(--arc-ease-enter), transform 0.18s var(--arc-ease-enter), filter 0.18s var(--arc-ease-enter); }
.arc-bar-swap-leave-active { position: absolute; top: 0; left: 0; max-width: 100%; transition: opacity 0.08s var(--arc-ease-standard), transform 0.08s var(--arc-ease-standard), filter 0.08s var(--arc-ease-standard); }
.arc-bar-swap-enter-from { opacity: 0; transform: translateY(calc(0.3em * var(--way, 1))); filter: blur(2px); }
.arc-bar-swap-leave-to { opacity: 0; transform: translateY(calc(-0.3em * var(--way, 1))); filter: blur(2px); }
@media (prefers-reduced-motion: reduce) {
  .arc-bar :is(.arc-bar-bar, .arc-bar-cursor, .arc-bar-mean, .arc-bar-mean-label) { transition: none; }
  .arc-bar-swap-enter-from, .arc-bar-swap-leave-to { transform: none; filter: none; }
}
</style>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull } from '../../spring'
import { createRace, formatCompact, niceStep } from './race'
import type { RaceFrame, RaceGroup, RaceItem } from './race'

const props = withDefaults(defineProps<{
  items: RaceItem[]
  /** One frame per period, in order */
  frames: RaceFrame[]
  /** What is ranked; names the chart for screen readers */
  label: string
  /** Names and order of the groups: the first four get a colour, and a legend appears */
  groups?: RaceGroup[]
  /** Values on the bars, in the tooltip and in the table */
  formatValue?: (value: number) => string
  /** Values on the axis; as `formatValue` by default */
  formatTick?: (value: number) => string
  /** Bars shown at once; the rest waits below the cut */
  bars?: number
  /** Starts the first time the chart comes into view; not with reduced motion */
  autoPlay?: boolean
  /** Milliseconds per period */
  frameDuration?: number
  loop?: boolean
  /** Id of an item whose name and value stand out */
  highlight?: string
}>(), {
  groups: undefined,
  formatValue: formatCompact,
  formatTick: undefined,
  bars: 8,
  autoPlay: true,
  frameDuration: 1400,
  loop: false,
  highlight: undefined,
})
/** Index of the period; a new value glides the race there */
const frame = defineModel<number>('frame', { default: 0 })
const playing = defineModel<boolean>('playing', { default: false })

const ROW = 36
/** Least room between two marks on the axis */
const TICK_GAP = 80
const TICKS = 12
/** Room behind the longest bar for its value */
const TAIL = 64

const root = useTemplateRef<HTMLElement>('root')
const plot = useTemplateRef<HTMLElement>('plot')
const rows = useTemplateRef<HTMLElement[]>('rows')
const names = useTemplateRef<HTMLElement[]>('names')
const marks = useTemplateRef<HTMLElement[]>('marks')
const total = useTemplateRef<HTMLElement>('total')
const track = useTemplateRef<HTMLElement>('track')
const fill = useTemplateRef<HTMLElement>('fill')
const thumb = useTemplateRef<HTMLElement>('thumb')
const tip = useTemplateRef<HTMLElement>('tip')
const keys = useId()

const race = computed(() => createRace(props.items, props.frames))
const shownBars = computed(() => Math.min(props.bars, props.items.length))
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

const shown = ref(clamp(frame.value, 0, race.value.last))
const forward = ref(true)
const narrow = ref(false)
const awake = ref(true)
const said = ref('')
/** Item under the pointer or picked with the arrow keys */
const reading = ref(-1)

/** The clock as asked for, and as drawn: the second follows the first on a spring */
let want = shown.value
let t = want
let speed = 0
let rewinding = false
let dragging = false
let still = false
let width = 0
let nameWidths: number[] = []
let order: number[] = []
let springs: { y: number, v: number }[] = []
let step = 0
let oldStep = 0
let mix = 1
let pointer: { x: number, y: number } | undefined

const orderAt = (at: number) => {
  const value = props.items.map((_, i) => race.value.valueAt(i, at))
  // Equal values keep the order they had
  const from = order.length === props.items.length ? order : props.items.map((_, i) => i)
  return [...from].sort((a, b) => value[b]! - value[a]!)
}
const seat = (rank: number) => Math.min(rank, shownBars.value) * ROW

function settle() {
  order = orderAt(t)
  springs = props.items.map((_, i) => ({ y: seat(order.indexOf(i)), v: 0 }))
}
settle()
/** Where the bars are before the first paint */
const start = springs.map(s => s.y)

const write = (el: Element | null | undefined, text: string) => {
  if (el && el.textContent !== text) el.textContent = text
}

function paint(dt: number) {
  const { valueAt, last } = race.value
  order = orderAt(t)
  const values = props.items.map((_, i) => valueAt(i, t))
  const most = Math.max(values[order[0]!] ?? 0, 1e-9)
  const px = Math.max(0, width - TAIL) / most
  let moving = false

  props.items.forEach((_, i) => {
    const el = rows.value?.[i]
    const s = springs[i]
    if (!el || !s) return
    const goal = seat(order.indexOf(i))
    if (still || !dt) {
      s.y = goal
      s.v = 0
    }
    else {
      [s.y, s.v] = pull(s.y, s.v, goal, 130, dt)
      if (Math.abs(goal - s.y) < 0.1 && Math.abs(s.v) < 1) s.y = goal
      else moving = true
    }
    const bar = values[i]! * px
    el.style.setProperty('--y', `${s.y.toFixed(2)}px`)
    el.style.setProperty('--w', `${bar.toFixed(2)}px`)
    // A value never sits on the name inside a short bar
    el.style.setProperty('--at', `${(narrow.value ? Math.max(bar, (nameWidths[i] ?? 0) + 8) : bar).toFixed(2)}px`)
    el.style.opacity = clamp(shownBars.value - s.y / ROW, 0, 1).toFixed(3)
    el.style.zIndex = goal < s.y - 0.5 ? '1' : '0'
    write(el.lastElementChild, props.formatValue(values[i]!))
  })
  if (axis(px, most, dt)) moving = true

  const sum = values.reduce((a, b) => a + b, 0)
  write(total.value, `Total ${props.formatValue(sum)}`)
  const part = last ? t / last : 0
  if (fill.value) fill.value.style.transform = `scaleX(${part.toFixed(5)})`
  if (thumb.value) thumb.value.style.left = `${(part * 100).toFixed(3)}%`

  const now = clamp(Math.floor(t + 0.02), 0, last)
  if (now !== shown.value) {
    forward.value = now > shown.value
    shown.value = now
    if (!rewinding) frame.value = now
  }
  read(values)
  return moving
}

/** Marks glide with the scale and crossfade when the step changes */
function axis(px: number, most: number, dt: number) {
  const next = niceStep(TICK_GAP / px)
  if (next !== step) {
    oldStep = step
    step = next
    mix = still || !dt || !oldStep ? 1 : 0
  }
  mix = Math.min(1, mix + dt / 260)
  const all = new Map<number, number>()
  const add = (by: number, opacity: number) => {
    if (!by || !opacity) return
    for (let i = 1; i * by <= most * 1.001 && i < TICKS; i++) all.set(i * by, Math.min(1, (all.get(i * by) ?? 0) + opacity))
  }
  add(step, mix)
  add(oldStep, 1 - mix)
  const list = [...all]
  marks.value?.forEach((el, i) => {
    const [value, opacity] = list[i] ?? [0, 0]
    el.style.opacity = opacity.toFixed(2)
    if (!value) return
    el.style.transform = `translateX(${(value * px).toFixed(2)}px)`
    write(el.firstElementChild, (props.formatTick ?? props.formatValue)(value))
  })
  return mix < 1
}

/** Fills and places the tooltip */
function read(values: number[]) {
  const el = tip.value
  const i = reading.value
  if (!el || i < 0) return
  const rank = order.indexOf(i)
  if (rank >= shownBars.value) {
    reading.value = -1
    return
  }
  // The figures of the period named above the chart, not of the moment in between
  const { valueAt } = race.value
  const value = valueAt(i, shown.value)
  const sum = props.items.reduce((all, _, n) => all + valueAt(n, shown.value), 0)
  const before = shown.value ? valueAt(i, shown.value - 1) : 0
  const change = before ? ((value - before) / before) * 100 : undefined
  const [amount, place, against] = [...el.children].slice(1)
  write(amount, props.formatValue(value))
  write(place, `Rank ${rank + 1} of ${props.items.length}, ${((value / (sum || 1)) * 100).toFixed(1)}% of total`)
  write(against, change === undefined ? '' : `${change < 0 ? '−' : '+'}${Math.abs(change).toFixed(1)}% vs ${props.frames[shown.value - 1]!.period}`)
  const box = plot.value!
  const x = clamp(pointer?.x ?? Math.min(values[i]! * (width - TAIL) / (values[order[0]!]! || 1), width) / 2, 0, width)
  const left = clamp(box.offsetLeft + x - el.offsetWidth / 2, 0, root.value!.clientWidth - el.offsetWidth)
  const y = springs[i]!.y
  const above = box.offsetTop + y - el.offsetHeight
  el.style.transform = `translate(${left.toFixed(1)}px, ${(above < 0 ? box.offsetTop + y + ROW : above).toFixed(1)}px)`
}

useTicker(root, (ms) => {
  const dt = Math.min(ms, 64)
  const { last } = race.value
  if (rewinding && t < 0.03) {
    rewinding = false
    frame.value = 0
  }
  if (playing.value && !dragging && !rewinding) want = Math.min(last, want + dt / props.frameDuration)
  if (still) t = playing.value ? Math.floor(want + 1e-6) : Math.round(want)
  else {
    [t, speed] = pull(t, speed, want, 90, dt)
    t = clamp(t, 0, last)
    if (Math.abs(want - t) < 0.0005 && Math.abs(speed) < 0.01) t = want
  }
  const moving = paint(dt)
  if (playing.value && !dragging && !rewinding && last && t >= last - 0.001) {
    if (props.loop) replay()
    else playing.value = false
  }
  if (!moving && !playing.value && !dragging && (still || t === want)) awake.value = false
}, { active: awake })

function replay() {
  want = 0
  rewinding = true
}
function toggle() {
  if (!playing.value && want >= race.value.last) replay()
  playing.value = !playing.value
  awake.value = true
}
function go(to: number) {
  playing.value = false
  rewinding = false
  want = clamp(Math.round(to), 0, race.value.last)
  awake.value = true
  const lead = orderAt(want)[0]
  if (lead !== undefined) said.value = `${props.frames[want]!.period}: ${props.items[lead]!.label} leads with ${props.formatValue(race.value.valueAt(lead, want))}`
}

watch(playing, on => on && (awake.value = true))
watch(frame, (to) => {
  if (to === shown.value) return
  want = clamp(to, 0, race.value.last)
  awake.value = true
})
watch([race, shownBars], () => {
  want = clamp(want, 0, race.value.last)
  t = want
  settle()
  measure()
}, { flush: 'post' })

/* Timeline */
const at = (e: PointerEvent) => {
  const r = track.value!.getBoundingClientRect()
  return clamp((e.clientX - r.left) / (r.width || 1), 0, 1) * race.value.last
}
let resume = false
function down(e: PointerEvent) {
  if (e.button) return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  resume = playing.value
  playing.value = false
  rewinding = false
  dragging = true
  want = at(e)
  awake.value = true
}
function move(e: PointerEvent) {
  if (dragging) want = at(e)
}
function up() {
  if (!dragging) return
  dragging = false
  go(want)
  if (resume && want < race.value.last) playing.value = true
}

/* Reading the bars */
function hover(e: PointerEvent) {
  if (e.pointerType === 'touch' && e.type === 'pointermove') return
  const r = plot.value!.getBoundingClientRect()
  // A CSS scale on an ancestor changes the rectangle, not the layout
  const scale = r.width / (plot.value!.offsetWidth || 1) || 1
  pointer = { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale }
  const rank = Math.floor(pointer.y / ROW)
  reading.value = rank >= 0 && rank < shownBars.value ? order[rank] ?? -1 : -1
  awake.value = true
}
function leave() {
  pointer = undefined
  reading.value = -1
}
function pick(by: number) {
  pointer = undefined
  const rank = reading.value < 0 ? (by > 0 ? 0 : shownBars.value - 1) : clamp(order.indexOf(reading.value) + by, 0, shownBars.value - 1)
  const i = order[rank]!
  reading.value = i
  awake.value = true
  said.value = `${props.items[i]!.label}, rank ${rank + 1}, ${props.formatValue(race.value.valueAt(i, t))}`
}

function key(e: KeyboardEvent) {
  const el = e.currentTarget as HTMLElement
  const slider = el.getAttribute('role') === 'slider'
  if (e.key === ' ' || e.key === 'Enter') toggle()
  else if (e.key === 'ArrowLeft') go(Math.ceil(want - 1e-6) - 1)
  else if (e.key === 'ArrowRight') go(Math.floor(want + 1e-6) + 1)
  else if (e.key === 'ArrowUp') slider ? go(Math.floor(want) + 1) : pick(-1)
  else if (e.key === 'ArrowDown') slider ? go(Math.ceil(want) - 1) : pick(1)
  else if (e.key === 'Home') go(0)
  else if (e.key === 'End') go(race.value.last)
  else if (e.key === 'Escape' && reading.value >= 0) leave()
  else return
  e.preventDefault()
}

function measure() {
  if (!root.value || !plot.value) return
  narrow.value = root.value.clientWidth < 400
  width = plot.value.clientWidth
  nameWidths = names.value?.map(n => n.scrollWidth) ?? []
  paint(0)
}
// The names have moved once the layout has switched
watch(narrow, measure, { flush: 'post' })

let sizes: ResizeObserver | undefined
let seen: IntersectionObserver | undefined
onMounted(() => {
  still = matchMedia('(prefers-reduced-motion: reduce)').matches
  sizes = new ResizeObserver(measure)
  sizes.observe(root.value!)
  sizes.observe(plot.value!)
  if (!props.autoPlay || still) return
  seen = new IntersectionObserver(([e]) => {
    if (!e?.isIntersecting) return
    seen?.disconnect()
    playing.value = true
  }, { threshold: 0.4 })
  seen.observe(root.value!)
})
onBeforeUnmount(() => {
  sizes?.disconnect()
  seen?.disconnect()
})

const hue = (item: RaceItem) => clamp(props.groups?.findIndex(g => g.id === item.group) ?? 0, 0, 3) + 1
const ended = computed(() => !playing.value && shown.value >= race.value.last)
</script>

<template>
  <figure ref="root" class="uir relative" :aria-label="label" :data-narrow="narrow || undefined">
    <div class="flex h-5 items-center justify-between gap-4">
      <span class="relative h-5 flex-1 text-sm font-medium text-highlighted">
        <Transition :name="forward ? 'uir-up' : 'uir-down'">
          <span :key="shown" class="absolute left-0 whitespace-nowrap">{{ frames[shown]?.period }}</span>
        </Transition>
      </span>
      <span ref="total" class="text-[13px] text-muted tabular-nums">&nbsp;</span>
    </div>

    <div
      class="mt-3 rounded-lg pt-7 outline-offset-4 focus-visible:outline-2 focus-visible:outline-(--arc-accent)"
      role="group"
      tabindex="0"
      :aria-label="`${label}, bars`"
      :aria-describedby="keys"
      @keydown="key"
    >
      <p :id="keys" class="sr-only">
        Space plays or pauses. Left and right step through the periods, up and down through the bars.
      </p>
      <div
        ref="plot"
        class="relative"
        :class="narrow ? '' : 'ml-35'"
        :style="{ height: `${shownBars * ROW}px` }"
        aria-hidden="true"
        @pointermove="hover"
        @pointerdown="hover"
        @pointerleave="leave"
      >
        <div v-for="i in TICKS" :key="i" ref="marks" class="pointer-events-none absolute -top-2 bottom-0 left-0 w-px bg-(--ui-border)/60 opacity-0">
          <span class="absolute bottom-full mb-1 -translate-x-1/2 text-xs whitespace-nowrap text-muted tabular-nums" />
        </div>
        <div class="pointer-events-none absolute inset-y-0 left-0 w-px bg-(--ui-border-accented)" />
        <div class="uir-cut pointer-events-none absolute inset-y-0 right-0" :class="narrow ? 'left-0' : '-left-35'">
          <div
            v-for="(item, i) in items"
            :key="item.id"
            ref="rows"
            class="uir-row absolute top-0 right-0 h-9 text-[13px]"
            :class="narrow ? 'left-0' : 'left-35'"
            :data-strong="item.id === highlight || undefined"
            :data-read="reading === i || undefined"
            :data-quiet="(reading >= 0 && reading !== i) || undefined"
            :style="{ '--y0': `${start[i] ?? 0}px`, '--edge': `var(--arc-series-${hue(item)})` }"
          >
            <span class="uir-bar absolute inset-y-1.5 left-0" />
            <span ref="names" class="uir-name absolute top-1/2 -translate-y-1/2 whitespace-nowrap" :class="narrow ? 'left-2' : 'right-full mr-3 max-w-32 truncate'">{{ item.label }}</span>
            <span class="uir-value absolute top-1/2 left-0 whitespace-nowrap tabular-nums" />
          </div>
        </div>
      </div>
    </div>

    <ul v-if="groups?.length" class="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-muted">
      <li v-for="(g, i) in groups" :key="g.id" class="flex items-center gap-2">
        <span class="uir-bar uir-key h-2.5 shrink-0" :style="{ '--edge': `var(--arc-series-${Math.min(i, 3) + 1})` }" />
        {{ g.label }}
      </li>
    </ul>

    <div class="mt-3 grid grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-x-3">
      <button
        type="button"
        class="grid size-9 cursor-pointer place-items-center rounded-xl text-(--arc-link) ring ring-default outline-none ring-inset transition-colors hover:bg-elevated/50 focus-visible:ring-2 focus-visible:ring-(--arc-accent)"
        :aria-label="playing ? 'Pause' : ended ? 'Replay' : 'Play'"
        @click="toggle"
      >
        <UIcon :name="playing ? 'i-lucide-pause' : ended ? 'i-lucide-rotate-ccw' : 'i-lucide-play'" class="size-4" />
      </button>
      <div
        class="group flex h-9 cursor-pointer touch-pan-y items-center outline-none"
        role="slider"
        tabindex="0"
        aria-label="Period"
        aria-valuemin="0"
        :aria-valuemax="race.last"
        :aria-valuenow="shown"
        :aria-valuetext="frames[shown]?.period"
        @pointerdown="down"
        @pointermove="move"
        @pointerup="up"
        @pointercancel="up"
        @keydown="key"
      >
        <div ref="track" class="relative h-1 w-full rounded-full bg-accented/60">
          <div class="absolute inset-0 overflow-hidden rounded-full">
            <div ref="fill" class="size-full origin-left bg-(--arc-accent)" style="transform: scaleX(0)" />
          </div>
          <template v-for="i in race.last - 1" :key="i">
            <span class="absolute top-1/2 size-0.5 -translate-1/2 rounded-full" :class="i <= shown ? 'bg-(--ui-bg)' : 'bg-(--ui-text-dimmed)'" :style="{ left: `${(i / race.last) * 100}%` }" />
          </template>
          <span ref="thumb" class="absolute top-1/2 left-0 size-4.5 -translate-1/2 rounded-full bg-default shadow-xs ring ring-accented group-focus-visible:ring-2 group-focus-visible:ring-(--arc-accent)" />
        </div>
      </div>
      <div class="col-start-2 flex justify-between text-xs text-muted" aria-hidden="true">
        <span>{{ frames[0]?.period }}</span>
        <span>{{ frames.at(-1)?.period }}</span>
      </div>
    </div>

    <div
      ref="tip"
      class="uir-tip pointer-events-none absolute top-0 left-0 z-10 rounded-xl bg-default px-3 py-2.5 text-xs whitespace-nowrap text-muted shadow-lg ring ring-default tabular-nums"
      :data-open="reading >= 0 || undefined"
      aria-hidden="true"
    >
      <p>{{ items[reading]?.label }}</p>
      <p class="mt-0.5 text-sm font-medium text-highlighted" />
      <p class="mt-1" />
      <p class="mt-1 empty:hidden" />
    </div>

    <p class="sr-only" aria-live="polite">
      {{ said }}
    </p>
    <table class="sr-only">
      <caption>{{ label }}</caption>
      <thead>
        <tr>
          <th scope="col">
            Item
          </th>
          <th v-for="f in frames" :key="f.period" scope="col">
            {{ f.period }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="item in items" :key="item.id">
          <th scope="row">
            {{ item.label }}
          </th>
          <td v-for="f in frames" :key="f.period">
            {{ formatValue(f.values[item.id] ?? 0) }}
          </td>
        </tr>
      </tbody>
    </table>
  </figure>
</template>

<style>
:where(:root) { --uir-tint: 42%; --uir-base: #fff; }
:where(.dark) { --uir-tint: 44%; --uir-base: #0a0a0a; }

.uir-cut { clip-path: inset(0 -1px); }
.uir-row { transform: translateY(var(--y, var(--y0))); will-change: transform; }
.uir-bar {
  width: var(--w, 0);
  border-radius: 0 6px 6px 0;
  background: var(--edge);
  overflow: hidden;
  transition: opacity 0.2s;
}
/* The tinted bar lies on the bright one and leaves its tip free */
.uir-bar::before {
  content: '';
  position: absolute;
  inset: 0 3px 0 0;
  border-radius: inherit;
  background: color-mix(in oklab, var(--edge) var(--uir-tint), var(--uir-base));
  transition: background-color 0.2s;
}
.uir-key { position: relative; width: 10px; border-radius: 0 3px 3px 0; }
.uir-key::before { inset: 0 2px 0 0; }
.uir-name { color: var(--ui-text-toned); transition: color 0.2s; }
.uir[data-narrow] .uir-name { color: var(--ui-text-highlighted); }
.uir-value { color: var(--ui-text-highlighted); transform: translate(calc(var(--at, 0px) + 8px), -50%); }
.uir-row[data-strong] :is(.uir-name, .uir-value) { color: var(--ui-text-highlighted); font-weight: 500; }
.uir-row[data-read] .uir-name { color: var(--ui-text-highlighted); }
.uir-row[data-read] .uir-bar::before { background: color-mix(in oklab, var(--edge) calc(var(--uir-tint) + 18%), var(--uir-base)); }
.uir-row[data-quiet] .uir-bar { opacity: 0.5; }

.uir-tip { opacity: 0; transition: opacity 0.15s; }
.uir-tip[data-open] { opacity: 1; }

.uir-up-enter-active, .uir-up-leave-active, .uir-down-enter-active, .uir-down-leave-active { transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s, filter 0.32s; }
.uir-up-enter-from, .uir-down-leave-to { opacity: 0; filter: blur(4px); transform: translateY(10px); }
.uir-up-leave-to, .uir-down-enter-from { opacity: 0; filter: blur(4px); transform: translateY(-10px); }
@media (prefers-reduced-motion: reduce) {
  [class*='uir-up-'], [class*='uir-down-'], .uir-bar, .uir-bar::before, .uir-tip { transition: none; }
}
</style>

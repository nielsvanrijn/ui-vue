<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, ref, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import RollingText from './RollingText.vue'
import { GLIDE, LIFT, SNAP, clamp, heightsOf, pathsOf, resample, resting, rubber, step as advance } from './window'
import type { Feel, Range, Tick } from './window'

const props = withDefaults(defineProps<{
  /** The series behind the window, one number per point, spread evenly from `min` to `max` */
  data: readonly number[]
  /** Window at the start when `v-model:value` is not used; the last quarter by default */
  defaultValue?: Range
  min?: number
  /** The last point of the data by default */
  max?: number
  /** Both ends snap to this step, counted from `min` */
  step?: number
  /** For Page Up, Page Down and Shift with an arrow; a tenth of the domain by default */
  largeStep?: number
  /** Narrowest window, as end minus start; one step by default */
  minSpan?: number
  /** Widest window, as end minus start; the whole domain by default */
  maxSpan?: number
  /** The start and end readouts and the spoken values */
  format?: (value: number) => string
  /** The middle readout, from end minus start. `null` hides it */
  formatSpan?: ((span: number) => string) | null
  /** Labels under the chart */
  ticks?: readonly Tick[]
  /** Names the group and its three sliders */
  label?: string
  /** Pulses a dot on the latest point */
  live?: boolean
  /** Any CSS colour for the frame and the line */
  accent?: string
  /** Height of the chart in px, from 64 to 240 */
  height?: number
  disabled?: boolean
}>(), {
  defaultValue: undefined,
  min: 0,
  max: undefined,
  step: 1,
  largeStep: undefined,
  minSpan: undefined,
  maxSpan: undefined,
  format: (v: number) => v.toLocaleString('en-US'),
  // A factory: Vue calls the default of a prop that may also be null
  formatSpan: () => (v: number) => v.toLocaleString('en-US'),
  ticks: () => [],
  label: 'Date range',
  live: false,
  accent: undefined,
  height: 112,
  disabled: false,
})
/** `[start, end]`, updated on every change. A new value from outside glides the window there */
const model = defineModel<Range>('value')
const emit = defineEmits<{
  /** The window has settled after a drag, a flick or a key */
  valueCommit: [value: Range]
}>()

type Part = 'start' | 'pan' | 'end'
const PARTS: Part[] = ['start', 'pan', 'end']
/** Width of an edge, which is also the room beside the chart */
const EDGE = 12
/** Give in px past a limit: of one edge, and of the whole window at the ends of the domain */
const EDGE_GIVE = 10
const PAN_GIVE = 18
/** How far a flick carries: its speed times this many seconds */
const CARRY = 0.2
/** A release counts as a flick when the finger moved in this many ms before it */
const RECENT = 100
/** Speed in px/s of the bump against a limit */
const NUDGE = 140

const root = useTemplateRef<HTMLElement>('root')
const plot = useTemplateRef<HTMLElement>('plot')
/** The muted chart, and the one in full colour that shows through the window */
const charts = useTemplateRef<HTMLElement[]>('charts')
const band = useTemplateRef<HTMLElement>('band')
const tint = useTemplateRef<HTMLElement>('tint')
const body = useTemplateRef<HTMLElement>('body')
const dot = useTemplateRef<HTMLElement>('dot')
const sides = useTemplateRef<HTMLElement[]>('sides')
const edges = useTemplateRef<HTMLElement[]>('edges')
const lines = useTemplateRef<SVGPathElement[]>('lines')
const areas = useTemplateRef<SVGPathElement[]>('areas')

const low = computed(() => props.min)
const high = computed(() => Math.max(low.value, props.max ?? low.value + props.data.length - 1))
const domain = computed(() => high.value - low.value || 1)
const by = computed(() => props.step > 0 ? props.step : 1)
const least = computed(() => clamp(props.minSpan ?? by.value, 0, domain.value))
const most = computed(() => clamp(props.maxSpan ?? domain.value, least.value, domain.value))
const large = computed(() => props.largeStep ?? Math.max(by.value, Math.round(domain.value / 10 / by.value) * by.value))

const snap = (v: number) => clamp(Number((low.value + Math.round((v - low.value) / by.value) * by.value).toPrecision(12)), low.value, high.value)
const own = ref<Range>(props.defaultValue ?? [snap(high.value - domain.value / 4), high.value])
const values = computed<Range>(() => model.value ?? own.value)
const frac = (v: number) => (v - low.value) / domain.value

/** What a part may move between; for the window its start */
function limits(part: Part, [start, end]: Range): Range {
  if (part === 'start') return [Math.max(low.value, end - most.value), end - least.value]
  if (part === 'end') return [start + least.value, Math.min(high.value, start + most.value)]
  return [low.value, high.value - (end - start)]
}

// Everything below is in fractions of the chart's width
const ends = [resting(frac(values.value[0])), resting(frac(values.value[1]))] as const
/** What both ends still have to catch up after a press beside the window */
const lags = [resting(0), resting(0)] as const
const lifts: Record<Part, ReturnType<typeof resting>> = { start: resting(0), pan: resting(0), end: resting(0) }
/** The value as the last gesture left it, ahead of the next render */
let latest = values.value
let feel: Feel = GLIDE
/** The value follows a window that coasts, and is committed once it lies still */
let coasting = false
let due = false
let width = 600

interface Drag { pointer: number, part: Part, grab: number, x: number, at: number, waiting: boolean, samples: { t: number, x: number }[] }
let drag: Drag | undefined
let reduce: MediaQueryList | undefined
const still = () => reduce?.matches ?? false

const awake = ref(false)
const mode = ref<'idle' | 'coast' | Part>('idle')
/** Focus came from a press: no ring until a key is used */
const pressed = ref(false)

let heights = heightsOf(props.data)
let change: { from: number[], to: number[], progress: ReturnType<typeof resting> } | undefined
const firstPaths = pathsOf(heights)
const dotAt = () => `calc(10px + (100% - 12px) * ${((heights.at(-1) ?? 100) / 100).toFixed(4)})`
const firstDot = { top: dotAt() }
const pct = (v: number) => `${(v * 100).toFixed(4)}%`
const cut = () => `inset(0 ${pct(1 - clamp(ends[1].at, 0, 1))} 0 ${pct(clamp(ends[0].at, 0, 1))})`
const bandAt = () => `translateX(${pct(ends[0].at)}) scaleX(${Math.max(0, ends[1].at - ends[0].at).toFixed(6)})`
// For the first render only; after that `paint` places everything
const first = { clip: cut(), band: bandAt(), ends: ends.map(e => `translateX(${pct(e.at)})`), body: { left: pct(ends[0].at), right: pct(1 - ends[1].at) } }

function paint() {
  // The lists are emptied before the last update of a window that goes away
  if (!charts.value?.[1] || !band.value || !body.value || !tint.value) return
  charts.value[1].style.clipPath = cut()
  band.value.style.transform = bandAt()
  sides.value!.forEach((el, i) => (el.style.transform = `translateX(${pct(ends[i]!.at)})`))
  body.value.style.left = pct(ends[0].at)
  body.value.style.right = pct(1 - ends[1].at)
  tint.value.style.opacity = String(Math.max(0, lifts.pan.at * 0.06))
  edges.value!.forEach((el, i) => {
    const stretch = 1 + (i ? lifts.end : lifts.start).at * 0.4 + lifts.pan.at * 0.12
    ;(el.firstElementChild as HTMLElement).style.transform = `scaleY(${stretch.toFixed(4)})`
  })
}
function paintChart() {
  const { line, area } = pathsOf(heights)
  lines.value?.forEach(el => el.setAttribute('d', line))
  areas.value?.forEach(el => el.setAttribute('d', area))
  paintDot()
}
function paintDot() {
  if (dot.value) dot.value.style.top = dotAt()
}
// A render may put the start styles back
onUpdated(() => {
  paint()
  paintDot()
})

useTicker(root, (elapsed) => {
  const ms = Math.min(elapsed, 64)
  const near = 0.02 / width
  let moving = false
  if (drag && !drag.waiting) {
    for (const lag of lags) if (lag.at) moving = advance(lag, SNAP, ms, near) || moving
    follow()
  }
  else {
    for (const e of ends) moving = advance(e, feel, ms, near) || moving
    if (coasting) setRange(rangeAt(ends[0].at))
    if (!moving) settled()
  }
  for (const part of PARTS) {
    lifts[part].goal = mode.value === part ? 1 : 0
    moving = advance(lifts[part], LIFT, ms, 0.001) || moving
  }
  if (change) {
    const going = advance(change.progress, GLIDE, ms, 0.0005)
    const { from, to, progress } = change
    heights = to.map((h, i) => from[i]! + (h - from[i]!) * progress.at)
    if (!going) change = undefined
    paintChart()
    moving = going || moving
  }
  paint()
  if (!moving) awake.value = false
}, { active: awake, fps: 120 })

/** The window lies still: say so once */
function settled() {
  if (coasting) {
    coasting = false
    mode.value = 'idle'
  }
  if (!due) return
  due = false
  emit('valueCommit', latest)
  // A parent may have kept its own value
  void nextTick(sync)
}

function glide(goals: readonly number[], how: Feel, speed?: number) {
  feel = how
  ends.forEach((e, i) => {
    e.goal = goals[i]!
    // No more speed than gives a soft bump against the end of the domain
    const enough = Math.abs(e.goal - e.at) * 17 + 450 / width
    if (speed !== undefined) e.speed = clamp(speed, -enough, enough)
    if (still()) Object.assign(e, resting(e.goal))
  })
  if (still()) {
    settled()
    for (const part of PARTS) Object.assign(lifts[part], resting(0))
    paint()
  }
  else awake.value = true
}

/** Follows a value from outside */
function sync() {
  if (drag && !drag.waiting) return
  const outside = values.value.some((v, i) => v !== latest[i])
  if (coasting && !outside) return
  if (outside) {
    latest = values.value
    coasting = due = false
    mode.value = 'idle'
  }
  const goals = latest.map(frac)
  if (ends.some((e, i) => Math.abs(e.goal - goals[i]!) > 1e-9)) glide(goals, GLIDE)
}
watch([values, low, high], sync)

function setRange(next: Range) {
  if (next[0] === latest[0] && next[1] === latest[1]) return
  latest = next
  own.value = next
  model.value = next
}
/** The window of the same length whose start is nearest to a place */
function rangeAt(at: number): Range {
  const span = latest[1] - latest[0]
  const [from, to] = limits('pan', latest)
  const start = clamp(snap(low.value + at * domain.value), from, to)
  return [start, Number((start + span).toPrecision(12))]
}

watch(() => props.data, (data) => {
  const to = heightsOf(data)
  if (still() || !root.value || !data.length) {
    heights = to
    change = undefined
    paintChart()
    return
  }
  change = { from: resample(heights, to.length), to, progress: { at: 0, speed: 0, goal: 1 } }
  awake.value = true
}, { flush: 'post' })

// Pointer
const place = (x: number) => (x - plot.value!.getBoundingClientRect().left - EDGE) / width

/** Puts what is held under the finger, with give past the limits */
function follow() {
  const d = drag!
  const raw = d.at - d.grab
  const give = (past: number, px: number) => still() ? 0 : rubber(past * width, px) / width
  if (d.part === 'pan') {
    const span = frac(latest[1]) - frac(latest[0])
    const to = clamp(raw, 0, 1 - span)
    ends[0].at = to + give(raw - to, PAN_GIVE)
    ends[1].at = ends[0].at + span + lags[1].at
    ends[0].at += lags[0].at
    setRange(rangeAt(ends[0].at))
  }
  else {
    const i = d.part === 'start' ? 0 : 1
    const [from, to] = limits(d.part, latest).map(frac) as Range
    const inside = clamp(raw, from, to)
    let at = inside + give(raw - inside, EDGE_GIVE)
    const past = at - clamp(at, 0, 1)
    if (past) at += give(past, PAN_GIVE) - past
    ends[i].at = at
    const v = clamp(snap(low.value + inside * domain.value), ...limits(d.part, latest))
    setRange(i ? [latest[0], v] : [v, latest[1]])
  }
}

function hold(d: Drag, outside: boolean) {
  d.waiting = false
  coasting = false
  mode.value = d.part
  const at = place(d.x)
  d.at = at
  for (const e of ends) e.speed = 0
  const span = frac(latest[1]) - frac(latest[0])
  // A press beside the window centres it on the finger; it catches up from where it is
  d.grab = outside ? span / 2 : at - ends[d.part === 'end' ? 1 : 0].at
  const start = outside ? clamp(at - d.grab, 0, 1 - span) : ends[0].at
  lags.forEach((lag, i) => Object.assign(lag, { at: still() ? 0 : ends[i]!.at - start - i * span, speed: 0 }))
  ;(d.part === 'pan' ? body.value : edges.value![d.part === 'end' ? 1 : 0])!.focus({ preventScroll: true })
  pressed.value = true
  follow()
  paint()
  if (!still()) awake.value = true
}

function down(e: PointerEvent) {
  if (props.disabled || e.button || !e.isPrimary || drag) return
  width = Math.max(1, plot.value!.getBoundingClientRect().width - EDGE * 2)
  const part = (e.target as HTMLElement).closest<HTMLElement>('[data-part]')?.dataset.part as Part | undefined
  plot.value!.setPointerCapture(e.pointerId)
  drag = { pointer: e.pointerId, part: part ?? 'pan', grab: 0, x: e.clientX, at: 0, waiting: true, samples: [{ t: e.timeStamp, x: e.clientX }] }
  // A finger beside the window may be about to scroll the page
  if (part || e.pointerType === 'mouse') hold(drag, !part)
}
function move(e: PointerEvent) {
  if (drag?.pointer !== e.pointerId) return
  const d = drag
  if (d.waiting) {
    if (Math.abs(e.clientX - d.x) < 4) return
    d.x = e.clientX
    hold(d, true)
  }
  d.x = e.clientX
  d.at = place(e.clientX)
  d.samples.push({ t: e.timeStamp, x: e.clientX })
  while (d.samples.length > 2 && e.timeStamp - d.samples[0]!.t > RECENT) d.samples.shift()
  follow()
  paint()
}
function up(e: PointerEvent) {
  if (drag?.pointer !== e.pointerId) return
  const d = drag
  const done = e.type === 'pointerup'
  if (d.waiting) {
    if (!done) {
      drag = undefined
      return
    }
    hold(d, true)
  }
  drag = undefined
  due = true
  if (d.part !== 'pan') {
    mode.value = 'idle'
    glide(latest.map(frac), SNAP)
    return
  }
  const target = d.at - d.grab
  const a = d.samples[0]!
  const b = d.samples.at(-1)!
  const speed = done && b.t - a.t > 8 && e.timeStamp - b.t < RECENT && target >= 0 && target <= 1 - frac(latest[1]) + frac(latest[0]) ? ((b.x - a.x) / (b.t - a.t)) * (1000 / width) : 0
  const next = rangeAt(still() ? target : target + speed * CARRY)
  mode.value = 'coast'
  coasting = true
  if (still()) setRange(next)
  glide(next.map(frac), GLIDE, speed + lags[0].speed)
}

// Keyboard
const KEYS: Record<string, [way: number, large?: boolean]> = {
  ArrowRight: [1], ArrowUp: [1], ArrowLeft: [-1], ArrowDown: [-1], PageUp: [1, true], PageDown: [-1, true], Home: [-Infinity], End: [Infinity],
}
function key(part: Part, e: KeyboardEvent) {
  pressed.value = false
  const press = KEYS[e.key]
  if (props.disabled || !press || e.altKey || e.ctrlKey || e.metaKey || (drag && !drag.waiting)) return
  e.preventDefault()
  const [way, far] = press
  // Keys go on from where a coasting window was heading
  if (coasting) {
    coasting = false
    mode.value = 'idle'
    setRange(ends.map(x => snap(low.value + x.goal * domain.value)) as Range)
  }
  const now = latest[part === 'end' ? 1 : 0]
  const [from, to] = limits(part, latest)
  const want = now + way * (far || e.shiftKey ? large.value : by.value)
  const next = clamp(Number.isFinite(want) ? snap(want) : want, from, to)
  if (next === now) return bump(part, Math.sign(way))
  const span = latest[1] - latest[0]
  setRange(part === 'start' ? [next, latest[1]] : part === 'end' ? [latest[0], next] : [next, Number((next + span).toPrecision(12))])
  due = true
  glide(latest.map(frac), GLIDE)
}
/** Pushes against a limit, so that a key without effect is still answered */
function bump(part: Part, way: number) {
  if (still()) return
  width = Math.max(1, plot.value!.getBoundingClientRect().width - EDGE * 2)
  feel = SNAP
  ends.forEach((e, i) => {
    if (part === 'pan' || part === (i ? 'end' : 'start')) e.speed = (way * NUDGE) / width
  })
  awake.value = true
}

onMounted(() => {
  reduce = matchMedia('(prefers-reduced-motion: reduce)')
})
onBeforeUnmount(() => {
  drag = undefined
})

const startText = computed(() => props.format(values.value[0]))
const endText = computed(() => props.format(values.value[1]))
const spanOf = computed(() => values.value[1] - values.value[0])
const jump = computed(() => mode.value !== 'idle')
const size = computed(() => clamp(props.height, 64, 240))
const slider = (part: Part) => {
  const [from, to] = limits(part, values.value)
  return {
    'role': 'slider',
    'data-part': part,
    'tabindex': props.disabled ? -1 : 0,
    'aria-orientation': 'horizontal' as const,
    'aria-label': `${props.label}, ${part === 'pan' ? 'window' : part}`,
    'aria-valuemin': from,
    'aria-valuemax': to,
    'aria-valuenow': values.value[part === 'end' ? 1 : 0],
    'aria-valuetext': part === 'pan' ? `${startText.value} to ${endText.value}` : part === 'start' ? startText.value : endText.value,
    'aria-disabled': props.disabled || undefined,
  }
}

defineExpose({ root })
</script>

<template>
  <div
    ref="root"
    class="arc-wr grid w-full min-w-0 gap-2 text-[13px]/[1.45] tracking-[-0.005em] text-highlighted select-none"
    :style="accent ? { '--arc-wr-accent': accent } : undefined"
    role="group"
    :aria-label="label"
    :data-mode="mode"
    :data-disabled="disabled || undefined"
    :data-pressed="pressed || undefined"
    @focusout="pressed = false"
  >
    <div class="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-3 whitespace-nowrap" aria-hidden="true">
      <RollingText class="justify-self-start font-medium" :text="startText" :value="values[0]" :jump="jump" />
      <RollingText v-if="formatSpan" class="text-muted" :text="formatSpan(spanOf)" :value="spanOf" :jump="jump" />
      <span v-else />
      <RollingText class="justify-self-end font-medium" :text="endText" :value="values[1]" :jump="jump" />
    </div>

    <div
      ref="plot"
      class="arc-wr-plot relative touch-pan-y"
      :style="{ height: `${size}px` }"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="up"
      @pointercancel="up"
      @lostpointercapture="up"
      @mousedown.prevent
    >
      <div class="absolute inset-y-0 right-3 left-3">
        <div v-for="lit in [false, true]" :key="String(lit)" ref="charts" class="absolute inset-0" :style="lit ? { clipPath: first.clip } : undefined" aria-hidden="true">
          <svg class="absolute inset-x-0 top-2.5 h-[calc(100%-12px)] w-full overflow-visible" :class="lit ? 'arc-wr-lit' : 'opacity-32'" viewBox="0 0 1000 100" preserveAspectRatio="none" focusable="false">
            <path ref="areas" class="arc-wr-area" :d="firstPaths.area" />
            <path ref="lines" class="arc-wr-line" vector-effect="non-scaling-stroke" :d="firstPaths.line" />
          </svg>
        </div>
        <span v-if="live && data.length" ref="dot" class="arc-wr-dot" :style="firstDot" aria-hidden="true" />
        <div ref="band" class="arc-wr-band absolute inset-0 origin-left" :style="{ transform: first.band }" aria-hidden="true">
          <span ref="tint" class="arc-wr-tint absolute inset-0 opacity-0" />
        </div>
        <div ref="body" class="arc-wr-body absolute inset-y-0" :style="first.body" v-bind="slider('pan')" @keydown="key('pan', $event)" />
        <!-- As wide as the chart, so a percentage places an edge without measuring -->
        <div v-for="(part, i) in (['start', 'end'] as const)" :key="part" ref="sides" class="pointer-events-none absolute inset-0" :style="{ transform: first.ends[i] }">
          <div ref="edges" class="arc-wr-edge pointer-events-auto absolute inset-y-0 grid w-3 place-items-center" v-bind="slider(part)" @keydown="key(part, $event)">
            <span class="arc-wr-grip h-4 w-[2.5px] rounded-full bg-white opacity-85" />
          </div>
        </div>
      </div>
    </div>

    <div v-if="ticks.length" class="relative h-4 text-xs/4 text-muted" aria-hidden="true">
      <span
        v-for="t in ticks"
        :key="t.value"
        class="absolute top-0 -translate-x-1/2 whitespace-nowrap"
        :style="{ left: `calc(12px + (100% - 24px) * ${frac(t.value).toFixed(5)})` }"
      >{{ t.label }}</span>
    </div>
  </div>
</template>

<style>
:where(.arc-wr) { --arc-wr-accent: var(--arc-accent); }

.arc-wr-plot { cursor: pointer; -webkit-tap-highlight-color: transparent; -webkit-touch-callout: none; }
.arc-wr-line { fill: none; stroke: var(--arc-wr-accent); stroke-width: 1.75; stroke-linejoin: round; stroke-linecap: round; }
.arc-wr-area { fill: var(--arc-wr-accent); fill-opacity: 0.1; }
.arc-wr-lit .arc-wr-area { fill-opacity: 0.14; }

.arc-wr-dot, .arc-wr-dot::after { position: absolute; width: 8px; height: 8px; border-radius: 50%; background: var(--arc-wr-accent); }
.arc-wr-dot { left: 100%; margin: -4px 0 0 -4px; }
.arc-wr-dot::after { content: ''; inset: 0; animation: arc-wr-pulse 2.4s infinite; }
@keyframes arc-wr-pulse {
  0% { opacity: 0.4; transform: scale(1); animation-timing-function: var(--arc-ease-standard); }
  70%, 100% { opacity: 0; transform: scale(3.2); }
}

.arc-wr-band { border-block: 2px solid var(--arc-wr-accent); }
.arc-wr-tint { background: var(--arc-wr-accent); }
.arc-wr-body { cursor: grab; }
.arc-wr-edge { background: var(--arc-wr-accent); cursor: ew-resize; }
.arc-wr-edge[data-part='start'] { left: -12px; border-radius: 9px 0 0 9px; }
.arc-wr-edge[data-part='end'] { left: 0; border-radius: 0 9px 9px 0; }
/* The hit area reaches outward, away from the window */
.arc-wr-edge::after { content: ''; position: absolute; inset: 0 -2px 0 -14px; }
.arc-wr-edge[data-part='end']::after { inset: 0 -14px 0 -2px; }
.arc-wr-edge:is(:hover, :focus-visible) .arc-wr-grip, .arc-wr:not([data-mode='idle']) .arc-wr-grip { opacity: 1; }

.arc-wr :focus { outline: none; }
.arc-wr:not([data-pressed]) .arc-wr-edge:focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); outline-offset: 2px; }
/* Around the whole frame, edges included */
.arc-wr-body::after { content: ''; position: absolute; inset: 0 -12px; border-radius: 9px; pointer-events: none; }
.arc-wr:not([data-pressed]) .arc-wr-body:focus-visible::after { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); outline-offset: 2px; }

.arc-wr:is([data-mode='pan'], [data-mode='coast']) :is(.arc-wr-plot, .arc-wr-body) { cursor: grabbing; }
.arc-wr:is([data-mode='start'], [data-mode='end']) :is(.arc-wr-plot, .arc-wr-body) { cursor: ew-resize; }
.arc-wr[data-disabled] { opacity: 0.5; }
.arc-wr[data-disabled] :is(.arc-wr-plot, .arc-wr-body, .arc-wr-edge) { cursor: not-allowed; }
@media (prefers-reduced-motion: reduce) {
  .arc-wr-dot::after { display: none; }
}
</style>

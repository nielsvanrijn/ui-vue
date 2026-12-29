<script lang="ts">
import type { SwitchRange } from '../cache-flow/RangeSwitch.vue'
import type { CallOutcome } from './lens'

export type { CallOutcome, ToolCall, ToolCallNote, ToolCallWindow } from './lens'
export type ToolCallRange = SwitchRange

const CHART_H = 196
/** One call's bar */
const BAR = 8
const OUTCOMES: { id: CallOutcome, label: string, icon: string }[] = [
  { id: 'ok', label: 'OK', icon: 'i-hugeicons-checkmark-circle-02' },
  { id: 'slow', label: 'Slow', icon: 'i-hugeicons-clock-01' },
  { id: 'error', label: 'Error', icon: 'i-hugeicons-alert-circle' },
  { id: 'denied', label: 'Denied', icon: 'i-hugeicons-cancel-circle' },
]
const HINT = 'Drag across the chart to mark a window – I\'ll explain what happened'
/** How long the calls take to come in, a window to open, the agent to read, and a letter to be written, in ms */
const ARRIVE = 900
const OPEN = 520
const READ = 620
const LETTER = 17
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import PixelMark from '../_shared/PixelMark.vue'
import { rolledPattern } from '../_shared/pixel-patterns'
import RangeSwitch, { DEFAULT_RANGES, firstRange } from '../cache-flow/RangeSwitch.vue'
import RollingText from '../cache-flow/RollingText.vue'
import { latencyTicks, momentFormat, quantile, said, snapOf, split, tickLabel, timeTicks, usual } from './lens'
import type { ToolCall, ToolCallNote, ToolCallWindow } from './lens'

export interface ToolCallLensProps {
  /** Every call: when it ran, how long it took, how it ended */
  calls: ToolCall[]
  /** From how many ms a call without an outcome counts as slow */
  slowAfter?: number
  title?: string
  /** Whose calls they are */
  subtitle?: string
  /** The agent's id – its pixel mark sits next to the title and to what it writes */
  agent?: string
  /** The period shown – the first and last call when left out */
  start?: number
  end?: number
  /** The p95 of the period before, in ms */
  previousP95?: number
  /** What the agent knows about stretches of time – said when a window covers most of one */
  notes?: ToolCallNote[]
  /** Say it yourself; return nothing to fall back on the notes */
  explain?: (w: ToolCallWindow) => string | null | undefined
  /** A window that opens by itself once, after the calls have come in */
  intro?: { from: number, to: number }
  ranges?: ToolCallRange[]
  /** Controlled, for v-model:range */
  range?: string
  defaultRange?: string
  /** Zone of the times shown – the viewer's by default */
  timeZone?: string
}

const props = withDefaults(defineProps<ToolCallLensProps>(), {
  slowAfter: 500,
  title: 'Tool calls',
  subtitle: undefined,
  agent: undefined,
  start: undefined,
  end: undefined,
  previousP95: undefined,
  notes: () => [],
  explain: undefined,
  intro: undefined,
  ranges: () => DEFAULT_RANGES,
  range: undefined,
  defaultRange: undefined,
  timeZone: undefined,
})
const emit = defineEmits<{ 'update:range': [id: string] }>()

const uid = useId()
const rangeState = ref(props.defaultRange ?? firstRange(props.ranges))
const range = computed(() => props.range ?? rangeState.value)
function setRange(id: string) {
  rangeState.value = id
  emit('update:range', id)
}
const period = computed(() => props.ranges.find(r => r.id === range.value))

// ---- Calls ---------------------------------------------------------------
type Call = ToolCall & { outcome: CallOutcome }
const known = computed(() => props.calls.filter(c => Number.isFinite(c.t) && Number.isFinite(c.ms) && c.ms >= 0))
const span = computed(() => {
  let a = props.start ?? Infinity
  let b = props.end ?? -Infinity
  if (props.start === undefined || props.end === undefined) {
    for (const c of known.value) {
      if (props.start === undefined && c.t < a) a = c.t
      if (props.end === undefined && c.t > b) b = c.t
    }
  }
  if (!Number.isFinite(a) || !Number.isFinite(b)) return { from: 0, to: 1, size: 1 }
  return { from: a, to: Math.max(b, a + 1), size: Math.max(b - a, 1) }
})
const calls = computed<Call[]>(() => known.value
  .filter(c => c.t >= span.value.from && c.t <= span.value.to)
  .map(c => ({ ...c, outcome: c.outcome ?? (c.ms >= props.slowAfter ? 'slow' : 'ok') })))

/** Only one result shown, or all of them */
const only = ref<CallOutcome | null>(null)
const kept = computed(() => (only.value ? calls.value.filter(c => c.outcome === only.value) : calls.value))

// ---- Window --------------------------------------------------------------
interface Win { from: number, to: number }
const win = ref<Win | null>(null)
const inWin = (c: ToolCall, w: Win) => c.t >= w.from && c.t <= w.to
const inside = computed(() => (win.value ? kept.value.filter(c => inWin(c, win.value!)) : kept.value))
const counts = computed(() => {
  const n: Record<CallOutcome, number> = { ok: 0, slow: 0, error: 0, denied: 0 }
  for (const c of calls.value) if (!win.value || inWin(c, win.value)) n[c.outcome]++
  return n
})
const tags = computed(() => OUTCOMES.filter(o => o.id !== 'denied' || only.value === 'denied' || calls.value.some(c => c.outcome === 'denied')))

const p95 = computed(() => quantile(inside.value.map(c => c.ms), 0.95))
const p50 = computed(() => quantile(inside.value.map(c => c.ms), 0.5))
const errors = computed(() => inside.value.reduce((n, c) => n + (c.outcome === 'error' ? 1 : 0), 0))
const usualP95 = computed(() => (win.value ? usual(kept.value, span.value.from, span.value.to, win.value) : undefined))

const change = computed(() => {
  const against = win.value ? usualP95.value : props.previousP95
  if (!against || !inside.value.length) return null
  const pct = Math.round((p95.value / against - 1) * 100)
  const n = Math.abs(pct)
  if (win.value) {
    if (n < 10) return { tone: 'same', dir: 0, text: 'As usual' }
    return { tone: pct > 0 ? 'bad' : 'good', dir: Math.sign(pct), text: `${n}% ${pct > 0 ? 'slower' : 'faster'}` }
  }
  return { tone: n < 15 ? 'same' : pct > 0 ? 'bad' : 'good', dir: Math.sign(pct), text: `${n}% vs prior ${period.value?.label ?? 'period'}` }
})

// Times in the viewer's zone are only known in the browser; the server render uses UTC
const mounted = ref(false)
const zone = computed(() => props.timeZone ?? (mounted.value ? undefined : 'UTC'))
const moment = computed(() => momentFormat(span.value.size, zone.value))
const winText = computed(() => (win.value ? `${moment.value(win.value.from)} to ${moment.value(win.value.to)}` : ''))

const none = { value: '–', unit: '' }
const big = computed(() => (inside.value.length ? split(p95.value) : none))
const half = computed(() => (inside.value.length ? split(p50.value) : none))
const errorShare = computed(() => `${(inside.value.length ? (errors.value / inside.value.length) * 100 : 0).toFixed(1)}%`)
const sentence = computed(() => `${kept.value.length} tool calls, p95 ${said(quantile(kept.value.map(c => c.ms), 0.95))}, ${kept.value.filter(c => c.outcome === 'error').length} errors. Drag across the chart, or press Enter, to mark a window.`)

// ---- Scales --------------------------------------------------------------
const plot = ref<HTMLElement>()
const canvas = ref<HTMLCanvasElement>()
const width = ref(652)
// Server and browser round the last digits of a logarithm differently
const round = (n: number) => Math.round(n * 100) / 100
const x = (t: number) => ((t - span.value.from) / span.value.size) * width.value
const domain = computed(() => {
  let lo = Infinity
  let hi = 0
  for (const c of calls.value) {
    const ms = Math.max(1, c.ms)
    if (ms < lo) lo = ms
    if (ms > hi) hi = ms
  }
  if (!hi) return { lo: 12, hi: 1800 }
  lo /= 1.25
  hi *= 1.5
  // A few calls of the same length still get a scale
  const spread = Math.sqrt(16 / Math.min(16, hi / lo))
  return { lo: lo / spread, hi: hi * spread }
})
const y = (ms: number) => (Math.log(domain.value.hi / Math.max(1, ms)) / Math.log(domain.value.hi / domain.value.lo)) * CHART_H
const yTicks = computed(() => latencyTicks(domain.value.lo, domain.value.hi, CHART_H).map(ms => ({ ms, y: round(y(ms)), text: tickLabel(ms) })))

const pill = ref<HTMLElement>()
const pillW = ref(156)
const pillX = computed(() => {
  if (!win.value) return 0
  const mid = (x(win.value.from) + x(win.value.to)) / 2
  return Math.max(0, Math.min(width.value - pillW.value, mid - pillW.value / 2))
})
const xTicks = computed(() => timeTicks(span.value.from, span.value.to, width.value, zone.value).map((k) => {
  const at = round(x(k.t))
  return { ...k, x: at, hidden: !!win.value && at + 18 > pillX.value && at - 18 < pillX.value + pillW.value }
}))
watch(winText, () => nextTick(() => { if (pill.value) pillW.value = pill.value.offsetWidth }))

// ---- Canvas --------------------------------------------------------------
let inks: Record<string, string> = {}
function readInks() {
  if (!plot.value) return
  const s = getComputedStyle(plot.value)
  inks = {}
  for (const k of ['grid', 'ok', 'slow', 'error', 'denied', 'ok-off', 'slow-off', 'error-off', 'denied-off']) inks[k] = s.getPropertyValue(`--tcl-${k}`).trim()
}
/** How far the calls have come in, 0–1 */
let arrived = 0
function paint() {
  const c = canvas.value
  const g = c?.getContext('2d')
  if (!c || !g) return
  const dpr = Math.min(3, window.devicePixelRatio || 1)
  const w = Math.round(width.value * dpr)
  if (c.width !== w || c.height !== CHART_H * dpr) { c.width = w; c.height = CHART_H * dpr }
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, width.value, CHART_H)
  g.fillStyle = inks.grid!
  for (const t of yTicks.value) g.fillRect(0, Math.round(t.y), width.value, 1)

  const pitch = width.value < 420 ? 3 : 4
  const cols = Math.max(1, Math.floor(width.value / pitch))
  const step = width.value / cols
  const front = arrived * (cols + 14)
  // One result after the other, so what went wrong lies on top
  for (const o of OUTCOMES) {
    for (const off of win.value ? [true, false] : [false]) {
      g.fillStyle = inks[off ? `${o.id}-off` : o.id]!
      for (const k of kept.value) {
        if (k.outcome !== o.id || (win.value && inWin(k, win.value) === off)) continue
        const col = Math.min(cols - 1, Math.floor(((k.t - span.value.from) / span.value.size) * cols))
        const a = arrived >= 1 ? 1 : Math.min(1, (front - col) / 14)
        if (a <= 0) continue
        g.globalAlpha = a
        g.fillRect(Math.round(col * step * dpr) / dpr, Math.round(y(k.ms) - BAR / 2), pitch - 1, BAR)
      }
      g.globalAlpha = 1
    }
  }
}
let painting = 0
function repaint() {
  if (!painting && mounted.value) painting = requestAnimationFrame(() => { painting = 0; paint() })
}

let motion: MediaQueryList | undefined
let arriving = 0
function arrive(then?: () => void) {
  cancelAnimationFrame(arriving)
  arriving = 0
  if (motion?.matches) {
    arrived = 1
    repaint()
    then?.()
    return
  }
  arrived = 0
  let from = 0
  const step = (now: number) => {
    from ||= now
    arrived = Math.min(1, (now - from) / ARRIVE)
    paint()
    if (arrived < 1) arriving = requestAnimationFrame(step)
    else { arriving = 0; then?.() }
  }
  arriving = requestAnimationFrame(step)
}

// ---- What the agent says --------------------------------------------------
const phase = ref<'idle' | 'reading' | 'writing' | 'done'>('idle')
const written = ref('')
const answer = ref('')
const announced = ref('')
let reader: ReturnType<typeof setTimeout> | undefined
let writer: ReturnType<typeof setInterval> | undefined
function hush() {
  clearTimeout(reader)
  clearInterval(writer)
}
function compose(w: Win) {
  const list = calls.value.filter(c => inWin(c, w))
  const ms = list.map(c => c.ms)
  const about: ToolCallWindow = {
    from: w.from,
    to: w.to,
    calls: list,
    p50: quantile(ms, 0.5),
    p95: quantile(ms, 0.95),
    usualP95: usual(calls.value, span.value.from, span.value.to, w),
    errors: list.filter(c => c.outcome === 'error').length,
  }
  const own = props.explain?.(about)
  if (own) return own
  const covered = props.notes
    .map(n => ({ n, part: (Math.min(n.to, w.to) - Math.max(n.from, w.from)) / Math.max(1, n.to - n.from) }))
    .filter(k => k.part > 0.5)
    .sort((a, b) => b.part - a.part)[0]
  if (covered) return covered.n.text
  const many = `${list.length} call${list.length === 1 ? '' : 's'}`
  if (!list.length) return 'No calls in this window'
  if (about.usualP95 === undefined) return `${many}, p95 ${said(about.p95)}`
  const r = about.p95 / about.usualP95
  const failed = about.errors ? `, ${about.errors} error${about.errors === 1 ? '' : 's'}` : ''
  if (r >= 1.1) return `Slower than usual – ${many}, p95 ${said(about.p95)} against ${said(about.usualP95)}${failed}`
  if (r <= 0.9) return `Faster than usual – ${many}, p95 ${said(about.p95)} against ${said(about.usualP95)}${failed}`
  return `Nothing unusual – ${many}, p95 ${said(about.p95)}, close to the usual ${said(about.usualP95)}`
}
function read() {
  hush()
  if (win.value) phase.value = 'reading'
}
/** The window rests: read it, then write the line */
function tell() {
  hush()
  const w = win.value
  if (!w) return
  phase.value = 'reading'
  reader = setTimeout(() => {
    answer.value = compose(w)
    if (motion?.matches) {
      written.value = answer.value
      phase.value = 'done'
      announced.value = answer.value
      return
    }
    const letters = [...answer.value]
    let n = 0
    written.value = ''
    phase.value = 'writing'
    writer = setInterval(() => {
      written.value = letters.slice(0, ++n).join('')
      if (n < letters.length) return
      clearInterval(writer)
      phase.value = 'done'
      announced.value = answer.value
    }, LETTER)
  }, motion?.matches ? 0 : READ)
}
function clear() {
  hush()
  win.value = null
  phase.value = 'idle'
  announced.value = ''
}

// ---- Marking a window ------------------------------------------------------
const grid = computed(() => snapOf(span.value.size))
const clampT = (t: number) => Math.min(span.value.to, Math.max(span.value.from, t))
const snap = (t: number) => clampT(Math.round(t / grid.value) * grid.value)
const chart = ref<HTMLElement>()
const dragging = ref<'new' | 'from' | 'to' | 'move' | null>(null)
let grip = { id: -1, px: 0, t: 0, from: 0, to: 0, moved: false }

const timeAt = (e: PointerEvent) => {
  const r = plot.value!.getBoundingClientRect()
  return clampT(span.value.from + ((e.clientX - r.left) / r.width) * span.value.size)
}
function onDown(e: PointerEvent) {
  if (e.button !== 0 || !plot.value || grip.id !== -1) return
  stopIntro()
  const edge = (e.target as Element).closest<HTMLElement>('[data-edge]')?.dataset.edge as 'from' | 'to' | undefined
  const t = timeAt(e)
  const w = win.value
  dragging.value = edge ?? (w && inWin({ t, ms: 0 }, w) ? 'move' : 'new')
  grip = { id: e.pointerId, px: e.clientX, t, from: w?.from ?? t, to: w?.to ?? t, moved: false }
  chart.value?.setPointerCapture(e.pointerId)
}
function onDrag(e: PointerEvent) {
  if (e.pointerId !== grip.id || !dragging.value) return
  if (!grip.moved && Math.abs(e.clientX - grip.px) < 4) return
  grip.moved = true
  const t = timeAt(e)
  let next: Win
  if (dragging.value === 'move') {
    const len = grip.to - grip.from
    const from = Math.min(span.value.to - len, Math.max(span.value.from, snap(grip.from + t - grip.t)))
    next = { from, to: from + len }
  }
  else {
    const fixed = dragging.value === 'from' ? grip.to : dragging.value === 'to' ? grip.from : snap(grip.t)
    const other = snap(t)
    next = { from: Math.min(fixed, other), to: Math.max(fixed, other) }
    if (next.to - next.from < grid.value) return
  }
  if (next.from === win.value?.from && next.to === win.value.to) return
  win.value = next
  read()
}
function onUp(e: PointerEvent) {
  if (e.pointerId !== grip.id) return
  const { moved } = grip
  const was = dragging.value
  grip.id = -1
  dragging.value = null
  if (moved) tell()
  // A click beside the window puts it away
  else if (was === 'new' && e.type === 'pointerup') clear()
}

const edgeFrom = ref<HTMLElement>()
const edgeTo = ref<HTMLElement>()
function onChartKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && win.value) {
    e.preventDefault()
    stopIntro()
    clear()
    chart.value?.focus()
  }
  if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return
  e.preventDefault()
  stopIntro()
  if (!win.value) {
    const mid = span.value.from + span.value.size / 2
    win.value = { from: snap(mid - span.value.size / 12), to: snap(mid + span.value.size / 12) }
    tell()
  }
  nextTick(() => edgeFrom.value?.focus())
}
function onEdgeKey(e: KeyboardEvent, edge: 'from' | 'to') {
  const w = win.value
  if (!w) return
  const by = grid.value * (e.shiftKey ? 6 : 1)
  const min = edge === 'from' ? span.value.from : w.from + grid.value
  const max = edge === 'from' ? w.to - grid.value : span.value.to
  const to = { ArrowLeft: w[edge] - by, ArrowDown: w[edge] - by, ArrowRight: w[edge] + by, ArrowUp: w[edge] + by, Home: min, End: max }[e.key]
  if (to === undefined) return
  e.preventDefault()
  stopIntro()
  const at = Math.min(max, Math.max(min, e.key === 'Home' || e.key === 'End' ? to : snap(to)))
  if (at === w[edge]) return
  win.value = { ...w, [edge]: at }
  tell()
}
const edges = computed(() => (win.value
  ? ([
      { id: 'from' as const, label: 'Start of the window', t: win.value.from, min: span.value.from, max: win.value.to },
      { id: 'to' as const, label: 'End of the window', t: win.value.to, min: win.value.from, max: span.value.to },
    ])
  : []))

// ---- Intro -----------------------------------------------------------------
let opening = 0
let shownIntro = false
function stopIntro() {
  shownIntro = true
  cancelAnimationFrame(opening)
  opening = 0
}
function openIntro() {
  const w = props.intro
  if (shownIntro || !w || win.value || w.to <= w.from) return
  shownIntro = true
  if (motion?.matches) {
    win.value = { from: clampT(w.from), to: clampT(w.to) }
    tell()
    return
  }
  const mid = (w.from + w.to) / 2
  let from = 0
  const step = (now: number) => {
    from ||= now
    const p = Math.min(1, (now - from) / OPEN)
    const e = 1 - (1 - p) ** 3
    win.value = { from: clampT(mid + (w.from - mid) * e), to: clampT(mid + (w.to - mid) * e) }
    phase.value = 'reading'
    if (p < 1) opening = requestAnimationFrame(step)
    else { opening = 0; tell() }
  }
  opening = requestAnimationFrame(step)
}

// ---- Life ------------------------------------------------------------------
let ro: ResizeObserver | undefined
let mo: MutationObserver | undefined
onMounted(() => {
  motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  mounted.value = true
  readInks()
  if (plot.value) {
    width.value = plot.value.clientWidth || width.value
    ro = new ResizeObserver(([e]) => {
      if (e && e.contentRect.width > 0) width.value = e.contentRect.width
    })
    ro.observe(plot.value)
  }
  mo = new MutationObserver(() => { readInks(); repaint() })
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] })
  arrive(openIntro)
})
watch([kept, win, width, domain], repaint)
// Another period: its calls come in anew, and a window from the old one makes no sense
watch(() => [span.value.from, span.value.to], () => {
  if (win.value && (win.value.from < span.value.from || win.value.to > span.value.to)) clear()
})
watch(range, () => {
  stopIntro()
  clear()
  only.value = null
  if (mounted.value) arrive()
})
onBeforeUnmount(() => {
  hush()
  for (const id of [painting, arriving, opening]) cancelAnimationFrame(id)
  ro?.disconnect()
  mo?.disconnect()
})

const line = computed(() => {
  if (phase.value === 'reading') return `Reading ${inside.value.length} call${inside.value.length === 1 ? '' : 's'}…`
  return phase.value === 'idle' ? HINT : written.value
})
</script>

<template>
  <section class="tcl w-full min-w-0 rounded-[12px] p-4" :aria-labelledby="`${uid}-t`">
    <header class="flex h-6 items-center gap-2">
      <PixelMark v-if="agent" class="tcl-mark" :cells="rolledPattern(agent)" :size="16" />
      <h3 :id="`${uid}-t`" class="tcl-strong m-0 min-w-0 truncate text-[13px] leading-5 font-medium">
        {{ title }}
      </h3>
      <span v-if="subtitle" class="tcl-sub tcl-muted flex min-w-0 items-center gap-2 text-xs leading-5"><i class="tcl-rule h-3 w-px shrink-0" /><span class="truncate">{{ subtitle }}</span></span>
      <RangeSwitch v-if="ranges.length" class="ms-auto" :ranges="ranges" :model-value="range" @update:model-value="setRange" />
    </header>

    <p class="tcl-big m-0 mt-3.5 flex h-[30px] items-baseline text-[22px] leading-[30px] font-medium tracking-[-0.02em]">
      <span class="sr-only">{{ big.value }} {{ big.unit }}</span>
      <span class="flex items-baseline" dir="ltr" aria-hidden="true"><RollingText :text="big.value" /><span class="tcl-muted ms-0.5 text-xs leading-[30px] tracking-normal">{{ big.unit }}</span></span>
      <span v-if="change" class="tcl-change relative -top-0.5 ms-2 inline-flex h-5 items-center gap-0.5 rounded-[5px] pe-1.5 text-xs leading-5 tracking-normal whitespace-nowrap" :class="change.dir ? 'ps-1' : 'ps-1.5'" :data-tone="change.tone">
        <UIcon v-if="change.dir" name="i-hugeicons-arrow-up-right-01" class="size-3 shrink-0" :class="{ 'rotate-90': change.dir < 0 }" />
        <span v-if="change.dir && !win" class="sr-only">{{ change.dir > 0 ? 'up' : 'down' }}</span><bdi>{{ change.text }}</bdi>
      </span>
    </p>
    <p class="tcl-muted m-0 mt-1 truncate text-xs leading-4 tabular-nums">
      p95<template v-if="win">, {{ winText }}</template><template v-else-if="period">, {{ period.long ?? period.label }}</template>
    </p>

    <div
      ref="chart"
      class="tcl-chart relative mt-4 select-none"
      dir="ltr"
      role="group"
      tabindex="0"
      :aria-label="sentence"
      :data-drag="dragging ?? undefined"
      @pointerdown="onDown"
      @pointermove="onDrag"
      @pointerup="onUp"
      @pointercancel="onUp"
      @keydown="onChartKey"
    >
      <span v-for="t in yTicks" :key="t.ms" class="tcl-y tcl-faint" :style="{ top: `${t.y}px` }" aria-hidden="true">{{ t.text }}</span>
      <div ref="plot" class="tcl-plot relative" :style="{ height: `${CHART_H}px` }">
        <canvas ref="canvas" class="absolute inset-0 size-full" aria-hidden="true" />
        <template v-if="win">
          <div class="tcl-win absolute inset-y-0" :style="{ left: `${x(win.from)}px`, width: `${x(win.to) - x(win.from)}px` }" />
          <span
            v-for="e in edges"
            :key="e.id"
            :ref="el => (e.id === 'from' ? (edgeFrom = el as HTMLElement) : (edgeTo = el as HTMLElement))"
            class="tcl-edge absolute inset-y-0"
            role="slider"
            tabindex="0"
            aria-orientation="horizontal"
            :data-edge="e.id"
            :aria-label="e.label"
            :aria-valuemin="e.min"
            :aria-valuemax="e.max"
            :aria-valuenow="e.t"
            :aria-valuetext="moment(e.t)"
            :style="{ left: `${x(e.t)}px` }"
            @keydown="onEdgeKey($event, e.id)"
          ><i class="tcl-grip" /></span>
        </template>
      </div>
      <div class="tcl-axis relative mt-1.5 h-6">
        <span v-for="t in xTicks" :key="t.t" class="tcl-muted absolute top-0.5 text-[11px] leading-5 whitespace-nowrap" :class="{ invisible: t.hidden }" :style="{ left: `${t.x}px` }" aria-hidden="true">{{ t.text }}</span>
        <div v-if="win" ref="pill" class="tcl-pill absolute top-0 flex h-6 items-center gap-1.5 rounded-[7px] ps-[9px] pe-1.5 text-xs leading-6 font-medium whitespace-nowrap tabular-nums" :style="{ left: `${pillX}px` }">
          {{ winText }}
          <button type="button" class="tcl-x relative grid size-3 place-items-center" aria-label="Clear the window" @pointerdown.stop="stopIntro" @click="clear(); chart?.focus({ preventScroll: true })" @keydown.enter.stop @keydown.space.stop>
            <UIcon name="i-hugeicons-cancel-01" class="size-3" />
          </button>
        </div>
      </div>
    </div>

    <div class="tcl-note tcl-raised mt-4 flex gap-2.5 rounded-[8px] px-3 py-2" :title="phase === 'done' ? answer : undefined">
      <PixelMark v-if="agent" class="tcl-mark mt-px" :cells="rolledPattern(agent)" :size="16" :twinkle="phase === 'reading' || phase === 'writing'" twinkle-all :off-opacity="0.35" />
      <p class="tcl-line m-0 min-w-0 flex-1 text-[13px] leading-[18px] rtl:text-right" :class="phase === 'idle' || phase === 'reading' ? 'tcl-muted' : 'tcl-strong'" :aria-hidden="phase !== 'idle' || undefined" dir="auto">
        {{ line }}
      </p>
      <span class="sr-only" aria-live="polite">{{ announced }}</span>
    </div>

    <div class="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Results">
      <button
        v-for="o in tags"
        :key="o.id"
        type="button"
        class="tcl-tag flex h-[26px] items-center gap-[5px] rounded-[6px] ps-[7px] pe-2 text-xs leading-5 font-medium"
        :data-o="o.id"
        :data-dim="(only && only !== o.id) || undefined"
        :aria-pressed="only === o.id"
        @click="only = only === o.id ? null : o.id"
      >
        <UIcon :name="o.icon" class="size-3.5 shrink-0" />{{ o.label }}
        <span class="sr-only">, {{ counts[o.id] }} calls</span>
        <RollingText class="tcl-n font-normal" :text="String(counts[o.id])" />
      </button>
    </div>

    <dl class="tcl-stats m-0 mt-3 grid grid-cols-3 gap-1.5">
      <div class="tcl-raised tcl-stat min-w-0 rounded-[8px] px-3 py-2">
        <dt class="tcl-muted flex items-center gap-1.5 text-[11px] leading-4">
          <UIcon name="i-hugeicons-arrow-data-transfer-horizontal" class="size-[13px] shrink-0" />Calls
        </dt>
        <dd class="tcl-strong m-0 mt-0.5 flex text-[15px] leading-[22px] font-medium">
          <span class="sr-only">{{ inside.length }}</span><RollingText :text="String(inside.length)" />
        </dd>
      </div>
      <div class="tcl-raised tcl-stat min-w-0 rounded-[8px] px-3 py-2">
        <dt class="tcl-muted flex items-center gap-1.5 text-[11px] leading-4">
          <UIcon name="i-hugeicons-clock-01" class="size-[13px] shrink-0" />p50
        </dt>
        <dd class="tcl-strong m-0 mt-0.5 flex text-[15px] leading-[22px] font-medium">
          <span class="sr-only">{{ half.value }} {{ half.unit }}</span>
          <span class="flex items-baseline" dir="ltr" aria-hidden="true"><RollingText :text="half.value" /><span class="tcl-muted ms-1 text-xs leading-[22px] font-normal">{{ half.unit }}</span></span>
        </dd>
      </div>
      <div class="tcl-raised tcl-stat min-w-0 rounded-[8px] px-3 py-2">
        <dt class="tcl-muted flex items-center gap-1.5 text-[11px] leading-4">
          <UIcon name="i-hugeicons-alert-circle" class="size-[13px] shrink-0" />Errors
        </dt>
        <dd class="tcl-strong m-0 mt-0.5 flex text-[15px] leading-[22px] font-medium">
          <span class="sr-only">{{ errors }}, {{ errorShare }}</span>
          <span class="flex items-baseline" dir="ltr" aria-hidden="true"><RollingText :text="String(errors)" /><RollingText class="tcl-muted ms-1 text-xs leading-[22px] font-normal" :text="errorShare" /></span>
        </dd>
      </div>
    </dl>
  </section>
</template>

<style>
.tcl {
  --tcl-card: #fff;
  --tcl-strong: rgb(0 0 0 / 0.88);
  --tcl-text: rgb(0 0 0 / 0.61);
  --tcl-muted: rgb(0 0 0 / 0.45);
  --tcl-faint: rgb(0 0 0 / 0.36);
  --tcl-wash: rgb(0 0 0 / 0.05);
  --tcl-agent: rgb(0 96 226 / 0.78);
  --tcl-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --tcl-inset: inset 0 0 0 1px rgb(0 0 0 / 0.035), 0 1px 1px rgb(0 0 0 / 0.035);
  --tcl-bad: #c4314b;
  --tcl-bad-wash: rgb(229 72 77 / 0.11);
  --tcl-good: #17803f;
  --tcl-edge: #0070e6;
  --tcl-shade: rgb(1 144 254 / 0.07);
  --tcl-grip: #fff;
  --tcl-grip-ring: 0 0 0 0.5px rgb(0 0 0 / 0.16), 0 1px 2px rgb(0 0 0 / 0.12), 0 3px 8px rgb(0 0 0 / 0.14);
  --tcl-grid: rgb(0 0 0 / 0.05);
  --tcl-ok: #ee93bb;
  --tcl-slow: #de3f8e;
  --tcl-error: #8c1450;
  --tcl-denied: #7c3fd1;
  --tcl-ok-off: #f9d8e7;
  --tcl-slow-off: #f3bcd6;
  --tcl-error-off: #dcb1c5;
  --tcl-denied-off: #d8c5f1;
  --tcl-t-ok: #b0587f;
  --tcl-t-slow: #c42775;
  --tcl-t-error: #8c1450;
  --tcl-t-denied: #6a35b5;
  container-type: inline-size;
  color: var(--tcl-text);
  background: var(--tcl-card);
  box-shadow: var(--tcl-ring);
}
.dark .tcl {
  --tcl-card: #1c1c1e;
  --tcl-strong: rgb(255 255 255 / 0.9);
  --tcl-text: rgb(255 255 255 / 0.62);
  --tcl-muted: rgb(255 255 255 / 0.46);
  --tcl-faint: rgb(255 255 255 / 0.36);
  --tcl-wash: rgb(255 255 255 / 0.07);
  --tcl-agent: rgb(77 141 255 / 0.85);
  --tcl-ring: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --tcl-inset: inset 0 0 0 1px rgb(255 255 255 / 0.07), 0 1px 1px rgb(0 0 0 / 0.3);
  --tcl-bad: #ff8a8f;
  --tcl-bad-wash: rgb(255 99 105 / 0.11);
  --tcl-good: #6ee7a0;
  --tcl-edge: #4fa0ff;
  --tcl-shade: rgb(79 176 254 / 0.1);
  --tcl-grip: #f2f2f4;
  --tcl-grip-ring: 0 0 0 0.5px rgb(0 0 0 / 0.5), 0 1px 2px rgb(0 0 0 / 0.4), 0 3px 8px rgb(0 0 0 / 0.5);
  --tcl-grid: rgb(255 255 255 / 0.08);
  --tcl-ok: #8a4d70;
  --tcl-slow: #eb55a0;
  --tcl-error: #ffa3d1;
  --tcl-denied: #b58cff;
  --tcl-ok-off: #402b36;
  --tcl-slow-off: #5c2e45;
  --tcl-error-off: #5e3e4d;
  --tcl-denied-off: #483a60;
  --tcl-t-ok: #d9a3bd;
  --tcl-t-slow: #f27cb9;
  --tcl-t-error: #ffb3d7;
  --tcl-t-denied: #c9adff;
}
.tcl-strong { color: var(--tcl-strong); }
.tcl-muted { color: var(--tcl-muted); }
.tcl-faint { color: var(--tcl-faint); }
.tcl-big { color: var(--ui-text-highlighted); }
.tcl-mark { color: var(--tcl-agent); }
.tcl-rule { background: color-mix(in srgb, currentColor 35%, transparent); }
.tcl-raised { background: var(--tcl-card); box-shadow: var(--tcl-inset); }
.tcl-change { color: var(--tcl-text); background: var(--tcl-wash); transition: color 200ms, background-color 200ms; }
.tcl-change[data-tone="bad"] { color: var(--tcl-bad); background: var(--tcl-bad-wash); }
.tcl-change[data-tone="good"] { color: var(--tcl-good); background: color-mix(in srgb, var(--tcl-good) 12%, transparent); }

.tcl-chart { --tcl-left: 44px; cursor: crosshair; touch-action: pan-y; border-radius: 6px; outline: none; }
.tcl-chart:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 4px; }
.tcl-plot, .tcl-axis { margin-left: var(--tcl-left); }
.tcl-y { position: absolute; left: 0; width: calc(var(--tcl-left) - 8px); text-align: right; font-size: 11px; line-height: 14px; transform: translateY(-50%); font-variant-numeric: tabular-nums; pointer-events: none; }
.tcl-axis > span { transform: translateX(-50%); pointer-events: none; }
.tcl-win { background: var(--tcl-shade); cursor: grab; }
.tcl-chart[data-drag="move"], .tcl-chart[data-drag="move"] .tcl-win { cursor: grabbing; }
.tcl-chart[data-drag="from"], .tcl-chart[data-drag="to"], .tcl-chart[data-drag="new"] { cursor: ew-resize; }
.tcl-edge { width: 17px; margin-left: -8.5px; cursor: ew-resize; outline: none; }
.tcl-edge::before { content: ''; position: absolute; inset-block: 0; left: 8px; width: 1px; background: var(--tcl-edge); }
.tcl-grip { position: absolute; top: 50%; left: 4.5px; width: 8px; height: 18px; margin-top: -9px; border-radius: 4px; background: var(--tcl-grip); box-shadow: var(--tcl-grip-ring); transition: transform 180ms cubic-bezier(0.32, 0.72, 0, 1); }
.tcl-edge:hover .tcl-grip, .tcl-chart[data-drag="from"] [data-edge="from"] .tcl-grip, .tcl-chart[data-drag="to"] [data-edge="to"] .tcl-grip { transform: scale(1.18); }
.tcl-edge:focus-visible .tcl-grip { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.tcl-pill { color: #fff; background: #2878f0; cursor: default; }
html:not(.dark) .tcl-pill { background: #0070e6; }
.tcl-x { cursor: pointer; opacity: 0.8; border-radius: 3px; }
.tcl-x::after { content: ''; position: absolute; inset: -6px; }
.tcl-x:hover { opacity: 1; }
.tcl-x:focus-visible { outline: 2px solid currentColor; outline-offset: 1px; opacity: 1; }
.tcl-line { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tcl-tag { --tcl-c: var(--tcl-t-ok); cursor: pointer; color: var(--tcl-c); background: color-mix(in srgb, var(--tcl-c) 10%, transparent); transition: opacity 180ms, background-color 180ms; }
.tcl-tag[data-o="slow"] { --tcl-c: var(--tcl-t-slow); }
.tcl-tag[data-o="error"] { --tcl-c: var(--tcl-t-error); }
.tcl-tag[data-o="denied"] { --tcl-c: var(--tcl-t-denied); }
.tcl-tag:hover { background: color-mix(in srgb, var(--tcl-c) 16%, transparent); }
.tcl-tag[aria-pressed="true"] { background: color-mix(in srgb, var(--tcl-c) 24%, transparent); }
.tcl-tag[data-dim] { opacity: 0.45; }
.tcl-tag:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.tcl-n { opacity: 0.75; }
@container (max-width: 520px) {
  .tcl-chart { --tcl-left: 36px; }
  .tcl-y { font-size: 10px; }
  .tcl-line { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; min-height: 36px; white-space: normal; }
}
@container (max-width: 419px) {
  .tcl-sub { display: none; }
  .tcl-stats { grid-template-columns: minmax(0, 1fr); }
  .tcl-stat { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .tcl-stat dd { margin: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .tcl * { transition: none !important; animation: none !important; }
}
</style>

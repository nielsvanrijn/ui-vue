<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useId } from 'vue'
import { span, toTime, type RecapAction, type RecapEvent, type RecapKind } from './recap'

export interface AgentRecapProps {
  events: RecapEvent[]
  /** When the person left – the chart starts here */
  since?: Date | string | number
  /** Now – the chart ends here; defaults to the time it renders */
  until?: Date | string | number
  /** The main action or Review – return a promise and the row shows it working until it settles */
  onAction?: (event: RecapEvent, action: RecapAction) => void | Promise<unknown>
  /** Presence shows Undo on acted-on and done cards */
  onUndo?: (event: RecapEvent) => void
  /** Presence shows Redo after an Undo */
  onRedo?: (event: RecapEvent) => void
  /** Cards per lane at most – every lane keeps room for this many */
  limit?: number
  /** How long the night replays when it opens, in ms – 0 shows everything at once */
  replay?: number
  title?: string
  locale?: string
}

const props = withDefaults(defineProps<AgentRecapProps>(), {
  limit: 3,
  replay: 1800,
  title: 'While you were away',
})

const uid = useId()
const renderedAt = Date.now()

const LANES: { kind: RecapKind, label: string, icon: string, empty: string }[] = [
  { kind: 'needs', label: 'Needs you', icon: 'i-lucide-user-round', empty: 'Nothing needs you' },
  { kind: 'failed', label: 'Failed', icon: 'i-lucide-triangle-alert', empty: 'Nothing failed' },
  { kind: 'done', label: 'Done', icon: 'i-lucide-circle-check', empty: 'Nothing done yet' },
]

const valid = computed(() => props.events
  .map(e => ({ e, t: toTime(e.at) }))
  .filter((x): x is { e: RecapEvent, t: number } => x.t != null)
  .sort((a, b) => a.t - b.t))
const until = computed(() => toTime(props.until) ?? renderedAt)
const since = computed(() => {
  const s = toTime(props.since)
  if (s != null && s < until.value) return s
  return Math.min(valid.value[0]?.t ?? until.value - 3_600_000, until.value - 3_600_000)
})
const length = computed(() => until.value - since.value)
const xOf = (t: number) => Math.min(1, Math.max(0, (t - since.value) / length.value))

// --- Replay: the line draws left to right, each event shows once the line has passed it
const progress = ref(props.replay > 0 ? 0 : 1)
let raf = 0
onMounted(() => {
  if (progress.value >= 1) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    progress.value = 1
    return
  }
  const start = performance.now()
  const frame = (now: number) => {
    const p = Math.min(1, Math.max(0, (now - start) / props.replay))
    progress.value = 1 - (1 - p) ** 2
    if (p < 1) raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)
})
onBeforeUnmount(() => cancelAnimationFrame(raf))
const shown = (t: number) => xOf(t) <= progress.value + 0.001

// --- Chart: a peak per event, taller with a bigger count; close peaks add up
const N = 240
const chart = computed(() => {
  const ys = Array.from({ length: N + 1 }, () => 0)
  const sigma = 0.022
  const peaks = valid.value.map(({ e, t }) => {
    const h = Math.min(0.88, Math.max(0.615, 0.404 + 0.1167 * Math.log(e.count ?? 1)))
    return { id: e.id, kind: e.kind, x: xOf(t), h }
  })
  for (let i = 0; i <= N; i++) {
    const x = i / N
    let sum = 0
    for (const p of peaks) sum += p.h * Math.exp(-((x - p.x) ** 2) / (2 * sigma ** 2))
    ys[i] = Math.min(0.9, sum)
  }
  // Height is a share of the chart; the baseline sits a little above the bottom
  const Y = (v: number) => (0.958 - v) * 100
  const at = (x: number) => peaks.reduce((s, p) => s + p.h * Math.exp(-((x - p.x) ** 2) / (2 * sigma ** 2)), 0)
  const pts = ys.map((v, i) => [(i / N) * 1000, Y(v)] as const)
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(2)}`).join('')
  const dots = peaks.map(p => ({ ...p, y: Y(Math.min(0.9, at(p.x))) }))
  const hours: number[] = []
  const firstHour = Math.ceil(since.value / 3_600_000) * 3_600_000
  const step = length.value > 36 * 3_600_000 ? 6 * 3_600_000 : length.value > 18 * 3_600_000 ? 2 * 3_600_000 : 3_600_000
  for (let t = firstHour; t < until.value; t += step) hours.push(xOf(t) * 100)
  return { line, area: `${line}L1000,100L0,100Z`, dots, hours }
})
const DOT: Record<RecapKind, string> = { needs: 'var(--rca-needs)', failed: 'var(--rca-failed)', done: 'var(--rca-done)' }

const fmtTime = (t: number) => new Date(t).toLocaleTimeString(props.locale ?? 'en-US', { hour: 'numeric', minute: '2-digit' })
const fmtFull = (t: number) => new Date(t).toLocaleString(props.locale ?? 'en-US', { dateStyle: 'medium', timeStyle: 'short' })
const fmtNum = (n: number) => n.toLocaleString(props.locale ?? 'en-US')

// --- Per-card state after acting on it
type CardState = { phase: 'idle' | 'working' | 'acted' | 'undone' }
const states = reactive<Record<string, CardState>>({})
const stateOf = (id: string) => states[id]?.phase ?? 'idle'
const announce = ref('')
const btns = new Map<string, HTMLElement>()
function setBtn(key: string, el: unknown) {
  const node = el && typeof el === 'object' && '$el' in el ? (el as { $el: unknown }).$el : el
  if (node instanceof HTMLElement) btns.set(key, node)
  else btns.delete(key)
}
const focusLater = (key: string) => nextTick(() => btns.get(key)?.focus())

const actionLabel = (e: RecapEvent) => e.action ?? (e.kind === 'failed' ? 'Retry' : 'Done')
const doneLabel = (e: RecapEvent) => e.doneLabel ?? (e.kind === 'failed' ? 'Fixed' : 'Done')

async function act(e: RecapEvent) {
  states[e.id] = { phase: 'working' }
  try {
    await props.onAction?.(e, 'primary')
    states[e.id] = { phase: 'acted' }
    announce.value = `${doneLabel(e)}: ${e.title}`
    focusLater(`undo-${e.id}`)
  }
  catch {
    states[e.id] = { phase: 'idle' }
    announce.value = `${actionLabel(e)} didn't go through: ${e.title}`
    focusLater(`primary-${e.id}`)
  }
}
function undo(e: RecapEvent) {
  props.onUndo?.(e)
  if (e.kind === 'done') {
    states[e.id] = { phase: 'undone' }
    announce.value = `Undone: ${e.title}`
    focusLater(`redo-${e.id}`)
  }
  else {
    states[e.id] = { phase: 'idle' }
    announce.value = `Undone: ${e.title}`
    focusLater(`primary-${e.id}`)
  }
}
function redo(e: RecapEvent) {
  props.onRedo?.(e)
  states[e.id] = { phase: 'idle' }
  announce.value = `Redone: ${e.title}`
  focusLater(`undo-${e.id}`)
}

const lanes = computed(() => LANES.map(l => {
  const all = valid.value.filter(x => x.e.kind === l.kind)
  return { ...l, all, cards: all.slice(0, props.limit), count: all.filter(x => shown(x.t)).length }
}))
const totals = computed(() => Object.fromEntries(lanes.value.map(l => [l.kind, l.count])) as Record<RecapKind, number>)

// --- Pointing: at the chart snaps to the nearest event, at a card lights its dot
const active = ref<string | null>(null)
const pointer = ref<number | null>(null)
const chartEl = ref<HTMLElement>()
function onMove(ev: PointerEvent) {
  const box = chartEl.value?.getBoundingClientRect()
  if (!box) return
  const x = (ev.clientX - box.left) / box.width
  let best: { id: string, x: number } | null = null
  for (const d of chart.value.dots) {
    if (!shown(since.value + d.x * length.value)) continue
    if (Math.abs(d.x - x) * box.width < 20 && (!best || Math.abs(d.x - x) < Math.abs(best.x - x))) best = d
  }
  active.value = best?.id ?? null
  pointer.value = best ? best.x : Math.min(1, Math.max(0, x))
}
function onLeave() {
  active.value = null
  pointer.value = null
}
const activeDot = computed(() => chart.value.dots.find(d => d.id === active.value))
const activeEvent = computed(() => valid.value.find(x => x.e.id === active.value))
</script>

<template>
  <section class="rca @container min-w-0 rounded-[14px] bg-[var(--rca-card)] px-4 pt-4 pb-3 text-[13px] leading-5 text-[var(--rca-text)] shadow-[var(--rca-shadow)]" :aria-labelledby="`${uid}-title`">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <header class="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div class="min-w-0">
        <h3 :id="`${uid}-title`" class="m-0 text-[15px] leading-6 font-medium text-highlighted">
          {{ title }}
        </h3>
        <p class="mt-0.5 mb-0 flex items-center gap-1.5 text-xs leading-[18px] text-[var(--rca-muted)]">
          <span>Since <time :datetime="new Date(since).toISOString()" :title="fmtFull(since)">{{ fmtTime(since) }}</time></span>
          <span class="rounded-[5px] bg-[var(--rca-chip)] px-1.5 text-[11.5px] font-medium text-[var(--rca-text)] tabular-nums">{{ span(length) }}</span>
        </p>
      </div>
      <ul class="m-0 flex list-none flex-wrap items-center gap-x-3 gap-y-1 p-0 pt-1 text-xs leading-4 text-[var(--rca-muted)] tabular-nums">
        <li class="flex items-center gap-[5px]">
          <UIcon name="i-lucide-circle-check" class="size-3.5" /><b class="font-medium text-[var(--rca-fg)]">{{ totals.done }}</b> done
        </li>
        <li class="flex items-center gap-[5px]">
          <UIcon name="i-lucide-user" class="size-3.5" /><b class="font-medium text-[var(--rca-fg)]">{{ totals.needs }}</b> {{ totals.needs === 1 ? 'needs' : 'need' }} you
        </li>
        <li class="flex items-center gap-[5px]">
          <UIcon name="i-lucide-triangle-alert" class="size-3.5" /><b class="font-medium text-[var(--rca-fg)]">{{ totals.failed }}</b> failed
        </li>
      </ul>
    </header>

    <!-- The night -->
    <div class="mt-3.5" aria-hidden="true">
      <div ref="chartEl" class="relative h-24 touch-none" @pointermove="onMove" @pointerleave="onLeave">
        <svg class="absolute inset-0 size-full overflow-visible" viewBox="0 0 1000 100" preserveAspectRatio="none">
          <defs>
            <linearGradient :id="`${uid}-fade`" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
              <stop offset="0" stop-color="var(--rca-fill)" />
              <stop offset="1" stop-color="var(--rca-fill)" stop-opacity="0" />
            </linearGradient>
            <clipPath :id="`${uid}-clip`">
              <rect x="0" y="-10" :width="progress * 1000" height="120" />
            </clipPath>
          </defs>
          <g stroke="var(--rca-grid)">
            <line v-for="y in [0.52, 25, 50, 75, 99.48]" :key="y" x1="0" x2="1000" :y1="y" :y2="y" vector-effect="non-scaling-stroke" />
            <line v-for="x in chart.hours" :key="x" :x1="x * 10" :x2="x * 10" y1="0" y2="100" vector-effect="non-scaling-stroke" />
          </g>
          <g :clip-path="`url(#${uid}-clip)`">
            <path :d="chart.area" :fill="`url(#${uid}-fade)`" />
            <path :d="chart.line" fill="none" stroke="var(--rca-line)" stroke-width="1.5" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
          </g>
          <line
            v-if="pointer != null"
            :x1="pointer * 1000"
            :x2="pointer * 1000"
            y1="0"
            y2="100"
            stroke="var(--rca-line)"
            stroke-opacity="0.5"
            vector-effect="non-scaling-stroke"
          />
        </svg>
        <template v-for="d in chart.dots" :key="d.id">
          <span
            v-if="progress >= d.x - 0.001"
            class="rca-dot absolute size-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform duration-200"
            :class="active === d.id && 'scale-[1.7]'"
            :style="{ left: `${d.x * 100}%`, top: `${d.y}%`, background: DOT[d.kind] }"
          />
        </template>
        <div
          v-if="activeDot && activeEvent"
          class="pointer-events-none absolute z-10 -translate-x-1/2 rounded-md bg-inverted px-2 py-1 text-xs whitespace-nowrap text-inverted shadow-md"
          :style="{ left: `${Math.min(88, Math.max(12, activeDot.x * 100))}%`, top: `calc(${activeDot.y}% - 34px)` }"
        >
          {{ activeEvent.e.title }} · {{ fmtTime(activeEvent.t) }}
        </div>
      </div>
      <div class="mt-1 flex justify-between text-[10.5px] leading-[14px] text-[var(--rca-dim)] tabular-nums">
        <span>{{ fmtTime(since) }}</span>
        <span>{{ fmtTime(until) }}</span>
      </div>
    </div>

    <!-- Lanes -->
    <div class="mt-3.5 grid gap-2 @min-[640px]:grid-cols-3">
      <section
        v-for="lane in lanes"
        :key="lane.kind"
        class="min-w-0 rounded-[14px] bg-[var(--rca-tray)] p-1"
        :aria-labelledby="`${uid}-${lane.kind}`"
      >
        <h4 :id="`${uid}-${lane.kind}`" class="m-0 flex h-8 items-center justify-between pr-2.5 pl-[9px] text-[11.5px] leading-4 font-medium text-[var(--rca-muted)]">
          <span class="flex items-center gap-2">
            <UIcon :name="lane.icon" class="h-3.5 w-[18px]" />
            {{ lane.label }}
          </span>
          <span class="grid h-[18px] min-w-5 place-items-center rounded-md bg-[var(--rca-count)] px-[5px] text-[11px] font-medium text-[var(--rca-text)] tabular-nums">{{ lane.all.length }}</span>
        </h4>
        <ul class="m-0 grid list-none content-start gap-1 p-0 @min-[640px]:min-h-(--rca-lane-h)" :style="{ '--rca-lane-h': `${limit * 90 + (limit - 1) * 4}px` }">
          <li
            v-for="{ e, t } in lane.cards"
            :key="e.id"
            class="rca-card flex h-[90px] min-w-0 flex-col gap-0.5 rounded-[10px] bg-[var(--rca-card)] pt-[9px] pr-2.5 pb-[9px] pl-[9px] shadow-[var(--rca-shadow)] transition-[opacity,box-shadow,transform] duration-300"
            :class="[!shown(t) && 'rca-hidden', active === e.id && 'rca-active']"
            @pointerenter="active = e.id"
            @pointerleave="active = null"
            @focusin="active = e.id"
            @focusout="active = null"
          >
            <div class="flex h-5 min-w-0 items-center gap-2">
              <span class="grid size-[18px] shrink-0 place-items-center rounded-[5px] bg-[var(--rca-card)] text-[var(--rca-fg)] shadow-[var(--rca-shadow)]">
                <UIcon :name="e.logo ?? 'i-lucide-bot'" class="size-[11px]" :style="e.logoColor ? { color: e.logoColor } : undefined" />
              </span>
              <p class="m-0 min-w-0 flex-1 truncate font-medium text-[var(--rca-fg)]" dir="auto" :title="e.title">
                {{ e.title }}
              </p>
            </div>
            <div class="flex h-[18px] min-w-0 items-center gap-2 pl-[26px]">
              <span class="min-w-0 flex-1 truncate text-xs leading-4" :class="e.kind === 'failed' && stateOf(e.id) !== 'acted' ? 'text-[var(--rca-failed-text)]' : 'text-[var(--rca-muted)]'" dir="auto" :title="e.detail">{{ e.detail }}</span>
              <span v-if="e.count" class="shrink-0 rounded bg-[var(--rca-chip)] px-[5px] text-[10.5px] leading-4 font-medium text-[var(--rca-text)] tabular-nums">{{ fmtNum(e.count) }}</span>
              <time class="shrink-0 text-[11px] text-[var(--rca-dim)] tabular-nums" :datetime="new Date(t).toISOString()" :title="fmtFull(t)">{{ fmtTime(t) }}</time>
            </div>
            <div class="mt-auto flex h-6 items-center justify-end gap-1">
              <!-- Done cards, and needs/failed cards once acted on -->
              <template v-if="e.kind === 'done' || stateOf(e.id) === 'acted'">
                <span
                  v-if="stateOf(e.id) !== 'undone'"
                  class="rca-tag mr-auto rounded-[5px] bg-[var(--rca-ok-bg)] px-1.5 text-[11.5px] font-medium text-[var(--rca-ok)]"
                >{{ e.kind === 'done' ? 'Done' : doneLabel(e) }}</span>
                <span v-else class="rca-tag mr-auto rounded-[5px] bg-[var(--rca-chip)] px-1.5 text-[11.5px] font-medium text-[var(--rca-muted)]">Undone</span>
                <button
                  v-if="onUndo && stateOf(e.id) !== 'undone'"
                  :ref="el => setBtn(`undo-${e.id}`, el)"
                  type="button"
                  class="rca-btn rca-ghost"
                  :aria-label="`Undo: ${e.title}`"
                  @click="undo(e)"
                >
                  Undo
                </button>
                <button
                  v-else-if="onRedo && stateOf(e.id) === 'undone'"
                  :ref="el => setBtn(`redo-${e.id}`, el)"
                  type="button"
                  class="rca-btn rca-ghost"
                  :aria-label="`Redo: ${e.title}`"
                  @click="redo(e)"
                >
                  Redo
                </button>
              </template>
              <template v-else>
                <button
                  v-if="e.kind === 'needs'"
                  type="button"
                  class="rca-btn rca-ghost"
                  :aria-label="`Review: ${e.title}`"
                  @click="onAction?.(e, 'review')"
                >
                  Review
                </button>
                <button
                  :ref="el => setBtn(`primary-${e.id}`, el)"
                  type="button"
                  class="rca-btn rca-solid"
                  :disabled="stateOf(e.id) === 'working'"
                  :aria-label="`${actionLabel(e)}: ${e.title}`"
                  @click="act(e)"
                >
                  <UIcon v-if="stateOf(e.id) === 'working'" name="i-lucide-loader-circle" class="size-3 animate-spin" />
                  <span>{{ actionLabel(e) }}</span>
                </button>
              </template>
            </div>
          </li>
          <li v-if="!lane.all.length" class="grid h-[90px] place-items-center text-xs text-[var(--rca-dim)]">
            {{ lane.empty }}
          </li>
        </ul>
      </section>
    </div>
  </section>
</template>

<style>
.rca {
  --rca-fg: rgb(0 0 0 / 0.88);
  --rca-text: rgb(0 0 0 / 0.61);
  --rca-muted: rgb(0 0 0 / 0.45);
  --rca-dim: rgb(0 0 0 / 0.27);
  --rca-card: var(--ui-bg);
  --rca-tray: var(--ui-bg-muted);
  --rca-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --rca-chip: rgb(0 0 0 / 0.05);
  --rca-count: rgb(166 81 240 / 0.06);
  --rca-needs: #f28a2e;
  --rca-failed: #f04438;
  --rca-failed-text: #f04438;
  --rca-done: rgb(0 0 0 / 0.55);
  --rca-line: rgb(0 0 0 / 0.5);
  --rca-fill: rgb(0 0 0 / 0.075);
  --rca-grid: rgb(0 0 0 / 0.05);
  --rca-ok: #1e8a4f;
  --rca-ok-bg: rgb(95 200 138 / 0.1);
}
.dark .rca, [data-theme="dark"] .rca {
  --rca-fg: rgb(255 255 255 / 0.9);
  --rca-text: rgb(255 255 255 / 0.62);
  --rca-muted: rgb(255 255 255 / 0.45);
  --rca-dim: rgb(255 255 255 / 0.28);
  --rca-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --rca-tray: rgb(22 22 24);
  --rca-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.4);
  --rca-chip: rgb(255 255 255 / 0.08);
  --rca-count: rgb(255 255 255 / 0.08);
  --rca-needs: #f2a15c;
  --rca-failed: #ff6b5f;
  --rca-failed-text: #ff6b5f;
  --rca-done: rgb(255 255 255 / 0.65);
  --rca-line: rgb(255 255 255 / 0.5);
  --rca-fill: rgb(255 255 255 / 0.1);
  --rca-grid: rgb(255 255 255 / 0.05);
  --rca-ok: #2fb26a;
  --rca-ok-bg: rgb(125 207 159 / 0.16);
}
.rca-dot { box-shadow: 0 0 0 1.5px var(--rca-card); }
.rca-active { box-shadow: var(--rca-shadow), 0 0 0 1px var(--rca-grid); }
.rca-btn {
  display: inline-flex; align-items: center; gap: 5px; height: 24px; border-radius: 6px;
  font-size: 12px; font-weight: 500; line-height: 20px; cursor: pointer;
  transition: background-color 150ms, color 150ms;
}
.rca-btn:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.rca-ghost { padding: 0 8px; color: var(--rca-muted); }
.rca-ghost:hover { color: var(--rca-fg); background: var(--rca-chip); }
.rca-solid { padding: 0 9px; color: var(--rca-fg); background: var(--rca-card); box-shadow: var(--rca-shadow); }
.rca-solid:hover { background: color-mix(in oklab, var(--rca-card), var(--rca-fg) 5%); }
.rca-solid:disabled { cursor: default; opacity: 0.7; }
.rca-hidden { opacity: 0; transform: translateY(4px); }
.rca-dot { animation: rca-pop 380ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.rca-tag { animation: rca-in 300ms cubic-bezier(0.22, 1, 0.36, 1); }
@keyframes rca-pop { from { scale: 0; } }
@keyframes rca-in { from { opacity: 0; transform: translateY(2px); } }
@media (prefers-reduced-motion: reduce) {
  .rca *, .rca *::before, .rca *::after { animation: none !important; transition: none !important; }
}
</style>

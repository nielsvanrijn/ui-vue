<script lang="ts">
export interface PlanStep {
  id: string
  title: string
  /** How long it was planned to take, in ms */
  plan: number
  /** Ids of the steps that have to finish first – list a step after them */
  deps?: string[]
  /** When it really started, in ms from the start of the run */
  start?: number
  /** When it really finished, in ms from the start of the run – leave out while it runs */
  end?: number
  /** Iconify name before the title */
  icon?: string
  /** What it cost so far */
  cost?: number
}

/** 42000 → "0:42" */
export function clockTime(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function dollars(amount: number) {
  if (amount > 0 && amount < 0.01) return '<$0.01'
  return `$${amount.toFixed(2)}`
}

/** +25s, −4s, +1:05 */
function delta(ms: number) {
  const s = Math.round(Math.abs(ms) / 1000)
  const text = s < 100 ? `${s}s` : clockTime(s * 1000)
  return `${ms < 0 ? '−' : '+'}${text}`
}

/** A difference worth showing: two seconds or more */
function shows(ms: number) {
  return Math.round(Math.abs(ms) / 1000) >= 2
}

// The axis runs in half-minute steps and leaves room for a label after the later finish
const AXIS_STEP = 30_000
const LABEL_ROOM = 92
const ROW_H = 32
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { calmTexts } from '../_shared/calm'

export interface PlanVsActualProps {
  /** In order – every step after the steps it waits for */
  steps: PlanStep[]
  /** Where the run is, in ms from its start */
  now?: number
  /** What the run is for, next to the heading */
  task?: string
  /** Planned cost – shows Cost in the head, with the steps' costs summed */
  budget?: number
  formatTime?: (ms: number) => string
  formatCost?: (amount: number) => string
  title?: string
}

const props = withDefaults(defineProps<PlanVsActualProps>(), {
  now: 0,
  formatTime: clockTime,
  formatCost: dollars,
  title: 'Plan vs actual',
})

defineSlots<{
  /** Replaces a step's Iconify icon */
  icon?: (props: { step: PlanStep }) => unknown
}>()

const uid = useId()

/* ---------- Schedule ---------- */

interface Row {
  step: PlanStep
  state: 'done' | 'running' | 'waiting'
  planStart: number
  planEnd: number
  /** Where it really is or is expected to be */
  start: number
  end: number
  /** How long it took or has taken so far */
  took: number
  over: boolean
}

const rows = computed<Row[]>(() => {
  const now = props.now
  const byId = new Map<string, Row>()
  const out: Row[] = []
  for (const step of props.steps) {
    const deps = (step.deps ?? []).map(id => byId.get(id)).filter((r): r is Row => !!r)
    const planStart = Math.max(0, ...deps.map(d => d.planEnd))
    const planEnd = planStart + step.plan
    let row: Row
    if (step.start != null && step.end != null) {
      const took = step.end - step.start
      row = { step, state: 'done', planStart, planEnd, start: step.start, end: step.end, took, over: took > step.plan }
    }
    else if (step.start != null) {
      const took = Math.max(0, now - step.start)
      row = { step, state: 'running', planStart, planEnd, start: step.start, end: Math.max(now, step.start + step.plan), took, over: took > step.plan }
    }
    else {
      const start = Math.max(now, ...deps.map(d => d.end))
      row = { step, state: 'waiting', planStart, planEnd, start, end: start + step.plan, took: 0, over: false }
    }
    byId.set(step.id, row)
    out.push(row)
  }
  return out
})

const planTotal = computed(() => Math.max(0, ...rows.value.map(r => r.planEnd)))
const eta = computed(() => Math.max(0, ...rows.value.map(r => r.end)))
const finished = computed(() => rows.value.length > 0 && rows.value.every(r => r.state === 'done'))
const gap = computed(() => eta.value - planTotal.value)
const gapTone = computed(() => !shows(gap.value) ? null : gap.value > 0 ? 'over' : 'ok')

const status = computed(() => {
  const g = gap.value
  if (!shows(g)) return { tone: 'even', text: finished.value ? 'On time' : 'On plan' }
  if (g < 0) return { tone: 'ok', text: `${Math.round(-g / 1000)}s ${finished.value ? 'early' : 'ahead'}` }
  return { tone: 'over', text: `${delta(g)} ${finished.value ? 'late' : 'behind'}` }
})

const chart = ref<HTMLElement>()
const chartW = ref(0)
const width = ref(0)
const root = ref<HTMLElement>()
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(() => {
    chartW.value = chart.value?.clientWidth ?? 0
    width.value = root.value?.clientWidth ?? 0
  })
  if (chart.value) ro.observe(chart.value)
  if (root.value) ro.observe(root.value)
})
onBeforeUnmount(() => ro?.disconnect())
const narrow = computed(() => width.value > 0 && width.value < 560)

const range = computed(() => {
  const w = chartW.value || 522
  const fit = Math.max(0.5, (w - LABEL_ROOM) / w)
  return Math.max(AXIS_STEP, Math.ceil(Math.max(planTotal.value, eta.value) / fit / AXIS_STEP) * AXIS_STEP)
})
// Positions follow --pvac-range, so a new range glides instead of jumping
const at = (ms: number, extra = '') => `calc(${ms} / var(--pvac-range) * 100%${extra})`
const ticks = computed(() => {
  const list: number[] = []
  for (let t = AXIS_STEP; t < range.value; t += AXIS_STEP) list.push(t)
  return list
})
// Narrow: label every n-th tick so the labels keep about 44px apart
const labelEvery = computed(() => Math.max(2, Math.ceil(44 / (((chartW.value || 522) * AXIS_STEP) / range.value))))

const hasCost = computed(() => props.budget != null || props.steps.some(s => s.cost != null))
const cost = computed(() => props.steps.reduce((s, x) => s + (x.cost ?? 0), 0))
const overBudget = computed(() => props.budget != null && cost.value > props.budget + 1e-9)

function label(r: Row) {
  return props.formatTime(r.state === 'waiting' ? r.step.plan : r.took)
}

const calm = calmTexts()
const aria = (r: Row) => calm(r.step.id, `${r.state} ${r.over}`, () => ariaOf(r))
function ariaOf(r: Row) {
  const c = r.step.cost != null ? `, ${props.formatCost(r.step.cost)}` : ''
  const f = props.formatTime
  if (r.state === 'done') {
    const d = r.took - r.step.plan
    const word = !shows(d) ? '' : d > 0 ? `, ${Math.round(d / 1000)}s over` : `, ${Math.round(-d / 1000)}s under`
    return `${r.step.title}: took ${f(r.took)}, planned ${f(r.step.plan)}${word}${c}`
  }
  if (r.state === 'running') return `${r.step.title}: running for ${f(r.took)} of ${f(r.step.plan)} planned${c}`
  return `${r.step.title}: starts in about ${f(r.start - props.now)}`
}

/* ---------- Links on hover or focus ---------- */

const hot = ref<string | null>(null)
const related = computed(() => {
  const id = hot.value
  if (!id) return null
  const set = new Set<string>([id])
  const step = props.steps.find(s => s.id === id)
  step?.deps?.forEach(d => set.add(d))
  props.steps.forEach(s => s.deps?.includes(id) && set.add(s.id))
  return set
})
const links = computed(() => {
  const id = hot.value
  if (!id) return []
  const idx = new Map(rows.value.map((r, i) => [r.step.id, i]))
  const list: { key: string, x1: number, y1: number, x2: number, y2: number }[] = []
  for (const r of rows.value) {
    for (const d of r.step.deps ?? []) {
      if (d !== id && r.step.id !== id) continue
      const from = rows.value[idx.get(d) ?? -1]
      if (!from) continue
      list.push({ key: `${d}>${r.step.id}`, x1: from.end / range.value, y1: (idx.get(d)! + 0.5) * ROW_H, x2: r.start / range.value, y2: (idx.get(r.step.id)! + 0.5) * ROW_H })
    }
  }
  return list
})

function linkPath(l: { x1: number, y1: number, x2: number, y2: number }) {
  const w = chartW.value
  const x1 = l.x1 * w
  const x2 = l.x2 * w
  const xm = Math.max(x1 + 6, Math.min(x2 - 6, (x1 + x2) / 2))
  return `M${x1} ${l.y1}H${xm}V${l.y2}H${x2}`
}

const planFirst = computed(() => planTotal.value <= eta.value)
</script>

<template>
  <section
    ref="root"
    class="pvac"
    :data-narrow="narrow || undefined"
    :aria-labelledby="`${uid}-title`"
    :style="{ '--pvac-range': range }"
  >
    <header class="pvac-head">
      <span class="pvac-mark" aria-hidden="true">
        <svg viewBox="0 0 16 16" width="16" height="16"><rect x="1.5" y="2.5" width="7" height="3" rx="1.5" /><rect x="5" y="6.5" width="8" height="3" rx="1.5" opacity="0.6" /><rect x="8.5" y="10.5" width="6" height="3" rx="1.5" opacity="0.32" /></svg>
      </span>
      <span :id="`${uid}-title`" class="pvac-title" :title="title">{{ title }}</span>
      <span v-if="task" class="pvac-task" :title="task">{{ task }}</span>
      <dl class="pvac-stats">
        <div>
          <dt>Time</dt>
          <dd :data-over="(!finished && now > planTotal) || undefined"><b :data-live="!finished || undefined">{{ formatTime(now) }}</b><span> / {{ formatTime(planTotal) }}</span></dd>
        </div>
        <div v-if="hasCost">
          <dt>Cost</dt>
          <dd :data-over="overBudget || undefined"><b :data-live="!finished || undefined">{{ formatCost(cost) }}</b><span v-if="budget != null"> / {{ formatCost(budget) }}</span></dd>
        </div>
      </dl>
      <span class="pvac-status" :data-tone="status.tone" role="status">{{ status.text }}</span>
    </header>

    <div class="pvac-body">
      <div ref="chart" class="pvac-chart" aria-hidden="true">
        <span v-for="(t, i) in ticks" :key="t" class="pvac-tick" :data-odd="i % labelEvery === 0 || undefined" :style="{ left: at(t) }">
          <span>{{ formatTime(t) }}</span>
        </span>
        <span
          v-if="gapTone"
          class="pvac-gap"
          :data-tone="gapTone"
          :style="{ left: at(Math.min(eta, planTotal)), width: at(Math.abs(gap)) }"
        />
        <span class="pvac-line pvac-plan-line" :style="{ left: at(planTotal) }">
          <span class="pvac-chip" :data-side="planFirst && gapTone ? 'left' : 'right'">Plan {{ formatTime(planTotal) }}</span>
        </span>
        <span v-if="gapTone" class="pvac-line pvac-eta-line" :data-tone="gapTone" :style="{ left: at(eta) }">
          <span class="pvac-chip" :data-tone="gapTone" :data-side="planFirst ? 'right' : 'left'">{{ finished ? 'Done' : 'ETA' }} {{ formatTime(eta) }}</span>
        </span>
        <span v-if="!finished" class="pvac-now" :style="{ left: at(now) }" />
      </div>

      <div class="pvac-cols" aria-hidden="true">
        Step
      </div>

      <div class="pvac-rows" role="list" :aria-label="`${title}${task ? ` – ${task}` : ''}`">
        <div
          v-for="r in rows"
          :key="r.step.id"
          class="pvac-row"
          role="listitem"
          tabindex="0"
          :aria-label="aria(r)"
          :data-state="r.state"
          :data-dim="(related && !related.has(r.step.id)) || undefined"
          @mouseenter="hot = r.step.id"
          @mouseleave="hot = null"
          @focus="hot = r.step.id"
          @blur="hot = null"
        >
          <span class="pvac-name">
            <span class="pvac-state" aria-hidden="true">
              <svg v-if="r.state === 'done'" key="done" viewBox="0 0 14 14" width="14" height="14" fill="none"><path d="M3 7.4 5.7 10 11 4.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
              <svg v-else-if="r.state === 'running'" key="running" class="pvac-spin" viewBox="0 0 14 14" width="14" height="14" fill="none"><circle cx="7" cy="7" r="5" stroke="currentColor" stroke-width="1.5" stroke-opacity="0.22" /><path d="M7 2a5 5 0 0 1 5 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg>
              <svg v-else key="waiting" viewBox="0 0 14 14" width="14" height="14" fill="none"><circle cx="7" cy="7" r="4.5" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2 2" /></svg>
            </span>
            <span v-if="r.step.icon || $slots.icon" class="pvac-icon" aria-hidden="true">
              <slot name="icon" :step="r.step"><UIcon :name="r.step.icon!" class="size-3.5" /></slot>
            </span>
            <span class="pvac-step" :title="r.step.title">{{ r.step.title }}</span>
          </span>
          <span class="pvac-track">
            <!-- What is left, where it is expected -->
            <span
              v-if="r.state === 'waiting'"
              class="pvac-bar pvac-expected"
              :style="{ left: at(r.start), width: at(r.end - r.start) }"
            />
            <span
              v-else-if="r.state === 'running' && r.end > now"
              class="pvac-bar pvac-expected"
              data-rest
              :style="{ left: at(now), width: at(r.end - now) }"
            />
            <!-- What really happened, the part past the plan in amber on top -->
            <span
              v-if="r.state !== 'waiting'"
              class="pvac-bar pvac-actual"
              :data-live="(r.state === 'running' && !r.over) || undefined"
              :style="{ left: at(r.start), width: at(r.took) }"
            />
            <span
              v-if="r.over"
              class="pvac-bar pvac-over"
              :data-live="r.state === 'running' || undefined"
              :style="{ left: at(r.start + r.step.plan), width: at(r.took - r.step.plan) }"
            />
            <span class="pvac-bar pvac-ghost" :style="{ left: at(r.planStart), width: at(r.step.plan) }" />
            <span class="pvac-label" :style="{ left: at(Math.max(r.end, r.planEnd), ' + 3px') }">
              <span>{{ label(r) }}</span>
              <span
                v-if="r.state !== 'waiting' && shows(r.took - r.step.plan) && (r.state === 'done' || r.over)"
                class="pvac-delta"
                :data-tone="r.took > r.step.plan ? 'over' : 'ok'"
              >{{ delta(r.took - r.step.plan) }}</span>
            </span>
          </span>
        </div>
      </div>

      <div class="pvac-overlay" aria-hidden="true">
        <svg v-if="links.length" class="pvac-links" :width="chartW" :height="rows.length * ROW_H">
          <path v-for="l in links" :key="l.key" :d="linkPath(l)" />
        </svg>
      </div>

      <footer class="pvac-foot" aria-hidden="true">
        <span class="pvac-key" data-k="plan">Plan</span>
        <span class="pvac-key" data-k="actual">Actual</span>
        <span class="pvac-key" data-k="over">Over plan</span>
      </footer>
    </div>
  </section>
</template>

<style>
@property --pvac-range { syntax: '<number>'; inherits: true; initial-value: 240000; }

.pvac {
  --ui-pvac-ink: rgba(0, 0, 0, 0.88);
  --ui-pvac-strong: #000;
  --ui-pvac-text: rgba(0, 0, 0, 0.61);
  --ui-pvac-muted: rgba(0, 0, 0, 0.45);
  --ui-pvac-faint: rgba(0, 0, 0, 0.27);
  --ui-pvac-card: #fff;
  --ui-pvac-line: rgba(0, 0, 0, 0.06);
  --ui-pvac-grid: rgba(0, 0, 0, 0.04);
  --ui-pvac-chip: rgba(0, 0, 0, 0.043);
  --ui-pvac-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --ui-pvac-mark: rgba(0, 96, 226, 0.765);
  --ui-pvac-now: rgba(0, 96, 226, 0.4);
  --ui-pvac-now-dot: rgba(0, 96, 226, 0.765);
  --ui-pvac-ghost-edge: rgba(0, 0, 0, 0.26);
  --ui-pvac-expected-bg: rgba(0, 0, 0, 0.035);
  --ui-pvac-expected-edge: rgba(0, 0, 0, 0.07);
  --ui-pvac-actual-bg: color-mix(in srgb, #a651f0 10%, transparent);
  --ui-pvac-actual-edge: color-mix(in srgb, #a651f0 30%, transparent);
  --ui-pvac-over-bg: color-mix(in srgb, #f28a2e 15%, transparent);
  --ui-pvac-over-edge: color-mix(in srgb, #f28a2e 42%, transparent);
  --ui-pvac-over-band: color-mix(in srgb, #f28a2e 7%, transparent);
  --ui-pvac-over-ink: #b25e00;
  --ui-pvac-ok-bg: color-mix(in srgb, #5fc88a 10%, transparent);
  --ui-pvac-ok-band: color-mix(in srgb, #5fc88a 6%, transparent);
  --ui-pvac-ok-ink: rgba(0, 125, 46, 0.88);
  --ui-pvac-ok-line: color-mix(in srgb, #5fc88a 45%, transparent);
  --ui-pvac-veil: 0.886;
  --ui-pvac-focus: rgba(0, 96, 226, 0.7);
  --ui-pvac-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  min-width: 0;
  overflow: hidden;
  border-radius: 12px;
  background: var(--ui-pvac-card);
  box-shadow: var(--ui-pvac-shadow);
  font-size: 13px;
  line-height: 20px;
  color: var(--ui-pvac-text);
  transition: --pvac-range 0.7s var(--ui-pvac-ease);
}
.dark .pvac, [data-theme='dark'] .pvac {
  --ui-pvac-ink: rgba(255, 255, 255, 0.9);
  --ui-pvac-strong: #fff;
  --ui-pvac-text: rgba(255, 255, 255, 0.62);
  --ui-pvac-muted: rgba(255, 255, 255, 0.45);
  --ui-pvac-faint: rgba(255, 255, 255, 0.28);
  --ui-pvac-card: #1c1c1f;
  --ui-pvac-line: rgba(255, 255, 255, 0.08);
  --ui-pvac-grid: rgba(255, 255, 255, 0.05);
  --ui-pvac-chip: rgba(255, 255, 255, 0.07);
  --ui-pvac-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --ui-pvac-mark: #4fb0fe;
  --ui-pvac-now: rgba(79, 176, 254, 0.55);
  --ui-pvac-now-dot: #4fb0fe;
  --ui-pvac-ghost-edge: rgba(255, 255, 255, 0.3);
  --ui-pvac-expected-bg: rgba(255, 255, 255, 0.05);
  --ui-pvac-expected-edge: rgba(255, 255, 255, 0.09);
  --ui-pvac-actual-bg: color-mix(in srgb, #b98af0 16%, transparent);
  --ui-pvac-actual-edge: color-mix(in srgb, #b98af0 38%, transparent);
  --ui-pvac-over-bg: color-mix(in srgb, #f2a15c 18%, transparent);
  --ui-pvac-over-edge: color-mix(in srgb, #f2a15c 45%, transparent);
  --ui-pvac-over-band: color-mix(in srgb, #f2a15c 7%, transparent);
  --ui-pvac-over-ink: #ffb35c;
  --ui-pvac-ok-bg: color-mix(in srgb, #7dcf9f 14%, transparent);
  --ui-pvac-ok-band: color-mix(in srgb, #7dcf9f 6%, transparent);
  --ui-pvac-ok-ink: #5fc88a;
  --ui-pvac-ok-line: color-mix(in srgb, #5fc88a 45%, transparent);
  --ui-pvac-veil: 0.556;
  --ui-pvac-focus: rgba(77, 141, 255, 0.8);
}

.pvac-head { display: flex; align-items: center; gap: 8px; padding: 12px 14px 12px 16px; border-bottom: 1px solid var(--ui-pvac-line); }
.pvac-mark { display: grid; place-items: center; width: 16px; height: 16px; flex-shrink: 0; color: var(--ui-pvac-mark); }
.pvac-mark svg { fill: currentColor; }
.pvac-title { flex-shrink: 0; font-weight: 500; color: var(--ui-pvac-strong); white-space: nowrap; }
.pvac-task { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ui-pvac-muted); }
.pvac-stats { display: flex; gap: 14px; margin: 0 4px 0 auto; font-size: 12px; line-height: 16px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.pvac-stats > div { display: flex; gap: 6px; }
.pvac-stats dt { color: var(--ui-pvac-muted); }
.pvac-stats dd { margin: 0; font-weight: 500; color: var(--ui-pvac-ink); transition: color 300ms; }
.pvac-stats dd[data-over] { color: var(--ui-pvac-over-ink); }
.pvac-stats dd span { font-weight: 400; color: var(--ui-pvac-muted); }
.pvac-stats b { font-weight: 500; }
/* The band is a strip in the card's colour gliding over the text: only that strip moves */
.pvac-stats b[data-live] { position: relative; display: inline-block; clip-path: inset(0); }
.pvac-stats b[data-live]::after { content: ''; position: absolute; inset: 0 auto 0 -200%; width: 300%; background: linear-gradient(90deg, transparent 38%, var(--ui-pvac-card) 50%, transparent 62%) 0 0 / 33.3333% 100% no-repeat; opacity: var(--ui-pvac-veil); pointer-events: none; animation: pvac-shimmer 0.9s linear infinite; }
.pvac-status { flex-shrink: 0; min-width: 92px; height: 22px; padding: 0 8px; border-radius: 6px; font-size: 12px; line-height: 22px; font-weight: 500; text-align: center; color: var(--ui-pvac-text); background: var(--ui-pvac-chip); white-space: nowrap; font-variant-numeric: tabular-nums; transition: background-color 300ms, color 300ms; }
.pvac-status[data-tone='ok'] { color: var(--ui-pvac-ok-ink); background: var(--ui-pvac-ok-bg); }
.pvac-status[data-tone='over'] { color: var(--ui-pvac-over-ink); background: var(--ui-pvac-over-bg); }
/* In dark the status keeps the neutral chip and only its text takes the tone */
.dark .pvac-status, [data-theme='dark'] .pvac-status { background: var(--ui-pvac-chip); }

.pvac-body { --pvac-name-w: 188px; position: relative; }
.pvac-cols { display: flex; align-items: center; height: 30px; padding-left: 16px; border-bottom: 1px solid var(--ui-pvac-line); font-size: 10px; line-height: 16px; font-weight: 500; letter-spacing: 0.5px; text-transform: uppercase; color: var(--ui-pvac-muted); }
.pvac-chart, .pvac-overlay { position: absolute; top: 0; bottom: 0; left: calc(var(--pvac-name-w) + 30px); right: 16px; pointer-events: none; }
.pvac-overlay { z-index: 1; }
.pvac-tick { position: absolute; top: 0; bottom: 40px; width: 0.5px; background: var(--ui-pvac-grid); animation: pvac-fade 420ms ease backwards; }
.pvac-tick > span { position: absolute; top: 7px; left: 6px; font-size: 12px; line-height: 16px; color: var(--ui-pvac-muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
.pvac-gap { position: absolute; top: 30px; bottom: 39px; background: var(--ui-pvac-ok-band); animation: pvac-fade 300ms ease backwards; }
.pvac-gap[data-tone='over'] { background: var(--ui-pvac-over-band); }
.pvac-line { position: absolute; top: 30px; bottom: 34px; width: 1px; }
.pvac-plan-line { border-left: 1px dashed var(--ui-pvac-ghost-edge); }
.pvac-eta-line { border-left: 1px solid var(--ui-pvac-ok-line); }
.pvac-eta-line[data-tone='over'] { border-color: var(--ui-pvac-over-edge); }
.pvac-chip { position: absolute; top: calc(100% + 2px); height: 20px; padding: 0 6px; font-size: 12px; line-height: 20px; font-weight: 500; color: var(--ui-pvac-text); background: var(--ui-pvac-chip); white-space: nowrap; font-variant-numeric: tabular-nums; }
.pvac-chip[data-side='right'] { left: -1px; border-radius: 0 5px 5px 5px; }
.pvac-chip[data-side='left'] { right: -1px; border-radius: 5px 0 5px 5px; }
.pvac-chip[data-tone='ok'] { color: var(--ui-pvac-ok-ink); background: var(--ui-pvac-ok-bg); }
.pvac-chip[data-tone='over'] { color: var(--ui-pvac-over-ink); background: var(--ui-pvac-over-bg); }
.pvac-now { position: absolute; top: 30px; bottom: 40px; width: 1px; background: var(--ui-pvac-now); }
.pvac-now::before { content: ''; position: absolute; top: -2.5px; left: -2px; width: 5px; height: 5px; border-radius: 50%; background: var(--ui-pvac-now-dot); box-shadow: 0 0 0 3px var(--ui-pvac-card); }
.pvac-links { position: absolute; top: 30px; left: 0; overflow: visible; }
.pvac-links path { fill: none; stroke: var(--ui-pvac-muted); stroke-width: 1; stroke-dasharray: 3 2; animation: pvac-fade 200ms ease; }

.pvac-rows { position: relative; padding-bottom: 4px; }
.pvac-row { position: relative; display: grid; grid-template-columns: var(--pvac-name-w) minmax(0, 1fr); column-gap: 14px; height: 32px; padding: 0 16px; outline: none; transition: background-color 140ms, opacity 200ms; }
.pvac-row[data-dim] { opacity: 0.35; }
.pvac-row:focus-visible { outline: 2px solid var(--ui-pvac-focus); outline-offset: -2px; }
.pvac-name { display: flex; align-items: center; gap: 8px; min-width: 0; }
.pvac-state { display: grid; place-items: center; width: 16px; height: 14px; flex-shrink: 0; color: var(--ui-pvac-muted); transition: color 240ms; }
.pvac-state svg { animation: pvac-pop 240ms var(--ui-pvac-ease) backwards; }
.pvac-row[data-state='running'] .pvac-state { color: var(--ui-pvac-mark); }
.pvac-row[data-state='waiting'] .pvac-state { color: var(--ui-pvac-faint); }
.pvac-state .pvac-spin { animation: pvac-spin 0.9s linear infinite; }
.pvac-icon { display: grid; place-items: center; flex-shrink: 0; color: var(--ui-pvac-muted); }
.pvac-step { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ui-pvac-ink); transition: color 240ms; }
.pvac-row[data-state='waiting'] .pvac-step { color: var(--ui-pvac-text); }
.pvac-track { position: relative; }
.pvac-bar { position: absolute; top: 9px; height: 14px; border-radius: 4px; }
.pvac-ghost { border: 1px dashed var(--ui-pvac-ghost-edge); }
.pvac-expected { background: var(--ui-pvac-expected-bg); box-shadow: inset 0 0 0 0.5px var(--ui-pvac-expected-edge); animation: pvac-fade 320ms ease backwards; }
.pvac-expected[data-rest] { border-radius: 0 4px 4px 0; animation: none; }
.pvac-actual { overflow: hidden; background: var(--ui-pvac-actual-bg); box-shadow: inset 0 0 0 0.5px var(--ui-pvac-actual-edge); }
.pvac-over { --ui-pvac-actual-edge: var(--ui-pvac-over-edge); overflow: hidden; border-radius: 0 4px 4px 0; background: linear-gradient(var(--ui-pvac-over-bg), var(--ui-pvac-over-bg)), var(--ui-pvac-card); box-shadow: inset 0 0 0 0.5px var(--ui-pvac-over-edge); animation: pvac-fade 200ms ease backwards; }
/* A running bar: a dark sweep along it and a pulsing glow at its leading edge */
.pvac-bar[data-live]::before { content: ''; position: absolute; inset: 0 0 0 -60px; background: linear-gradient(90deg, transparent, var(--ui-pvac-card), transparent) no-repeat; background-size: 60px 100%; opacity: 0.7; animation: pvac-sweep 1.5s linear infinite; }
.pvac-bar[data-live]::after { content: ''; position: absolute; top: 0; right: 0; bottom: 0; width: 28px; max-width: 100%; background: linear-gradient(90deg, transparent, var(--ui-pvac-actual-edge)); animation: pvac-glow 1.1s ease-in-out infinite alternate; }
.pvac-label { position: absolute; top: 7px; display: flex; align-items: center; gap: 5px; height: 18px; padding: 0 4px; border-radius: 4px; font-size: 12px; line-height: 16px; color: var(--ui-pvac-text); background: var(--ui-pvac-card); white-space: nowrap; font-variant-numeric: tabular-nums; }
.pvac-label > span:first-child { color: var(--ui-pvac-ink); }
.pvac-row[data-state='waiting'] .pvac-label > span:first-child { color: var(--ui-pvac-faint); }
.pvac-delta { padding: 0 4px; border-radius: 4px; font-weight: 500; animation: pvac-pop 220ms var(--ui-pvac-ease) backwards; }
.pvac-delta[data-tone='ok'] { color: var(--ui-pvac-ok-ink); background: var(--ui-pvac-ok-bg); }
.pvac-delta[data-tone='over'] { color: var(--ui-pvac-over-ink); background: var(--ui-pvac-over-bg); }

.pvac-foot { display: flex; align-items: center; gap: 14px; height: 40px; padding-left: 16px; border-top: 1px solid var(--ui-pvac-line); font-size: 12px; line-height: 16px; color: var(--ui-pvac-muted); }
.pvac-key { display: flex; align-items: center; gap: 6px; }
.pvac-key::before { content: ''; width: 14px; height: 8px; border-radius: 2.5px; }
.pvac-key[data-k='plan']::before { border: 1px dashed var(--ui-pvac-ghost-edge); }
.pvac-key[data-k='actual']::before { background: var(--ui-pvac-actual-bg); box-shadow: inset 0 0 0 0.5px var(--ui-pvac-actual-edge); }
.pvac-key[data-k='over']::before { background: var(--ui-pvac-over-bg); box-shadow: inset 0 0 0 0.5px var(--ui-pvac-over-edge); }

/* Narrow: a slimmer name column, no task, icons or key, every other axis label */
.pvac[data-narrow] .pvac-body { --pvac-name-w: 110px; }
.pvac[data-narrow] .pvac-task, .pvac[data-narrow] .pvac-icon, .pvac[data-narrow] .pvac-key { display: none; }
.pvac[data-narrow] .pvac-tick:not([data-odd]) > span { display: none; }
.pvac[data-narrow] .pvac-head { flex-wrap: wrap; }

@keyframes pvac-spin { to { transform: rotate(360deg); } }
@keyframes pvac-sweep { to { transform: translateX(100%); } }
@keyframes pvac-glow { from { opacity: 0.45; } to { opacity: 1; } }
@keyframes pvac-shimmer { to { transform: translateX(66.6667%); } }
@keyframes pvac-fade { from { opacity: 0; } }
@keyframes pvac-pop { from { opacity: 0; transform: scale(0.6); } }
@media (prefers-reduced-motion: reduce) {
  .pvac { transition: none; }
  .pvac *, .pvac *::before, .pvac *::after { animation: none !important; transition: none !important; }
}
</style>

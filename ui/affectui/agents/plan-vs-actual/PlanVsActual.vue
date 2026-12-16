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

// The axis runs a minute past the later finish, in half-minute steps
const AXIS_PAD = 60_000
const AXIS_STEP = 30_000
const ROW_H = 32
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue'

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
      row = { step, state: 'done', planStart, planEnd, start: step.start, end: step.end, over: step.end - step.start > step.plan }
    }
    else if (step.start != null) {
      const end = Math.max(now, step.start + step.plan)
      row = { step, state: 'running', planStart, planEnd, start: step.start, end, over: now - step.start > step.plan }
    }
    else {
      const start = Math.max(now, ...deps.map(d => d.end))
      row = { step, state: 'waiting', planStart, planEnd, start, end: start + step.plan, over: false }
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

const status = computed(() => {
  const g = gap.value
  if (Math.abs(g) < 1000) return { tone: 'even', text: finished.value ? 'On time' : 'On plan' }
  if (g < 0) return { tone: 'ok', text: `${Math.round(-g / 1000)}s ${finished.value ? 'early' : 'ahead'}` }
  return { tone: 'over', text: `${delta(g)} ${finished.value ? 'late' : 'behind'}` }
})

const range = computed(() => Math.ceil((Math.max(planTotal.value, eta.value) + AXIS_PAD) / AXIS_STEP) * AXIS_STEP)
const pct = (ms: number) => `${(ms / range.value) * 100}%`
const ticks = computed(() => {
  const list: number[] = []
  for (let t = AXIS_STEP; t < range.value; t += AXIS_STEP) list.push(t)
  return list
})

const hasCost = computed(() => props.budget != null || props.steps.some(s => s.cost != null))
const cost = computed(() => props.steps.reduce((s, x) => s + (x.cost ?? 0), 0))

function label(r: Row) {
  if (r.state === 'done') return props.formatTime(r.end - r.start)
  if (r.state === 'running') return props.formatTime(props.now - r.start)
  return props.formatTime(r.step.plan)
}

function aria(r: Row) {
  const c = r.step.cost != null ? `, ${props.formatCost(r.step.cost)}` : ''
  const f = props.formatTime
  if (r.state === 'done') {
    const d = r.end - r.start - r.step.plan
    const word = Math.abs(d) < 1000 ? '' : d > 0 ? `, ${Math.round(d / 1000)}s over` : `, ${Math.round(-d / 1000)}s under`
    return `${r.step.title}: took ${f(r.end - r.start)}, planned ${f(r.step.plan)}${word}${c}`
  }
  if (r.state === 'running') return `${r.step.title}: running for ${f(props.now - r.start)} of ${f(r.step.plan)} planned${c}`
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
  <section ref="root" class="pvac" :data-narrow="narrow || undefined" :aria-labelledby="`${uid}-title`">
    <header class="pvac-head">
      <span class="pvac-mark" aria-hidden="true">
        <svg viewBox="0 0 16 16" width="16" height="16"><rect x="2" y="2" width="7" height="3" rx="1.5" /><rect x="5" y="6" width="8" height="3" rx="1.5" opacity="0.6" /><rect x="9" y="10" width="6" height="3" rx="1.5" opacity="0.32" /></svg>
      </span>
      <span :id="`${uid}-title`" class="pvac-title" :title="title">{{ title }}</span>
      <span v-if="task" class="pvac-task" :title="task">{{ task }}</span>
      <dl class="pvac-stats">
        <div>
          <dt>Time</dt>
          <dd><b :data-live="!finished || undefined">{{ formatTime(now) }}</b> <span>/ {{ formatTime(planTotal) }}</span></dd>
        </div>
        <div v-if="hasCost">
          <dt>Cost</dt>
          <dd><b :data-live="!finished || undefined">{{ formatCost(cost) }}</b><span v-if="budget != null"> / {{ formatCost(budget) }}</span></dd>
        </div>
      </dl>
      <span class="pvac-status" :data-tone="status.tone" role="status">{{ status.text }}</span>
    </header>

    <div class="pvac-body">
      <div class="pvac-cols" aria-hidden="true">
        <span class="pvac-step-head">Step</span>
      </div>

      <div ref="chart" class="pvac-chart" aria-hidden="true">
        <span v-for="(t, i) in ticks" :key="t" class="pvac-tick" :data-odd="i % 2 === 0 || undefined" :style="{ left: pct(t) }">
          <span>{{ formatTime(t) }}</span>
        </span>
        <span
          v-if="Math.abs(gap) >= 1000"
          class="pvac-gap"
          :data-tone="gap > 0 ? 'over' : 'ok'"
          :style="{ left: pct(Math.min(eta, planTotal)), width: pct(Math.abs(gap)) }"
        />
        <span class="pvac-line pvac-plan-line" :style="{ left: pct(planTotal) }">
          <span class="pvac-chip" :data-side="planFirst && Math.abs(gap) >= 1000 ? 'left' : 'right'">Plan {{ formatTime(planTotal) }}</span>
        </span>
        <span v-if="Math.abs(gap) >= 1000" class="pvac-line pvac-eta-line" :data-tone="gap > 0 ? 'over' : 'ok'" :style="{ left: pct(eta) }">
          <span class="pvac-chip" :data-tone="gap > 0 ? 'over' : 'ok'" :data-side="planFirst ? 'right' : 'left'">ETA {{ formatTime(eta) }}</span>
        </span>
        <span v-if="!finished" class="pvac-now" :style="{ left: pct(now) }" />
        <svg v-if="links.length" class="pvac-links" :width="chartW" :height="rows.length * ROW_H">
          <path v-for="l in links" :key="l.key" :d="linkPath(l)" />
        </svg>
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
              <svg v-if="r.state === 'done'" viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 7.3l2.4 2.4 4.6-5" /></svg>
              <svg v-else-if="r.state === 'running'" class="pvac-spin" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="10" cy="10" r="6.5" opacity="0.25" /><path d="M10 3.5a6.5 6.5 0 0 1 6.5 6.5" /></svg>
              <svg v-else viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2 2"><circle cx="7" cy="7" r="4.5" /></svg>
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
              :style="{ left: pct(r.start), width: pct(r.end - r.start) }"
            />
            <span
              v-else-if="r.state === 'running' && r.end > now"
              class="pvac-bar pvac-expected"
              data-rest
              :style="{ left: pct(now), width: pct(r.end - now) }"
            />
            <!-- What really happened, the part past the plan in amber -->
            <span
              v-if="r.state !== 'waiting'"
              class="pvac-bar pvac-actual"
              :data-live="r.state === 'running' || undefined"
              :style="{ left: pct(r.start), width: pct(Math.min(r.state === 'done' ? r.end : now, r.start + r.step.plan) - r.start) }"
            />
            <span
              v-if="r.over"
              class="pvac-bar pvac-over"
              :data-live="r.state === 'running' || undefined"
              :style="{ left: pct(r.start + r.step.plan), width: pct((r.state === 'done' ? r.end : now) - r.start - r.step.plan) }"
            />
            <span class="pvac-bar pvac-ghost" :style="{ left: pct(r.planStart), width: pct(r.step.plan) }" />
            <span class="pvac-label" :style="{ left: `calc(${pct(Math.max(r.end, r.planEnd))} + 3px)` }">
              {{ label(r) }}
              <span
                v-if="r.state === 'done' && Math.abs(r.end - r.start - r.step.plan) >= 1000"
                class="pvac-delta"
                :data-tone="r.end - r.start > r.step.plan ? 'over' : 'ok'"
              >{{ delta(r.end - r.start - r.step.plan) }}</span>
            </span>
          </span>
        </div>
      </div>
    </div>

    <footer class="pvac-foot" aria-hidden="true">
      <span class="pvac-key"><i data-k="plan" />Plan</span>
      <span class="pvac-key"><i data-k="actual" />Actual</span>
      <span class="pvac-key"><i data-k="over" />Over plan</span>
    </footer>
  </section>
</template>

<style>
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
  --ui-pvac-now-dot: #0060e2;
  --ui-pvac-ghost-edge: rgba(0, 0, 0, 0.26);
  --ui-pvac-expected-bg: rgba(0, 0, 0, 0.035);
  --ui-pvac-expected-edge: rgba(0, 0, 0, 0.07);
  --ui-pvac-actual-bg: color-mix(in srgb, #a651f0 10%, transparent);
  --ui-pvac-actual-edge: color-mix(in srgb, #a651f0 30%, transparent);
  --ui-pvac-actual-glow: color-mix(in srgb, #a651f0 42%, transparent);
  --ui-pvac-over-bg: color-mix(in srgb, #f28a2e 15%, transparent);
  --ui-pvac-over-edge: color-mix(in srgb, #f28a2e 42%, transparent);
  --ui-pvac-over-ink: #b25e00;
  --ui-pvac-ok-bg: color-mix(in srgb, #5fc88a 10%, transparent);
  --ui-pvac-ok-ink: #007d2ee0;
  --ui-pvac-ok-line: color-mix(in srgb, #5fc88a 70%, transparent);
  --ui-pvac-shine: rgba(255, 255, 255, 0.7);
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
}
.dark .pvac, [data-theme='dark'] .pvac {
  --ui-pvac-ink: rgba(255, 255, 255, 0.9);
  --ui-pvac-strong: #fff;
  --ui-pvac-text: rgba(255, 255, 255, 0.62);
  --ui-pvac-muted: rgba(255, 255, 255, 0.45);
  --ui-pvac-faint: rgba(255, 255, 255, 0.28);
  --ui-pvac-card: #1c1c1e;
  --ui-pvac-line: rgba(255, 255, 255, 0.08);
  --ui-pvac-grid: rgba(255, 255, 255, 0.05);
  --ui-pvac-chip: rgba(255, 255, 255, 0.08);
  --ui-pvac-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --ui-pvac-mark: #4fb0fe;
  --ui-pvac-now: rgba(79, 176, 254, 0.6);
  --ui-pvac-now-dot: #4fb0fe;
  --ui-pvac-ghost-edge: rgba(255, 255, 255, 0.3);
  --ui-pvac-expected-bg: rgba(255, 255, 255, 0.06);
  --ui-pvac-expected-edge: rgba(255, 255, 255, 0.08);
  --ui-pvac-actual-bg: color-mix(in srgb, #a87ff0 22%, transparent);
  --ui-pvac-actual-edge: color-mix(in srgb, #a87ff0 40%, transparent);
  --ui-pvac-actual-glow: color-mix(in srgb, #a87ff0 60%, transparent);
  --ui-pvac-over-bg: color-mix(in srgb, #f2a15c 22%, transparent);
  --ui-pvac-over-edge: color-mix(in srgb, #f2a15c 48%, transparent);
  --ui-pvac-over-ink: #ffb35c;
  --ui-pvac-ok-bg: color-mix(in srgb, #5fc88a 18%, transparent);
  --ui-pvac-ok-ink: #5fc88a;
  --ui-pvac-ok-line: color-mix(in srgb, #5fc88a 70%, transparent);
  --ui-pvac-shine: rgba(255, 255, 255, 0.25);
  --ui-pvac-focus: rgba(77, 141, 255, 0.8);
}

.pvac-head { display: flex; align-items: center; gap: 8px; min-height: 47px; padding: 0 14px 0 16px; border-bottom: 1px solid var(--ui-pvac-line); }
.pvac-mark { display: grid; place-items: center; width: 16px; height: 16px; flex-shrink: 0; color: var(--ui-pvac-mark); }
.pvac-mark svg { fill: currentColor; }
.pvac-title { flex-shrink: 0; font-weight: 500; color: var(--ui-pvac-strong); white-space: nowrap; }
.pvac-task { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ui-pvac-muted); }
.pvac-stats { display: flex; gap: 14px; margin: 0 0 0 auto; padding-left: 8px; font-size: 12px; line-height: 16px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.pvac-stats > div { display: flex; gap: 7px; }
.pvac-stats dt { color: var(--ui-pvac-muted); }
.pvac-stats dd { margin: 0; font-weight: 500; color: var(--ui-pvac-muted); }
.pvac-stats dd span { font-weight: 400; }
.pvac-stats b { font-weight: 500; color: var(--ui-pvac-ink); }
.pvac-stats b[data-live] {
  background: linear-gradient(90deg, var(--ui-pvac-ink) 0%, var(--ui-pvac-ink) 38%, var(--ui-pvac-faint) 50%, var(--ui-pvac-ink) 62%, var(--ui-pvac-ink) 100%);
  background-size: 300% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: pvac-shimmer 2.4s linear infinite;
}
.pvac-status { flex-shrink: 0; height: 22px; padding: 0 10px; border-radius: 6px; font-size: 12px; line-height: 22px; font-weight: 500; color: var(--ui-pvac-text); background: var(--ui-pvac-chip); white-space: nowrap; transition: background-color 300ms ease, color 300ms ease; }
.pvac-status[data-tone='ok'] { color: var(--ui-pvac-ok-ink); background: var(--ui-pvac-ok-bg); }
.pvac-status[data-tone='over'] { color: var(--ui-pvac-over-ink); background: var(--ui-pvac-over-bg); }

.pvac-body { --pvac-name-w: 218px; position: relative; }
.pvac-cols { height: 30px; padding-left: 16px; border-bottom: 1px solid var(--ui-pvac-line); }
.pvac-step-head { font-size: 10px; line-height: 30px; font-weight: 500; letter-spacing: 0.06em; text-transform: uppercase; color: var(--ui-pvac-muted); }
.pvac-chart { position: absolute; top: 0; bottom: -8px; left: var(--pvac-name-w); right: 16px; pointer-events: none; }
.pvac-tick { position: absolute; top: 0; bottom: 8px; width: 1px; background: var(--ui-pvac-grid); transition: left 500ms var(--ui-pvac-ease); }
.pvac-tick > span { position: absolute; top: 7px; left: 6px; font-size: 12px; line-height: 16px; color: var(--ui-pvac-muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
.pvac-gap { position: absolute; top: 30px; bottom: 8px; background: var(--ui-pvac-ok-bg); opacity: 0.6; transition: left 300ms var(--ui-pvac-ease), width 300ms var(--ui-pvac-ease); }
.pvac-gap[data-tone='over'] { background: var(--ui-pvac-over-bg); opacity: 0.4; }
.pvac-line { position: absolute; top: 30px; bottom: 0; width: 0; transition: left 300ms var(--ui-pvac-ease); }
.pvac-plan-line { border-left: 1px dashed var(--ui-pvac-faint); }
.pvac-eta-line { border-left: 1px solid var(--ui-pvac-ok-line); }
.pvac-eta-line[data-tone='over'] { border-color: var(--ui-pvac-over-edge); }
.pvac-chip { position: absolute; bottom: -20px; height: 20px; padding: 0 6px; font-size: 12px; line-height: 20px; font-weight: 500; color: var(--ui-pvac-text); background: var(--ui-pvac-chip); white-space: nowrap; font-variant-numeric: tabular-nums; z-index: 1; }
.pvac-chip[data-side='right'] { left: 0; border-radius: 0 5px 5px 5px; }
.pvac-chip[data-side='left'] { right: 0; border-radius: 5px 0 5px 5px; }
.pvac-chip[data-tone='ok'] { color: var(--ui-pvac-ok-ink); background: var(--ui-pvac-ok-bg); }
.pvac-chip[data-tone='over'] { color: var(--ui-pvac-over-ink); background: var(--ui-pvac-over-bg); }
.pvac-now { position: absolute; top: 30px; bottom: 8px; width: 1px; margin-left: -0.5px; background: var(--ui-pvac-now); transition: left 120ms linear; z-index: 2; }
.pvac-now::before { content: ''; position: absolute; top: -3px; left: -2.5px; width: 6px; height: 6px; border-radius: 50%; background: var(--ui-pvac-now-dot); }
.pvac-links { position: absolute; top: 30px; left: 0; overflow: visible; z-index: 3; }
.pvac-links path { fill: none; stroke: var(--ui-pvac-muted); stroke-width: 1; stroke-dasharray: 3 2; animation: pvac-fade 200ms ease; }

.pvac-rows { position: relative; padding-bottom: 4px; }
.pvac-row { position: relative; display: flex; height: 32px; outline: none; transition: opacity 200ms ease; }
.pvac-row[data-dim] { opacity: 0.35; }
.pvac-row:focus-visible { box-shadow: inset 2px 0 0 var(--ui-pvac-focus); }
.pvac-name { display: flex; align-items: center; gap: 8px; flex-shrink: 0; width: var(--pvac-name-w); padding: 0 12px 0 16px; min-width: 0; }
.pvac-state { display: grid; place-items: center; width: 16px; height: 14px; flex-shrink: 0; color: var(--ui-pvac-muted); }
.pvac-row[data-state='running'] .pvac-state { color: var(--ui-pvac-mark); }
.pvac-row[data-state='waiting'] .pvac-state { color: var(--ui-pvac-faint); }
.pvac-spin { animation: pvac-spin 900ms linear infinite; }
.pvac-icon { display: grid; place-items: center; flex-shrink: 0; color: var(--ui-pvac-muted); }
.pvac-step { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ui-pvac-ink); }
.pvac-row[data-state='waiting'] .pvac-step { color: var(--ui-pvac-text); }
.pvac-track { position: relative; flex: 1; margin-right: 16px; }
.pvac-bar { position: absolute; top: 9px; height: 14px; border-radius: 4px; transition: left 360ms var(--ui-pvac-ease), width 360ms var(--ui-pvac-ease); }
.pvac-bar[data-live], .pvac-expected[data-rest] { transition: left 120ms linear, width 120ms linear; }
.pvac-ghost { border: 1px dashed var(--ui-pvac-ghost-edge); }
.pvac-expected { background: var(--ui-pvac-expected-bg); box-shadow: inset 0 0 0 0.5px var(--ui-pvac-expected-edge); }
.pvac-expected[data-rest] { border-radius: 0 4px 4px 0; }
.pvac-actual { overflow: hidden; background: var(--ui-pvac-actual-bg); box-shadow: inset 0 0 0 0.5px var(--ui-pvac-actual-edge); }
.pvac-over { overflow: hidden; border-radius: 0 4px 4px 0; background: linear-gradient(var(--ui-pvac-over-bg), var(--ui-pvac-over-bg)), var(--ui-pvac-card); box-shadow: inset 0 0 0 0.5px var(--ui-pvac-over-edge); }
/* A sheen sweeping along a running bar and a glow at its leading edge */
.pvac-actual[data-live]::before, .pvac-over[data-live]::before { content: ''; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 30%, var(--ui-pvac-shine) 50%, transparent 70%); background-size: 250% 100%; animation: pvac-sheen 2s ease-in-out infinite; }
.pvac-actual[data-live]::after { content: ''; position: absolute; inset: 0 0 0 auto; width: 48px; max-width: 100%; background: linear-gradient(90deg, transparent, var(--ui-pvac-actual-glow)); }
.pvac-over[data-live]::after { content: ''; position: absolute; inset: 0 0 0 auto; width: 32px; max-width: 100%; background: linear-gradient(90deg, transparent, var(--ui-pvac-over-edge)); }
.pvac-row:has(.pvac-over[data-live]) .pvac-actual[data-live]::after { display: none; }
.pvac-label { position: absolute; top: 7px; display: inline-flex; align-items: center; gap: 5px; height: 18px; padding: 0 4px; border-radius: 4px; font-size: 12px; line-height: 16px; color: var(--ui-pvac-ink); background: var(--ui-pvac-card); white-space: nowrap; font-variant-numeric: tabular-nums; transition: left 360ms var(--ui-pvac-ease); z-index: 1; }
.pvac-row[data-state='running'] .pvac-label { transition: left 120ms linear; }
.pvac-row[data-state='waiting'] .pvac-label { color: var(--ui-pvac-faint); }
.pvac-delta { padding: 0 4px; border-radius: 4px; font-weight: 500; animation: pvac-fade 300ms ease; }
.pvac-delta[data-tone='ok'] { color: var(--ui-pvac-ok-ink); background: var(--ui-pvac-ok-bg); }
.pvac-delta[data-tone='over'] { color: var(--ui-pvac-over-ink); background: var(--ui-pvac-over-bg); }

.pvac-foot { display: flex; align-items: center; gap: 14px; height: 40px; padding: 0 16px; border-top: 1px solid var(--ui-pvac-line); font-size: 12px; line-height: 16px; color: var(--ui-pvac-muted); }
.pvac-key { display: inline-flex; align-items: center; gap: 7px; }
.pvac-key i { width: 22px; height: 10px; border-radius: 3px; }
.pvac-key i[data-k='plan'] { border: 1px dashed var(--ui-pvac-ghost-edge); }
.pvac-key i[data-k='actual'] { background: var(--ui-pvac-actual-bg); box-shadow: inset 0 0 0 0.5px var(--ui-pvac-actual-edge); }
.pvac-key i[data-k='over'] { background: var(--ui-pvac-over-bg); box-shadow: inset 0 0 0 0.5px var(--ui-pvac-over-edge); }

/* Narrow: a slimmer name column, no task, icons or key, every other axis label */
.pvac[data-narrow] .pvac-body { --pvac-name-w: 140px; }
.pvac[data-narrow] .pvac-task, .pvac[data-narrow] .pvac-icon, .pvac[data-narrow] .pvac-key { display: none; }
.pvac[data-narrow] .pvac-tick:not([data-odd]) > span { display: none; }
.pvac[data-narrow] .pvac-head { flex-wrap: wrap; padding-top: 8px; padding-bottom: 8px; }

@keyframes pvac-spin { to { transform: rotate(360deg); } }
@keyframes pvac-sheen { 0% { background-position: 120% 0; } 100% { background-position: -20% 0; } }
@keyframes pvac-shimmer { from { background-position: 100% 0; } to { background-position: 0% 0; } }
@keyframes pvac-fade { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .pvac *, .pvac *::before, .pvac *::after { animation: none !important; transition: none !important; }
  .pvac-actual[data-live]::after, .pvac-over[data-live]::after { display: none; }
}
</style>

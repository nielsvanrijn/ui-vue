<script lang="ts">
export type UsageMetric = 'tokens' | 'cost' | 'requests'
export type UsageValues = Partial<Record<UsageMetric, number>>

export interface UsageModel {
  id: string
  name: string
  usage: UsageValues
  /** What its usage went into, per task kind */
  tasks?: Record<string, UsageValues>
}

export interface UsageCompany {
  id: string
  name: string
  /** Iconify name for its logo – or use the logo slot */
  logo?: string
  logoColor?: string
  /** The palette in order by default */
  color?: string
  models: UsageModel[]
}

export interface UsageKind { label: string, color: string, icon?: string }

export interface UsageFormat {
  /** The header total, the card and screen-reader values */
  exact?: (n: number, metric: UsageMetric) => string
  /** Bar values and the axis */
  short?: (n: number, metric: UsageMetric) => string
}

const PALETTE = ['#f04438', '#e8b000', '#5fc88a', '#0190fe', '#8b5cf6', '#f97316']
const SHADES = [100, 50, 26, 14, 8]
const METRIC_LABEL: Record<UsageMetric, string> = { tokens: 'Tokens', cost: 'Cost', requests: 'Requests' }
const UNIT: Record<UsageMetric, string> = { tokens: 'tokens', cost: '', requests: 'requests' }

export const USAGE_KINDS: Record<string, UsageKind> = {
  search: { label: 'Search', color: '#f04438', icon: 'i-lucide-search' },
  analyze: { label: 'Analyze', color: '#e8b000', icon: 'i-lucide-chart-column' },
  code: { label: 'Code', color: '#5fc88a', icon: 'i-lucide-code-xml' },
  test: { label: 'Test', color: '#0190fe', icon: 'i-lucide-flask-conical' },
  plan: { label: 'Plan', color: '#8b5cf6', icon: 'i-lucide-list-checks' },
  read: { label: 'Read', color: '#14b8a6', icon: 'i-lucide-book-open' },
  write: { label: 'Write', color: '#f97316', icon: 'i-lucide-pen-line' },
  check: { label: 'Check', color: '#64748b', icon: 'i-lucide-circle-check' },
}

const safe = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0)

function compact(n: number, digits = 2) {
  const units = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'k']] as const
  for (const [v, s] of units) {
    if (n >= v * 0.9995) {
      const x = n / v
      return `${x >= 100 ? Math.round(x) : x >= 10 ? +x.toFixed(1) : +x.toFixed(digits)}${s}`
    }
  }
  return String(Math.round(n))
}
/** Bar values and the axis */
function short(m: UsageMetric, n: number) {
  if (m === 'cost') {
    if (n >= 1000) return `$${compact(n)}`
    if (n >= 10 || n === 0) return `$${Math.round(n)}`
    return `$${+n.toFixed(1)}`
  }
  return compact(n, m === 'requests' ? 1 : 2)
}
/** Exact values: the header total and the card */
function exact(m: UsageMetric, n: number) {
  if (m === 'cost') return n >= 100000 ? `$${compact(n)}` : `$${n.toFixed(2)}`
  if (m === 'requests') return Math.round(n).toLocaleString('en-US')
  return compact(n)
}
function niceAxis(max: number) {
  if (max <= 0) return 1
  const half = max / 2
  const mag = 10 ** Math.floor(Math.log10(half))
  const step = ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(s => s * mag >= half) ?? 10) * mag
  return step * 2
}
</script>

<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import RollNumber from './RollNumber.vue'

export interface ModelUsageProps {
  companies: UsageCompany[]
  /** The measures to switch between – one alone hides the switch */
  metrics?: UsageMetric[]
  defaultMetric?: UsageMetric
  /** The period's name above the total */
  title?: string
  /** Last period's totals – adds "+38% since last week" */
  previous?: UsageValues
  since?: string
  /** Names, colors and icons for task kinds of your own, or to change the built-in ones */
  kinds?: Record<string, UsageKind>
  /** Number formats in place of the built-in ones */
  format?: UsageFormat
  /** Accessible name – the title by default */
  ariaLabel?: string
  /** Company id whose bar is outlined as picked */
  selected?: string | null
  /** The hover card – off while something else covers the chart */
  tooltip?: boolean
  /** A bar was clicked or pressed; bars show a pointer when this is set */
  onSelect?: (company: UsageCompany, index: number, bar: HTMLElement) => void
}

const props = withDefaults(defineProps<ModelUsageProps>(), {
  metrics: () => ['tokens', 'cost', 'requests'],
  title: 'This week',
  since: 'last week',
  tooltip: true,
})
defineSlots<{
  /** A company's logo, under its bar, in the card and above the tasks */
  logo?: (props: { company: UsageCompany }) => unknown
}>()

const uid = useId()
const fmtExact = (m: UsageMetric, n: number) => (props.format?.exact ?? ((x, mm) => exact(mm, x)))(n, m)
const fmtShort = (m: UsageMetric, n: number) => (props.format?.short ?? ((x, mm) => short(mm, x)))(n, m)
const metric = ref<UsageMetric>(props.defaultMetric && props.metrics.includes(props.defaultMetric) ? props.defaultMetric : props.metrics[0] ?? 'tokens')
const kindsAll = computed(() => ({ ...USAGE_KINDS, ...props.kinds }))

// Model order comes from the first measure and stays when switching
const firstMetric = computed(() => props.metrics[0] ?? 'tokens')
const bars = computed(() => props.companies.map((c, ci) => {
  const color = c.color ?? PALETTE[ci % PALETTE.length]!
  const models = (c.models ?? []).slice().sort((a, b) => safe(b.usage?.[firstMetric.value]) - safe(a.usage?.[firstMetric.value]))
    .map((m, mi) => ({ ...m, value: safe(m.usage?.[metric.value]), shade: SHADES[Math.min(mi, SHADES.length - 1)]! }))
  const sum = models.reduce((n, m) => n + m.value, 0)
  return { company: c, color, models, sum }
}))
const grand = computed(() => bars.value.reduce((n, b) => n + b.sum, 0))
const axisMax = computed(() => niceAxis(Math.max(0, ...bars.value.map(b => b.sum))))
const pctOf = (v: number) => `${(v / axisMax.value) * 100}%`

const prev = computed(() => safe(props.previous?.[metric.value]))
const delta = computed(() => (prev.value ? Math.round(((grand.value - prev.value) / prev.value) * 100) : null))

// Lighter shades are the colour mixed into the card
const shadeOf = (color: string, shade: number) => (shade >= 100 ? color : `color-mix(in srgb, ${color} ${shade}%, var(--mus-bg))`)
const sharePct = (v: number, sum: number) => {
  if (!sum || !v) return '0%'
  const p = (v / sum) * 100
  return p < 1 ? '<1%' : `${Math.round(p)}%`
}

// The bar in focus or under the pointer; the card keeps the last one while it fades out
const active = ref<number | null>(null)
const shown = ref<number | null>(null)
const activeBar = computed(() => (active.value == null ? null : bars.value[active.value] ?? null))
const cardBar = computed(() => (shown.value == null ? null : bars.value[shown.value] ?? null))
function setActive(i: number | null) {
  active.value = i
  if (i != null) shown.value = i
}
const cursor = ref(0)
const barRefs = ref<HTMLButtonElement[]>([])
function focusBar(i: number) {
  cursor.value = i
  setActive(i)
  nextTick(() => barRefs.value[i]?.focus())
}
function onChartKey(e: KeyboardEvent) {
  const n = bars.value.length
  if (!n) return
  if (e.key === 'ArrowRight') { e.preventDefault(); focusBar((cursor.value + 1) % n) }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); focusBar((cursor.value - 1 + n) % n) }
  else if (e.key === 'Home') { e.preventDefault(); focusBar(0) }
  else if (e.key === 'End') { e.preventDefault(); focusBar(n - 1) }
  else if (e.key === 'Escape') setActive(null)
}
const cardStyle = computed(() => {
  const i = shown.value ?? 0
  const n = Math.max(1, bars.value.length)
  const off = active.value != null ? 44 : 40
  const right = i >= n / 2
  return { left: `${((i + 0.5) / n) * 100}%`, transform: `translate(${right ? `calc(-100% - ${off}px)` : `${off}px`}, -50%)` }
})

// Tasks: across all models, or the company in focus
const tasks = computed(() => {
  const source = activeBar.value ? [activeBar.value] : bars.value
  const sums = new Map<string, number>()
  for (const b of bars.value) for (const m of b.models) for (const k of Object.keys(m.tasks ?? {})) if (!sums.has(k)) sums.set(k, 0)
  for (const b of source) for (const m of b.models) for (const [k, v] of Object.entries(m.tasks ?? {})) sums.set(k, (sums.get(k) ?? 0) + safe(v?.[metric.value]))
  const all = [...sums.values()].reduce((n, v) => n + v, 0)
  return [...sums.entries()].map(([k, v]) => {
    const kind = kindsAll.value[k]
    return { key: k, label: kind?.label ?? k, color: kind?.color ?? '#9ca3af', icon: kind?.icon, value: v, pct: all ? (v / all) * 100 : 0 }
  })
})

const metricRefs = ref<HTMLButtonElement[]>([])
function onMetricKey(e: KeyboardEvent) {
  const n = props.metrics.length
  const i = props.metrics.indexOf(metric.value)
  let next = -1
  if (e.key === 'ArrowRight') next = (i + 1) % n
  else if (e.key === 'ArrowLeft') next = (i - 1 + n) % n
  if (next < 0) return
  e.preventDefault()
  metric.value = props.metrics[next]!
  metricRefs.value[next]?.focus()
}

const unit = computed(() => UNIT[metric.value])
const barLabel = (b: (typeof bars.value)[number]) => `${b.company.name}: ${fmtExact(metric.value, b.sum)}${unit.value ? ` ${unit.value}` : ''}`
const slotBars = ref<HTMLElement[]>([])
function pick(i: number) {
  const b = bars.value[i]
  if (b && slotBars.value[i]) props.onSelect?.(b.company, i, slotBars.value[i]!)
}
const emptyText = computed(() => `No usage ${props.title.toLowerCase()}`)
</script>

<template>
  <section class="mus @container w-full min-w-0" :aria-label="ariaLabel" :aria-labelledby="ariaLabel ? undefined : `${uid}-t`">
    <header class="mus-head">
      <div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
        <p :id="`${uid}-t`" class="m-0">{{ title }}</p>
        <p class="m-0 flex flex-wrap items-center gap-x-2 gap-y-1">
          <b class="font-medium text-(--mus-strong) tabular-nums"><RollNumber :value="fmtExact(metric, grand)" /></b>
          <span v-if="delta != null" class="mus-delta" :data-down="delta < 0 || undefined">{{ delta > 0 ? '+' : '' }}<RollNumber :value="`${delta}%`" /> since {{ since }}</span>
        </p>
      </div>
      <div v-if="metrics.length > 1" class="mus-metrics" role="group" aria-label="Measure" @keydown="onMetricKey">
        <button
          v-for="(m, i) in metrics"
          :key="m"
          :ref="(el) => { if (el) metricRefs[i] = el as HTMLButtonElement }"
          type="button"
          class="mus-metric"
          :aria-pressed="metric === m"
          :tabindex="metric === m ? 0 : -1"
          @click="metric = m"
        >
          {{ METRIC_LABEL[m] }}
        </button>
      </div>
    </header>

    <!-- Chart -->
    <div class="mus-chart">
      <div class="pointer-events-none absolute inset-0" aria-hidden="true">
        <span v-for="t in [0, 0.5, 1]" :key="t" class="mus-grid" :style="{ bottom: `${t * 100}%` }">
          <i class="mus-tick tabular-nums"><RollNumber :value="fmtShort(metric, axisMax * t)" /></i>
        </span>
      </div>
      <p v-if="!grand" class="absolute inset-0 m-0 grid place-items-center">
        {{ emptyText }}
      </p>
      <div class="mus-cols absolute inset-0" :style="{ gridTemplateColumns: `repeat(${Math.max(1, bars.length)}, minmax(0, 1fr))` }" role="group" aria-label="Usage per company" @keydown="onChartKey" @mouseleave="setActive(null)">
        <button
          v-for="(b, i) in bars"
          :key="b.company.id"
          :ref="(el) => { if (el) barRefs[i] = el as HTMLButtonElement }"
          type="button"
          class="mus-slot"
          :tabindex="cursor === i ? 0 : -1"
          :aria-label="barLabel(b)"
          :aria-describedby="active === i ? `${uid}-card` : undefined"
          :data-dim="(active !== null && active !== i) || undefined"
          :data-on="active === i || undefined"
          :data-selectable="onSelect ? true : undefined"
          :data-selected="(selected != null && selected === b.company.id) || undefined"
          @click="pick(i)"
          @mouseenter="setActive(i); cursor = i"
          @focus="setActive(i); cursor = i"
          @blur="setActive(null)"
        >
          <span class="mus-value tabular-nums" :style="{ bottom: `calc(${pctOf(b.sum)} + 6px)` }"><RollNumber :value="fmtShort(metric, b.sum)" /></span>
          <span v-if="selected != null && selected === b.company.id" class="mus-ring" :style="{ height: `calc(${pctOf(b.sum)} + 12px)` }" aria-hidden="true" />
          <span :ref="(el) => { if (el) slotBars[i] = el as HTMLElement }" class="mus-bar" :style="{ height: pctOf(b.sum), animationDelay: `${i * 60}ms` }">
            <template v-for="m in b.models" :key="m.id">
              <i v-if="m.value" class="mus-seg" :style="{ flexGrow: m.value, background: shadeOf(b.color, m.shade) }" />
            </template>
          </span>
        </button>
      </div>

      <!-- The card sits beside its bar -->
      <div
        :id="`${uid}-card`"
        role="tooltip"
        class="mus-card"
        :data-show="activeBar && tooltip ? true : undefined"
        :style="cardStyle"
      >
        <template v-if="cardBar">
          <p class="mus-card-head">
            <span class="mus-logo"><slot name="logo" :company="cardBar.company"><UIcon v-if="cardBar.company.logo" :name="cardBar.company.logo" class="size-[13px]" :style="{ color: cardBar.company.logoColor }" /></slot></span>
            <span>{{ cardBar.company.name }}</span>
          </p>
          <ul class="mus-card-list">
            <li v-for="m in cardBar.models" :key="m.id">
              <i :style="{ background: shadeOf(cardBar.color, m.shade) }" />
              <span>{{ m.name }}</span>
              <em class="tabular-nums">{{ sharePct(m.value, cardBar.sum) }}</em>
              <b class="tabular-nums">{{ fmtExact(metric, m.value) }}</b>
            </li>
            <li v-if="!cardBar.models.length"><span>No models</span></li>
          </ul>
          <p class="mus-card-total">
            <span>Total</span>
            <b class="tabular-nums">{{ fmtExact(metric, cardBar.sum) }}</b>
          </p>
        </template>
      </div>
    </div>
    <div class="mus-cols mus-xs" :style="{ gridTemplateColumns: `repeat(${Math.max(1, bars.length)}, minmax(0, 1fr))` }" aria-hidden="true">
      <span
        v-for="(b, i) in bars"
        :key="b.company.id"
        class="mus-x"
        :data-dim="(active !== null && active !== i) || undefined"
        :data-on="active === i || undefined"
        :data-logo="!!b.company.logo || !!$slots.logo || undefined"
      >
        <span class="mus-logo"><slot name="logo" :company="b.company"><UIcon v-if="b.company.logo" :name="b.company.logo" class="size-[13px]" :style="{ color: b.company.logoColor }" /></slot></span>
        <span class="mus-x-name truncate">{{ b.company.name }}</span>
      </span>
    </div>

    <div v-if="tasks.length" class="mus-tasks-wrap">
      <p :id="`${uid}-tasks`" class="mus-tasks-head">
        <template v-if="activeBar">
          Tasks
          <span class="mus-logo mus-logo-sm"><slot name="logo" :company="activeBar.company"><UIcon v-if="activeBar.company.logo" :name="activeBar.company.logo" class="size-3" :style="{ color: activeBar.company.logoColor }" /></slot></span>
          <b>{{ activeBar.company.name }}</b>
        </template>
        <template v-else>Tasks across all models</template>
      </p>
      <ul class="mus-tasks" :aria-labelledby="`${uid}-tasks`">
        <li v-for="t in tasks" :key="t.key" class="mus-task" :data-zero="t.value === 0 || undefined">
          <span class="mus-task-tile" :style="{ '--c': t.color }" aria-hidden="true">
            <UIcon v-if="t.icon" :name="t.icon" class="size-[13px]" />
          </span>
          <span class="min-w-0 flex-1 truncate">{{ t.label }}</span>
          <span class="mus-task-bar" aria-hidden="true"><i :style="{ width: `${t.pct}%`, background: t.color }" /></span>
          <span class="mus-task-pct tabular-nums"><RollNumber :value="`${t.pct > 0 && t.pct < 1 ? '<1' : Math.round(t.pct)}%`" /></span>
          <span class="sr-only">{{ fmtExact(metric, t.value) }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>

<style>
.mus {
  --mus-bg: var(--ui-bg);
  --mus-text: rgb(0 0 0 / 0.61);
  --mus-dim: rgb(0 0 0 / 0.45);
  --mus-soft: rgb(0 0 0 / 0.88);
  --mus-strong: var(--ui-text-highlighted);
  --mus-line: rgb(0 0 0 / 0.06);
  --mus-grid: rgb(0 0 0 / 0.07);
  --mus-track: rgb(0 0 0 / 0.04);
  --mus-pill: rgb(0 0 0 / 0.06);
  --mus-up: #1a7f45;
  --mus-up-bg: rgb(31 168 85 / 0.1);
  --mus-down: #c2341f;
  --mus-down-bg: rgb(240 68 56 / 0.1);
  --mus-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --mus-card-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 8px 24px -6px rgb(0 0 0 / 0.14), 0 2px 4px -2px rgb(0 0 0 / 0.06);
  --mus-accent: var(--ui-primary);
  padding: 18px 20px 14px;
  border-radius: 12px;
  background: var(--mus-bg);
  box-shadow: var(--mus-shadow);
  font-size: 13px;
  line-height: 20px;
  color: var(--mus-text);
}
.dark .mus,
[data-theme='dark'] .mus {
  --mus-bg: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --mus-text: rgb(255 255 255 / 0.62);
  --mus-dim: rgb(255 255 255 / 0.46);
  --mus-soft: rgb(255 255 255 / 0.9);
  --mus-line: rgb(255 255 255 / 0.08);
  --mus-grid: rgb(255 255 255 / 0.08);
  --mus-track: rgb(255 255 255 / 0.06);
  --mus-pill: rgb(255 255 255 / 0.1);
  --mus-up: #5fd08f;
  --mus-up-bg: rgb(95 200 138 / 0.14);
  --mus-down: #ff7a6b;
  --mus-down-bg: rgb(240 68 56 / 0.16);
  --mus-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --mus-card-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 8px 24px -6px rgb(0 0 0 / 0.6);
}

.mus-head { display: flex; align-items: center; gap: 12px; }
.mus-delta {
  padding: 0 6px;
  border-radius: 6px;
  background: var(--mus-up-bg);
  line-height: 22px;
  white-space: nowrap;
  color: var(--mus-up);
  font-variant-numeric: tabular-nums;
}
.mus-delta[data-down] { background: var(--mus-down-bg); color: var(--mus-down); }

.mus-metrics { display: flex; flex-shrink: 0; gap: 2px; }
.mus-metric {
  height: 26px;
  padding: 0 10px;
  border-radius: 6px;
  color: var(--mus-text);
  cursor: pointer;
  transition: color 0.16s;
}
.mus-metric:hover { color: var(--mus-strong); }
.mus-metric[aria-pressed='true'] { background: var(--mus-pill); color: var(--mus-strong); }
.mus-metric:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }

.mus-chart { position: relative; height: 200px; margin: 30px 0 0 44px; }
.mus-grid { position: absolute; inset-inline: 0; height: 1px; border-top: 1px solid var(--mus-grid); }
.mus-tick {
  position: absolute;
  right: calc(100% + 10px);
  top: -9px;
  font-size: 12px;
  font-style: normal;
  line-height: 18px;
  white-space: nowrap;
  color: var(--mus-dim);
}
.mus-cols { display: grid; gap: 12px; padding: 0 8px; }
.mus-slot {
  position: relative;
  display: flex;
  height: 100%;
  align-items: flex-end;
  justify-content: center;
  border-radius: 6px;
  cursor: default;
  outline: none;
  transition: opacity 0.2s;
}
.mus-slot:focus-visible { box-shadow: inset 0 0 0 2px var(--ui-primary); }
.mus-slot[data-dim] { opacity: 0.35; }
.mus-slot[data-selectable] { cursor: pointer; }
/* The picked bar's ring: 6px around the bar, below the baseline too */
.mus-ring {
  position: absolute;
  bottom: -6px;
  left: 50%;
  width: calc(min(64px, 100%) + 12px);
  translate: -50% 0;
  border-radius: 10px;
  box-shadow: 0 0 0 1.5px var(--mus-accent);
  pointer-events: none;
  transition: height 0.76s cubic-bezier(0.65, 0, 0.35, 1);
}
.mus-value {
  position: absolute;
  left: 50%;
  translate: -50% 0;
  font-size: 12px;
  line-height: 16px;
  white-space: nowrap;
  color: var(--mus-dim);
  transition: color 0.2s, opacity 0.2s, bottom 0.76s cubic-bezier(0.65, 0, 0.35, 1);
}
.mus-slot[data-on] .mus-value { color: var(--mus-strong); font-weight: 500; }
.mus-bar {
  display: flex;
  width: min(64px, 100%);
  flex-direction: column-reverse;
  gap: 2px;
  border-radius: 5px 5px 0 0;
  overflow: hidden;
  transition: height 0.76s cubic-bezier(0.65, 0, 0.35, 1);
  animation: mus-rise 760ms cubic-bezier(0.32, 0.72, 0.24, 1) both;
}
@keyframes mus-rise { from { clip-path: inset(100% 0 0); } to { clip-path: inset(0); } }
.mus-seg { flex-basis: 0; min-height: 0; transition: flex-grow 0.76s cubic-bezier(0.65, 0, 0.35, 1); }

.mus-logo { display: inline-grid; flex-shrink: 0; width: 14px; height: 14px; place-items: center; color: var(--mus-strong); }
.mus-logo:empty { display: none; }
.mus-logo-sm { width: 13px; height: 13px; color: inherit; }

.mus-xs { height: 18px; margin: 10px 0 0 44px; }
.mus-x {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: center;
  gap: 5px;
  font-size: 12px;
  line-height: 18px;
  transition: color 0.2s, opacity 0.2s;
}
.mus-x[data-on] { color: var(--mus-strong); font-weight: 500; }
.mus-x[data-dim] { opacity: 0.5; }

.mus-card {
  position: absolute;
  z-index: 10;
  top: 50%;
  width: max-content;
  min-width: 200px;
  max-width: calc(100% - 1rem);
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--mus-bg);
  box-shadow: var(--mus-card-shadow);
  font-size: 12px;
  line-height: 18px;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.14s, transform 0.18s cubic-bezier(0.32, 0.72, 0.24, 1), visibility 0.14s, left 0.22s cubic-bezier(0.32, 0.72, 0.24, 1);
}
.mus-card[data-show] { opacity: 1; visibility: visible; }
.mus-card-head { display: flex; align-items: center; gap: 6px; margin: 0; font-weight: 500; color: var(--mus-soft); }
.mus-card-list { display: grid; gap: 2px; margin: 6px 0 0; padding: 0; list-style: none; }
.mus-card-list li { display: flex; align-items: center; gap: 8px; }
.mus-card-list i { width: 8px; height: 8px; flex-shrink: 0; border-radius: 2px; box-shadow: inset 0 0 0 0.5px rgb(0 0 0 / 0.06); }
.mus-card-list span { flex: 1; min-width: 0; white-space: nowrap; }
.mus-card-list em { font-style: normal; color: var(--mus-dim); }
.mus-card-list b, .mus-card-total b { min-width: 44px; text-align: end; font-weight: 500; color: var(--mus-strong); }
.mus-card-total { display: flex; justify-content: space-between; margin: 6px 0 0; padding-top: 6px; border-top: 1px solid var(--mus-line); }

.mus-tasks-wrap { display: flex; flex-direction: column; gap: 6px; margin: 18px -8px 0; padding-top: 12px; border-top: 1px solid var(--mus-line); }
.mus-tasks-head { display: flex; align-items: center; gap: 6px; margin: 0; padding: 0 8px; font-size: 12px; line-height: 20px; color: var(--mus-dim); }
.mus-tasks-head b { font-weight: 500; color: var(--mus-soft); }
.mus-tasks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 16px; margin: 0; padding: 0; list-style: none; }
.mus-task { display: flex; height: 30px; align-items: center; gap: 8px; padding: 0 8px; transition: opacity 0.2s; }
.mus-task[data-zero] { opacity: 0.4; }
.mus-task-tile {
  display: grid;
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  place-items: center;
  border-radius: 5px;
  background: color-mix(in srgb, var(--c) 12%, transparent);
  color: var(--c);
}
.mus-task-bar { position: relative; flex-shrink: 0; width: 56px; height: 4px; border-radius: 2px; background: var(--mus-track); overflow: hidden; }
.mus-task-bar > i { position: absolute; inset: 0 auto 0 0; border-radius: 2px; transition: width 0.76s cubic-bezier(0.65, 0, 0.35, 1); }
.mus-task-pct { width: 34px; flex-shrink: 0; text-align: end; color: var(--mus-soft); }

@container (max-width: 420px) {
  .mus-head { flex-direction: column; align-items: flex-start; }
  .mus-x[data-logo] .mus-x-name { display: none; }
  .mus-tasks { grid-template-columns: minmax(0, 1fr); }
}
@media (prefers-reduced-motion: reduce) {
  .mus * { transition: none !important; }
  .mus-bar { animation: none; }
}
</style>

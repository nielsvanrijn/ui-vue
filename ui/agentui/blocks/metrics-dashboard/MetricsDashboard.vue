<script lang="ts">
export type MetricsRange = '7d' | '30d' | '90d'
export type MetricsMetric = 'revenue' | 'orders' | 'aov' | 'refunds'

export interface MetricsDay {
  date: Date
  revenue?: number | null
  orders?: number | null
  /** Money refunded that day */
  refunded?: number | null
}

export interface MetricsShare { name: string, share: number }

const DAY = 86_400_000

/** 180 days of sample sales ending 17 Dec 2026, with a weekly rhythm */
export function sampleMetricsData(): MetricsDay[] {
  let s = 7
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const end = Date.UTC(2026, 11, 17)
  const days = Array.from({ length: 180 }, (_, i) => {
    const t = 179 - i
    const week = Math.sin(((i + 4) / 7) * Math.PI * 2)
    const revenue = (8400 + 2600 * Math.max(0, week) ** 1.6 + 900 * week + (rand() - 0.5) * 1800) * (0.86 + (i / 179) * 0.14)
    return { date: new Date(end - t * DAY), revenue, orders: revenue / (64 + rand() * 4), refunded: revenue * (0.016 + rand() * 0.01) }
  })
  // The last two months add up to round sample totals
  const fit = (from: number, to: number, revenue: number, orders: number, rate: number) => {
    const part = days.slice(from, to)
    const kr = revenue / part.reduce((a, d) => a + d.revenue, 0)
    const ko = orders / part.reduce((a, d) => a + d.orders, 0)
    part.forEach((d) => {
      d.revenue = Math.round(d.revenue * kr)
      d.orders = Math.round(d.orders * ko)
    })
    part.at(-1)!.revenue += revenue - part.reduce((a, d) => a + d.revenue, 0)
    part.at(-1)!.orders += orders - part.reduce((a, d) => a + d.orders, 0)
    const kf = (revenue * rate) / part.reduce((a, d) => a + d.refunded, 0)
    part.forEach(d => (d.refunded *= kf))
  }
  fit(150, 180, 296_117, 4491, 0.021)
  fit(120, 150, 265_814, 4064, 0.02)
  return days
}

export const sampleMetricsProducts: MetricsShare[] = [
  { name: 'Linen overshirt', share: 0.22 },
  { name: 'Everyday tote', share: 0.16 },
  { name: 'Merino crew', share: 0.13 },
  { name: 'Canvas sneaker', share: 0.09 },
  { name: 'Wool beanie', share: 0.06 },
]
export const sampleMetricsChannels: MetricsShare[] = [
  { name: 'Online store', share: 0.46 },
  { name: 'Instagram', share: 0.21 },
  { name: 'Marketplace', share: 0.14 },
  { name: 'Wholesale', share: 0.11 },
  { name: 'Pop-up', share: 0.05 },
]

const RANGES: { id: MetricsRange, label: string, days: number, long: string }[] = [
  { id: '7d', label: 'Week', days: 7, long: 'Last 7 days' },
  { id: '30d', label: 'Month', days: 30, long: 'Last 30 days' },
  { id: '90d', label: 'Quarter', days: 90, long: 'Last 90 days' },
]
const METRICS: { id: MetricsMetric, label: string }[] = [
  { id: 'revenue', label: 'Revenue' },
  { id: 'orders', label: 'Orders' },
  { id: 'aov', label: 'Avg. order' },
  { id: 'refunds', label: 'Refund rate' },
]
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const short = (d: Date) => `${MON[d.getUTCMonth()]} ${d.getUTCDate()}`
const long = (d: Date) => `${WEEKDAY[d.getUTCDay()]}, ${short(d)}`
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

interface Bucket { label: string, tip: string, revenue: number, orders: number, refunded: number }
const valueOf = (b: Pick<Bucket, 'revenue' | 'orders' | 'refunded'>, m: MetricsMetric) =>
  m === 'revenue' ? b.revenue : m === 'orders' ? b.orders : m === 'aov' ? (b.orders ? b.revenue / b.orders : 0) : (b.revenue ? (b.refunded / b.revenue) * 100 : 0)

// At most 30 points: a quarter is summed into three-day buckets
function bucketsOf(days: MetricsDay[]): Bucket[] {
  const size = Math.ceil(days.length / 30)
  const out: Bucket[] = []
  for (let i = 0; i < days.length; i += size) {
    const part = days.slice(i, i + size)
    out.push({
      label: short(part[0]!.date),
      tip: size > 1 ? `${short(part[0]!.date)} – ${short(part.at(-1)!.date)}` : long(part[0]!.date),
      revenue: part.reduce((a, d) => a + num(d.revenue), 0),
      orders: part.reduce((a, d) => a + num(d.orders), 0),
      refunded: part.reduce((a, d) => a + num(d.refunded), 0),
    })
  }
  return out
}
const totals = (days: MetricsDay[]) => ({
  revenue: days.reduce((a, d) => a + num(d.revenue), 0),
  orders: days.reduce((a, d) => a + num(d.orders), 0),
  refunded: days.reduce((a, d) => a + num(d.refunded), 0),
})
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import StatCard from '../../data-display/stat-card/StatCard.vue'
import TrendChart, { TREND_STEPS_FINE, type TrendSeries } from '../../data-display/trend-chart/TrendChart.vue'

const props = withDefaults(defineProps<{
  title?: string
  /** Site or workspace under the title */
  site?: string
  defaultRange?: MetricsRange
  defaultMetric?: MetricsMetric
  /** One entry per day, oldest first; 180 days give every range a previous period */
  data?: MetricsDay[]
  /** Rows of Top products with their share of revenue (0–1) */
  products?: MetricsShare[]
  channels?: MetricsShare[]
  /** ISO currency code */
  currency?: string
}>(), {
  title: 'Sales',
  site: 'Northwind Store',
  defaultRange: '30d',
  defaultMetric: 'revenue',
  data: sampleMetricsData,
  products: () => sampleMetricsProducts,
  channels: () => sampleMetricsChannels,
  currency: 'USD',
})

const emit = defineEmits<{ export: [range: MetricsRange, metric: MetricsMetric] }>()

const range = ref<MetricsRange>(props.defaultRange)
const metric = ref<MetricsMetric>(props.defaultMetric)
const kind = ref<'line' | 'bar'>('line')
const compare = ref(false)

const rangeInfo = computed(() => RANGES.find(r => r.id === range.value)!)
const current = computed(() => props.data.slice(-rangeInfo.value.days))
const before = computed(() => {
  const n = rangeInfo.value.days
  return props.data.length >= n * 2 ? props.data.slice(-n * 2, -n) : null
})

const moneyFmt = computed(() => new Intl.NumberFormat('en-US', { style: 'currency', currency: props.currency, maximumFractionDigits: 0 }))
const money2Fmt = computed(() => new Intl.NumberFormat('en-US', { style: 'currency', currency: props.currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }))
const moneyAxis = computed(() => new Intl.NumberFormat('en-US', { style: 'currency', currency: props.currency, notation: 'compact', maximumFractionDigits: 1 }))
const countFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const countAxis = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })

const formats = computed<Record<MetricsMetric, { value: (n: number) => string, axis: (n: number) => string, change: (n: number) => string }>>(() => ({
  revenue: { value: n => moneyFmt.value.format(n), axis: n => moneyAxis.value.format(n), change: n => `${n.toFixed(1)}%` },
  orders: { value: n => countFmt.format(n), axis: n => countAxis.format(n), change: n => `${n.toFixed(1)}%` },
  aov: { value: n => money2Fmt.value.format(n), axis: n => moneyFmt.value.format(n), change: n => `${n.toFixed(2)}%` },
  refunds: { value: n => `${n.toFixed(1)}%`, axis: n => `${+n.toFixed(1)}%`, change: n => `${n.toFixed(1)} pts` },
}))

const cards = computed(() => {
  const now = totals(current.value)
  const then = before.value ? totals(before.value) : null
  return METRICS.map((m) => {
    const value = valueOf(now, m.id)
    const prev = then ? valueOf(then, m.id) : null
    let change: number | undefined
    if (prev != null && prev !== 0) change = m.id === 'refunds' ? value - prev : ((value - prev) / Math.abs(prev)) * 100
    return { ...m, value, change }
  })
})

const buckets = computed(() => bucketsOf(current.value))
const prevBuckets = computed(() => (before.value ? bucketsOf(before.value) : null))
const metricLabel = computed(() => METRICS.find(m => m.id === metric.value)!.label)
const series = computed(() => {
  const out: TrendSeries[] = [{ label: metricLabel.value, values: buckets.value.map(b => valueOf(b, metric.value)), color: 'var(--md-accent)' }]
  if (compare.value && prevBuckets.value) {
    out.push({ label: 'Previous period', values: prevBuckets.value.map(b => valueOf(b, metric.value)), color: 'var(--md-prev)', previous: true })
  }
  return out
})

// --- List values count along with the revenue total when it changes; on load they stand
const revenue = computed(() => totals(current.value).revenue)
const shownRevenue = ref(revenue.value)
let raf = 0
let reduced = false
function countTo(to: number) {
  cancelAnimationFrame(raf)
  if (reduced) return void (shownRevenue.value = to)
  const from = shownRevenue.value
  const t0 = performance.now()
  const tick = (t: number) => {
    const k = Math.min(1, (t - t0) / 600)
    shownRevenue.value = from + (to - from) * (1 - (1 - k) ** 3)
    if (k < 1) raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}
watch(revenue, countTo)

const lists = computed(() => [
  { title: 'Top products', rows: props.products, empty: 'No product sales in this period' },
  { title: 'Channels', rows: props.channels, empty: 'No channel data in this period' },
].map((l) => {
  const max = Math.max(0, ...l.rows.map(r => num(r.share)))
  return { ...l, rows: l.rows.map(r => ({ ...r, width: max ? (num(r.share) / max) * 100 : 0 })) }
}))

// --- Export confirms locally
const exported = ref(false)
let exportTimer: ReturnType<typeof setTimeout> | undefined
function onExport() {
  emit('export', range.value, metric.value)
  exported.value = true
  clearTimeout(exportTimer)
  exportTimer = setTimeout(() => (exported.value = false), 1600)
}

// --- Arrow keys on the segmented switches and the KPI tabs
function step<T>(list: readonly T[], value: T, e: KeyboardEvent) {
  const i = list.indexOf(value)
  const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
  if (!d) return null
  e.preventDefault()
  return list[(i + d + list.length) % list.length]!
}
function focusChecked(e: KeyboardEvent, sel: string) {
  nextTick(() => (e.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>(sel)?.focus())
}
function onRangeKey(e: KeyboardEvent) {
  const next = step(RANGES.map(r => r.id), range.value, e)
  if (next) {
    range.value = next
    focusChecked(e, '[aria-checked="true"]')
  }
}
function onKindKey(e: KeyboardEvent) {
  const next = step(['line', 'bar'] as const, kind.value, e)
  if (next) {
    kind.value = next
    focusChecked(e, '[aria-checked="true"]')
  }
}
function onTabsKey(e: KeyboardEvent) {
  const next = step(METRICS.map(m => m.id), metric.value, e)
  if (next) {
    metric.value = next
    focusChecked(e, '[aria-selected="true"]')
  }
}

// Narrow blocks get a shorter chart
const root = ref<HTMLElement>()
const narrow = ref(false)
let ro: ResizeObserver | undefined
const uid = useId()

onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ro = new ResizeObserver(() => (narrow.value = (root.value?.clientWidth ?? 999) < 460))
  if (root.value) ro.observe(root.value)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  clearTimeout(exportTimer)
  ro?.disconnect()
})
</script>

<template>
  <div ref="root" class="md min-w-0 text-[13px] leading-5">
    <div class="md-bar flex min-w-0 items-center gap-3">
      <div class="flex min-w-0 flex-1 flex-col">
        <span class="truncate text-[15px] leading-6 font-medium text-(--md-strong)" :title="title">{{ title }}</span>
        <span class="truncate text-xs leading-4 text-(--md-muted)" :title="`${site} · ${rangeInfo.long}`">{{ site }} · {{ rangeInfo.long }}</span>
      </div>
      <div class="md-actions flex shrink-0 items-center gap-2">
        <div class="md-seg md-range" role="radiogroup" aria-label="Period" @keydown="onRangeKey">
          <span class="md-thumb" aria-hidden="true" :style="{ width: `calc((100% - 4px) / ${RANGES.length})`, transform: `translateX(${RANGES.findIndex(r => r.id === range) * 100}%)` }" />
          <button
            v-for="r in RANGES"
            :key="r.id"
            type="button"
            role="radio"
            :aria-checked="r.id === range"
            :tabindex="r.id === range ? 0 : -1"
            class="w-16"
            @click="range = r.id"
          >
            {{ r.label }}
          </button>
        </div>
        <button type="button" class="md-raised md-btn inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md ps-2 pe-2.5 font-medium text-(--md-strong)" @click="onExport">
          <UIcon :name="exported ? 'i-lucide-check' : 'i-lucide-download'" class="size-4" />
          <span aria-live="polite">{{ exported ? 'Exported' : 'Export' }}</span>
        </button>
      </div>
    </div>

    <div class="md-kpis mt-3" role="tablist" aria-label="Metric" @keydown="onTabsKey">
      <StatCard
        v-for="c in cards"
        :key="c.id"
        :label="c.label"
        :value="c.value"
        :format="formats[c.id].value"
        :change="c.change"
        :change-format="(n: number) => formats[c.id].change(n)"
        :lower-is-better="c.id === 'refunds'"
        :selected="c.id === metric"
        :hit-props="{ 'role': 'tab', 'id': `${uid}-tab-${c.id}`, 'aria-selected': c.id === metric, 'aria-controls': `${uid}-chart`, 'tabindex': c.id === metric ? 0 : -1 }"
        :on-click="() => (metric = c.id)"
      />
    </div>

    <div :id="`${uid}-chart`" class="md-card md-raised mt-3 rounded-xl p-4" role="tabpanel" :aria-labelledby="`${uid}-tab-${metric}`">
      <div class="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span class="inline-flex min-w-0 items-center gap-2 font-medium text-(--md-strong)">
          <i class="size-2 shrink-0 rounded-full border-[1.5px] border-(--md-accent)" aria-hidden="true" />
          <span class="truncate">{{ metricLabel }}</span>
        </span>
        <div class="md-tools flex min-w-0 flex-wrap items-center gap-4">
          <div class="md-seg" role="radiogroup" aria-label="Chart type" @keydown="onKindKey">
            <span class="md-thumb" aria-hidden="true" :style="{ width: 'calc((100% - 4px) / 2)', transform: `translateX(${kind === 'bar' ? 100 : 0}%)` }" />
            <button type="button" role="radio" :aria-checked="kind === 'line'" :tabindex="kind === 'line' ? 0 : -1" aria-label="Line chart" class="w-7" @click="kind = 'line'">
              <UIcon name="i-lucide-trending-up" class="size-4" />
            </button>
            <button type="button" role="radio" :aria-checked="kind === 'bar'" :tabindex="kind === 'bar' ? 0 : -1" aria-label="Bar chart" class="w-7" @click="kind = 'bar'">
              <UIcon name="i-lucide-chart-no-axes-column-increasing" class="size-4" />
            </button>
          </div>
          <label class="md-compare inline-flex cursor-pointer items-center gap-2 text-(--md-soft)" :data-disabled="!prevBuckets || undefined">
            <input v-model="compare" type="checkbox" role="switch" class="peer sr-only" :disabled="!prevBuckets">
            <span class="md-switch" aria-hidden="true" />
            <span>Compare<span class="md-compare-rest"> to previous period</span></span>
          </label>
        </div>
      </div>

      <div class="md-plot mt-5">
        <TrendChart
          :key="`${kind}-${metric}`"
          :variant="kind === 'line' ? 'area' : 'bar'"
          :height="narrow ? 168 : 200"
          :labels="buckets.map(b => b.label)"
          :tooltip-labels="buckets.map(b => b.tip)"
          :series="series"
          :format="formats[metric].value"
          :axis-format="formats[metric].axis"
          :steps="TREND_STEPS_FINE"
          :label="`${metricLabel} over the ${rangeInfo.long.toLowerCase()}`"
        />
      </div>
    </div>

    <div class="md-lists mt-3">
      <div v-for="l in lists" :key="l.title" class="md-raised min-w-0 rounded-xl px-3 pt-4 pb-3">
        <div class="flex items-center justify-between gap-3 px-2 pb-2 font-medium text-(--md-strong)">
          <span class="truncate">{{ l.title }}</span>
          <span class="text-[10px] tracking-[0.05em] text-(--md-muted) uppercase">Revenue</span>
        </div>
        <ul v-if="l.rows.length" class="m-0 flex list-none flex-col gap-1 p-0">
          <li v-for="r in l.rows" :key="r.name" class="md-row relative flex items-center gap-3 px-2 py-1.5">
            <span class="md-row-bar" aria-hidden="true" :style="{ width: `${r.width}%` }" />
            <span class="relative min-w-0 flex-1 truncate text-(--md-text)" :title="r.name">{{ r.name }}</span>
            <span class="relative shrink-0 text-(--md-soft) tabular-nums">{{ moneyFmt.format(Math.round(r.share * shownRevenue)) }}</span>
          </li>
        </ul>
        <p v-else class="m-0 px-2 py-6 text-center text-(--md-muted)">{{ l.empty }}</p>
      </div>
    </div>
  </div>
</template>

<style>
.md {
  --md-bg: #fff;
  --md-strong: #000;
  --md-text: rgba(0, 0, 0, 0.88);
  --md-soft: rgba(0, 0, 0, 0.61);
  --md-muted: rgba(0, 0, 0, 0.45);
  --md-track: rgba(0, 0, 0, 0.04);
  --md-thumb: #fff;
  --md-switch: rgba(0, 0, 0, 0.12);
  --md-accent: #0070d6;
  --md-prev: rgba(0, 0, 0, 0.3);
  --md-row: rgba(0, 96, 226, 0.06);
  --md-sh: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  container-type: inline-size;
  color: var(--md-soft);
}
.dark .md, [data-theme="dark"] .md {
  --md-bg: #1c1c1e;
  --md-strong: #fff;
  --md-text: rgba(255, 255, 255, 0.88);
  --md-soft: rgba(255, 255, 255, 0.61);
  --md-muted: rgba(255, 255, 255, 0.45);
  --md-track: rgba(255, 255, 255, 0.06);
  --md-thumb: #2c2c2e;
  --md-switch: rgba(255, 255, 255, 0.16);
  --md-accent: #4fb0fe;
  --md-prev: rgba(255, 255, 255, 0.36);
  --md-row: color-mix(in srgb, #4fb0fe 10%, transparent);
  --md-sh: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.4);
}
.md { --md-ease: cubic-bezier(0.32, 0.72, 0.24, 1); }
.md-raised { background: var(--md-bg); box-shadow: var(--md-sh); }
.md-btn { transition: background-color 160ms; }
.md-btn:hover { background: color-mix(in srgb, var(--md-bg), var(--md-strong) 3%); }
.md-btn:focus-visible, .md-seg button:focus-visible, .md-compare:has(input:focus-visible) .md-switch { outline: 2px solid var(--md-accent); outline-offset: 2px; }

.md-seg { position: relative; display: inline-flex; height: 28px; padding: 2px; border-radius: 8px; background: var(--md-track); }
.md-seg button {
  position: relative;
  display: grid;
  place-items: center;
  border-radius: 6px;
  color: var(--md-soft);
  font-weight: 500;
  cursor: pointer;
  transition: color 200ms;
}
.md-seg button[aria-checked="true"] { color: var(--md-strong); }
.md-thumb {
  position: absolute;
  top: 2px;
  bottom: 2px;
  left: 2px;
  border-radius: 6px;
  background: var(--md-thumb);
  box-shadow: var(--md-sh);
  transition: transform 380ms var(--md-ease);
}

.md-switch { position: relative; width: 28px; height: 16px; flex-shrink: 0; border-radius: 999px; background: var(--md-switch); transition: background-color 200ms; }
.md-switch::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
  transition: transform 300ms var(--md-ease);
}
.md-compare input:checked + .md-switch { background: var(--md-accent); }
.md-compare input:checked + .md-switch::after { transform: translateX(12px); }
.md-compare[data-disabled] { cursor: default; opacity: 0.5; }

.md-row-bar { position: absolute; inset-block: 0; left: 0; border-radius: 6px; background: var(--md-row); transition: width 600ms var(--md-ease); }

.md-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.md-lists { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
@container (max-width: 639px) {
  .md-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .md-compare-rest { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .md-lists { grid-template-columns: minmax(0, 1fr); }
  .md-kpis, .md-lists { gap: 8px; }
}
@container (max-width: 459px) {
  .md-bar { flex-wrap: wrap; }
  .md-actions { width: 100%; }
  .md-range { flex: 1; }
  .md-range button { flex: 1; width: auto; }
  .md-card { padding: 12px; }
  .md-tools { gap: 12px; }
  .md-plot { margin-top: 16px; }
}
@media (pointer: coarse) {
  .md-seg { height: 36px; }
  .md-btn { height: 36px; }
  .md-row { padding-block: 10px; }
}
@media (prefers-reduced-motion: reduce) {
  .md-thumb, .md-row-bar, .md-switch, .md-switch::after { transition: none; }
}
</style>

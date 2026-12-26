<script lang="ts">
import type { KpiSeries } from '../../data-display/kpi-chart/KpiChart.vue'

export interface AnalyticsStat {
  label: string
  value: string
  /** The change as shown, e.g. "12.5%" */
  delta: string
  /** One bar per day */
  bars: number[]
  /** Which way of the delta is good news: "down" for a rate that should fall */
  good?: 'up' | 'down'
}
export interface AnalyticsBreakdownLine {
  label: string
  value: string
  spark: number[]
  tone?: 'up' | 'down' | 'flat'
}
export interface AnalyticsProduct {
  label: string
  value: string
  /** In % of the best product */
  share: number
}

const LABELS = ['Mar 3', 'Mar 4', 'Mar 5', 'Mar 6', 'Mar 7', 'Mar 8', 'Mar 9']
const TOOLTIP_LABELS = ['Mon, Mar 3', 'Tue, Mar 4', 'Wed, Mar 5', 'Thu, Mar 6', 'Fri, Mar 7', 'Sat, Mar 8', 'Sun, Mar 9']

const STATS: AnalyticsStat[] = [
  { label: 'Gross revenue', value: '$96,412', delta: '12.5%', bars: [10, 14, 12, 16, 14, 18, 20] },
  { label: 'Active customers', value: '2,847', delta: '8.2%', bars: [12, 12, 14, 14, 16, 16, 18] },
  { label: 'Conversion', value: '3.24%', delta: '0.4%', bars: [3.5, 2.5, 3, 4, 3, 3.5, 4] },
  { label: 'Refund rate', value: '1.8%', delta: '0.3%', bars: [2, 1.8, 1.8, 1.5, 1.4, 1, 0.8], good: 'down' },
]
const CHANNELS: KpiSeries[] = [
  { label: 'Organic', color: '#4fb0fe', values: [4200, 4700, 3900, 4600, 5400, 5100, 5900] },
  { label: 'Paid ads', color: '#ee3e9e', values: [3600, 3300, 4400, 4800, 4000, 4500, 4200] },
  { label: 'Referral', color: '#a651f0', values: [1800, 2300, 2000, 1500, 2400, 2200, 2700] },
  { label: 'Email', color: '#13b3a0', values: [1200, 1100, 1700, 2100, 1600, 1300, 1500] },
]
const BREAKDOWN: AnalyticsBreakdownLine[] = [
  { label: 'Gross sales', value: '$104,210', spark: [0, 2, 1, 3, 2, 4, 5], tone: 'up' },
  { label: 'Discounts', value: '−$4,180', spark: [1, 0, 2, 1, 0, 1, 0], tone: 'down' },
  { label: 'Refunds', value: '−$1,734', spark: [3, 2, 2, 1, 1, 0, 0], tone: 'down' },
  { label: 'Shipping', value: '$2,940', spark: [0, 1, 1, 2, 1, 2, 3], tone: 'up' },
  { label: 'Taxes', value: '$8,316', spark: [1, 1, 1, 1, 1, 1, 1], tone: 'flat' },
  { label: 'Net revenue', value: '$96,412', spark: [0, 2, 1, 3, 2, 4, 5], tone: 'up' },
]
const PRODUCTS: AnalyticsProduct[] = [
  { label: 'Annual plan', value: '$38,400', share: 100 },
  { label: 'Team seats', value: '$24,150', share: 63 },
  { label: 'Monthly plan', value: '$18,920', share: 49 },
  { label: 'Add-ons', value: '$9,640', share: 25 },
]
const SESSIONS = [
  { label: 'This week', color: '#4fb0fe', values: [1820, 2150, 1970, 2490, 2720, 2390, 2860] },
  { label: 'Last week', color: '#a6d7fe', values: [1660, 1740, 1890, 1800, 2010, 1950, 2050] },
]
const ORDER_VALUE = [
  { label: 'This week', color: '#4fb0fe', values: [118, 124, 120, 133, 129, 137, 141] },
  { label: 'Last week', color: '#a6d7fe', values: [115, 118, 122, 118, 122, 122, 124] },
]
const PERIODS = ['Last 7 days', 'Last 30 days', 'Last 90 days']

const money = (n: number) => (Math.abs(n) < 1000 ? `$${Math.round(n)}` : `$${+(n / 1000).toFixed(1)}k`)
const count = (n: number) => (Math.abs(n) < 1000 ? `${Math.round(n)}` : `${+(n / 1000).toFixed(1)}k`)

/** Points of a 40 × 14 sparkline: lowest value at the bottom, highest at the top */
function sparkPoints(values: number[]) {
  const min = Math.min(...values)
  const span = Math.max(...values) - min
  return values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * 40},${span ? 13 - ((v - min) / span) * 12 : 7}`).join(' ')
}
</script>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import Button from '../../buttons/button/Button.vue'
import StatCard from '../../data-display/stat-card/StatCard.vue'
import TrendChart from '../../data-display/trend-chart/TrendChart.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import ChartCard from './ChartCard.vue'

const props = withDefaults(defineProps<{
  workspace?: string
  user?: { name: string, avatar?: string, email?: string }
  /** Gray placeholders in the shape of the figures, charts and lists */
  loading?: boolean
  /** No data yet: one empty state with a Connect store button */
  empty?: boolean
  /** Key figures on top, shown as given */
  stats?: AnalyticsStat[]
  breakdown?: AnalyticsBreakdownLine[]
  products?: AnalyticsProduct[]
  /** Lines of the revenue chart, one value per day */
  channels?: KpiSeries[]
}>(), {
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
  stats: () => STATS,
  breakdown: () => BREAKDOWN,
  products: () => PRODUCTS,
  channels: () => CHANNELS,
})
const emit = defineEmits<{
  navigate: [label: string]
  /** The empty state's Connect store button */
  connect: []
  export: [period: string]
  saveReport: [period: string]
  period: [period: string]
}>()

const channelTotal = () => props.channels.reduce((sum, s) => sum + s.values.reduce((a, b) => a + b, 0), 0)

// Period menu
const period = ref(PERIODS[0]!)
const periodOpen = ref(false)
const periodAnchor = useTemplateRef<HTMLElement>('periodAnchor')
async function openPeriod() {
  periodOpen.value = true
  await nextTick()
  periodAnchor.value?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
}
function pickPeriod(p: string) {
  period.value = p
  periodOpen.value = false
  emit('period', p)
  periodAnchor.value?.querySelector<HTMLElement>('button')?.focus()
}
function onMenuKey(e: KeyboardEvent) {
  const items = [...(periodAnchor.value?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])]
  const i = items.indexOf(document.activeElement as HTMLElement)
  const to = e.key === 'ArrowDown' ? (i + 1) % items.length : e.key === 'ArrowUp' ? (i - 1 + items.length) % items.length : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : -1
  if (to >= 0) {
    e.preventDefault()
    items[to]?.focus()
  }
  else if (e.key === 'Tab') periodOpen.value = false
}
function onPointer(e: PointerEvent) {
  if (periodOpen.value && !periodAnchor.value?.contains(e.target as Node)) periodOpen.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && periodOpen.value) {
    periodOpen.value = false
    periodAnchor.value?.querySelector<HTMLElement>('button')?.focus()
  }
}
onMounted(() => {
  document.addEventListener('pointerdown', onPointer)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointer)
  document.removeEventListener('keydown', onKey)
})
</script>

<template>
  <AppShell
    active="Revenue"
    :workspace="workspace"
    :user="user"
    :nav="[
      { label: 'Home', icon: 'i-hugeicons-home-01' },
      { label: 'Revenue', icon: 'i-hugeicons-analytics-01' },
      { label: 'Invoices', icon: 'i-hugeicons-invoice-01', count: 12 },
      { label: 'Payouts', icon: 'i-hugeicons-wallet-01' },
      { label: 'Customers', icon: 'i-hugeicons-user-multiple' },
    ]"
    :groups="[{ label: 'Channels', items: [
      { label: 'Online store', icon: 'i-hugeicons-store-01' },
      { label: 'Marketplace', icon: 'i-hugeicons-shopping-bag-01' },
      { label: 'Wholesale', icon: 'i-hugeicons-wallet-02' },
      { label: 'Subscriptions', icon: 'i-hugeicons-repeat' },
    ] }]"
    @navigate="emit('navigate', $event)"
  >
    <div class="anl">
      <header class="anl-head">
        <h1 class="anl-path">
          <span>Analytics</span>
          <i aria-hidden="true">/</i>
          <b>Revenue</b>
        </h1>
        <div class="flex items-center gap-1.5">
          <span ref="periodAnchor" class="relative flex">
            <button type="button" class="anl-period" aria-haspopup="menu" :aria-expanded="periodOpen" @click="periodOpen ? (periodOpen = false) : openPeriod()">
              <UIcon name="i-hugeicons-calendar-03" class="size-[15px] text-(--as-muted)" />
              {{ period }}
              <UIcon name="i-hugeicons-arrow-down-01" class="size-[13px] text-(--as-muted)" />
            </button>
            <div v-if="periodOpen" class="anl-menu" role="menu" aria-label="Period" @keydown="onMenuKey">
              <button
                v-for="p in PERIODS"
                :key="p"
                type="button"
                role="menuitemradio"
                class="anl-menu__item"
                :aria-checked="p === period"
                @click="pickPeriod(p)"
              >
                {{ p }}
                <svg v-if="p === period" class="anl-tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 14 8.5 17.5 19 6.5" pathLength="1" /></svg>
              </button>
            </div>
          </span>
          <Button variant="secondary" size="sm" icon="i-hugeicons-download-04" @click="emit('export', period)">
            Export
          </Button>
          <Button size="sm" @click="emit('saveReport', period)">
            Save as report
          </Button>
        </div>
      </header>

      <div class="anl-content">
        <EmptyState
          v-if="empty && !loading"
          tall
          icon="i-hugeicons-analytics-01"
          title="No revenue yet"
          text="Key figures, channels and top products show up here once your first orders come in."
          class="anl-empty"
        >
          <template #action>
            <Button variant="secondary" size="sm" icon="i-hugeicons-link-01" @click="emit('connect')">
              Connect store
            </Button>
          </template>
        </EmptyState>
        <!-- Keyed on the period, so a new period plays the entrance again -->
        <div v-else :key="period" class="contents">
          <div class="anl-stats">
            <StatCard
              v-for="(s, i) in stats"
              :key="s.label"
              class="anl-stat anl-rise"
              :style="{ animationDelay: `${i * 0.035}s` }"
              layout="inline"
              :label="s.label"
              :value="s.value"
              :change="s.good === 'down' ? -1 : 1"
              :change-format="() => s.delta"
              :lower-is-better="s.good === 'down'"
              :loading="loading"
            >
              <template #chart>
                <TrendChart
                  variant="bar"
                  :label="`${s.label} by day`"
                  :labels="LABELS"
                  :tooltip-labels="TOOLTIP_LABELS"
                  :series="[{ label: s.label, values: s.bars, color: 'var(--as-faint)' }]"
                  :height="22"
                  :bar-width="5.5"
                  :axis="false"
                />
              </template>
            </StatCard>
          </div>

          <div class="anl-row anl-row--main">
            <ChartCard
              label="Revenue by channel"
              :value="channels === CHANNELS ? '$96.4k' : money(channelTotal())"
              delta="$7.9k"
              trend="up"
              :labels="LABELS"
              :tooltip-labels="TOOLTIP_LABELS"
              :series="channels"
              :format="money"
              :height="180"
              :footer="`Top ${channels.length} channels`"
              :loading="loading"
            />
            <div class="anl-card anl-breakdown">
              <span class="anl-cap">Revenue breakdown</span>
              <ul class="anl-breakdown__list">
                <li v-for="line in breakdown" :key="line.label">
                  <template v-if="loading">
                    <Skeleton :width="88" :height="8" :radius="4" />
                    <Skeleton :width="64" :height="8" :radius="4" />
                    <Skeleton :width="40" :height="12" :radius="4" />
                  </template>
                  <template v-else>
                    <span class="truncate" :title="line.label">{{ line.label }}</span>
                    <b>{{ line.value }}</b>
                    <svg class="anl-spark" :data-tone="line.tone ?? 'flat'" width="40" height="14" viewBox="0 0 40 14" aria-hidden="true">
                      <polyline :points="sparkPoints(line.spark)" />
                    </svg>
                  </template>
                </li>
              </ul>
            </div>
          </div>

          <div class="anl-row anl-row--3">
            <div class="anl-card anl-products">
              <span class="anl-cap">Top products</span>
              <div v-for="p in products" :key="p.label" class="anl-product">
                <template v-if="loading">
                  <span class="flex justify-between py-[5px]">
                    <Skeleton :width="92" :height="8" :radius="4" />
                    <Skeleton :width="56" :height="8" :radius="4" />
                  </span>
                  <Skeleton :width="`${Math.max(8, p.share * 0.72)}%`" :height="6" :radius="3" />
                </template>
                <template v-else>
                  <span class="flex justify-between gap-3">
                    <span class="truncate" :title="p.label">{{ p.label }}</span>
                    <b>{{ p.value }}</b>
                  </span>
                  <i :style="{ width: `${Math.max(2, Math.min(100, p.share))}%` }" />
                </template>
              </div>
            </div>
            <ChartCard
              label="Sessions over time"
              value="16.4k"
              delta="2.3k"
              trend="up"
              :labels="LABELS"
              :tooltip-labels="TOOLTIP_LABELS"
              :series="SESSIONS"
              :format="count"
              footer="This week vs. last week"
              :loading="loading"
            />
            <ChartCard
              label="Average order value"
              value="$141"
              delta="$17"
              trend="up"
              :labels="LABELS"
              :tooltip-labels="TOOLTIP_LABELS"
              :series="ORDER_VALUE"
              :format="money"
              footer="This week vs. last week"
              :loading="loading"
            />
          </div>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<style>
.anl {
  display: flex;
  flex-direction: column;
  min-height: 100%;
  container: anl / inline-size;
}
.anl-head {
  position: sticky;
  top: 0;
  z-index: 5;
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 48px;
  padding: 0 12px 0 20px;
  background: var(--as-main);
}
.anl-path {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  color: var(--as-muted);
}
.anl-path i {
  color: var(--as-faint);
  font-style: normal;
}
.anl-path b {
  color: var(--as-ink);
  font-weight: 500;
}
.anl-period {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 9px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  color: var(--as-text);
  transition: box-shadow 0.14s ease, color 0.14s ease;
}
.anl-period:hover,
.anl-period[aria-expanded="true"] {
  color: var(--as-ink);
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 2px 6px -1px rgba(0, 0, 0, 0.08), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
:where(.dark, [data-theme="dark"]) .anl-period:is(:hover, [aria-expanded="true"]) {
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 2px 6px 0 rgba(0, 0, 0, 0.4);
}
.anl-menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 30;
  display: grid;
  gap: 1px;
  width: 168px;
  padding: 4px;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 12px 32px -8px rgba(0, 0, 0, 0.16);
  transform-origin: top right;
  animation: anl-pop 220ms var(--as-ease) both;
}
:where(.dark, [data-theme="dark"]) .anl-menu {
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 12px 32px -8px rgba(0, 0, 0, 0.6);
}
.anl-tick {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 1;
  animation: anl-tick 280ms var(--as-ease) 40ms both;
}
.anl-menu__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 32px;
  padding: 0 10px;
  border-radius: 8px;
  color: var(--as-text);
  text-align: left;
}
.anl-menu__item:hover,
.anl-menu__item:focus-visible {
  background: var(--as-chip);
  color: var(--as-ink);
  outline: none;
}
.anl-menu__item[aria-checked="true"] {
  background: var(--as-chip);
  color: var(--as-ink);
}
@keyframes anl-pop {
  from {
    opacity: 0;
    transform: scale(0.96) translateY(-4px);
  }
}
@keyframes anl-tick {
  from {
    stroke-dashoffset: 1;
  }
}
.anl-content {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;
  padding: 0 16px 16px;
}
.anl-empty {
  flex: 1;
}
@keyframes anl-rise {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}
.anl-rise {
  animation: anl-rise 0.42s var(--as-ease) backwards;
}
@media (prefers-reduced-motion: reduce) {
  .anl-rise,
  .anl-menu,
  .anl-tick {
    animation: none;
  }
}
.anl-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.anl-stat {
  border-radius: 12px;
}
.anl-row {
  display: grid;
  gap: 12px;
}
.anl-row--main {
  grid-template-columns: minmax(0, 1fr) 340px;
}
.anl-row--3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.anl-cap {
  color: var(--as-muted);
  font-size: 12.5px;
  line-height: 18px;
}
.anl-breakdown,
.anl-products {
  display: flex;
  flex-direction: column;
  padding: 14px 16px;
}
.anl-breakdown__list {
  display: flex;
  flex-direction: column;
  margin: 12px -6px 0;
}
.anl-breakdown__list li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto 40px;
  align-items: center;
  gap: 12px;
  height: 38px;
  padding: 0 8px;
  border-radius: 8px;
  color: var(--as-muted);
}
.anl-breakdown__list li:nth-child(even) {
  background: var(--as-hover);
}
.anl-breakdown__list b,
.anl-product b {
  color: var(--as-ink);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.anl-spark polyline {
  fill: none;
  stroke: var(--as-faint);
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.anl-spark[data-tone="up"] polyline {
  stroke: #1e8a4f;
}
.anl-spark[data-tone="down"] polyline {
  stroke: #f04438;
}
.anl-products {
  gap: 14px;
}
.anl-product {
  display: flex;
  flex-direction: column;
  gap: 7px;
  color: var(--as-muted);
}
.anl-product i {
  height: 6px;
  border-radius: 3px;
  background: #4fb0fe;
  transition: width 0.6s var(--as-ease);
}
/* Clear the shell's sidebar button */
.as-root[data-narrow] .anl-head {
  padding-left: 52px;
}
@container anl (max-width: 893px) {
  .anl-row--main {
    grid-template-columns: minmax(0, 1fr);
  }
  .anl-row--3 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .anl-products {
    grid-column: 1 / -1;
  }
}
@container anl (max-width: 816px) {
  .anl-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
/* Phone widths: the shell sets data-tight at 600px and below */
.as-root[data-tight] .anl-head {
  flex-wrap: wrap;
  row-gap: 2px;
  height: auto;
  padding: 6px 8px 12px;
}
.as-root[data-tight] .anl-head {
  padding-left: 8px;
}
.as-root[data-tight] .anl-path {
  width: 100%;
  height: 36px;
  padding-left: 44px;
}
.as-root[data-tight] .anl-head > div {
  flex: 1;
}
.as-root[data-tight] .anl-head > div > :last-child {
  margin-left: auto;
}
.as-root[data-tight] .anl-content {
  padding: 0 8px 8px;
}
/* Two cards a row leave no room for the figure beside its bars */
.as-root[data-tight] .anl-stat .stc-body {
  grid-template-columns: minmax(0, 1fr);
}
@container anl (max-width: 560px) {
  .anl-row--3 {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

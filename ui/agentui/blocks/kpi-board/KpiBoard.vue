<script lang="ts">
export interface KpiBoardRange { id: string, label: string }

export interface KpiBoardStat {
  id: string
  label: string
  /** One value per label; not-a-number leaves a gap and counts as 0 */
  series: (number | null)[]
  /** Total of the period before – drives the change in percent */
  previous: number
  money?: boolean
  /** A fall is good news */
  lowerIsBetter?: boolean
}

export interface KpiBoardLines {
  current: (number | null)[]
  previous: (number | null)[]
}

export interface KpiBoardOverview extends KpiBoardLines {
  label: string
  money?: boolean
  /** Lines per segment id; the overview's own filter switches between them */
  segments?: Record<string, KpiBoardLines>
}

export interface KpiBoardFocus {
  name: string
  /** Small line under the name, e.g. "One-time" */
  detail?: string
  label: string
  /** Word after the count, e.g. "licenses" */
  unit: string
  /** Word after a count of exactly 1 – defaults to the unit without its plural s */
  unitOne?: string
  series: (number | null)[]
  previous: number
}

export interface KpiBoardData {
  /** One label per point; the first and last show under the charts */
  labels: string[]
  stats: KpiBoardStat[]
  overview: KpiBoardOverview
  focus: KpiBoardFocus
}

const money2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 })
const money0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const count = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** $1,234.00 – whole dollars from ten thousand up */
export function formatKpiMoney(n: number) {
  return Math.abs(n) >= 10_000 ? money0.format(n) : money2.format(n)
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const total = (s: (number | null)[]) => s.reduce<number>((a, v) => a + num(v), 0)
function changeOf(now: number, before: number) {
  return before ? ((now - before) / Math.abs(before)) * 100 : undefined
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import StatCard from '../../data-display/stat-card/StatCard.vue'
import TrendChart from '../../data-display/trend-chart/TrendChart.vue'
import KpiBoardPick from './KpiBoardPick.vue'

const props = withDefaults(defineProps<{
  /** One data set per range id */
  data: Record<string, KpiBoardData>
  ranges: KpiBoardRange[]
  defaultRange?: string
  /** A filter inside the overview card; no filter when left out */
  segments?: KpiBoardRange[]
  defaultSegment?: string
  compareLabel?: string
  currentLabel?: string
  previousLabel?: string
  formatMoney?: (n: number) => string
  /** Iconify name in the focus card – or use the icon slot */
  icon?: string
  /** Heading on the left of the bar above the cards */
  title?: string
  /** The small button at the top right of the focus card */
  setup?: { label: string, onClick?: () => void }
  /** The button at the bottom of the focus card */
  action?: { label: string, onClick?: () => void }
}>(), {
  compareLabel: 'vs. last period',
  currentLabel: 'This period',
  previousLabel: 'Last period',
  formatMoney: formatKpiMoney,
  icon: 'i-lucide-box',
})

defineSlots<{ icon?: () => unknown }>()

const range = defineModel<string | undefined>('range', { default: undefined })
const segment = defineModel<string | undefined>('segment', { default: undefined })
const ownRange = ref(props.defaultRange ?? props.ranges[0]?.id ?? '')
const ownSegment = ref(props.defaultSegment ?? props.segments?.[0]?.id ?? '')
const rangeId = computed({
  get: () => range.value ?? ownRange.value,
  set: (v) => { ownRange.value = v; range.value = v },
})
const segmentId = computed({
  get: () => segment.value ?? ownSegment.value,
  set: (v) => { ownSegment.value = v; segment.value = v },
})

const d = computed(() => props.data[rangeId.value] ?? Object.values(props.data)[0]!)
const labels = computed(() => d.value.labels)
const edges = computed(() => [labels.value[0] ?? '', labels.value.at(-1) ?? ''])

const fmt = (money?: boolean) => (money ? props.formatMoney : (n: number) => count.format(n))

const stats = computed(() => d.value.stats.map(s => ({
  ...s,
  value: total(s.series),
  change: changeOf(total(s.series), s.previous),
  format: fmt(s.money),
})))

const overview = computed(() => {
  const o = d.value.overview
  const lines = (segmentId.value && o.segments?.[segmentId.value]) || o
  const now = total(lines.current)
  return {
    label: o.label,
    value: now,
    change: changeOf(now, total(lines.previous)),
    format: fmt(o.money),
    series: [
      { label: props.currentLabel, values: lines.current, color: 'var(--kb-accent)' },
      { label: props.previousLabel, values: lines.previous, color: 'var(--kb-soft)', previous: true },
    ],
  }
})

// --- Focus card: its number and legend roll with the range
const focus = computed(() => {
  const f = d.value.focus
  const now = total(f.series)
  return { ...f, now, change: changeOf(now, f.previous) }
})
const rolled = ref({ now: 0, prev: 0 })
let raf = 0
let reduced = false
function roll() {
  cancelAnimationFrame(raf)
  const to = { now: focus.value.now, prev: focus.value.previous }
  if (reduced) return void (rolled.value = to)
  const from = { ...rolled.value }
  const t0 = performance.now()
  const tick = (t: number) => {
    const k = Math.min(1, (t - t0) / 600)
    const e = 1 - (1 - k) ** 3
    rolled.value = { now: from.now + (to.now - from.now) * e, prev: from.prev + (to.prev - from.prev) * e }
    if (k < 1) raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}
watch(() => [focus.value.now, focus.value.previous], roll)

const unitFor = (n: number) => (Math.round(n) === 1 ? focus.value.unitOne ?? focus.value.unit.replace(/s$/, '') : focus.value.unit)
const focusText = computed(() => `${count.format(rolled.value.now)} ${unitFor(focus.value.now)}`)
const focusFinal = computed(() => `${count.format(focus.value.now)} ${unitFor(focus.value.now)}`)

const badge = (change: number | undefined, lowerIsBetter = false) => {
  if (change == null) return null
  const text = `${Math.round(Math.abs(change))}%`
  const up = change > 0
  const flat = text === '0%'
  return { text, up, tone: flat ? 'flat' : up !== lowerIsBetter ? 'good' : 'bad', words: flat ? 'unchanged' : `${up ? 'up' : 'down'} ${text}` }
}
const focusBadge = computed(() => badge(focus.value.change))

// The focus chart reads its day out through a status line
const focusIndex = ref<number | null>(null)
const focusStatus = computed(() => {
  const i = focusIndex.value
  if (i == null) return ''
  const v = focus.value.series[i]
  return `${labels.value[i]}: ${v == null ? 'no data' : `${count.format(v)} ${unitFor(v)}`}`
})

// The focus chart fills whatever height the card has left
const trendBox = ref<HTMLElement>()
const trendH = ref(88)
let ro: ResizeObserver | undefined

onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  roll()
  ro = new ResizeObserver(() => {
    if (trendBox.value) trendH.value = Math.max(40, Math.floor(trendBox.value.clientHeight))
  })
  if (trendBox.value) ro.observe(trendBox.value)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  ro?.disconnect()
})
</script>

<template>
  <div class="kb min-w-0 text-[13px] leading-5">
    <div class="flex min-w-0 items-center gap-3">
      <h2 class="m-0 min-w-0 flex-1 truncate text-[15px] leading-6 font-medium text-(--kb-strong)" :title="title">
        {{ title }}
      </h2>
      <KpiBoardPick v-model="rangeId" label="Date range" :options="ranges" icon="i-lucide-calendar" />
    </div>

    <div class="kb-grid mt-3">
      <div v-for="(s, i) in stats" :key="s.id" class="kb-rise min-w-0" :style="{ '--n': i }">
        <StatCard
          :label="s.label"
          :value="s.value"
          :format="s.format"
          :change="s.change"
          :change-label="compareLabel"
          :lower-is-better="s.lowerIsBetter"
          class="h-full"
        >
          <template #chart>
            <TrendChart
              variant="sparkline"
              :axis="false"
              :height="56"
              :labels="labels"
              :series="[{ label: s.label, values: s.series, color: 'var(--kb-accent)' }]"
              :format="s.format"
              :label="`${s.label}, by day`"
            />
            <div class="mt-2 flex justify-between text-[11px] leading-4 text-(--kb-muted) tabular-nums" aria-hidden="true">
              <span>{{ edges[0] }}</span>
              <span>{{ edges[1] }}</span>
            </div>
          </template>
        </StatCard>
      </div>

      <div class="kb-rise kb-overview min-w-0" :style="{ '--n': stats.length }">
        <StatCard
          :label="overview.label"
          :value="overview.value"
          :format="overview.format"
          :change="overview.change"
          :change-label="compareLabel"
          class="h-full"
        >
          <template v-if="segments?.length" #action>
            <KpiBoardPick v-model="segmentId" label="Segment" :options="segments" icon="i-lucide-list-filter" />
          </template>
          <template #chart>
            <div class="relative">
              <span v-for="y in [0, 50, 100]" :key="y" class="kb-gridline" :style="{ top: `calc(${y / 100} * 190px)` }" aria-hidden="true" />
              <TrendChart
                variant="area"
                axis="x"
                :height="190"
                :labels="labels"
                :series="overview.series"
                :format="overview.format"
                :label="`${overview.label}, ${currentLabel} against ${previousLabel}`"
              />
            </div>
          </template>
        </StatCard>
      </div>

      <section class="kb-rise kb-card kb-raised kb-focus flex min-w-0 flex-col rounded-[10px] p-4" :aria-label="focus.name" :style="{ '--n': stats.length + 1 }">
        <header class="flex h-9 min-w-0 items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-2.5">
            <span class="kb-raised grid size-8 shrink-0 place-items-center rounded-lg text-(--kb-muted)">
              <slot name="icon">
                <UIcon :name="icon" class="size-4" />
              </slot>
            </span>
            <span class="flex min-w-0 flex-col">
              <b class="truncate font-medium text-(--kb-strong)" :title="focus.name">{{ focus.name }}</b>
              <span v-if="focus.detail" class="truncate text-xs leading-4 text-(--kb-muted)" :title="focus.detail">{{ focus.detail }}</span>
            </span>
          </div>
          <button
            v-if="setup"
            type="button"
            class="kb-raised kb-btn inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-md ps-2 pe-2.5 font-medium text-(--kb-strong)"
            @click="setup.onClick?.()"
          >
            <UIcon name="i-lucide-settings-2" class="size-[13px] text-(--kb-muted)" />
            <span class="truncate" :title="setup.label">{{ setup.label }}</span>
          </button>
        </header>

        <div class="mt-4 truncate text-xs leading-4 text-(--kb-muted)" :title="focus.label">{{ focus.label }}</div>
        <div class="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 tabular-nums">
          <b class="text-xl leading-7 font-medium tracking-[-0.01em] text-(--kb-strong)">
            <span aria-hidden="true">{{ focusText }}</span>
            <span class="sr-only">{{ focusFinal }}</span>
          </b>
          <span v-if="focusBadge" class="inline-flex min-w-0 items-center gap-1.5 text-xs leading-4 text-(--kb-muted)">
            <span class="kb-change inline-flex h-5 shrink-0 items-center gap-1 rounded-[5px] px-1.5 font-medium" :data-tone="focusBadge.tone">
              <svg width="7" height="7" viewBox="0 0 8 8" aria-hidden="true" :class="!focusBadge.up && '-scale-y-100'"><path d="M4 1.2 7.2 6.4H.8L4 1.2Z" fill="currentColor" /></svg>
              <span aria-hidden="true">{{ focusBadge.text }}</span>
              <span class="sr-only">{{ focusBadge.words }} {{ compareLabel }}</span>
            </span>
            <span class="truncate" :title="compareLabel" aria-hidden="true">{{ compareLabel }}</span>
          </span>
        </div>
        <span class="sr-only" role="status">{{ focusStatus }}</span>

        <div ref="trendBox" class="relative mt-4 min-h-10 flex-1">
          <div class="absolute inset-x-0 top-0">
            <TrendChart
              v-model:index="focusIndex"
              variant="sparkline"
              :axis="false"
              :tooltip="false"
              :height="trendH"
              :labels="labels"
              :series="[{ label: focus.label, values: focus.series, color: 'var(--kb-accent)' }]"
              :label="`${focus.label}, by day`"
            />
          </div>
        </div>

        <div class="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs leading-4 text-(--kb-muted) tabular-nums">
          <span>{{ previousLabel }}</span>
          <b class="me-2 font-medium">{{ count.format(rolled.prev) }}</b>
          <span>{{ currentLabel }}</span>
          <b class="font-medium text-(--kb-strong)">{{ count.format(rolled.now) }}</b>
        </div>

        <button
          v-if="action"
          type="button"
          class="kb-raised kb-btn mt-4 flex h-8 w-full shrink-0 cursor-pointer items-center justify-center rounded-lg px-3 font-medium text-(--kb-strong)"
          @click="action.onClick?.()"
        >
          <span class="truncate" :title="action.label">{{ action.label }}</span>
        </button>
      </section>
    </div>
  </div>
</template>

<style>
.kb {
  --kb-bg: #fff;
  --kb-strong: #000;
  --kb-text: rgba(0, 0, 0, 0.88);
  --kb-soft-text: rgba(0, 0, 0, 0.61);
  --kb-muted: rgba(0, 0, 0, 0.45);
  --kb-line: rgba(0, 0, 0, 0.06);
  --kb-hover: rgba(0, 0, 0, 0.04);
  --kb-accent: #0070d6;
  --kb-soft: rgba(0, 96, 226, 0.32);
  --kb-good: #1e8a4f;
  --kb-good-bg: rgba(95, 200, 138, 0.1);
  --kb-bad: #c4320a;
  --kb-bad-bg: rgba(240, 68, 56, 0.1);
  --kb-flat-bg: rgba(0, 0, 0, 0.05);
  --kb-sh: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --kb-menu-sh: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 12px 30px -6px rgba(0, 0, 0, 0.16);
  container-type: inline-size;
}
.dark .kb, [data-theme="dark"] .kb {
  --kb-bg: #1c1c1e;
  --kb-strong: #fff;
  --kb-text: rgba(255, 255, 255, 0.88);
  --kb-soft-text: rgba(255, 255, 255, 0.61);
  --kb-muted: rgba(255, 255, 255, 0.45);
  --kb-line: rgba(255, 255, 255, 0.08);
  --kb-hover: rgba(255, 255, 255, 0.06);
  --kb-accent: #4fb0fe;
  --kb-soft: color-mix(in srgb, #4fb0fe 45%, transparent);
  --kb-good: #5fc88a;
  --kb-good-bg: rgba(125, 207, 159, 0.12);
  --kb-bad: #ff8a7a;
  --kb-bad-bg: rgba(255, 107, 95, 0.12);
  --kb-flat-bg: rgba(255, 255, 255, 0.07);
  --kb-sh: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.4);
  --kb-menu-sh: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 12px 30px rgba(0, 0, 0, 0.5);
}
.kb { color: var(--kb-soft-text); }
.kb-raised { background: var(--kb-bg); box-shadow: var(--kb-sh); }
.kb-btn, .kb-pick { transition: background-color 140ms; }
.kb-btn:hover, .kb-pick:hover { background: color-mix(in srgb, var(--kb-bg), var(--kb-strong) 3%); }
.kb-btn:focus-visible, .kb-pick:focus-visible { outline: 2px solid var(--kb-accent); outline-offset: 2px; }
.kb-menu { background: var(--kb-bg); box-shadow: var(--kb-menu-sh); }
.kb-menu [data-active] { background: var(--kb-hover); }
.kb-menu-enter-active, .kb-menu-leave-active { transition: opacity 140ms, transform 160ms cubic-bezier(0.22, 1, 0.36, 1); }
.kb-menu-enter-from, .kb-menu-leave-to { opacity: 0; transform: translateY(-4px) scale(0.98); }
.kb-change[data-tone="good"] { color: var(--kb-good); background: var(--kb-good-bg); }
.kb-change[data-tone="bad"] { color: var(--kb-bad); background: var(--kb-bad-bg); }
.kb-change[data-tone="flat"] { color: var(--kb-soft-text); background: var(--kb-flat-bg); }
.kb-gridline { position: absolute; inset-inline: 0; border-top: 1px solid var(--kb-line); }
.kb-focus .trc-plot { border-radius: 0; }

.kb-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.kb-overview { grid-column: span 2; }
@container (max-width: 819px) {
  .kb-overview, .kb-focus { grid-column: 1 / -1; }
}
@container (max-width: 599px) {
  .kb-grid { grid-template-columns: minmax(0, 1fr); }
}

.kb-rise { animation: kb-rise 520ms cubic-bezier(0.22, 1, 0.36, 1) backwards; animation-delay: calc(var(--n) * 70ms); }
@keyframes kb-rise { from { opacity: 0; transform: translateY(10px); } }
@media (prefers-reduced-motion: reduce) {
  .kb-rise, .kb-menu-enter-active, .kb-menu-leave-active { animation: none; transition: none; }
}
</style>

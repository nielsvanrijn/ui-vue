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

const PALETTE = ['#f04438', '#e6b000', '#5cc98a', '#0a8cff', '#8b5cf6', '#f97316']
const SHADES = [100, 50, 26, 14, 8]
const METRIC_LABEL: Record<UsageMetric, string> = { tokens: 'Tokens', cost: 'Cost', requests: 'Requests' }
const UNIT: Record<UsageMetric, string> = { tokens: 'tokens', cost: '', requests: 'requests' }

export const USAGE_KINDS: Record<string, UsageKind> = {
  search: { label: 'Search', color: '#f04438', icon: 'i-lucide-search' },
  analyze: { label: 'Analyze', color: '#e6b000', icon: 'i-lucide-chart-column' },
  code: { label: 'Code', color: '#5cc98a', icon: 'i-lucide-code' },
  test: { label: 'Test', color: '#0a8cff', icon: 'i-lucide-flask-conical' },
  plan: { label: 'Plan', color: '#8b5cf6', icon: 'i-lucide-list-checks' },
  read: { label: 'Read', color: '#14b8a6', icon: 'i-lucide-book-open' },
  write: { label: 'Write', color: '#f97316', icon: 'i-lucide-pen-line' },
  check: { label: 'Check', color: '#64748b', icon: 'i-lucide-circle-check' },
}

const safe = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0)

function compact(n: number) {
  const units = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'k']] as const
  for (const [v, s] of units) {
    if (n >= v * 0.9995) {
      const x = n / v
      return `${x >= 100 ? Math.round(x) : x >= 10 ? +x.toFixed(1) : +x.toFixed(2)}${s}`
    }
  }
  return String(Math.round(n))
}
/** Short numbers for bars, axis and card */
function short(m: UsageMetric, n: number) {
  if (m === 'cost') {
    if (n >= 1000) return `$${compact(n)}`
    if (n >= 10 || n === 0) return `$${Math.round(n)}`
    return `$${+n.toFixed(1)}`
  }
  return n >= 10000 || m === 'tokens' ? compact(n) : Math.round(n).toLocaleString('en-US')
}
function total(m: UsageMetric, n: number) {
  if (m === 'cost') return n >= 10000 ? `$${compact(n)}` : `$${n.toFixed(2)}`
  return short(m, n)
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
import { computed, nextTick, onMounted, ref, useId } from 'vue'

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
}

const props = withDefaults(defineProps<ModelUsageProps>(), {
  metrics: () => ['tokens', 'cost', 'requests'],
  title: 'This week',
  since: 'last week',
})
defineSlots<{
  /** A company's logo, under its bar, in the card and above the tasks */
  logo?: (props: { company: UsageCompany }) => unknown
}>()

const uid = useId()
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

const shadeOf = (color: string, shade: number) => (shade >= 100 ? color : `color-mix(in oklab, ${color} ${shade}%, var(--ui-bg))`)
const sharePct = (v: number, sum: number) => {
  if (!sum || !v) return '0%'
  const p = (v / sum) * 100
  return p < 1 ? '<1%' : `${Math.round(p)}%`
}

// The bar in focus or under the pointer
const active = ref<number | null>(null)
const activeBar = computed(() => (active.value == null ? null : bars.value[active.value] ?? null))
const cursor = ref(0)
const barRefs = ref<HTMLButtonElement[]>([])
function focusBar(i: number) {
  cursor.value = i
  active.value = i
  nextTick(() => barRefs.value[i]?.focus())
}
function onChartKey(e: KeyboardEvent) {
  const n = bars.value.length
  if (!n) return
  if (e.key === 'ArrowRight') { e.preventDefault(); focusBar((cursor.value + 1) % n) }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); focusBar((cursor.value - 1 + n) % n) }
  else if (e.key === 'Home') { e.preventDefault(); focusBar(0) }
  else if (e.key === 'End') { e.preventDefault(); focusBar(n - 1) }
  else if (e.key === 'Escape') active.value = null
}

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

const entered = ref(false)
onMounted(() => requestAnimationFrame(() => (entered.value = true)))

const unit = computed(() => UNIT[metric.value])
const barLabel = (b: (typeof bars.value)[number]) => `${b.company.name}: ${total(metric.value, b.sum)}${unit.value ? ` ${unit.value}` : ''}`
const emptyText = computed(() => `No usage ${props.title.toLowerCase()}`)
</script>

<template>
  <section class="mus @container w-full min-w-0 rounded-xl bg-default text-[13px]/5 text-default ring ring-default" :aria-labelledby="`${uid}-t`">
    <div class="px-6 pt-[22px]">
      <header class="mus-head flex items-center gap-3">
        <p class="m-0 flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <span :id="`${uid}-t`" class="text-muted">{{ title }}</span>
          <span class="font-medium text-highlighted tabular-nums">{{ total(metric, grand) }}</span>
          <span v-if="delta != null" class="mus-delta" :data-down="delta < 0 || undefined">{{ delta > 0 ? '+' : '' }}{{ delta }}% since {{ since }}</span>
        </p>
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
      <div class="mus-chart relative mt-7 flex" :data-in="entered || undefined">
        <div class="relative h-[200px] w-10 shrink-0" aria-hidden="true">
          <span v-for="t in [0, 0.5, 1]" :key="t" class="absolute end-2 translate-y-1/2 text-xs leading-[18px] text-dimmed tabular-nums" :style="{ bottom: `${t * 100}%` }">{{ short(metric, axisMax * t) }}</span>
        </div>
        <div class="relative min-w-0 flex-1">
          <div class="relative h-[200px]">
            <div class="pointer-events-none absolute inset-0" aria-hidden="true">
              <span v-for="t in [0, 0.5, 1]" :key="t" class="mus-grid absolute inset-x-0" :style="{ bottom: `${t * 100}%` }" />
            </div>
            <p v-if="!grand" class="absolute inset-0 m-0 grid place-items-center text-muted">
              {{ emptyText }}
            </p>
            <div class="absolute inset-0 grid" :style="{ gridTemplateColumns: `repeat(${Math.max(1, bars.length)}, minmax(0, 1fr))` }" role="group" aria-label="Usage per company" @keydown="onChartKey" @mouseleave="active = null">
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
                @mouseenter="active = i; cursor = i"
                @focus="active = i; cursor = i"
                @blur="active = null"
              >
                <span class="mus-bar-wrap" :style="{ height: pctOf(b.sum), transitionDelay: entered ? '0ms' : undefined, animationDelay: `${i * 70}ms` }">
                  <span class="mus-value tabular-nums">{{ short(metric, b.sum) }}</span>
                  <span class="mus-bar">
                    <span
                      v-for="m in b.models"
                      :key="m.id"
                      class="mus-seg"
                      :style="{ flexGrow: m.value, background: shadeOf(b.color, m.shade) }"
                    />
                  </span>
                </span>
              </button>
            </div>

            <!-- The card sits beside its bar, never over the header -->
            <div
              v-if="activeBar"
              :id="`${uid}-card`"
              role="tooltip"
              class="mus-card"
              :style="active! >= bars.length / 2
                ? { right: `calc(${100 - ((active! + 0.5) / bars.length) * 100}% + 44px)` }
                : { left: `calc(${((active! + 0.5) / bars.length) * 100}% + 44px)` }"
            >
              <p class="m-0 flex items-center gap-2 font-medium text-highlighted">
                <slot name="logo" :company="activeBar.company"><UIcon v-if="activeBar.company.logo" :name="activeBar.company.logo" class="size-4 shrink-0" :style="{ color: activeBar.company.logoColor }" /></slot>
                <span class="truncate">{{ activeBar.company.name }}</span>
              </p>
              <div class="mt-2 grid gap-1">
                <p v-for="m in activeBar.models" :key="m.id" class="m-0 flex items-center gap-2">
                  <span class="size-2 shrink-0 rounded-[2px]" :style="{ background: shadeOf(activeBar.color, m.shade) }" />
                  <span class="min-w-0 flex-1 truncate text-muted">{{ m.name }}</span>
                  <span class="w-10 text-end text-dimmed tabular-nums">{{ sharePct(m.value, activeBar.sum) }}</span>
                  <span class="min-w-11 text-end font-medium text-highlighted tabular-nums">{{ short(metric, m.value) }}</span>
                </p>
                <p v-if="!activeBar.models.length" class="m-0 text-muted">No models</p>
              </div>
              <p class="m-0 mt-2 flex justify-between border-t border-default pt-2">
                <span class="text-muted">Total</span>
                <span class="font-medium text-highlighted tabular-nums">{{ short(metric, activeBar.sum) }}</span>
              </p>
            </div>
          </div>
          <div class="grid h-10 items-center" :style="{ gridTemplateColumns: `repeat(${Math.max(1, bars.length)}, minmax(0, 1fr))` }" aria-hidden="true">
            <span
              v-for="(b, i) in bars"
              :key="b.company.id"
              class="mus-x"
              :data-dim="(active !== null && active !== i) || undefined"
              :data-on="active === i || undefined"
              :data-logo="!!b.company.logo || !!$slots.logo || undefined"
            >
              <slot name="logo" :company="b.company"><UIcon v-if="b.company.logo" :name="b.company.logo" class="size-4 shrink-0" :style="{ color: b.company.logoColor }" /></slot>
              <span class="mus-x-name truncate">{{ b.company.name }}</span>
            </span>
          </div>
        </div>
      </div>
    </div>

    <div v-if="tasks.length" class="mx-4 mt-2.5 border-t border-default px-2 pt-4 pb-5">
      <p :id="`${uid}-tasks`" class="m-0 flex h-5 items-center gap-2 text-xs/5 text-dimmed">
        <template v-if="activeBar">
          Tasks
          <span class="inline-flex items-center gap-1.5 font-medium text-highlighted">
            <slot name="logo" :company="activeBar.company"><UIcon v-if="activeBar.company.logo" :name="activeBar.company.logo" class="size-4 shrink-0" :style="{ color: activeBar.company.logoColor }" /></slot>
            {{ activeBar.company.name }}
          </span>
        </template>
        <template v-else>Tasks across all models</template>
      </p>
      <ul class="mus-tasks m-0 mt-2.5 list-none p-0" :aria-labelledby="`${uid}-tasks`">
        <li v-for="t in tasks" :key="t.key" class="mus-task" :data-zero="t.value === 0 || undefined">
          <span class="mus-task-tile" :style="{ '--c': t.color }" aria-hidden="true">
            <UIcon v-if="t.icon" :name="t.icon" class="size-3" />
          </span>
          <span class="min-w-0 flex-1 truncate">{{ t.label }}</span>
          <span class="mus-task-bar" aria-hidden="true"><span :style="{ width: `${t.pct}%`, background: t.color }" /></span>
          <span class="w-11 text-end text-highlighted tabular-nums">{{ t.pct > 0 && t.pct < 1 ? '<1' : Math.round(t.pct) }}%</span>
        </li>
      </ul>
    </div>
    <div v-else class="h-4" />
  </section>
</template>

<style>
.mus { --mus-track: #f0f0f0; }
.dark .mus,
[data-theme='dark'] .mus { --mus-track: #2c2c2f; }

.mus-delta {
  padding: 0 0.375rem;
  border-radius: 0.375rem;
  background: color-mix(in oklab, #22c55e 13%, transparent);
  font-size: 13px;
  line-height: 1.375rem;
  color: #15803d;
}
.mus-delta[data-down] { background: color-mix(in oklab, #ef4444 11%, transparent); color: #c0262d; }
.dark .mus-delta { color: #6fd398; }
.dark .mus-delta[data-down] { color: #f87171; }

.mus-metrics { display: flex; flex-shrink: 0; gap: 0.25rem; }
.mus-metric {
  height: 1.625rem;
  padding: 0 0.5rem;
  border-radius: 0.5rem;
  font-size: 13px;
  color: var(--ui-text-muted);
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}
.mus-metric:hover { color: var(--ui-text-highlighted); }
.mus-metric[aria-pressed='true'] { background: var(--ui-bg-elevated); color: var(--ui-text-highlighted); }
.dark .mus-metric[aria-pressed='true'] { background: var(--ui-bg-accented); }

.mus-grid { border-top: 1px solid var(--ui-border); }
.mus-slot {
  position: relative;
  display: flex;
  height: 100%;
  align-items: flex-end;
  justify-content: center;
  border-radius: 0.5rem;
  cursor: default;
  outline: none;
}
.mus-slot:focus-visible { box-shadow: inset 0 0 0 2px var(--ui-primary); }
.mus-bar-wrap {
  position: relative;
  display: flex;
  width: min(64px, 70%);
  flex-direction: column;
  transition: height 480ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease;
}
.mus-chart:not([data-in]) .mus-bar-wrap { opacity: 0; }
.mus-chart[data-in] .mus-bar-wrap { animation: mus-rise 620ms cubic-bezier(0.22, 1, 0.36, 1) backwards; transform-origin: bottom; }
.mus-value {
  position: absolute;
  bottom: calc(100% + 0.5rem);
  left: 50%;
  translate: -50% 0;
  font-size: 12px;
  line-height: 16px;
  white-space: nowrap;
  color: var(--ui-text-dimmed);
  transition: color 160ms ease;
}
.mus-slot[data-on] .mus-value { color: var(--ui-text-highlighted); }
.mus-slot[data-dim] .mus-value { opacity: 0.5; }
.mus-bar {
  display: flex;
  height: 100%;
  flex-direction: column-reverse;
  border-radius: 5px 5px 0 0;
  overflow: hidden;
}
.mus-seg {
  flex-basis: 0;
  min-height: 0;
  transition: flex-grow 480ms cubic-bezier(0.22, 1, 0.36, 1);
}
.mus-seg + .mus-seg { box-shadow: inset 0 -2px 0 var(--ui-bg); }
.mus-slot[data-dim] .mus-bar { opacity: 0.4; }
.dark .mus-slot[data-dim] .mus-bar { opacity: 0.35; }
.mus-bar { transition: opacity 180ms ease; }

.mus-x {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  font-size: 12px;
  line-height: 18px;
  color: var(--ui-text-muted);
  transition: color 160ms ease, opacity 160ms ease;
}
.mus-x[data-on] { color: var(--ui-text-highlighted); }
.mus-x[data-dim] { opacity: 0.45; }

.mus-card {
  position: absolute;
  z-index: 10;
  top: 2.125rem;
  width: 14.5rem;
  max-width: calc(100% - 1rem);
  padding: 0.75rem;
  border-radius: 0.75rem;
  background: var(--ui-bg);
  box-shadow: 0 10px 28px -8px rgb(0 0 0 / 0.14), 0 0 0 1px var(--ui-border);
  font-size: 12px;
  line-height: 18px;
  pointer-events: none;
}
.dark .mus-card { background: var(--ui-bg-muted); box-shadow: 0 10px 28px -8px rgb(0 0 0 / 0.6), 0 0 0 1px var(--ui-border-accented); }

.mus-tasks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.125rem 2rem; }
.mus-task {
  display: flex;
  height: 1.875rem;
  align-items: center;
  gap: 0.625rem;
  font-size: 13px;
  color: var(--ui-text-muted);
  transition: opacity 160ms ease;
}
.mus-task[data-zero] { opacity: 0.4; }
.mus-task-tile {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 1.25rem;
  height: 1.25rem;
  border-radius: 0.3125rem;
  background: color-mix(in oklab, var(--c) 13%, transparent);
  color: var(--c);
}
.mus-task-bar {
  position: relative;
  flex-shrink: 0;
  width: 3.5rem;
  height: 4px;
  border-radius: 999px;
  background: var(--mus-track);
  overflow: hidden;
}
.mus-task-bar > span { position: absolute; inset: 0 auto 0 0; border-radius: inherit; transition: width 400ms cubic-bezier(0.22, 1, 0.36, 1); }

@keyframes mus-rise { from { transform: scaleY(0); opacity: 0; } }

@container (max-width: 420px) {
  .mus-head { flex-direction: column; align-items: flex-start; }
  .mus-x[data-logo] .mus-x-name { display: none; }
  .mus-tasks { grid-template-columns: minmax(0, 1fr); }
  .mus-card { left: 0.5rem !important; right: 0.5rem !important; width: auto; max-width: none; }
}
@media (prefers-reduced-motion: reduce) {
  .mus *, .mus-chart[data-in] .mus-bar-wrap { transition: none !important; animation: none !important; }
}
</style>

<script lang="ts">
export type BreakdownRecord = Record<string, string | number | null | undefined>

export interface Dimension {
  key: string
  label: string
  /** In order – also the order of bars, stacks and columns */
  values: string[]
  /** CSS color per value, for segments and the slice icons */
  colors?: Record<string, string>
  /** Iconify name per value, shown under the bars and in the table */
  icons?: Record<string, string>
}

export interface Measure {
  key: string
  label: string
  /** "tasks", "points" */
  unit: string
  /** Field to sum – without it records are counted */
  field?: string
}

const PALETTE = ['#0b84f3', '#e8a80c', '#8b5cf6', '#14b8a6', '#e5484d', '#f97316', '#64748b', '#22c55e']

function niceMax(n: number) {
  if (n <= 0) return 4
  const raw = n / 5
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 2, 2.5, 5, 10].find(s => s * mag >= raw) ?? 10) * mag
  return { max: Math.ceil(n / step) * step, step }
}
const fmt = (n: number) => (Number.isInteger(n) ? n : Math.round(n * 10) / 10).toLocaleString('en-US')
</script>

<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import BreakdownChartMenu from './BreakdownChartMenu.vue'

export interface BreakdownChartProps {
  /** Flat records – one per task, ticket or order */
  records: BreakdownRecord[]
  dimensions: Dimension[]
  measures: Measure[]
  title?: string
  defaultMeasure?: string
  /** Dimension along the bars */
  defaultSlice?: string
  /** Dimension that stacks the bars, or "none" */
  defaultSegment?: string
}

const props = withDefaults(defineProps<BreakdownChartProps>(), { title: 'Workload' })
defineSlots<{
  /** Replaces a slice value's icon under the bars, in the breakdown and in the table */
  'slice-icon'?: (props: { value: string, icon: string, color?: string }) => unknown
}>()

const uid = useId()
const measureKey = ref(props.defaultMeasure ?? props.measures[0]?.key ?? '')
const sliceKey = ref(props.defaultSlice ?? props.dimensions[0]?.key ?? '')
const segmentKey = ref(props.defaultSegment ?? props.dimensions.find(d => d.key !== sliceKey.value)?.key ?? 'none')

const measure = computed(() => props.measures.find(m => m.key === measureKey.value) ?? props.measures[0])
const slice = computed(() => props.dimensions.find(d => d.key === sliceKey.value) ?? props.dimensions[0]!)
const segment = computed(() => (segmentKey.value === 'none' ? null : props.dimensions.find(d => d.key === segmentKey.value) ?? null))

// A segment can't be the dimension along the bars
watch(sliceKey, (k) => {
  if (segmentKey.value === k) segmentKey.value = props.dimensions.find(d => d.key !== k)?.key ?? 'none'
})

const hidden = ref<Set<string>>(new Set())
watch(segmentKey, () => (hidden.value = new Set()))
function toggle(v: string) {
  const next = new Set(hidden.value)
  if (next.has(v)) next.delete(v)
  else next.add(v)
  hidden.value = next
}

const segValues = computed(() => segment.value?.values ?? [])
const colorOf = (v: string, i: number) => segment.value?.colors?.[v] ?? PALETTE[i % PALETTE.length]!

// slice value → segment value → sum
const matrix = computed(() => {
  const field = measure.value?.field
  const m = new Map<string, Map<string, number>>()
  for (const s of slice.value.values) m.set(s, new Map())
  for (const r of props.records) {
    const row = m.get(String(r[slice.value.key]))
    if (!row) continue
    const seg = segment.value ? String(r[segment.value.key]) : '_'
    if (segment.value && !segValues.value.includes(seg)) continue
    const v = field ? Number(r[field]) || 0 : 1
    row.set(seg, (row.get(seg) ?? 0) + v)
  }
  return m
})

const rows = computed(() => slice.value.values.map((s) => {
  const cells = matrix.value.get(s)!
  const segs = segment.value
    ? segValues.value.map((v, i) => ({ value: v, amount: cells.get(v) ?? 0, color: colorOf(v, i), hidden: hidden.value.has(v) }))
    : [{ value: '_', amount: cells.get('_') ?? 0, color: 'var(--ui-bkc-single)', hidden: false }]
  return {
    value: s,
    segs,
    total: segs.filter(x => !x.hidden).reduce((n, x) => n + x.amount, 0),
    all: segs.reduce((n, x) => n + x.amount, 0),
  }
}))
const total = computed(() => rows.value.reduce((n, r) => n + r.total, 0))
// The axis follows every segment, so toggling the legend doesn't rescale it
const axis = computed(() => {
  const r = niceMax(Math.max(0, ...rows.value.map(x => x.all)))
  return typeof r === 'number' ? { max: r, step: 1 } : r
})
const ticks = computed(() => {
  const out: number[] = []
  for (let t = 0; t <= axis.value.max + 1e-9; t += axis.value.step) out.push(t)
  return out
})
const h = (n: number) => `${(n / axis.value.max) * 100}%`

const active = ref<string | null>(null)
const activeRow = computed(() => rows.value.find(r => r.value === active.value) ?? null)
const activeIndex = computed(() => rows.value.findIndex(r => r.value === active.value))
const tipSegs = computed(() => (activeRow.value?.segs ?? []).filter(s => !s.hidden && segment.value).slice().sort((a, b) => b.amount - a.amount))

const measureOptions = computed(() => props.measures.map(m => ({ value: m.key, label: m.label })))
const sliceOptions = computed(() => props.dimensions.map(d => ({ value: d.key, label: d.label })))
const segmentOptions = computed(() => [{ value: 'none', label: 'None' }, ...props.dimensions.filter(d => d.key !== sliceKey.value).map(d => ({ value: d.key, label: d.label }))])

const unit = computed(() => measure.value?.unit ?? '')
const iconOf = (v: string) => slice.value.icons?.[v]
const iconColor = (v: string) => slice.value.colors?.[v]
</script>

<template>
  <section class="bkc @container w-full min-w-0 rounded-xl bg-default text-[13px] leading-5 text-default ring ring-default" :aria-labelledby="`${uid}-t`">
    <div class="px-4 pt-3.5">
      <header class="flex items-baseline gap-3">
        <h3 :id="`${uid}-t`" class="m-0 truncate text-[15px] leading-6 font-medium text-highlighted">
          {{ title }}
        </h3>
        <span class="ms-auto shrink-0 text-xs text-muted" aria-live="polite"><span class="text-[15px] leading-6 font-medium text-highlighted tabular-nums">{{ fmt(total) }}</span> {{ unit }}</span>
      </header>

      <div class="bkc-pickers mt-3 grid grid-cols-3 gap-2">
        <div v-for="p in [
          { label: 'Measure', model: measureKey, options: measureOptions, set: (v: string) => (measureKey = v) },
          { label: 'Slice', model: sliceKey, options: sliceOptions, set: (v: string) => (sliceKey = v) },
          { label: 'Segment', model: segmentKey, options: segmentOptions, set: (v: string) => (segmentKey = v) },
        ]" :key="p.label" class="grid min-w-0 gap-1"
        >
          <span class="ps-0.5 text-xs text-muted">{{ p.label }}</span>
          <BreakdownChartMenu
            :model-value="p.model"
            :options="p.options"
            :label="`${p.label}, ${p.options.find(o => o.value === p.model)?.label ?? ''}`"
            align="stretch"
            button-class="bkc-field"
            @update:model-value="p.set($event as string)"
          >
            <template #default="{ open }">
              <span class="truncate">{{ p.options.find(o => o.value === p.model)?.label }}</span>
              <UIcon name="i-lucide-chevron-down" class="ms-auto size-3.5 shrink-0 text-muted transition-transform duration-200" :class="open && 'rotate-180'" />
            </template>
          </BreakdownChartMenu>
        </div>
      </div>

      <!-- Chart -->
      <div class="relative mt-4 flex">
        <div class="relative h-[196px] flex-1">
          <div class="pointer-events-none absolute inset-0" aria-hidden="true">
            <span v-for="t in ticks" :key="t" class="bkc-grid absolute inset-x-0" :data-zero="t === 0 || undefined" :style="{ bottom: h(t) }" />
          </div>
          <div class="absolute inset-0 grid" :style="{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` }" @mouseleave="active = null">
            <button
              v-for="r in rows"
              :key="r.value"
              type="button"
              class="bkc-slot group relative flex h-full items-end justify-center outline-none"
              :data-dim="active !== null && active !== r.value ? '' : undefined"
              :aria-label="`${r.value}: ${fmt(r.total)} ${unit}`"
              :aria-describedby="active === r.value ? `${uid}-tip` : undefined"
              @mouseenter="active = r.value"
              @focus="active = r.value"
              @blur="active = null"
            >
              <span class="bkc-bar" :style="{ height: h(r.total) }">
                <span
                  v-for="s in r.segs"
                  :key="s.value"
                  class="bkc-seg"
                  :style="{ flexGrow: s.hidden ? 0 : s.amount, background: s.color }"
                />
              </span>
            </button>
          </div>

          <!-- Breakdown of the bar in focus -->
          <div
              v-if="activeRow"
              :id="`${uid}-tip`"
              role="tooltip"
              class="bkc-tip pointer-events-none absolute top-px z-10 w-[150px] rounded-lg bg-default p-1.5"
              :style="activeIndex >= rows.length / 2
                ? { right: `calc(${100 - ((activeIndex + 0.5) / rows.length) * 100}% + 20px)` }
                : { left: `calc(${((activeIndex + 0.5) / rows.length) * 100}% + 20px)` }"
            >
              <div class="flex items-center gap-1.5 px-1.5 py-1 font-medium text-highlighted">
                <template v-if="iconOf(activeRow.value)"><slot name="slice-icon" :value="activeRow.value" :icon="iconOf(activeRow.value)!" :color="iconColor(activeRow.value)"><UIcon :name="iconOf(activeRow.value)!" class="size-3.5 shrink-0" :style="{ color: iconColor(activeRow.value) }" /></slot></template>
                <span class="min-w-0 flex-1 truncate">{{ activeRow.value }}</span>
                <span class="tabular-nums">{{ fmt(activeRow.total) }}</span>
              </div>
              <div v-if="tipSegs.length" class="mt-0.5 border-t border-default pt-1">
                <div v-for="s in tipSegs" :key="s.value" class="flex items-center gap-1.5 px-1.5 text-[12.5px] leading-5 text-muted">
                  <span class="size-2 shrink-0 rounded-[2px]" :style="{ background: s.color }" />
                  <span class="min-w-0 flex-1 truncate">{{ s.value }}</span>
                  <span class="text-highlighted tabular-nums">{{ fmt(s.amount) }}</span>
                </div>
              </div>
            </div>
        </div>
        <div class="relative h-[196px] w-8 shrink-0" aria-hidden="true">
          <span v-for="t in ticks" :key="t" class="absolute end-0 translate-y-1/2 text-[11px] leading-4 text-dimmed tabular-nums" :style="{ bottom: h(t) }">{{ fmt(t) }}</span>
        </div>
      </div>
      <div class="me-8 grid h-9 items-center" :style="{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` }" aria-hidden="true">
        <span v-for="r in rows" :key="r.value" class="flex min-w-0 justify-center">
          <span class="bkc-x inline-flex min-w-0 items-center gap-1 rounded-md px-1 py-0.5 text-[12.5px] text-muted" :data-on="active === r.value || !iconOf(r.value) ? '' : undefined" :data-active="active === r.value && !!iconOf(r.value) || undefined">
            <template v-if="iconOf(r.value)"><slot name="slice-icon" :value="r.value" :icon="iconOf(r.value)!" :color="iconColor(r.value)"><UIcon :name="iconOf(r.value)!" class="size-3.5 shrink-0" :style="{ color: iconColor(r.value) }" /></slot></template>
            <span class="bkc-x-label truncate">{{ r.value }}</span>
          </span>
        </span>
      </div>
    </div>

    <!-- The same numbers as a table -->
    <div class="mt-1 overflow-x-auto border-t border-default">
      <table class="w-full border-collapse text-[13px]">
        <thead>
          <tr class="h-[34px] border-b border-default text-[10px] leading-4 font-medium tracking-[0.05em] text-dimmed uppercase">
            <th scope="col" class="ps-4 text-start font-medium">{{ slice.label }}</th>
            <th scope="col" class="px-2 text-end font-medium whitespace-nowrap">{{ measure?.label }}</th>
            <th v-for="(v, i) in segValues" :key="v" scope="col" class="px-2 text-end font-medium whitespace-nowrap last:pe-4" :class="hidden.has(v) && 'opacity-45'">
              <span class="inline-flex items-center gap-1.5"><span class="size-2 rounded-[2px]" :style="{ background: colorOf(v, i) }" aria-hidden="true" />{{ v }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="r in rows"
            :key="r.value"
            class="h-9 border-b border-default transition-colors duration-150 last:border-b-0"
            :class="active === r.value && 'bg-elevated/60'"
            @mouseenter="active = r.value"
            @mouseleave="active = null"
          >
            <th scope="row" class="ps-4 text-start font-normal text-highlighted">
              <span class="flex min-w-0 items-center gap-2.5">
                <template v-if="iconOf(r.value)"><slot name="slice-icon" :value="r.value" :icon="iconOf(r.value)!" :color="iconColor(r.value)"><UIcon :name="iconOf(r.value)!" class="size-3.5 shrink-0" :style="{ color: iconColor(r.value) }" aria-hidden="true" /></slot></template>
                <span class="truncate whitespace-nowrap">{{ r.value }}</span>
              </span>
            </th>
            <td class="px-2 text-end text-highlighted tabular-nums">{{ fmt(r.total) }}</td>
            <td v-for="s in segment ? r.segs : []" :key="s.value" class="px-2 text-end tabular-nums last:pe-4" :class="s.hidden ? 'text-dimmed opacity-60' : 'text-highlighted'">
              {{ fmt(s.amount) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="segment" class="flex flex-wrap items-center gap-1 border-t border-default px-3 py-2.5">
      <button
        v-for="(v, i) in segValues"
        :key="v"
        type="button"
        class="bkc-legend"
        :aria-pressed="!hidden.has(v)"
        :aria-label="`${v}, ${hidden.has(v) ? 'hidden' : 'shown'}`"
        @click="toggle(v)"
      >
        <span class="size-2 rounded-[2px]" :style="{ background: colorOf(v, i) }" aria-hidden="true" />{{ v }}
      </button>
      <button v-if="hidden.size" type="button" class="bkc-legend ms-auto font-medium text-highlighted!" @click="hidden = new Set()">
        Show all
      </button>
    </div>
  </section>
</template>

<style>
.bkc {
  --ui-bkc-neutral: #d6d6d6;
  --ui-bkc-single: var(--ui-primary);
}
.dark .bkc,
[data-theme='dark'] .bkc { --ui-bkc-neutral: #e2e2e2; }
.bkc-field {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  height: 1.75rem;
  padding: 0 0.5rem 0 0.5625rem;
  border-radius: 0.5rem;
  background: var(--ui-bg);
  box-shadow: inset 0 0 0 1px var(--ui-border);
  font-size: 13px;
  font-weight: 500;
  color: var(--ui-text-highlighted);
  text-align: start;
  cursor: pointer;
}
.bkc-field:hover, .bkc-field[aria-expanded='true'] { box-shadow: inset 0 0 0 1px var(--ui-border-accented); }
.bkc-field:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.bkc-slot { cursor: default; }
.bkc-slot:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: -2px; border-radius: 0.5rem; }
.bkc-bar {
  display: flex;
  flex-direction: column-reverse;
  width: 12px;
  border-radius: 3px 3px 0 0;
  overflow: hidden;
  transition: height 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease;
}
.bkc-seg {
  flex-basis: 0;
  min-height: 0;
  transition: flex-grow 420ms cubic-bezier(0.22, 1, 0.36, 1), background-color 200ms ease;
}
.bkc-seg + .bkc-seg { box-shadow: inset 0 -1px 0 var(--ui-bg); }
.bkc-slot[data-dim] .bkc-bar { opacity: 0.4; }
.bkc-tip { box-shadow: 0 8px 24px -6px rgb(0 0 0 / 0.14), 0 0 0 1px var(--ui-border); }
.dark .bkc-tip { background: var(--ui-bg-muted); }


.bkc-x-label { display: none; }
.bkc-x[data-on] .bkc-x-label { display: inline; }
.bkc-x[data-on] { color: var(--ui-text-highlighted); }
.bkc-x[data-active] {
  padding: 0.1875rem 0.5rem;
  background: var(--ui-bg);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.05), 0 0 0 1px var(--ui-border);
}
.dark .bkc-x[data-active] { background: var(--ui-bg-elevated); }
.bkc-grid { border-top: 1px solid color-mix(in oklab, var(--ui-border) 60%, transparent); }
.bkc-grid[data-zero] { border-top-color: color-mix(in oklab, var(--ui-border-accented) 50%, var(--ui-border)); }
.bkc-legend {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  height: 1.625rem;
  padding: 0 0.375rem;
  border-radius: 0.375rem;
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  color: var(--ui-text-muted);
  cursor: pointer;
  transition: background-color 140ms ease, opacity 140ms ease;
}
.bkc-legend:hover { background: var(--ui-bg-elevated); }
.bkc-legend[aria-pressed='false'] { opacity: 0.5; text-decoration: line-through; }
.bkc-legend:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
@container (max-width: 440px) {
  .bkc-pickers { grid-template-columns: minmax(0, 1fr); }
}
@media (prefers-reduced-motion: reduce) {
  .bkc * { transition: none !important; animation: none !important; }
}
</style>

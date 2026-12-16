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

const PALETTE = ['#0190fe', '#a651f0', '#4fb0fe', '#1e8a4f', '#e8b000', '#f04438', '#f97316', '#64748b']
const GAP = 4

// Axis top is the first 1, 2, 2.5, 5 or 10 × 10^k at or above n, in five steps
function niceMax(n: number) {
  if (n <= 0) return { max: 5, step: 1 }
  const mag = 10 ** Math.floor(Math.log10(n))
  const max = ([1, 2, 2.5, 5, 10].find(s => s * mag >= n) ?? 10) * mag
  return { max, step: max / 5 }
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
  if (segmentKey.value === k) segmentKey.value = 'none'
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
    : [{ value: '_', amount: cells.get('_') ?? 0, color: 'var(--bkc-single)', hidden: false }]
  return {
    value: s,
    segs,
    // Only drawn segments, so the 1px gaps match what is visible
    shown: segs.filter(x => !x.hidden && x.amount > 0),
    total: segs.filter(x => !x.hidden).reduce((n, x) => n + x.amount, 0),
  }
}))
const total = computed(() => rows.value.reduce((n, r) => n + r.total, 0))
const axis = computed(() => niceMax(Math.max(0, ...rows.value.map(x => x.total))))
const ticks = computed(() => {
  const out: number[] = []
  for (let t = 0; t <= axis.value.max + 1e-9; t += axis.value.step) out.push(t)
  return out
})
const pct = (n: number) => (n / axis.value.max) * 100
const cols = computed(() => ({ gridTemplateColumns: `repeat(${rows.value.length}, minmax(0, 1fr))`, gap: `${GAP}px` }))

const active = ref<string | null>(null)
const activeRow = computed(() => rows.value.find(r => r.value === active.value) ?? null)
const activeIndex = computed(() => rows.value.findIndex(r => r.value === active.value))
const tipSegs = computed(() => (segment.value ? (activeRow.value?.segs ?? []).filter(s => !s.hidden && s.amount > 0) : []).slice().sort((a, b) => b.amount - a.amount))
const tipStyle = computed(() => {
  const at = ((activeIndex.value + 0.5) / rows.value.length) * 100
  // Always `left`, so switching sides slides too
  return { left: activeIndex.value >= rows.value.length / 2 ? `calc(${at}% - 170px)` : `calc(${at}% + 18px)` }
})

const measureOptions = computed(() => props.measures.map(m => ({ value: m.key, label: m.label })))
const sliceOptions = computed(() => props.dimensions.map(d => ({ value: d.key, label: d.label })))
const segmentOptions = computed(() => [{ value: 'none', label: 'None' }, ...props.dimensions.filter(d => d.key !== sliceKey.value).map(d => ({ value: d.key, label: d.label }))])
const pickers = computed(() => [
  { label: 'Measure', model: measureKey.value, options: measureOptions.value, set: (v: string) => (measureKey.value = v) },
  { label: 'Slice', model: sliceKey.value, options: sliceOptions.value, set: (v: string) => (sliceKey.value = v) },
  { label: 'Segment', model: segmentKey.value, options: segmentOptions.value, set: (v: string) => (segmentKey.value = v) },
])

const unit = computed(() => measure.value?.unit ?? '')
const iconOf = (v: string) => slice.value.icons?.[v]
const iconColor = (v: string) => slice.value.colors?.[v]
</script>

<template>
  <section class="bkc @container w-full min-w-0" :aria-labelledby="`${uid}-t`">
    <header class="flex items-center gap-3 px-4 pt-3.5">
      <h3 :id="`${uid}-t`" class="bkc-title m-0 min-w-0 flex-1 truncate">
        {{ title }}
      </h3>
      <span class="bkc-total shrink-0" aria-live="polite"><strong>{{ fmt(total) }}</strong> {{ unit }}</span>
    </header>

    <div class="bkc-pickers grid grid-cols-3 gap-2 px-4 pt-3">
      <div v-for="p in pickers" :key="p.label" class="grid min-w-0 gap-1">
        <span class="bkc-label">{{ p.label }}</span>
        <BreakdownChartMenu
          :model-value="p.model"
          :options="p.options"
          :label="`${p.label}, ${p.options.find(o => o.value === p.model)?.label ?? ''}`"
          align="stretch"
          button-class="bkc-field"
          @update:model-value="p.set($event as string)"
        >
          <template #default="{ open }">
            <span class="min-w-0 flex-1 truncate">{{ p.options.find(o => o.value === p.model)?.label }}</span>
            <span class="bkc-chev" :data-open="open || undefined" aria-hidden="true"><UIcon name="i-lucide-chevron-down" class="size-3.5" /></span>
          </template>
        </BreakdownChartMenu>
      </div>
    </div>

    <div class="px-4 pt-5 pb-2.5">
      <div class="relative h-[196px] me-7">
        <div class="pointer-events-none absolute inset-0" aria-hidden="true">
          <template v-for="t in ticks" :key="t">
            <span class="bkc-grid" :data-zero="t === 0 || undefined" :style="{ top: `calc(${100 - pct(t)}% - 1px)` }" />
            <span class="bkc-tick" :style="{ top: `calc(${100 - pct(t)}% - 8px)` }">{{ fmt(t) }}</span>
          </template>
        </div>
        <div class="absolute inset-0 grid" :style="cols" @mouseleave="active = null">
          <button
            v-for="r in rows"
            :key="r.value"
            type="button"
            class="bkc-slot"
            :data-dim="active !== null && active !== r.value ? '' : undefined"
            :aria-label="`${r.value}: ${fmt(r.total)} ${unit}`"
            :aria-describedby="active === r.value ? `${uid}-tip` : undefined"
            @mouseenter="active = r.value"
            @focus="active = r.value"
            @blur="active = null"
          >
            <span class="bkc-track" :data-on="active === r.value || undefined" :style="{ bottom: `${pct(r.total)}%` }" />
            <span class="bkc-bar" :style="{ height: `${pct(r.total)}%` }">
              <span v-for="s in r.shown" :key="s.value" class="bkc-seg" :style="{ flexGrow: s.amount, background: s.color }" />
            </span>
          </button>
        </div>

        <!-- Breakdown of the bar in focus -->
        <Transition name="bkc-fade">
          <div v-if="activeRow" :id="`${uid}-tip`" role="tooltip" class="bkc-tip" :style="tipStyle">
            <p class="bkc-tip-head">
              <span class="flex min-w-0 items-center gap-1.5">
                <span v-if="iconOf(activeRow.value)" class="bkc-icon"><slot name="slice-icon" :value="activeRow.value" :icon="iconOf(activeRow.value)!" :color="iconColor(activeRow.value)"><UIcon :name="iconOf(activeRow.value)!" class="size-3.5" :style="{ color: iconColor(activeRow.value) }" /></slot></span>
                <span class="truncate">{{ activeRow.value }}</span>
              </span>
              <strong class="font-medium">{{ fmt(activeRow.total) }}</strong>
            </p>
            <ul v-if="tipSegs.length" class="bkc-tip-list">
              <li v-for="s in tipSegs" :key="s.value">
                <span class="bkc-swatch" :style="{ background: s.color }" />
                <span class="min-w-0 flex-1 truncate">{{ s.value }}</span>
                <span class="bkc-tip-num">{{ fmt(s.amount) }}</span>
              </li>
            </ul>
          </div>
        </Transition>
      </div>
      <div class="me-7 mt-2 grid h-6" :style="cols" aria-hidden="true">
        <span v-for="r in rows" :key="r.value" class="bkc-x">
          <span v-if="iconOf(r.value)" class="bkc-icon"><slot name="slice-icon" :value="r.value" :icon="iconOf(r.value)!" :color="iconColor(r.value)"><UIcon :name="iconOf(r.value)!" class="size-3.5" :style="{ color: iconColor(r.value) }" /></slot></span>
          <span v-else class="bkc-x-label">{{ r.value }}</span>
          <Transition name="bkc-pill">
            <span v-if="active === r.value" class="bkc-pill">
              <span v-if="iconOf(r.value)" class="bkc-icon"><slot name="slice-icon" :value="r.value" :icon="iconOf(r.value)!" :color="iconColor(r.value)"><UIcon :name="iconOf(r.value)!" class="size-3.5" :style="{ color: iconColor(r.value) }" /></slot></span>
              <span>{{ r.value }}</span>
            </span>
          </Transition>
        </span>
      </div>
    </div>

    <!-- The same numbers as a table -->
    <div class="bkc-table overflow-x-auto">
      <table class="w-full border-collapse">
        <thead>
          <tr class="h-8">
            <th scope="col">{{ slice.label }}</th>
            <th scope="col">{{ measure?.label }}</th>
            <th v-for="(v, i) in segValues" :key="v" scope="col" :data-off="hidden.has(v) || undefined">
              <span class="inline-flex items-center gap-1.5"><span class="bkc-swatch" :style="{ background: colorOf(v, i) }" aria-hidden="true" />{{ v }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="r in rows"
            :key="r.value"
            class="h-9"
            :data-on="active === r.value || undefined"
            @mouseenter="active = r.value"
            @mouseleave="active = null"
          >
            <th scope="row">
              <span class="bkc-rowhead" :data-icon="!!iconOf(r.value) || undefined">
                <span v-if="iconOf(r.value)" class="bkc-icon"><slot name="slice-icon" :value="r.value" :icon="iconOf(r.value)!" :color="iconColor(r.value)"><UIcon :name="iconOf(r.value)!" class="size-3.5" :style="{ color: iconColor(r.value) }" aria-hidden="true" /></slot></span>
                <span class="truncate">{{ r.value }}</span>
              </span>
            </th>
            <td>{{ fmt(r.total) }}</td>
            <td v-for="s in segment ? r.segs : []" :key="s.value" class="bkc-sub" :data-off="s.hidden || undefined">
              {{ fmt(s.amount) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <footer class="bkc-foot">
      <template v-if="segment">
        <div role="group" class="flex flex-wrap gap-0.5" :aria-label="`${segment.label} – click to show or hide`">
          <button
            v-for="(v, i) in segValues"
            :key="v"
            type="button"
            class="bkc-legend"
            :aria-pressed="!hidden.has(v)"
            @click="toggle(v)"
          >
            <span class="bkc-swatch" :style="{ background: colorOf(v, i) }" aria-hidden="true" />{{ v }}
          </button>
        </div>
        <button v-if="hidden.size" type="button" class="bkc-legend bkc-all" @click="hidden = new Set()">
          Show all
        </button>
      </template>
      <span v-else class="bkc-empty">Pick a segment to split the bars</span>
    </footer>
  </section>
</template>

<style>
.bkc {
  --bkc-bg: #fff;
  --bkc-pop: #fff;
  --bkc-field: #fff;
  --bkc-fg: rgb(0 0 0 / 0.88);
  --bkc-strong: #000;
  --bkc-muted: rgb(0 0 0 / 0.45);
  --bkc-soft: rgb(0 0 0 / 0.61);
  --bkc-icon-c: rgb(0 0 0 / 0.447);
  --bkc-line: rgb(0 0 0 / 0.06);
  --bkc-zero: rgb(0 0 0 / 0.12);
  --bkc-track-c: rgb(0 0 0 / 0.035);
  --bkc-row: rgb(0 0 0 / 0.03);
  --bkc-hover: rgb(0 0 0 / 0.03);
  --bkc-opt: rgb(0 0 0 / 0.06);
  --bkc-check: #0060e2;
  --bkc-single: #0190fe;
  --bkc-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --bkc-float: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.16), 0 1px 2px rgb(0 0 0 / 0.05);
  border-radius: 10px;
  background: var(--bkc-bg);
  box-shadow: var(--bkc-raise);
  color: var(--bkc-fg);
  font-size: 13px;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
}
.dark .bkc,
[data-theme='dark'] .bkc {
  --bkc-bg: #1c1c1e;
  --bkc-pop: #252527;
  --bkc-field: #232325;
  --bkc-fg: rgb(255 255 255 / 0.9);
  --bkc-strong: #fff;
  --bkc-muted: rgb(255 255 255 / 0.46);
  --bkc-soft: rgb(255 255 255 / 0.62);
  --bkc-icon-c: rgb(255 255 255 / 0.5);
  --bkc-line: rgb(255 255 255 / 0.08);
  --bkc-zero: rgb(255 255 255 / 0.16);
  --bkc-track-c: rgb(255 255 255 / 0.05);
  --bkc-row: rgb(255 255 255 / 0.04);
  --bkc-hover: rgb(255 255 255 / 0.04);
  --bkc-opt: rgb(255 255 255 / 0.08);
  --bkc-check: #4fb0fe;
  --bkc-raise: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --bkc-float: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6);
}
.bkc-title { font-size: 15px; line-height: 24px; font-weight: 500; color: var(--bkc-strong); }
.bkc-total { font-size: 12px; line-height: 16px; color: var(--bkc-muted); }
.bkc-total strong { font-size: 15px; line-height: 24px; font-weight: 500; color: var(--bkc-fg); }
.bkc-label { padding-inline-start: 2px; font-size: 12px; line-height: 16px; color: var(--bkc-muted); }
.bkc-field {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  height: 28px;
  padding: 0 6px 0 10px;
  border-radius: 6px;
  background: var(--bkc-field);
  box-shadow: var(--bkc-raise);
  font-weight: 500;
  color: var(--bkc-strong);
  text-align: start;
  cursor: pointer;
  transition: box-shadow 160ms;
}
.bkc-field:focus-visible { outline: 2px solid var(--bkc-single); outline-offset: 1px; }
.bkc-chev {
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  color: var(--bkc-icon-c);
  transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}
.bkc-chev[data-open] { transform: rotate(180deg); }
.bkc-icon { display: grid; place-items: center; width: 16px; height: 16px; flex-shrink: 0; }
.bkc-swatch { width: 8px; height: 8px; flex-shrink: 0; border-radius: 2px; }

.bkc-grid { position: absolute; inset-inline: 0; border-top: 1px solid var(--bkc-line); }
.bkc-grid[data-zero] { border-top-color: var(--bkc-zero); }
.bkc-tick {
  position: absolute;
  inset-inline-end: -28px;
  width: 24px;
  font-size: 11px;
  line-height: 16px;
  text-align: end;
  color: var(--bkc-muted);
}
.bkc-slot {
  position: relative;
  height: 100%;
  border-radius: 6px;
  outline: none;
  cursor: default;
  transition: opacity 200ms;
}
.bkc-slot[data-dim] { opacity: 0.35; }
.bkc-slot:focus-visible { outline: 2px solid var(--bkc-single); outline-offset: -2px; }
.bkc-track {
  position: absolute;
  top: 0;
  left: 50%;
  width: 12px;
  margin-left: -6px;
  border-radius: 3px 3px 0 0;
  background: var(--bkc-track-c);
  opacity: 0;
  transition: opacity 180ms, bottom 520ms cubic-bezier(0.22, 1, 0.36, 1);
}
.bkc-track[data-on] { opacity: 1; }
.bkc-bar {
  position: absolute;
  bottom: 0;
  left: 50%;
  display: flex;
  flex-direction: column-reverse;
  gap: 1px;
  width: 12px;
  margin-left: -6px;
  border-radius: 3px 3px 0 0;
  overflow: hidden;
  transition: height 520ms cubic-bezier(0.22, 1, 0.36, 1);
}
.bkc-seg {
  flex-basis: 0;
  min-height: 2px;
  transition: flex-grow 520ms cubic-bezier(0.22, 1, 0.36, 1), background-color 300ms;
}

.bkc-tip {
  position: absolute;
  top: 0;
  z-index: 4;
  width: 152px;
  padding: 6px 10px 8px;
  border-radius: 10px;
  background: var(--bkc-pop);
  box-shadow: var(--bkc-float);
  pointer-events: none;
  transition: left 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
.bkc-tip-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin: 0; font-weight: 500; color: var(--bkc-strong); }
.bkc-tip-list { margin: 4px 0 0; padding: 4px 0 0; list-style: none; border-top: 1px solid var(--bkc-line); }
.bkc-tip-list li { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--bkc-soft); }
.bkc-tip-num { color: var(--bkc-fg); }
.bkc-fade-enter-active, .bkc-fade-leave-active { transition: opacity 150ms ease-out; }
.bkc-fade-enter-from, .bkc-fade-leave-to { opacity: 0; }

.bkc-x { position: relative; display: grid; place-items: center; min-width: 0; color: var(--bkc-icon-c); }
.bkc-x-label { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; line-height: 16px; color: var(--bkc-muted); }
.bkc-pill {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 8px 0 6px;
  border-radius: 6px;
  background: var(--bkc-pop);
  box-shadow: var(--bkc-raise);
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  white-space: nowrap;
  color: var(--bkc-fg);
  transform: translate(-50%, -50%);
}
.bkc-pill-enter-active { transition: opacity 150ms ease-out, transform 150ms ease-out; }
.bkc-pill-enter-from { opacity: 0; transform: translate(-50%, -50%) scale(0.92); }

.bkc-table { border-top: 1px solid var(--bkc-line); }
.bkc-table th, .bkc-table td { padding: 0 10px; background: var(--bkc-bg); text-align: end; white-space: nowrap; }
.bkc-table :is(th, td):first-child { padding-inline-start: 16px; text-align: start; }
.bkc-table :is(th, td):last-child { padding-inline-end: 16px; }
.bkc-table thead th { font-size: 10px; line-height: 16px; font-weight: 500; letter-spacing: 0.5px; text-transform: uppercase; color: var(--bkc-muted); }
.bkc-table tbody :is(th, td) { border-top: 1px solid var(--bkc-line); font-weight: 400; }
.bkc-table tbody tr[data-on] :is(th, td) { background-image: linear-gradient(var(--bkc-row), var(--bkc-row)); }
.bkc-table .bkc-sub { color: var(--bkc-soft); }
/* Sits where an inline-flex label on the text baseline would */
.bkc-rowhead { position: relative; display: flex; align-items: center; gap: 8px; min-width: 0; }
.bkc-rowhead[data-icon] { top: -1.5px; }
.bkc-table [data-off] { opacity: 0.35; }

.bkc-foot { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 8px; border-top: 1px solid var(--bkc-line); }
.bkc-legend {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  color: var(--bkc-soft);
  cursor: pointer;
  transition: background-color 140ms, color 140ms, opacity 160ms;
}
.bkc-legend:hover { background: var(--bkc-hover); color: var(--bkc-fg); }
.bkc-legend[aria-pressed='false'] { opacity: 0.45; text-decoration: line-through; }
.bkc-legend:focus-visible { outline: 2px solid var(--bkc-single); outline-offset: 1px; }
.bkc-all { margin-inline-start: auto; padding: 0 10px; font-size: 13px; line-height: 20px; color: var(--bkc-fg); }
.bkc-empty { padding-inline-start: 8px; font-size: 12px; line-height: 16px; color: var(--bkc-muted); }
@container (max-width: 440px) {
  .bkc-pickers { grid-template-columns: minmax(0, 1fr); }
}
@media (prefers-reduced-motion: reduce) {
  .bkc *, .bkc *::before { transition: none !important; animation: none !important; }
}
</style>

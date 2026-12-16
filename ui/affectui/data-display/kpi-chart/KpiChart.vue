<script lang="ts">
export interface KpiSeries {
  label: string
  /** Any CSS color */
  color: string
  /** One value per label */
  values: number[]
}

export function compact(n: number) {
  const a = Math.abs(n)
  if (a >= 1e9) return `${+(n / 1e9).toFixed(1)}b`
  if (a >= 1e6) return `${+(n / 1e6).toFixed(1)}m`
  if (a >= 1e3) return `${+(n / 1e3).toFixed(1)}k`
  return `${+n.toFixed(1)}`
}

/** Top of the axis and its step, with two even intervals */
function niceAxis(max: number) {
  if (max <= 0) return { max: 1, step: 0.5 }
  const raw = max / 2
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(s => s * mag >= raw) ?? 10) * mag
  return { max: step * 2, step }
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface KpiChartProps {
  title: string
  /** Headline value, already formatted */
  value: string
  /** Change against the previous period – green when positive, red when negative */
  delta?: number
  /** One label per point; first, middle and last are shown on the axis */
  labels: string[]
  /** Longer labels for the tooltip header */
  tooltipLabels?: string[]
  series: KpiSeries[]
  /** Formats axis, tooltip and delta values */
  format?: (n: number) => string
  /** Line under the chart */
  footer?: string
  /** Point that stays highlighted while nobody hovers */
  defaultIndex?: number
  emptyText?: string
}

const props = withDefaults(defineProps<KpiChartProps>(), {
  format: compact,
  emptyText: 'No data yet',
})

const uid = useId()
const TIP_W = 158
const GAP = 14

const n = computed(() => props.labels.length)
const all = computed(() => props.series.flatMap(s => s.values.slice(0, n.value)))
const empty = computed(() => {
  if (!n.value || !all.value.length) return true
  // A percent axis still draws at 0%
  return all.value.every(v => !v) && !props.format(0).includes('%')
})
const axis = computed(() => niceAxis(Math.max(0, ...all.value)))
const ticks = computed(() => [axis.value.max, axis.value.step, 0])

const xPct = (i: number) => (n.value <= 1 ? 50 : (i / (n.value - 1)) * 100)
const yPct = (v: number) => 100 - (v / axis.value.max) * 100
const paths = computed(() => props.series.map(s => s.values.slice(0, n.value).map((v, i) => `${i ? 'L' : 'M'}${xPct(i)} ${yPct(v)}`).join(' ')))

const axisLabels = computed(() => {
  if (!n.value) return []
  const mid = Math.floor((n.value - 1) / 2)
  const idx = [...new Set([0, mid, n.value - 1])]
  return idx.map(i => ({ i, text: props.labels[i]!, align: i === 0 ? 'start' : i === n.value - 1 ? 'end' : 'center' }))
})

// Pointer or keyboard pick; falls back to defaultIndex
const hover = ref<number | null>(null)
const closed = ref(false)
const active = computed(() => {
  if (empty.value) return null
  if (hover.value !== null) return hover.value
  if (closed.value) return null
  const d = props.defaultIndex
  return d !== undefined && d >= 0 && d < n.value ? d : null
})
// Keep the last point while the tooltip fades out
const shown = ref<number | null>(active.value)
watch(active, (i) => { if (i !== null) shown.value = i })

const rows = computed(() => {
  const i = shown.value
  if (i === null) return []
  return props.series
    .map(s => ({ label: s.label, color: s.color, value: s.values[i] ?? 0 }))
    .sort((a, b) => b.value - a.value)
})
const tipTitle = computed(() => (shown.value === null ? '' : props.tooltipLabels?.[shown.value] ?? props.labels[shown.value] ?? ''))
const announce = computed(() => (active.value === null ? '' : `${tipTitle.value}: ${rows.value.map(r => `${r.label} ${props.format(r.value)}`).join(', ')}`))

const plot = ref<HTMLElement>()
const plotW = ref(378)
let ro: ResizeObserver | undefined
onMounted(() => {
  if (!plot.value) return
  plotW.value = plot.value.clientWidth
  ro = new ResizeObserver(() => { plotW.value = plot.value?.clientWidth ?? plotW.value })
  ro.observe(plot.value)
})
onBeforeUnmount(() => ro?.disconnect())

const tipStyle = computed(() => {
  const i = shown.value ?? 0
  const x = (xPct(i) / 100) * plotW.value
  const left = x + GAP + TIP_W <= plotW.value + 16 ? x + GAP : x - GAP - TIP_W
  return { width: `${TIP_W}px`, transform: `translateX(${left}px)` }
})

function pick(e: PointerEvent) {
  if (empty.value || !plot.value) return
  const r = plot.value.getBoundingClientRect()
  const t = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))
  hover.value = Math.round(t * (n.value - 1))
  closed.value = false
}
function leave(e: PointerEvent) {
  if (e.pointerType === 'mouse') hover.value = null
}
function onKey(e: KeyboardEvent) {
  if (empty.value) return
  const cur = active.value ?? shown.value
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const step = e.key === 'ArrowRight' ? 1 : -1
    hover.value = cur === null ? (step > 0 ? 0 : n.value - 1) : Math.min(n.value - 1, Math.max(0, cur + step))
    closed.value = false
  }
  else if (e.key === 'Home') hover.value = 0
  else if (e.key === 'End') hover.value = n.value - 1
  else if (e.key === 'Escape') {
    hover.value = null
    closed.value = true
  }
  else return
  e.preventDefault()
}
function onBlur() {
  hover.value = null
  closed.value = false
}

const deltaText = computed(() => (props.delta === undefined ? '' : `${props.delta > 0 ? '+' : props.delta < 0 ? '−' : ''}${props.format(Math.abs(props.delta))}`))
</script>

<template>
  <section class="kpic w-full max-w-[460px] overflow-hidden rounded-xl bg-default text-default" :aria-labelledby="`${uid}-t`">
    <div class="px-4 pt-3">
      <h3 :id="`${uid}-t`" class="m-0 truncate text-[15px] leading-6 font-medium text-highlighted">
        {{ title }}
      </h3>
      <div class="mt-1.5 flex items-center gap-2">
        <span class="text-2xl leading-8 font-medium tracking-[-0.02em] text-highlighted tabular-nums">{{ value }}</span>
        <span v-if="delta !== undefined" class="kpic-delta" :data-tone="delta < 0 ? 'down' : 'up'">{{ deltaText }}</span>
      </div>

      <div class="relative mt-3 flex pt-2">
        <div class="relative h-[124px] w-[30px] shrink-0" aria-hidden="true">
          <span
            v-for="t in empty ? [] : ticks"
            :key="t"
            class="absolute end-2.5 -translate-y-1/2 text-[11px]/4 text-dimmed tabular-nums"
            :style="{ top: `${yPct(t)}%` }"
          >{{ format(t) }}</span>
        </div>
        <div class="min-w-0 flex-1">
          <div
            ref="plot"
            class="kpic-plot relative h-[124px] touch-none outline-none"
            :tabindex="empty ? -1 : 0"
            role="img"
            :aria-label="`${title}, ${series.map(s => s.label).join(', ')}. Use the arrow keys to read each point.`"
            :aria-describedby="`${uid}-live`"
            @pointerdown="pick"
            @pointermove="pick"
            @pointerleave="leave"
            @keydown="onKey"
            @blur="onBlur"
          >
            <svg class="absolute inset-0 size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <line v-for="t in ticks" :key="t" class="kpic-grid" x1="0" x2="100" :y1="yPct(t)" :y2="yPct(t)" />
              <g v-if="!empty" class="kpic-lines">
                <path v-for="(d, i) in paths" :key="series[i]!.label" :d="d" class="kpic-line" :style="{ stroke: series[i]!.color }" />
              </g>
            </svg>

            <p v-if="empty" class="absolute inset-0 m-0 grid place-items-center text-xs text-dimmed">
              {{ emptyText }}
            </p>

            <!-- Guide and dots of the current point -->
            <div v-if="shown !== null" class="kpic-cursor pointer-events-none absolute inset-y-0" :data-on="active !== null || undefined" :style="{ left: `${xPct(shown)}%` }" aria-hidden="true">
              <span class="kpic-guide absolute inset-y-0 -translate-x-1/2" />
              <span
                v-for="s in series"
                :key="s.label"
                class="kpic-dot absolute"
                :style="{ top: `${yPct(s.values[shown] ?? 0)}%`, background: s.color }"
              />
            </div>

            <div
              v-if="shown !== null"
              class="kpic-tip pointer-events-none absolute -top-2 left-0 z-10 rounded-[10px] px-2.5 pt-2 pb-2"
              :data-on="active !== null || undefined"
              :style="tipStyle"
              aria-hidden="true"
            >
              <div class="kpic-tip-head truncate pb-1.5 text-[13px]/5 font-medium text-highlighted">
                {{ tipTitle }}
              </div>
              <div class="pt-1">
                <div v-for="r in rows" :key="r.label" class="flex h-5 items-center gap-2 text-xs/5">
                  <span class="size-2 shrink-0 rounded-[2px]" :style="{ background: r.color }" />
                  <span class="min-w-0 flex-1 truncate text-muted">{{ r.label }}</span>
                  <span class="text-highlighted tabular-nums">{{ format(r.value) }}</span>
                </div>
              </div>
            </div>
          </div>
          <div class="relative h-[30px] text-[11px] text-dimmed" aria-hidden="true">
            <span
              v-for="l in empty ? [] : axisLabels"
              :key="l.i"
              class="absolute top-3 leading-none whitespace-nowrap"
              :class="l.align === 'center' && '-translate-x-1/2'"
              :style="l.align === 'end' ? { right: 0 } : { left: `${xPct(l.i)}%` }"
            >{{ l.text }}</span>
          </div>
        </div>
      </div>
    </div>
    <p :id="`${uid}-live`" class="sr-only" aria-live="polite">
      {{ announce }}
    </p>

    <footer v-if="footer" class="kpic-footer mt-2 flex h-9 items-center px-4 text-xs text-dimmed">
      {{ footer }}
    </footer>
    <div v-else class="h-2" />
  </section>
</template>

<style>
.kpic {
  --ui-kpic-grid: #f0f0f0;
  --ui-kpic-guide: #e2e2e2;
  --ui-kpic-up: #168a4e;
  --ui-kpic-up-bg: #f2fbf6;
  --ui-kpic-down: #d93036;
  --ui-kpic-down-bg: #fdf2f2;
  --ui-kpic-tip: rgb(255 255 255 / 0.94);
  --kpic-ease: cubic-bezier(0.22, 1, 0.36, 1);
  box-shadow: 0 0 0 1px var(--ui-border), 0 1px 2px rgb(0 0 0 / 0.04);
}
.dark .kpic,
[data-theme='dark'] .kpic {
  --ui-bg: #1c1c1e;
  --ui-border: #2e2e30;
  --ui-text-highlighted: #fff;
  --ui-text-muted: #a1a1a3;
  --ui-text-dimmed: #7d7d7f;
  --ui-kpic-grid: #2e2e30;
  --ui-kpic-guide: #3a3a3d;
  --ui-kpic-up: #5bd08e;
  --ui-kpic-up-bg: #2a3530;
  --ui-kpic-down: #ff7b72;
  --ui-kpic-down-bg: #3a2729;
  --ui-kpic-tip: rgb(40 40 43 / 0.9);
  -webkit-font-smoothing: antialiased;
}
.kpic-delta {
  display: inline-flex;
  align-items: center;
  height: 1.25rem;
  padding: 0 0.375rem;
  border-radius: 0.375rem;
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--ui-kpic-up);
  background: var(--ui-kpic-up-bg);
}
.kpic-delta[data-tone='down'] { color: var(--ui-kpic-down); background: var(--ui-kpic-down-bg); }
.kpic-grid { stroke: var(--ui-kpic-grid); stroke-width: 1; vector-effect: non-scaling-stroke; shape-rendering: crispEdges; }
.kpic-line { fill: none; stroke-width: 1.5; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; }
.kpic-lines { animation: kpic-draw 900ms var(--kpic-ease) both; }
@keyframes kpic-draw {
  from { clip-path: inset(-10px 100% -10px -10px); }
  to { clip-path: inset(-10px -10px -10px -10px); }
}
.kpic-plot:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 4px; border-radius: 4px; }
.kpic-cursor { width: 0; opacity: 0; transition: left 120ms var(--kpic-ease), opacity 120ms ease; }
.kpic-cursor[data-on] { opacity: 1; }
.kpic-guide { width: 1px; background: var(--ui-kpic-guide); }
.kpic-dot {
  width: 7px;
  height: 7px;
  margin: -3.5px 0 0 -3.5px;
  border-radius: 999px;
  box-shadow: 0 0 0 1.5px var(--ui-bg);
  transition: top 120ms var(--kpic-ease);
}
.kpic-tip {
  background: var(--ui-kpic-tip);
  box-shadow: 0 0 0 1px var(--ui-border), 0 8px 24px -8px rgb(0 0 0 / 0.14);
  opacity: 0;
  transition: transform 120ms var(--kpic-ease), opacity 120ms ease;
}
.kpic-tip[data-on] { opacity: 1; }
.kpic-tip-head { border-bottom: 1px solid var(--ui-kpic-grid); }
.dark .kpic-tip { box-shadow: 0 0 0 1px rgb(255 255 255 / 0.06), 0 8px 24px -8px rgb(0 0 0 / 0.5); }
.kpic-footer { border-top: 1px solid var(--ui-kpic-grid); }
@media (prefers-reduced-motion: reduce) {
  .kpic *, .kpic-lines { transition: none !important; animation: none !important; }
}
</style>

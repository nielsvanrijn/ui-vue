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
const TIP_W = 160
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
  const shift = x + GAP + TIP_W > plotW.value ? -GAP - TIP_W : GAP
  return { 'width': `${TIP_W}px`, 'left': `${x}px`, '--kpic-shift': `${shift}px` }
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
  <section class="kpic w-full max-w-[460px] rounded-[10px] text-[13px]/5 tabular-nums" :aria-labelledby="`${uid}-t`">
    <div class="px-4 pt-3.5 pb-3">
      <h3 :id="`${uid}-t`" class="kpic-hi m-0 truncate text-[15px] leading-6 font-medium">
        {{ title }}
      </h3>
      <div class="mt-1.5 flex items-center gap-2">
        <span class="kpic-hi text-2xl leading-8 font-medium tracking-[-0.02em]">{{ value }}</span>
        <span v-if="delta !== undefined" class="kpic-delta" :data-tone="delta < 0 ? 'down' : 'up'">{{ deltaText }}</span>
      </div>

      <div class="relative mt-5 flex gap-2.5">
        <div class="kpic-dim relative h-[124px] shrink-0 text-[11px]/4" aria-hidden="true">
          <span v-for="t in empty ? [] : ticks" :key="t" class="invisible block h-0 overflow-hidden">{{ format(t) }}</span>
          <span
            v-for="t in empty ? [] : ticks"
            :key="`t${t}`"
            class="absolute start-0 -translate-y-1/2"
            :style="{ top: `${yPct(t)}%` }"
          >{{ format(t) }}</span>
        </div>
        <div class="min-w-0 flex-1">
          <div
            ref="plot"
            class="kpic-plot relative h-[124px] touch-none rounded outline-none"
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
            <span v-for="t in ticks" :key="t" class="kpic-grid absolute inset-x-0 h-px" :style="{ top: `${yPct(t)}%` }" />
            <svg v-if="!empty" class="kpic-lines absolute inset-0 size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <path v-for="(d, i) in paths" :key="series[i]!.label" :d="d" class="kpic-line" :style="{ stroke: series[i]!.color }" />
            </svg>

            <p v-if="empty" class="kpic-dim absolute inset-0 m-0 grid place-items-center text-xs">
              {{ emptyText }}
            </p>

            <!-- Guide and dots of the current point -->
            <div v-if="shown !== null" class="kpic-cursor pointer-events-none absolute inset-0" :data-on="active !== null || undefined" aria-hidden="true">
              <span class="kpic-guide absolute -top-1 -bottom-1 w-px" :style="{ left: `${xPct(shown) / 100 * plotW - 0.5}px` }" />
              <span
                v-for="s in series"
                :key="s.label"
                class="kpic-dot absolute size-2 rounded-full"
                :style="{ left: `${xPct(shown) / 100 * plotW - 4}px`, top: `calc(${yPct(s.values[shown] ?? 0)}% - 4px)`, background: s.color }"
              />
            </div>

            <div
              v-if="shown !== null"
              class="kpic-tip pointer-events-none absolute -top-2 z-10 rounded-[10px] px-2.5 pt-1.5 pb-2"
              :data-on="active !== null || undefined"
              :style="tipStyle"
              aria-hidden="true"
            >
              <p class="kpic-hi m-0 truncate font-medium">
                {{ tipTitle }}
              </p>
              <ul class="kpic-tip-list m-0 mt-1 list-none p-0 pt-1">
                <li v-for="r in rows" :key="r.label" class="kpic-mute flex items-center gap-2 text-xs/5">
                  <span class="size-2 shrink-0 rounded-[2px]" :style="{ background: r.color }" />
                  <span class="min-w-0 flex-1 truncate">{{ r.label }}</span>
                  <span class="kpic-text pl-4">{{ format(r.value) }}</span>
                </li>
              </ul>
            </div>
          </div>
          <div class="kpic-dim relative mt-2 h-4 text-[11px]/4" aria-hidden="true">
            <span
              v-for="l in empty ? [] : axisLabels"
              :key="l.i"
              class="absolute top-0 whitespace-nowrap"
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

    <footer v-if="footer" class="kpic-footer kpic-dim px-4 py-2.5 text-xs/4">
      {{ footer }}
    </footer>
  </section>
</template>

<style>
.kpic {
  --kpic-bg: #fff;
  --kpic-text: rgb(0 0 0 / 0.88);
  --kpic-hi: #000;
  --kpic-mute: rgb(0 0 0 / 0.61);
  --kpic-dim: rgb(0 0 0 / 0.45);
  --kpic-line: rgb(0 0 0 / 0.06);
  --kpic-guide: rgb(0 0 0 / 0.12);
  --kpic-up: #1e8a4f;
  --kpic-up-bg: rgb(95 200 138 / 0.08);
  --kpic-down: #d93036;
  --kpic-down-bg: rgb(217 48 54 / 0.08);
  --kpic-tip-bg: #fff;
  --kpic-tip-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.16), 0 1px 2px rgb(0 0 0 / 0.05);
  --kpic-ease: cubic-bezier(0.22, 1, 0.36, 1);
  color: var(--kpic-text);
  background: var(--kpic-bg);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
}
.dark .kpic,
[data-theme='dark'] .kpic {
  --kpic-bg: #1c1c1e;
  --kpic-text: rgb(255 255 255 / 0.9);
  --kpic-hi: #fff;
  --kpic-mute: rgb(255 255 255 / 0.62);
  --kpic-dim: rgb(255 255 255 / 0.46);
  --kpic-line: rgb(255 255 255 / 0.08);
  --kpic-guide: rgb(255 255 255 / 0.2);
  --kpic-up: #5fc88a;
  --kpic-up-bg: rgb(125 207 159 / 0.14);
  --kpic-down: #ff7b72;
  --kpic-down-bg: rgb(255 123 114 / 0.14);
  --kpic-tip-bg: #252527;
  --kpic-tip-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6);
  box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
}
.kpic-hi { color: var(--kpic-hi); }
.kpic-text { color: var(--kpic-text); }
.kpic-mute { color: var(--kpic-mute); }
.kpic-dim { color: var(--kpic-dim); }
.kpic-delta {
  display: inline-flex;
  align-items: center;
  height: 1.25rem;
  padding: 0 6px;
  border-radius: 5px;
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  color: var(--kpic-up);
  background: var(--kpic-up-bg);
}
.kpic-delta[data-tone='down'] { color: var(--kpic-down); background: var(--kpic-down-bg); }
.kpic-grid { border-top: 1px solid var(--kpic-line); }
.kpic-line { fill: none; stroke-width: 1.5; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; }
.kpic-lines { animation: kpic-draw 1100ms both; }
@keyframes kpic-draw {
  from { clip-path: inset(-10% 100% -10% 0); animation-timing-function: var(--kpic-ease); }
  to { clip-path: inset(-10% -2% -10% 0); }
}
.kpic-plot:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 4px; }
.kpic-cursor { opacity: 0; transition: opacity 140ms ease; }
.kpic-cursor[data-on] { opacity: 1; }
.kpic-guide { border-left: 1px solid var(--kpic-guide); transition: left 90ms ease-out; }
.kpic-dot { box-shadow: 0 0 0 2px var(--kpic-bg); transition: left 90ms ease-out, top 90ms ease-out; }
.kpic-tip {
  background: var(--kpic-tip-bg);
  box-shadow: var(--kpic-tip-shadow);
  opacity: 0;
  transform: translateX(var(--kpic-shift)) scale(0.98);
  transition: left 90ms ease-out, opacity 140ms ease, transform 180ms var(--kpic-ease);
}
.kpic-tip[data-on] { opacity: 1; transform: translateX(var(--kpic-shift)); }
.kpic-tip-list { border-top: 1px solid var(--kpic-line); }
.kpic-footer { border-top: 1px solid var(--kpic-line); }
@media (prefers-reduced-motion: reduce) {
  .kpic *, .kpic-lines { transition: none !important; animation: none !important; }
}
</style>

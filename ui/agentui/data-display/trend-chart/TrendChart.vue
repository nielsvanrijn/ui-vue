<script lang="ts">
export interface TrendSeries {
  label: string
  /** One value per label; null leaves a gap */
  values: (number | null)[]
  color?: string
  /** This period's comparison – drawn dashed (line) or faint (bar) */
  previous?: boolean
}

export type TrendVariant = 'line' | 'area' | 'bar' | 'sparkline'

const PALETTE = ['rgb(1 144 254)', '#8b5cf6', '#14b8a6', '#f59e0b', '#ef4444', '#64748b']
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const defaultFormat = (n: number) => compact.format(n).toLowerCase()
const ease = (t: number) => 1 - (1 - t) ** 3

export const TREND_STEPS = [1, 2, 2.5, 3, 5, 10]
/** Finer steps for axes such as 0 / 1.5k / 3k or $0 / $40K / $80K */
export const TREND_STEPS_FINE = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]

function niceStep(raw: number, steps: number[]) {
  if (raw <= 0) return 1
  const mag = 10 ** Math.floor(Math.log10(raw))
  return (steps.find(s => s * mag >= raw - 1e-9) ?? 10) * mag
}

// Old values read at the positions of a new length, so ranges of different length glide
function resample(old: number[], m: number) {
  if (!old.length) return Array.from({ length: m }, () => 100)
  if (old.length === m) return old.slice()
  return Array.from({ length: m }, (_, i) => {
    const p = m === 1 ? 0 : (i / (m - 1)) * (old.length - 1)
    const a = Math.floor(p)
    const b = Math.min(old.length - 1, a + 1)
    return old[a]! + (old[b]! - old[a]!) * (p - a)
  })
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch, watchPostEffect } from 'vue'

export interface TrendChartProps {
  /** One label per point; first, middle and last are shown on the axis */
  labels: string[]
  /** Longer labels for the tooltip header */
  tooltipLabels?: string[]
  series: TrendSeries[]
  variant?: TrendVariant
  /** Formats tooltip values – and the axis, unless axisFormat is set */
  format?: (n: number) => string
  axisFormat?: (n: number) => string
  /** Plot height in px – 152, or 40 for a sparkline */
  height?: number
  /** Value labels and dates, only the dates ("x"), or none – defaults to none for a sparkline */
  axis?: boolean | 'x'
  tooltip?: boolean
  /** Start the value axis at zero – defaults to true, false for a sparkline; bars always start at zero */
  zero?: boolean
  /** Highlighted point, controlled – share it between charts */
  index?: number | null
  /** Point that stays highlighted while nobody hovers */
  defaultIndex?: number
  /** Name for screen readers */
  label?: string
  emptyText?: string
  /** Area only: start opacity of the fill (0–1) and how far down it has faded (0–1) */
  fill?: { opacity?: number, fade?: number }
  /** Nice multipliers (× 10ⁿ) the value-axis step is picked from – e.g. [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10] */
  steps?: number[]
  /** Fixed value-axis ticks; the plot spans their lowest to highest */
  ticks?: number[]
  /** Gridlines at the ticks – by default only with value labels */
  gridlines?: boolean
  /** Series index or label to bring forward; the others fade */
  highlight?: number | string | null
  /** Bar width in px or any CSS width – defaults to min(16px, 45% of a slot) */
  barWidth?: number | string
}

const props = withDefaults(defineProps<TrendChartProps>(), {
  variant: 'line',
  format: defaultFormat,
  axis: undefined,
  tooltip: true,
  zero: undefined,
  index: undefined,
  label: 'Chart',
  emptyText: 'No data yet',
  steps: () => TREND_STEPS,
  gridlines: undefined,
  highlight: null,
})

const emit = defineEmits<{ 'update:index': [index: number | null] }>()

const uid = useId()
const spark = computed(() => props.variant === 'sparkline')
const bars = computed(() => props.variant === 'bar')
const axisMode = computed(() => props.axis ?? !spark.value)
const showY = computed(() => axisMode.value === true)
const showX = computed(() => axisMode.value !== false)
const tagMode = computed(() => axisMode.value === false)
const plotH = computed(() => props.height ?? (spark.value ? 40 : 152))
const n = computed(() => props.labels.length)

const all = computed(() => props.series.flatMap(s => s.values.filter((v): v is number => v != null)))
const empty = computed(() => !all.value.length || all.value.every(v => v === 0))

const domain = computed(() => {
  const vals = all.value.length ? all.value : [0]
  const max = Math.max(...vals)
  const min = Math.min(...vals)
  const fromZero = bars.value || (props.zero ?? !spark.value)
  if (props.ticks?.length) {
    const t = [...props.ticks].sort((a, b) => a - b)
    return { lo: t[0]!, hi: t.at(-1)!, ticks: t }
  }
  if (!showY.value && !props.gridlines && !fromZero) {
    // No axis to read: let the values fill the plot with a little room
    const span = max - min || Math.abs(max) || 1
    return { lo: min - span / 8, hi: max + span / 8, ticks: [] as number[] }
  }
  if (fromZero) {
    const step = niceStep(Math.max(max, 0) / 2 || 1, props.steps)
    const hi = Math.max(step, Math.ceil(max / step) * step)
    return { lo: 0, hi, ticks: ticksOf(0, hi, step) }
  }
  const step = niceStep((max - min) / 2 || Math.abs(max) / 4 || 1, props.steps)
  const lo = Math.floor(min / step) * step
  const hi = Math.max(lo + step, Math.ceil(max / step) * step)
  return { lo, hi, ticks: ticksOf(lo, hi, step) }
})
function ticksOf(lo: number, hi: number, step: number) {
  const out: number[] = []
  for (let t = lo; t <= hi + step / 1e6; t += step) out.push(Math.round(t * 1e6) / 1e6)
  return out
}
const yOf = (v: number) => 100 - ((v - domain.value.lo) / (domain.value.hi - domain.value.lo || 1)) * 100

let colorCount = 0
const styled = computed(() => {
  colorCount = 0
  const h = props.highlight
  return props.series.map((s, i) => ({
    ...s,
    stroke: s.color ?? (s.previous ? 'var(--trc-prev)' : PALETTE[colorCount++ % PALETTE.length]!),
    faded: h != null && h !== i && h !== s.label,
  }))
})
const showGrid = computed(() => (props.gridlines ?? showY.value) && !empty.value)
const barW = computed(() => props.barWidth == null
  ? `min(16px, calc(45% / ${styled.value.length}))`
  : typeof props.barWidth === 'number' ? `${props.barWidth}px` : props.barWidth)

// Drawn y per series and point – eases from the old shape to the new one
const target = computed(() => props.series.map(s => s.values.map(v => (v == null ? null : yOf(v)))))
const drawn = ref<number[][]>(target.value.map(ys => ys.map(y => y ?? 100)))
let raf = 0
let reduced = false
watch(target, (next) => {
  cancelAnimationFrame(raf)
  const start = next.map((ys, i) => resample(drawn.value[i] ?? [], ys.length))
  const end = next.map(ys => ys.map(y => y ?? 100))
  if (reduced) {
    drawn.value = end
    return
  }
  const t0 = performance.now()
  const frame = (now: number) => {
    const t = ease(Math.min(1, (now - t0) / 480))
    drawn.value = end.map((ys, i) => ys.map((y, j) => start[i]![j]! + (y - start[i]![j]!) * t))
    if (t < 1) raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)
})

const xOf = (i: number) => (n.value <= 1 ? 50 : (i / (n.value - 1)) * 100)
const xCenter = (i: number) => (bars.value ? ((i + 0.5) / n.value) * 100 : xOf(i))

function pathOf(si: number, close: boolean) {
  const vals = props.series[si]!.values
  const ys = drawn.value[si] ?? []
  let d = ''
  let run: string[] = []
  const flush = () => {
    if (!run.length) return
    d += `M${run.join('L')}`
    if (close) d += `L${run.at(-1)!.split(',')[0]},100L${run[0]!.split(',')[0]},100Z`
    run = []
  }
  vals.forEach((v, i) => {
    if (v == null || ys[i] == null) flush()
    else run.push(`${xOf(i).toFixed(2)},${ys[i]!.toFixed(2)}`)
  })
  flush()
  return d
}

const fillOpacity = computed(() => props.fill?.opacity ?? (spark.value ? 0.16 : 0.2))
const fillFade = computed(() => props.fill?.fade ?? 1)
const hasFill = (s: TrendSeries) => !s.previous && (props.variant === 'area' || spark.value)

// The highlighted point
const hover = ref<number | null>(null)
const active = computed(() => (props.index !== undefined ? props.index : hover.value))
const shown = computed(() => {
  const i = active.value ?? props.defaultIndex ?? null
  return i != null && i >= 0 && i < n.value ? i : null
})
const tipOpen = computed(() => props.tooltip && active.value != null && shown.value != null && !empty.value)
function setIndex(i: number | null) {
  hover.value = i
  emit('update:index', i)
}

const plot = ref<HTMLElement>()
function onPointer(e: PointerEvent) {
  if (!n.value) return
  const r = plot.value!.getBoundingClientRect()
  const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
  const i = bars.value ? Math.min(n.value - 1, Math.floor(f * n.value)) : Math.round(f * (n.value - 1))
  if (i !== active.value) setIndex(i)
}
function onKey(e: KeyboardEvent) {
  const last = n.value - 1
  if (last < 0) return
  const i = active.value ?? shown.value
  let next: number | null
  if (e.key === 'ArrowRight') next = i == null ? 0 : Math.min(last, i + 1)
  else if (e.key === 'ArrowLeft') next = i == null ? last : Math.max(0, i - 1)
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = last
  else if (e.key === 'Escape') next = null
  else return
  e.preventDefault()
  setIndex(next)
}

const axisFmt = computed(() => props.axisFormat ?? props.format)
const xLabels = computed(() => {
  if (!n.value) return []
  const idx = [...new Set([0, Math.round((n.value - 1) / 2), n.value - 1])]
  return idx.map((i, k) => ({ i, text: props.labels[i]!, mid: k > 0 && k < idx.length - 1, align: k === 0 ? 'start' : k === idx.length - 1 ? 'end' : 'center' }))
})

const rowsAt = (i: number | null) =>
  i == null ? [] : styled.value.map((s, si) => ({ ...s, value: s.values[i] ?? null, y: drawn.value[si]?.[i] ?? 100 }))
const pointRows = computed(() => rowsAt(shown.value))

// The tooltip keeps its last point while it fades out, also when the tooltip prop turns off
const tipAt = ref<number | null>(null)
watch(shown, (i) => {
  if (i != null) tipAt.value = i
}, { immediate: true })
const tipIndex = computed(() => (tipAt.value != null && tipAt.value < n.value ? tipAt.value : null))
const tipRows = computed(() => rowsAt(tipIndex.value))
const flip = computed(() => tipIndex.value != null && xCenter(tipIndex.value) > 55)
const tipFading = ref(false)
let fadeTimer: ReturnType<typeof setTimeout> | undefined
watch(() => props.tooltip, (on, was) => {
  clearTimeout(fadeTimer)
  tipFading.value = !on && was
  if (tipFading.value) fadeTimer = setTimeout(() => (tipFading.value = false), 200)
})
const showTip = computed(() => props.tooltip || tipFading.value)

// The tag stays inside the plot: measured once its text is rendered
const tag = ref<HTMLElement>()
const tagX = ref<number | null>(null)
watchPostEffect(() => {
  const i = tipIndex.value
  void tipRows.value
  if (i == null || !tag.value || !plot.value) return
  // Layout width, unaffected by the tag's scale-in
  const w = Number.parseFloat(getComputedStyle(tag.value).width)
  const W = plot.value.getBoundingClientRect().width
  const x = (xCenter(i) / 100) * W
  tagX.value = flip.value ? Math.max(0, x - 8 - w) : Math.min(x + 8, W - w)
})

onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  clearTimeout(fadeTimer)
})
</script>

<template>
  <div class="trc @container w-full min-w-0" :data-variant="variant">
    <div class="trc-grid grid gap-x-2.5 gap-y-2" :style="{ gridTemplateColumns: showY ? 'auto minmax(0, 1fr)' : 'minmax(0, 1fr)' }">
      <!-- Value axis -->
      <div v-if="showY && !empty" class="-my-2 flex flex-col-reverse justify-between text-end" :style="{ height: `${plotH + 16}px` }" aria-hidden="true">
        <span v-for="t in domain.ticks" :key="t" class="text-[11px] leading-4 text-(--trc-muted) tabular-nums">{{ axisFmt(t) }}</span>
      </div>
      <div v-else-if="showY" />

      <div
        ref="plot"
        class="trc-plot relative rounded outline-none"
        role="group"
        tabindex="0"
        :aria-label="`${label} – use the arrow keys to read the values`"
        :style="{ height: `${plotH}px` }"
        @pointermove="onPointer"
        @pointerdown="onPointer"
        @pointerleave="setIndex(null)"
        @keydown="onKey"
        @blur="setIndex(null)"
      >
        <template v-if="showGrid">
          <span v-for="t in domain.ticks" :key="t" class="trc-gridline" :style="{ top: `${yOf(t)}%` }" aria-hidden="true" />
        </template>

        <p v-if="empty" class="absolute inset-0 m-0 grid place-items-center text-xs text-(--trc-muted)">
          {{ emptyText }}
        </p>

        <!-- Bars -->
        <div v-else-if="bars" class="trc-bars absolute inset-0 flex" aria-hidden="true">
          <div v-for="(_, i) in labels" :key="i" class="flex h-full min-w-0 flex-1 items-end justify-center gap-[2px]">
            <template v-for="(s, si) in styled" :key="si">
              <span
                v-if="s.values[i] != null"
                class="trc-bar"
                :style="{
                  height: `${100 - (drawn[si]?.[i] ?? 100)}%`,
                  width: barW,
                  animationDelay: `${i * 18}ms`,
                  background: s.stroke,
                  opacity: (s.previous ? 0.32 : 1) * (shown != null && active != null && shown !== i ? 0.55 : 1) * (s.faded ? 0.22 : 1),
                }"
              />
              <span v-else class="shrink-0" :style="{ width: barW }" />
            </template>
          </div>
        </div>

        <!-- Lines and areas -->
        <svg v-else class="trc-svg absolute inset-0 size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient v-for="(s, si) in styled" :id="`${uid}-f${si}`" :key="si" x1="0" y1="0" x2="0" :y2="fillFade">
              <stop offset="0" :stop-color="s.stroke" :stop-opacity="fillOpacity" />
              <stop offset="1" :stop-color="s.stroke" stop-opacity="0" />
            </linearGradient>
          </defs>
          <template v-for="(s, si) in styled" :key="si">
            <path v-if="hasFill(s)" :d="pathOf(si, true)" :fill="`url(#${uid}-f${si})`" stroke="none" :data-faded="s.faded || undefined" />
          </template>
          <path
            v-for="(s, si) in styled"
            :key="`l${si}`"
            :d="pathOf(si, false)"
            fill="none"
            :stroke="s.stroke"
            :stroke-width="s.previous ? 1.25 : 1.5"
            :stroke-dasharray="s.previous ? '3 3' : undefined"
            :data-faded="s.faded || undefined"
            stroke-linejoin="round"
            stroke-linecap="round"
            vector-effect="non-scaling-stroke"
          />
        </svg>

        <!-- Guide and dots -->
        <div v-if="!empty && !bars" class="trc-marks pointer-events-none absolute inset-0" :data-on="shown != null || undefined" aria-hidden="true">
          <template v-if="shown != null">
            <span v-if="!spark" class="trc-guide" :style="{ left: `${xOf(shown)}%` }" />
            <template v-for="p in pointRows" :key="p.label">
              <span
                v-if="p.value != null"
                class="trc-dot"
                :data-prev="p.previous || undefined"
                :data-small="spark || undefined"
                :data-faded="p.faded || undefined"
                :style="{ left: `${xOf(shown)}%`, top: `${p.y}%`, background: p.stroke }"
              />
            </template>
          </template>
        </div>

        <!-- Tooltip, or a small tag without axes -->
        <div
          v-if="!tagMode && showTip"
          class="trc-tip"
          role="status"
          aria-live="polite"
          :data-on="tipOpen || undefined"
          :data-flip="flip || undefined"
          :style="tipIndex == null ? undefined : { left: `${xCenter(tipIndex)}%` }"
        >
          <template v-if="tipIndex != null">
            <p class="m-0 text-[13px] leading-5 font-medium text-(--trc-strong)">
              {{ tooltipLabels?.[tipIndex] ?? labels[tipIndex] }}
            </p>
            <ul class="m-0 mt-1 list-none border-t border-(--trc-line) p-0 pt-1">
              <li v-for="p in tipRows" :key="p.label" class="trc-tip-row">
                <span v-if="p.previous" class="trc-swatch-line" :style="{ borderColor: p.stroke }" />
                <span v-else class="size-[7.8px] shrink-0 rounded-[2px]" :style="{ background: p.stroke, opacity: p.previous ? 0.4 : 1 }" />
                <span class="min-w-0 flex-1 truncate text-(--trc-soft)">{{ p.label }}</span>
                <span class="ps-4 text-end text-(--trc-text) tabular-nums">{{ p.value == null ? '–' : format(p.value) }}</span>
              </li>
            </ul>
          </template>
        </div>
        <div
          v-else-if="tagMode && showTip"
          ref="tag"
          class="trc-tag"
          role="status"
          aria-live="polite"
          :data-on="tipOpen || undefined"
          :style="tipIndex == null ? undefined : {
            top: `${bars ? 0 : (tipRows.find(p => !p.previous)?.y ?? 50)}%`,
            ...(tagX != null ? { left: `${tagX}px` } : flip ? { right: `calc(${100 - xCenter(tipIndex)}% + 8px)` } : { left: `calc(${xCenter(tipIndex)}% + 8px)` }),
          }"
        >
          <template v-if="tipIndex != null">
            <b class="font-medium">{{ tipRows.find(p => !p.previous)?.value == null ? '–' : format(tipRows.find(p => !p.previous)!.value!) }}</b>
            <span class="opacity-66">{{ tooltipLabels?.[tipIndex] ?? labels[tipIndex] }}</span>
          </template>
        </div>
      </div>

      <template v-if="showX && n">
        <div v-if="showY" />
        <div class="relative h-4" aria-hidden="true">
          <span
            v-for="x in xLabels"
            :key="x.i"
            class="trc-x absolute top-0 text-[11px] leading-4 whitespace-nowrap text-(--trc-muted) tabular-nums"
            :data-mid="x.mid || undefined"
            :style="bars ? { left: `${xCenter(x.i)}%`, transform: 'translateX(-50%)' } : x.align === 'start' ? { left: 0 } : x.align === 'end' ? { right: 0 } : { left: `${xCenter(x.i)}%`, transform: 'translateX(-50%)' }"
          >{{ x.text }}</span>
        </div>
      </template>
    </div>
  </div>
</template>

<style>
.trc {
  --trc-bg: #fff;
  --trc-strong: #000;
  --trc-text: rgb(0 0 0 / 0.88);
  --trc-soft: rgb(0 0 0 / 0.61);
  --trc-muted: rgb(0 0 0 / 0.45);
  --trc-line: rgb(0 0 0 / 0.06);
  --trc-guide: rgb(0 0 0 / 0.12);
  --trc-prev: rgb(0 0 0 / 0.3);
  --trc-tip: #fff;
  --trc-tip-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.16), 0 1px 2px rgb(0 0 0 / 0.05);
  --trc-tag: rgb(0 0 0 / 0.88);
  --trc-tag-text: #fcfcfc;
  --trc-focus: rgb(1 144 254);
}
.dark .trc,
[data-theme='dark'] .trc {
  --trc-bg: rgb(28 28 30);
  --trc-strong: #fff;
  --trc-text: rgb(255 255 255 / 0.9);
  --trc-soft: rgb(255 255 255 / 0.62);
  --trc-muted: rgb(255 255 255 / 0.46);
  --trc-line: rgb(255 255 255 / 0.08);
  --trc-guide: rgb(255 255 255 / 0.2);
  --trc-prev: rgb(255 255 255 / 0.36);
  --trc-tip: rgb(37 37 39);
  --trc-tip-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6);
  --trc-tag: rgb(255 255 255 / 0.92);
  --trc-tag-text: rgb(17 17 17);
}
.trc-plot { touch-action: pan-y; }
/* The plot stays the hover target, so swapping its children never drops a pointerleave */
.trc-plot > * { pointer-events: none; }
.trc-plot:focus-visible { outline: 2px solid var(--trc-focus); outline-offset: 4px; }
.trc-gridline {
  position: absolute;
  inset-inline: 0;
  border-top: 1px solid var(--trc-line);
}
.trc-svg { animation: trc-draw 1.1s cubic-bezier(0.22, 1, 0.36, 1) both; }
.trc-svg path { transition: opacity 0.2s ease; }
.trc-svg [data-faded], .trc-dot[data-faded] { opacity: 0.22; }
.trc-bar {
  flex-shrink: 0;
  border-radius: 3px 3px 1px 1px;
  transform-origin: bottom;
  transition: opacity 160ms;
  animation: trc-grow 700ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.trc-marks { opacity: 0; transition: opacity 140ms; }
.trc-marks[data-on] { opacity: 1; }
.trc-guide {
  position: absolute;
  top: -4px;
  bottom: 0;
  border-left: 1px solid var(--trc-guide);
  transition: left 90ms ease-out;
}
.trc-dot {
  position: absolute;
  width: 8px;
  height: 8px;
  margin: -4px 0 0 -4px;
  border-radius: 50%;
  box-shadow: 0 0 0 2px var(--trc-bg);
  transition: left 90ms ease-out, top 90ms ease-out;
}
.trc-dot[data-prev] { width: 6px; height: 6px; margin: -3px 0 0 -3px; }
.trc-dot[data-small] { width: 6px; height: 6px; margin: -3px 0 0 -3px; box-shadow: 0 0 0 1.5px var(--trc-bg); }
.trc-tip {
  position: absolute;
  top: -8px;
  z-index: 10;
  min-width: 132px;
  padding: 6px 10px 8px;
  border-radius: 10px;
  background: var(--trc-tip);
  box-shadow: var(--trc-tip-shadow);
  pointer-events: none;
  opacity: 0;
  translate: 14px 0;
  transform: translateY(3px) scale(0.98);
  transition: left 90ms ease-out, opacity 140ms, translate 180ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
}
/* Flips through translate, so crossing the middle slides instead of jumping */
.trc-tip[data-flip] { translate: calc(-100% - 14px) 0; }
.trc-tip[data-on] { opacity: 1; transform: none; }
.trc-tip-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
}
.trc-swatch-line { width: 7.8px; flex-shrink: 0; border-top: 1px dashed; }
.trc-tag {
  position: absolute;
  z-index: 10;
  display: flex;
  gap: 6px;
  padding: 2px 7px;
  border-radius: 5px;
  background: var(--trc-tag);
  color: var(--trc-tag-text);
  font-size: 11px;
  line-height: 16px;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
  opacity: 0;
  translate: 0 -50%;
  transform: scale(0.96);
  transition: left 90ms ease-out, top 90ms ease-out, opacity 140ms, transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
}
.trc-tag[data-on] { opacity: 1; transform: none; }

@keyframes trc-draw { from { clip-path: inset(-10% 100% -10% 0); } to { clip-path: inset(-10% -2% -10% 0); } }
@keyframes trc-grow { from { transform: scaleY(0); } }

@container (max-width: 320px) {
  .trc-x[data-mid] { display: none; }
}
@container (max-width: 240px) {
  .trc-tip-row { flex-wrap: wrap; row-gap: 0; }
  .trc-tip-row > :last-child { width: 100%; padding-inline-start: 16px; text-align: start; }
}
@media (prefers-reduced-motion: reduce) {
  .trc, .trc * { transition: none !important; animation: none !important; }
}
</style>

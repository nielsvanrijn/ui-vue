<script lang="ts">
export interface ForecastPoint {
  /** "Week of Jul 6" – read in the tooltip and by screen readers */
  label: string
  /** What was used – the last point with a value is now */
  value?: number
  /** What's to come */
  forecast?: number
  /** A forecast week's likely range – the possible one is twice as wide */
  low?: number
  high?: number
  /** A label on the x-axis, e.g. where a month starts */
  tick?: string
}

export interface ForecastEvent {
  /** Index of the point it happened at */
  at: number
  /** "Claude added" */
  label: string
  /** Iconify name of the logo – or use the `logo` slot */
  logo?: string
}

export interface ForecastPeriod { id: string, label: string }

/** 7.4M, 980k, 1.2B */
export function formatTokens(n: number) {
  const abs = Math.abs(n)
  const trim = (x: number, d: number) => String(Number(x.toFixed(d)))
  if (abs >= 1e9) return `${trim(n / 1e9, 1)}B`
  if (abs >= 1e6) return `${trim(n / 1e6, 1)}M`
  if (abs >= 1e3) return `${trim(n / 1e3, abs >= 1e4 ? 0 : 1)}k`
  return String(Math.round(n))
}

// Plot geometry in px, inside the chart's own box
const PLOT_LEFT = 44
const PLOT_RIGHT = 6
const PLOT_TOP = 34
const PLOT_H = 282
const EVENT_TOP = 28
// How much wider the possible range is than the likely one
const POSSIBLE = 2.1

function niceAxis(max: number) {
  if (max <= 0) return { max: 1, step: 1 }
  const raw = max / 7
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 2, 2.5, 5, 10].find(s => s * mag >= raw) ?? 10) * mag
  return { max: Math.ceil(max / step) * step, step }
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface TokenForecastProps {
  title: string
  /** One per week: value for what was used, forecast with low and high for what's to come */
  points: ForecastPoint[]
  events?: ForecastEvent[]
  /** Two or more for a switch, top right */
  periods?: ForecastPeriod[]
  /** The period shown – v-model:period; the first by default */
  period?: string
  usedLabel?: string
  forecastLabel?: string
  likelyLabel?: string
  possibleLabel?: string
  unit?: string
  format?: (n: number) => string
}

const props = withDefaults(defineProps<TokenForecastProps>(), {
  events: () => [],
  periods: () => [],
  period: undefined,
  usedLabel: 'This week',
  forecastLabel: 'Forecast',
  likelyLabel: 'Likely',
  possibleLabel: 'Possible',
  unit: 'tokens',
  format: formatTokens,
})
const emit = defineEmits<{ 'update:period': [id: string] }>()
defineSlots<{
  /** Replaces an event's logo on its tile */
  logo?: (p: { event: ForecastEvent }) => unknown
}>()

const uid = useId()
const ids = { stripes: `${uid}-st`, line: `${uid}-li`, past: `${uid}-pa`, fadeIn: `${uid}-fi`, fadeOut: `${uid}-fo`, maskIn: `${uid}-mi`, maskOut: `${uid}-mo` }

const innerPeriod = ref(props.period ?? props.periods[0]?.id)
const currentPeriod = computed(() => props.period ?? innerPeriod.value)
function pickPeriod(id: string) {
  innerPeriod.value = id
  emit('update:period', id)
}

/* ---------- Size ---------- */
const box = ref<HTMLElement>()
const width = ref(536)
let ro: ResizeObserver | undefined
onMounted(() => {
  if (!box.value) return
  ro = new ResizeObserver(([e]) => { if (e) width.value = Math.max(240, e.contentRect.width) })
  ro.observe(box.value)
})
onBeforeUnmount(() => ro?.disconnect())

/* ---------- Data ---------- */
const nowIndex = computed(() => {
  for (let i = props.points.length - 1; i >= 0; i--) if (props.points[i]!.value != null) return i
  return -1
})
const nowValue = computed(() => props.points[nowIndex.value]?.value ?? 0)
const lastEvent = computed(() => props.events.filter(e => e.at <= nowIndex.value).sort((a, b) => a.at - b.at).at(-1))
const sinceIndex = computed(() => lastEvent.value?.at ?? -1)

const outerLow = (p: ForecastPoint) => p.forecast! - POSSIBLE * (p.forecast! - (p.low ?? p.forecast!))
const outerHigh = (p: ForecastPoint) => p.forecast! + POSSIBLE * ((p.high ?? p.forecast!) - p.forecast!)

const axis = computed(() => {
  let max = 0
  for (const p of props.points) {
    max = Math.max(max, p.value ?? 0, p.forecast ?? 0)
    if (p.forecast != null) max = Math.max(max, outerHigh(p))
  }
  return niceAxis(max)
})
const ticks = computed(() => {
  const out: number[] = []
  for (let t = 0; t <= axis.value.max + 1e-6; t += axis.value.step) out.push(t)
  return out
})

const plotW = computed(() => width.value - PLOT_LEFT - PLOT_RIGHT)
const x = (i: number) => PLOT_LEFT + (props.points.length > 1 ? (i / (props.points.length - 1)) * plotW.value : plotW.value / 2)
const y = (v: number) => PLOT_H - (v / axis.value.max) * (PLOT_H - PLOT_TOP)
const r2 = (n: number) => Math.round(n * 100) / 100
const line = (idx: number[], val: (i: number) => number) => idx.map((i, k) => `${k ? 'L' : 'M'}${r2(x(i))} ${r2(y(val(i)))}`).join('')
const range = (a: number, b: number) => Array.from({ length: Math.max(0, b - a + 1) }, (_, k) => a + k)

const pastIdx = computed(() => range(0, nowIndex.value).filter(i => props.points[i]!.value != null))
const beforeIdx = computed(() => sinceIndex.value >= 0 ? pastIdx.value.filter(i => i <= sinceIndex.value) : pastIdx.value)
const sinceIdx = computed(() => sinceIndex.value >= 0 ? pastIdx.value.filter(i => i >= sinceIndex.value) : [])
const futureIdx = computed(() => range(nowIndex.value + 1, props.points.length - 1).filter(i => props.points[i]!.forecast != null))

const valueAt = (i: number) => props.points[i]!.value ?? props.points[i]!.forecast ?? 0
const paths = computed(() => {
  const past = pastIdx.value
  const fut = futureIdx.value
  const fanIdx = nowIndex.value >= 0 ? [nowIndex.value, ...fut] : fut
  const band = (lo: (p: ForecastPoint) => number, hi: (p: ForecastPoint) => number) => {
    if (!fut.length) return ''
    const top = line(fanIdx, i => i === nowIndex.value ? nowValue.value : hi(props.points[i]!))
    const back = fanIdx.slice().reverse().map(i => `L${r2(x(i))} ${r2(y(i === nowIndex.value ? nowValue.value : lo(props.points[i]!)))}`).join('')
    return `${top}${back}Z`
  }
  return {
    area: past.length ? `${line(past, valueAt)}L${r2(x(past.at(-1)!))} ${PLOT_H}L${r2(x(past[0]!))} ${PLOT_H}Z` : '',
    before: line(beforeIdx.value, valueAt),
    since: sinceIdx.value.length > 1 ? line(sinceIdx.value, valueAt) : '',
    forecast: fut.length ? line(fanIdx, valueAt) : '',
    inner: band(p => p.low ?? p.forecast!, p => p.high ?? p.forecast!),
    outer: band(outerLow, outerHigh),
  }
})
const sinceDots = computed(() => sinceIdx.value.slice(1, -1))

const xTicks = computed(() => props.points.map((p, i) => ({ i, label: p.tick })).filter(t => t.label))
const growthSince = (at: number) => {
  const base = props.points[at]?.value
  return base ? Math.round((nowValue.value / base - 1) * 100) : 0
}
const pct = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n)}%`

const lastForecast = computed(() => {
  const i = futureIdx.value.at(-1)
  return i == null ? null : props.points[i]!.forecast!
})
const forecastChange = computed(() => lastForecast.value != null && nowValue.value ? Math.round((lastForecast.value / nowValue.value - 1) * 100) : null)

/* ---------- Motion: replays on period change ---------- */
const play = ref(0)
watch(() => [currentPeriod.value, props.points], () => { play.value++ })

/* ---------- Reading the weeks ---------- */
const active = ref<number | null>(null)
const keyboard = ref(false)
const chart = ref<HTMLElement>()

function onMove(e: PointerEvent) {
  if (!chart.value || !props.points.length) return
  const rect = chart.value.getBoundingClientRect()
  const px = e.clientX - rect.left
  const t = (px - PLOT_LEFT) / plotW.value
  active.value = Math.min(props.points.length - 1, Math.max(0, Math.round(t * (props.points.length - 1))))
  keyboard.value = false
}
function onKey(e: KeyboardEvent) {
  const n = props.points.length
  if (!n) return
  const cur = active.value ?? nowIndex.value
  let next = cur
  if (e.key === 'ArrowRight') next = Math.min(n - 1, cur + 1)
  else if (e.key === 'ArrowLeft') next = Math.max(0, cur - 1)
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = n - 1
  else if (e.key === 'Escape') { active.value = null; return }
  else return
  e.preventDefault()
  keyboard.value = true
  active.value = next
}

const activePoint = computed(() => active.value == null ? null : props.points[active.value] ?? null)
const tip = computed(() => {
  const i = active.value
  const p = activePoint.value
  if (i == null || !p) return null
  const isPast = p.value != null
  const v = isPast ? p.value! : p.forecast
  if (v == null) return null
  const tone = isPast ? (sinceIndex.value >= 0 && i > sinceIndex.value ? 'since' : 'before') : 'forecast'
  const cx = x(i)
  return {
    cx,
    cy: y(v),
    tone,
    value: v,
    isPast,
    flip: cx > width.value * 0.6,
    likely: !isPast && p.low != null && p.high != null ? [p.low, p.high] : null,
    possible: !isPast && p.low != null && p.high != null ? [outerLow(p), outerHigh(p)] : null,
  }
})
const announce = computed(() => {
  const p = activePoint.value
  const t = tip.value
  if (!p || !t) return ''
  const f = props.format
  if (t.isPast) return `${p.label}: ${f(t.value)} ${props.unit}`
  let s = `${p.label}: ${f(t.value)} ${props.unit} forecast`
  if (t.likely) s += `, ${props.likelyLabel.toLowerCase()} ${f(t.likely[0]!)} to ${f(t.likely[1]!)}`
  if (t.possible) s += `, ${props.possibleLabel.toLowerCase()} ${f(t.possible[0]!)} to ${f(t.possible[1]!)}`
  return s
})

const openEvent = ref<number | null>(null)
const eventLabel = (ev: ForecastEvent) => `${ev.label}, ${props.points[ev.at]?.label ?? ''}, ${pct(growthSince(ev.at))} since`

</script>

<template>
  <section class="tkf @container w-full min-w-0" :aria-label="title">
    <header class="tkf-head">
      <h3 class="tkf-title" :title="title">
        {{ title }}
      </h3>
      <div v-if="periods.length > 1" role="group" aria-label="Period" class="tkf-switch">
        <button
          v-for="p in periods"
          :key="p.id"
          type="button"
          class="tkf-seg"
          :aria-pressed="p.id === currentPeriod"
          @click="pickPeriod(p.id)"
        >
          {{ p.label }}
        </button>
      </div>
    </header>

    <div class="tkf-body">
      <div
        ref="chart"
        role="group"
        tabindex="0"
        class="tkf-chart"
        :data-kb="keyboard || undefined"
        :aria-label="`${title} – chart. Arrows read the weeks`"
        @pointermove="onMove"
        @pointerleave="active = null"
        @keydown="onKey"
        @blur="active = null"
      >
        <div ref="box" class="absolute inset-x-0 top-0" :style="{ height: `${PLOT_H}px` }" />
        <span v-for="t in ticks" :key="t" class="tkf-ylabel" :style="{ top: `${y(t) - 7}px` }" aria-hidden="true">{{ t === 0 ? '0' : format(t) }}</span>

        <svg :key="play" class="tkf-svg" :width="width" :height="PLOT_H" :viewBox="`0 0 ${width} ${PLOT_H}`" aria-hidden="true">
          <defs>
            <pattern :id="ids.stripes" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <rect width="2.5" height="7" class="tkf-stripe" />
            </pattern>
            <linearGradient :id="ids.line" gradientUnits="userSpaceOnUse" :x1="PLOT_LEFT" :x2="x(beforeIdx.at(-1) ?? 0)" y1="0" y2="0">
              <stop offset="0" class="tkf-stop-line" stop-opacity="0.22" />
              <stop offset="1" class="tkf-stop-line" stop-opacity="1" />
            </linearGradient>
            <linearGradient :id="ids.past" gradientUnits="userSpaceOnUse" x1="0" x2="0" :y1="y(nowValue)" :y2="PLOT_H">
              <stop offset="0" class="tkf-stop-past" stop-opacity="1" />
              <stop offset="0.5" class="tkf-stop-past" stop-opacity="0.5" />
              <stop offset="1" class="tkf-stop-past" stop-opacity="0" />
            </linearGradient>
            <linearGradient :id="ids.fadeIn" gradientUnits="userSpaceOnUse" :x1="PLOT_LEFT" :x2="PLOT_LEFT + plotW * 0.3" y1="0" y2="0">
              <stop offset="0" stop-color="#fff" stop-opacity="0" />
              <stop offset="0.35" stop-color="#fff" stop-opacity="0.3" />
              <stop offset="0.7" stop-color="#fff" stop-opacity="0.78" />
              <stop offset="1" stop-color="#fff" stop-opacity="1" />
            </linearGradient>
            <linearGradient :id="ids.fadeOut" gradientUnits="userSpaceOnUse" :x1="x(nowIndex)" :x2="width - PLOT_RIGHT" y1="0" y2="0">
              <stop offset="0" stop-color="#fff" stop-opacity="1" />
              <stop offset="0.5" stop-color="#fff" stop-opacity="1" />
              <stop offset="0.66" stop-color="#fff" stop-opacity="0.78" />
              <stop offset="0.85" stop-color="#fff" stop-opacity="0.3" />
              <stop offset="1" stop-color="#fff" stop-opacity="0" />
            </linearGradient>
            <mask :id="ids.maskIn" maskUnits="userSpaceOnUse" x="-20" y="-20" :width="width + 40" :height="PLOT_H + 40">
              <rect x="-20" y="-20" :width="width + 40" :height="PLOT_H + 40" :fill="`url(#${ids.fadeIn})`" />
            </mask>
            <mask :id="ids.maskOut" maskUnits="userSpaceOnUse" x="-20" y="-20" :width="width + 40" :height="PLOT_H + 40">
              <rect x="-20" y="-20" :width="width + 40" :height="PLOT_H + 40" :fill="`url(#${ids.fadeOut})`" />
            </mask>
          </defs>

          <line v-for="t in ticks" :key="t" class="tkf-grid" :x1="PLOT_LEFT" :x2="width - PLOT_RIGHT" :y1="y(t)" :y2="y(t)" />

          <g :mask="`url(#${ids.maskIn})`" class="tkf-sweep tkf-sweep-past">
            <path :d="paths.area" :fill="`url(#${ids.past})`" />
            <path :d="paths.area" :fill="`url(#${ids.stripes})`" />
          </g>

          <g class="tkf-sweep tkf-sweep-fan">
            <g :mask="`url(#${ids.maskOut})`">
              <path :d="paths.outer" class="tkf-outer" />
              <path :d="paths.inner" class="tkf-inner" />
            </g>
            <path :d="paths.forecast" class="tkf-forecast" />
          </g>

          <line v-for="ev in events" :key="ev.at" class="tkf-evline tkf-fade" :x1="x(ev.at)" :x2="x(ev.at)" :y1="EVENT_TOP" :y2="PLOT_H" />
          <g v-if="nowIndex >= 0 && futureIdx.length" class="tkf-fade">
            <line class="tkf-nowline" :x1="x(nowIndex)" :x2="x(nowIndex)" :y1="EVENT_TOP + 2" :y2="PLOT_H" />
            <path class="tkf-nowmark" :d="`M${x(nowIndex) - 4.5} 19h9l-4.5 7z`" />
          </g>

          <path :d="paths.before" pathLength="1" class="tkf-edge tkf-draw" />
          <path v-if="paths.since" :d="paths.since" pathLength="1" class="tkf-edge tkf-draw tkf-draw-since" />
          <path :d="paths.before" pathLength="1" class="tkf-line tkf-draw" :stroke="`url(#${ids.line})`" />
          <path v-if="paths.since" :d="paths.since" pathLength="1" class="tkf-line tkf-since tkf-draw tkf-draw-since" />
          <circle
            v-for="(i, k) in sinceDots"
            :key="i"
            class="tkf-dot tkf-pop"
            :style="{ animationDelay: `${1100 + ((k + 1) / sinceIdx.length) * 500}ms` }"
            :cx="x(i)"
            :cy="y(valueAt(i))"
            r="2.4"
          />
          <g v-if="nowIndex >= 0" :data-tone="sinceIndex >= 0 ? 'since' : 'before'">
            <circle class="tkf-halo" :cx="x(nowIndex)" :cy="y(nowValue)" r="7.5" />
            <circle class="tkf-now tkf-pop" style="animation-delay: 1.6s" :cx="x(nowIndex)" :cy="y(nowValue)" r="4" />
          </g>

          <g v-if="tip" :data-tone="tip.tone">
            <line class="tkf-cursor" :x1="tip.cx" :x2="tip.cx" :y1="PLOT_TOP" :y2="PLOT_H" />
            <circle class="tkf-cursor-dot" :cx="tip.cx" :cy="tip.cy" r="4" />
          </g>
        </svg>

        <!-- Events: a logo on a tile, a card on hover or focus -->
        <span
          v-for="(ev, k) in events"
          :key="`${play}-${ev.at}`"
          class="tkf-event"
          :style="{ left: `${x(ev.at) - 12}px`, animationDelay: `${700 + k * 120}ms` }"
          @pointerenter="openEvent = k; active = null"
          @pointerleave="openEvent = null"
          @pointermove.stop
        >
          <button
            type="button"
            class="tkf-tile"
            :aria-label="eventLabel(ev)"
            @focus="openEvent = k"
            @blur="openEvent = null"
          >
            <slot name="logo" :event="ev"><UIcon v-if="ev.logo" :name="ev.logo" class="size-[13px]" /></slot>
          </button>
          <span class="tkf-card tkf-evcard" :data-open="openEvent === k || undefined" aria-hidden="true">
            <span class="tkf-card-title">{{ ev.label }}</span>
            <span class="tkf-card-sub">{{ points[ev.at]?.label }}</span>
            <span class="tkf-card-foot"><b class="tkf-pink">{{ pct(growthSince(ev.at)) }}</b> since</span>
          </span>
        </span>

        <span v-for="t in xTicks" :key="t.i" class="tkf-xlabel" :style="{ left: `${x(t.i)}px` }" aria-hidden="true">{{ t.label }}</span>

        <div
          v-if="tip && activePoint"
          class="tkf-card tkf-tip"
          :style="tip.flip
            ? { right: `${width - tip.cx + 12}px`, top: `${tip.cy - 17}px` }
            : { left: `${tip.cx + 12}px`, top: `${tip.cy - 17}px` }"
          aria-hidden="true"
        >
          <span class="tkf-card-sub">{{ activePoint.label }}</span>
          <span class="tkf-tip-value">
            <i class="tkf-swatch-line" :data-tone="tip.tone" />{{ format(tip.value) }}
            <span class="tkf-tip-unit">{{ tip.isPast ? unit : 'forecast' }}</span>
          </span>
          <span v-if="tip.likely && tip.possible" class="tkf-card-foot tkf-tip-ranges">
            <span class="tkf-tip-row"><i class="tkf-swatch tkf-swatch-inner" />{{ likelyLabel }}<b>{{ format(tip.likely[0]!) }} – {{ format(tip.likely[1]!) }}</b></span>
            <span class="tkf-tip-row"><i class="tkf-swatch tkf-swatch-outer" />{{ possibleLabel }}<b>{{ format(tip.possible[0]!) }} – {{ format(tip.possible[1]!) }}</b></span>
          </span>
        </div>
      </div>

      <div class="tkf-stats">
        <div class="tkf-stat">
          <span class="tkf-stat-label">{{ usedLabel }}</span>
          <span class="tkf-stat-row"><b class="tkf-stat-num">{{ format(nowValue) }}</b><span class="tkf-stat-unit">{{ unit }}</span></span>
        </div>
        <div v-if="lastForecast != null" class="tkf-stat">
          <span class="tkf-stat-label">{{ forecastLabel }}</span>
          <span class="tkf-stat-row">
            <b class="tkf-stat-num">{{ format(lastForecast) }}</b><span class="tkf-stat-unit">{{ unit }}</span>
            <em v-if="forecastChange != null" class="tkf-badge">{{ pct(forecastChange) }}</em>
          </span>
        </div>
        <div v-if="lastEvent" class="tkf-stat">
          <span class="tkf-stat-label">Since {{ lastEvent.label }}</span>
          <span class="tkf-stat-row"><b class="tkf-stat-num tkf-pink">{{ pct(growthSince(lastEvent.at)) }}</b></span>
        </div>
      </div>
      <p class="sr-only" aria-live="polite">
        {{ announce }}
      </p>
    </div>
  </section>
</template>

<style>
.tkf {
  --tkf-card: #fff;
  --tkf-strong: #000;
  --tkf-ink: rgba(0, 0, 0, 0.88);
  --tkf-text: rgba(0, 0, 0, 0.61);
  --tkf-muted: rgba(0, 0, 0, 0.45);
  --tkf-hair: rgba(0, 0, 0, 0.067);
  --tkf-wash: rgba(0, 0, 0, 0.03);
  --tkf-seg: rgba(0, 0, 0, 0.055);
  --tkf-pink: #dd0674;
  --tkf-line: #5b5585;
  --tkf-fc: #6b5bc6;
  --tkf-inner: rgba(94, 62, 224, 0.17);
  --tkf-outer: rgba(221, 6, 116, 0.07);
  --tkf-past: rgba(94, 62, 224, 0.22);
  --tkf-evline: rgba(94, 62, 224, 0.24);
  --tkf-nowline: rgba(94, 62, 224, 0.28);
  --tkf-nowmark: #2b2552;
  --tkf-stripe: rgba(255, 255, 255, 0.72);
  --tkf-tile: #fff;
  --tkf-orange: #c8641c;
  --tkf-orange-bg: rgba(242, 138, 46, 0.14);
  --tkf-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 3px rgba(0, 0, 0, 0.06);
  --tkf-tile-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.08), 0 2px 6px -2px rgba(0, 0, 0, 0.08);
  --tkf-pop-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 4px 12px -2px rgba(0, 0, 0, 0.12), 0 1px 2px rgba(0, 0, 0, 0.06);
  --tkf-ring: #0b84f3;

  position: relative;
  border-radius: 12px;
  background: var(--tkf-card);
  box-shadow: var(--tkf-shadow);
  color: var(--tkf-text);
  font-size: 13px;
}
.dark .tkf,
[data-theme='dark'] .tkf {
  --tkf-card: #1c1c1e;
  --tkf-strong: #fff;
  --tkf-ink: rgba(255, 255, 255, 0.88);
  --tkf-text: rgba(255, 255, 255, 0.62);
  --tkf-muted: rgba(255, 255, 255, 0.46);
  --tkf-hair: rgba(255, 255, 255, 0.067);
  --tkf-wash: rgba(255, 255, 255, 0.043);
  --tkf-seg: rgba(255, 255, 255, 0.09);
  --tkf-pink: #f472b6;
  --tkf-line: #c4c1f0;
  --tkf-fc: #a78bfa;
  --tkf-inner: rgba(167, 139, 250, 0.2);
  --tkf-outer: rgba(244, 114, 182, 0.09);
  --tkf-past: rgba(167, 139, 250, 0.24);
  --tkf-evline: rgba(167, 139, 250, 0.2);
  --tkf-nowline: rgba(167, 139, 250, 0.26);
  --tkf-nowmark: #b9b6f2;
  --tkf-stripe: rgba(28, 28, 30, 0.55);
  --tkf-tile: #2c2c2e;
  --tkf-orange: #f5a25c;
  --tkf-orange-bg: rgba(242, 138, 46, 0.16);
  --tkf-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.4);
  --tkf-tile-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --tkf-pop-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 4px 12px -2px rgba(0, 0, 0, 0.5), 0 1px 2px rgba(0, 0, 0, 0.3);
}

.tkf-head { display: flex; align-items: flex-start; gap: 12px; height: 40px; padding: 14px 14px 0 18px; }
.tkf-title {
  flex: 1; min-width: 0; margin: 2px 0 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: 16px; font-weight: 500; line-height: 22px; letter-spacing: -0.012em; color: var(--tkf-strong);
}
.tkf-switch { display: flex; gap: 2px; flex-shrink: 0; }
.tkf-seg {
  height: 26px; padding: 0 12px; border-radius: 7px; font-size: 12.5px; font-weight: 500; line-height: 26px;
  color: var(--tkf-muted); white-space: nowrap; cursor: pointer; transition: background-color 160ms ease, color 160ms ease;
}
.tkf-seg:hover { color: var(--tkf-strong); }
.tkf-seg[aria-pressed='true'] { background: var(--tkf-seg); color: var(--tkf-strong); }
.tkf-seg:focus-visible, .tkf-tile:focus-visible { outline: 2px solid var(--tkf-ring); outline-offset: 1px; }

.tkf-body { padding: 28px 16px 16px; }
.tkf-chart { position: relative; height: 308px; border-radius: 8px; outline: none; direction: ltr; touch-action: pan-y; }
.tkf-chart[data-kb]:focus-visible { box-shadow: 0 0 0 2px var(--tkf-ring); }
.tkf-svg { position: absolute; inset: 0 auto auto 0; overflow: visible; }
.tkf-ylabel { position: absolute; left: 0; width: 34px; font-size: 11.5px; line-height: 14px; text-align: right; color: var(--tkf-muted); font-variant-numeric: tabular-nums; }
.tkf-xlabel { position: absolute; top: 290px; transform: translateX(-50%); font-size: 11.5px; line-height: 14px; color: var(--tkf-muted); white-space: nowrap; }

.tkf-grid { stroke: var(--tkf-hair); stroke-width: 1; }
.tkf-stripe { fill: var(--tkf-stripe); }
.tkf-stop-line { stop-color: var(--tkf-line); }
.tkf-stop-past { stop-color: var(--tkf-past); }
.tkf-outer { fill: var(--tkf-outer); }
.tkf-inner { fill: var(--tkf-inner); }
.tkf-forecast { fill: none; stroke: var(--tkf-fc); stroke-width: 1.5; stroke-dasharray: 4 3; stroke-linecap: round; }
.tkf-evline { stroke: var(--tkf-evline); stroke-width: 1.25; }
.tkf-nowline { stroke: var(--tkf-nowline); stroke-width: 1.25; }
.tkf-nowmark { fill: var(--tkf-card); stroke: var(--tkf-nowmark); stroke-width: 1.3; stroke-linejoin: round; }
.tkf-edge { fill: none; stroke: var(--tkf-card); stroke-width: 5; stroke-linejoin: round; stroke-linecap: round; }
.tkf-line { fill: none; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.tkf-since { stroke: var(--tkf-pink); }
.tkf-dot { fill: var(--tkf-card); stroke: var(--tkf-pink); stroke-width: 1.5; }
.tkf-now { fill: var(--tkf-pink); stroke: var(--tkf-card); stroke-width: 1.5; }
[data-tone='before'] > .tkf-now { fill: var(--tkf-line); }
.tkf-halo { fill: color-mix(in srgb, var(--tkf-pink) 14%, transparent); opacity: 0; animation: tkf-halo 2.4s ease-out 1.9s infinite; transform-box: fill-box; transform-origin: center; }
[data-tone='before'] > .tkf-halo { fill: color-mix(in srgb, var(--tkf-line) 14%, transparent); }
.tkf-cursor { stroke: var(--tkf-muted); stroke-width: 1.25; stroke-dasharray: 2 3; }
.tkf-cursor-dot { fill: var(--tkf-card); stroke-width: 2; stroke: var(--tkf-line); }
[data-tone='since'] > .tkf-cursor-dot { stroke: var(--tkf-pink); }
[data-tone='forecast'] > .tkf-cursor-dot { stroke: var(--tkf-fc); }

/* Events */
.tkf-event { position: absolute; top: 6px; width: 24px; height: 22px; z-index: 2; animation: tkf-drop 420ms cubic-bezier(0.22, 1, 0.36, 1) both; }
.tkf-tile {
  display: grid; place-items: center; width: 24px; height: 22px; border-radius: 6px;
  background: var(--tkf-tile); box-shadow: var(--tkf-tile-shadow); color: var(--tkf-strong); cursor: default;
}
.tkf-card {
  position: absolute; display: flex; flex-direction: column; padding: 7px 10px 8px; border-radius: 9px;
  background: var(--tkf-card); box-shadow: var(--tkf-pop-shadow); pointer-events: none; z-index: 3; white-space: nowrap;
}
.tkf-evcard { top: 26px; left: 50%; width: 120px; transform: translate(-50%, 4px); opacity: 0; transition: opacity 140ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1); }
.tkf-evcard[data-open] { opacity: 1; transform: translate(-50%, 0); }
.tkf-card-title { font-size: 13px; font-weight: 500; line-height: 18px; color: var(--tkf-strong); overflow: hidden; text-overflow: ellipsis; }
.tkf-card-sub { font-size: 11.5px; line-height: 16px; color: var(--tkf-muted); overflow: hidden; text-overflow: ellipsis; }
.tkf-card-foot { margin-top: 5px; padding-top: 5px; border-top: 1px solid var(--tkf-hair); font-size: 11.5px; line-height: 16px; color: var(--tkf-muted); }
.tkf-card-foot b { font-weight: 500; }
.tkf-pink { color: var(--tkf-pink); }
.tkf-tip { transform: translateY(-50%); }
.tkf-tip-value { display: flex; align-items: center; gap: 0; margin-top: 1px; font-size: 13px; font-weight: 500; line-height: 18px; color: var(--tkf-strong); }
.tkf-tip-unit { margin-left: 6px; font-weight: 400; color: var(--tkf-muted); }
.tkf-swatch-line { width: 8px; height: 3px; margin-right: 6px; border-radius: 2px; background: var(--tkf-line); }
.tkf-swatch-line[data-tone='since'] { background: var(--tkf-pink); }
.tkf-swatch-line[data-tone='forecast'] { background: var(--tkf-fc); }
.tkf-tip-ranges { display: flex; flex-direction: column; margin-top: 6px; }
.tkf-tip-row { display: flex; align-items: center; }
.tkf-tip-row b { margin-left: auto; padding-left: 12px; color: var(--tkf-ink); font-variant-numeric: tabular-nums; }
.tkf-swatch { width: 8px; height: 8px; margin-right: 6px; border-radius: 2px; }
.tkf-swatch-inner { background: var(--tkf-inner); }
.tkf-swatch-outer { background: var(--tkf-outer); box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--tkf-pink) 30%, transparent); }

/* Numbers */
.tkf-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 24px; }
.tkf-stat { display: flex; flex-direction: column; gap: 2px; min-width: 0; padding: 10px 12px; border-radius: 9px; background: var(--tkf-wash); }
.tkf-stat-label { font-size: 12px; line-height: 16px; color: var(--tkf-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tkf-stat-row { display: flex; align-items: center; gap: 6px; min-width: 0; height: 28px; white-space: nowrap; }
.tkf-stat-num { font-size: 20px; font-weight: 500; line-height: 28px; letter-spacing: -0.02em; color: var(--tkf-strong); font-variant-numeric: tabular-nums; }
.tkf-stat-num.tkf-pink { color: var(--tkf-pink); }
.tkf-stat-unit { align-self: flex-end; font-size: 12px; line-height: 20px; color: var(--tkf-muted); }
.tkf-badge { padding: 0 6px; border-radius: 5px; background: var(--tkf-orange-bg); color: var(--tkf-orange); font-size: 12px; font-style: normal; font-weight: 500; line-height: 20px; }

/* Motion */
.tkf-draw { stroke-dasharray: 1; animation: tkf-draw 1.1s cubic-bezier(0.4, 0, 0.2, 1) both; }
.tkf-draw-since { animation-duration: 0.5s; animation-delay: 1.1s; animation-timing-function: linear; }
.tkf-pop { transform-box: fill-box; transform-origin: center; animation: tkf-pop 320ms cubic-bezier(0.34, 1.56, 0.64, 1) both; }
.tkf-sweep { animation: tkf-sweep 1.3s cubic-bezier(0.22, 1, 0.36, 1) both; }
.tkf-sweep-fan { animation-duration: 1s; animation-delay: 1.6s; }
.tkf-fade { animation: tkf-fade 500ms ease 0.5s both; }
@keyframes tkf-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes tkf-pop { from { transform: scale(0); } to { transform: scale(1); } }
@keyframes tkf-sweep { from { clip-path: inset(-20px 100% -20px 0); } to { clip-path: inset(-20px -20px -20px 0); } }
@keyframes tkf-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes tkf-drop { from { opacity: 0; transform: translateY(-8px); } to { opacity: 1; transform: none; } }
@keyframes tkf-halo { 0% { opacity: 0.9; transform: scale(0.6); } 70%, 100% { opacity: 0; transform: scale(1.5); } }

@container (max-width: 440px) {
  .tkf-head { flex-direction: column; height: auto; gap: 8px; }
  .tkf-body { padding-top: 16px; }
  .tkf-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .tkf-stat-num { font-size: 17px; }
}
@media (prefers-reduced-motion: reduce) {
  .tkf *, .tkf *::before { animation: none !important; transition: none !important; }
}
</style>

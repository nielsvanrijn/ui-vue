<script lang="ts">
export interface LatencyPoint {
  /** Unique – "14" reads as 14:00 */
  label: string
  /** ms */
  p50: number
  /** ms */
  p95: number
  runs?: number
}

export function defaultFormatMs(ms: number) {
  if (ms < 1000) return `${Math.round(ms)}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

const hourLabel = (l: string) => (/^\d{1,2}$/.test(l) ? `${l.padStart(2, '0')}:00` : l)
</script>

<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useKeepInside } from '../_shared/keep-inside'

export interface LatencyRangeProps {
  /** Oldest first, the last one is now */
  points: LatencyPoint[]
  /** The p95 to stay under, in ms */
  target?: number
  title?: string
  /** Iconify name of the mark before the title; a flat pulse line when left out */
  icon?: string
  actionLabel?: string
  /** Shows the button on the top right */
  onAction?: () => void
  formatMs?: (ms: number) => string
}

const props = withDefaults(defineProps<LatencyRangeProps>(), {
  target: undefined,
  title: 'Latency Range',
  icon: undefined,
  actionLabel: 'Open',
  onAction: undefined,
  formatMs: defaultFormatMs,
})
defineSlots<{
  icon?: () => unknown
}>()

const uid = useId()

// Broken values are left out, a p95 below its p50 is turned the right way round
const pts = computed(() => props.points
  .filter(p => Number.isFinite(p.p50) && Number.isFinite(p.p95) && p.p50 >= 0 && p.p95 >= 0)
  .map(p => ({ ...p, lo: Math.min(p.p50, p.p95), hi: Math.max(p.p50, p.p95) })))
const n = computed(() => pts.value.length)
const now = computed(() => pts.value[n.value - 1])

// The scale follows the second-slowest hour, so one outlier is cut off instead of flattening the rest
const top = computed(() => {
  const his = pts.value.map(p => p.hi).sort((a, b) => b - a)
  return Math.max((his[1] ?? his[0] ?? 0) * 1.25, (props.target ?? 0) * 1.12, 1)
})
const pct = (ms: number) => (Math.min(ms, top.value) / top.value) * 100
const xPct = (i: number) => ((i + 0.5) / Math.max(1, n.value)) * 100
const above = (p: { hi: number }) => props.target !== undefined && p.hi > props.target

const bars = computed(() => pts.value.map((p, i) => {
  const lo = pct(p.lo)
  const h = Math.max(pct(p.hi) - lo, 0.001)
  const cut = props.target !== undefined && above(p) ? Math.max(0, ((pct(props.target) - lo) / h) * 100) : 100
  return { p, i, lo, h, cut, clip: p.hi > top.value }
}))

// Labels every few hours, counted back from now
const labelEvery = computed(() => Math.max(1, Math.ceil(n.value / 4)))
const showLabel = (i: number) => (n.value - 1 - i) % labelEvery.value === 0

const fmtRange = (lo: number, hi: number) => {
  if (hi < 1000) return `${Math.round(lo)} – ${Math.round(hi)}ms`
  return `${(lo / 1000).toFixed(1)} – ${(hi / 1000).toFixed(1)}s`
}
const status = computed(() => {
  const p = now.value
  if (!p) return ''
  if (above(p)) return 'Above target'
  const prev = pts.value.slice(-4, -1)
  if (prev.length) {
    const avg = prev.reduce((a, x) => a + x.hi, 0) / prev.length
    if (p.hi > avg * 1.25) return 'Getting slower'
    if (p.hi < avg * 0.6) return 'Getting faster'
  }
  return 'Stable range'
})

// The hour you're on
const active = ref<number | null>(null)
const activePoint = computed(() => (active.value === null ? null : pts.value[active.value] ?? null))
const describe = (p: (typeof pts.value)[number], isNow: boolean) =>
  `${isNow ? 'Now, ' : ''}${hourLabel(p.label)}: p50 ${props.formatMs(p.lo)}, p95 ${props.formatMs(p.hi)}${p.runs !== undefined ? `, ${p.runs} runs` : ''}${above(p) ? ', above the target' : ''}`
const description = computed(() => {
  if (activePoint.value) return describe(activePoint.value, active.value === n.value - 1)
  return now.value ? describe(now.value, true) : 'No data'
})

function onMove(e: PointerEvent) {
  if (!n.value) return
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  active.value = Math.min(n.value - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * n.value)))
}
function onKey(e: KeyboardEvent) {
  if (!n.value) return
  const a = active.value
  let next: number | null = null
  if (e.key === 'ArrowRight') next = a === null ? n.value - 1 : Math.min(n.value - 1, a + 1)
  else if (e.key === 'ArrowLeft') next = a === null ? n.value - 1 : Math.max(0, a - 1)
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = n.value - 1
  else if (e.key === 'Escape') { active.value = null; return }
  else return
  e.preventDefault()
  active.value = next
}

const tipStyle = computed(() => {
  const i = active.value
  const p = activePoint.value
  if (i === null || !p) return {}
  const x = xPct(i)
  return {
    left: `${x}%`,
    top: `${100 - pct(p.hi)}%`,
    transform: x > 50 ? 'translate(calc(-100% - 10px), -50%)' : 'translate(10px, -50%)',
  }
})
const tipEl = ref<HTMLElement>()
useKeepInside(tipEl, tipStyle, { sideways: true })
</script>

<template>
  <section class="ltrc @container w-full min-w-0 rounded-[12px] p-0.5" :aria-labelledby="`${uid}-t`">
    <header class="flex h-12 items-center gap-2.5 ps-3 pe-2.5">
      <span class="ltrc-raised ltrc-pink grid size-7 shrink-0 place-items-center rounded-[8px]">
        <slot name="icon">
          <UIcon v-if="icon" :name="icon" class="size-[15px]" />
          <svg v-else class="size-[15px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12h5l2-6.5 3.3 12.5 2.6-8 1.9 2H22" /></svg>
        </slot>
      </span>
      <h3 :id="`${uid}-t`" class="m-0 min-w-0 flex-1 truncate text-[14px] leading-5 font-medium text-highlighted">
        {{ title }}
      </h3>
      <button v-if="onAction" type="button" class="ltrc-raised ltrc-btn inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[6px] ps-2.5 pe-2 font-medium text-highlighted" @click="onAction()">
        {{ actionLabel }}<UIcon name="i-lucide-arrow-right" class="ltrc-arrow size-3.5" />
      </button>
    </header>

    <div class="ltrc-raised ltrc-panel grid rounded-[10px]">
      <div class="ltrc-now grid min-w-0 content-center gap-0.5 p-[18px]">
        <span class="ltrc-raised ltrc-chip mb-2.5 inline-flex h-[22px] w-fit items-center gap-1 rounded-[6px] px-2 text-[10px] leading-4 font-medium tracking-[0.5px] uppercase">
          Now
          <template v-if="now"><span class="ltrc-faint">·</span><b class="ltrc-pink font-medium tabular-nums">{{ formatMs(now.hi) }}</b></template>
        </span>
        <span class="truncate text-[18px] leading-6 font-medium tracking-[-0.2px] text-highlighted tabular-nums">
          {{ now ? fmtRange(now.lo, now.hi) : '–' }}
        </span>
        <span class="ltrc-muted truncate text-xs leading-4">{{ status }}</span>
      </div>

      <div
        class="ltrc-chart grid min-w-0 content-center gap-2 px-3.5 outline-none"
        role="img"
        tabindex="0"
        :aria-label="`${title}, ${n} hours${target !== undefined ? `, target ${formatMs(target)}` : ''}`"
        :aria-describedby="`${uid}-d`"
        :data-active="active !== null || undefined"
        @keydown="onKey"
        @blur="active = null"
      >
        <div class="relative h-24" @pointermove="onMove" @pointerleave="active = null">
          <div class="ltrc-bars absolute inset-0">
            <span v-if="target !== undefined" class="ltrc-goal absolute inset-x-0 h-px" :style="{ bottom: `${pct(target)}%` }" aria-hidden="true" />
            <!-- As wide as the chart, so that a share of its own width is the bar's place -->
            <span v-for="b in bars" :key="b.p.label" class="ltrc-slot absolute inset-0" :style="{ transform: `translateX(${xPct(b.i)}%)` }"><span
              class="ltrc-bar absolute left-0"
              :data-now="b.i === n - 1 || undefined"
              :data-on="active === b.i || undefined"
              :data-clip="b.clip || undefined"
              :style="{ bottom: `${b.lo}%`, height: `${b.h}%`, '--cut': `${b.cut}%`, '--d': `${b.i * 30}ms` }"
              aria-hidden="true"
            /></span>
          </div>
          <div v-if="activePoint" ref="tipEl" class="ltrc-tip pointer-events-none absolute z-10 grid min-w-[116px] gap-0.5 rounded-[8px] px-2.5 py-2 text-xs leading-4" :style="tipStyle" aria-hidden="true">
            <span class="ltrc-strong whitespace-nowrap font-medium">{{ hourLabel(activePoint.label) }}<span v-if="activePoint.runs !== undefined" class="ltrc-muted font-normal"> · {{ activePoint.runs }} runs</span></span>
            <span class="ltrc-muted flex justify-between gap-3"><span>p95</span><b class="font-medium" :class="above(activePoint) ? 'ltrc-pink' : 'ltrc-strong'">{{ formatMs(activePoint.hi) }}</b></span>
            <span class="ltrc-muted flex justify-between gap-3"><span>p50</span><b class="ltrc-strong font-medium">{{ formatMs(activePoint.lo) }}</b></span>
          </div>
        </div>
        <div class="ltrc-labels relative -mx-3 h-3.5 text-[10px] leading-[14px] tabular-nums" aria-hidden="true">
          <span v-for="b in bars" :key="b.p.label" class="ltrc-slot absolute inset-x-3 inset-y-0" :style="{ transform: `translateX(${xPct(b.i)}%)` }"><span
            class="absolute top-0 left-0 whitespace-nowrap"
            :data-last="b.i === n - 1 || undefined"
            :data-show="(active === null ? showLabel(b.i) : active === b.i) || undefined"
            :data-on="active === b.i || undefined"
          >{{ b.p.label }}</span></span>
        </div>
        <span :id="`${uid}-d`" class="sr-only" aria-live="polite">{{ description }}</span>
      </div>
    </div>
  </section>
</template>

<style>
.ltrc {
  --ltrc-pink: #ee3e9e;
  --ltrc-orange: #f28a2e;
  --ltrc-bar: rgb(20 179 240 / 0.3);
  --ltrc-now: #0190fe;
  --ltrc-goal: rgb(238 62 158 / 0.45);
  --ltrc-raised: #fff;
  --ltrc-edge: rgb(0 0 0 / 0.06);
  --ltrc-strong: rgb(0 0 0 / 0.88);
  --ltrc-muted: rgb(0 0 0 / 0.45);
  --ltrc-faint: rgb(0 0 0 / 0.27);
  --ltrc-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  font-size: 13px;
  line-height: 20px;
  color: rgb(0 0 0 / 0.61);
  background: rgb(0 0 0 / 0.02);
  box-shadow: inset 0 0 0 0.5px var(--ltrc-edge);
}
.dark .ltrc {
  --ltrc-pink: #f45cae;
  --ltrc-orange: #f5a15c;
  --ltrc-bar: rgb(60 194 244 / 0.34);
  --ltrc-now: #2f9bff;
  --ltrc-goal: rgb(244 92 174 / 0.5);
  --ltrc-raised: #1c1c1f;
  --ltrc-edge: rgb(255 255 255 / 0.08);
  --ltrc-strong: rgb(255 255 255 / 0.9);
  --ltrc-muted: rgb(255 255 255 / 0.45);
  --ltrc-faint: rgb(255 255 255 / 0.28);
  --ltrc-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  color: rgb(255 255 255 / 0.62);
  background: rgb(255 255 255 / 0.024);
}
.ltrc-raised { background: var(--ltrc-raised); box-shadow: var(--ltrc-shadow); }
.ltrc-pink { color: var(--ltrc-pink); }
.ltrc-strong, .ltrc-chip { color: var(--ltrc-strong); }
.ltrc-muted, .ltrc-arrow { color: var(--ltrc-muted); }
.ltrc-faint { color: var(--ltrc-faint); }
.ltrc-btn { cursor: pointer; transition: background-color 160ms; }
.ltrc-btn:hover { background: color-mix(in oklab, var(--ltrc-raised), currentColor 4%); }
.ltrc-btn:focus-visible, .ltrc-chart:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.ltrc-chart:focus-visible { outline-offset: -2px; border-radius: 0 10px 10px 0; }
.ltrc-panel { grid-template-columns: 2fr 3fr; height: 150px; }
.ltrc-now { box-shadow: inset -0.5px 0 0 var(--ltrc-edge); }
@container (max-width: 400px) {
  .ltrc-now { padding: 14px 12px; }
}
.ltrc-bars { -webkit-mask-image: linear-gradient(90deg, transparent, #000 22px); mask-image: linear-gradient(90deg, transparent, #000 22px); }
.ltrc-goal { background: var(--ltrc-goal); transition: bottom 620ms cubic-bezier(0.32, 0.72, 0.24, 1); }
/* Keeps the wide slots from widening the page */
.ltrc-bars, .ltrc-labels { overflow-x: clip; }
.ltrc-slot { transition: transform 620ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.ltrc-bar {
  width: 6px;
  translate: -50%;
  border-radius: 3px;
  background: linear-gradient(to top, var(--ltrc-bar) var(--cut), var(--ltrc-pink) var(--cut), var(--ltrc-orange));
  transition: bottom 620ms cubic-bezier(0.32, 0.72, 0.24, 1), height 620ms cubic-bezier(0.32, 0.72, 0.24, 1), opacity 200ms;
}
.ltrc-bar[data-now] {
  background: linear-gradient(to top, var(--ltrc-now) var(--cut), var(--ltrc-pink) var(--cut), var(--ltrc-orange));
  box-shadow: 0 0 10px -2px color-mix(in srgb, var(--ltrc-now) 60%, transparent);
}
/* Plays from the server render, so the bars grow on the first frame instead of after hydration */
.ltrc-bar { animation: ltrc-grow 520ms cubic-bezier(0.32, 0.72, 0.24, 1) var(--d) backwards; }
@keyframes ltrc-grow { from { opacity: 0; transform: scaleY(0.2); } }
/* A bar past the scale gets a small slanted break near its top */
.ltrc-bar[data-clip]::after {
  content: '';
  position: absolute;
  top: 5px;
  left: -2px;
  right: -2px;
  height: 2px;
  background: var(--ltrc-raised);
  transform: skewY(-20deg);
}
.ltrc-chart[data-active] .ltrc-bar:not([data-on]) { opacity: 0.35; }
.ltrc-labels { color: var(--ltrc-faint); }
.ltrc-labels > span > span { visibility: hidden; transform: translateX(-50%); transition: color 160ms; }
.ltrc-labels > span > span[data-last] { transform: translateX(calc(-100% + 4px)); }
.ltrc-labels > span > span[data-show] { visibility: visible; }
.ltrc-labels > span > span[data-on] { color: var(--ltrc-strong); }
.ltrc-tip {
  background: var(--ltrc-raised);
  box-shadow: 0 0 0 0.5px var(--ltrc-edge), 0 12px 28px -10px rgb(0 0 0 / 0.25);
  animation: ltrc-tip 160ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards;
}
.dark .ltrc-tip { box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6); }
@keyframes ltrc-tip { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .ltrc * { transition: none !important; animation: none !important; }
}
</style>

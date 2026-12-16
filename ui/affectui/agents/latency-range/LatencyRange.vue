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

function quantile(sorted: number[], q: number) {
  if (!sorted.length) return 0
  const i = (sorted.length - 1) * q
  const lo = Math.floor(i)
  return sorted[lo]! + (sorted[Math.min(lo + 1, sorted.length - 1)]! - sorted[lo]!) * (i - lo)
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue'

export interface LatencyRangeProps {
  /** Oldest first, the last one is now */
  points: LatencyPoint[]
  /** The p95 to stay under, in ms */
  target?: number
  title?: string
  /** Iconify name of the mark before the title */
  icon?: string
  actionLabel?: string
  /** Shows the button on the top right */
  onAction?: () => void
  formatMs?: (ms: number) => string
}

const props = withDefaults(defineProps<LatencyRangeProps>(), {
  target: undefined,
  title: 'Latency Range',
  icon: 'i-lucide-activity',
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
const now = computed(() => pts.value[pts.value.length - 1])

// The scale follows the usual hours, not one outlier
const top = computed(() => {
  const his = pts.value.map(p => p.hi).sort((a, b) => a - b)
  return Math.max(quantile(his, 0.9) * 1.2, (props.target ?? 0) * 1.25, 1)
})
const PAD_TOP = 14
const PAD_BOTTOM = 36
const PLOT = 98
const y = (ms: number) => PAD_TOP + PLOT - (Math.min(ms, top.value) / top.value) * PLOT

const n = computed(() => pts.value.length)
const xPct = (i: number) => ((i + 0.5) / Math.max(1, n.value)) * 100

// Labels every few hours, counted back from now; fewer when there are many
const labelEvery = computed(() => Math.max(1, Math.ceil(n.value / 4)))
const showLabel = (i: number) => (n.value - 1 - i) % labelEvery.value === 0

const fmtRange = (lo: number, hi: number) => {
  if (hi < 1000) return `${Math.round(lo)} – ${Math.round(hi)}ms`
  return `${(lo / 1000).toFixed(1)} – ${(hi / 1000).toFixed(1)}s`
}
const status = computed(() => {
  const p = now.value
  if (!p) return ''
  if (props.target !== undefined && p.hi > props.target) return 'Above target'
  const prev = pts.value.slice(-4, -1)
  if (prev.length) {
    const avg = prev.reduce((a, x) => a + x.hi, 0) / prev.length
    if (p.hi > avg * 1.25) return 'Getting slower'
    if (p.hi < avg * 0.6) return 'Getting faster'
  }
  return 'Stable range'
})
const above = (p: { hi: number }) => props.target !== undefined && p.hi > props.target

// The hour you're on
const active = ref<number | null>(null)
const activePoint = computed(() => (active.value === null ? null : pts.value[active.value] ?? null))
const describe = (p: (typeof pts.value)[number], isNow: boolean) =>
  `${isNow ? 'Now, ' : ''}${hourLabel(p.label)}: p50 ${props.formatMs(p.lo)}, p95 ${props.formatMs(p.hi)}${p.runs !== undefined ? `, ${p.runs} runs` : ''}${above(p) ? ', above the target' : ''}`
const description = computed(() => {
  if (activePoint.value) return describe(activePoint.value, active.value === n.value - 1)
  return now.value ? describe(now.value, true) : 'No data'
})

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

// Bars grow in once the card is on screen
const ready = ref(false)
onMounted(() => requestAnimationFrame(() => (ready.value = true)))
onBeforeUnmount(() => (ready.value = false))

const tipStyle = computed(() => {
  const i = active.value
  const p = activePoint.value
  if (i === null || !p) return {}
  const x = xPct(i)
  const yy = `${y(p.hi)}px`
  return x > 50
    ? { right: `calc(${100 - x}% + 12px)`, top: yy }
    : { left: `calc(${x}% + 12px)`, top: yy }
})
</script>

<template>
  <section class="ltrc @container w-full min-w-0 rounded-[14px] p-0.5 text-default" :aria-labelledby="`${uid}-t`">
    <header class="flex h-[48px] items-center gap-2.5 ps-[11px] pe-[9px]">
      <span class="ltrc-tile grid size-7 shrink-0 place-items-center rounded-lg">
        <slot name="icon"><UIcon :name="icon" class="ltrc-icon size-4" /></slot>
      </span>
      <h3 :id="`${uid}-t`" class="m-0 min-w-0 flex-1 truncate text-[14px] leading-5 font-medium text-highlighted">
        {{ title }}
      </h3>
      <button v-if="onAction" type="button" class="ltrc-btn inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg ps-2.5 pe-2 text-[13px] leading-5 font-medium text-highlighted" @click="onAction()">
        {{ actionLabel }}<UIcon name="i-lucide-arrow-right" class="size-4 text-muted" />
      </button>
    </header>

    <div class="ltrc-panel grid rounded-xl">
      <div class="ltrc-now flex min-w-0 flex-col justify-center">
        <span class="ltrc-chip inline-flex h-[22px] w-fit items-center gap-1 rounded-md px-2 text-[10px] leading-4 font-medium tracking-[0.05em] uppercase">
          <span class="text-highlighted">Now</span>
          <template v-if="now"><span class="text-dimmed">·</span><span class="ltrc-pink">{{ formatMs(now.hi) }}</span></template>
        </span>
        <p class="m-0 mt-[11px] truncate text-[18px] leading-6 font-medium tracking-[-0.2px] text-highlighted tabular-nums">
          {{ now ? fmtRange(now.lo, now.hi) : '–' }}
        </p>
        <p class="m-0 mt-0.5 truncate text-xs text-muted">
          {{ status }}
        </p>
      </div>

      <div class="ltrc-chartwrap relative min-w-0">
        <div
          class="ltrc-chart relative h-full outline-none"
          role="img"
          tabindex="0"
          :aria-label="`${title}, ${n} hours${target !== undefined ? `, target ${formatMs(target)}` : ''}`"
          :aria-describedby="`${uid}-d`"
          :data-active="active !== null || undefined"
          :data-ready="ready || undefined"
          @keydown="onKey"
          @blur="active = null"
          @mouseleave="active = null"
        >
          <div class="ltrc-plot absolute inset-0">
            <span
              v-if="target !== undefined"
              class="ltrc-target absolute inset-x-0"
              :style="{ top: `${y(target)}px` }"
              aria-hidden="true"
            />
            <div
              v-for="(p, i) in pts"
              :key="p.label"
              class="ltrc-slot absolute top-0 bottom-0"
              :style="{ left: `${xPct(i)}%`, width: `${100 / Math.max(1, n)}%` }"
              :data-on="active === i || undefined"
              :data-now="i === n - 1 || undefined"
              @mouseenter="active = i"
            >
              <span
                class="ltrc-bar absolute start-1/2"
                :data-cut="p.hi > top || undefined"
                :style="{
                  top: `${y(p.hi)}px`,
                  height: `${Math.max(6, y(p.lo) - y(p.hi))}px`,
                  '--split': target !== undefined && above(p) ? `${Math.min(y(target), y(p.lo)) - y(p.hi)}px` : '0px',
                  '--fade': i === 0 ? 0.25 : i === 1 ? 0.6 : 1,
                }"
                aria-hidden="true"
              />
              <span v-if="showLabel(i) || active === i" class="ltrc-label absolute start-1/2 -translate-x-1/2 text-[10px] leading-[14px] tabular-nums" :style="{ top: `${PAD_TOP + PLOT + 16}px` }" :data-hide="active !== null && active !== i || undefined" aria-hidden="true">{{ p.label }}</span>
            </div>
          </div>
        </div>

        <div v-if="activePoint" class="ltrc-tip pointer-events-none absolute z-10 w-[118px] -translate-y-1/2 rounded-xl px-2.5 py-2 text-[12px] leading-[17px]" :style="tipStyle" aria-hidden="true">
          <div class="whitespace-nowrap">
            <span class="font-medium text-highlighted">{{ hourLabel(activePoint.label) }}</span>
            <span v-if="activePoint.runs !== undefined" class="text-muted"> · {{ activePoint.runs }} runs</span>
          </div>
          <div class="flex justify-between">
            <span class="text-muted">p95</span><span class="tabular-nums" :class="above(activePoint) ? 'ltrc-pink' : 'text-highlighted'">{{ formatMs(activePoint.hi) }}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-muted">p50</span><span class="text-highlighted tabular-nums">{{ formatMs(activePoint.lo) }}</span>
          </div>
        </div>
        <span :id="`${uid}-d`" class="sr-only" aria-live="polite">{{ description }}</span>
      </div>
    </div>
  </section>
</template>

<style>
.ltrc {
  --ui-ltrc-pink: #ec4899;
  --ui-ltrc-orange: #f08a3c;
  --ui-ltrc-blue: #0a84ff;
  --ui-ltrc-bar: #bde8f8;
  --ui-ltrc-frame: #f3f3f3;
  --ui-ltrc-line: #f3a3c6;
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  background: var(--ui-ltrc-frame);
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--ui-border) 70%, transparent);
}
.dark .ltrc, [data-theme="dark"] .ltrc {
  --ui-ltrc-pink: #f472b6;
  --ui-ltrc-orange: #f9a26c;
  --ui-ltrc-blue: #3b9eff;
  --ui-ltrc-bar: #2c5262;
  --ui-ltrc-frame: #262628;
  --ui-ltrc-line: #a7476f;
}
.ltrc-tile, .ltrc-btn, .ltrc-panel, .ltrc-chip {
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border), 0 1px 2px rgb(0 0 0 / 0.04);
}
.dark .ltrc-panel { background: #1c1c1e; }
.ltrc-icon, .ltrc-pink { color: var(--ui-ltrc-pink); }
.ltrc-btn { cursor: pointer; transition: background-color 150ms ease; }
.ltrc-btn:hover { background: var(--ui-bg-elevated); }
.ltrc-btn:focus-visible, .ltrc-chart:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.ltrc-chart:focus-visible { outline-offset: -4px; border-radius: 10px; }
.ltrc-panel { grid-template-columns: 198px minmax(0, 1fr); height: 149px; }
.ltrc-now { padding: 0 16px 0 18px; border-inline-end: 1px solid color-mix(in oklab, var(--ui-border) 70%, transparent); }
.ltrc-chartwrap { padding: 0 13px 0 17px; }
@container (max-width: 400px) {
  .ltrc-panel { grid-template-columns: 136px minmax(0, 1fr); }
  .ltrc-now { padding: 0 10px 0 12px; }
  .ltrc-chartwrap { padding: 0 8px 0 10px; }
}
.ltrc-plot { -webkit-mask-image: linear-gradient(to right, transparent, #000 10%); mask-image: linear-gradient(to right, transparent, #000 10%); }
.ltrc-target { height: 1px; background: var(--ui-ltrc-line); transition: top 500ms cubic-bezier(0.22, 1, 0.36, 1); }
.ltrc-slot {
  transform: translateX(-50%);
  transition: left 600ms cubic-bezier(0.22, 1, 0.36, 1), width 600ms cubic-bezier(0.22, 1, 0.36, 1);
}
.ltrc-bar {
  width: 6px;
  margin-inline-start: -3px;
  border-radius: 9999px;
  background: linear-gradient(to top, var(--ui-ltrc-pink), var(--ui-ltrc-orange)) top / 100% var(--split) no-repeat, var(--ui-ltrc-bar);
  opacity: var(--fade);
  transform-origin: center;
  transition: top 500ms cubic-bezier(0.22, 1, 0.36, 1), height 500ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease;
}
.ltrc-chart:not([data-ready]) .ltrc-bar { transform: scaleY(0); }
.ltrc-chart[data-ready] .ltrc-bar { animation: ltrc-grow 520ms cubic-bezier(0.22, 1, 0.36, 1) both; }
@keyframes ltrc-grow { from { transform: scaleY(0); } }
.ltrc-slot[data-now] .ltrc-bar {
  width: 7px;
  margin-inline-start: -3.5px;
  background: linear-gradient(to top, var(--ui-ltrc-pink), var(--ui-ltrc-orange)) top / 100% var(--split) no-repeat, var(--ui-ltrc-blue);
  box-shadow: 0 0 10px color-mix(in oklab, var(--ui-ltrc-blue) 35%, transparent);
}
/* A bar past the scale is cut at the top with a small break */
.ltrc-bar[data-cut]::after {
  content: '';
  position: absolute;
  top: 5px;
  left: -2px;
  right: -2px;
  height: 2px;
  background: var(--ui-bg);
  transform: rotate(-28deg);
}
.dark .ltrc-bar[data-cut]::after { background: #1c1c1e; }
.ltrc-chart[data-active] .ltrc-slot:not([data-on]) .ltrc-bar { opacity: calc(var(--fade) * 0.3); }
.ltrc-label { color: var(--ui-text-dimmed); white-space: nowrap; transition: opacity 150ms ease; }
.ltrc-slot[data-on] .ltrc-label { color: var(--ui-text-highlighted); }
.ltrc-label[data-hide] { opacity: 0; }
.ltrc-tip {
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border), 0 8px 24px -6px rgb(0 0 0 / 0.14);
  animation: ltrc-tip 160ms ease both;
}
.dark .ltrc-tip { background: #2a2a2c; }
@keyframes ltrc-tip { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .ltrc * { transition: none !important; animation: none !important; }
  .ltrc-chart .ltrc-bar { transform: none !important; }
}
</style>

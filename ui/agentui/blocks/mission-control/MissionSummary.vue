<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { span } from '../../agents/agent-recap/recap'
import type { RecapKind } from '../../agents/agent-recap/recap'
import type { MissionEvent } from './mission'

const props = withDefaults(defineProps<{
  events: MissionEvent[]
  since: number
  now: number
  title?: string
  /** How long the curve draws in when it opens, in ms (0: it stands from the first frame) */
  replay?: number
}>(), {
  title: 'Since you looked',
  replay: 0,
})
const emit = defineEmits<{ point: [event: MissionEvent | null] }>()

const uid = useId()
const valid = computed(() => props.events.filter(e => Number.isFinite(e.at)).sort((a, b) => a.at - b.at))
const until = computed(() => Math.max(props.now, props.since + 60_000))
const length = computed(() => until.value - props.since)
const xOf = (t: number) => Math.min(1, Math.max(0, (t - props.since) / length.value))

const totals = computed(() => {
  const out: Record<RecapKind, number> = { done: 0, needs: 0, failed: 0 }
  for (const e of valid.value) out[e.kind]++
  return out
})

// The line draws left to right once
const progress = ref(props.replay > 0 ? 0 : 1)
let raf = 0
onMounted(() => {
  if (progress.value >= 1) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    progress.value = 1
    return
  }
  const start = performance.now()
  const frame = (t: number) => {
    const p = Math.min(1, Math.max(0, (t - start) / props.replay))
    progress.value = 1 - (1 - p) ** 2
    if (p < 1) raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)
})
onBeforeUnmount(() => cancelAnimationFrame(raf))

// A peak per event, taller with a bigger count; close peaks add up
const N = 240
const SIGMA = 0.022
const chart = computed(() => {
  const peaks = valid.value.map(e => ({
    e,
    x: xOf(e.at),
    h: Math.min(0.88, Math.max(0.615, 0.404 + 0.1167 * Math.log(e.count ?? 1))),
  }))
  const at = (x: number) => Math.min(0.9, peaks.reduce((s, p) => s + p.h * Math.exp(-((x - p.x) ** 2) / (2 * SIGMA ** 2)), 0))
  const Y = (v: number) => (0.958 - v) * 100
  const line = Array.from({ length: N + 1 }, (_, i) => `${i ? 'L' : 'M'}${((i / N) * 1000).toFixed(1)},${Y(at(i / N)).toFixed(2)}`).join('')
  const dots = peaks.map(p => ({ id: p.e.id, kind: p.e.kind, x: p.x, y: Y(at(p.x)) }))
  const hours: number[] = []
  for (let t = Math.ceil(props.since / 3_600_000) * 3_600_000; t < until.value; t += 3_600_000) hours.push(xOf(t) * 100)
  return { line, area: `${line}L1000,100L0,100Z`, dots, hours }
})
const DOT: Record<RecapKind, string> = { needs: 'var(--mcs-needs)', failed: 'var(--mcs-failed)', done: 'var(--mcs-done)' }

const fmtTime = (t: number) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const fmtFull = (t: number) => new Date(t).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })

// Pointing snaps to the nearest event and points at its agent
const active = ref<string | null>(null)
const pointer = ref<number | null>(null)
const chartEl = ref<HTMLElement>()
function onMove(ev: PointerEvent) {
  const box = chartEl.value?.getBoundingClientRect()
  if (!box) return
  const x = (ev.clientX - box.left) / box.width
  let best: { id: string, x: number } | null = null
  for (const d of chart.value.dots) {
    if (d.x > progress.value + 0.001) continue
    if (Math.abs(d.x - x) * box.width < 20 && (!best || Math.abs(d.x - x) < Math.abs(best.x - x))) best = d
  }
  pointer.value = best ? best.x : Math.min(1, Math.max(0, x))
  if (active.value === (best?.id ?? null)) return
  active.value = best?.id ?? null
  emit('point', valid.value.find(e => e.id === active.value) ?? null)
}
function onLeave() {
  pointer.value = null
  if (active.value === null) return
  active.value = null
  emit('point', null)
}
const activeDot = computed(() => chart.value.dots.find(d => d.id === active.value))
const activeEvent = computed(() => valid.value.find(e => e.id === active.value))

const label = computed(() => `${totals.value.done} done, ${totals.value.needs} ${totals.value.needs === 1 ? 'needs' : 'need'} you, ${totals.value.failed} failed since ${fmtTime(props.since)}`)
</script>

<template>
  <section class="mcs @container min-w-0 rounded-[14px] px-4 pt-4 pb-3 text-[13px] leading-5" :aria-labelledby="`${uid}-t`" :aria-describedby="`${uid}-d`">
    <p :id="`${uid}-d`" class="sr-only">{{ label }}</p>
    <header class="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div class="min-w-0">
        <h3 :id="`${uid}-t`" class="m-0 text-[13px] leading-[15px] font-medium text-highlighted">{{ title }}</h3>
        <p class="mcs-muted m-0 mt-0.5 flex items-center gap-1.5 text-xs leading-[14px]">
          <span>Since <time :datetime="new Date(since).toISOString()" :title="fmtFull(since)">{{ fmtTime(since) }}</time></span>
          <span class="mcs-chip rounded-[5px] px-1.5 text-[11.5px] font-medium tabular-nums">{{ span(length) }}</span>
        </p>
      </div>
      <ul class="mcs-muted m-0 flex list-none flex-wrap items-center gap-x-3 gap-y-1 p-0 pt-1 text-xs leading-3 tabular-nums" aria-label="Summary">
        <li class="flex items-center gap-[5px]">
          <UIcon name="i-lucide-circle-check" class="size-3" /><b class="mcs-fg font-medium">{{ totals.done }}</b> done
        </li>
        <li class="flex items-center gap-[5px]">
          <UIcon name="i-lucide-user" class="size-3" /><b class="mcs-fg font-medium">{{ totals.needs }}</b> {{ totals.needs === 1 ? 'needs' : 'need' }} you
        </li>
        <li class="flex items-center gap-[5px]">
          <UIcon name="i-lucide-triangle-alert" class="size-3" /><b class="mcs-fg font-medium">{{ totals.failed }}</b> failed
        </li>
      </ul>
    </header>

    <div class="mt-[11px]" aria-hidden="true">
      <div ref="chartEl" class="relative h-[74px] touch-none" @pointermove="onMove" @pointerleave="onLeave">
        <svg class="absolute inset-0 size-full overflow-visible" viewBox="0 0 1000 100" preserveAspectRatio="none">
          <defs>
            <linearGradient :id="`${uid}-fade`" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
              <stop offset="0" stop-color="var(--mcs-fill)" />
              <stop offset="1" stop-color="var(--mcs-fill)" stop-opacity="0" />
            </linearGradient>
            <clipPath :id="`${uid}-clip`">
              <rect x="0" y="-10" :width="progress * 1000" height="120" />
            </clipPath>
          </defs>
          <g stroke="var(--mcs-grid)">
            <line v-for="y in [0.7, 25, 50, 75, 99.3]" :key="y" x1="0" x2="1000" :y1="y" :y2="y" vector-effect="non-scaling-stroke" />
            <line v-for="x in chart.hours" :key="x" :x1="x * 10" :x2="x * 10" y1="0" y2="100" vector-effect="non-scaling-stroke" />
          </g>
          <g :clip-path="`url(#${uid}-clip)`">
            <path :d="chart.area" :fill="`url(#${uid}-fade)`" />
            <path :d="chart.line" fill="none" stroke="var(--mcs-line)" stroke-width="1.5" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
          </g>
          <line v-if="pointer != null" :x1="pointer * 1000" :x2="pointer * 1000" y1="0" y2="100" stroke="var(--mcs-line)" stroke-opacity="0.5" vector-effect="non-scaling-stroke" />
        </svg>
        <template v-for="d in chart.dots" :key="d.id">
          <span
            v-if="progress >= d.x - 0.001"
            class="mcs-dot absolute size-1 -translate-x-1/2 -translate-y-1/2 rounded-full"
            :class="active === d.id && 'scale-[1.7]'"
            :style="{ left: `${d.x * 100}%`, top: `${d.y}%`, background: DOT[d.kind] }"
          />
        </template>
        <div
          v-if="activeDot && activeEvent"
          class="pointer-events-none absolute z-10 -translate-x-1/2 rounded-md bg-inverted px-1.5 py-0.5 text-[11.5px] leading-4 whitespace-nowrap text-inverted shadow-md"
          :style="{ left: `${Math.min(88, Math.max(12, activeDot.x * 100))}%`, top: `calc(${activeDot.y}% - 28px)` }"
        >
          {{ fmtTime(activeEvent.at) }} · {{ activeEvent.title }}
        </div>
      </div>
      <div class="mcs-dim mt-[3px] flex justify-between text-[10.5px] leading-[11px] tabular-nums">
        <span>{{ fmtTime(since) }}</span>
        <span>{{ fmtTime(until) }}</span>
      </div>
    </div>
  </section>
</template>

<style>
.mcs {
  --mcs-fg: rgb(0 0 0 / 0.88);
  --mcs-text: rgb(0 0 0 / 0.61);
  --mcs-muted: rgb(0 0 0 / 0.45);
  --mcs-dim: rgb(0 0 0 / 0.27);
  --mcs-card: var(--ui-bg);
  --mcs-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --mcs-chip: rgb(0 0 0 / 0.05);
  --mcs-needs: #f28a2e;
  --mcs-failed: #f04438;
  --mcs-done: rgb(0 0 0 / 0.55);
  --mcs-line: rgb(0 0 0 / 0.5);
  --mcs-fill: rgb(0 0 0 / 0.075);
  --mcs-grid: rgb(0 0 0 / 0.043);
  color: var(--mcs-text);
  background: var(--mcs-card);
  box-shadow: var(--mcs-shadow);
}
.dark .mcs, [data-theme="dark"] .mcs {
  --mcs-fg: rgb(255 255 255 / 0.9);
  --mcs-text: rgb(255 255 255 / 0.62);
  --mcs-muted: rgb(255 255 255 / 0.45);
  --mcs-dim: rgb(255 255 255 / 0.28);
  --mcs-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --mcs-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.4);
  --mcs-chip: rgb(255 255 255 / 0.08);
  --mcs-needs: #f2a15c;
  --mcs-failed: #ff6b5f;
  --mcs-done: rgb(255 255 255 / 0.65);
  --mcs-line: rgb(255 255 255 / 0.5);
  --mcs-fill: rgb(255 255 255 / 0.1);
  --mcs-grid: rgb(255 255 255 / 0.05);
}
.mcs-fg { color: var(--mcs-fg); }
.mcs-muted { color: var(--mcs-muted); }
.mcs-dim { color: var(--mcs-dim); }
.mcs-chip { color: var(--mcs-text); background: var(--mcs-chip); }
.mcs-dot { box-shadow: 0 0 0 1.5px var(--mcs-card); transition: scale 360ms cubic-bezier(0.32, 0.72, 0.24, 1), background-color 240ms; animation: mcs-pop 360ms cubic-bezier(0.32, 0.72, 0.24, 1); }
@keyframes mcs-pop { from { scale: 0; } }
@media (prefers-reduced-motion: reduce) {
  .mcs *, .mcs *::before, .mcs *::after { animation: none !important; transition: none !important; }
}
</style>

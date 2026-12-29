<script setup lang="ts">
import { computed, useId } from 'vue'
import SignalTip from './SignalTip.vue'
import { usePoint } from './signals'
import type { Tip, TrendView } from './signals'

const props = defineProps<{ view: TrendView }>()
const uid = useId()
const W = 324
const H = 75
const HIGH = 64

const points = computed(() => props.view.points)
const n = computed(() => points.value.length)
const max = computed(() => Math.max(...points.value, 1e-9))
const x = (i: number) => (n.value < 2 ? W : (i / (n.value - 1)) * W)
const y = (v: number) => H - (Math.max(0, v) / max.value) * HIGH
const format = (v: number) => props.view.format?.(v) ?? String(v)
const pct = (i: number) => `${(x(i) / W) * 100}%`

const change = computed(() => {
  const c = props.view.change
  return c && c.at >= 0 && c.at < n.value ? c : undefined
})
// Rounded steps between the points; flat tangents never overshoot them
function path(from: number, to: number) {
  let d = `M${x(from).toFixed(1)} ${y(points.value[from]!).toFixed(1)}`
  for (let i = from; i < to; i++) {
    const h = (x(i + 1) - x(i)) / 2
    d += `C${(x(i) + h).toFixed(1)} ${y(points.value[i]!).toFixed(1)} ${(x(i + 1) - h).toFixed(1)} ${y(points.value[i + 1]!).toFixed(1)} ${x(i + 1).toFixed(1)} ${y(points.value[i + 1]!).toFixed(1)}`
  }
  return d
}
const start = computed(() => change.value?.at ?? 0)
const before = computed(() => (change.value && n.value > 1 ? path(0, start.value) : ''))
const after = computed(() => (n.value > 1 ? path(start.value, n.value - 1) : ''))
const area = computed(() => (after.value ? `${after.value}V${H}H${x(start.value)}Z` : ''))

const { at, on } = usePoint()
const active = computed(() => (at.value && n.value ? Math.min(n.value - 1, Math.max(0, Math.round((at.value.x / at.value.width) * (n.value - 1)))) : null))
const tip = computed<Tip | null>(() => (at.value && active.value != null
  ? {
      x: (active.value / Math.max(1, n.value - 1)) * at.value.width,
      width: at.value.width,
      title: props.view.times?.[active.value] ?? `Point ${active.value + 1}`,
      rows: [{ label: props.view.measure ?? 'Value', value: format(points.value[active.value]!), color: change.value && active.value < start.value ? 'var(--aobc-calm)' : 'var(--aobc-red)' }],
    }
  : null))
</script>

<template>
  <div class="absolute inset-0" v-on="on">
    <div class="aobc-trend">
      <div class="aobc-wipe">
        <svg class="absolute inset-0 size-full overflow-visible" :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="none">
          <defs>
            <linearGradient :id="`${uid}-area`" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="var(--aobc-red)" stop-opacity="0.24" />
              <stop offset="1" stop-color="var(--aobc-red)" stop-opacity="0.02" />
            </linearGradient>
          </defs>
          <path :d="area" :fill="`url(#${uid}-area)`" />
          <g fill="none" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <path :d="before" stroke="var(--aobc-calm)" vector-effect="non-scaling-stroke" />
            <path :d="after" stroke="var(--aobc-red)" vector-effect="non-scaling-stroke" />
          </g>
        </svg>
      </div>
      <div v-if="change" class="aobc-late transition-opacity" :class="active != null && 'opacity-35'">
        <i class="aobc-change-line" :style="{ left: pct(change.at), height: `${Math.max(0, y(points[change.at]!) - 25)}px` }" />
        <i class="aobc-change-dot" :style="{ left: pct(change.at), top: `${y(points[change.at]!)}px` }" />
        <span class="aobc-change" :style="{ '--at': pct(change.at) }"><span><UIcon name="i-lucide-pencil" class="size-[11px] shrink-0" /><span class="truncate">{{ change.label }}</span></span></span>
      </div>
      <i v-if="n" class="aobc-dot aobc-pop" :style="{ left: pct(n - 1), top: `${y(points[n - 1]!)}px` }" />
      <template v-if="active != null">
        <i class="aobc-aim" :style="{ left: pct(active) }" />
        <i class="aobc-dot" :data-calm="(change && active < start) || undefined" :style="{ left: pct(active), top: `${y(points[active]!)}px` }" />
      </template>
    </div>
    <SignalTip :tip="tip" />
  </div>
</template>

<style>
.aobc-trend {
  position: absolute;
  inset: 0 4px 0 0;
  height: 76px;
  background:
    linear-gradient(var(--aobc-grid) 0 0) 0 25px / 100% 1px no-repeat,
    linear-gradient(var(--aobc-grid) 0 0) 0 50px / 100% 1px no-repeat,
    linear-gradient(var(--aobc-grid) 0 0) 0 75px / 100% 1px no-repeat;
}
.aobc-wipe { position: absolute; inset: 0 0 1px; animation: aobc-wipe 0.6s cubic-bezier(0.4, 0, 0.2, 1) 0.1s backwards; }
.aobc-late { animation: aobc-fade 0.24s ease 0.46s backwards; }
.aobc-dot, .aobc-change-dot { position: absolute; width: 8px; height: 8px; margin: -4px; border-radius: 50%; background: var(--aobc-red); box-shadow: 0 0 0 2px var(--aobc-bg); }
.aobc-dot[data-calm] { background: var(--aobc-calm); }
.aobc-pop { animation: aobc-pop 0.24s cubic-bezier(0.32, 0.72, 0, 1) 0.64s backwards; }
.aobc-change-dot { width: 9px; height: 9px; margin: -4.5px; border: 1px solid var(--aobc-red); background: var(--aobc-bg); box-shadow: none; }
.aobc-change-line { position: absolute; top: 20px; width: 1px; margin-left: -0.5px; background: repeating-linear-gradient(var(--aobc-dim) 0 2px, transparent 2px 5px); }
.aobc-aim { position: absolute; top: 0; bottom: 1px; width: 1px; margin-left: -0.5px; background: var(--aobc-idle); }
/* Centred on its line, but never past the chart's edges */
.aobc-change { position: absolute; inset: 0 0 auto; display: flex; height: 20px; }
.aobc-change::before { content: ''; flex: 0 1 calc(var(--at) - 43px); }
.aobc-change > span { display: flex; align-items: center; gap: 4px; min-width: 0; max-width: 60%; padding-inline: 6px; border-radius: 6px; background: var(--aobc-chip); font-size: 11px; font-weight: 500; line-height: 16px; white-space: nowrap; color: var(--aobc-text); }
@keyframes aobc-wipe { from { clip-path: inset(-12px 100% -4px -4px); } to { clip-path: inset(-12px -8px -4px -4px); } }
@keyframes aobc-pop { from { opacity: 0; scale: 0.2; } }
</style>

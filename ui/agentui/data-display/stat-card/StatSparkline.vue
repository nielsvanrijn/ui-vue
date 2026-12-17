<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'

// A small sparkline or bar strip for the demo; any chart fits the card's chart slot
const props = withDefaults(defineProps<{
  values: number[]
  labels: string[]
  /** Read out for each point, e.g. "Spend per day" */
  label: string
  type?: 'line' | 'bars'
  format?: (n: number) => string
  height?: number
}>(), { type: 'line', format: (n: number) => String(n), height: 40 })

/** Hovered or focused point; bind one ref to several sparklines to move them together */
const active = defineModel<number | null>('active', { default: null })
const uid = useId()
const box = ref<HTMLElement>()
// Only the chart under the pointer or focus announces its value
const own = ref(false)
// The tooltip keeps its last point while it fades out
const last = ref(0)
watch(active, (i) => { if (i !== null && i < props.values.length) last.value = i })
function leave() {
  own.value = false
  active.value = null
}

const range = computed(() => {
  const min = Math.min(...props.values)
  const max = Math.max(...props.values)
  return { min, span: max - min || 1, max }
})
const xs = computed(() => props.values.map((_, i) => (props.values.length < 2 ? 50 : (i / (props.values.length - 1)) * 100)))
const ys = computed(() => props.values.map(v => 90 - ((v - range.value.min) / range.value.span) * 80))
const line = computed(() => xs.value.map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${ys.value[i]!.toFixed(2)}`).join(''))
const area = computed(() => `${line.value}L100,100L0,100Z`)
// Bars share a round ceiling (50 for a top of 40.4), so heights compare like an axis would
const ceiling = computed(() => {
  const step = 10 ** Math.floor(Math.log10(range.value.max || 1))
  return Math.ceil(range.value.max / step) * step
})
const barH = (v: number) => (v / ceiling.value) * 100
// Half a slot per bar for a week, wider for a month; at most 26px
const barW = computed(() => `calc(min(${(100 / props.values.length) * (props.values.length > 14 ? 0.72 : 0.5)}%, 28px) - 2px)`)

function pick(e: PointerEvent) {
  own.value = true
  const r = box.value!.getBoundingClientRect()
  const n = props.values.length
  const k = (e.clientX - r.left) / r.width
  active.value = Math.max(0, Math.min(n - 1, props.type === 'bars' ? Math.floor(k * n) : Math.round(k * (n - 1))))
}
function onKey(e: KeyboardEvent) {
  const n = props.values.length
  const at = active.value ?? -1
  if (e.key === 'ArrowRight') active.value = Math.min(n - 1, at + 1)
  else if (e.key === 'ArrowLeft') active.value = Math.max(0, at < 0 ? n - 1 : at - 1)
  else if (e.key === 'Home') active.value = 0
  else if (e.key === 'End') active.value = n - 1
  else if (e.key === 'Escape') active.value = null
  else return
  own.value = true
  e.preventDefault()
}
const on = computed(() => active.value !== null && active.value < props.values.length)
const tipX = computed(() => (props.type === 'bars' ? ((last.value + 0.5) / props.values.length) * 100 : xs.value[last.value] ?? 0))
const tipY = computed(() => (props.type === 'bars' ? 100 - barH(props.values[last.value] ?? 0) : ys.value[last.value] ?? 0))
</script>

<template>
  <div
    ref="box"
    class="sps relative rounded outline-none focus-visible:ring-2 focus-visible:ring-primary"
    :style="{ height: `${height}px` }"
    role="group"
    :aria-label="`${label} – use the arrow keys to read the values`"
    tabindex="0"
    @pointermove="pick"
    @pointerleave="leave"
    @keydown="onKey"
    @blur="leave"
  >
    <svg v-if="type === 'line'" class="sps-draw block size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient :id="`${uid}-f`" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="var(--sps-c)" stop-opacity="0.16" />
          <stop offset="1" stop-color="var(--sps-c)" stop-opacity="0" />
        </linearGradient>
      </defs>
      <path :d="area" :fill="`url(#${uid}-f)`" />
      <path :d="line" fill="none" stroke="var(--sps-c)" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round" />
    </svg>
    <div v-else class="relative size-full" aria-hidden="true">
      <span
        v-for="(v, i) in values"
        :key="i"
        class="sps-bar absolute bottom-0 block rounded-[3px_3px_1px_1px] bg-[var(--sps-c)] transition-opacity duration-160"
        :style="{ height: `${barH(v)}%`, width: barW, left: `calc(${((i + 0.5) / values.length) * 100}% - ${barW} / 2)`, animationDelay: `${i * 18}ms`, opacity: on && active !== i ? 0.38 : 1 }"
      />
    </div>
    <span
      v-if="type === 'line' && on"
      class="sps-glide pointer-events-none absolute size-1.5 -translate-1/2 rounded-full bg-[var(--sps-c)] shadow-[0_0_0_1.5px_var(--sps-ring)]"
      :style="{ left: `${tipX}%`, top: `${tipY}%` }"
    />
    <div
      class="sps-tip pointer-events-none absolute z-10 flex gap-1.5 rounded-[5px] px-[7px] py-0.5 text-[11px] leading-4 whitespace-nowrap"
      :class="[!on && 'opacity-0', tipX > 50 && 'sps-tip-flip']"
      :style="{ left: `${tipX}%`, top: `${tipY}%` }"
      role="status"
      :aria-live="own ? 'polite' : 'off'"
    >
      <template v-if="values.length">
        <b class="font-medium">{{ format(values[last]!) }}</b>
        <span class="opacity-[.66]">{{ labels[last] }}</span>
      </template>
    </div>
  </div>
</template>

<style>
.sps { --sps-c: #0190fe; --sps-ring: #fff; }
.dark .sps, [data-theme="dark"] .sps { --sps-ring: #1c1c1e; }
.sps-glide { transition: left 90ms ease-out, top 90ms ease-out; }
/* Beside the point, centred on it; flips left past the middle */
.sps-tip {
  background: rgba(0, 0, 0, 0.88);
  color: #fcfcfc;
  transform: translate(8px, -10px);
  transition: left 90ms ease-out, top 90ms ease-out, opacity 140ms, transform 90ms ease-out;
}
.sps-tip-flip { transform: translate(calc(-100% - 8px), -10px); }
.dark .sps-tip, [data-theme="dark"] .sps-tip { background: rgba(255, 255, 255, 0.92); color: #111; }
.sps-draw { animation: sps-draw 1.1s cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.sps-bar { transform-origin: bottom; animation: sps-grow 0.7s cubic-bezier(0.22, 1, 0.36, 1) backwards; }
@keyframes sps-draw { from { clip-path: inset(-4px 100% -4px -4px); } to { clip-path: inset(-4px -4px -4px -4px); } }
@keyframes sps-grow { from { transform: scaleY(0); } }
@media (prefers-reduced-motion: reduce) {
  .sps-draw, .sps-bar { animation: none; }
}
</style>

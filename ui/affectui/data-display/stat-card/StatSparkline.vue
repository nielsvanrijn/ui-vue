<script setup lang="ts">
import { computed, ref, useId } from 'vue'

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

const uid = useId()
const active = ref<number | null>(null)
const box = ref<HTMLElement>()

const range = computed(() => {
  const min = Math.min(...props.values)
  const max = Math.max(...props.values)
  return { min, span: max - min || 1, max }
})
const xs = computed(() => props.values.map((_, i) => (props.values.length < 2 ? 50 : (i / (props.values.length - 1)) * 100)))
const ys = computed(() => props.values.map(v => 90 - ((v - range.value.min) / range.value.span) * 80))
const line = computed(() => xs.value.map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${ys.value[i]!.toFixed(2)}`).join(''))
const area = computed(() => `${line.value}L100,100L0,100Z`)
// Bars start at 60% of the tallest so small swings still read
const barH = (v: number) => 40 + 60 * (v / (range.value.max || 1)) ** 2

function pick(e: PointerEvent) {
  const r = box.value!.getBoundingClientRect()
  const n = props.values.length
  active.value = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1))))
  if (props.type === 'bars') active.value = Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width) * n)))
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
  e.preventDefault()
}
const tipX = computed(() => {
  if (active.value === null) return 0
  return props.type === 'bars' ? ((active.value + 0.5) / props.values.length) * 100 : xs.value[active.value]!
})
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
    @pointerleave="active = null"
    @keydown="onKey"
    @blur="active = null"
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
    <div v-else class="flex size-full items-end justify-around" aria-hidden="true">
      <span
        v-for="(v, i) in values"
        :key="i"
        class="sps-bar block rounded-[3px_3px_1px_1px] bg-[var(--sps-c)] transition-opacity duration-150"
        :style="{ height: `${barH(v)}%`, width: `${Math.min(18, 200 / values.length)}px`, animationDelay: `${i * 18}ms`, opacity: active !== null && active !== i ? 0.45 : 1 }"
      />
    </div>
    <span
      v-if="type === 'line' && active !== null"
      class="pointer-events-none absolute size-1.5 -translate-1/2 rounded-full bg-[var(--sps-c)] shadow-[0_0_0_1.5px_var(--sps-ring)]"
      :style="{ left: `${tipX}%`, top: `${ys[active]}%` }"
    />
    <div
      class="sps-tip pointer-events-none absolute bottom-full z-10 mb-1 flex -translate-x-1/2 gap-1.5 rounded-[5px] px-[7px] py-0.5 text-[11px] leading-4 whitespace-nowrap"
      :class="active === null && 'opacity-0'"
      :style="{ left: `${tipX}%` }"
      role="status"
      aria-live="polite"
    >
      <template v-if="active !== null">
        <b class="font-medium">{{ format(values[active]!) }}</b>
        <span class="opacity-65">{{ labels[active] }}</span>
      </template>
    </div>
  </div>
</template>

<style>
.sps { --sps-c: #0190fe; --sps-ring: #fff; }
.dark .sps, [data-theme="dark"] .sps { --sps-ring: #1c1c1e; }
.sps-tip { background: rgba(0, 0, 0, 0.88); color: #fcfcfc; transition: opacity 140ms ease; }
.dark .sps-tip, [data-theme="dark"] .sps-tip { background: rgba(255, 255, 255, 0.92); color: #111; }
.sps-draw { animation: sps-draw 1.1s cubic-bezier(0.22, 1, 0.36, 1) both; }
.sps-bar { transform-origin: bottom; animation: sps-grow 0.7s cubic-bezier(0.22, 1, 0.36, 1) both; }
@keyframes sps-draw { from { clip-path: inset(-4px 100% -4px -4px); } to { clip-path: inset(-4px -4px -4px -4px); } }
@keyframes sps-grow { from { transform: scaleY(0); } }
@media (prefers-reduced-motion: reduce) {
  .sps-draw, .sps-bar { animation: none; }
}
</style>

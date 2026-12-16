<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import LatencyRange, { type LatencyPoint } from './LatencyRange.vue'

// A support agent's day: slower around the afternoon peak, one bad hour at 15:00
function hour(h: number): LatencyPoint {
  const d = h % 24
  const bump = Math.exp(-(((d - 13.5) / 2.6) ** 2))
  const wobble = Math.sin(d * 2.1) * 0.08
  return {
    label: String(d).padStart(2, '0'),
    p50: Math.round((0.72 + 0.32 * bump + wobble * 0.6) * 1000),
    p95: Math.round((1.86 + 1.3 * bump + wobble + (d === 15 ? 1.25 : 0)) * 1000),
    runs: Math.round(380 + 340 * bump + 40 * Math.sin(d)),
  }
}

const COUNT = 16
let last = 19
const points = ref<LatencyPoint[]>(Array.from({ length: COUNT }, (_, i) => hour(last - COUNT + 1 + i)))

// A new hour comes in every two seconds
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    last++
    points.value = [...points.value.slice(1), hour(last)]
  }, 2000)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="ltrc-stage -m-6 grid min-h-[420px] place-items-center rounded-lg px-6 py-12 sm:-m-10 sm:px-10">
    <div class="w-full max-w-[500px]">
      <LatencyRange title="Support agent latency" :points="points" :target="2500" :on-action="() => {}" />
    </div>
  </div>
</template>

<style>
.dark .ltrc-stage { background: #1f1f21; }
</style>

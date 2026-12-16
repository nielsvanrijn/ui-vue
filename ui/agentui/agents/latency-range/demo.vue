<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import LatencyRange, { type LatencyPoint } from './LatencyRange.vue'

// One support agent's day, from 03:00: [p50, p95, runs]; slower in the afternoon, one bad hour at 15:00
const DAY: [number, number, number][] = [
  [631, 1544, 227], [781, 2126, 189], [644, 1826, 205], [721, 1751, 270], [733, 1932, 302], [692, 1773, 349],
  [760, 2206, 443], [971, 2419, 584], [1086, 2705, 663], [1174, 3180, 807], [1140, 3176, 885], [1129, 3159, 778],
  [1059, 4300, 724], [1011, 2776, 552], [859, 2146, 451], [737, 1978, 372], [662, 2042, 311], [753, 1981, 241],
  [654, 1652, 204], [638, 1714, 176], [720, 1811, 158], [767, 1792, 142], [662, 1892, 131], [772, 1690, 166],
]
function hour(k: number): LatencyPoint {
  const [p50, p95, runs] = DAY[k % 24]!
  return { label: String((3 + k) % 24).padStart(2, '0'), p50, p95, runs }
}

const COUNT = 16
let next = COUNT
const points = ref<LatencyPoint[]>(Array.from({ length: COUNT }, (_, k) => hour(k)))

// A new hour comes in every 2.6 seconds
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    points.value = [...points.value.slice(1), hour(next++)]
  }, 2600)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="grid min-h-[350px] place-items-center">
    <div class="w-full max-w-[500px]">
      <LatencyRange title="Support agent latency" :points="points" :target="2500" :on-action="() => {}" />
    </div>
  </div>
</template>

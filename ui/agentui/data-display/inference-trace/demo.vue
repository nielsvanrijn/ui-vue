<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import InferenceTrace from './InferenceTrace.vue'
import type { TraceStep } from './inference-trace'

// One finished request, replayed in real time
const FIRST = 1190
const DONE = 5630
const TOTAL = 187
const plan = [
  { id: 'load', label: 'Load weights', detail: '4.9 GB', kind: 'load', start: 0, end: 820 },
  { id: 'tok', label: 'Tokenize', detail: '1,240 tokens', kind: 'tokenize', start: 820, end: 842 },
  { id: 'pre', label: 'Prefill', detail: '1,240 tokens', kind: 'prefill', start: 842, end: 1190 },
  { id: 'kv', label: 'KV cache', detail: '1.4 GB', kind: 'cache', start: 842, end: 5602 },
  { id: 'dec', label: 'Decode', kind: 'decode', start: 1190, end: 5600 },
  { id: 'str', label: 'Stream', detail: 'to client', kind: 'stream', start: 1210, end: 5630 },
] as const

const now = ref(0)
const speed = ref(42.3)
const tokens = computed(() => (now.value < FIRST ? 0 : Math.min(TOTAL, Math.ceil(((now.value - FIRST) / (5600 - FIRST)) * TOTAL))))

const steps = computed<TraceStep[]>(() => plan.map(s => ({
  ...s,
  detail: s.id === 'dec' ? `${tokens.value} tokens` : s.detail,
  // A step is open until the clock passes its end
  end: s.end <= now.value ? s.end : undefined,
})))

let raf = 0
let t0 = 0
let lastSpeed = 0
function frame(t: number) {
  const elapsed = t - t0
  if (elapsed > DONE + 3600) t0 = t
  // The clock ticks in 50 ms steps
  now.value = Math.min(DONE, Math.max(0, Math.floor((t - t0) / 50) * 50))
  if (now.value < DONE && t - lastSpeed > 700) {
    lastSpeed = t
    speed.value = 41.5 + Math.random() * 1.7
  }
  if (now.value >= DONE) speed.value = 43.1
  raf = requestAnimationFrame(frame)
}
onMounted(() => {
  t0 = performance.now()
  raf = requestAnimationFrame(frame)
})
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <div class="itr-stage flex justify-center py-6">
    <InferenceTrace
      class="w-full max-w-[580px]"
      :model="{ name: 'Llama 3.1 8B', detail: 'Q4_K_M · MacBook Pro M3 Max', icon: 'i-simple-icons-meta', iconColor: '#0467df' }"
      :steps="steps"
      :now="now"
      :span="6000"
      :first-token="FIRST"
      :tokens="tokens"
      :speed="speed"
    />
  </div>
</template>

<style>
.itr-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
</style>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import MeteringChart, { compact, type MeteringDay, type MeteringPart } from './MeteringChart.vue'

const BASE = [1870, 2290, 2860, 2860, 3230, 2290, 2560, 2700, 2700, 1870, 1080, 3230, 3000, 1750, 2560, 2560, 1870, 2200, 2660, 3100]

const TOOLS = [
  { label: 'GitHub', logo: 'i-simple-icons-github', color: 'currentColor' },
  { label: 'Slack', logo: 'i-logos-slack-icon' },
  { label: 'Notion', logo: 'i-logos-notion-icon' },
  { label: 'Linear', logo: 'i-simple-icons-linear', color: '#5e6ad2' },
  { label: 'Figma', logo: 'i-logos-figma' },
  { label: 'Vercel', logo: 'i-simple-icons-vercel', color: 'currentColor' },
]
const SHARES = [42, 18, 16, 13, 6, 5]

function breakdown(value: number, day: number): MeteringPart[] {
  const w = SHARES.map((s, k) => s * (1 + 0.18 * Math.sin(day * 1.7 + k * 2.3)))
  const sum = w.reduce((a, b) => a + b, 0)
  return TOOLS.map((t, k) => ({ ...t, value: Math.round((value * w[k]!) / sum) }))
}

// Today keeps counting
const live = ref(560)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    live.value += Math.round(14 + Math.random() * 46 * Math.max(0.25, 1 - live.value / 2400))
  }, 500)
})
onBeforeUnmount(() => clearInterval(timer))

const data = computed<MeteringDay[]>(() => [...BASE, live.value].map((value, i) => ({
  label: `Sep ${i + 1}`,
  value,
  breakdown: breakdown(value, i),
})))
const totals = computed(() => [
  { label: 'Total volume', value: 51060 + live.value, format: (n: number) => `$${Math.round(n).toLocaleString('en-US')}` },
  { label: 'Total events', value: 35860 + live.value, format: compact },
])
</script>

<template>
  <div class="mtr-stage -m-6 grid min-h-[520px] place-items-center rounded-lg px-6 py-12 sm:-m-10 sm:px-10">
    <div class="w-full max-w-[520px]">
      <MeteringChart title="API calls" live period="Sep 1 – Sep 21" :data="data" :totals="totals" />
    </div>
  </div>
</template>

<style>
.dark .mtr-stage { background: #1f1f21; }
</style>

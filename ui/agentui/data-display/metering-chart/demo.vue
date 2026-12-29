<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useOnScreen } from '../../../motion'
import MeteringChart, { compact, type MeteringDay, type MeteringPart } from './MeteringChart.vue'

const BASE = [1870, 2290, 2860, 2860, 3230, 2290, 2550, 2700, 2700, 1880, 1080, 3230, 2990, 1730, 2550, 2550, 1880, 2200, 2640, 3110]
const BASE_SUM = BASE.reduce((a, b) => a + b, 0)

const TOOLS = [
  { label: 'GitHub', logo: 'i-simple-icons-github', color: 'currentColor' },
  { label: 'Slack', logo: 'i-logos-slack-icon' },
  { label: 'Notion', logo: 'i-simple-icons-notion', color: 'currentColor' },
  { label: 'Linear', logo: 'i-simple-icons-linear', color: '#5e6ad2' },
  { label: 'Figma', logo: 'i-logos-figma' },
  { label: 'Vercel', logo: 'i-simple-icons-vercel', color: 'currentColor' },
]
// Per day: GitHub, Slack, Notion, fourth tool, the rest, and whether Figma is that fourth tool
const SHARES: [number, number, number, number, number, 0 | 1][] = [
  [36, 29, 14, 8, 13, 1], [44, 19, 14, 12, 11, 0], [31, 26, 21, 10, 12, 0], [41, 26, 12, 8, 13, 0],
  [41, 18, 17, 13, 11, 0], [31, 28, 20, 8, 13, 0], [44, 24, 11, 9, 12, 0], [37, 20, 20, 12, 11, 0],
  [34, 29, 17, 7, 13, 0], [45, 20, 12, 11, 12, 0], [33, 23, 22, 11, 11, 0], [37, 28, 14, 8, 13, 1],
  [44, 19, 14, 12, 11, 0], [30, 27, 21, 10, 12, 0], [41, 26, 12, 8, 13, 0], [40, 19, 17, 13, 11, 0],
  [31, 29, 19, 8, 13, 0], [44, 23, 11, 10, 12, 0], [36, 21, 20, 12, 11, 0], [35, 29, 16, 7, 13, 0],
  [45, 20, 13, 11, 11, 0],
]

function breakdown(value: number, day: number): MeteringPart[] {
  const [gh, slack, notion, fourth, rest, figma] = SHARES[day % SHARES.length]!
  const linear = figma ? rest / 2 : fourth
  const shares = [gh, slack, notion, linear, figma ? fourth : rest / 2, rest / 2]
  return TOOLS.map((t, k) => ({ ...t, value: (value * shares[k]!) / 100 }))
}

const day = (offset: number) => new Date(2025, 8, 1 + offset).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

// Today keeps counting; once it is full the window rolls on by a day
const past = ref([...BASE])
const start = ref(0)
const live = ref(520)
let timer: ReturnType<typeof setInterval> | undefined
const root = ref<HTMLElement>()
const onScreen = useOnScreen(root)
onMounted(() => {
  timer = setInterval(() => {
    if (!onScreen.value) return
    if (live.value >= 3150) {
      past.value = [...past.value.slice(1), live.value]
      start.value++
      live.value = 140
      return
    }
    live.value += Math.round(25 + Math.random() * 60)
  }, 600)
})
onBeforeUnmount(() => clearInterval(timer))

const data = computed<MeteringDay[]>(() => [...past.value, live.value].map((value, i) => ({
  label: day(start.value + i),
  value,
  breakdown: breakdown(value, start.value + i),
})))
const extra = computed(() => [...past.value, live.value].reduce((a, b) => a + b, 0) - BASE_SUM)
const totals = computed(() => [
  { label: 'Total volume', value: 50670 + 1.4 * extra.value, format: (n: number) => `$${Math.round(n).toLocaleString('en-US')}` },
  { label: 'Total events', value: 36200 + extra.value, format: compact },
])
const period = computed(() => `${day(start.value)} – ${day(start.value + 20)}`)
</script>

<template>
  <div ref="root" class="mtr-stage stage-bleed grid min-h-[430px] place-items-center rounded-lg px-6 py-12 sm:px-[45px]">
    <div class="w-full max-w-[520px]">
      <MeteringChart title="API calls" live :period="period" :data="data" :totals="totals" />
    </div>
  </div>
</template>

<style>
.dark .mtr-stage { background: #1f1f21; }
</style>

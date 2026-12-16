<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import StatCard from './StatCard.vue'
import StatSparkline from './StatSparkline.vue'

type Range = '7D' | '30D'

const MONTHS = ['Jan', 'Feb', 'Mar']
const days = (n: number) => Array.from({ length: n }, (_, i) => {
  const d = new Date(Date.UTC(2026, 2, 10 - n + i))
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`
})

const SPEND = [434.7, 415.2, 364.8, 403, 334.1, 316.9, 419.9, 482.1, 507.6, 443.7, 427, 347.2, 339.9, 415.8, 453.7, 529.2, 508.4, 474.7, 384.3, 407.8, 494.7, 465.3, 528.3, 531.4, 471.2, 364.3, 428.3, 578.1, 528.6, 580.8]
const TOKENS = [40.29, 36.79, 37.51, 31.79, 31.94, 39.02, 40.35, 44.56, 40.79, 36.59, 30.08, 33.4, 42.8, 42.56, 49.56, 50.22, 43.652, 31.71, 35.39, 45.99, 41.09, 46.57, 52.68, 49.09, 34.248, 39.32, 55.84, 48.19, 47.5, 53.62]
const LATENCY = [1.391, 1.249, 0.974, 1.016, 1.213, 1.124, 1.284, 1.311, 1.167, 0.884, 1.018, 1.347, 1.187, 1.259, 1.331, 1.16, 0.763, 0.877, 1.277, 1.144, 1.175, 1.349, 1.297, 0.807, 0.84, 1.253, 1.111, 1.008, 1.158, 1.242]
const ERRORS = [0.3507, 0.2529, 0.2878, 0.3836, 0.3487, 0.3966, 0.4495, 0.4185, 0.2848, 0.3198, 0.4515, 0.3876, 0.3806, 0.4395, 0.4335, 0.2838, 0.3158, 0.5014, 0.4685, 0.4306, 0.4764, 0.4924, 0.3058, 0.2968, 0.4804, 0.4864, 0.4415, 0.4804, 0.5513, 0.3727]

const DATA = {
  '7D': {
    compare: 'vs last week',
    labels: days(7),
    spend: { value: 2741, change: 16.5, values: SPEND.slice(0, 7) },
    tokens: { value: 257_700_000, change: 8.2, values: TOKENS.slice(0, 7) },
    latency: { value: 1.18, change: -6.1, values: LATENCY.slice(0, 7) },
    errors: { value: 0.35, change: 12.3, values: ERRORS.slice(0, 7) },
  },
  '30D': {
    compare: 'vs last month',
    labels: days(30),
    spend: { value: 13_400, change: 24.1, values: SPEND },
    tokens: { value: 1_250_000_000, change: 11.7, values: TOKENS },
    latency: { value: 1.14, change: -9.4, values: LATENCY },
    errors: { value: 0.4, change: 0, values: ERRORS },
  },
} as const

const range = ref<Range>('7D')
const loading = ref(false)
// One hovered day for all four charts
const day = ref<number | null>(null)
const d = computed(() => DATA[range.value])
let timer: ReturnType<typeof setTimeout> | undefined

function pick(r: Range) {
  if (r === range.value) return
  range.value = r
  day.value = null
  loading.value = true
  clearTimeout(timer)
  timer = setTimeout(() => (loading.value = false), 700)
}
function onRangeKey(e: KeyboardEvent) {
  if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
  e.preventDefault()
  const next: Range = range.value === '7D' ? '30D' : '7D'
  pick(next)
  ;((e.currentTarget as HTMLElement).querySelector(`[data-range="${next}"]`) as HTMLElement | null)?.focus()
}
onBeforeUnmount(() => clearTimeout(timer))

const money = (n: number) => `$${(n / 1000).toFixed(1)}k`
const tokens = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : `${(n / 1e6).toFixed(1)}M`)
const open = () => {}
</script>

<template>
  <div class="mx-auto flex max-w-[640px] flex-col gap-3">
    <div class="flex items-center justify-between gap-3">
      <span class="text-[13px] leading-5 font-medium text-black/88 dark:text-white/90">Usage</span>
      <div class="flex gap-0.5" role="radiogroup" aria-label="Range" @keydown="onRangeKey">
        <button
          v-for="r in (['7D', '30D'] as const)"
          :key="r"
          type="button"
          role="radio"
          :data-range="r"
          :aria-checked="range === r"
          :tabindex="range === r ? 0 : -1"
          class="h-6 cursor-pointer rounded-md px-2 text-xs leading-5 font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary"
          :class="range === r ? 'bg-black/6 text-black/88 dark:bg-white/10 dark:text-white/90' : 'text-black/61 hover:text-black/88 dark:text-white/62 dark:hover:text-white/90'"
          @click="pick(r)"
        >
          {{ r }}
        </button>
      </div>
    </div>
    <div class="grid gap-3 sm:grid-cols-2">
      <StatCard label="Spend" :value="d.spend.value" :format="money" :change="d.spend.change" :change-label="d.compare" :loading="loading" :on-click="open">
        <template #chart>
          <StatSparkline :key="range" v-model:active="day" label="Spend per day" :values="[...d.spend.values]" :labels="d.labels" :format="n => `$${Math.round(n)}`" />
        </template>
      </StatCard>
      <StatCard label="Tokens" :value="d.tokens.value" :format="tokens" :change="d.tokens.change" :change-label="d.compare" :loading="loading" :on-click="open">
        <template #chart>
          <StatSparkline :key="range" v-model:active="day" type="bars" label="Tokens per day" :values="[...d.tokens.values]" :labels="d.labels" :format="n => `${n.toFixed(1)}M`" />
        </template>
      </StatCard>
      <StatCard label="Avg. latency" :value="d.latency.value" :format="n => `${n.toFixed(2)}s`" :change="d.latency.change" :change-label="d.compare" lower-is-better :loading="loading" :on-click="open">
        <template #chart>
          <StatSparkline :key="range" v-model:active="day" label="Latency per day" :values="[...d.latency.values]" :labels="d.labels" :format="n => `${n.toFixed(2)}s`" />
        </template>
      </StatCard>
      <StatCard label="Error rate" :value="d.errors.value" :format="n => `${n.toFixed(2)}%`" :change="d.errors.change" :change-label="d.compare" lower-is-better :loading="loading" :on-click="open">
        <template #chart>
          <StatSparkline :key="range" v-model:active="day" label="Errors per day" :values="[...d.errors.values]" :labels="d.labels" :format="n => `${n.toFixed(2)}%`" />
        </template>
      </StatCard>
    </div>
  </div>
</template>

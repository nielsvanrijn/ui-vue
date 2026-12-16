<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import StatCard from './StatCard.vue'
import StatSparkline from './StatSparkline.vue'

type Range = '7D' | '30D'

// A steady wobble per metric, so the 30-day series look real and stay the same on every render
function series(n: number, base: number, swing: number, seed: number) {
  return Array.from({ length: n }, (_, i) => {
    const w = Math.sin(i * 1.7 + seed) * 0.6 + Math.sin(i * 0.53 + seed * 2) * 0.4
    return +(base + swing * w + (swing * i) / (n * 2)).toFixed(3)
  })
}
const MONTHS = ['Jan', 'Feb', 'Mar']
const days = (n: number) => Array.from({ length: n }, (_, i) => {
  const d = new Date(Date.UTC(2026, 2, 9 - n + i))
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`
})

const DATA = {
  '7D': {
    compare: 'vs last week',
    labels: days(7),
    spend: { value: 2741, change: 16.5, values: [435, 412, 368, 401, 342, 327, 456] },
    tokens: { value: 257_700_000, change: 8.2, values: [40.3, 37.5, 38.2, 33.1, 33.6, 37.9, 40.1] },
    latency: { value: 1.18, change: -6.1, values: [1.39, 1.3, 1.05, 1.08, 1.24, 1.17, 1.27] },
    errors: { value: 0.35, change: 12.3, values: [0.31, 0.24, 0.27, 0.34, 0.31, 0.35, 0.39] },
  },
  '30D': {
    compare: 'vs last month',
    labels: days(30),
    spend: { value: 13_400, change: 24.1, values: series(30, 440, 60, 1) },
    tokens: { value: 1_250_000_000, change: 11.7, values: series(30, 41, 6, 2) },
    latency: { value: 1.14, change: -9.4, values: series(30, 1.14, 0.14, 3) },
    errors: { value: 0.4, change: 0, values: series(30, 0.4, 0.05, 4) },
  },
} as const

const range = ref<Range>('7D')
const loading = ref(false)
const d = computed(() => DATA[range.value])
let timer: ReturnType<typeof setTimeout> | undefined

function pick(r: Range) {
  if (r === range.value) return
  range.value = r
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
      <span class="text-[13px] leading-5 font-medium text-highlighted">Usage</span>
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
          <StatSparkline :key="range" label="Spend per day" :values="[...d.spend.values]" :labels="d.labels" :format="n => `$${Math.round(n)}`" />
        </template>
      </StatCard>
      <StatCard label="Tokens" :value="d.tokens.value" :format="tokens" :change="d.tokens.change" :change-label="d.compare" :loading="loading" :on-click="open">
        <template #chart>
          <StatSparkline :key="range" type="bars" label="Tokens per day" :values="[...d.tokens.values]" :labels="d.labels" :format="n => `${n.toFixed(1)}M`" />
        </template>
      </StatCard>
      <StatCard label="Avg. latency" :value="d.latency.value" :format="n => `${n.toFixed(2)}s`" :change="d.latency.change" :change-label="d.compare" lower-is-better :loading="loading" :on-click="open">
        <template #chart>
          <StatSparkline :key="range" label="Latency per day" :values="[...d.latency.values]" :labels="d.labels" :format="n => `${n.toFixed(2)}s`" />
        </template>
      </StatCard>
      <StatCard label="Error rate" :value="d.errors.value" :format="n => `${n.toFixed(2)}%`" :change="d.errors.change" :change-label="d.compare" lower-is-better :loading="loading" :on-click="open">
        <template #chart>
          <StatSparkline :key="range" label="Errors per day" :values="[...d.errors.values]" :labels="d.labels" :format="n => `${n.toFixed(2)}%`" />
        </template>
      </StatCard>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import TrendChart, { type TrendVariant } from './TrendChart.vue'

const DAY = 86_400_000
// A fixed week in March, so server and browser render the same dates
const END = Date.UTC(2026, 2, 9)
const dates = (n: number) => Array.from({ length: n }, (_, i) => new Date(END - (n - 1 - i) * DAY))
const short = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const long = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

// The 7-day view shows the first week of the 30-day series, both ending on the same date
const month = {
  spend: [435, 415, 365, 403, 334, 317, 420, 482, 508, 444, 427, 347, 340, 416, 454, 529, 508, 475, 384, 408, 495, 465, 528, 531, 471, 364, 428, 578, 529, 581],
  last: [378, 343, 270, 284, 343, 321, 370, 382, 343, 263, 305, 408, 363, 389, 415, 365, 243, 282, 414, 375, 389, 451, 437, 275, 289, 435, 390, 357, 414, 448],
  tokens: [40292, 36795, 37513, 31793, 31941, 39020, 40360, 44566, 40792, 36595, 30086, 33403, 42811, 42563, 49568, 50228, 43658, 31709, 35390, 45996, 41091, 46579, 52689, 49095, 34240, 39326, 55840, 48199, 47510, 53629].map(v => v * 1e3),
  requests: [20158, 14618, 16720, 22439, 20491, 23412, 26718, 24961, 17053, 19262, 27372, 23557, 23288, 26978, 26753, 17546, 19644, 31312, 29380, 27110, 30128, 31250, 19462, 18924, 30764, 31325, 28476, 31142, 35816, 24310],
}
const week = Object.fromEntries(Object.entries(month).map(([k, v]) => [k, v.slice(0, 7)])) as typeof month

const variant = ref<TrendVariant>('area')
const range = ref<'7d' | '30d'>('7d')
const index = ref<number | null>(null)

const data = computed(() => (range.value === '7d' ? week : month))
const days = computed(() => dates(data.value.spend.length))
const labels = computed(() => days.value.map(short))
const tooltipLabels = computed(() => days.value.map(long))
const cost = computed(() => data.value.spend.map((s, i) => (s / data.value.requests[i]!) * 1000))

const sum = (a: number[]) => a.reduce((n, v) => n + v, 0)
const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`
const compact = (n: number) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n).toLowerCase()
const change = computed(() => (sum(data.value.spend) / sum(data.value.last) - 1) * 100)

const kpis = computed(() => [
  { title: 'Tokens', value: compact(sum(data.value.tokens)).toUpperCase(), values: data.value.tokens, format: (n: number) => compact(n).toUpperCase() },
  { title: 'Requests', value: compact(sum(data.value.requests)), values: data.value.requests, format: compact },
  { title: 'Cost per 1k requests', value: `$${((sum(data.value.spend) / sum(data.value.requests)) * 1000).toFixed(2)}`, values: cost.value, format: (n: number) => `$${n.toFixed(2)}` },
])
</script>

<template>
  <div class="trc-demo mx-auto grid w-full max-w-[580px] gap-3 py-6 text-[13px] leading-5 text-(--trc-d-text) tabular-nums">
    <section class="trc-card px-4 pt-3.5 pb-3">
      <header class="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 class="m-0 text-[13px] leading-5 font-medium text-(--trc-d-soft)">
            AI spend
          </h3>
          <p class="m-0 mt-0.5 flex items-center gap-2 text-2xl leading-8 font-medium tracking-[-0.02em] text-(--trc-d-strong) tabular-nums">
            ${{ (sum(data.spend) / 1000).toFixed(1) }}k
            <span class="trc-d-up">{{ change >= 0 ? '+' : '−' }}{{ Math.abs(change).toFixed(1) }}%</span>
          </p>
        </div>
        <div class="flex gap-2">
          <div role="radiogroup" aria-label="Chart type" class="flex gap-0.5">
            <button v-for="v in (['line', 'area', 'bar'] as const)" :key="v" type="button" role="radio" class="trc-d-seg" :aria-checked="variant === v" @click="variant = v">
              {{ v[0]!.toUpperCase() + v.slice(1) }}
            </button>
          </div>
          <div role="radiogroup" aria-label="Range" class="flex gap-0.5">
            <button v-for="r in (['7d', '30d'] as const)" :key="r" type="button" role="radio" class="trc-d-seg" :aria-checked="range === r" @click="range = r">
              {{ r.toUpperCase() }}
            </button>
          </div>
        </div>
      </header>
      <TrendChart
        v-model:index="index"
        :variant="variant"
        label="AI spend per day"
        :labels="labels"
        :tooltip-labels="tooltipLabels"
        :format="money"
        :series="[
          { label: 'This period', values: data.spend },
          { label: 'Last period', values: data.last, previous: true },
        ]"
      />
    </section>

    <div class="grid grid-cols-3 gap-3 max-sm:grid-cols-1">
      <section v-for="k in kpis" :key="k.title" class="trc-card min-w-0 px-3.5 pt-3 pb-3.5">
        <h4 class="m-0 truncate text-xs text-(--trc-d-soft)">
          {{ k.title }}
        </h4>
        <p class="m-0 mt-0.5 mb-3 text-[15px] leading-6 font-medium text-(--trc-d-strong) tabular-nums">
          {{ k.value }}
        </p>
        <TrendChart
          v-model:index="index"
          variant="sparkline"
          :label="`${k.title} per day`"
          :labels="labels"
          :format="k.format"
          :series="[{ label: k.title, values: k.values }]"
        />
      </section>
    </div>
  </div>
</template>

<style>
.trc-demo {
  --trc-d-bg: #fff;
  --trc-d-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --trc-d-strong: #000;
  --trc-d-text: rgb(0 0 0 / 0.88);
  --trc-d-soft: rgb(0 0 0 / 0.61);
  --trc-d-seg: rgb(0 0 0 / 0.06);
  --trc-d-up: rgb(30 138 79);
  --trc-d-up-bg: rgb(95 200 138 / 0.08);
}
.dark .trc-demo {
  --trc-d-bg: rgb(28 28 30);
  --trc-d-ring: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --trc-d-strong: #fff;
  --trc-d-text: rgb(255 255 255 / 0.9);
  --trc-d-soft: rgb(255 255 255 / 0.62);
  --trc-d-seg: rgb(255 255 255 / 0.1);
  --trc-d-up: rgb(95 200 138);
  --trc-d-up-bg: rgb(125 207 159 / 0.14);
}
.trc-card { border-radius: 10px; background: var(--trc-d-bg); box-shadow: var(--trc-d-ring); }
.trc-d-up {
  height: 20px;
  padding: 0 6px;
  border-radius: 5px;
  font-size: 12px;
  line-height: 20px;
  letter-spacing: 0;
  color: var(--trc-d-up);
  background: var(--trc-d-up-bg);
}
.trc-d-seg {
  height: 24px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  color: var(--trc-d-soft);
  cursor: pointer;
  transition: background-color 140ms, color 140ms;
}
.trc-d-seg:hover, .trc-d-seg[aria-checked='true'] { color: var(--trc-d-text); }
.trc-d-seg[aria-checked='true'] { background: var(--trc-d-seg); }
</style>

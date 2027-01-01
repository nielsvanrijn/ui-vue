<script setup lang="ts">
import { computed, ref } from 'vue'
import DemoSegments from '../DemoSegments.vue'
import Streamgraph from './Streamgraph.vue'
import type { StreamDatum } from './stream'

const SERIES = [
  { key: 'crime', label: 'Crime' },
  { key: 'travel', label: 'Travel' },
  { key: 'comics', label: 'Graphic novels' },
  { key: 'garden', label: 'Gardening' },
  { key: 'picture', label: 'Picture books' },
  { key: 'nature', label: 'Popular science' },
]
const WEEKS = 52
const RANGES = { '3m': 13, '6m': 26, '1y': WEEKS }

/** Loans in a normal week, growth over the year and busy spells as [week, height, width] */
const SHAPES: Record<string, { base: number, grow: number, spells: [number, number, number][] }> = {
  crime: { base: 116, grow: -8, spells: [[10, 52, 1.7], [41, 48, 1.7]] },
  travel: { base: 70, grow: 6, spells: [[22, 104, 1.5], [41, 24, 1.8]] },
  comics: { base: 34, grow: 46, spells: [[41, 74, 1.3], [32, -30, 1.3]] },
  garden: { base: 52, grow: 4, spells: [[12, 92, 1.7], [22, 14, 1.5]] },
  picture: { base: 44, grow: -4, spells: [[41, 20, 1.4], [32, -26, 1.3]] },
  nature: { base: 54, grow: 14, spells: [[32, -22, 1.5], [3, 16, 1.5]] },
}

/** The same numbers on every visit */
let seed = 17
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
const day = (date: Date, options: Intl.DateTimeFormatOptions) => date.toLocaleDateString('en-US', { timeZone: 'UTC', ...options })

const weeks = Array.from({ length: WEEKS }, (_, i) => {
  const date = new Date(Date.UTC(2025, 11, 29 + i * 7))
  return {
    key: date.toISOString().slice(0, 10),
    label: `Week of ${day(date, { month: 'short', day: 'numeric', year: 'numeric' })}`,
    short: day(date, { month: 'short', day: 'numeric' }),
    month: date.getUTCDate() <= 7 ? day(date, { month: 'short' }) : undefined,
    values: Object.fromEntries(SERIES.map(({ key }) => {
      const { base, grow, spells } = SHAPES[key]!
      const busy = spells.reduce((sum, [at, high, wide]) => sum + high * Math.exp(-(((i - at) / wide) ** 2) / 2), 0)
      return [key, Math.round(base + grow * (i / WEEKS) + busy + (random() - 0.5) * 12)]
    })),
  }
})

const range = ref<keyof typeof RANGES>('1y')
const data = computed<StreamDatum[]>(() => weeks.slice(-RANGES[range.value]).map(({ short, month, ...week }) => ({ ...week, axisLabel: range.value === '3m' ? short : month })))
const total = computed(() => data.value.reduce((sum, d) => sum + Object.values(d.values).reduce<number>((a, v) => a + (v ?? 0), 0), 0))
</script>

<template>
  <section class="mx-auto grid w-full max-w-163.5 gap-4.5 rounded-3xl bg-default px-4.25 py-4.75 tracking-[-0.07px] ring ring-default ring-inset sm:p-5.25">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="grid gap-0.5">
        <h3 class="text-sm/[15.4px] font-medium tracking-[-0.42px] text-highlighted">
          Library loans by shelf
        </h3>
        <p class="text-[13px]/[18.85px] text-muted tabular-nums">
          {{ total.toLocaleString('en-US') }} loans
        </p>
      </div>
      <DemoSegments v-model="range" label="Range" :options="[{ value: '3m', label: '3M' }, { value: '6m', label: '6M' }, { value: '1y', label: '1Y' }]" />
    </div>
    <Streamgraph :data="data" :series="SERIES" label="Library loans by shelf" unit="loans" category-label="Week" />
  </section>
</template>

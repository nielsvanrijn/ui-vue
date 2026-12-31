<script setup lang="ts">
import RaceBarChart from './RaceBarChart.vue'
import type { RaceFrame, RaceGroup, RaceItem } from './race'

const GROUPS: RaceGroup[] = [
  { id: 'desk', label: 'Desk' },
  { id: 'audio', label: 'Audio' },
  { id: 'light', label: 'Lighting' },
  { id: 'travel', label: 'Travel' },
]
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** Revenue per month, in thousands */
const SOLD: (RaceItem & { sold: number[] })[] = [
  { id: 'stand', label: 'Laptop stand', group: 'desk', sold: [81, 66, 58, 47, 41, 36, 34, 36, 44, 52, 58, 61] },
  { id: 'speaker', label: 'Shelf speaker', group: 'audio', sold: [58, 55, 61, 57, 54, 49, 47, 52, 60, 71, 84, 97] },
  { id: 'desk', label: 'Standing desk', group: 'desk', sold: [16, 19, 27, 41, 58, 77, 92, 109, 124, 141, 158, 176] },
  { id: 'lamp', label: 'Reading lamp', group: 'light', sold: [88, 74, 49, 31, 22, 14, 15, 21, 38, 62, 86, 112] },
  { id: 'bag', label: 'Weekend bag', group: 'travel', sold: [31, 34, 42, 49, 56, 61, 58, 44, 33, 29, 34, 47] },
  { id: 'headset', label: 'Quiet headset', group: 'audio', sold: [12, 14, 21, 34, 57, 86, 97, 84, 52, 31, 24, 33] },
  { id: 'bottle', label: 'Steel bottle', group: 'travel', sold: [24, 27, 29, 32, 34, 36, 33, 31, 29, 28, 33, 41] },
  { id: 'strip', label: 'Light strip', group: 'light', sold: [37, 31, 25, 18, 13, 10, 11, 14, 22, 34, 44, 53] },
  { id: 'mat', label: 'Desk mat', group: 'desk', sold: [17, 18, 20, 21, 20, 22, 21, 23, 26, 27, 30, 35] },
  { id: 'pouch', label: 'Cable pouch', group: 'travel', sold: [9, 11, 13, 15, 17, 18, 18, 17, 16, 17, 19, 24] },
]
const FRAMES: RaceFrame[] = MONTHS.map((period, m) => ({
  period,
  values: Object.fromEntries(SOLD.map(i => [i.id, i.sold.slice(0, m + 1).reduce((a, b) => a + b, 0) * 1000])),
}))

const money = (v: number) => v < 999_500 ? `$${Math.round(v / 1000)}K` : `$${(v / 1_000_000).toFixed(2)}M`
const tick = (v: number) => v < 1_000_000 ? money(v) : `$${v / 1_000_000}M`
</script>

<template>
  <div class="mx-auto w-full max-w-162.5 rounded-3xl bg-default p-5 ring ring-default">
    <p class="text-sm font-medium text-highlighted">
      Revenue by product
    </p>
    <p class="mb-4.5 text-[13px]/5 text-muted">
      Year to date, 2026
    </p>
    <RaceBarChart :items="SOLD" :frames="FRAMES" :groups="GROUPS" :bars="6" :format-value="money" :format-tick="tick" label="Revenue by product, year to date" highlight="desk" />
  </div>
</template>

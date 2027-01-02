<script setup lang="ts">
import { computed, ref } from 'vue'
import DemoSegments from '../DemoSegments.vue'
import BarChart from './BarChart.vue'

const DAY = 86400000
const LAST = Date.UTC(2026, 10, 29)
/** Pages read per day, the latest last */
const PAGES = [26, 61, 44, 18, 31, 22, 35, 40, 74, 57, 29, 14, 38, 33, 47, 112, 66, 24, 30, 9, 41, 36, 58, 38, 52, 29, 46, 84, 71, 33]

const text = (date: number, options: Intl.DateTimeFormatOptions) => new Date(date).toLocaleDateString('en-US', { timeZone: 'UTC', ...options })
const days = PAGES.map((value, i) => {
  const ago = PAGES.length - 1 - i
  const date = LAST - ago * DAY
  const day = text(date, { month: 'short', day: 'numeric' })
  return { key: new Date(date).toISOString().slice(0, 10), value, ago, day, weekday: text(date, { weekday: 'short' }) }
})

const range = ref('week')
const week = computed(() => range.value === 'week')
const data = computed(() => days.slice(week.value ? -7 : 0).map(({ key, value, ago, day, weekday }) => ({
  key,
  value,
  label: `${ago ? weekday : 'Today'}, ${day}`,
  axisLabel: week.value ? weekday[0] : ago % 7 ? undefined : day,
})))
</script>

<template>
  <section class="mx-auto grid w-full max-w-140 gap-4 rounded-3xl bg-default px-4.25 py-4.75 tracking-[-0.07px] ring ring-default ring-inset sm:p-5.25">
    <div class="flex items-center justify-between gap-3">
      <h3 class="text-sm/[15.4px] font-medium text-highlighted">
        Pages read
      </h3>
      <DemoSegments v-model="range" label="Range" :options="[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]" />
    </div>
    <BarChart :data="data" label="Pages read" :period="week ? 'Nov 23–29, 2026' : 'Oct 31 – Nov 29, 2026'" unit="pages" />
  </section>
</template>

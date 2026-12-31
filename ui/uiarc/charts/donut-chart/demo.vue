<script setup lang="ts">
import { computed, ref } from 'vue'
import DonutChart from './DonutChart.vue'

const PARTS = [
  { key: 'groceries', label: 'Groceries' },
  { key: 'transport', label: 'Transport' },
  { key: 'eating', label: 'Eating out' },
  { key: 'home', label: 'Household' },
  { key: 'sport', label: 'Sport' },
  { key: 'books', label: 'Books' },
  { key: 'gifts', label: 'Gifts' },
]
const PERIODS = {
  week: { label: 'Nov 23 – 29, 2026', spent: [172, 88, 74, 41, 9, 8, 6] },
  month: { label: 'Oct 31 – Nov 29, 2026', spent: [684, 312, 208, 246, 118, 27, 19] },
  year: { label: 'Nov 30, 2025 – Nov 29, 2026', spent: [8140, 3420, 1980, 2610, 2050, 560, 730] },
}
const TABS = [{ label: 'Week', value: 'week' }, { label: 'Month', value: 'month' }, { label: 'Year', value: 'year' }]

const period = ref<keyof typeof PERIODS>('month')
const data = computed(() => PARTS.map((part, i) => ({ ...part, value: PERIODS[period.value].spent[i]! })))
const euro = (v: number) => `€${Math.round(v).toLocaleString('en-US')}`
</script>

<template>
  <div class="mx-auto grid w-full max-w-155 gap-4 rounded-3xl bg-default px-4 py-4.5 ring ring-default ring-inset sm:gap-5 sm:p-5.25">
    <div class="flex flex-wrap items-center justify-center gap-3 sm:justify-between">
      <p class="text-sm/[1.1] font-medium tracking-[-0.02em] text-highlighted">
        Spending by type
      </p>
      <UTabs
        v-model="period"
        :items="TABS"
        :content="false"
        aria-label="Period"
        :ui="{
          root: 'w-auto',
          list: 'w-auto gap-0.5 rounded-[14px] bg-muted p-1 ring ring-default ring-inset dark:bg-muted/60',
          trigger: 'h-7.5 grow-0 rounded-[10px] px-3 py-0 text-[13px] tracking-[-0.005em] focus-visible:outline-(--arc-accent) data-[state=active]:text-(--arc-link) pointer-coarse:h-11',
          indicator: 'inset-y-1 rounded-[10px] bg-default shadow-none ring ring-default ring-inset duration-240 ease-(--arc-ease-spring)',
        }"
      />
    </div>
    <DonutChart :data="data" :format-value="euro" :label="`Spending by type, ${PERIODS[period].label}`" total-label="Spent" />
  </div>
</template>

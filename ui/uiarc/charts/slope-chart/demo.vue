<script setup lang="ts">
import { ref } from 'vue'
import DemoSegments from '../DemoSegments.vue'
import SlopeChart from './SlopeChart.vue'

const DRINKS = [
  { key: 'matcha', label: 'Matcha' },
  { key: 'flat-white', label: 'Flat white' },
  { key: 'filter', label: 'Filter' },
  { key: 'espresso', label: 'Espresso' },
  { key: 'iced-latte', label: 'Iced latte' },
  { key: 'chai', label: 'Chai' },
]
/** Share of a morning's orders in percent: spring and summer, in the order of the drinks */
const SHARES = {
  centre: [[8.2, 17.4], [14.6, 13.8], [12.5, 13.3], [9.4, 7.6], [7.1, 11.4], [3.9, 2.2]],
  station: [[6.4, 9.8], [18.9, 17.2], [16.1, 16.6], [13.2, 13.9], [5.8, 10.4], [4.7, 2.9]],
  harbour: [[5.1, 14.9], [12.8, 14.3], [7.3, 6.1], [6.4, 4.8], [3.6, 11.2], [8.1, 9.7]],
}
const shop = ref<keyof typeof SHARES>('centre')
const signed = (v: number) => `${v < 0 ? '\u2212' : '+'}${Math.abs(v).toFixed(1)} pts`
</script>

<template>
  <section class="mx-auto grid w-full max-w-150 gap-5 rounded-3xl bg-default px-4.25 py-4.75 tracking-[-0.07px] ring ring-default ring-inset sm:p-5.25">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="grid gap-0.5">
        <h3 class="text-sm/[15.4px] font-medium tracking-[-0.42px] text-highlighted">
          Orders by drink
        </h3>
        <p class="text-[13px]/[18.85px] text-muted">
          Spring to summer 2026
        </p>
      </div>
      <DemoSegments v-model="shop" label="Shop" :options="[{ value: 'centre', label: 'Centre' }, { value: 'station', label: 'Station' }, { value: 'harbour', label: 'Harbour' }]" />
    </div>
    <SlopeChart
      :data="DRINKS.map((d, i) => ({ ...d, start: SHARES[shop][i]![0]!, end: SHARES[shop][i]![1]! }))"
      label="Share of morning orders by drink"
      start-label="Spring"
      end-label="Summer"
      highlight-key="matcha"
      :ranks="false"
      :format-value="v => `${v.toFixed(1)}%`"
      :format-change="signed"
    />
  </section>
</template>

<script setup lang="ts">
import KpiChart, { type KpiSeries } from './KpiChart.vue'

const labels = ['Mar 3', 'Mar 4', 'Mar 5', 'Mar 6', 'Mar 7', 'Mar 8', 'Mar 9']
const tooltipLabels = ['Mon, Mar 3', 'Tue, Mar 4', 'Wed, Mar 5', 'Thu, Mar 6', 'Fri, Mar 7', 'Sat, Mar 8', 'Sun, Mar 9']
const series: KpiSeries[] = [
  { label: 'Organic', color: '#4fb0fe', values: [4200, 4700, 3900, 4600, 5400, 5100, 5900] },
  { label: 'Paid ads', color: '#ee3e9e', values: [3600, 3300, 4400, 4800, 4000, 4500, 4200] },
  { label: 'Referral', color: '#a651f0', values: [1800, 2300, 2000, 1500, 2400, 2200, 2700] },
  { label: 'Email', color: '#13b3a0', values: [1200, 1100, 1700, 2100, 1600, 1300, 1500] },
  { label: 'Direct', color: '#a3a3a3', values: [600, 900, 700, 800, 1000, 1400, 1100] },
]
const format = (n: number) => (Math.abs(n) < 1000 ? `$${n}` : `$${+(n / 1000).toFixed(1)}k`)
</script>

<template>
  <div class="mx-auto w-full max-w-[440px] py-6">
    <KpiChart
      title="Revenue"
      value="$96.4k"
      :delta="7900"
      :format="format"
      :labels="labels"
      :tooltip-labels="tooltipLabels"
      :series="series"
      footer="Top 5 channels"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import DemoSegments from '../DemoSegments.vue'
import Sparkline from './Sparkline.vue'

const day = (i: number) => new Date(Date.UTC(2026, 11, i)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const RANGES = {
  week: {
    data: [1842, 1968, 1921, 2063, 2037, 1949, 2118],
    labels: Array.from({ length: 7 }, (_, i) => day(15 + i)),
    change: '+8.4%',
  },
  month: {
    data: [1688, 1724, 1703, 1771, 1809, 1752, 1716, 1783, 1838, 1822, 1874, 1846, 1797, 1861, 1912, 1888, 1935, 1903, 1854, 1826, 1897, 1948, 1971, 1842, 1968, 1921, 2063, 2037, 1949, 2118],
    labels: Array.from({ length: 30 }, (_, i) => day(i - 8)),
    change: '+12.6%',
  },
  year: {
    data: [1264, 1318, 1297, 1392, 1471, 1586, 1664, 1702, 1748, 1839, 1926, 2118],
    labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map(m => `${m} 2026`),
    change: '+67.6%',
  },
}
const range = ref<keyof typeof RANGES>('week')
const shown = computed(() => RANGES[range.value])
</script>

<template>
  <div class="mx-auto grid w-full max-w-90 gap-5">
    <Sparkline label="Daily bike trips" value="2,118" tone="success" :width="340" :height="96" v-bind="shown" />
    <div>
      <DemoSegments v-model="range" label="Range" :options="[{ value: 'week', label: '1W' }, { value: 'month', label: '1M' }, { value: 'year', label: '1Y' }]" />
    </div>
  </div>
</template>

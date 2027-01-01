<script setup lang="ts">
import { computed, ref } from 'vue'
import DemoSegments from '../DemoSegments.vue'
import SplitBar from './SplitBar.vue'

const LABELS = { web: 'Webshop', store: 'Stores', app: 'App', phone: 'Phone', partner: 'Partner', other: 'Other' }
const ORDERS: Record<string, number[]> = {
  week: [3920, 2410, 1830, 950, 300, 145],
  month: [16340, 8960, 9730, 5120, 990, 540],
  quarter: [46800, 31250, 22480, 9640, 3980, 1370],
}

const period = ref('week')
const segments = computed(() => Object.entries(LABELS).map(([id, label], i) => ({ id, label, value: ORDERS[period.value]![i]! })))
</script>

<template>
  <div class="mx-auto grid w-full max-w-163.5 justify-items-start gap-5">
    <DemoSegments v-model="period" label="Period" :options="[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'quarter', label: 'Quarter' }]" />
    <SplitBar title="Orders by channel" unit="orders" :segments="segments" />
  </div>
</template>

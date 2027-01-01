<script setup lang="ts">
import { computed, ref } from 'vue'
import DemoSegments from '../DemoSegments.vue'
import Ridgeline from './Ridgeline.vue'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** Coldest and warmest month, spread, and how far sunny winter days stand out */
const HOUSES = {
  orangery: { label: 'Orangery', low: 8, high: 31, spread: 2.3, sunny: 7 },
  desert: { label: 'Desert', low: 19, high: 39, spread: 2.9, sunny: 6 },
  alpine: { label: 'Alpine', low: 6, high: 22, spread: 2.1, sunny: 5 },
}
type House = keyof typeof HOUSES

/** The same numbers on every visit */
let seed = 41
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
const normal = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random())

const highs = Object.fromEntries(Object.entries(HOUSES).map(([house, { low, high, spread, sunny }]) => [house, MONTHS.map((label, month) => {
  const warmth = (1 - Math.cos(((month + 0.4) / 12) * 2 * Math.PI)) / 2
  const mean = low + (high - low) * warmth
  return {
    id: label,
    label,
    values: Array.from({ length: 30 }, () => Math.round((mean + normal() * spread + (random() < 0.4 ? sunny * (1 - warmth) : 0)) * 10) / 10),
  }
})])) as Record<House, { id: string, label: string, values: number[] }[]>

const house = ref<House>('orangery')
const series = computed(() => highs[house.value])
const options = Object.entries(HOUSES).map(([value, { label }]) => ({ value, label }))
</script>

<template>
  <section class="mx-auto grid w-full max-w-163.5 gap-4 rounded-3xl bg-default p-3.25 tracking-[-0.07px] ring ring-default ring-inset sm:p-5.25">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="grid gap-0.5">
        <h3 class="text-[15px]/[16.5px] font-medium tracking-[-0.45px] text-highlighted">
          Greenhouse highs
        </h3>
        <p class="text-xs/[17.4px] text-muted">
          2026 · °C
        </p>
      </div>
      <DemoSegments v-model="house" label="Greenhouse" :options="options" />
    </div>
    <Ridgeline :series="series" :label="`Daily highs in the ${HOUSES[house].label} house by month`" unit="°" :domain="[0, 50]" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import DemoSegments from '../DemoSegments.vue'
import ChordDiagram from './ChordDiagram.vue'
import type { ChordCategory, ChordGroup } from './chord'

const CATEGORIES: ChordCategory[] = [
  { id: 'north', label: 'North side' },
  { id: 'south', label: 'South side' },
  { id: 'water', label: 'Waterfront' },
]
const DISTRICTS: ChordGroup[] = [
  { id: 'station', label: 'Station', category: 'north' },
  { id: 'market', label: 'Market', category: 'north' },
  { id: 'old-town', label: 'Old Town', category: 'north' },
  { id: 'zoo', label: 'Zoo', category: 'north' },
  { id: 'campus', label: 'Campus', category: 'south' },
  { id: 'park', label: 'Park', category: 'south' },
  { id: 'docks', label: 'Docks', category: 'water' },
]
/** Bikes from row to column */
const TRIPS: Record<string, number[][]> = {
  april: [
    [0, 62, 96, 14, 11, 18, 9],
    [54, 0, 121, 26, 34, 29, 16],
    [71, 88, 0, 74, 21, 12, 27],
    [10, 31, 97, 0, 8, 6, 5],
    [16, 58, 63, 12, 0, 71, 22],
    [22, 41, 17, 7, 44, 0, 12],
    [13, 24, 39, 6, 15, 10, 0],
  ],
  july: [
    [0, 51, 124, 9, 7, 13, 15],
    [66, 0, 168, 21, 28, 45, 24],
    [48, 76, 0, 131, 26, 16, 41],
    [7, 25, 118, 0, 12, 4, 9],
    [12, 73, 92, 18, 0, 97, 14],
    [15, 47, 13, 5, 68, 0, 21],
    [10, 38, 71, 7, 9, 19, 0],
  ],
}
const month = ref('july')
const label = computed(() => month.value === 'july' ? 'Trips, July 2026' : 'Trips, April 2026')
</script>

<template>
  <section class="mx-auto grid w-full max-w-163.5 gap-4.5 rounded-3xl bg-default px-4 py-4.5 tracking-[-0.07px] ring ring-default ring-inset sm:p-5.25">
    <div class="flex items-center justify-between gap-3">
      <div class="grid gap-0.5">
        <h3 class="text-sm/[15.4px] font-medium tracking-[-0.42px] text-highlighted">
          Shared bikes
        </h3>
        <p class="text-[13px]/[18.85px] text-muted">
          {{ label }}
        </p>
      </div>
      <DemoSegments v-model="month" label="Month" :options="[{ value: 'april', label: 'Apr' }, { value: 'july', label: 'Jul' }]" />
    </div>
    <ChordDiagram :groups="DISTRICTS" :matrix="TRIPS[month]!" :categories="CATEGORIES" :label="month === 'july' ? 'Bike trips between districts, July 2026' : 'Bike trips between districts, April 2026'" />
  </section>
</template>

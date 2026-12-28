<script setup lang="ts">
import { ref } from 'vue'
import TopographyPlacePickerA, { type PickerPlace } from './TopographyPlacePickerA.vue'

const hut = ref('lagazuoi')
const icon = 'i-lucide-tent-tree'
const facts = (km: number, time: string, beds: number) => [
  { icon: 'i-lucide-route', label: `${km} km` },
  { icon: 'i-lucide-clock', label: time },
  { icon: 'i-lucide-bed-single', label: `${beds} free` },
]
const places: PickerPlace[] = [
  { value: 'averau', name: 'Averau', x: 38, y: 47, height: 0.35, icon, summary: 'Terrace at the foot of the wall', facts: facts(6.2, '2 h 30', 4) },
  { value: 'lagazuoi', name: 'Lagazuoi', x: 64, y: 38, height: 1, icon, summary: 'Sunrise from the bunk room', facts: facts(9.8, '4 h 10', 2) },
  { value: 'scotoni', name: 'Scotoni', x: 84, y: 22, height: 0.15, icon, summary: 'By the lake, good kitchen', facts: facts(13.4, '5 h 15', 7) },
  { value: 'dibona', name: 'Dibona', x: 81, y: 74, height: 0.6, icon, summary: 'Quiet, below the Tofane', facts: facts(11.1, '4 h 45', 11) },
]
</script>

<template>
  <div class="mx-auto w-full max-w-4xl">
    <TopographyPlacePickerA
      v-model="hut"
      title="Where to tonight?"
      description="Huts with a free bed, within a day’s walk."
      :places="places"
      :start="{ name: 'You are here', x: 15, y: 80 }"
      action-label="Reserve a bed"
    />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import TopographyPlacePickerB, { type HeroPlace } from './TopographyPlacePickerB.vue'

const place = ref('dolomites')
const places: HeroPlace[] = [
  { value: 'dolomites', name: 'Dolomites', summary: 'Pale walls, warm huts and seven days on the Alta Via 1.' },
  { value: 'lofoten', name: 'Lofoten', summary: 'Ridges straight out of the sea, and light until midnight.' },
  { value: 'highlands', name: 'Highlands', summary: 'Empty glens, soft ground and a fire at the end of the day.' },
  { value: 'patagonia', name: 'Patagonia', summary: 'Wind, granite and glaciers on the W, from hut to hut.' },
]
</script>

<template>
  <div class="stage-bleed">
    <TopographyPlacePickerB v-model="place" eyebrow="Walking holidays" :places="places" action-label="See the routes" class="rounded-[var(--stage-radius,18px)] min-[641px]:min-h-160" />
  </div>
</template>

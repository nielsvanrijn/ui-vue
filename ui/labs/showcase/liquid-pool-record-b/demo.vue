<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import LiquidRecordB, { type RecordTrack } from './LiquidRecordB.vue'
import { lengthOf, render, type Score } from './music'

const SCORES: [string, Score][] = [
  ['Low water', [[-12, -5, 3, 7], [-16, -4, 3, 8], [-9, -2, 3, 10], [-14, -2, 5, 10], [-12, -5, 3, 7], [-16, -4, 0, 8], [-7, 0, 5, 8], [-12, -5, 0, 7]]],
  ['Oil on rain', [[-7, 0, 5, 9], [-10, -3, 5, 9], [-12, 0, 4, 7], [-14, -2, 2, 10], [-7, 0, 5, 9], [-10, 2, 5, 12]]],
  ['Harbour, no wind', [[-10, -3, 2, 5], [-14, -2, 2, 7], [-9, -2, 3, 7], [-12, 0, 3, 7], [-10, -3, 2, 5], [-14, -5, 2, 10], [-10, -3, 2, 9]]],
]

const made = new Map<string, string>()
const tracks: RecordTrack[] = SCORES.map(([title, score]) => ({
  title,
  length: lengthOf(score),
  src: async () => {
    if (!navigator.onLine) throw new Error('Offline')
    const url = made.get(title) ?? await render(score)
    made.set(title, url)
    return url
  },
}))

onBeforeUnmount(() => made.forEach(url => URL.revokeObjectURL(url)))
</script>

<template>
  <div class="mx-auto w-full max-w-80 sm:max-w-180">
    <LiquidRecordB title="Slow water" artist="Tilde Voss" note="side A" :tracks="tracks" />
  </div>
</template>

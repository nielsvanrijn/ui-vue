<script setup lang="ts">
import { h } from 'vue'
import SmartRecommendation from './SmartRecommendation.vue'
import type { Recommendation } from './SmartRecommendation.vue'

const options: Recommendation[] = [
  {
    id: 'incremental',
    label: 'Incremental sync',
    reason: ['Only 4% of rows changed since yesterday – switching to ', h('strong', 'Incremental sync'), ' saves about 40 minutes.'],
    signal: 3,
  },
  {
    id: 'full',
    label: 'Full refresh',
    reason: ['A ', h('strong', 'Full refresh'), ' rebuilds every table. Safest after schema changes, but takes about 50 minutes.'],
    signal: 1,
  },
  {
    id: 'skip',
    label: 'Skip tonight',
    reason: [h('strong', 'Skip tonight'), ' keeps yesterday\'s data. Fine if nobody needs fresh numbers tomorrow morning.'],
    signal: 0,
  },
]
</script>

<template>
  <div class="flex justify-center px-[clamp(0px,(100%-440px)/2,16px)] py-8">
    <SmartRecommendation :options="options" />
  </div>
</template>

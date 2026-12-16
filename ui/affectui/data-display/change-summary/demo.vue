<script setup lang="ts">
import ChangeSummary, { type MetricChange } from './ChangeSummary.vue'

const changes: MetricChange[] = [
  { label: 'Active users', change: 'Up 6.1% to 18.2K', tone: 'good' },
  { label: 'Activation', change: 'Climbed to 41%, up 3 pts', tone: 'good' },
  { label: 'Churn', change: 'Down to 2.1% from 2.6%', tone: 'good', direction: 'down' },
  { label: 'Support tickets', change: 'Up 14% to 312', tone: 'bad', direction: 'up' },
]
</script>

<template>
  <div class="mx-auto flex w-full max-w-[480px] justify-center py-8">
    <ChangeSummary period="This week" :changes="changes" />
  </div>
</template>

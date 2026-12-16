<script setup lang="ts">
import ProgressTracker, { type ProgressStep } from './ProgressTracker.vue'

const steps: ProgressStep[] = [
  { id: 'tools', label: 'Connect your tools' },
  { id: 'notifications', label: 'Turn on notifications' },
  { id: 'blockers', label: 'Catch up on blockers' },
  { id: 'priorities', label: 'Summarize priorities' },
  { id: 'project', label: 'Create a project', done: true },
]
</script>

<template>
  <div class="grid min-h-[480px] place-items-center py-8">
    <ProgressTracker class="[zoom:1.12]" :steps="steps" auto-play />
  </div>
</template>

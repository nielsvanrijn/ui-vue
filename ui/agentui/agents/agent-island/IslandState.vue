<script setup lang="ts">
import { computed } from 'vue'
import type { IslandStatus } from './AgentIsland.vue'

const props = defineProps<{
  status: IslandStatus
  /** 0 to 1 fills the ring; without it the ring spins */
  progress?: number
}>()

const RING = 2 * Math.PI * 6
const arc = computed(() => {
  const p = props.progress == null ? 0.25 : Math.min(1, Math.max(0, props.progress))
  return `${(p * RING).toFixed(3)} ${RING.toFixed(3)}`
})
</script>

<template>
  <svg
    v-if="status === 'done'"
    class="aisl-state"
    data-done
    viewBox="0 0 16 16"
    aria-hidden="true"
  >
    <circle cx="8" cy="8" r="8" fill="currentColor" fill-opacity="0.2" />
    <path class="aisl-tick" d="M5 8.3l2 2 4-4.3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" pathLength="1" />
  </svg>
  <svg v-else-if="status === 'paused'" class="aisl-state" data-paused viewBox="0 0 16 16" aria-hidden="true">
    <rect x="4.5" y="4" width="2.4" height="8" rx="0.8" fill="currentColor" />
    <rect x="9.1" y="4" width="2.4" height="8" rx="0.8" fill="currentColor" />
  </svg>
  <svg v-else-if="status === 'idle'" class="aisl-state" data-idle viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="2.2 2.5" />
  </svg>
  <svg v-else class="aisl-state" data-ring :data-spin="progress == null || undefined" viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-opacity="0.2" stroke-width="2" />
    <circle
      class="aisl-arc"
      cx="8"
      cy="8"
      r="6"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      :stroke-dasharray="arc"
      transform="rotate(-90 8 8)"
    />
  </svg>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  /** 0–1 of the steps done */
  value: number
  planning?: boolean
  paused?: boolean
  done?: boolean
}>()

// An outer ring with a pie inside, like a status mark: its colour follows how far it is
const tone = computed(() => {
  if (props.done) return 'var(--agt-c-done)'
  if (props.planning || props.paused) return 'var(--as-faint)'
  return props.value < 0.3 ? 'var(--agt-c-orange)' : props.value < 0.6 ? 'var(--agt-c-yellow)' : 'var(--agt-c-teal)'
})
const PIE = 2 * Math.PI * 1.75
</script>

<template>
  <svg class="agt-ring" viewBox="0 0 14 14" width="14" height="14" :style="{ color: tone }" aria-hidden="true">
    <circle cx="7" cy="7" r="5.75" fill="none" stroke="currentColor" stroke-width="1.5" :stroke-dasharray="planning ? '2 2.2' : undefined" />
    <circle
      v-if="!planning && value > 0"
      cx="7"
      cy="7"
      r="1.75"
      fill="none"
      stroke="currentColor"
      stroke-width="3.5"
      :stroke-dasharray="`${PIE * Math.min(1, value)} ${PIE}`"
      transform="rotate(-90 7 7)"
    />
  </svg>
</template>

<script setup lang="ts">
import TraceTick from './TraceTick.vue'
import { formatTick } from './trace'

defineProps<{ ticks: number[], running: boolean }>()
</script>

<template>
  <!-- Ticks, grid lines and the now line -->
  <div class="trwc-axis pointer-events-none absolute inset-y-0" aria-hidden="true">
    <TransitionGroup name="trwc-tick">
      <TraceTick v-for="t in ticks" :key="t" :time="t" class="trwc-tick" :data-zero="t === 0 || undefined">
        <span class="trwc-tick-label">{{ formatTick(t) }}</span>
      </TraceTick>
    </TransitionGroup>
    <TraceTick v-if="running" class="trwc-now" />
  </div>
</template>

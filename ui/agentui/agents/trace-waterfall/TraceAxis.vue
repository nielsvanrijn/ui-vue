<script setup lang="ts">
import { inject } from 'vue'
import { traceAxisKey } from './axis'
import { formatTick } from './trace'

defineProps<{ ticks: number[], running: boolean }>()

const { at, range } = inject(traceAxisKey)!
</script>

<template>
  <!-- Ticks, grid lines and the now line. The scale is a variable, so the group rests while it glides -->
  <div class="trwc-axis pointer-events-none absolute inset-y-0" aria-hidden="true" :style="{ '--trwc-range': range }">
    <TransitionGroup name="trwc-tick">
      <span v-for="t in ticks" :key="t" class="trwc-tick" :data-zero="t === 0 || undefined" :style="{ left: `calc(${t} / var(--trwc-range) * 100%)` }">
        <span class="trwc-tick-label">{{ formatTick(t) }}</span>
      </span>
    </TransitionGroup>
    <span v-if="running" class="trwc-now" :style="{ left: `${(at / range) * 100}%` }" />
  </div>
</template>

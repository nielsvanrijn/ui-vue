<script setup lang="ts">
import { computed } from 'vue'
import type { CoordinationStage } from './coordination'

const props = defineProps<{
  stage?: CoordinationStage
  /** 0–1: a progress ring in place of a stage */
  progress?: number
}>()
const part = computed(() => props.progress ?? { planned: 0, building: 0.31, review: 0.67, done: 0 }[props.stage ?? 'planned'])
</script>

<template>
  <svg class="acd-stage" :data-stage="progress === undefined ? stage : 'building'" width="13" height="13" viewBox="0 0 13 13" fill="none" aria-hidden="true">
    <template v-if="stage === 'done'">
      <circle cx="6.5" cy="6.5" r="6" class="acd-stage-disc" />
      <path d="M4.3 6.7 5.9 8.2 8.7 5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
    </template>
    <template v-else>
      <circle cx="6.5" cy="6.5" r="5.3" stroke="currentColor" stroke-width="1.4" />
      <circle v-if="progress !== undefined || part" cx="6.5" cy="6.5" r="1.6" pathLength="1" class="acd-stage-part" stroke="currentColor" stroke-width="3.2" :style="{ strokeDasharray: `${part} 1` }" transform="rotate(-90 6.5 6.5)" />
    </template>
  </svg>
</template>

<style>
.acd-stage { flex-shrink: 0; color: var(--as-faint); }
.acd-stage[data-stage="building"] { color: var(--as-file-doc); }
.acd-stage[data-stage="review"] { color: #a651f0; }
.acd-stage[data-stage="done"] { color: #1d9a55; }
.acd-stage-disc { fill: #5fc88a; fill-opacity: 0.3; }
.acd-stage-part { transition: stroke-dasharray 600ms cubic-bezier(0.32, 0.72, 0.24, 1); }
:where(.dark, [data-theme="dark"]) .acd-stage[data-stage="done"] { color: #7dcf9f; }
@media (prefers-reduced-motion: reduce) {
  .acd-stage-part { transition: none; }
}
</style>

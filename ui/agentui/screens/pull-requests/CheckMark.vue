<script setup lang="ts">
import { computed } from 'vue'
import { checkState, type PullRequest } from './pulls'

// A pie that fills while the checks run, then a tick or a cross
const props = defineProps<{ pr: PullRequest }>()
const state = computed(() => checkState(props.pr))
const part = computed(() => (props.pr.checks ? props.pr.checks.passed / Math.max(1, props.pr.checks.total) : 0))
</script>

<template>
  <svg v-if="state" viewBox="0 0 16 16" class="prs-check size-4 shrink-0" :data-state="state" aria-hidden="true">
    <circle cx="8" cy="8" :r="state === 'running' ? 7.25 : 8" class="prs-check-disc" />
    <circle v-if="state === 'running'" cx="8" cy="8" r="2.5" class="prs-check-pie" pathLength="100" :stroke-dasharray="`${part * 100} 100`" transform="rotate(-90 8 8)" />
    <path v-else-if="state === 'passing'" d="M5.2 8.3 7.2 10.2 10.9 6" class="prs-check-line" />
    <path v-else d="M5.9 5.9 10.1 10.1M10.1 5.9 5.9 10.1" class="prs-check-line" />
  </svg>
</template>

<style>
.prs-check { color: var(--prs-green); }
.prs-check[data-state="failing"] { color: var(--prs-red); }
.prs-check[data-state="running"] { color: var(--prs-blue); }
.prs-check-disc { fill: color-mix(in srgb, currentColor 18%, transparent); }
.prs-check[data-state="running"] .prs-check-disc { fill: none; stroke: color-mix(in srgb, currentColor 45%, transparent); stroke-width: 1; }
.prs-check-pie { fill: none; stroke: currentColor; stroke-width: 5; transition: stroke-dasharray 400ms var(--as-ease); }
.prs-check-line { fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; animation: prs-check-in 260ms var(--as-ease) backwards; transform-origin: 8px 8px; }
@keyframes prs-check-in { from { opacity: 0; transform: scale(0.5); } }
@media (prefers-reduced-motion: reduce) {
  .prs-check-line { animation: none; }
  .prs-check-pie { transition: none; }
}
</style>

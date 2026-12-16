<script lang="ts">
// 3×3 cells, 1 = lit; at rest the agent shows a small figure, at work every cell blinks
const AGENT = [0, 1, 0, 1, 1, 1, 1, 0, 1]
</script>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  /** All nine cells – the person's mark */
  full?: boolean
  /** All cells blink in turn, as while the agent works */
  twinkle?: boolean
  size?: number
}>(), { full: false, twinkle: false, size: 16 })

const cells = computed(() => (props.full || props.twinkle ? AGENT.map(() => 1) : AGENT))
</script>

<template>
  <span class="awbm relative block shrink-0" :style="{ width: `${size}px`, height: `${size}px` }" aria-hidden="true">
    <i
      v-for="(c, k) in cells"
      :key="k"
      class="awbm-cell"
      :class="twinkle && 'awbm-twinkle'"
      :style="{ left: `${12.5 + (k % 3) * 28.125}%`, top: `${12.5 + Math.floor(k / 3) * 28.125}%`, opacity: twinkle ? undefined : c, animationDelay: twinkle ? `${k * 120}ms` : undefined }"
    />
  </span>
</template>

<style>
.awbm-cell { position: absolute; width: 18.75%; height: 18.75%; border-radius: 0.75px; background: currentColor; }
.awbm-twinkle { animation: awbm-twinkle 1.2s ease-in-out infinite both; }
@keyframes awbm-twinkle { 50% { opacity: 0.2; } }
@media (prefers-reduced-motion: reduce) {
  .awbm-twinkle { animation: none; }
}
</style>

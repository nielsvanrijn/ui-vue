<script setup lang="ts">
export interface ShimmerTextProps {
  /** Seconds for one pass of the highlight */
  duration?: number
}

withDefaults(defineProps<ShimmerTextProps>(), { duration: 2 })
defineSlots<{ default?: () => unknown }>()
</script>

<template>
  <span class="shmt" :style="{ '--shmt-dur': `${duration}s` }"><slot /></span>
</template>

<style>
.shmt {
  --shmt-text: #a3a3a3;
  --shmt-glow: #fff;
  display: inline-block;
  color: var(--shmt-text);
  background-image: linear-gradient(90deg, var(--shmt-text) 0%, var(--shmt-text) 40%, var(--shmt-glow) 50%, var(--shmt-text) 60%, var(--shmt-text) 100%);
  background-size: 300% 100%;
  background-position: 100% 0;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: shmt-sweep var(--shmt-dur, 2s) linear infinite;
}
.dark .shmt {
  --shmt-text: #6e6e73;
  --shmt-glow: #f5f5f5;
}
@keyframes shmt-sweep {
  from { background-position: 100% 0; }
  to { background-position: 0% 0; }
}
@media (prefers-reduced-motion: reduce) {
  .shmt { animation: none; background-image: none; -webkit-text-fill-color: currentColor; }
}
</style>

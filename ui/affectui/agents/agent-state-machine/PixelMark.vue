<script setup lang="ts">
withDefaults(defineProps<{
  color?: string
  /** Cell size in px – the mark is a 3×3 grid of them */
  cell?: number
  gap?: number
  /** Box size in px */
  size?: number
  /** Cells fade in a diagonal wave while the agent works */
  twinkle?: boolean
}>(), { color: 'currentColor', cell: 3, gap: 1.5, size: 16 })
</script>

<template>
  <span
    class="smpx grid shrink-0 place-content-center"
    :class="twinkle && 'smpx-twinkle'"
    :style="{ gridTemplateColumns: `repeat(3, ${cell}px)`, gridTemplateRows: `repeat(3, ${cell}px)`, gap: `${gap}px`, width: `${size}px`, height: `${size}px` }"
    aria-hidden="true"
  >
    <i
      v-for="i in 9"
      :key="i"
      class="block rounded-[0.75px]"
      :style="{ background: color, animationDelay: `${(((i - 1) % 3) + Math.floor((i - 1) / 3)) * 120}ms` }"
    />
  </span>
</template>

<style>
.smpx-twinkle i { animation: smpx-twinkle 1.2s ease-in-out infinite both; }
@keyframes smpx-twinkle { 50% { opacity: 0.2; } }
@media (prefers-reduced-motion: reduce) {
  .smpx-twinkle i { animation: none; }
}
</style>

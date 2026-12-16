<script lang="ts">
// Nine cells, on or off: an explicit pattern ("101010101"), or one picked from a hash of the id
function cellsFor(seed: string, full: boolean, pattern?: string) {
  if (full) return Array.from({ length: 9 }, () => true)
  if (pattern && /^[01]{9}$/.test(pattern)) return [...pattern].map(c => c === '1')
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0
  const cells = Array.from({ length: 9 }, (_, i) => ((h >>> (i * 2)) & 3) !== 0)
  if (cells.filter(Boolean).length < 4) [0, 4, 8].forEach(i => (cells[i] = true))
  return cells
}
</script>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  /** Seed for the pattern */
  id: string
  /** Nine 0/1 cells, row by row – overrides the seed */
  pattern?: string
  /** All nine cells – the person's mark */
  full?: boolean
  color?: string
  /** Cells shimmer in a diagonal wave, as while the agent works */
  twinkle?: boolean
}>(), { full: false, color: 'currentColor', twinkle: false })

const cells = computed(() => cellsFor(props.id, props.full, props.pattern))
</script>

<template>
  <span class="pxm relative block size-4 shrink-0" :class="twinkle && 'pxm-twinkle'" aria-hidden="true">
    <template v-for="(on, i) in cells" :key="i">
      <i
        v-if="on"
        class="absolute size-[3px] rounded-[.75px]"
        :style="{
          left: `${2 + (i % 3) * 4.5}px`,
          top: `${2 + Math.floor(i / 3) * 4.5}px`,
          background: color,
          animationDelay: twinkle ? `${(Math.floor(i / 3) + (i % 3)) * 140}ms` : undefined,
        }"
      />
    </template>
  </span>
</template>

<style>
.pxm-twinkle i { animation: pxm-wave 1.4s ease-in-out infinite; }
@keyframes pxm-wave { 50% { opacity: .2; } }
@media (prefers-reduced-motion: reduce) {
  .pxm-twinkle i { animation: none; }
}
</style>

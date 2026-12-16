<script lang="ts">
/** An agent's own 3×3 pattern, mirrored left to right, from its id – never fewer than five squares */
export function markCells(id: string) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  for (let k = 0; k < 64; k++) {
    const bits = (h >> (k % 26)) & 63
    const cells = [0, 1, 2].flatMap((r) => {
      const a = (bits >> (r * 2)) & 1
      const b = (bits >> (r * 2 + 1)) & 1
      return [a, b, a]
    })
    if (cells.filter(Boolean).length >= 5) return cells
    h = (h * 1103515245 + 12345) >>> 0
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1]
}
</script>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  /** Seeds the pattern */
  id: string
  /** Squares twinkle in a diagonal wave */
  twinkle?: boolean
  /** Edge length in px */
  size?: number
}>(), { size: 12 })

const cells = computed(() => markCells(props.id || 'agent'))
</script>

<template>
  <span
    class="rctm inline-grid shrink-0"
    :data-twinkle="twinkle || undefined"
    :style="{ width: `${size}px`, height: `${size}px`, '--rctm-sq': `${size * 3 / 16}px`, '--rctm-gap': `${size * 3 / 32}px` }"
    aria-hidden="true"
  >
    <i v-for="(on, i) in cells" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: `${(Math.floor(i / 3) + (i % 3)) * 125}ms` }" />
  </span>
</template>

<style>
.rctm {
  grid-template-columns: repeat(3, var(--rctm-sq));
  grid-auto-rows: var(--rctm-sq);
  gap: var(--rctm-gap);
  place-content: center;
}
.rctm i {
  border-radius: 0.75px;
  background: currentColor;
  opacity: 0;
  transition: opacity 240ms ease;
}
.rctm i[data-on] { opacity: 1; }
/* While it works, every square joins the wave */
.rctm[data-twinkle] i { opacity: 1; animation: rctm-twinkle 1.2s ease-in-out infinite both; }
@keyframes rctm-twinkle {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}
@media (prefers-reduced-motion: reduce) {
  .rctm[data-twinkle] i { animation: none; }
  .rctm[data-twinkle] i:not([data-on]) { opacity: 0; }
}
</style>

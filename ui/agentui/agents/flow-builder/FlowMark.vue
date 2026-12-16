<script lang="ts">
const WAVE = [0, 125, 250, 125, 250, 375, 250, 375, 500]

/** An agent's own 3×3 pattern from its id, mirrored left to right, never fewer than five squares */
function pattern(id: string) {
  let h = 2166136261
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0
  for (let k = 0; k < 32; k++) {
    const bits = (h >>> k) & 63
    const cells = [0, 1, 2].flatMap((r) => {
      const a = (bits >> (r * 2)) & 1
      const b = (bits >> (r * 2 + 1)) & 1
      return [a, b, a]
    })
    if (cells.filter(Boolean).length >= 5) return cells
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1]
}
</script>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  id: string
  /** Row by row, '1' for a lit square */
  cells?: string
  /** Squares twinkle in a wave */
  working?: boolean
}>()

const cells = computed(() => (props.cells?.length === 9 ? [...props.cells].map(c => +(c === '1')) : pattern(props.id)))
</script>

<template>
  <span class="flb-mark" :data-working="working || undefined" aria-hidden="true">
    <i v-for="(on, i) in cells" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: `${WAVE[i]}ms` }" />
  </span>
</template>

<style>
.flb-mark { display: inline-grid; grid-template-columns: repeat(3, 3px); grid-auto-rows: 3px; gap: 1.5px; padding: 2px; color: var(--flb-agent); }
.flb-mark i { border-radius: 0.75px; background: currentColor; opacity: 0; }
.flb-mark i[data-on] { opacity: 1; }
/* While working every square lights up and a wave runs across them diagonally */
.flb-mark[data-working] i { opacity: 1; animation: flb-twinkle 1.2s ease-in-out infinite both; }
@keyframes flb-twinkle { 50% { opacity: 0.2; } }
@media (prefers-reduced-motion: reduce) {
  .flb-mark[data-working] i { animation: none; }
}
</style>

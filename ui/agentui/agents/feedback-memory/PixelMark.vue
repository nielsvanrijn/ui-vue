<script lang="ts">
// Twinkle order – a diagonal wave from the top left
const WAVE = [0, 140, 280, 140, 280, 420, 280, 420, 560]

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

const props = withDefaults(defineProps<{
  /** Seeds the pattern */
  id?: string
  color?: string
  /** All nine squares – used for people */
  full?: boolean
  /** Squares twinkle in a wave */
  working?: boolean
  /** Edge of one square in px */
  square?: number
  gap?: number
}>(), { id: 'agent', square: 3, gap: 1 })

const cells = computed(() => (props.full ? Array.from({ length: 9 }, () => 1) : pattern(props.id)))
</script>

<template>
  <span
    class="fbm-pix"
    :data-working="working || undefined"
    :style="{ '--fbm-sq': `${square}px`, '--fbm-gap': `${gap}px`, color }"
    aria-hidden="true"
  >
    <i v-for="(on, i) in cells" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: `${WAVE[i]}ms` }" />
  </span>
</template>

<style>
.fbm-pix {
  display: inline-grid;
  flex-shrink: 0;
  grid-template-columns: repeat(3, var(--fbm-sq));
  grid-auto-rows: var(--fbm-sq);
  gap: var(--fbm-gap);
}
.fbm-pix i { border-radius: 0.5px; background: currentColor; opacity: 0; transition: opacity 240ms ease; }
.fbm-pix i[data-on] { opacity: 1; }
.fbm-pix[data-working] i[data-on] { animation: fbm-twinkle 1.3s ease-in-out infinite both; }
@keyframes fbm-twinkle { 50% { opacity: 0.25; } }
@media (prefers-reduced-motion: reduce) {
  .fbm-pix[data-working] i[data-on] { animation: none; }
}
</style>

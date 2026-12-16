<script lang="ts">
// Twinkle order – a diagonal wave from the top left
const WAVE = [0, 120, 240, 120, 240, 360, 240, 360, 480]

/** An agent's own 3×3 pattern, mirrored left to right, from its id – never fewer than five squares */
function pattern(id: string) {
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
  /** Any CSS color; the primary color when left out */
  color?: string
  /** Squares twinkle in a wave */
  working?: boolean
  /** Edge length in px */
  size?: number
  /** All nine squares – used for people */
  full?: boolean
  /** Nine squares, row by row (1 on, 0 off) */
  pattern?: number[]
}>(), { size: 12 })

const cells = computed(() => (props.full ? Array.from({ length: 9 }, () => 1) : props.pattern?.length === 9 ? props.pattern : pattern(props.id || 'agent')))
</script>

<template>
  <span
    class="cpt-mark inline-grid shrink-0"
    :data-working="working || undefined"
    :style="{ '--cpt-sq': `${size / 4}px`, '--cpt-gap': `${size / 8}px`, color: color ?? 'var(--ui-primary)' }"
    aria-hidden="true"
  >
    <i v-for="(on, i) in cells" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: `${WAVE[i]}ms` }" />
  </span>
</template>

<style>
.cpt-mark {
  grid-template-columns: repeat(3, var(--cpt-sq));
  grid-auto-rows: var(--cpt-sq);
  gap: var(--cpt-gap);
}
.cpt-mark i {
  border-radius: calc(var(--cpt-sq) / 4);
  background: currentColor;
  opacity: 0;
  transition: opacity 240ms ease;
}
.cpt-mark i[data-on] { opacity: 1; }
.cpt-mark[data-working] i[data-on] { animation: cpt-pixel 1.2s ease-in-out infinite both; }
@keyframes cpt-pixel {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}
@media (prefers-reduced-motion: reduce) {
  .cpt-mark[data-working] i[data-on] { animation: none; }
}
</style>

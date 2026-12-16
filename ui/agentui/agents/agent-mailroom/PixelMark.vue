<script lang="ts">
// Twinkle order: a diagonal wave from the top left
const WAVE = [0, 120, 240, 120, 240, 360, 240, 360, 480]

// A 3×3 pattern, mirrored left to right, from the seed – five to eight squares, so it never reads as a person
export function pixelPattern(seed: string) {
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0
  for (let k = 0; k < 64; k++) {
    const bits = (h >> (k % 26)) & 63
    const cells = [0, 1, 2].flatMap((r) => {
      const a = (bits >> (r * 2)) & 1
      const b = (bits >> (r * 2 + 1)) & 1
      return [a, b, a]
    })
    const n = cells.filter(Boolean).length
    if (n >= 5 && n < 9) return cells
    h = (h * 1103515245 + 12345) >>> 0
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1]
}
</script>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  /** What the pattern is made from, e.g. an agent id */
  seed: string
  /** A fixed pattern instead: nine cells row by row, "#" on and "." off */
  pattern?: string
  /** Square colour – any CSS colour */
  color?: string
  /** All nine squares, for people */
  full?: boolean
  /** Edge length of the box in px */
  size?: number
  /** Edge length of one square in px */
  cell?: number
  /** Space between squares in px */
  gap?: number
  /** Twinkle in a diagonal wave */
  working?: boolean
}>(), { color: 'currentColor', full: false, size: 12, cell: 2.5, gap: 1, working: false })

const cells = computed(() => {
  if (props.full) return Array(9).fill(1)
  if (props.pattern?.length === 9) return [...props.pattern].map(c => (c === '#' ? 1 : 0))
  return pixelPattern(props.seed)
})
</script>

<template>
  <span
    class="amr-mark inline-grid shrink-0 place-content-center"
    :data-working="working || undefined"
    :style="{ width: `${size}px`, height: `${size}px`, gridTemplateColumns: `repeat(3, ${cell}px)`, gridAutoRows: `${cell}px`, gap: `${gap}px`, color }"
    aria-hidden="true"
  >
    <i
      v-for="(on, i) in cells"
      :key="i"
      :data-on="on ? '' : undefined"
      :style="{ animationDelay: `${WAVE[i]}ms` }"
    />
  </span>
</template>

<style>
.amr-mark i {
  background: currentColor;
  border-radius: 0.5px;
  opacity: 0;
  transition: opacity 240ms ease;
}
.amr-mark i[data-on] { opacity: 1; }
.amr-mark[data-working] i[data-on] { animation: amr-pixel 1.2s ease-in-out infinite; }
@keyframes amr-pixel {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}
@media (prefers-reduced-motion: reduce) {
  .amr-mark[data-working] i { animation: none; }
}
</style>

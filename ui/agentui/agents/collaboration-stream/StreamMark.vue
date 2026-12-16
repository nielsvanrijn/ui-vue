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
  /** Nine 0/1 cells, row by row; overrides the seed */
  pattern?: number[]
  /** Square colour – any CSS colour */
  color?: string
  /** All nine squares, for people */
  full?: boolean
  /** The 80% size used inline in chips and quotes */
  small?: boolean
  /** All squares twinkle in a diagonal wave */
  working?: boolean
}>(), { pattern: undefined, color: 'var(--ui-primary)', full: false, small: false, working: false })

const cells = computed(() => (props.full || props.working ? Array(9).fill(1) : props.pattern ?? pixelPattern(props.seed)))
</script>

<template>
  <span
    class="crsc-mark"
    :class="small && 'crsc-mark-sm'"
    :data-working="working || undefined"
    :style="{ color }"
    aria-hidden="true"
  >
    <i
      v-for="(on, i) in cells"
      :key="i"
      :data-on="on ? '' : undefined"
      :style="working ? { animationDelay: `${WAVE[i]}ms` } : undefined"
    />
  </span>
</template>

<style>
.crsc-mark {
  display: inline-grid;
  flex-shrink: 0;
  box-sizing: border-box;
  width: 16px;
  height: 16px;
  padding: 2px;
  grid-template-columns: repeat(3, 3px);
  grid-auto-rows: 3px;
  gap: 1.5px;
}
.crsc-mark-sm { transform: scale(0.8); margin: 0 -1px 0 -3.5px; }
.crsc-mark i {
  background: currentColor;
  border-radius: 0.75px;
  opacity: 0;
  transition: opacity 240ms ease;
}
.crsc-mark i[data-on] { opacity: 1; }
.crsc-mark[data-working] i[data-on] { animation: crsc-pixel 1.2s ease-in-out infinite both; }
@keyframes crsc-pixel {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.25; }
}
@media (prefers-reduced-motion: reduce) {
  .crsc-mark[data-working] i { animation: none; }
}
</style>

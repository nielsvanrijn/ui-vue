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
  /** Square colour – any CSS colour */
  color?: string
  /** All nine squares, for people */
  full?: boolean
  /** Edge length in px */
  size?: number
  /** Twinkle in a diagonal wave */
  working?: boolean
}>(), { color: 'var(--ui-primary)', full: false, size: 12, working: false })

// While working all nine squares twinkle
const cells = computed(() => (props.full || props.working ? Array(9).fill(1) : pixelPattern(props.seed)))
const gap = computed(() => props.size / 8)
const sq = computed(() => (props.size - gap.value * 2) / 3)
</script>

<template>
  <span
    class="csmc-mark inline-grid shrink-0"
    :data-working="working || undefined"
    :style="{ gridTemplateColumns: `repeat(3, ${sq}px)`, gridAutoRows: `${sq}px`, gap: `${gap}px`, color }"
    aria-hidden="true"
  >
    <i
      v-for="(on, i) in cells"
      :key="i"
      :data-on="on ? '' : undefined"
      :style="{ animationDelay: `${WAVE[i]}ms`, width: `${sq}px`, height: `${sq}px`, borderRadius: `${sq / 4}px` }"
    />
  </span>
</template>

<style>
.csmc-mark i {
  display: block;
  background: currentColor;
  opacity: 0;
  transition: opacity 240ms ease;
}
.csmc-mark i[data-on] { opacity: 1; }
.csmc-mark[data-working] i { background: color-mix(in srgb, currentColor 85%, transparent); }
.csmc-mark[data-working] i[data-on] { animation: csmc-pixel 1.2s ease-in-out infinite both; }
@keyframes csmc-pixel {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.25; }
}
@media (prefers-reduced-motion: reduce) {
  .csmc-mark[data-working] i { animation: none; }
}
</style>

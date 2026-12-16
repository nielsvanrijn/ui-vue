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
  /** All nine squares twinkle in a wave */
  working?: boolean
  /** Edge length of the box in px; the squares sit centred in it */
  size?: number
  /** Edge length of one square in px */
  cell?: number
  /** Space between squares in px */
  gap?: number
  /** All nine squares – used for people */
  full?: boolean
  /** Nine 0/1 values that replace the pattern from the id */
  pattern?: number[]
}>(), { size: 16, cell: 3, gap: 1.5 })

const cells = computed(() => {
  if (props.full) return Array.from({ length: 9 }, () => 1)
  if (props.pattern?.length === 9) return props.pattern
  return pattern(props.id || 'agent')
})
</script>

<template>
  <span
    class="hs-mark inline-grid shrink-0 place-content-center"
    :data-working="working || undefined"
    :style="{ 'width': `${size}px`, 'height': `${size}px`, '--hs-sq': `${cell}px`, '--hs-gap': `${gap}px`, 'color': color ?? 'var(--ui-primary)' }"
    aria-hidden="true"
  >
    <i v-for="(on, i) in cells" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: `${WAVE[i]}ms` }" />
  </span>
</template>

<style>
.hs-mark {
  grid-template-columns: repeat(3, var(--hs-sq));
  grid-auto-rows: var(--hs-sq);
  gap: var(--hs-gap);
}
.hs-mark i {
  border-radius: 0.75px;
  background: currentColor;
  opacity: 0;
}
.hs-mark i[data-on] { opacity: 1; }
.hs-mark[data-working] i { animation: hs-pixel 1.2s ease-in-out infinite both; }
@keyframes hs-pixel {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}
@media (prefers-reduced-motion: reduce) {
  .hs-mark[data-working] i { animation: none; opacity: 1; }
}
</style>

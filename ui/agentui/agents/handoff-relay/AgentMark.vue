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
  /** Nine 0/1 digits, row by row – overrides the pattern from `id` */
  pattern?: string
}>(), { size: 12 })

const cells = computed(() => {
  if (props.full) return Array.from({ length: 9 }, () => 1)
  if (props.pattern && /^[01]{9}$/.test(props.pattern)) return [...props.pattern].map(Number)
  return pattern(props.id || 'agent')
})
// Squares and gaps snap to half pixels; the grid sits centred in its box
const half = (n: number) => Math.round(n * 2) / 2
const sq = computed(() => half(props.size * 0.2))
const gap = computed(() => half(props.size * 0.09))
</script>

<template>
  <span
    class="hr-mark inline-grid shrink-0 place-content-center"
    :data-working="working || undefined"
    :style="{ width: `${size}px`, height: `${size}px`, '--hr-sq': `${sq}px`, '--hr-gap': `${gap}px`, color: color ?? 'var(--ui-primary)' }"
    aria-hidden="true"
  >
    <i v-for="(on, i) in cells" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: `${WAVE[i]}ms` }" />
  </span>
</template>

<style>
.hr-mark {
  grid-template-columns: repeat(3, var(--hr-sq));
  grid-auto-rows: var(--hr-sq);
  gap: var(--hr-gap);
}
.hr-mark i {
  background: currentColor;
  border-radius: 0.75px;
  opacity: 0;
  transition: opacity 240ms ease;
}
.hr-mark i[data-on] { opacity: 1; }
.hr-mark[data-working] i[data-on] { animation: hr-pixel 1.2s ease-in-out infinite both; }
@keyframes hr-pixel {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}
@media (prefers-reduced-motion: reduce) {
  .hr-mark[data-working] i[data-on] { animation: none; }
}
</style>

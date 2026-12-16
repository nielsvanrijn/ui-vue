<script lang="ts">
export const PALETTE = ['#3b82f6', '#8b5cf6', '#14b8a6', '#ec4899', '#f97316', '#22c55e', '#0ea5e9', '#eab308']

function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** A stable color from the palette for an id */
export function colorFor(id: string) {
  return PALETTE[hash(id) % PALETTE.length]!
}

// A 3×3 identicon, mirrored left to right, with at least four cells on
function cellsFor(id: string) {
  const h = hash(`${id}:mark`)
  const cells: boolean[] = []
  for (let r = 0; r < 3; r++) {
    const a = !!(h >> (r * 2) & 1)
    const b = !!(h >> (r * 2 + 1) & 1)
    cells.push(a, b, a)
  }
  // Too sparse reads as noise: fill mirrored pairs in a fixed order until there are five
  for (const [a, b] of [[4, 4], [3, 5], [1, 1], [6, 8], [0, 2], [7, 7]] as const) {
    if (cells.filter(Boolean).length >= 5) break
    cells[a] = cells[b] = true
  }
  return cells
}
</script>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  id: string
  color?: string
  /** Indices (0–8, row by row) of the cells to light – an identicon from the id when left out */
  cells?: number[]
  /** Every cell on – how a person is drawn */
  full?: boolean
  /** Every cell lit, fading in a wave while the agent works */
  twinkle?: boolean
  size?: number
}>(), { size: 16 })

const on = computed(() => {
  if (props.full || props.twinkle) return Array.from({ length: 9 }, () => true)
  if (props.cells) return Array.from({ length: 9 }, (_, i) => props.cells!.includes(i))
  return cellsFor(props.id)
})
</script>

<template>
  <svg
    class="rmpx shrink-0"
    :class="twinkle && 'rmpx-twinkle'"
    :width="size"
    :height="size"
    viewBox="0 0 16 16"
    aria-hidden="true"
    :style="{ color: color ?? colorFor(id) }"
  >
    <template v-for="(lit, i) in on" :key="i">
      <rect
        v-if="lit"
        :x="2 + (i % 3) * 4.5"
        :y="2 + Math.floor(i / 3) * 4.5"
        width="3"
        height="3"
        rx="0.75"
        fill="currentColor"
        :style="twinkle ? { animationDelay: `${(i % 3 + Math.floor(i / 3)) * 120}ms` } : undefined"
      />
    </template>
  </svg>
</template>

<style>
.rmpx-twinkle rect { animation: rmpx-twinkle 1.2s ease-in-out infinite; }
@keyframes rmpx-twinkle { 50% { opacity: 0.2; } }
@media (prefers-reduced-motion: reduce) {
  .rmpx-twinkle rect { animation: none; }
}
</style>

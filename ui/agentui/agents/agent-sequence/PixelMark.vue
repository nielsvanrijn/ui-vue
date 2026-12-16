<script lang="ts">
function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

// A 3×3 identicon, mirrored left to right, with at least five cells on
function cellsFor(id: string) {
  const h = hash(`${id}:mark`)
  const cells: boolean[] = []
  for (let r = 0; r < 3; r++) {
    const a = !!(h >> (r * 2) & 1)
    const b = !!(h >> (r * 2 + 1) & 1)
    cells.push(a, b, a)
  }
  for (const [a, b] of [[4, 4], [3, 5], [1, 1], [6, 8], [0, 2], [7, 7]] as const) {
    if (cells.filter(Boolean).length >= 5) break
    cells[a] = cells[b] = true
  }
  return cells
}
</script>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  id: string
  color: string
  /** Nine cells row by row, "1" on – derived from the id when left out */
  mark?: string
  /** Every cell on – how a person is drawn */
  full?: boolean
  /** All cells light up in a diagonal wave while the agent works */
  twinkle?: boolean
}>()

const cells = computed(() => {
  if (props.full) return Array.from({ length: 9 }, () => true)
  if (props.mark && /^[01]{9}$/.test(props.mark)) return [...props.mark].map(c => c === '1')
  return cellsFor(props.id)
})
</script>

<template>
  <span class="sqpx grid size-4 shrink-0 grid-cols-[repeat(3,3px)] content-start gap-[1.5px] p-0.5" :class="twinkle && 'sqpx-twinkle'" aria-hidden="true">
    <i
      v-for="(on, i) in cells"
      :key="i"
      class="size-[3px] rounded-[0.75px]"
      :style="{ background: color, opacity: on || twinkle ? undefined : 0, animationDelay: `${((i % 3) + Math.floor(i / 3)) * 120}ms` }"
    />
  </span>
</template>

<style>
.sqpx-twinkle i { animation: sqpx-twinkle 1.2s ease-in-out infinite; }
@keyframes sqpx-twinkle { 50% { opacity: 0.25; } }
@media (prefers-reduced-motion: reduce) {
  .sqpx-twinkle i { animation: none; }
}
</style>

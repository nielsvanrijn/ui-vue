<script lang="ts">
/** A 3×3 pattern seeded by the id, mirrored left to right – never fewer than five cells */
export function markCells(id: string) {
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

const props = defineProps<{
  id: string
  color: string
  /** Row by row, 1 = on; seeded by the id when left out */
  mark?: number[]
  /** Every cell on – how a person is drawn */
  full?: boolean
  /** Every cell on, twinkling in a diagonal wave */
  busy?: boolean
}>()

const cells = computed(() => (props.full || props.busy ? Array.from({ length: 9 }, () => 1) : props.mark ?? markCells(props.id)))
</script>

<template>
  <span class="grid size-4 shrink-0 grid-cols-[repeat(3,3px)] content-center justify-center gap-[1.5px]" :data-busy="busy || undefined" aria-hidden="true">
    <i
      v-for="(on, i) in cells"
      :key="i"
      class="tnf-px size-[3px] rounded-[0.5px]"
      :style="{ background: color, opacity: on ? 1 : 0, animationDelay: `${(Math.floor(i / 3) + (i % 3)) * 120}ms` }"
    />
  </span>
</template>

<style>
.tnf-px { transition: background-color 0.3s ease; }
[data-busy] > .tnf-px { animation: tnf-twinkle 1.2s ease-in-out infinite both; }
@keyframes tnf-twinkle { 50% { opacity: 0.2; } }
@media (prefers-reduced-motion: reduce) {
  [data-busy] > .tnf-px { animation: none; }
}
</style>

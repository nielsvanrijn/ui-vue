<script lang="ts">
function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

// A mirrored 3×3 pattern from the id, never fewer than five cells
export function markCells(id: string) {
  const h = hash(id)
  const cells: boolean[] = []
  for (let r = 0; r < 3; r++) {
    const side = !!((h >> (r * 2)) & 1)
    const mid = !!((h >> (r * 2 + 1)) & 1)
    cells.push(side, mid, side)
  }
  for (const [a, b] of [[4, 4], [1, 1], [6, 8], [0, 2], [7, 7], [3, 5]] as const) {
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
  /** Every cell on – how a person is drawn */
  full?: boolean
}>()

const cells = computed(() => (props.full ? Array.from({ length: 9 }, () => true) : markCells(props.id)))
</script>

<template>
  <span class="grid size-4 shrink-0 grid-cols-[repeat(3,3px)] content-center justify-center gap-[1.5px]" aria-hidden="true">
    <i
      v-for="(on, i) in cells"
      :key="i"
      class="tnf-px size-[3px] rounded-[0.5px]"
      :style="{ background: color, opacity: on ? 1 : 0, transitionDelay: `${i * 45}ms` }"
    />
  </span>
</template>

<style>
.tnf-px { transition: background-color 0.3s ease; }
</style>

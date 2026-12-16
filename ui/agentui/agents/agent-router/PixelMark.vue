<script lang="ts">
function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

// A 3×3 identicon, mirrored left to right, with at least five cells on
export function markFor(id: string) {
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
  return cells.map(c => (c ? '1' : '0')).join('')
}
</script>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  id: string
  color: string
  /** Nine 0/1 characters, row by row */
  mark?: string
  /** Every cell lights up in a wave while it works */
  busy?: boolean
}>()

const cells = computed(() => (props.mark ?? markFor(props.id)).padEnd(9, '0').split('').map(c => c === '1'))
</script>

<template>
  <span class="rtpx grid size-4 shrink-0 grid-cols-[repeat(3,3px)] content-center justify-center gap-[1.5px]" :class="busy && 'rtpx-busy'" aria-hidden="true">
    <i
      v-for="(on, i) in cells"
      :key="i"
      class="block size-[3px] rounded-[0.75px] transition-opacity duration-300"
      :style="{ background: `color-mix(in srgb, ${color} 85%, transparent)`, opacity: busy || on ? undefined : 0, '--rtpx-d': (i % 3) + Math.floor(i / 3) }"
    />
  </span>
</template>

<style>
.rtpx-busy i { animation: rtpx-wave 1.4s ease-in-out infinite; animation-delay: calc(var(--rtpx-d) * -0.16s); }
@keyframes rtpx-wave { 0%, 100% { opacity: 1; } 50% { opacity: 0.2; } }
@media (prefers-reduced-motion: reduce) {
  .rtpx-busy i { animation: none; }
}
</style>

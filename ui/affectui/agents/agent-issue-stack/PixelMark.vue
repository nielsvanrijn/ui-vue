<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  /** Stable id – the pattern comes from it unless `pattern` is given */
  id: string
  color?: string
  /** Nine 0/1 cells, row by row, e.g. '000101111' */
  pattern?: string
  /** Lit cells pulse in a diagonal wave; unlit cells stay faintly visible */
  working?: boolean
}>()

// The quiet palette agents get when they bring no color of their own
const PALETTE = ['#a651f0', '#4d8dff', '#22a55b', '#f28a2e', '#e84855', '#13b3a0']

function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

// A 3×3 mark, mirrored left to right, never empty
const cells = computed(() => {
  let on: boolean[]
  if (props.pattern && /^[01]{9}$/.test(props.pattern)) {
    on = [...props.pattern].map(c => c === '1')
  }
  else {
    const h = hash(props.id)
    on = []
    for (let r = 0; r < 3; r++) {
      const a = !!(h >> (r * 2) & 1)
      const b = !!(h >> (r * 2 + 1) & 1)
      on.push(a, b, a)
    }
    if (on.filter(Boolean).length < 3) on[4] = on[0] = on[8] = true
  }
  return on.map((v, i) => ({ on: v, delay: (Math.floor(i / 3) + (i % 3)) * 120 }))
})
const tint = computed(() => props.color ?? PALETTE[hash(props.id) % PALETTE.length])
</script>

<template>
  <span
    class="pxm grid size-4 shrink-0 grid-cols-[repeat(3,3px)] place-content-center gap-[1.5px]"
    :class="working && 'pxm--working'"
    aria-hidden="true"
    :style="{ '--pxm-tint': `color-mix(in srgb, ${tint} ${working ? 85 : 90}%, transparent)` }"
  >
    <i
      v-for="(cell, i) in cells"
      :key="i"
      class="pxm-cell size-[3px] rounded-[0.75px]"
      :class="cell.on && 'pxm-on'"
      :style="cell.on ? { animationDelay: `${cell.delay}ms` } : undefined"
    />
  </span>
</template>

<style>
.pxm-cell {
  background: var(--pxm-tint);
  opacity: 0;
}
.pxm-cell.pxm-on {
  opacity: 1;
}
.pxm--working .pxm-cell {
  opacity: 0.16;
}
.pxm--working .pxm-on {
  opacity: 1;
  animation: pxm-pulse 1.2s linear infinite;
}
@keyframes pxm-pulse {
  50% { opacity: 0.2; }
}
@media (prefers-reduced-motion: reduce) {
  .pxm--working .pxm-on { animation: none; }
}
</style>

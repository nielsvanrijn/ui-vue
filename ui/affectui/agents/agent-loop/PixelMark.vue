<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  /** Stable id – the pattern comes from it */
  id: string
  color?: string
  /** All cells breathe in a diagonal wave */
  working?: boolean
  size?: number
}>(), { size: 14 })

const PALETTE = ['#a651f0', '#3fb873', '#f28a2e', '#0190fe', '#ee3e9e', '#14a3b8']

function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

// A 3×3 mark, mirrored left to right, never nearly empty
const cells = computed(() => {
  const h = hash(props.id)
  const on: boolean[] = []
  for (let r = 0; r < 3; r++) {
    const a = !!(h >> (r * 2) & 1)
    const b = !!(h >> (r * 2 + 1) & 1)
    on.push(a, b, a)
  }
  if (on.filter(Boolean).length < 3) on[4] = on[0] = on[8] = true
  return on.map((v, i) => ({ on: v, d: Math.floor(i / 3) + (i % 3) }))
})
const tint = computed(() => props.color ?? PALETTE[hash(props.id) % PALETTE.length])
</script>

<template>
  <span
    class="pxm grid shrink-0 place-content-center"
    :class="working && 'pxm--working'"
    :style="{ width: `${size}px`, height: `${size}px`, color: tint }"
    aria-hidden="true"
  >
    <span class="grid grid-cols-[repeat(3,3px)] gap-px">
      <i
        v-for="(cell, i) in cells"
        :key="i"
        class="block size-[3px] rounded-[0.75px] bg-current"
        :style="{ opacity: working || cell.on ? undefined : 0, animationDelay: `${cell.d * 120}ms` }"
      />
    </span>
  </span>
</template>

<style>
.pxm--working i {
  animation: pxm-breathe 1.2s ease-in-out infinite;
}
@keyframes pxm-breathe {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}
@media (prefers-reduced-motion: reduce) {
  .pxm--working i { animation: none; }
}
</style>

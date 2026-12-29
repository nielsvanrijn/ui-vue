<script setup lang="ts">
import { computed } from 'vue'
import SignalTip from './SignalTip.vue'
import { tone, usePoint } from './signals'
import type { BlocksView, Tip } from './signals'

const props = defineProps<{ view: BlocksView }>()
const COLS = 40
const ROWS = 9
const CELLS = COLS * ROWS

const parts = computed(() => {
  const used = props.view.parts.map((p, i) => ({ label: p.label, share: Math.max(0, p.share), color: tone(p.color, i), free: false }))
  const left = Math.max(0, 100 - used.reduce((sum, p) => sum + p.share, 0))
  return left > 0.05 ? [...used, { label: props.view.rest ?? 'Free', share: left, color: 'var(--aobc-idle)', free: true }] : used
})
// Column by column from the left
const cells = computed(() => {
  const total = Math.max(100, parts.value.reduce((sum, p) => sum + p.share, 0))
  const ends: number[] = []
  parts.value.reduce((sum, p, i) => (ends[i] = sum + p.share), 0)
  return Array.from({ length: CELLS }, (_, i) => {
    const at = ((i + 0.5) / CELLS) * total
    const part = ends.findIndex(end => at < end)
    return part < 0 ? parts.value.length - 1 : part
  })
})

const { at, on } = usePoint()
const active = computed(() => {
  if (!at.value) return null
  const col = Math.min(COLS - 1, Math.max(0, Math.floor((at.value.x / at.value.width) * COLS)))
  const row = Math.min(ROWS - 1, Math.max(0, Math.floor(((at.value.y - 2) / 72.3) * ROWS)))
  return cells.value[col * ROWS + row] ?? null
})
const tip = computed<Tip | null>(() => (at.value && active.value != null
  ? {
      x: at.value.x,
      width: at.value.width,
      rows: parts.value.map((p, i) => ({ label: p.label, value: `${Math.round(p.share)}%`, color: p.color, strong: i === active.value })),
    }
  : null))
</script>

<template>
  <div class="absolute inset-0" v-on="on">
    <div class="aobc-blocks">
      <i
        v-for="(part, i) in cells"
        :key="i"
        :class="[!parts[part]!.free && 'aobc-fill', active != null && active !== part && 'opacity-35']"
        :style="{ background: parts[part]!.color, animationDelay: `${100 + Math.floor(i / ROWS) * 10}ms` }"
      />
    </div>
    <SignalTip :tip="tip" />
  </div>
</template>

<style>
.aobc-blocks { position: absolute; inset: 2px 0 auto; display: grid; grid-auto-flow: column; grid-template-rows: repeat(9, 1fr); grid-auto-columns: 1fr; gap: 2px; height: 72.3px; }
.aobc-blocks i { border-radius: 1.5px; transition: opacity 0.16s ease; }
.aobc-fill { animation: aobc-fill 0.2s ease backwards; }
@keyframes aobc-fill { from { background: var(--aobc-idle); } }
</style>

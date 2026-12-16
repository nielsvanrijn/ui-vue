<script lang="ts">
// Twinkle order – a diagonal wave from the top left
const WAVE = [0, 100, 200, 100, 200, 300, 200, 300, 400]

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

const props = defineProps<{
  /** Seeds the pattern */
  id: string
  color: string
  /** Squares twinkle in a wave */
  working?: boolean
}>()

const cells = computed(() => pattern(props.id || 'agent'))
</script>

<template>
  <span class="smp-mark" :data-working="working || undefined" :style="{ color }" aria-hidden="true">
    <i v-for="(on, i) in cells" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: `${WAVE[i]}ms` }" />
  </span>
</template>

<style>
.smp-mark {
  display: inline-grid;
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  padding: 2px;
  grid-template-columns: repeat(3, 3px);
  grid-auto-rows: 3px;
  gap: 1.5px;
}
.smp-mark i {
  background: currentColor;
  border-radius: 0.75px;
  opacity: 0;
  transition: opacity 240ms ease;
}
.smp-mark i[data-on] { opacity: 1; }
.smp-mark[data-working] i { opacity: 1; animation: smp-twinkle 1.2s ease-in-out infinite both; }
@keyframes smp-twinkle {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}
@media (prefers-reduced-motion: reduce) {
  .smp-mark[data-working] i { opacity: 1; animation: none; }
}
</style>

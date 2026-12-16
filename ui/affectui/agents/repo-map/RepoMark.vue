<script lang="ts">
// Twinkle order – a diagonal wave from the top left
const WAVE = [0, 160, 320, 160, 320, 480, 320, 480, 640]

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
  id: string
  color?: string
  /** All nine squares twinkle in a wave */
  working?: boolean
  /** Edge of the box in px */
  size?: number
}>(), { size: 16 })

const cells = computed(() => pattern(props.id || 'agent'))
</script>

<template>
  <span
    class="rpm-mark inline-grid shrink-0 place-content-center"
    :data-working="working || undefined"
    :style="{ width: `${size}px`, height: `${size}px`, '--rpm-sq': `${size * 0.1875}px`, '--rpm-gap': `${size * 0.09}px`, color }"
    aria-hidden="true"
  >
    <i v-for="(on, i) in cells" :key="i" :data-on="on || working ? '' : undefined" :style="{ animationDelay: `${WAVE[i]}ms` }" />
  </span>
</template>

<style>
.rpm-mark {
  grid-template-columns: repeat(3, var(--rpm-sq));
  grid-auto-rows: var(--rpm-sq);
  gap: var(--rpm-gap);
}
.rpm-mark i {
  background: currentColor;
  border-radius: 0.75px;
  opacity: 0;
  transition: opacity 240ms ease;
}
.rpm-mark i[data-on] { opacity: 1; }
.rpm-mark[data-working] i { animation: rpm-twinkle 1.2s ease-in-out infinite both; }
@keyframes rpm-twinkle {
  0%, 100% { opacity: 0.2; }
  50% { opacity: 0.8; }
}
@media (prefers-reduced-motion: reduce) {
  .rpm-mark[data-working] i { animation: none; opacity: 0.6; }
}
</style>

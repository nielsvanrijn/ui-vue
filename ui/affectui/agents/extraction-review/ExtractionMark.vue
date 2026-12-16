<script lang="ts">
const WAVE = [0, 120, 240, 120, 240, 360, 240, 360, 480]

/** A 3×3 pattern, mirrored left to right, seeded by the model id – never fewer than five squares */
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

const props = withDefaults(defineProps<{ id: string, working?: boolean, size?: number }>(), { size: 12 })
const cells = computed(() => pattern(props.id || 'model'))
</script>

<template>
  <span
    class="erv-mark inline-grid shrink-0 text-blue-500 dark:text-blue-400"
    :data-working="working || undefined"
    :style="{ '--erv-sq': `${size / 4}px`, '--erv-gap': `${size / 8}px` }"
    aria-hidden="true"
  >
    <i v-for="(on, i) in cells" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: `${WAVE[i]}ms` }" />
  </span>
</template>

<style>
.erv-mark {
  grid-template-columns: repeat(3, var(--erv-sq));
  grid-auto-rows: var(--erv-sq);
  gap: var(--erv-gap);
}
.erv-mark i { border-radius: calc(var(--erv-sq) / 4); background: currentColor; opacity: 0.18; transition: opacity 240ms ease; }
.erv-mark i[data-on] { opacity: 1; }
.erv-mark[data-working] i[data-on] { animation: erv-pixel 1.2s ease-in-out infinite both; }
@keyframes erv-pixel { 0%, 100% { opacity: 1; } 50% { opacity: 0.2; } }
@media (prefers-reduced-motion: reduce) {
  .erv-mark[data-working] i[data-on] { animation: none; }
}
</style>

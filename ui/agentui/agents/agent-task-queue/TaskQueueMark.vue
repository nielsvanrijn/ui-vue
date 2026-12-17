<script lang="ts">
// Twinkle order – a diagonal wave from the top left
const WAVE = [0, 120, 240, 120, 240, 360, 240, 360, 480]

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
  /** Any CSS color; the queue's blue when left out */
  color?: string
  /** Squares twinkle in a wave */
  working?: boolean
}>()

const cells = computed(() => pattern(props.id || 'agent'))
</script>

<template>
  <span
    class="atq-mark"
    :data-working="working || undefined"
    :style="color ? { color } : undefined"
    aria-hidden="true"
  >
    <i v-for="(on, i) in cells" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: `${WAVE[i]}ms` }" />
  </span>
</template>

<style>
.atq-mark {
  display: grid;
  flex-shrink: 0;
  place-content: center;
  grid-template-columns: repeat(3, 3px);
  grid-auto-rows: 3px;
  gap: 1.5px;
  width: 16px;
  height: 16px;
  color: var(--atq-mark);
}
.atq-mark i {
  border-radius: 0.75px;
  background: currentColor;
  opacity: 0;
  transition: opacity 240ms ease;
}
.atq-mark i[data-on] { opacity: 1; }
.atq-mark[data-working] i { animation: atq-pixel 1.2s ease-in-out infinite both; }
.atq-mark[data-working] i:not([data-on]) { animation: none; opacity: 0.16; }
@keyframes atq-pixel {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}
@media (prefers-reduced-motion: reduce) {
  .atq-mark[data-working] i { animation: none; }
}
</style>

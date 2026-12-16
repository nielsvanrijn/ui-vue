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

const props = withDefaults(defineProps<{
  /** Seeds the pattern */
  id: string
  /** Any CSS color; the primary color when left out */
  color?: string
  /** Squares twinkle in a wave */
  working?: boolean
  /** Edge length in px */
  size?: number
  /** All nine squares – used for people */
  full?: boolean
}>(), { size: 12 })

const cells = computed(() => (props.full ? Array.from({ length: 9 }, () => 1) : pattern(props.id || 'agent')))
</script>

<template>
  <span
    class="ack-mark inline-grid shrink-0"
    :data-working="working || undefined"
    :style="{ '--ack-sq': `${size / 4}px`, '--ack-gap': `${size / 8}px`, color: color ?? 'var(--ui-primary)' }"
    aria-hidden="true"
  >
    <i v-for="(on, i) in cells" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: `${WAVE[i]}ms` }" />
  </span>
</template>

<style>
.ack-mark {
  grid-template-columns: repeat(3, var(--ack-sq));
  grid-auto-rows: var(--ack-sq);
  gap: var(--ack-gap);
}
.ack-mark i {
  border-radius: calc(var(--ack-sq) / 4);
  background: currentColor;
  opacity: 0;
  transition: opacity 240ms ease;
}
.ack-mark i[data-on] { opacity: 1; }
.ack-mark[data-working] i { animation: ack-pixel 1.2s ease-in-out infinite both; }
.ack-mark[data-working] i:not([data-on]) { opacity: 0.16; }
@keyframes ack-pixel {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}
@media (prefers-reduced-motion: reduce) {
  .ack-mark[data-working] i { animation: none; }
  .ack-mark[data-working] i:not([data-on]) { opacity: 0; }
}
</style>

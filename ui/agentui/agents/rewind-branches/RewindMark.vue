<script setup lang="ts">
import { computed } from 'vue'
import { pattern } from './rewind'

const props = withDefaults(defineProps<{
  /** Seeds the pattern */
  id: string
  /** Any CSS color */
  color?: string
  /** Squares twinkle in a wave */
  working?: boolean
  /** Edge length in px */
  size?: number
}>(), { size: 14 })

// Twinkle order – a diagonal wave from the top left
const WAVE = [0, 120, 240, 120, 240, 360, 240, 360, 480]
const cells = computed(() => pattern(props.id || 'agent'))
</script>

<template>
  <span
    class="rwb-mark inline-grid shrink-0"
    :data-working="working || undefined"
    :style="{ '--rwb-sq': `${(size * 3) / 14}px`, 'width': `${size}px`, 'height': `${size}px`, 'color': color }"
    aria-hidden="true"
  >
    <i v-for="(on, i) in cells" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: `${WAVE[i]}ms` }" />
  </span>
</template>

<style>
.rwb-mark {
  grid-template-columns: repeat(3, var(--rwb-sq));
  grid-auto-rows: var(--rwb-sq);
  gap: 1.5px;
  place-content: center;
}
.rwb-mark i {
  border-radius: 0.75px;
  background: currentColor;
  opacity: 0;
}
.rwb-mark i[data-on] { opacity: 1; }
.rwb-mark[data-working] i[data-on] { animation: rwb-pixel 1.2s ease-in-out infinite both; }
@keyframes rwb-pixel {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.25; }
}
@media (prefers-reduced-motion: reduce) {
  .rwb-mark[data-working] i[data-on] { animation: none; }
}
</style>

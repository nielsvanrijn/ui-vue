<script lang="ts">
const WAVE = [0, 120, 240, 120, 240, 360, 240, 360, 480]

/** A 3×3 pattern from the id, mirrored left to right – never fewer than five squares */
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

const props = defineProps<{ id: string, color?: string, working?: boolean }>()
const cells = computed(() => pattern(props.id || 'agent'))
</script>

<template>
  <span class="vsn-mark grid size-4 shrink-0 place-content-center" :data-working="working || undefined" :style="color ? { '--vsn-voice': color } : undefined" aria-hidden="true">
    <i v-for="(on, i) in cells" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: `${WAVE[i]}ms` }" />
  </span>
</template>

<style>
.vsn-mark {
  grid-template-columns: repeat(3, 3px);
  grid-auto-rows: 3px;
  gap: 1.5px;
}
.vsn-mark i {
  border-radius: 0.75px;
  background: color-mix(in srgb, var(--vsn-voice, #0060e2) var(--vsn-mark-alpha, 78%), transparent);
  opacity: 0;
  transition: opacity 240ms;
}
.vsn-mark i[data-on] { opacity: 1; }
.vsn-mark[data-working] i[data-on] { animation: vsn-pixel 1.2s ease-in-out infinite both; }
@keyframes vsn-pixel { 50% { opacity: 0.2; } }
@media (prefers-reduced-motion: reduce) {
  .vsn-mark[data-working] i[data-on] { animation: none; }
}
</style>

<script lang="ts">
/** A 3×3 pattern, mirrored left to right, from a seed – never fewer than four squares */
function pattern(seed: string) {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0
  for (let k = 0; k < 32; k++) {
    const cells = [0, 1, 2].flatMap((r) => {
      const a = (h >> (r * 2)) & 1
      const b = (h >> (r * 2 + 1)) & 1
      return [a, b, a]
    })
    if (cells.filter(Boolean).length >= 4) return cells
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0
  }
  return [1, 0, 1, 1, 1, 1, 0, 1, 0]
}
</script>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ seed: string, color: string, working?: boolean }>()
const cells = computed(() => pattern(props.seed))
</script>

<template>
  <span class="prh-mark" :data-working="working || undefined" :style="{ color }" aria-hidden="true">
    <i v-for="(on, i) in cells" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: `${(Math.floor(i / 3) + (i % 3)) * 120}ms` }" />
  </span>
</template>

<style>
.prh-mark {
  display: inline-grid;
  grid-template-columns: repeat(3, 3px);
  grid-auto-rows: 3px;
  gap: 1.5px;
  place-content: center;
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}
.prh-mark i { border-radius: 0.75px; background: currentColor; opacity: 0; }
.prh-mark i[data-on] { opacity: 1; }
.prh-mark[data-working] i[data-on] { animation: prh-twinkle 1.2s ease-in-out infinite both; }
@keyframes prh-twinkle { 0%, 100% { opacity: 1; } 50% { opacity: 0.25; } }
@media (prefers-reduced-motion: reduce) {
  .prh-mark[data-working] i { animation: none; }
}
</style>

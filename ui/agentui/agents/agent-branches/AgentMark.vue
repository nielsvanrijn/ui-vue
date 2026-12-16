<script lang="ts">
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
  /** The pattern row by row as nine 0/1 characters – overrides the id */
  mark?: string
  /** Any CSS color; the primary color when left out */
  color?: string
  /** All squares twinkle in a diagonal wave */
  working?: boolean
  /** Edge length in px */
  size?: number
}>(), { size: 14 })

const cells = computed(() => {
  if (props.mark && /^[01]{9}$/.test(props.mark)) return [...props.mark].map(Number)
  return pattern(props.id || 'agent')
})
</script>

<template>
  <span
    class="abr-mark inline-grid shrink-0"
    :data-working="working || undefined"
    :style="{ '--abr-u': `${size / 14}px`, color: color ?? 'var(--ui-primary)' }"
    aria-hidden="true"
  >
    <i v-for="(on, i) in cells" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: `${(Math.floor(i / 3) + (i % 3)) * 120}ms` }" />
  </span>
</template>

<style>
.abr-mark {
  box-sizing: border-box;
  width: calc(var(--abr-u) * 14);
  height: calc(var(--abr-u) * 14);
  padding: var(--abr-u);
  grid-template-columns: repeat(3, calc(var(--abr-u) * 3));
  grid-auto-rows: calc(var(--abr-u) * 3);
  gap: calc(var(--abr-u) * 1.5);
}
.abr-mark i {
  border-radius: calc(var(--abr-u) * 0.75);
  background: currentColor;
  opacity: 0;
  transition: opacity 240ms ease;
}
.abr-mark i[data-on] { opacity: 1; }
.abr-mark[data-working] i { animation: abr-pixel 1.2s ease-in-out infinite both; }
@keyframes abr-pixel {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}
@media (prefers-reduced-motion: reduce) {
  .abr-mark[data-working] i { animation: none; }
  .abr-mark[data-working] i:not([data-on]) { opacity: 0; }
}
</style>

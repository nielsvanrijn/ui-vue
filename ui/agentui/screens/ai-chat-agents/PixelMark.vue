<script setup lang="ts">
// A 3 × 3 dot mark: the assistant's (all dots) or a sub-agent's pattern in its colour; it twinkles while busy
withDefaults(defineProps<{
  /** Nine 0/1 values, row by row */
  dots?: number[]
  color?: string
  busy?: boolean
  /** px of one dot */
  size?: number
}>(), {
  dots: () => [1, 1, 1, 1, 1, 1, 1, 1, 1],
  color: 'rgba(77, 141, 255, 0.85)',
  busy: false,
  size: 3,
})
</script>

<template>
  <span class="aqm-mark" :data-busy="busy || undefined" :style="{ '--aqm-dot': `${size}px`, '--aqm-color': color }" aria-hidden="true">
    <i v-for="(on, i) in dots" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: `${((i % 3) + Math.floor(i / 3)) * 120}ms` }" />
  </span>
</template>

<style>
.aqm-mark {
  display: grid;
  grid-template-columns: repeat(3, var(--aqm-dot));
  gap: calc(var(--aqm-dot) / 2);
  justify-content: center;
}
.aqm-mark i {
  width: var(--aqm-dot);
  height: var(--aqm-dot);
  border-radius: calc(var(--aqm-dot) / 4);
  background: var(--aqm-color);
  opacity: 0;
}
.aqm-mark i[data-on] {
  opacity: 1;
}
.aqm-mark[data-busy] i[data-on] {
  animation: aqm-twinkle 1.2s ease-in-out infinite both;
}
@keyframes aqm-twinkle {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}
@media (prefers-reduced-motion: reduce) {
  .aqm-mark[data-busy] i[data-on] {
    animation: none;
  }
}
</style>

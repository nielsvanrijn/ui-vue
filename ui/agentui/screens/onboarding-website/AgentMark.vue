<script setup lang="ts">
withDefaults(defineProps<{
  /** All nine dots in the text colour: the person asking in the test chat */
  full?: boolean
  /** The pattern's gaps lit instead, while the assistant has no name yet */
  invert?: boolean
  /** All nine dots pulse in a diagonal wave, while the assistant has nothing to say yet */
  thinking?: boolean
}>(), { full: false, invert: false, thinking: false })

const PATTERN = [1, 0, 1, 1, 1, 1, 0, 1, 0]
</script>

<template>
  <span class="obm-mark" :data-full="full || undefined" :data-thinking="thinking || undefined" aria-hidden="true">
    <i
      v-for="(on, i) in PATTERN"
      :key="i"
      :data-on="full || thinking || (invert ? !on : on) ? '' : undefined"
      :style="thinking ? { animationDelay: `${(Math.floor(i / 3) + (i % 3)) * 120}ms` } : undefined"
    />
  </span>
</template>

<style>
.obm-mark {
  --obm-dot: rgba(0, 96, 226, 0.78);
  display: grid;
  flex: none;
  grid-template-columns: repeat(3, 3px);
  gap: 1.5px;
  place-content: center;
  width: 16px;
  height: 16px;
}
:where(.dark, [data-theme="dark"]) .obm-mark {
  --obm-dot: rgba(77, 141, 255, 0.85);
}
.obm-mark[data-full] {
  --obm-dot: var(--ob-ink, currentColor);
}
.obm-mark i {
  width: 3px;
  height: 3px;
  border-radius: 0.75px;
  background: var(--obm-dot);
  opacity: 0;
  transition: opacity 0.24s;
}
.obm-mark i[data-on] {
  opacity: 1;
}
.obm-mark[data-thinking] i {
  animation: obm-pixel 1.2s ease-in-out infinite;
}
@keyframes obm-pixel {
  50% { opacity: 0.2; }
}
@media (prefers-reduced-motion: reduce) {
  .obm-mark[data-thinking] i { animation: none; }
}
</style>

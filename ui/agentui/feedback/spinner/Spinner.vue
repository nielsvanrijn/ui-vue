<script setup lang="ts">
export interface SpinnerProps {
  /** Width and height in px */
  size?: number
  /** Announced to screen readers as a status – leave it out when text next to it already says what happens */
  label?: string
}

withDefaults(defineProps<SpinnerProps>(), { size: 14 })
</script>

<template>
  <svg
    class="spn"
    viewBox="0 0 16 16"
    :width="size"
    :height="size"
    :role="label ? 'status' : undefined"
    :aria-label="label || undefined"
    :aria-hidden="label ? undefined : 'true'"
  >
    <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-opacity="0.18" stroke-width="1.8" />
    <path d="M8 2a6 6 0 0 1 6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
  </svg>
</template>

<style>
/* One turn every --spn-speed – override it on .spn */
.spn {
  --spn-speed: 800ms;
  display: inline-block;
  flex: none;
  vertical-align: middle;
  animation: spn-turn var(--spn-speed) linear infinite;
}
/* transform, not rotate: browsers only hand an svg's transform to the compositor */
@keyframes spn-turn { to { transform: rotate(360deg); } }

/* Reduced motion: it still turns – it is the only sign that work goes on – but slowly */
@media (prefers-reduced-motion: reduce) {
  .spn { --spn-speed: 2400ms; }
}
</style>

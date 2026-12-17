<script setup lang="ts">
export interface SkeletonLoadingProps {
  /** What loads, for screen readers – "Loading runs" */
  label?: string
}

withDefaults(defineProps<SkeletonLoadingProps>(), { label: 'Loading' })
defineSlots<{ default?: () => unknown }>()
</script>

<!-- Wraps the skeletons of one area: role="status" with aria-busy, fading in after 150ms. Give it the real layout's class -->
<template>
  <div class="sklc-loading" role="status" aria-busy="true" :aria-label="label">
    <slot />
  </div>
</template>

<style>
/* A load under 150ms never shows the skeletons at all */
.sklc-loading { --sklc-delay: 150ms; animation: sklc-in 300ms ease var(--sklc-delay) backwards; }
@keyframes sklc-in { from { opacity: 0; } }
</style>

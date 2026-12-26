<script setup lang="ts">
import { computed, useId } from 'vue'

export interface LoadingIndicatorProps {
  /** A ring with a moving arc, an arc alone, or a ring of fading dots */
  type?: 'line-simple' | 'line-spinner' | 'dot-circle'
  /** sm 32px · md 48px · lg 56px · xl 64px */
  size?: 'sm' | 'md' | 'lg' | 'xl'
  /** Text below the indicator */
  label?: string
}

const props = withDefaults(defineProps<LoadingIndicatorProps>(), {
  type: 'line-simple',
  size: 'sm',
})
defineSlots<{ default?: () => unknown }>()

const styles = {
  sm: { root: 'gap-4', label: 'text-sm font-medium', spinner: 'size-8' },
  md: { root: 'gap-4', label: 'text-sm font-medium', spinner: 'size-12' },
  lg: { root: 'gap-4', label: 'text-lg font-medium', spinner: 'size-14' },
  xl: { root: 'gap-5', label: 'text-lg font-medium', spinner: 'size-16' },
}
const style = computed(() => styles[props.size])
const id = useId()
</script>

<template>
  <div role="status" class="flex flex-col items-center justify-center" :class="style.root">
    <svg v-if="type === 'line-spinner'" class="animate-spin" :class="style.spinner" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle class="stroke-primary" cx="16" cy="16" r="14" fill="none" stroke-width="4" stroke-dashoffset="40" stroke-dasharray="100" stroke-linecap="round" />
    </svg>
    <svg v-else-if="type === 'dot-circle'" class="animate-spin text-primary" :class="style.spinner" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <path
        d="M34 18C34 15.8989 33.5861 13.8183 32.7821 11.8771C31.978 9.93586 30.7994 8.17203 29.3137 6.68629C27.828 5.20055 26.0641 4.022 24.1229 3.21793C22.1817 2.41385 20.1011 2 18 2C15.8988 2 13.8183 2.41385 11.8771 3.21793C9.93585 4.022 8.17203 5.20055 6.68629 6.68629C5.20055 8.17203 4.022 9.93586 3.21793 11.8771C2.41385 13.8183 2 15.8989 2 18"
        :stroke="`url(#${id}-a)`" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="0.1 8"
      />
      <path
        d="M3.21793 24.1229C4.022 26.0641 5.20055 27.828 6.68629 29.3137C8.17203 30.7994 9.93585 31.978 11.8771 32.7821C13.8183 33.5861 15.8988 34 18 34C20.1011 34 22.1817 33.5861 24.1229 32.7821C26.0641 31.978 27.828 30.7994 29.3137 29.3137C30.7994 27.828 31.978 26.0641 32.7821 24.1229"
        :stroke="`url(#${id}-b)`" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="0.1 8"
      />
      <defs>
        <linearGradient :id="`${id}-a`" x1="34" y1="18" x2="2" y2="18" gradientUnits="userSpaceOnUse">
          <stop stop-color="currentColor" />
          <stop offset="1" stop-color="currentColor" stop-opacity="0.5" />
        </linearGradient>
        <linearGradient :id="`${id}-b`" x1="33" y1="23.5" x2="3" y2="24" gradientUnits="userSpaceOnUse">
          <stop stop-opacity="0" stop-color="currentColor" />
          <stop offset="1" stop-color="currentColor" stop-opacity="0.48" />
        </linearGradient>
      </defs>
    </svg>
    <svg v-else class="animate-spin" :class="style.spinner" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle class="text-(--ui-bg-elevated)" cx="16" cy="16" r="14" stroke="currentColor" stroke-width="4" />
      <circle class="stroke-primary" cx="16" cy="16" r="14" fill="none" stroke-width="4" stroke-dashoffset="75" stroke-dasharray="100" stroke-linecap="round" />
    </svg>
    <span v-if="label || $slots.default" class="text-toned" :class="style.label"><slot>{{ label }}</slot></span>
    <span v-else class="sr-only">Loading</span>
  </div>
</template>

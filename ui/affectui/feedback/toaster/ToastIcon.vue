<script setup lang="ts">
import type { ToastType } from './toast'

defineProps<{ type: ToastType }>()

// r = 6.5 in a 17px box
const C = 40.84
</script>

<template>
  <svg class="tst-ic" :data-type="type" viewBox="0 0 17 17" width="17" height="17" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <g class="tst-ic-spin">
      <circle class="tst-ic-ring" cx="8.5" cy="8.5" r="6.5" :stroke-dasharray="type === 'loading' ? `10 ${C}` : `${C} ${C}`" />
    </g>
    <path v-if="type === 'success'" class="tst-ic-mark" d="M5.9 8.7 7.7 10.5 11.1 6.9" pathLength="1" />
    <path v-else-if="type === 'error'" class="tst-ic-mark" d="M6.6 6.6 10.4 10.4M10.4 6.6 6.6 10.4" pathLength="1" />
    <path v-else-if="type === 'info'" class="tst-ic-mark" d="M8.5 11.2V8.1M8.5 5.7v.01" pathLength="1" />
  </svg>
</template>

<script setup lang="ts">
import type { ToastType } from './toast'

defineProps<{ type: ToastType }>()
</script>

<template>
  <svg class="tst-ic" :data-type="type" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <g class="tst-ic-spin">
      <circle class="tst-ic-ring" cx="12" cy="12" r="9.25" pathLength="1" :stroke-dasharray="type === 'loading' ? '0.28 0.72' : '1 0'" />
    </g>
    <path v-if="type === 'success'" class="tst-ic-mark" d="M8.4 12.3 10.95 14.7 15.75 9.45" pathLength="1" />
    <path v-else-if="type === 'error'" class="tst-ic-mark" d="M9.2 9.2 14.8 14.8M14.8 9.2 9.2 14.8" pathLength="1" />
    <path v-else-if="type === 'info'" class="tst-ic-mark" d="M12 16.2V11.4M12 7.8v.01" pathLength="1" />
  </svg>
</template>

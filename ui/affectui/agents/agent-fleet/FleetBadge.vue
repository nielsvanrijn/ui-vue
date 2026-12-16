<script setup lang="ts">
import { STATUS_LABEL, type FleetStatus } from './fleet'

defineProps<{ status: FleetStatus }>()
</script>

<template>
  <span class="agf-badge inline-flex h-[18px] shrink-0 items-center gap-1 rounded-[4px] pr-1.5 pl-1 text-[11px] leading-4 font-medium whitespace-nowrap" :data-tone="status">
    <svg v-if="status === 'running'" class="agf-spin size-3" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-opacity="0.25" stroke-width="2.5" />
      <path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
    </svg>
    <svg v-else-if="status === 'done'" class="size-3" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="m5 14 3.5 3.5L19 6.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
    <svg v-else-if="status === 'waiting'" class="size-3" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2" />
      <path d="M12 7.5V12l2.5 2.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
    <svg v-else-if="status === 'failed'" class="size-3" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M10.3 4.2c.8-1.4 2.6-1.4 3.4 0l7.6 13.1c.8 1.4-.2 3.2-1.8 3.2H4.5c-1.6 0-2.6-1.8-1.8-3.2Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
      <path d="M12 9.5v4" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      <circle cx="12" cy="16.8" r="1.1" fill="currentColor" />
    </svg>
    <svg v-else-if="status === 'stopped'" class="size-3" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" />
    </svg>
    <svg v-else class="size-3" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="3.5" fill="currentColor" />
    </svg>
    {{ STATUS_LABEL[status] }}
  </span>
</template>

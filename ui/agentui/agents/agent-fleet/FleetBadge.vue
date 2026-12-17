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
    <UIcon v-else-if="status === 'done'" name="i-hugeicons-tick-02" class="size-3" />
    <UIcon v-else-if="status === 'waiting'" name="i-hugeicons-clock-01" class="size-3" />
    <UIcon v-else-if="status === 'failed'" name="i-hugeicons-alert-02" class="size-3" />
    <svg v-else-if="status === 'stopped'" class="size-3" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" />
    </svg>
    <svg v-else class="size-3" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="3.5" fill="currentColor" />
    </svg>
    {{ STATUS_LABEL[status] }}
  </span>
</template>

<script setup lang="ts">
import { STATUS_LABEL } from '../../agents/agent-fleet/fleet'
import type { MissionStatus } from './mission'

defineProps<{ status: MissionStatus }>()
</script>

<template>
  <span class="mcf-badge" :data-tone="status">
    <svg v-if="status === 'running'" class="mcf-spin size-2.5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-opacity="0.25" stroke-width="3" />
      <path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
    </svg>
    <UIcon v-else-if="status === 'done'" name="i-hugeicons-tick-02" class="size-2.5" />
    <UIcon v-else-if="status === 'waiting'" name="i-hugeicons-clock-01" class="size-2.5" />
    <UIcon v-else-if="status === 'failed'" name="i-hugeicons-alert-02" class="size-2.5" />
    {{ STATUS_LABEL[status] }}
  </span>
</template>

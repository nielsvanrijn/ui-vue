<script setup lang="ts">
import Spinner from '../../feedback/spinner/Spinner.vue'
import { STATUS_ICON, STATUS_LABEL, type AoStatus } from './orchestration'

withDefaults(defineProps<{
  status: AoStatus
  /** Only the icon, e.g. in the trace's name column */
  bare?: boolean
}>(), { bare: false })
</script>

<template>
  <span v-if="bare" class="ao-state" :data-status="status" :title="STATUS_LABEL[status]">
    <Spinner v-if="status === 'running'" :size="14" />
    <UIcon v-else :name="STATUS_ICON[status]" class="size-3.5" />
    <span class="sr-only">{{ STATUS_LABEL[status] }}</span>
  </span>
  <span v-else class="ao-chip" :data-status="status">
    <Spinner v-if="status === 'running'" class="ao-chip__icon" :size="11" />
    <UIcon v-else :name="STATUS_ICON[status]" class="ao-chip__icon" />
    {{ STATUS_LABEL[status] }}
  </span>
</template>

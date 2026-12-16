<script setup lang="ts">
import { initials, type ApprovalGate } from './gates'

defineProps<{ gate: Pick<ApprovalGate, 'agent' | 'avatar' | 'icon'> }>()
</script>

<template>
  <span class="gate-raised grid size-5 shrink-0 place-items-center overflow-hidden rounded-[5px]" aria-hidden="true">
    <img v-if="gate.avatar" :src="gate.avatar" alt="" class="size-full object-cover">
    <UIcon v-else-if="gate.icon" :name="gate.icon" class="size-3" />
    <span v-else class="text-[9px] leading-[9px] font-semibold text-(--g-muted)">{{ initials(gate.agent) }}</span>
  </span>
</template>

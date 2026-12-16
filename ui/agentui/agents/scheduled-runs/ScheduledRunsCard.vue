<script setup lang="ts">
import type { ScheduledTask } from './scheduled-runs'

defineProps<{
  task: ScheduledTask
  /** The share shown in the corner – a piece's own usage in a session */
  usage: number
  part?: number
  parts?: number
  note?: string
}>()

defineSlots<{
  logo?: (props: { task: ScheduledTask }) => unknown
}>()
</script>

<template>
  <span class="flex min-w-0 items-center gap-1.5">
    <span class="srn-tile grid size-[18px] shrink-0 place-items-center rounded-[5px]" aria-hidden="true">
      <slot name="logo" :task="task">
        <UIcon v-if="task.logo" :name="task.logo" class="size-3" :style="task.logoColor ? { color: task.logoColor } : undefined" />
        <span v-else class="srn-muted text-[9px] font-medium">{{ (task.agent ?? task.title).charAt(0) }}</span>
      </slot>
    </span>
    <span class="srn-title min-w-0 flex-1 truncate text-[11.5px] leading-[15px] font-medium" :title="task.title">{{ task.title }}</span>
    <span v-if="parts && parts > 1" class="srn-muted shrink-0 text-[10.5px] leading-[15px] tabular-nums">{{ part }}/{{ parts }}</span>
  </span>
  <span class="srn-muted mt-[3px] block truncate pl-6 text-[10.5px] leading-[14px] tabular-nums" :title="task.detail">
    {{ [task.agent, task.detail].filter(Boolean).join(' · ') }}
  </span>
  <span class="srn-muted mt-[3px] flex items-center gap-2.5 pl-6 text-[10.5px] leading-4">
    <span v-if="note" class="srn-note min-w-0 truncate">{{ note }}</span>
    <template v-else>
      <span v-for="(s, i) in task.stats ?? []" :key="i" class="flex shrink-0 items-center gap-[3px] tabular-nums" :aria-label="`${s.value} ${s.label}`">
        <UIcon :name="s.icon" class="size-3" aria-hidden="true" />{{ s.value }}
      </span>
    </template>
    <span class="srn-pct ml-auto shrink-0 rounded px-[5px] text-[10px] leading-[15px] tabular-nums">{{ Number.isFinite(usage) ? `${Math.round(usage)}%` : '–' }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { DropdownMenuItem } from '@nuxt/ui'
import type { PermissionLevel } from './permissions'

const props = defineProps<{
  /** "mixed" for a group whose rules differ */
  level: PermissionLevel | 'mixed'
  /** Accessible name: the action or group */
  name: string
  labels: Record<PermissionLevel | 'mixed', string>
  /** A red line: On its own is left out */
  locked?: boolean
}>()
const emit = defineEmits<{ pick: [level: PermissionLevel] }>()

const items = computed<DropdownMenuItem[][]>(() => {
  const levels: PermissionLevel[] = props.locked ? ['ask', 'never'] : ['allow', 'ask', 'never']
  const main: DropdownMenuItem[] = levels.map(l => ({
    label: props.labels[l],
    type: 'checkbox' as const,
    checked: props.level === l,
    onSelect: () => emit('pick', l),
  }))
  return props.locked ? [main, [{ type: 'label', label: 'A red line never runs on its own' }]] : [main]
})
</script>

<template>
  <UDropdownMenu :items="items" :content="{ align: 'end' }" :ui="{ content: 'as-vars min-w-40' }">
    <button
      type="button"
      class="apm-choice flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[12.5px]"
      :data-level="level"
      :aria-label="`${name}: ${labels[level]}`"
    >
      <span v-if="level !== 'never'" class="apm-dot size-[7px] shrink-0 rounded-full" :data-level="level" aria-hidden="true" />
      <UIcon v-else name="i-hugeicons-unavailable" class="size-3 shrink-0" />
      <span>{{ labels[level] }}</span>
      <UIcon name="i-hugeicons-arrow-down-01" class="size-3 shrink-0 opacity-70" />
    </button>
  </UDropdownMenu>
</template>

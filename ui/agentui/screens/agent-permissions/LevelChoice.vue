<script setup lang="ts">
import { computed } from 'vue'
import DropdownMenu from '../../navigation/dropdown-menu/DropdownMenu.vue'
import type { DropdownMenuItem } from '../../navigation/dropdown-menu/menu'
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

const ICON: Record<PermissionLevel, string> = {
  allow: 'i-hugeicons-checkmark-circle-02',
  ask: 'i-hugeicons-message-question',
  never: 'i-hugeicons-cancel-01',
}
const NOTE: Record<PermissionLevel, string> = {
  allow: 'Does it without asking – you see it in the activity',
  ask: 'Waits for your OK in the Inbox',
  never: 'Won\'t do it, and tells you it can\'t',
}

const items = computed<DropdownMenuItem[]>(() => {
  const levels: PermissionLevel[] = props.locked ? ['ask', 'never'] : ['allow', 'ask', 'never']
  return levels.map(l => ({
    label: props.labels[l],
    description: NOTE[l],
    icon: ICON[l],
    checked: props.level === l,
    onSelect: () => emit('pick', l),
  }))
})
</script>

<template>
  <DropdownMenu
    :items="items"
    align="end"
    :width="locked ? undefined : 320"
    :title="locked ? 'A red line – it can\'t do this on its own' : undefined"
    :aria-label="name"
    click-focus="item"
  >
    <template #trigger="{ triggerProps }">
      <button
        type="button"
        class="apm-choice flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[12.5px]"
        :data-level="level"
        v-bind="triggerProps"
        :aria-label="`${name}: ${labels[level]}`"
      >
        <span v-if="level !== 'never'" class="apm-dot size-[7px] shrink-0 rounded-full" :data-level="level" aria-hidden="true" />
        <UIcon v-else name="i-hugeicons-unavailable" class="size-3 shrink-0" />
        <span>{{ labels[level] }}</span>
        <UIcon name="i-hugeicons-arrow-down-01" class="size-3 shrink-0 opacity-70" />
      </button>
    </template>
  </DropdownMenu>
</template>

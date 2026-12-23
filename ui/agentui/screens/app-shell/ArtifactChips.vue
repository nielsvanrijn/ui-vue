<script setup lang="ts">
import { FILE_ICON, fileKind } from './shell'

withDefaults(defineProps<{
  names: string[]
  /** md: 28px chips with 12.5px text; sm: 26px with 12px, as in a task's files */
  size?: 'md' | 'sm'
}>(), {
  size: 'md',
})

const emit = defineEmits<{
  open: [name: string]
}>()
</script>

<!-- Artifacts as soft file chips with a glyph by type, e.g. a task's or a message's files -->
<template>
  <div class="flex flex-wrap gap-1.5">
    <button
      v-for="name in names"
      :key="name"
      type="button"
      class="inline-flex max-w-full items-center gap-1.5 bg-(--as-chip) text-(--as-ink) hover:bg-(--as-chip-hover) focus-visible:outline-2 focus-visible:outline-(--as-focus)"
      :class="size === 'sm' ? 'h-[26px] rounded-md pr-[9px] pl-[7px] text-xs' : 'h-7 rounded-lg px-2 text-[12.5px]'"
      @click="emit('open', name)"
    >
      <UIcon :name="FILE_ICON[fileKind(name)]" class="shrink-0" :class="size === 'sm' ? 'size-3' : 'size-3.5'" :style="{ color: `var(--as-file-${fileKind(name)}, var(--as-muted))` }" />
      <span class="truncate">{{ name }}</span>
    </button>
  </div>
</template>

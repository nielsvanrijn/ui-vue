<script setup lang="ts">
import { FILE_ICON, fileKind } from './shell'

defineProps<{
  names: string[]
}>()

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
      class="inline-flex h-7 max-w-full items-center gap-1.5 rounded-lg bg-(--as-chip) px-2 text-[12.5px] text-(--as-ink) hover:bg-(--as-chip-hover) focus-visible:outline-2 focus-visible:outline-(--as-focus)"
      @click="emit('open', name)"
    >
      <UIcon :name="FILE_ICON[fileKind(name)]" class="size-3.5 shrink-0" :style="{ color: `var(--as-file-${fileKind(name)}, var(--as-muted))` }" />
      <span class="truncate">{{ name }}</span>
    </button>
  </div>
</template>

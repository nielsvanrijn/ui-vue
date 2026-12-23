<script setup lang="ts">
import { ref } from 'vue'
import { DEFAULT_TOOLS, type WorkspaceSource, type WorkspaceTool } from './shell'

withDefaults(defineProps<{
  /** Rows under Tools */
  tools?: WorkspaceTool[]
  /** Rows under Suggested */
  sources?: WorkspaceSource[]
}>(), { tools: () => DEFAULT_TOOLS })

const emit = defineEmits<{
  /** A tool or a suggestion was clicked */
  open: [id: string, source?: WorkspaceSource]
  /** Enter in the address field */
  address: [value: string]
}>()

const address = ref('')
</script>

<!-- A New tab's start: address field, Tools and Suggested -->
<template>
  <div class="flex flex-col gap-[22px] px-0.5">
    <label class="as-field flex h-[34px] items-center gap-2 rounded-[10px] px-3 text-(--as-faint)">
      <UIcon name="i-hugeicons-search-01" class="size-4 shrink-0" />
      <input
        v-model="address"
        class="min-w-0 flex-1 bg-transparent px-0.5 text-[13px] text-(--as-ink) outline-none placeholder:text-(--as-faint)"
        placeholder="Search or enter URL"
        aria-label="Search or enter URL"
        @keydown.enter="address.trim() && emit('address', address.trim())"
      >
    </label>

    <section v-if="tools.length" class="flex flex-col gap-2" aria-label="Tools">
      <h3 class="px-1 text-xs/4 font-medium text-(--as-muted)">
        Tools
      </h3>
      <div class="as-field flex flex-col rounded-xl p-1">
        <div v-for="(tool, i) in tools" :key="tool.id" class="as-wsp-row group relative" :data-first="i === 0 || undefined">
          <button type="button" class="flex h-10 w-full items-center gap-2.5 rounded-lg px-2 text-left transition-colors duration-140 ease-[ease] hover:bg-(--as-hover) focus-visible:outline-2 focus-visible:outline-(--as-focus)" @click="emit('open', tool.id)">
            <span class="grid size-[26px] shrink-0 place-items-center rounded-[7px] bg-(--as-chip)">
              <UIcon :name="tool.icon" class="size-4" />
            </span>
            <span class="min-w-0 flex-1 truncate text-[13px]/[18px] font-[450] text-(--as-ink)" :title="tool.label">{{ tool.label }}</span>
            <kbd v-if="tool.shortcut" class="rounded-md bg-(--as-chip) px-1.5 py-px font-sans text-[11px]/[18px] text-(--as-muted) transition-opacity duration-140 ease-[ease] group-hover:opacity-0">{{ tool.shortcut }}</kbd>
          </button>
          <button
            type="button"
            class="absolute top-1.5 right-1.5 grid size-7 place-items-center rounded-[7px] text-(--as-faint) opacity-0 transition-[opacity,background-color] duration-140 ease-[ease] group-hover:opacity-100 hover:bg-(--as-chip-hover) hover:text-(--as-ink) focus-visible:opacity-100"
            :aria-label="`More for ${tool.label}`"
          >
            <UIcon name="i-hugeicons-more-horizontal" class="size-4" />
          </button>
        </div>
      </div>
    </section>

    <section v-if="sources?.length" class="flex flex-col gap-2" aria-label="Suggested">
      <h3 class="px-1 text-xs/4 font-medium text-(--as-muted)">
        Suggested
      </h3>
      <div class="as-field flex flex-col rounded-xl p-1">
        <button
          v-for="(s, i) in sources"
          :key="s.id"
          type="button"
          class="as-wsp-row group flex h-12 items-center gap-2.5 rounded-lg px-2 text-left transition-colors duration-140 ease-[ease] hover:bg-(--as-hover) focus-visible:outline-2 focus-visible:outline-(--as-focus)"
          :data-first="i === 0 || undefined"
          @click="emit('open', s.id, s)"
        >
          <span class="grid size-[26px] shrink-0 place-items-center rounded-[7px] bg-(--as-chip) text-[11.5px] font-medium text-(--as-muted)">{{ s.mark ?? s.source[0]?.toUpperCase() }}</span>
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="truncate text-[13px]/[18px] font-[450] text-(--as-ink)" :title="s.title">{{ s.title }}</span>
            <span class="truncate text-xs/4 text-(--as-muted)" :title="s.source">{{ s.source }}</span>
          </span>
          <UIcon name="i-hugeicons-arrow-up-right-01" class="as-wsp-go size-3.5 shrink-0 text-(--as-faint)" />
        </button>
      </div>
    </section>
  </div>
</template>

<style>
/* Hairline between rows, inset like the original's list */
.as-wsp-row:not([data-first])::before {
  content: "";
  position: absolute;
  top: 0;
  left: 8px;
  right: 8px;
  height: 1px;
  background: var(--as-line-soft);
}
.as-wsp-row {
  position: relative;
}
.as-wsp-go {
  opacity: 0;
  translate: -2px;
  transition: opacity .14s ease, translate .2s cubic-bezier(.22, 1, .36, 1);
}
.group:hover > .as-wsp-go,
.group:focus-visible > .as-wsp-go {
  opacity: 1;
  translate: 0;
}
</style>

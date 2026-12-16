<script setup lang="ts">
import { onMounted, ref } from 'vue'
import FinderDocIcon from './FinderDocIcon.vue'
import { extOf, STATUS_DOT, typeName, type FinderFile } from './finder'

defineProps<{ file: FinderFile }>()
const emit = defineEmits<{ close: [] }>()
defineSlots<{ logo?: (props: { logo: string }) => unknown }>()

const closeBtn = ref<HTMLButtonElement>()
const dialog = ref<HTMLElement>()
onMounted(() => closeBtn.value?.focus())

// Keep focus inside the dialog
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.stopPropagation()
    emit('close')
    return
  }
  if (e.key !== 'Tab' || !dialog.value) return
  const focusable = [...dialog.value.querySelectorAll<HTMLElement>('button, [tabindex="0"]')]
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault()
    last?.focus()
  }
  else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first?.focus()
  }
}
</script>

<template>
  <div class="absolute inset-0 z-40 grid place-items-center bg-black/10 p-4 dark:bg-black/30" @click.self="emit('close')">
    <div
      ref="dialog"
      role="dialog"
      aria-modal="true"
      :aria-label="`Quick Look: ${file.name}`"
      class="afd-pop grid max-h-full w-full max-w-[480px] grid-rows-[auto_1fr_auto] overflow-hidden rounded-xl bg-default shadow-xl ring ring-default"
      @keydown="onKey"
    >
      <div class="flex items-center gap-2.5 border-b border-default py-2.5 pr-2.5 pl-4">
        <FinderDocIcon :label="extOf(file)" size="xs" />
        <div class="grid min-w-0 flex-1 leading-tight">
          <span class="truncate text-[13.5px] font-medium text-highlighted">{{ file.name }}</span>
          <span class="truncate text-[12px] text-dimmed">{{ typeName(file) }}<template v-if="file.size"> · {{ file.size }}</template></span>
        </div>
        <button ref="closeBtn" type="button" class="grid size-7 cursor-pointer place-items-center rounded-lg text-muted hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary" aria-label="Close" @click="emit('close')">
          <UIcon name="i-lucide-x" class="size-4" />
        </button>
      </div>
      <div class="grid min-h-0 content-start gap-3 overflow-y-auto overscroll-contain p-4">
        <div v-for="part in (['request', 'response'] as const)" :key="part" class="grid gap-1.5">
          <span class="text-[12px] font-medium text-dimmed capitalize">{{ part }}</span>
          <pre tabindex="0" class="m-0 max-h-56 overflow-auto rounded-lg bg-elevated/70 px-3 py-2.5 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-highlighted outline-none focus-visible:ring-2 focus-visible:ring-primary">{{ file[part] ?? '—' }}</pre>
        </div>
      </div>
      <div class="flex items-center gap-2 border-t border-default px-4 py-2.5 text-[12.5px]">
        <slot v-if="file.logo" name="logo" :logo="file.logo">
          <UIcon :name="file.logo" class="size-3.5" />
        </slot>
        <span class="truncate text-muted">{{ file.tool ?? file.name }}</span>
        <span v-if="file.duration" class="text-dimmed">{{ file.duration }}</span>
        <span class="ml-auto inline-flex items-center gap-1.5" :class="file.failed ? 'text-[#ff453a]' : 'text-highlighted'">
          <span class="size-1.5 rounded-full" :class="file.failed ? STATUS_DOT.failed : STATUS_DOT.done" />{{ file.failed ? 'Failed' : 'Succeeded' }}
        </span>
      </div>
    </div>
  </div>
</template>

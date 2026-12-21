<script setup lang="ts">
import { onMounted, ref } from 'vue'

defineProps<{
  busy: boolean
  allowAlways: boolean
  alwaysLabel: string
  approveLabel: string
  denyLabel: string
  editLabel: string
  shortcuts: boolean
  edit: boolean
  /** "0:42" – leave out without a countdown */
  countdown?: string
  urgent: boolean
  /** Sits on the gray tray instead of inside the white card */
  tray?: boolean
  /** Small buttons, an outlined Deny and a tick on Approve, no hints */
  compact?: boolean
}>()
const always = defineModel<boolean>('always', { required: true })
const emit = defineEmits<{ approve: [], deny: [], edit: [] }>()

const isMac = ref(true)
onMounted(() => (isMac.value = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)))
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5" :class="!compact && '@max-[400px]:[&>.apc-btns]:w-full'">
    <label v-if="allowAlways" class="mr-auto inline-flex min-w-0 cursor-pointer items-center gap-2 transition-opacity duration-200 select-none" :class="busy && 'apc-faded cursor-default'">
      <input v-model="always" type="checkbox" class="peer sr-only" :disabled="busy">
      <span class="grid size-4 shrink-0 place-items-center rounded-[5px] inset-ring inset-ring-(--apc-check) transition-colors peer-checked:bg-inverted peer-checked:ring-inverted peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary" aria-hidden="true">
        <UIcon v-if="always" name="i-lucide-check" class="apc-tick size-3 text-inverted" />
      </span>
      <span class="truncate">{{ alwaysLabel }}</span>
    </label>
    <span v-else class="mr-auto" />
    <span v-if="countdown" class="text-xs tabular-nums" :class="urgent ? 'text-warning' : 'text-(--apc-dim)'" aria-hidden="true">Expires in {{ countdown }}</span>
    <div class="apc-btns flex items-center" :class="compact ? 'apc-compact gap-[5px]' : 'gap-1'">
      <button v-if="edit" type="button" class="apc-quiet" :aria-disabled="busy || undefined" @click="!busy && emit('edit')">
        {{ editLabel }}
      </button>
      <button type="button" class="apc-quiet" :class="[busy && 'apc-faded', !compact && '@max-[400px]:flex-1 @max-[400px]:justify-center']" aria-keyshortcuts="Escape" :aria-disabled="busy || undefined" @click="emit('deny')">
        {{ denyLabel }}
        <kbd v-if="shortcuts && !compact" class="apc-kbd text-(--apc-dim) @max-[400px]:hidden" :class="tray ? 'bg-accented/70' : 'bg-(--apc-kbd)'" aria-hidden="true">Esc</kbd>
      </button>
      <button type="button" class="apc-primary" :class="!compact && '@max-[400px]:flex-1'" aria-keyshortcuts="Meta+Enter Control+Enter" :aria-disabled="busy || undefined" @click="emit('approve')">
        <UIcon v-if="compact" :name="busy ? 'i-lucide-loader-circle' : 'i-lucide-check'" class="size-3.5" :class="busy && 'apc-spin'" />
        {{ approveLabel }}
        <span v-if="busy && !compact" class="grid size-5 place-items-center" aria-hidden="true">
          <UIcon name="i-lucide-loader-circle" class="apc-spin size-3.5" />
        </span>
        <kbd v-else-if="shortcuts && !compact" class="apc-kbd apc-kbd-inv @max-[400px]:hidden" aria-hidden="true">{{ isMac ? '⌘' : 'Ctrl' }}↵</kbd>
      </button>
    </div>
  </div>
</template>

<style>
.apc-quiet,
.apc-primary {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  height: 2.125rem;
  padding: 0 0.5rem 0 0.75rem;
  border-radius: 0.625rem;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: transform 160ms cubic-bezier(0.22, 1, 0.36, 1), background-color 160ms, opacity 160ms;
}
.apc-quiet { color: var(--apc-fg); }
.apc-quiet:hover { background: var(--apc-kbd); }
.apc-primary {
  justify-content: center;
  background: #171717;
  color: #fff;
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.12);
}
.dark .apc-primary { background: #ededed; color: #19191b; }
.dark .apc-primary:hover,
.dark .apc-primary.apc-press { background: #fff; opacity: 1; }
.dark .apc-primary[aria-disabled='true'] { background: #ededed; }
.apc-kbd-inv { color: rgb(255 255 255 / 0.72); background: rgb(255 255 255 / 0.14); }
.dark .apc-kbd-inv { color: rgb(25 25 27 / 0.6); background: rgb(0 0 0 / 0.08); }
.apc-compact > .apc-quiet,
.apc-compact > .apc-primary { gap: 0.375rem; height: 1.75rem; padding: 0 0.75rem; border-radius: 0.5rem; font-size: 12.5px; }
.apc-compact > .apc-primary { padding-left: 0.625rem; box-shadow: none; }
.apc-compact > .apc-quiet { box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.12); }
.dark .apc-compact > .apc-quiet { box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.14); }
.apc-faded { opacity: 0.5; }
.apc-primary:hover { opacity: 0.9; }
.apc-quiet:active,
.apc-primary:active,
.apc-primary.apc-press { transform: scale(0.97); }
.apc-quiet:focus-visible,
.apc-primary:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.apc-quiet[aria-disabled='true'] { cursor: default; transform: none; }
.apc-primary[aria-disabled='true'] { cursor: default; opacity: 1; transform: none; }
.apc-kbd {
  display: inline-flex;
  align-items: center;
  height: 1.25rem;
  padding: 0 0.3125rem;
  border-radius: 0.375rem;
  font-family: inherit;
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
}
@media (hover: none) {
  .apc-kbd { display: none; }
}
.apc-tick { animation: apc-pop 220ms cubic-bezier(0.22, 1, 0.36, 1); }
.apc-spin { animation: apc-spin 0.8s linear infinite; }
@keyframes apc-pop { from { transform: scale(0.4); opacity: 0; } }
@keyframes apc-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .apc-quiet, .apc-primary { transition: none; }
  .apc-tick { animation: none; }
  .apc-spin { animation-duration: 2.4s; }
}
</style>

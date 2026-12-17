<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import Button from '../../buttons/button/Button.vue'
import TextField from '../../inputs/text-field/TextField.vue'
import SettingsRow from './SettingsRow.vue'

const props = withDefaults(defineProps<{
  title: string
  description?: string
  /** The red button, e.g. "Delete workspace" */
  label: string
  icon?: string
  /** The button that does it, once asked */
  confirmLabel?: string
  /** Asks to type this (e.g. the workspace's name) before the confirm button works */
  confirmText?: string
  disabled?: boolean
}>(), { icon: 'i-hugeicons-delete-02', confirmLabel: 'Delete for good', disabled: false })

const emit = defineEmits<{ confirm: [] }>()

const asking = ref(false)
const typed = ref('')
const matches = computed(() => !props.confirmText || typed.value.trim() === props.confirmText)
const root = useTemplateRef<HTMLElement>('root')

async function ask() {
  asking.value = true
  typed.value = ''
  await nextTick()
  const target = props.confirmText ? root.value?.querySelector('input') : root.value?.querySelector<HTMLElement>('.sl-danger-go')
  target?.focus()
}
async function cancel() {
  asking.value = false
  await nextTick()
  root.value?.querySelector<HTMLElement>('.sl-danger')?.focus()
}
function go() {
  if (!matches.value) return
  asking.value = false
  emit('confirm')
}
</script>

<!-- A danger zone row that asks once more – inline, with Cancel – before it acts -->
<template>
  <div ref="root" @keydown.esc="asking && cancel()">
    <SettingsRow :title="title" :description="description" inline>
      <template v-if="asking && !confirmText">
        <Button variant="secondary" size="sm" @click="cancel">
          Cancel
        </Button>
        <button type="button" class="sl-danger-go" @click="go">
          {{ confirmLabel }}
        </button>
      </template>
      <button v-else-if="!asking" type="button" class="sl-danger" :disabled="disabled" @click="ask">
        <UIcon :name="icon" />
        {{ label }}
      </button>
    </SettingsRow>
    <form v-if="asking && confirmText" class="sl-danger-ask" @submit.prevent="go">
      <label class="grid gap-1.5">
        <span class="text-(--as-muted)">Type <b class="font-medium text-(--as-ink)">{{ confirmText }}</b> to confirm</span>
        <TextField v-model="typed" class="w-65" autocomplete="off" spellcheck="false" />
      </label>
      <span class="flex items-center gap-2">
        <Button variant="secondary" size="sm" @click="cancel">
          Cancel
        </Button>
        <button type="submit" class="sl-danger-go" :disabled="!matches">
          {{ confirmLabel }}
        </button>
      </span>
    </form>
  </div>
</template>

<style>
.sl-danger-go {
  display: inline-flex;
  flex: none;
  align-items: center;
  height: 30px;
  padding: 0 12px;
  border-radius: 8px;
  background: #f04438;
  color: #fff;
  font-weight: 500;
  transition: background-color 140ms, opacity 140ms;
}
.sl-danger-go:hover:not(:disabled) {
  background: #d92d20;
}
.sl-danger-go:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.sl-danger-ask {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  padding: 10px 12px 14px 16px;
  box-shadow: inset 0 0.5px 0 0 var(--as-line);
  animation: sl-rise 260ms var(--as-ease) backwards;
}
@media (prefers-reduced-motion: reduce) {
  .sl-danger-ask {
    animation: none;
  }
}
@container (max-width: 600px) {
  .sl-danger-ask {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>

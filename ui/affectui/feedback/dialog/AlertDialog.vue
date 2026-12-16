<script setup lang="ts">
import { computed, ref } from 'vue'
import type { DialogTriggerProps, Opener } from './dialog'
import DialogLayer from './DialogLayer.vue'

defineOptions({ inheritAttrs: false })

export interface AlertDialogProps {
  /** For v-model:open – leave it out and use the trigger slot or defaultOpen */
  open?: boolean
  defaultOpen?: boolean
  title?: string
  description?: string
  size?: 'sm' | 'md' | 'lg'
  width?: number | string
  /** By default the safe (cancel) button */
  initialFocus?: HTMLElement | null
  contained?: boolean
  /** Say what happens, e.g. "Delete agent" */
  confirmLabel?: string
  /** The safe button – it gets the focus */
  cancelLabel?: string
  /** Confirmed – return a promise to keep it open with a busy button until it settles (it stays open if it fails) */
  onConfirm?: () => void | Promise<unknown>
  /** A red confirm button – for things that can't be undone */
  danger?: boolean
}

const props = withDefaults(defineProps<AlertDialogProps>(), {
  open: undefined,
  defaultOpen: false,
  size: 'sm',
  confirmLabel: 'Confirm',
  cancelLabel: 'Cancel',
  danger: false,
})
const emit = defineEmits<{ 'update:open': [open: boolean], 'cancel': [] }>()
defineSlots<{
  trigger?: (scope: { props: DialogTriggerProps, open: boolean }) => unknown
  title?: () => unknown
  description?: () => unknown
  default?: () => unknown
}>()

const own = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? own.value)
const opener: Opener = { current: null }
function setOpen(next: boolean) {
  if (next === isOpen.value) return
  own.value = next
  emit('update:open', next)
}

const busy = ref(false)
function cancel() {
  if (busy.value) return
  emit('cancel')
  setOpen(false)
}
async function confirm() {
  if (busy.value) return
  const result = props.onConfirm?.()
  if (!result || typeof (result as Promise<unknown>).then !== 'function') return setOpen(false)
  busy.value = true
  try {
    await result
    setOpen(false)
  }
  catch {
    // Stays open, so it can be tried again
  }
  finally {
    busy.value = false
  }
}

const triggerProps = computed<DialogTriggerProps>(() => ({
  'aria-haspopup': 'dialog',
  'aria-expanded': isOpen.value,
  'onClick': (e: MouseEvent) => {
    if (e.defaultPrevented) return
    opener.current = e.currentTarget as HTMLElement
    setOpen(true)
  },
}))
</script>

<template>
  <slot name="trigger" :props="triggerProps" :open="isOpen" />
  <DialogLayer
    v-bind="$attrs"
    alert
    :open="isOpen"
    :title="title"
    :description="description"
    :size="size"
    :width="width"
    :initial-focus="initialFocus"
    :contained="contained"
    :close-on-backdrop="false"
    :busy="busy"
    :opener="opener"
    @dismiss="cancel"
  >
    <template v-if="$slots.title" #title>
      <slot name="title" />
    </template>
    <template v-if="$slots.description" #description>
      <slot name="description" />
    </template>
    <template v-if="$slots.default" #default>
      <slot />
    </template>
    <template #footer>
      <button type="button" class="dlg-btn" :data-autofocus="initialFocus ? undefined : true" :disabled="busy" @click="cancel">
        {{ cancelLabel }}
      </button>
      <button
        type="button"
        class="dlg-btn"
        :data-tone="danger ? 'danger' : 'primary'"
        :data-busy="busy || undefined"
        :aria-disabled="busy || undefined"
        @click="confirm"
      >
        <span class="dlg-btn-label">{{ confirmLabel }}</span>
        <span v-if="busy" class="dlg-spin" aria-hidden="true" />
      </button>
    </template>
  </DialogLayer>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { DialogTriggerProps, Opener } from './dialog'
import DialogLayer from './DialogLayer.vue'

defineOptions({ inheritAttrs: false })

export interface DialogProps {
  /** For v-model:open – leave it out and use the trigger slot or defaultOpen */
  open?: boolean
  defaultOpen?: boolean
  /** The heading – it also names the dialog; the `title` slot overrides it */
  title?: string
  /** A quiet line under the title, read out with it */
  description?: string
  /** sm: 400px · md: 480px · lg: 720px – never wider than the window */
  size?: 'sm' | 'md' | 'lg'
  /** Any width instead of a size, e.g. 560 or "40rem" */
  width?: number | string
  /** The control that gets the focus on open – by default the first one in the content, then in the footer */
  initialFocus?: HTMLElement | null
  /** Stays inside its nearest positioned parent (an app frame, a preview) instead of covering the window */
  contained?: boolean
  closeOnBackdrop?: boolean
  /** Shows the close × in the corner */
  closeButton?: boolean
  /** The ×'s accessible name and tooltip */
  closeLabel?: string
  /** "fade": the whole layer fades in over 180ms and closes at once, with no way out */
  motion?: 'default' | 'fade'
  /** The card's starting transform, e.g. "translateY(-6px) scale(0.98)" – by default translateY(6px) scale(0.97) */
  enterFrom?: string
  /** The backdrop's colour, any CSS colour – by default a light dim, stronger in dark mode */
  scrim?: string
}

const props = withDefaults(defineProps<DialogProps>(), {
  open: undefined,
  defaultOpen: false,
  size: 'md',
  closeOnBackdrop: true,
  closeButton: true,
  closeLabel: 'Close',
  motion: 'default',
})
const emit = defineEmits<{ 'update:open': [open: boolean] }>()
defineSlots<{
  trigger?: (scope: { props: DialogTriggerProps, open: boolean }) => unknown
  title?: () => unknown
  description?: () => unknown
  default?: () => unknown
  footer?: (scope: { close: () => void }) => unknown
}>()

const own = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? own.value)
const opener: Opener = { current: null }
function setOpen(next: boolean) {
  if (next === isOpen.value) return
  own.value = next
  emit('update:open', next)
}
const close = () => setOpen(false)

const triggerProps = computed<DialogTriggerProps>(() => ({
  'aria-haspopup': 'dialog',
  'aria-expanded': isOpen.value,
  'onClick': (e: MouseEvent) => {
    if (e.defaultPrevented) return
    // Remembered, so the focus comes back to it even in Safari
    opener.current = e.currentTarget as HTMLElement
    setOpen(true)
  },
}))
</script>

<template>
  <slot name="trigger" :props="triggerProps" :open="isOpen" />
  <DialogLayer
    v-bind="$attrs"
    :open="isOpen"
    :title="title"
    :description="description"
    :size="size"
    :width="width"
    :initial-focus="initialFocus"
    :contained="contained"
    :close-on-backdrop="closeOnBackdrop"
    :opener="opener"
    :close-label="closeButton ? closeLabel : undefined"
    :motion="motion"
    :enter-from="enterFrom"
    :scrim="scrim"
    @dismiss="close"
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
    <template v-if="$slots.footer" #footer>
      <slot name="footer" :close="close" />
    </template>
  </DialogLayer>
</template>

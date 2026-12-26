<script lang="ts">
import type { TagSize } from './TagGroup.vue'

const styles: Record<TagSize, {
  pl: string, pr: string, text: string
  checkbox: string, avatar: string, dot: string, count: string, close: string
  gap: string, countText: string, box: string, check: string
  closePad: string, closeIcon: string
}> = {
  sm: { pl: 'pl-2', pr: 'pr-2', text: 'py-0.75 text-xs/4.5', checkbox: 'pl-1.25', avatar: 'pl-1', dot: 'pl-1.5', count: 'pr-1', close: 'pr-1', gap: 'gap-1', countText: 'px-1 text-xs/4.5', box: 'size-3.5', check: 'size-2.5', closePad: 'p-0.5', closeIcon: 'size-2.5 [--icon-stroke:3.6]' },
  md: { pl: 'pl-2.25', pr: 'pr-2.25', text: 'py-0.5 text-sm', checkbox: 'pl-1', avatar: 'pl-1.25', dot: 'pl-1.75', count: 'pr-0.75', close: 'pr-1', gap: 'gap-1.25', countText: 'px-1.25 text-xs/4.5', box: 'size-4', check: 'size-3', closePad: 'p-0.5', closeIcon: 'size-3 [--icon-stroke:2.86]' },
  lg: { pl: 'pl-2.5', pr: 'pr-2.5', text: 'py-1 text-sm', checkbox: 'pl-1.25', avatar: 'pl-1.75', dot: 'pl-2.25', count: 'pr-1', close: 'pr-1', gap: 'gap-1.5', countText: 'px-1.5 text-sm', box: 'size-4.5', check: 'size-3.5', closePad: 'p-0.75', closeIcon: 'size-3.5 [--icon-stroke:3]' },
}
</script>

<script setup lang="ts">
import { computed, inject, ref, useId, watch } from 'vue'
import { tagGroupKey } from './TagGroup.vue'

export interface TagProps {
  /** Unique within the group; used for selection and passed to `onClose` / the group's `onRemove` */
  id?: string
  /** Image shown before the label; wins over `dot` */
  avatarSrc?: string
  /** Faint dark outline that keeps light avatars visible */
  avatarContrastBorder?: boolean
  /** Small coloured dot before the label (green unless `dotClass` changes it) */
  dot?: boolean
  dotClass?: string
  /** Counter at the end of the tag */
  count?: number
  disabled?: boolean
  /** Its presence renders a close button; called with the tag's id */
  onClose?: (id: string) => void
}

const props = withDefaults(defineProps<TagProps>(), {
  id: undefined,
  avatarSrc: undefined,
  avatarContrastBorder: true,
  dotClass: undefined,
  count: undefined,
  onClose: undefined,
})
defineSlots<{ default?: () => unknown }>()

const group = inject(tagGroupKey, null)
const autoId = useId()
const key = computed(() => props.id ?? autoId)
const size = computed(() => group?.size.value ?? 'sm')
const mode = computed(() => group?.selectionMode.value ?? 'none')
const s = computed(() => styles[size.value])
const selected = computed(() => !!group?.isSelected(key.value))
const removable = computed(() => !!props.onClose || !!group?.removable.value)
const selectable = computed(() => mode.value !== 'none')

const avatarFailed = ref(false)
watch(() => props.avatarSrc, () => { avatarFailed.value = false })

const rootClass = computed(() => {
  const c = s.value
  let pl = c.pl
  let pr = c.pr
  if (props.avatarSrc) pl = c.avatar
  if (props.dot) pl = c.dot
  if (selectable.value) pl = c.checkbox
  if (removable.value) pr = c.close
  if (typeof props.count === 'number') pr = c.count
  return [
    'flex cursor-default items-center gap-0.75 rounded-md bg-default font-medium text-toned ring-1 ring-accented ring-inset outline-primary transition duration-50 ease-linear focus-visible:outline-2 focus-visible:outline-offset-2',
    c.text, pl, pr,
    props.disabled && 'cursor-not-allowed opacity-50',
    selectable.value && !props.disabled && 'cursor-pointer',
  ]
})

function close() {
  if (props.disabled) return
  props.onClose?.(key.value)
  if (group?.removable.value) group.remove(key.value)
}

function onKeydown(e: KeyboardEvent) {
  if (e.target !== e.currentTarget || props.disabled) return
  if ((e.key === ' ' || e.key === 'Enter') && selectable.value) {
    e.preventDefault()
    group?.toggle(key.value)
  }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && removable.value) {
    e.preventDefault()
    close()
  }
}

function onClick() {
  if (!props.disabled && selectable.value) group?.toggle(key.value)
}
</script>

<template>
  <div
    role="row"
    :data-tag="key"
    :data-disabled="disabled || undefined"
    :data-selected="selected || undefined"
    :tabindex="disabled ? undefined : (group ? (group.focusedId.value === key ? 0 : -1) : 0)"
    :aria-selected="selectable ? selected : undefined"
    :aria-disabled="disabled || undefined"
    :class="rootClass"
    @keydown="onKeydown"
    @click="onClick"
    @focus="group && (group.focusedId.value = key)"
  >
    <div role="gridcell" class="flex items-center" :class="s.gap">
      <span
        v-if="selectable"
        aria-hidden="true"
        class="relative flex items-center justify-center rounded ring-1 ring-inset"
        :class="[
          s.box,
          selected ? 'bg-primary ring-primary' : 'bg-default ring-accented',
          disabled && !selected && 'bg-elevated',
          disabled && 'opacity-50',
        ]"
      >
        <svg viewBox="0 0 14 14" fill="none" class="pointer-events-none absolute text-white transition-opacity" :class="[s.check, selected ? 'opacity-100' : 'opacity-0']">
          <path d="M11.6666 3.5L5.24992 9.91667L2.33325 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </span>

      <span
        v-if="avatarSrc"
        class="relative inline-flex size-4 shrink-0 items-center justify-center overflow-hidden rounded-full bg-elevated"
        :class="avatarContrastBorder && 'outline-[0.5px] -outline-offset-[0.5px] outline-black/16'"
      >
        <img v-if="!avatarFailed" :src="avatarSrc" alt="" class="size-full object-cover" @error="avatarFailed = true">
        <UIcon v-else name="i-lucide-user" class="utg-fgq size-3 [--icon-stroke:2.25]" />
      </span>
      <svg v-else-if="dot" width="8" height="8" viewBox="0 0 8 8" fill="none" aria-hidden="true" :class="['shrink-0', dotClass ?? 'text-(--ui-color-success-500) dark:text-(--ui-color-success-400)']">
        <circle cx="4" cy="4" r="2.5" fill="currentColor" stroke="currentColor" />
      </svg>

      <slot />

      <span v-if="typeof count === 'number'" class="flex items-center justify-center rounded-[3px] bg-elevated text-center font-medium" :class="s.countText">
        {{ count }}
      </span>
    </div>

    <div v-if="removable" role="gridcell" class="flex">
      <button
        type="button"
        tabindex="-1"
        aria-label="Remove this tag"
        :disabled="disabled"
        class="utg-fgq flex cursor-pointer rounded-[3px] outline-primary transition duration-100 ease-linear hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed"
        :class="s.closePad"
        @click.stop="close"
      >
        <UIcon name="i-lucide-x" class="block" :class="s.closeIcon" />
      </button>
    </div>
  </div>
</template>

<style>
/* Their fg-quaternary, which the theme does not map */
.utg-fgq { color: var(--ui-color-neutral-400); }
.utg-fgq:hover:not(:disabled) { color: var(--ui-color-neutral-500); }
.dark .utg-fgq { color: var(--ui-color-neutral-600); }
</style>

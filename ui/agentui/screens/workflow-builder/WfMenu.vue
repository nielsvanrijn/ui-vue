<script lang="ts">
export interface WfMenuItem {
  value: string
  label: string
  /** Quiet second line */
  sub?: string
  icon?: string
  checked?: boolean
  /** Starts a new section with a line above it */
  divide?: boolean
}
</script>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue'

// Rendered inline (no portal), so it scales with the docs stage
const props = withDefaults(defineProps<{
  items: WfMenuItem[]
  /** listbox for a select, menu for actions */
  role?: 'menu' | 'listbox'
  align?: 'start' | 'end'
  width?: number
  label?: string
  /** The trigger's class */
  triggerClass?: string
  disabled?: boolean
}>(), { role: 'menu', align: 'start', width: 232 })
const emit = defineEmits<{ select: [value: string] }>()

const open = ref(false)
const active = ref(0)
const id = useId()
const root = useTemplateRef<HTMLElement>('root')
const trigger = useTemplateRef<HTMLButtonElement>('trigger')
const list = useTemplateRef<HTMLElement>('list')

function show(at?: number) {
  if (props.disabled) return
  open.value = true
  const checked = props.items.findIndex(i => i.checked)
  active.value = at ?? Math.max(0, checked)
  nextTick(() => list.value?.focus())
}
function close(focus = true) {
  open.value = false
  if (focus) trigger.value?.focus()
}
function pick(i: WfMenuItem) {
  emit('select', i.value)
  close()
}
function onTriggerKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show() }
  else if (e.key === 'ArrowUp') { e.preventDefault(); show(props.items.length - 1) }
}
function onListKey(e: KeyboardEvent) {
  const n = props.items.length
  if (e.key === 'ArrowDown') active.value = (active.value + 1) % n
  else if (e.key === 'ArrowUp') active.value = (active.value - 1 + n) % n
  else if (e.key === 'Home') active.value = 0
  else if (e.key === 'End') active.value = n - 1
  else if (e.key === 'Enter' || e.key === ' ') { const i = props.items[active.value]; if (i) pick(i) }
  else if (e.key === 'Escape') { e.stopPropagation(); close() }
  else if (e.key === 'Tab') { close(false); return }
  else return
  e.preventDefault()
}
function onDocDown(e: PointerEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) close(false)
}
watch(open, (v) => {
  if (v) document.addEventListener('pointerdown', onDocDown, true)
  else document.removeEventListener('pointerdown', onDocDown, true)
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocDown, true))
defineExpose({ show })
</script>

<template>
  <span ref="root" class="relative inline-flex min-w-0">
    <button
      ref="trigger"
      type="button"
      :class="triggerClass"
      :aria-haspopup="role"
      :aria-expanded="open"
      :aria-controls="open ? id : undefined"
      :aria-label="label"
      :disabled="disabled"
      @click="open ? close() : show()"
      @keydown="onTriggerKey"
    >
      <slot :open="open" />
    </button>
    <div
      v-if="open"
      :id="id"
      ref="list"
      :role="role"
      tabindex="-1"
      :aria-label="label"
      :aria-activedescendant="`${id}-${active}`"
      class="wfb-pop absolute top-[calc(100%+4px)] z-30 p-1 outline-none"
      :class="align === 'end' ? 'right-0' : 'left-0'"
      :style="{ width: `${width}px` }"
      @keydown="onListKey"
    >
      <template v-for="(i, n) in items" :key="i.value">
        <div v-if="i.divide" class="mx-1.5 my-1 h-px bg-(--as-line)" role="separator" />
        <div
          :id="`${id}-${n}`"
          :role="role === 'menu' ? 'menuitem' : 'option'"
          :aria-selected="role === 'listbox' ? !!i.checked : undefined"
          class="flex min-h-8 cursor-default items-center gap-2.5 rounded-[7px] px-2.5 py-1 text-[13px] text-(--as-ink)"
          :class="n === active && 'bg-(--as-chip)'"
          @pointerenter="active = n"
          @click="pick(i)"
        >
          <UIcon v-if="i.icon" :name="i.icon" class="size-4 shrink-0 text-(--as-muted)" />
          <span class="min-w-0 flex-1">
            <span class="block truncate">{{ i.label }}</span>
            <span v-if="i.sub" class="block truncate text-xs text-(--as-muted)">{{ i.sub }}</span>
          </span>
          <UIcon v-if="i.checked" name="i-hugeicons-tick-02" class="size-3.5 shrink-0 text-(--as-ink)" />
        </div>
      </template>
    </div>
  </span>
</template>

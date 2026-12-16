<script setup lang="ts" generic="T extends string | number">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'

export interface MenuOption<V> { value: V, label: string, sub?: string }

const props = withDefaults(defineProps<{
  options: MenuOption<T>[]
  /** Selected value – leave out for an action menu like Add product */
  modelValue?: T | null
  /** Accessible name of the button, with its current value */
  label: string
  align?: 'start' | 'end' | 'stretch'
  placement?: 'bottom' | 'top'
  /** Classes for the trigger button */
  buttonClass?: string
  /** Classes for the listbox panel */
  panelClass?: string
  disabled?: boolean
}>(), { modelValue: null, align: 'start', placement: 'bottom' })
const emit = defineEmits<{ 'update:modelValue': [value: T], 'select': [value: T] }>()
defineSlots<{ default?: (p: { open: boolean }) => unknown }>()

const id = useId()
const open = ref(false)
const active = ref(0)
// Keyboard navigation shows a focus ring; the pointer shows a fill
const kbd = ref(false)
const root = ref<HTMLElement>()
const button = ref<HTMLButtonElement>()
const list = ref<HTMLElement>()

const selectedIndex = computed(() => props.options.findIndex(o => o.value === props.modelValue))

function show(fromKey = false) {
  if (props.disabled) return
  open.value = true
  kbd.value = fromKey
  active.value = fromKey ? Math.max(0, selectedIndex.value) : selectedIndex.value
  nextTick(() => list.value?.focus({ preventScroll: true }))
}
function close(refocus = true) {
  open.value = false
  if (refocus) button.value?.focus({ preventScroll: true })
}
function pick(i: number) {
  const o = props.options[i]
  if (!o) return
  emit('update:modelValue', o.value)
  emit('select', o.value)
  close()
}

function onButtonKey(e: KeyboardEvent) {
  if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
    e.preventDefault()
    show(true)
  }
}
function onListKey(e: KeyboardEvent) {
  const n = props.options.length
  if (e.key === 'ArrowDown') active.value = (active.value + 1) % n
  else if (e.key === 'ArrowUp') active.value = active.value < 0 ? n - 1 : (active.value - 1 + n) % n
  else if (e.key === 'Home') active.value = 0
  else if (e.key === 'End') active.value = n - 1
  else if (e.key === 'Enter' || e.key === ' ') {
    if (active.value >= 0) pick(active.value)
  }
  else if (e.key === 'Escape') close()
  else if (e.key === 'Tab') return close(false)
  else return
  kbd.value = true
  e.preventDefault()
  e.stopPropagation()
}

function onDocDown(e: PointerEvent) {
  if (!root.value?.contains(e.target as Node)) close(false)
}
watch(open, (o) => {
  if (typeof document === 'undefined') return
  if (o) document.addEventListener('pointerdown', onDocDown)
  else document.removeEventListener('pointerdown', onDocDown)
})
onBeforeUnmount(() => typeof document !== 'undefined' && document.removeEventListener('pointerdown', onDocDown))
</script>

<template>
  <div ref="root" class="relative" :class="align === 'stretch' ? 'w-full' : 'inline-flex'">
    <button
      ref="button"
      type="button"
      :class="buttonClass"
      :aria-label="label"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="open ? `${id}-list` : undefined"
      :disabled="disabled"
      @click="open ? close() : show($event.detail === 0)"
      @keydown="onButtonKey"
    >
      <slot :open="open" />
    </button>
    <Transition name="bsc-pop">
      <ul
        v-if="open"
        :id="`${id}-list`"
        ref="list"
        role="listbox"
        tabindex="-1"
        :aria-label="label"
        :aria-activedescendant="active >= 0 ? `${id}-o${active}` : undefined"
        class="bsc-panel absolute z-30 m-0 list-none p-1 outline-none"
        :class="[
          placement === 'top' ? 'bottom-full mb-1.5 origin-bottom' : 'top-full mt-1.5 origin-top',
          align === 'end' ? 'end-0' : align === 'stretch' ? 'inset-x-0' : 'start-0',
          panelClass,
        ]"
        @keydown="onListKey"
      >
        <li
          v-for="(o, i) in options"
          :id="`${id}-o${i}`"
          :key="String(o.value)"
          role="option"
          :aria-selected="o.value === modelValue"
          class="flex cursor-pointer items-center gap-2 rounded-md px-2.5 text-[13px]/5 text-highlighted"
          :class="[o.sub ? 'flex-col items-start! justify-center gap-0! py-[5px]' : 'h-[31px]', i === active && (kbd ? 'ring-2 ring-inset ring-primary' : 'bg-elevated')]"
          @pointermove="active = i; kbd = false"
          @click="pick(i)"
        >
          <span class="min-w-0 flex-1 truncate">{{ o.label }}</span>
          <span v-if="o.sub" class="text-xs text-dimmed">{{ o.sub }}</span>
          <UIcon v-else-if="o.value === modelValue" name="i-lucide-check" class="size-4 shrink-0 text-primary" />
        </li>
      </ul>
    </Transition>
  </div>
</template>

<style>
.bsc-panel {
  min-width: 100%;
  border-radius: 0.625rem;
  background: var(--ui-bg);
  box-shadow: 0 8px 24px -6px rgb(0 0 0 / 0.12), 0 0 0 1px var(--ui-border);
}
.dark .bsc-panel { background: var(--ui-bg-muted); }
.bsc-pop-enter-active { transition: opacity 140ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1); }
.bsc-pop-leave-active { transition: opacity 100ms ease, transform 100ms ease; }
.bsc-pop-enter-from, .bsc-pop-leave-to { opacity: 0; transform: scale(0.96); }
@media (prefers-reduced-motion: reduce) {
  .bsc-pop-enter-active, .bsc-pop-leave-active { transition: none; }
}
</style>

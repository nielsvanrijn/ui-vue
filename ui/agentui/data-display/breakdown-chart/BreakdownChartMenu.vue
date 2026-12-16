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
const root = ref<HTMLElement>()
const button = ref<HTMLButtonElement>()
const list = ref<HTMLElement>()

const selectedIndex = computed(() => props.options.findIndex(o => o.value === props.modelValue))

function show(fromKey = false) {
  if (props.disabled) return
  open.value = true
  active.value = fromKey ? Math.max(0, selectedIndex.value) : -1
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
    <Transition name="bkc-pop">
      <ul
        v-if="open"
        :id="`${id}-list`"
        ref="list"
        role="listbox"
        tabindex="-1"
        :aria-label="label"
        :aria-activedescendant="active >= 0 ? `${id}-o${active}` : undefined"
        class="bkc-panel absolute z-[6] m-0 list-none p-1 outline-none"
        :class="[
          placement === 'top' ? 'bottom-full mb-1 origin-bottom' : 'top-full mt-1 origin-top',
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
          class="bkc-opt"
          :class="[o.sub && 'bkc-opt-sub', i === active && 'bkc-opt-on']"
          @pointermove="active = i"
          @click="pick(i)"
        >
          <span class="min-w-0 flex-1 truncate">{{ o.label }}</span>
          <span v-if="o.sub" class="bkc-opt-note">{{ o.sub }}</span>
          <span v-else-if="o.value === modelValue" class="bkc-opt-check" aria-hidden="true"><UIcon name="i-lucide-check" class="size-3.5" /></span>
        </li>
      </ul>
    </Transition>
  </div>
</template>

<style>
.bkc-panel {
  min-width: 100%;
  border-radius: 10px;
  background: var(--bkc-pop, var(--ui-bg));
  box-shadow: var(--bkc-float, 0 0 0 1px var(--ui-border));
}
.bkc-opt {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 28px;
  padding: 0 6px 0 8px;
  border-radius: 6px;
  font-size: 13px;
  line-height: 20px;
  color: var(--bkc-fg, var(--ui-text-highlighted));
  cursor: pointer;
}
.bkc-opt-sub { flex-direction: column; align-items: flex-start; justify-content: center; gap: 0; height: auto; padding-block: 6px; }
.bkc-opt-on { background: var(--bkc-opt, var(--ui-bg-elevated)); }
.bkc-opt-note { font-size: 12px; color: var(--bkc-muted, var(--ui-text-dimmed)); }
.bkc-opt-check { display: grid; place-items: center; width: 16px; height: 16px; flex-shrink: 0; color: var(--bkc-check, var(--ui-primary)); }
.bkc-pop-enter-active { transition: opacity 140ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1); }
.bkc-pop-leave-active { transition: opacity 100ms ease, transform 100ms ease; }
.bkc-pop-enter-from, .bkc-pop-leave-to { opacity: 0; transform: scale(0.96); }
@media (prefers-reduced-motion: reduce) {
  .bkc-pop-enter-active, .bkc-pop-leave-active { transition: none; }
}
</style>

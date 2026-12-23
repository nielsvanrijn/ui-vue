<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import type { RouterModel } from './router'

const props = defineProps<{
  modelValue: string
  options: RouterModel[]
  /** Accessible name, e.g. "Primary model" */
  label: string
  /** Header of the menu */
  heading: string
  disabled?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [id: string] }>()
defineSlots<{ logo?: (props: { model: RouterModel }) => unknown }>()

const uid = useId()
const open = ref(false)
const cursor = ref(0)
// The cursor shows only once it was moved by keys or pointer, as with a roving focus
const viaKeys = ref(false)
const pointed = ref(false)
const root = ref<HTMLElement>()
const button = ref<HTMLButtonElement>()
const list = ref<HTMLElement>()
const current = computed(() => props.options.find(o => o.id === props.modelValue) ?? props.options[0])

function show(at?: number, keys = false) {
  if (props.disabled) return
  viaKeys.value = keys
  pointed.value = false
  cursor.value = at ?? Math.max(0, props.options.findIndex(o => o.id === props.modelValue))
  open.value = true
  nextTick(() => list.value?.focus({ preventScroll: true }))
}
function hide(refocus = false) {
  open.value = false
  if (refocus) button.value?.focus({ preventScroll: true })
}
function pick(i: number) {
  const o = props.options[i]
  if (o) emit('update:modelValue', o.id)
  hide(true)
}
function onButtonKey(e: KeyboardEvent) {
  if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
    e.preventDefault()
    show(e.key === 'ArrowUp' ? props.options.length - 1 : undefined, true)
  }
}
function onListKey(e: KeyboardEvent) {
  const n = props.options.length
  const move = (i: number) => {
    e.preventDefault()
    viaKeys.value = true
    cursor.value = (i + n) % n
  }
  if (e.key === 'ArrowDown') move(cursor.value + 1)
  else if (e.key === 'ArrowUp') move(cursor.value - 1)
  else if (e.key === 'Home') move(0)
  else if (e.key === 'End') move(n - 1)
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    pick(cursor.value)
  }
  else if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    hide(true)
  }
  else if (e.key === 'Tab') hide()
}
function onDoc(e: PointerEvent) {
  if (open.value && !root.value?.contains(e.target as Node)) hide()
}
onMounted(() => document.addEventListener('pointerdown', onDoc, true))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDoc, true))
</script>

<template>
  <div ref="root" class="relative min-w-0">
    <button
      ref="button"
      type="button"
      class="mrt-pick"
      :disabled="disabled"
      :title="current?.name"
      :aria-label="`${label}: ${current?.name ?? ''}`"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="`${uid}-list`"
      @click="open ? hide() : show()"
      @keydown="onButtonKey"
    >
      <span v-if="current" class="mrt-logo"><slot name="logo" :model="current" /></span>
      <span class="mrt-pick-name truncate">{{ current?.name }}</span>
      <UIcon name="i-lucide-chevron-down" class="mrt-pick-chev" aria-hidden="true" />
    </button>
    <Transition name="mrt-menu">
      <div
        v-if="open"
        :id="`${uid}-list`"
        ref="list"
        role="listbox"
        tabindex="-1"
        class="mrt-menu"
        :aria-label="heading"
        :aria-activedescendant="`${uid}-o-${cursor}`"
        @keydown="onListKey"
      >
        <p class="mrt-menu-head" aria-hidden="true">
          {{ heading }}
        </p>
        <div
          v-for="(o, i) in options"
          :id="`${uid}-o-${i}`"
          :key="o.id"
          role="option"
          class="mrt-opt"
          :aria-selected="o.id === modelValue"
          :data-cursor="(cursor === i && (viaKeys || pointed)) || undefined"
          :data-ring="(cursor === i && viaKeys) || undefined"
          @mouseenter="cursor = i; pointed = true"
          @click="pick(i)"
        >
          <span class="mrt-logo"><slot name="logo" :model="o" /></span>
          <span class="min-w-0 flex-1 truncate">{{ o.name }}</span>
          <span class="mrt-opt-cost">${{ o.cost.toFixed(4) }}</span>
          <UIcon name="i-lucide-check" class="mrt-opt-check" aria-hidden="true" />
        </div>
      </div>
    </Transition>
  </div>
</template>

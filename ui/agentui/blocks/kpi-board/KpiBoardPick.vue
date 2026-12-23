<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'

export interface KpiBoardOption { id: string, label: string }

const props = defineProps<{
  /** Name for screen readers, e.g. "Date range" */
  label: string
  options: KpiBoardOption[]
  icon: string
}>()

const model = defineModel<string>({ required: true })

const uid = useId()
const root = ref<HTMLElement>()
const open = ref(false)
const active = ref(0)
const current = computed(() => props.options.find(o => o.id === model.value) ?? props.options[0])

function show() {
  active.value = Math.max(0, props.options.findIndex(o => o.id === model.value))
  open.value = true
}
function pick(i: number) {
  const o = props.options[i]
  if (o) model.value = o.id
  open.value = false
}
function onKey(e: KeyboardEvent) {
  const last = props.options.length - 1
  if (!open.value) {
    if (['Enter', ' ', 'ArrowDown'].includes(e.key)) {
      e.preventDefault()
      show()
    }
    return
  }
  const moves: Record<string, number> = { ArrowDown: Math.min(last, active.value + 1), ArrowUp: Math.max(0, active.value - 1), Home: 0, End: last }
  if (e.key in moves) {
    e.preventDefault()
    active.value = moves[e.key]!
  }
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    pick(active.value)
  }
  else if (e.key === 'Escape') {
    e.preventDefault()
    open.value = false
  }
  else if (e.key === 'Tab') {
    open.value = false
  }
}
function toggle() {
  if (open.value) open.value = false
  else {
    show()
    nextTick(() => root.value?.querySelector('button')?.focus())
  }
}

function onDocDown(e: PointerEvent) {
  if (open.value && !root.value?.contains(e.target as Node)) open.value = false
}
onMounted(() => document.addEventListener('pointerdown', onDocDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocDown))
</script>

<template>
  <div ref="root" class="relative min-w-0">
    <button
      type="button"
      class="kb-raised kb-pick inline-flex h-7 max-w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md ps-[7px] pe-2 text-[13px] leading-5 font-medium text-(--kb-strong) outline-none"
      role="combobox"
      :aria-label="label"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="`${uid}-list`"
      :aria-activedescendant="open ? `${uid}-${active}` : undefined"
      @click="toggle"
      @keydown="onKey"
    >
      <UIcon :name="icon" class="size-3.5 shrink-0 text-(--kb-muted)" />
      <span class="truncate" :title="current?.label">{{ current?.label }}</span>
      <UIcon name="i-lucide-chevron-down" class="size-2.5 shrink-0 text-(--kb-muted) transition-transform duration-240 ease-[cubic-bezier(0.32,0.72,0.24,1)] motion-reduce:transition-none" :class="open && 'rotate-180'" />
    </button>
    <Transition name="kb-menu">
      <ul
        v-show="open"
        :id="`${uid}-list`"
        class="kb-menu absolute top-full right-0 z-20 m-0 mt-1.5 w-40 list-none rounded-[10px] p-1"
        role="listbox"
        :aria-label="label"
      >
        <li
          v-for="(o, i) in options"
          :id="`${uid}-${i}`"
          :key="o.id"
          role="option"
          :aria-selected="o.id === model"
          class="flex h-[30px] cursor-pointer items-center gap-2 rounded-md px-2 text-[13px] leading-5 text-(--kb-text)"
          :data-active="i === active || undefined"
          @pointerenter="active = i"
          @click="pick(i)"
        >
          <UIcon :name="icon" class="size-3.5 shrink-0 text-(--kb-muted)" />
          <span class="min-w-0 flex-1 truncate" :title="o.label">{{ o.label }}</span>
          <UIcon v-if="o.id === model" name="i-lucide-check" class="size-3 shrink-0 text-(--kb-muted)" />
        </li>
      </ul>
    </Transition>
  </div>
</template>

<script lang="ts">
export interface SwitchRange {
  id: string
  /** On the switch, e.g. "7d" */
  label: string
  /** In a sentence, e.g. "last 7 days" */
  long?: string
}
export const DEFAULT_RANGES: SwitchRange[] = [
  { id: '24h', label: '24h', long: 'last 24 hours' },
  { id: '7d', label: '7d', long: 'last 7 days' },
  { id: '30d', label: '30d', long: 'last 30 days' },
]
/** The week when there is one, else the first */
export const firstRange = (ranges: SwitchRange[]) => (ranges.find(r => r.id === '7d') ?? ranges[0])?.id ?? ''
</script>

<script setup lang="ts">
import { nextTick, ref } from 'vue'

const props = defineProps<{ ranges: SwitchRange[], modelValue: string }>()
const emit = defineEmits<{ 'update:modelValue': [id: string] }>()

const root = ref<HTMLElement>()
function pick(id: string) {
  if (id !== props.modelValue) emit('update:modelValue', id)
}
function onKey(e: KeyboardEvent) {
  const n = props.ranges.length
  const i = Math.max(0, props.ranges.findIndex(r => r.id === props.modelValue))
  const flip = root.value && getComputedStyle(root.value).direction === 'rtl' ? -1 : 1
  const to = {
    ArrowRight: i + flip, ArrowLeft: i - flip, ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: n - 1,
  }[e.key]
  if (to === undefined || !n) return
  e.preventDefault()
  const at = (to + n) % n
  pick(props.ranges[at]!.id)
  nextTick(() => root.value?.querySelectorAll<HTMLElement>('[role="radio"]')[at]?.focus())
}
</script>

<template>
  <div ref="root" class="cfls flex shrink-0 gap-0.5" role="radiogroup" aria-label="Period" @keydown="onKey">
    <button
      v-for="(r, i) in ranges"
      :key="r.id"
      type="button"
      role="radio"
      class="cfls-b h-6 rounded-[6px] px-2 text-xs/6 font-medium"
      :aria-checked="r.id === modelValue"
      :aria-label="r.long"
      :tabindex="r.id === modelValue || (i === 0 && !ranges.some(x => x.id === modelValue)) ? 0 : -1"
      @click="pick(r.id)"
    >
      {{ r.label }}
    </button>
  </div>
</template>

<style>
.cfls-b { cursor: pointer; color: rgb(0 0 0 / 0.61); transition: color 160ms, background-color 160ms; }
.cfls-b:hover { color: rgb(0 0 0 / 0.88); }
.cfls-b[aria-checked="true"] { color: rgb(0 0 0 / 0.88); background: rgb(0 0 0 / 0.05); }
.dark .cfls-b { color: rgb(255 255 255 / 0.62); }
.dark .cfls-b:hover { color: rgb(255 255 255 / 0.9); }
.dark .cfls-b[aria-checked="true"] { color: rgb(255 255 255 / 0.9); background: rgb(255 255 255 / 0.07); }
.cfls-b:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
@media (prefers-reduced-motion: reduce) { .cfls-b { transition: none; } }
</style>

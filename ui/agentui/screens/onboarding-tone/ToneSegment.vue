<script setup lang="ts" generic="T extends string">
import { useTemplateRef } from 'vue'

const props = defineProps<{
  options: { value: T, label: string }[]
  labelledby: string
}>()
const model = defineModel<T>({ required: true })
const group = useTemplateRef<HTMLElement>('group')

function move(e: KeyboardEvent) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
  const radios = [...(group.value?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [])]
  const focused = radios.indexOf(e.target as HTMLElement)
  const at = focused >= 0 ? focused : props.options.findIndex(o => o.value === model.value)
  let next: number | undefined
  if (step) next = (at + step + props.options.length) % props.options.length
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = props.options.length - 1
  if (next === undefined) return
  e.preventDefault()
  model.value = props.options[next]!.value
  radios[next]?.focus()
}
</script>

<template>
  <div ref="group" class="obt-seg" role="radiogroup" :aria-labelledby="labelledby" @keydown="move">
    <button
      v-for="o in options"
      :key="o.value"
      type="button"
      role="radio"
      :aria-checked="model === o.value"
      :tabindex="model === o.value ? 0 : -1"
      @click="model = o.value"
    >
      {{ o.label }}
    </button>
  </div>
</template>

<style>
.obt-seg {
  display: grid;
  grid-auto-columns: 1fr;
  grid-auto-flow: column;
  gap: 2px;
  height: 34px;
  padding: 2px;
  border-radius: 8px;
  background: var(--ob-line);
}
.obt-seg button {
  padding: 0 10px;
  border-radius: 6px;
  color: var(--ob-muted);
  font-weight: 500;
  transition: background-color 0.16s, color 0.16s, box-shadow 0.16s;
}
.obt-seg button:hover {
  color: var(--ob-ink);
}
.obt-seg button[aria-checked="true"] {
  background: var(--ob-card);
  color: var(--ob-ink);
  box-shadow: var(--ob-shadow);
}
</style>

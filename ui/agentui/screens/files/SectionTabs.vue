<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'

export interface SectionTab {
  id: string
  label: string
}

const props = defineProps<{
  tabs: SectionTab[]
  /** Controlled tab id, for v-model */
  modelValue?: string
  /** Accessible name of the tab list */
  label?: string
}>()
const emit = defineEmits<{ 'update:modelValue': [id: string] }>()

const inner = ref(props.tabs[0]?.id ?? '')
const current = () => props.modelValue ?? inner.value

const list = useTemplateRef<HTMLElement>('list')
const pill = ref<{ x: number, w: number } | null>(null)
let observer: ResizeObserver | undefined

function measure() {
  const el = list.value?.querySelector<HTMLElement>('[aria-selected="true"]')
  pill.value = el ? { x: el.offsetLeft, w: el.offsetWidth } : null
}

function pick(id: string, focus = false) {
  inner.value = id
  emit('update:modelValue', id)
  nextTick(() => {
    measure()
    if (focus) list.value?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus()
  })
}

function onKey(e: KeyboardEvent) {
  const i = props.tabs.findIndex(t => t.id === current())
  const n = props.tabs.length
  const to = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
  if (to < 0) return
  e.preventDefault()
  pick(props.tabs[to]!.id, true)
}

watch(() => props.modelValue, () => nextTick(measure))
onMounted(() => {
  measure()
  observer = new ResizeObserver(measure)
  if (list.value) observer.observe(list.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div ref="list" class="fls-tabs" role="tablist" :aria-label="label" @keydown="onKey">
    <span v-if="pill" class="fls-tabs__pill" aria-hidden="true" :style="{ width: `${pill.w}px`, transform: `translateX(${pill.x}px)` }" />
    <button
      v-for="t in tabs"
      :key="t.id"
      type="button"
      role="tab"
      class="fls-tabs__tab"
      :aria-selected="t.id === current()"
      :tabindex="t.id === current() ? 0 : -1"
      @click="pick(t.id)"
    >
      {{ t.label }}
    </button>
  </div>
</template>

<style>
.fls-tabs {
  position: relative;
  display: flex;
  gap: 8px;
}
.fls-tabs__pill {
  position: absolute;
  top: 0;
  left: 0;
  height: 28px;
  border-radius: 6px;
  background: var(--as-select);
  transition: transform 0.34s var(--as-ease), width 0.34s var(--as-ease);
}
.fls-tabs__tab {
  position: relative;
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  box-shadow: inset 0 0 0 0.5px var(--as-line);
  color: var(--as-text);
  white-space: nowrap;
  transition: background-color 0.14s ease, color 0.14s ease;
}
.fls-tabs__tab:hover,
.fls-tabs__tab[aria-selected="true"] {
  color: var(--as-ink);
}
</style>

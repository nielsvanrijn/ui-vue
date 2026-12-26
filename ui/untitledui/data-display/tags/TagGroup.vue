<script lang="ts">
import type { InjectionKey, Ref } from 'vue'

export type TagSize = 'sm' | 'md' | 'lg'
export type TagSelectionMode = 'none' | 'single' | 'multiple'

export interface TagGroupContext {
  size: Ref<TagSize>
  selectionMode: Ref<TagSelectionMode>
  /** Set when the group has an `onRemove` handler: every tag gets a close button */
  removable: Ref<boolean>
  focusedId: Ref<string | undefined>
  isSelected: (id: string) => boolean
  toggle: (id: string) => void
  remove: (id: string) => void
}

export const tagGroupKey: InjectionKey<TagGroupContext> = Symbol('uui-tag-group')
</script>

<script setup lang="ts">
import { computed, onMounted, provide, ref, toRef } from 'vue'

export interface TagGroupProps {
  /** Accessible name of the group */
  label: string
  size?: TagSize
  selectionMode?: TagSelectionMode
  /** Initially selected tag ids when `selected` is not bound */
  defaultSelected?: string[]
  /** Called with the ids to remove (close button, Delete or Backspace); its presence gives every tag a close button */
  onRemove?: (ids: string[]) => void
}

const props = withDefaults(defineProps<TagGroupProps>(), {
  size: 'sm',
  selectionMode: 'none',
  defaultSelected: () => [],
  onRemove: undefined,
})
const selected = defineModel<string[] | undefined>('selected', { default: undefined })
defineSlots<{ default?: () => unknown }>()

const inner = ref<string[]>([...props.defaultSelected])
const current = computed(() => selected.value ?? inner.value)
function setSelected(ids: string[]) {
  inner.value = ids
  selected.value = ids
}

const root = ref<HTMLElement>()
const focusedId = ref<string>()

function tagEls() {
  return [...(root.value?.querySelectorAll<HTMLElement>('[data-tag]:not([data-disabled])') ?? [])]
}

onMounted(() => {
  const first = current.value[0] ?? tagEls()[0]?.dataset.tag
  focusedId.value = first
})

provide(tagGroupKey, {
  size: toRef(props, 'size'),
  selectionMode: toRef(props, 'selectionMode'),
  removable: computed(() => !!props.onRemove),
  focusedId,
  isSelected: id => current.value.includes(id),
  toggle(id) {
    if (props.selectionMode === 'none') return
    const on = current.value.includes(id)
    if (props.selectionMode === 'single') {
      // Single selection never ends up empty, as in the original
      if (!on) setSelected([id])
      return
    }
    setSelected(on ? current.value.filter(k => k !== id) : [...current.value, id])
  },
  remove(id) {
    const els = tagEls()
    const i = els.findIndex(el => el.dataset.tag === id)
    const next = els[i + 1] ?? els[i - 1]
    props.onRemove?.([id])
    if (next) {
      focusedId.value = next.dataset.tag
      next.focus()
    }
  },
})

function onKeydown(e: KeyboardEvent) {
  const els = tagEls()
  const i = els.indexOf(document.activeElement as HTMLElement)
  if (i < 0) return
  const rtl = getComputedStyle(root.value!).direction === 'rtl'
  const map: Record<string, number> = {
    ArrowRight: rtl ? i - 1 : i + 1,
    ArrowDown: i + 1,
    ArrowLeft: rtl ? i + 1 : i - 1,
    ArrowUp: i - 1,
    Home: 0,
    End: els.length - 1,
  }
  const to = map[e.key]
  if (to === undefined) return
  e.preventDefault()
  const el = els[Math.max(0, Math.min(els.length - 1, to))]
  if (!el) return
  focusedId.value = el.dataset.tag
  el.focus()
}
</script>

<template>
  <div
    ref="root"
    role="grid"
    :aria-label="label"
    :aria-multiselectable="selectionMode === 'multiple' || undefined"
    @keydown="onKeydown"
  >
    <slot />
  </div>
</template>

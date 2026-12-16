<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, useId, watchEffect } from 'vue'
import { clamp, EPS, GROUP, PANEL } from './resizable'

export interface ResizablePanelProps {
  /** The size it starts at, in % of the group; panes without one share what is left */
  defaultSize?: number
  /** The smallest it gets, in % */
  minSize?: number
  /** The largest it gets, in % */
  maxSize?: number
  /** Snaps to collapsedSize when dragged past half its minimum – Enter on its handle folds it and brings it back */
  collapsible?: boolean
  /** Its size when folded, in % – 0 hides it; a little more keeps an icon rail */
  collapsedSize?: number
  id?: string
}

const props = withDefaults(defineProps<ResizablePanelProps>(), { minSize: 0, maxSize: 100, collapsible: false, collapsedSize: 0 })
const group = inject(GROUP, null)
const auto = useId()
const key = computed(() => props.id ?? auto)

watchEffect(() => {
  const min = clamp(props.minSize, 0, 100)
  group?.configs.set(key.value, { min, max: clamp(props.maxSize, min, 100), collapsible: props.collapsible, collapsed: clamp(props.collapsedSize, 0, min), initial: props.defaultSize })
})

let off: (() => void) | undefined
onMounted(() => (off = group?.register()))
onBeforeUnmount(() => off?.())

const size = computed(() => group?.sizes.value[key.value] ?? props.defaultSize)
const folded = computed(() => {
  const cfg = group?.configs.get(key.value)
  return !!cfg?.collapsible && size.value != null && size.value <= cfg.collapsed + EPS
})
// Folded all the way: out of the Tab order and away from screen readers too
const hidden = computed(() => folded.value && (size.value ?? 0) <= EPS)
</script>

<template>
  <div
    :id="key"
    class="rsz-panel"
    v-bind="{ [PANEL]: key }"
    :data-collapsed="folded ? '' : undefined"
    :inert="hidden || undefined"
    :style="{ flex: `${size ?? 1} 1 0px` }"
  >
    <slot />
  </div>
</template>

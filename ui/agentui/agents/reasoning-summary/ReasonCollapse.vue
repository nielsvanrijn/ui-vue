<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

/** Follows its content's height smoothly; closed it folds to 0 */
const props = withDefaults(defineProps<{ open?: boolean }>(), { open: true })

const inner = ref<HTMLElement>()
const height = ref<number | null>(null)
const ready = ref(false)
let ro: ResizeObserver | undefined

onMounted(() => {
  const measure = () => (height.value = inner.value?.offsetHeight ?? 0)
  measure()
  ro = new ResizeObserver(measure)
  if (inner.value) ro.observe(inner.value)
  nextTick(() => requestAnimationFrame(() => (ready.value = true)))
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <div
    class="rsm-collapse"
    :data-ready="ready || undefined"
    :data-open="props.open || undefined"
    :style="{ height: !props.open ? '0px' : height == null ? undefined : `${height}px` }"
    :inert="!props.open || undefined"
  >
    <div ref="inner">
      <slot />
    </div>
  </div>
</template>

<style>
.rsm-collapse { overflow: hidden; }
/* Open, focus rings of what is inside may reach past its edge */
.rsm-collapse[data-open] { overflow: clip; overflow-clip-margin: 4px; }
@supports not (overflow-clip-margin: 4px) {
  .rsm-collapse[data-open] { overflow: visible; clip-path: inset(-4px); }
}
.rsm-collapse[data-ready] { transition: height 360ms cubic-bezier(0.32, 0.72, 0.24, 1); }
@media (prefers-reduced-motion: reduce) {
  .rsm-collapse[data-ready] { transition: none; }
}
</style>

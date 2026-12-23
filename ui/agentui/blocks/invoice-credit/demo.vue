<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import InvoiceCredit from './InvoiceCredit.vue'

// Laid out at 760px and zoomed to the preview; narrow previews show the stacked layout at full size
const WIDTH = 760
const frame = ref<HTMLElement>()
// Start at the full-width zoom so the server render matches the first frame
const zoom = ref(0.82)
const fixed = ref(true)
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(() => {
    const w = frame.value?.getBoundingClientRect().width ?? WIDTH
    fixed.value = w >= 560
    zoom.value = fixed.value ? Math.min(1, w / WIDTH) : 1
  })
  if (frame.value) ro.observe(frame.value)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <div ref="frame" class="mx-auto w-full max-w-[623.2px] py-8">
    <div :style="fixed ? { width: `${WIDTH}px`, zoom } : undefined">
      <InvoiceCredit />
    </div>
  </div>
</template>

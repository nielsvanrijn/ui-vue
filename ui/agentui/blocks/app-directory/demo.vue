<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AppDirectory from './AppDirectory.vue'

// Laid out at 1040px and zoomed to the preview; narrow previews use the chip layout at full size
const WIDTH = 1040
const frame = ref<HTMLElement>()
// Start at the full-width zoom so the server render matches the first frame
const zoom = ref(754 / WIDTH)
const fixed = ref(true)
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(() => {
    const w = frame.value?.clientWidth ?? WIDTH
    fixed.value = w >= 600
    zoom.value = fixed.value ? Math.min(1, w / WIDTH) : 1
  })
  if (frame.value) ro.observe(frame.value)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <div ref="frame" class="mx-auto w-full max-w-[754px] py-8">
    <div :style="fixed ? { width: `${WIDTH}px`, zoom } : undefined">
      <AppDirectory />
    </div>
  </div>
</template>

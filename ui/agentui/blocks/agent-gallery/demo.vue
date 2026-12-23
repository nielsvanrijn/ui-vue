<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentGallery from './AgentGallery.vue'

// Laid out at 1200px and zoomed to the preview width; narrow previews use the stacked layout
const WIDTH = 1200
const frame = ref<HTMLElement>()
// Start at the desktop zoom so the server render matches the first frame
const zoom = ref(894 / WIDTH)
const fixed = ref(true)
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(() => {
    const w = frame.value?.clientWidth ?? WIDTH
    fixed.value = w >= 640
    zoom.value = fixed.value ? Math.min(1, w / WIDTH) : 1
  })
  if (frame.value) ro.observe(frame.value)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <div ref="frame" class="py-8">
    <div :style="fixed ? { width: `${WIDTH}px`, zoom } : undefined">
      <AgentGallery />
    </div>
  </div>
</template>

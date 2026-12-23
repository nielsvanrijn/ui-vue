<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import MetricsDashboard from './MetricsDashboard.vue'

// Laid out at 880px and zoomed to the preview; narrow previews get the stacked layout at full size
const WIDTH = 880
const frame = ref<HTMLElement>()
// The frame's widest size, so the server render already has the zoom of a desktop preview
const zoom = ref(722 / WIDTH)
const fixed = ref(true)
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(() => {
    const w = frame.value?.clientWidth ?? WIDTH
    fixed.value = w >= 560
    zoom.value = fixed.value ? Math.min(1, w / WIDTH) : 1
  })
  if (frame.value) ro.observe(frame.value)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <div ref="frame" class="mx-auto w-full max-w-[722px] py-8">
    <div :style="fixed ? { width: `${WIDTH}px`, zoom } : undefined">
      <MetricsDashboard />
    </div>
  </div>
</template>

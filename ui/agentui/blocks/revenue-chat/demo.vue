<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import RevenueChat from './RevenueChat.vue'

// Laid out at 880 × 760 and zoomed to the preview; asks one follow-up on its own unless someone takes over
const WIDTH = 880
const frame = ref<HTMLElement>()
const chat = ref<InstanceType<typeof RevenueChat>>()
const zoom = ref(1)
let touched = false
function touch() {
  touched = true
}
let timer: ReturnType<typeof setTimeout> | undefined
let ro: ResizeObserver | undefined

onMounted(() => {
  ro = new ResizeObserver(() => (zoom.value = Math.min(1, (frame.value?.clientWidth ?? WIDTH) / WIDTH)))
  if (frame.value) ro.observe(frame.value)
  timer = setTimeout(() => {
    if (!touched) chat.value?.ask('Split it by region')
  }, 1500)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  ro?.disconnect()
})
</script>

<template>
  <div ref="frame" class="mx-auto w-full max-w-[846px]" @pointerdown="touch" @focusin="touch">
    <div class="h-[760px] w-[880px]" :style="{ zoom }">
      <RevenueChat ref="chat" />
    </div>
  </div>
</template>

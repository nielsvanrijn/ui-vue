<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import RevenueChat from './RevenueChat.vue'

// Laid out at 880 × 760 and zoomed to the preview; asks one follow-up on its own unless someone takes over
const WIDTH = 880
const frame = ref<HTMLElement>()
const chat = ref<InstanceType<typeof RevenueChat>>()
// Until measured, the same fit in CSS so the first frame is already scaled
const zoom = ref<number>()
let touched = false
function touch() {
  touched = true
}
let timer: ReturnType<typeof setTimeout> | undefined
let ro: ResizeObserver | undefined

onMounted(() => {
  ro = new ResizeObserver(() => (zoom.value = Math.min(1, (frame.value?.clientWidth ?? WIDTH) / WIDTH)))
  if (frame.value) ro.observe(frame.value)
  // Count from the entrance, which starts at the server-rendered paint rather than at mount
  const rise = frame.value?.getAnimations({ subtree: true }).find(a => a.startTime != null)
  const paint = performance.getEntriesByName('first-contentful-paint')[0]?.startTime
  const elapsed = rise
    ? Number(document.timeline.currentTime) - Number(rise.startTime)
    : paint != null && performance.now() - paint < 2200 ? performance.now() - paint : 0
  timer = setTimeout(() => {
    if (!touched) chat.value?.ask('Split it by region')
  }, Math.max(300, 2200 - elapsed))
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  ro?.disconnect()
})
</script>

<template>
  <div ref="frame" class="mx-auto w-full max-w-[846px] py-6 [container-type:inline-size]" @pointerdown="touch" @focusin="touch">
    <div class="h-[760px] w-[880px]" :style="{ zoom: zoom ?? `min(1, tan(atan2(100cqw, ${WIDTH}px)))` }">
      <RevenueChat ref="chat" />
    </div>
  </div>
</template>

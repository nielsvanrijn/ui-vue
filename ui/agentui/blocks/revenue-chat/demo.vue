<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ZoomFrame from '../_shared/ZoomFrame.vue'
import RevenueChat from './RevenueChat.vue'

// Asks one follow-up on its own unless someone takes over
const WIDTH = 880
const frame = ref<HTMLElement>()
const chat = ref<InstanceType<typeof RevenueChat>>()
let touched = false
function touch() {
  touched = true
}
let timer: ReturnType<typeof setTimeout> | undefined

onMounted(() => {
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
})
</script>

<template>
  <div ref="frame" class="py-3 min-[641px]:p-6" @pointerdown="touch" @focusin="touch">
    <!-- Laid out at 880 × 760 and zoomed to the preview; narrow previews show the chat at full size -->
    <ZoomFrame :width="WIDTH" :stack-below="560">
      <div class="rcd">
        <RevenueChat ref="chat" />
      </div>
    </ZoomFrame>
  </div>
</template>

<style>
.rcd { height: 760px; }
@container (width < 560px) { .rcd { height: 680px; } }
</style>

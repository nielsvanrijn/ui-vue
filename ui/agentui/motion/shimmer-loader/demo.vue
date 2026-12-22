<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ShimmerText from './ShimmerText.vue'
import Skeleton from './Skeleton.vue'

const loading = ref(true)
let timer: ReturnType<typeof setTimeout> | undefined

// Loops like the original preview: skeletons for 2.5 s, the card for 3.2 s
function load() {
  clearTimeout(timer)
  loading.value = true
  timer = setTimeout(() => {
    loading.value = false
    timer = setTimeout(load, 3200)
  }, 2500)
}
onMounted(load)
onBeforeUnmount(() => clearTimeout(timer))

const tiles = ['from-[#ffd6a8] to-[#ff9f6b]', 'from-[#c7d7ff] to-[#8aa7ff]', 'from-[#cdeccf] to-[#7fcf9a]']
</script>

<template>
  <div class="shmd mx-auto grid w-[320px] max-w-full gap-3.5">
    <div class="flex items-center justify-between gap-3 px-0.5">
      <ShimmerText class="text-sm font-medium">
        Generating summary…
      </ShimmerText>
      <button type="button" class="shmd-btn h-[30px] rounded-[9px] px-3 text-[12.5px] font-medium" @click="load">
        Reload
      </button>
    </div>
    <div class="shmd-card grid gap-3.5 rounded-2xl border p-4" :aria-busy="loading">
      <template v-if="loading">
        <div class="flex items-center gap-2.5">
          <Skeleton circle :width="36" />
          <div class="grid gap-1.5">
            <Skeleton :width="96" :height="10" :radius="5" />
            <Skeleton :width="64" :height="8" :radius="4" />
          </div>
        </div>
        <div class="grid gap-2.5 py-1">
          <Skeleton :height="10" :radius="5" />
          <Skeleton width="72%" :height="10" :radius="5" />
        </div>
        <div class="grid grid-cols-3 gap-2">
          <Skeleton v-for="i in 3" :key="i" :height="56" :radius="10" />
        </div>
      </template>
      <div v-else class="shmd-in grid gap-3.5">
        <div class="flex items-center gap-2.5">
          <span class="grid size-9 place-items-center rounded-full bg-linear-135 from-[#a5b4fc] to-[#6366f1] text-xs font-semibold text-white">MC</span>
          <div class="grid gap-1.5">
            <span class="text-[13px]/[14px] font-semibold">Maya Chen</span>
            <span class="text-[11.5px]/3 text-[#8f8f8f]">Product design · 2h</span>
          </div>
        </div>
        <p class="shmd-text m-0 text-[13px]/[18px]">
          New onboarding flow is live – activation is up 18% in the first week.
        </p>
        <div class="grid grid-cols-3 gap-2">
          <span v-for="t in tiles" :key="t" class="shmd-tile h-14 rounded-[10px] bg-linear-135" :class="t" />
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.shmd { color: #171717; }
.dark .shmd { color: #ededed; }
.shmd-btn { background: #fff; box-shadow: 0 0 0 1px #e5e5e5; cursor: pointer; }
.dark .shmd-btn { background: #2c2c30; box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.1); }
.shmd-card { background: #fff; border-color: #e5e5e5; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06); }
.dark .shmd-card { background: #232326; border-color: rgba(255, 255, 255, 0.08); }
.shmd-text { color: #404040; }
.dark .shmd-text { color: #c4c4c4; }
.dark .shmd-tile { opacity: 0.85; }
.shmd-in { animation: shmd-in 0.4s cubic-bezier(0.22, 1, 0.36, 1) backwards; }
@keyframes shmd-in {
  from { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .shmd-in { animation: none; }
}
</style>

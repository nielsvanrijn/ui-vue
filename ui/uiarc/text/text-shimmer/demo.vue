<script setup lang="ts">
import { ref } from 'vue'
import TextShimmer from './TextShimmer.vue'

const busy = ref(true)
</script>

<template>
  <div class="mx-auto grid w-full justify-items-center gap-4.5 text-center">
    <div class="text-[15px]/6 font-medium tracking-[-0.15px] text-highlighted" aria-live="polite">
      <TextShimmer :text="busy ? 'Sorting your photos' : 'Photos sorted'" :active="busy" class="block" />
    </div>
    <button
      type="button"
      class="relative grid h-8 w-27 cursor-pointer place-items-center rounded-[13px] bg-(--arc-accent) text-[13px] font-medium text-white outline-offset-2 outline-(--arc-accent-strong)/72 transition duration-140 ease-(--arc-ease-standard) select-none hover:bg-[color-mix(in_oklab,var(--arc-accent),black_9%)] dark:hover:bg-[color-mix(in_oklab,var(--arc-accent),white_8%)] focus-visible:outline-2 active:scale-97 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-1.5"
      @click="busy = !busy"
    >
      <Transition
        enter-active-class="transition duration-180 ease-(--arc-ease-enter) motion-reduce:transition-none"
        enter-from-class="opacity-0"
        leave-active-class="transition duration-80 motion-reduce:hidden"
        leave-to-class="opacity-0"
      >
        <span :key="`${busy}`" class="[grid-area:1/1]">{{ busy ? 'Finish' : 'Start again' }}</span>
      </Transition>
    </button>
  </div>
</template>

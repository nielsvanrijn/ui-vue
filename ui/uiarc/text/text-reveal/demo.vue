<script setup lang="ts">
import { ref } from 'vue'
import TextReveal from './TextReveal.vue'

const round = ref(0)
</script>

<template>
  <div class="mx-auto grid w-full justify-items-center gap-5 text-center">
    <TextReveal :key="round" as="h3" text="A quiet walk after rain" class="text-xl/5.5 font-medium tracking-[-0.4px]" />
    <button
      type="button"
      class="relative flex h-8 cursor-pointer items-center gap-2 rounded-[13px] bg-(--arc-accent) px-3.25 text-[13px] font-medium text-white outline-offset-2 outline-(--arc-accent-strong)/72 transition duration-140 ease-(--arc-ease-standard) select-none hover:bg-[color-mix(in_oklab,var(--arc-accent),black_9%)] dark:hover:bg-[color-mix(in_oklab,var(--arc-accent),white_8%)] focus-visible:outline-2 active:scale-97 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-1.5"
      @click="round++"
    >
      <UIcon name="i-hugeicons-rotate-ccw" class="size-4 [--icon-stroke:1.6]" />
      Replay
    </button>
  </div>
</template>

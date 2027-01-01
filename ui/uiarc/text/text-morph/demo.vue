<script setup lang="ts">
import { ref } from 'vue'
import TextMorph from './TextMorph.vue'

const LABELS = ['Deliver', 'Delivering', 'Delivered']
const step = ref(0)
</script>

<template>
  <div class="mx-auto grid w-full justify-items-center gap-5 text-center">
    <div class="text-xl/6.5 font-medium tracking-[-0.4px] text-highlighted" aria-live="polite">
      <TextMorph :text="LABELS[step]!" />
    </div>
    <button
      type="button"
      class="relative flex h-8 cursor-pointer items-center gap-2 rounded-[13px] bg-(--arc-accent) px-3.25 text-[13px] font-medium text-white outline-offset-2 outline-(--arc-accent-strong)/72 transition duration-140 ease-(--arc-ease-standard) select-none hover:bg-[color-mix(in_oklab,var(--arc-accent),black_9%)] dark:hover:bg-[color-mix(in_oklab,var(--arc-accent),white_8%)] focus-visible:outline-2 active:scale-97 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-1.5"
      @click="step = (step + 1) % LABELS.length"
    >
      Next status
      <UIcon name="i-hugeicons-arrow-right-02" class="size-4 [--icon-stroke:1.6]" />
    </button>
  </div>
</template>

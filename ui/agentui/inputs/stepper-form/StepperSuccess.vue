<script setup lang="ts">
import { onMounted, ref } from 'vue'

defineProps<{
  heading: string
  description?: string
}>()

const head = ref<HTMLElement>()
onMounted(() => head.value?.focus({ preventScroll: true }))
</script>

<template>
  <div class="flex flex-col items-center pt-4 pb-2 text-center">
    <span class="stp-pop grid size-9 place-items-center rounded-full bg-[var(--stp-green-bg)] text-[var(--stp-green)]" aria-hidden="true">
      <svg class="size-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path class="stp-success-tick" d="M5.5 12.5l4 4L18.5 8" pathLength="1" /></svg>
    </span>
    <h2 ref="head" class="stp-rise mt-3 mb-0 rounded-md text-[15px] leading-6 font-medium text-[var(--stp-strong)] outline-none" style="animation-delay: 220ms" tabindex="-1">
      {{ heading }}
    </h2>
    <p v-if="description" class="stp-rise m-0 text-[var(--stp-muted)]" style="animation-delay: 290ms">
      {{ description }}
    </p>
    <div v-if="$slots.default" class="stp-rise mt-4 flex gap-2" style="animation-delay: 360ms">
      <slot />
    </div>
  </div>
</template>

<style>
.stp-pop { animation: stp-pop 520ms cubic-bezier(0.34, 1.56, 0.64, 1) 120ms backwards; }
.stp-success-tick { stroke-dasharray: 1; animation: stp-draw 360ms cubic-bezier(0.22, 1, 0.36, 1) 320ms backwards; }
.stp-rise { animation: stp-in 340ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
@keyframes stp-pop { from { opacity: 0; transform: scale(0.4); } }
</style>

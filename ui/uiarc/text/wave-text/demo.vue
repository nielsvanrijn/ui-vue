<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import WaveText from './WaveText.vue'
import type { WaveTextVariant } from './wave'

const VARIANTS: { id: WaveTextVariant, label: string }[] = [
  { id: 'wave', label: 'Wave' },
  { id: 'bounce', label: 'Bounce' },
  { id: 'scatter', label: 'Scatter' },
]
const variant = ref<WaveTextVariant>('wave')
const title = useTemplateRef<InstanceType<typeof WaveText>>('title')

async function pick(to: WaveTextVariant) {
  variant.value = to
  await nextTick()
  title.value?.play()
}
</script>

<template>
  <div class="mx-auto grid w-full max-w-160 justify-items-center gap-10 py-6">
    <WaveText ref="title" as="p" text="Follow the tide" :variant="variant" :amplitude="0.34" :stagger="0.014" class="text-center text-[32px]/[35.2px] font-medium tracking-[-0.96px] text-highlighted" />
    <div class="relative grid w-65 grid-cols-3 rounded-full border border-default/50 p-0.75" role="group" aria-label="Motion">
      <span
        class="absolute inset-y-0.75 left-0.75 w-[calc((100%-6px)/3)] rounded-full bg-default shadow-(--arc-shadow-resting) ring ring-default/50 transition-transform duration-240 ease-(--arc-ease-spring) motion-reduce:transition-none"
        :style="{ transform: `translateX(${VARIANTS.findIndex(v => v.id === variant) * 100}%)` }"
        aria-hidden="true"
      />
      <button
        v-for="v in VARIANTS"
        :key="v.id"
        type="button"
        class="relative h-8 cursor-pointer rounded-full px-3.5 text-[13px] text-toned dark:text-muted outline-offset-2 outline-(--arc-accent-strong)/72 transition-colors duration-140 hover:text-highlighted focus-visible:outline-2 aria-pressed:text-(--arc-link)"
        :aria-pressed="variant === v.id"
        @click="pick(v.id)"
      >
        {{ v.label }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ModelPicker, { type PickerEffort, type PickerModel } from './ModelPicker.vue'

const models: PickerModel[] = [
  { id: 'opus', name: 'Opus 5.5', description: 'Hardest problems', speed: 2, quality: 5, cost: 5, latencyMs: 2100, pricePerM: 25 },
  { id: 'sonnet', name: 'Sonnet 5.5', description: 'Everyday work', speed: 4, quality: 4, cost: 3, latencyMs: 900, pricePerM: 15 },
  { id: 'haiku', name: 'Haiku 5.5', description: 'Quick and light', speed: 5, quality: 3, cost: 1, latencyMs: 400, pricePerM: 4 },
  { id: 'auto', name: 'Auto', description: 'Picks per message', icon: 'i-lucide-sparkle' },
]

const model = ref('sonnet')
const thinking = ref(false)
const effort = ref<PickerEffort>('medium')
const open = ref(true)
const picker = ref<InstanceType<typeof ModelPicker>>()

// Plays a short tour until someone takes over
const steps: [number, () => void][] = [
  [600, () => picker.value?.point('opus')],
  [2400, () => picker.value?.point('haiku')],
  [1000, () => picker.value?.point('opus')],
  [1000, () => { picker.value?.point(null); thinking.value = true }],
  [1500, () => (effort.value = 'high')],
  [1400, () => picker.value?.point('opus')],
  [900, () => picker.value?.pick('opus')],
  [3200, () => { model.value = 'sonnet'; thinking.value = false; effort.value = 'medium' }],
  [900, () => (open.value = true)],
]
let timer: ReturnType<typeof setTimeout> | undefined
let touched = false
function run(i = 0) {
  if (touched) return
  const [wait, act] = steps[i % steps.length]!
  timer = setTimeout(() => {
    if (touched) return
    act()
    run(i + 1)
  }, wait)
}
function stop() {
  touched = true
  clearTimeout(timer)
}
onMounted(() => run())
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="flex min-h-[520px] justify-center py-10" @pointerdown="stop" @keydown="stop">
    <div class="h-fit w-full max-w-[360px] rounded-2xl bg-default p-3 ring ring-default" @pointerenter="stop">
      <p class="m-0 px-1.5 pt-0.5 pb-4 text-[13px]/5 text-dimmed">
        Ask anything...
      </p>
      <div class="flex items-center justify-between">
        <ModelPicker
          ref="picker"
          v-model="model"
          v-model:thinking="thinking"
          v-model:effort="effort"
          v-model:open="open"
          :models="models"
        />
        <UButton icon="i-lucide-arrow-up" color="neutral" size="sm" aria-label="Send" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ModelPicker, { type PickerEffort, type PickerModel } from './ModelPicker.vue'

const models: PickerModel[] = [
  { id: 'opus', name: 'Opus 5.5', description: 'Hardest problems', speed: 2, quality: 5, cost: 5, latencyMs: 2100, pricePerM: 25 },
  { id: 'sonnet', name: 'Sonnet 5.5', description: 'Everyday work', speed: 4, quality: 4, cost: 3, latencyMs: 900, pricePerM: 15 },
  { id: 'haiku', name: 'Haiku 5.5', description: 'Quick and light', speed: 5, quality: 3, cost: 1, latencyMs: 400, pricePerM: 4 },
  { id: 'auto', name: 'Auto', description: 'Picks per message', icon: 'i-lucide-sparkle' },
]

const solid = (svg: string) => svg.replaceAll('fill="none"', 'fill="currentColor"')

const model = ref('sonnet')
const thinking = ref(false)
const effort = ref<PickerEffort>('medium')
const open = ref(false)
const picker = ref<InstanceType<typeof ModelPicker>>()

// Plays a short tour until someone takes over
const steps: [number, () => void][] = [
  [330, () => (open.value = true)],
  [820, () => picker.value?.point('opus')],
  [2800, () => picker.value?.point('haiku')],
  [1210, () => picker.value?.point('opus')],
  [1290, () => { picker.value?.point(null); thinking.value = true }],
  [1410, () => (effort.value = 'high')],
  [1420, () => picker.value?.point('opus')],
  [1090, () => picker.value?.pick('opus')],
  [3190, () => { model.value = 'sonnet'; thinking.value = false; effort.value = 'medium' }],
  [360, () => {}],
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
  <div class="flex min-h-[470px] justify-center py-5" @pointerdown="stop" @keydown="stop">
    <div class="mpd" @pointerenter="stop">
      <p class="mpd-hint">
        Ask anything…
      </p>
      <div class="flex items-center justify-between gap-2">
        <ModelPicker
          ref="picker"
          v-model="model"
          v-model:thinking="thinking"
          v-model:effort="effort"
          v-model:open="open"
          :models="models"
        >
          <!-- A filled glyph for Auto, like the original's -->
          <template #icon="{ model: m }">
            <UIcon v-if="m.icon" :name="m.icon" :customize="solid" class="size-[9px]" />
            <template v-else>{{ m.name.charAt(0) }}</template>
          </template>
        </ModelPicker>
        <button type="button" class="mpd-send" aria-label="Send">
          <UIcon name="i-lucide-arrow-up" class="size-4" />
        </button>
      </div>
    </div>
  </div>
</template>

<style>
.mpd {
  width: 100%;
  max-width: 360px;
  height: fit-content;
  padding: 14px 10px 10px;
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  font-size: 13px;
}
.dark .mpd {
  background: #1c1c1e;
  box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
}
.mpd-hint {
  margin: 0;
  padding: 0 4px 14px;
  line-height: 20px;
  color: rgb(0 0 0 / 0.27);
}
.dark .mpd-hint { color: rgb(255 255 255 / 0.3); }
.mpd-send {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  background: rgb(0 0 0 / 0.88);
  color: #fcfcfc;
  cursor: pointer;
}
.dark .mpd-send { background: rgb(255 255 255 / 0.92); color: #161618; }
</style>

<script setup lang="ts">
import { onBeforeUnmount, ref, useTemplateRef } from 'vue'
import ElectricSparksGpt2 from './ElectricSparksGpt2.vue'

const power = ref(false)
const charge = ref(64)
const button = useTemplateRef<InstanceType<typeof ElectricSparksGpt2>>('button')
const card = useTemplateRef<InstanceType<typeof ElectricSparksGpt2>>('card')

function deploy() {
  button.value?.trigger()
}

function overload() {
  charge.value = charge.value >= 100 ? 12 : Math.min(100, charge.value + 22)
  card.value?.trigger()
}

const hold = useTemplateRef<InstanceType<typeof ElectricSparksGpt2>>('hold')
const level = ref(0)
let frame = 0

function begin(e: KeyboardEvent | PointerEvent) {
  if (frame) return
  if ('pointerId' in e) {
    if (e.button !== 0) return
    const button = e.currentTarget as HTMLElement
    button.setPointerCapture(e.pointerId)
  }
  else if (e.repeat) return
  const start = performance.now()
  function step(now: number) {
    level.value = Math.max(0, Math.min(1, (now - start) / 1400))
    if (level.value === 1) {
      frame = 0
      hold.value?.setCharge(0)
      hold.value?.trigger(undefined, { intensity: 1.6 })
      level.value = 0
      return
    }
    hold.value?.setCharge(level.value)
    frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)
}

function release() {
  if (!frame) return
  cancelAnimationFrame(frame)
  frame = 0
  hold.value?.setCharge(0)
  if (level.value > 0.06) hold.value?.trigger(undefined, { preset: 'fizzle' })
  level.value = 0
}

onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<template>
  <div class="flex flex-col items-center gap-16">
    <div class="flex flex-wrap items-center justify-center gap-12">
      <ElectricSparksGpt2 :trigger-on="power" target="button">
        <USwitch v-model="power" size="xl" label="Power" />
      </ElectricSparksGpt2>

      <ElectricSparksGpt2 ref="button" color="var(--ui-warning)">
        <UButton label="Deploy" icon="i-lucide-zap" color="neutral" variant="outline" @click="deploy" />
      </ElectricSparksGpt2>
    </div>

    <ElectricSparksGpt2 ref="card" :intensity="1.4" color="var(--ui-info)">
      <div class="w-64 rounded-xl border border-default bg-elevated/50 p-4">
        <div class="flex items-center justify-between">
          <span class="text-sm font-medium text-highlighted">Capacitor</span>
          <span class="text-xs tabular-nums text-muted">{{ charge }}%</span>
        </div>
        <UProgress v-model="charge" size="sm" color="info" class="mt-3" />
        <UButton label="Overload" size="sm" color="neutral" variant="soft" block class="mt-4" @click="overload" />
      </div>
    </ElectricSparksGpt2>

    <ElectricSparksGpt2 ref="hold" color="#a477ff">
      <UButton
        class="relative isolate touch-none overflow-hidden select-none"
        color="neutral"
        variant="outline"
        icon="i-lucide-battery-charging"
        @pointerdown="begin"
        @pointerup="release"
        @pointercancel="release"
        @lostpointercapture="release"
        @keydown.space.enter.prevent="begin"
        @keyup.space.enter.prevent="release"
        @blur="release"
        @contextmenu.prevent
      >
        <span aria-hidden="true" class="absolute inset-y-0 left-0 -z-10 bg-violet-500/25" :style="{ width: `${level * 100}%` }" />
        Hold to charge
      </UButton>
    </ElectricSparksGpt2>
  </div>
</template>

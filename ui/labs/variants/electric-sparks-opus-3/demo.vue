<script setup lang="ts">
import { onBeforeUnmount, ref, useTemplateRef } from 'vue'
import ElectricSparksOpus3 from './ElectricSparksOpus3.vue'

const power = ref(false)
const charge = ref(64)
const button = useTemplateRef<InstanceType<typeof ElectricSparksOpus3>>('button')
const card = useTemplateRef<InstanceType<typeof ElectricSparksOpus3>>('card')
const hold = useTemplateRef<InstanceType<typeof ElectricSparksOpus3>>('hold')

function deploy() {
  button.value?.trigger()
}

function overload() {
  charge.value = charge.value >= 100 ? 12 : Math.min(100, charge.value + 22)
  card.value?.trigger()
}

// Hold to discharge: the level rises while held and drains on release
const HOLD = 1600
const level = ref(0)
const discharged = ref(false)
let held = false
let raf = 0
let last = 0
let reset: ReturnType<typeof setTimeout> | undefined

function loop(now: number) {
  const dt = now - last
  last = now
  level.value = held ? Math.min(1, level.value + dt / HOLD) : Math.max(0, level.value - dt / 300)
  if (level.value >= 1) {
    held = false
    raf = 0
    level.value = 0
    discharged.value = true
    hold.value?.setCharge(0)
    hold.value?.trigger(undefined, { preset: 'trace', intensity: 1.8 })
    hold.value?.trigger(undefined, { preset: 'burst', intensity: 2 })
    reset = setTimeout(() => discharged.value = false, 1400)
    return
  }
  hold.value?.setCharge(held ? level.value : level.value * 0.5)
  raf = level.value > 0 || held ? requestAnimationFrame(loop) : 0
}

function press() {
  if (held || discharged.value) return
  held = true
  if (raf) return
  last = performance.now()
  raf = requestAnimationFrame(loop)
}

function release() {
  if (held && level.value > 0.12) hold.value?.trigger(undefined, { preset: 'fizzle', intensity: 0.4 + level.value })
  held = false
}

onBeforeUnmount(() => {
  clearTimeout(reset)
  cancelAnimationFrame(raf)
})
</script>

<template>
  <div class="flex flex-col items-center gap-12">
    <div class="flex flex-wrap items-center justify-center gap-12">
      <ElectricSparksOpus3 :trigger-on="power" target="button">
        <USwitch v-model="power" size="xl" label="Power" />
      </ElectricSparksOpus3>

      <ElectricSparksOpus3 ref="button" color="var(--ui-warning)">
        <UButton label="Deploy" icon="i-lucide-zap" color="neutral" variant="outline" @click="deploy" />
      </ElectricSparksOpus3>
    </div>

    <ElectricSparksOpus3 ref="card" :intensity="1.4" color="var(--ui-info)">
      <div class="w-64 rounded-xl border border-default bg-elevated/50 p-4">
        <div class="flex items-center justify-between">
          <span class="text-sm font-medium text-highlighted">Capacitor</span>
          <span class="text-xs tabular-nums text-muted">{{ charge }}%</span>
        </div>
        <UProgress v-model="charge" size="sm" color="info" class="mt-3" />
        <UButton label="Overload" size="sm" color="neutral" variant="soft" block class="mt-4" @click="overload" />
      </div>
    </ElectricSparksOpus3>

    <ElectricSparksOpus3 ref="hold" color="var(--ui-error)">
      <UButton
        :label="discharged ? 'Discharged' : 'Hold to discharge'"
        :icon="discharged ? 'i-lucide-check' : 'i-lucide-battery-charging'"
        color="error"
        variant="outline"
        class="w-44 touch-none justify-center select-none"
        @pointerdown="press"
        @pointerup="release"
        @pointerleave="release"
        @pointercancel="release"
        @keydown.space.enter.prevent="press"
        @keyup.space.enter.prevent="release"
        @blur="release"
        @contextmenu.prevent
      />
    </ElectricSparksOpus3>
  </div>
</template>

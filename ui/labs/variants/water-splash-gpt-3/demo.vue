<script setup lang="ts">
import { onBeforeUnmount, ref, useTemplateRef } from 'vue'
import WaterSplashGpt3 from './WaterSplashGpt3.vue'

const sprinklers = ref(false)
const moisture = ref(38)
const button = useTemplateRef<InstanceType<typeof WaterSplashGpt3>>('button')
const card = useTemplateRef<InstanceType<typeof WaterSplashGpt3>>('card')

let reset: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(reset))

function hydrate() {
  button.value?.trigger()
}

function water() {
  moisture.value = Math.min(100, moisture.value + 20)
  card.value?.trigger(undefined, { preset: moisture.value >= 100 ? 'drip' : 'rain' })
  if (moisture.value >= 100) {
    clearTimeout(reset)
    reset = setTimeout(() => (moisture.value = 18), 1600)
  }
}

function mist(e: MouseEvent) {
  card.value?.trigger({ x: e.clientX, y: e.clientY }, { preset: 'ripple' })
}
</script>

<template>
  <div class="flex flex-col items-center gap-12">
    <div class="flex flex-wrap items-center justify-center gap-12">
      <WaterSplashGpt3 :trigger-on="sprinklers" :preset="sprinklers ? 'splash' : 'drip'" target="button">
        <USwitch v-model="sprinklers" size="xl" label="Sprinklers" />
      </WaterSplashGpt3>

      <WaterSplashGpt3 ref="button">
        <UButton label="Hydrate" icon="i-lucide-droplet" color="neutral" variant="outline" @click="hydrate" />
      </WaterSplashGpt3>
    </div>

    <WaterSplashGpt3 ref="card" :spread="72">
      <div class="w-64 rounded-xl border border-default bg-elevated/50 p-4">
        <div class="flex items-center justify-between">
          <span class="text-sm font-medium text-highlighted">Monstera</span>
          <span class="text-xs tabular-nums text-muted">{{ moisture }}% moist</span>
        </div>
        <UProgress v-model="moisture" size="sm" color="info" class="mt-3" />
        <div class="mt-4 flex gap-2">
          <UButton label="Water" icon="i-lucide-cloud-rain" size="sm" color="neutral" variant="soft" block class="flex-1" @click="water" />
          <UButton label="Mist" icon="i-lucide-spray-can" size="sm" color="neutral" variant="ghost" @click="mist" />
        </div>
      </div>
    </WaterSplashGpt3>
  </div>
</template>

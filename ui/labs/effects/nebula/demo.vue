<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import Nebula from './Nebula.vue'

const stargazing = ref(false)
const exposure = ref(40)
const button = useTemplateRef<InstanceType<typeof Nebula>>('button')
const card = useTemplateRef<InstanceType<typeof Nebula>>('card')

const seconds = computed(() => Math.round(exposure.value * 1.2))

function launch() {
  button.value?.trigger()
}

function capture(e: MouseEvent) {
  card.value?.trigger({ x: e.clientX, y: e.clientY }, { preset: 'supernova', intensity: 0.6 + exposure.value / 100 })
}
</script>

<template>
  <div class="flex flex-col items-center gap-20 min-[641px]:gap-24">
    <div class="flex flex-col items-center gap-20 min-[641px]:flex-row min-[641px]:gap-28">
      <Nebula :trigger-on="stargazing" :preset="stargazing ? 'galaxy' : 'collapse'" target="button">
        <USwitch v-model="stargazing" size="xl" label="Stargazing" />
      </Nebula>

      <Nebula ref="button" preset="supernova">
        <UButton label="Launch" icon="i-lucide-orbit" color="neutral" variant="outline" @click="launch" />
      </Nebula>
    </div>

    <Nebula ref="card" :drift="exposure / 100" :spread="90">
      <div class="w-60 rounded-xl border border-default bg-elevated/50 p-4 min-[641px]:w-64">
        <div class="flex items-center justify-between">
          <span class="text-sm font-medium text-highlighted">Deep field</span>
          <span class="text-xs tabular-nums text-muted">{{ seconds }} s exposure</span>
        </div>
        <USlider v-model="exposure" :step="5" size="sm" color="neutral" class="mt-4" aria-label="Exposure" />
        <UButton label="Capture" icon="i-lucide-telescope" size="sm" color="neutral" variant="soft" block class="mt-4" @click="capture" />
      </div>
    </Nebula>
  </div>
</template>

<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import Topography from './Topography.vue'

const density = ref(12)
const speed = ref(1)
const survey = ref(false)
const map = useTemplateRef<InstanceType<typeof Topography>>('map')

function dropPin(e: MouseEvent) {
  map.value?.trigger(undefined, { preset: 'rise', target: e.currentTarget as Element })
}
</script>

<template>
  <div class="mx-auto w-full max-w-6xl">
    <Topography
      ref="map"
      :density="density"
      :speed="speed"
      :survey="survey"
      clear="[data-clear]"
      class="flex min-h-104 flex-col items-center justify-center rounded-2xl border border-default bg-default px-6 py-16 text-center min-[641px]:min-h-116"
    >
      <h2 data-clear class="max-w-xl text-3xl font-semibold tracking-tight text-balance text-highlighted min-[641px]:text-5xl">
        Find the higher ground
      </h2>
      <p data-clear class="mt-4 max-w-sm text-sm text-balance text-muted min-[641px]:text-base">
        Routes, huts and water for every trail in the Alps, also without a signal.
      </p>
      <!-- Solid behind the button, whose hover colour lets the lines through -->
      <span class="mt-12 inline-flex rounded-md bg-default">
        <UButton label="Drop a pin" icon="i-lucide-map-pin" size="lg" color="neutral" @click="dropPin" />
      </span>
    </Topography>

    <div class="mt-5 flex flex-col gap-4 px-1 min-[641px]:flex-row min-[641px]:gap-10">
      <div class="flex flex-1 items-center gap-3">
        <span class="w-14 text-xs text-muted">Density</span>
        <USlider v-model="density" :min="4" :max="28" size="sm" color="neutral" aria-label="Density" />
        <span class="w-7 text-right text-xs tabular-nums text-muted">{{ density }}</span>
      </div>
      <div class="flex flex-1 items-center gap-3">
        <span class="w-14 text-xs text-muted">Speed</span>
        <USlider v-model="speed" :min="0" :max="4" :step="0.25" size="sm" color="neutral" aria-label="Speed" />
        <span class="w-7 text-right text-xs tabular-nums text-muted">{{ speed }}×</span>
      </div>
      <USwitch v-model="survey" label="Survey" size="sm" color="neutral" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import Caustics from './Caustics.vue'
import type { CausticsPreset } from './useCaustics'

const SWATCHES = [
  { value: '#56cfe1', label: 'Lagoon' },
  { value: '#5b9dff', label: 'Deep blue' },
  { value: '#5fd6a4', label: 'Sea green' },
  { value: '#f2b56b', label: 'Evening sun' },
]
const PRESETS: { value: CausticsPreset, label: string }[] = [
  { value: 'calm', label: 'Calm' },
  { value: 'bright', label: 'Bright' },
]

const color = ref('#56cfe1')
const speed = ref(1)
const scale = ref(1)
const seed = ref(1)
const hold = ref(true)
const booked = ref(false)
const water = useTemplateRef<InstanceType<typeof Caustics>>('water')
</script>

<template>
  <div class="flex w-full flex-col items-center">
    <Caustics ref="water" :color="color" :speed="speed" :scale="scale" :seed="seed" :hold="hold">
      <article class="flex w-72 flex-col rounded-3xl bg-white p-6 shadow-xl ring-1 shadow-black/5 ring-black/5 min-[641px]:w-84 min-[641px]:p-7 dark:bg-[#0d1c22] dark:shadow-black/40 dark:ring-white/10">
        <p class="text-sm text-toned">
          Saturday 14 March, 09:30
        </p>
        <h3 class="mt-24 text-2xl font-semibold tracking-tight text-highlighted min-[641px]:mt-32">
          Morning in the thermal pool
        </h3>
        <p class="mt-2 text-sm text-pretty text-toned">
          Ninety minutes in 36 °C spring water, with a robe, towels and tea afterwards.
        </p>
        <div class="mt-7 flex items-center justify-between gap-4">
          <p class="text-sm text-toned">
            <span class="text-lg font-semibold text-highlighted tabular-nums">€ 48</span> per person
          </p>
          <UButton :label="booked ? 'Cancel' : 'Book'" size="lg" color="neutral" :variant="booked ? 'outline' : 'solid'" class="relative z-20 rounded-full px-5" @click="booked = !booked" />
        </div>
        <p class="sr-only" role="status">
          {{ booked ? 'Booked' : '' }}
        </p>
      </article>
    </Caustics>

    <div class="mt-12 flex max-w-xl flex-wrap items-center justify-center gap-x-6 gap-y-4">
      <div class="flex items-center gap-2">
        <UButton v-for="p in PRESETS" :key="p.value" :label="p.label" size="sm" color="neutral" variant="outline" @click="water?.trigger(undefined, { preset: p.value })" />
      </div>
      <div class="flex items-center gap-1" role="group" aria-label="Water colour">
        <button
          v-for="s in SWATCHES"
          :key="s.value"
          type="button"
          class="grid size-7 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-inverted"
          :aria-label="s.label"
          :aria-pressed="color === s.value"
          @click="color = s.value"
        >
          <span class="size-4.5 rounded-full outline-offset-2 outline-inverted" :class="color === s.value && 'outline-2'" :style="{ backgroundColor: s.value }" />
        </button>
      </div>
      <USwitch v-model="hold" label="Hold" size="sm" color="neutral" />
      <div class="flex w-full items-center justify-center gap-6">
        <label class="flex flex-1 items-center gap-3 text-xs text-muted">
          Speed
          <USlider v-model="speed" :min="0" :max="3" :step="0.1" size="sm" color="neutral" aria-label="Speed" />
        </label>
        <label class="flex flex-1 items-center gap-3 text-xs text-muted">
          Scale
          <USlider v-model="scale" :min="0.5" :max="2" :step="0.1" size="sm" color="neutral" aria-label="Scale" />
        </label>
        <UButton icon="i-lucide-dices" size="sm" color="neutral" variant="ghost" aria-label="Other water" @click="seed++" />
      </div>
    </div>
  </div>
</template>

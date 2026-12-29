<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { useLevel } from '../../../device'
import Lasers from './Lasers.vue'
import { LASERS_SUPPORT } from './support'
import type { LasersPreset } from './useLasers'

const SWATCHES = [
  { value: '#ffb84e', label: 'Warm amber' },
  { value: '#ff3b30', label: 'Red' },
  { value: '#2ee66b', label: 'Green' },
  { value: '#2f8cff', label: 'Blue' },
  { value: '#9b5cff', label: 'Violet' },
]
const PRESETS: { value: LasersPreset, label: string }[] = [
  { value: 'refract', label: 'Refract' },
  { value: 'hit', label: 'Hit' },
]

const color = ref('#ffb84e')
const hold = ref(false)
const preset = ref<LasersPreset>('refract')
const card = useTemplateRef<InstanceType<typeof Lasers>>('card')
const level = useLevel(() => LASERS_SUPPORT)

function choose(value: LasersPreset) {
  preset.value = value
  card.value?.trigger(undefined, { preset: value })
}

function toggleHold(on: boolean) {
  if (!on) return
  preset.value = 'refract'
  // After the hold prop has reached the effect
  requestAnimationFrame(() => card.value?.trigger(undefined, { preset: 'refract' }))
}
</script>

<template>
  <div class="stage-bleed relative flex min-h-(--stage-h-p) flex-col min-[641px]:min-h-(--stage-h)">
    <div class="lzd-sky absolute inset-0" aria-hidden="true" />

    <div class="flex flex-1 flex-col items-center justify-center gap-14 px-6 pt-14 pb-6 min-[861px]:flex-row min-[861px]:gap-32">
      <Lasers ref="card" :preset="preset" :color="color" :hold="hold" :angle="-14">
        <button type="button" :class="level !== 'full' && 'lzd-plain'" class="lzd-glass flex w-66 cursor-pointer flex-col rounded-2xl p-5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inverted min-[641px]:w-76 min-[641px]:p-6">
          <UIcon name="i-hugeicons-saturn-01" class="size-7 text-highlighted" />
          <span class="mt-9 text-base font-medium text-highlighted min-[641px]:mt-12">Leaving orbit at 21:40</span>
          <span class="mt-1 text-sm text-pretty text-toned">All systems are ready. Next stop: the outer rim of Saturn, in 14 months.</span>
        </button>
      </Lasers>

      <Lasers preset="hit" :color="color">
        <UButton label="Ping" icon="i-lucide-radar" size="xl" color="neutral" variant="outline" class="lzd-ping px-6 shadow-lg shadow-black/10 dark:bg-elevated dark:shadow-black/50 dark:hover:bg-accented" />
      </Lasers>
    </div>

    <div class="relative z-30 flex flex-wrap items-center justify-center gap-x-8 gap-y-4 px-4 pb-8">
      <div class="flex items-center gap-1" role="group" aria-label="Laser colour">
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
        <UPopover :content="{ side: 'top' }">
          <UButton icon="i-lucide-pipette" size="sm" color="neutral" variant="ghost" aria-label="Choose any colour" />
          <template #content>
            <UColorPicker v-model="color" class="p-3" />
          </template>
        </UPopover>
      </div>
      <div class="flex items-center gap-2">
        <UButton
          v-for="p in PRESETS"
          :key="p.value"
          :label="p.label"
          size="sm"
          color="neutral"
          :variant="p.value === preset ? 'solid' : 'outline'"
          :aria-pressed="p.value === preset"
          @click="choose(p.value)"
        />
      </div>
      <USwitch v-model="hold" label="Hold" color="neutral" @update:model-value="toggleHold" />
    </div>
  </div>
</template>

<style>
.lzd-sky {
  background:
    radial-gradient(60% 55% at 22% 30%, rgb(96 146 226 / 0.42), transparent 70%),
    radial-gradient(50% 60% at 80% 75%, rgb(160 130 220 / 0.24), transparent 70%);
}
.dark .lzd-sky {
  background:
    radial-gradient(55% 55% at 24% 34%, rgb(74 104 160 / 0.26), transparent 70%),
    radial-gradient(50% 60% at 82% 78%, rgb(98 76 150 / 0.18), transparent 70%),
    #0c0c0f;
}
.lzd-glass {
  background: linear-gradient(150deg, rgb(255 255 255 / 0.62), rgb(255 255 255 / 0.26) 50%, rgb(255 255 255 / 0.44));
  backdrop-filter: blur(14px) saturate(1.3);
  box-shadow:
    inset 0 0 0 1px rgb(255 255 255 / 0.75),
    inset 0 1px 0 0 #fff,
    0 0 0 1px rgb(20 30 60 / 0.09),
    0 1px 2px rgb(20 30 60 / 0.06),
    0 22px 44px -20px rgb(20 30 60 / 0.3);
}
.lzd-plain {
  backdrop-filter: none;
}
.dark .lzd-glass {
  background: linear-gradient(150deg, rgb(255 255 255 / 0.13), rgb(255 255 255 / 0.045) 48%, rgb(255 255 255 / 0.08));
  box-shadow:
    inset 0 0 0 1px rgb(255 255 255 / 0.12),
    inset 0 1px 0 0 rgb(255 255 255 / 0.22),
    0 24px 48px -20px rgb(0 0 0 / 0.7);
}
</style>

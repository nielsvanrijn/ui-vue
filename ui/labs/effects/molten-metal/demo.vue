<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import MoltenMetal from './MoltenMetal.vue'
import { LIQUIDS, type LiquidName } from './liquids'
import type { MoltenMetalPreset } from './useMoltenMetal'

const PRESETS: { value: MoltenMetalPreset, label: string }[] = [
  { value: 'calm', label: 'Calm' },
  { value: 'light', label: 'Light' },
  { value: 'grand', label: 'Grand' },
]
const SHOT = 27

const liquid = ref<LiquidName>('mercury')
const preset = ref<MoltenMetalPreset>('calm')
const seed = ref(3)
const main = useTemplateRef<InstanceType<typeof MoltenMetal>>('main')

const degrees = ref(93)
const steam = ref(false)
const left = ref(0)
let timer: ReturnType<typeof setInterval> | undefined

const note = computed(() => left.value
  ? `Brewing, ${left.value} ${left.value === 1 ? 'second' : 'seconds'} left`
  : steam.value ? 'Steam wand is ready' : '18 g in, 36 g out, 27 seconds')

function brew() {
  clearInterval(timer)
  left.value = left.value ? 0 : SHOT
  if (!left.value) return
  timer = setInterval(() => {
    left.value--
    if (left.value) return
    clearInterval(timer)
    main.value?.trigger()
  }, 1000)
}
onBeforeUnmount(() => clearInterval(timer))

function warm(by: number) {
  degrees.value = Math.min(96, Math.max(88, degrees.value + by))
}

function play(next: MoltenMetalPreset) {
  preset.value = next
  main.value?.trigger(undefined, { preset: next })
}
</script>

<template>
  <div class="stage-bleed flex min-h-(--stage-h-p) flex-col min-[641px]:min-h-(--stage-h)">
    <div class="flex flex-1 items-center justify-center px-4 pt-16 pb-10">
      <section class="flex w-76 flex-col items-center text-center min-[641px]:w-84" aria-label="Espresso machine">
        <p class="text-sm text-muted">
          Espresso machine
        </p>
        <h3 class="mt-1 text-xl font-semibold text-highlighted">
          Double shot
        </h3>
        <div class="mt-9 flex w-full items-center justify-between">
          <MoltenMetal :liquid="liquid" :preset="preset" :seed="seed + 10">
            <UButton icon="i-lucide-minus" color="neutral" aria-label="One degree cooler" class="size-13 justify-center rounded-full" @click="warm(-1)" />
          </MoltenMetal>
          <p class="text-6xl font-light tracking-tight text-highlighted tabular-nums">
            {{ degrees }}°
          </p>
          <MoltenMetal :liquid="liquid" :preset="preset" :seed="seed + 20">
            <UButton icon="i-lucide-plus" color="neutral" aria-label="One degree hotter" class="size-13 justify-center rounded-full" @click="warm(1)" />
          </MoltenMetal>
        </div>
        <p class="mt-9 text-sm text-muted tabular-nums">
          {{ note }}
        </p>
        <div class="mt-5 flex w-full items-center gap-4">
          <MoltenMetal ref="main" :liquid="liquid" :preset="preset" :seed="seed" class="flex-1">
            <UButton
              :label="left ? 'Stop' : 'Brew'"
              :icon="left ? 'i-lucide-square' : 'i-lucide-coffee'"
              color="neutral"
              class="h-16 flex-1 justify-center gap-2.5 rounded-full text-lg font-semibold"
              @click="brew"
            />
          </MoltenMetal>
          <MoltenMetal :liquid="liquid" :preset="preset" :seed="seed + 30">
            <UButton
              :icon="steam ? 'i-lucide-check' : 'i-lucide-wind'"
              color="neutral"
              aria-label="Steam"
              :aria-pressed="steam"
              class="size-16 justify-center rounded-[1.25rem]"
              @click="steam = !steam"
            />
          </MoltenMetal>
        </div>
      </section>
    </div>

    <div class="flex flex-wrap items-center justify-center gap-x-8 gap-y-4 px-4 pb-8">
      <div class="flex flex-wrap items-center justify-center gap-1" role="group" aria-label="Liquid">
        <button
          v-for="l in LIQUIDS"
          :key="l.name"
          type="button"
          class="grid size-7 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-inverted"
          :aria-label="l.label"
          :title="l.label"
          :aria-pressed="liquid === l.name"
          @click="liquid = l.name"
        >
          <span class="size-4.5 rounded-full outline-offset-2 outline-inverted" :class="liquid === l.name && 'outline-2'" :style="{ background: l.swatch }" />
        </button>
      </div>
      <div class="flex items-center gap-2" role="group" aria-label="Preset">
        <UButton
          v-for="p in PRESETS"
          :key="p.value"
          :label="p.label"
          size="sm"
          color="neutral"
          :variant="p.value === preset ? 'solid' : 'outline'"
          :aria-pressed="p.value === preset"
          @click="play(p.value)"
        />
      </div>
      <UButton icon="i-lucide-dices" size="sm" color="neutral" variant="ghost" aria-label="Other reflections" @click="seed++" />
    </div>
  </div>
</template>

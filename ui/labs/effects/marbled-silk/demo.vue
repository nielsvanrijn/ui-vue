<script setup lang="ts">
import { ref } from 'vue'
import MarbledSilk, { randomSeed, SILK_COLORS } from './MarbledSilk.vue'

const PALETTES: { label: string, colors: string[] }[] = [
  { label: 'Orchid', colors: SILK_COLORS },
  { label: 'Ember', colors: ['#ffd9a0', '#ff8a4c', '#c8321e', '#3a0a12', '#120a1f', '#7a2b52'] },
  { label: 'Lagoon', colors: ['#dff6ee', '#6fd3c7', '#1f7fa6', '#0b2545', '#071422', '#3aa57e'] },
  { label: 'Dusk', colors: ['#f6c9d8', '#b79af0', '#5b5bd6', '#1b1740', '#0b0a1c', '#e0785f'] },
  { label: 'Ink', colors: ['#f4f4f5', '#a1a1aa', '#27272a', '#09090b', '#52525b'] },
]
const MOST = 8

/** The ids keep a picker open while its colour changes */
let id = 0
const own = (colors: string[]) => colors.map(value => ({ id: id++, value }))
const colors = ref(own(SILK_COLORS))
const speed = ref(1)
const scale = ref(1)
const folds = ref(1)
const seed = ref(randomSeed())
const copied = ref(false)

const random = () => `#${Math.floor(Math.random() * 0xFFFFFF).toString(16).padStart(6, '0')}`

async function copy() {
  await navigator.clipboard.writeText(`:colors="[${colors.value.map(c => `'${c.value}'`).join(', ')}]" :seed="${seed.value}"`)
  copied.value = true
  setTimeout(() => (copied.value = false), 1500)
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-240 flex-col gap-6">
    <MarbledSilk
      :colors="colors.map(c => c.value)"
      :speed="speed"
      :scale="scale"
      :folds="folds"
      :seed="seed"
      class="flex h-110 flex-col justify-end rounded-3xl p-4 min-[641px]:h-130 min-[641px]:p-6"
    >
      <div class="max-w-80 rounded-2xl bg-default/90 p-5 backdrop-blur-md">
        <h3 class="text-lg font-semibold tracking-tight text-highlighted">
          Scarves from the Lyon workshop
        </h3>
        <p class="mt-1 text-sm text-pretty text-toned">
          Each one is dipped by hand, so no two patterns are alike.
        </p>
      </div>
    </MarbledSilk>

    <div class="flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Colours">
      <UPopover v-for="(c, i) in colors" :key="c.id" :content="{ side: 'bottom' }">
        <button
          type="button"
          class="size-9 cursor-pointer rounded-full ring ring-accented transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-inverted motion-reduce:transition-none"
          :aria-label="`Colour ${i + 1}: ${c.value}`"
          :style="{ background: c.value }"
        />
        <template #content>
          <div class="flex flex-col gap-3 p-3">
            <UColorPicker v-model="c.value" />
            <div class="flex items-center gap-2">
              <UInput v-model.lazy="c.value" size="sm" class="w-full font-mono" aria-label="Colour code" />
              <UButton icon="i-lucide-trash-2" size="sm" color="neutral" variant="ghost" aria-label="Remove colour" :disabled="colors.length < 3" @click="colors.splice(i, 1)" />
            </div>
          </div>
        </template>
      </UPopover>
      <UButton v-if="colors.length < MOST" icon="i-lucide-plus" color="neutral" variant="outline" class="size-9 justify-center rounded-full" aria-label="Add colour" @click="colors.push(...own([random()]))" />
    </div>

    <div class="flex flex-wrap items-center justify-center gap-2">
      <UButton v-for="p in PALETTES" :key="p.label" :label="p.label" size="sm" color="neutral" variant="outline" @click="colors = own(p.colors)" />
      <UButton icon="i-lucide-dices" size="sm" color="neutral" variant="ghost" aria-label="Other pattern" @click="seed = randomSeed()" />
      <UButton :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'" :label="copied ? 'Copied' : 'Copy props'" size="sm" color="neutral" variant="ghost" @click="copy" />
    </div>

    <div class="mx-auto grid w-full max-w-xl grid-cols-3 gap-6">
      <label class="flex flex-col gap-2 text-xs text-muted">
        Speed
        <USlider v-model="speed" :min="0" :max="3" :step="0.1" size="sm" color="neutral" aria-label="Speed" />
      </label>
      <label class="flex flex-col gap-2 text-xs text-muted">
        Size
        <USlider v-model="scale" :min="0.5" :max="2.5" :step="0.1" size="sm" color="neutral" aria-label="Size" />
      </label>
      <label class="flex flex-col gap-2 text-xs text-muted">
        Folds
        <USlider v-model="folds" :min="0" :max="1.5" :step="0.05" size="sm" color="neutral" aria-label="Folds" />
      </label>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { PRESETS } from './palette'

// Demo-only settings panel; a control shows only when its v-model is bound
const props = withDefaults(defineProps<{
  /** Swatch of the component's own colours, picked when the colour is '' */
  base: string
  speedMin?: number
  speedMax?: number
  /** Sit below the demo instead of floating over it */
  inline?: boolean
}>(), { speedMin: 4, speedMax: 60, inline: false })

const color = defineModel<string>('color', { default: '' })
const speed = defineModel<number>('speed')
const intensity = defineModel<number>('intensity')
const seed = defineModel<number>('seed')

const custom = ref('#d9488f')
const swatches = [{ name: 'Default', color: '' }, ...PRESETS]
const shuffle = () => (seed.value = Math.floor(Math.random() * 100))

// Hidden or shown for every gradient demo at once, remembered across visits
const KEY = 'ui-vue:gradient-settings'
const open = ref(true)
onMounted(() => {
  open.value = localStorage.getItem(KEY) !== 'hidden'
  watch(open, v => localStorage.setItem(KEY, v ? 'shown' : 'hidden'))
})
</script>

<template>
  <UButton
    v-if="!open"
    icon="i-lucide-sliders-horizontal"
    label="Settings"
    color="neutral"
    variant="outline"
    size="xs"
    :class="inline ? 'mx-auto mt-3 justify-self-center' : 'absolute right-3 bottom-3'"
    class="bg-default/85 backdrop-blur-md"
    :aria-expanded="false"
    @click="open = true"
  />
  <div v-else :class="inline ? 'relative mx-auto mt-3 w-full' : 'absolute inset-x-3 bottom-3 mx-auto'" class="flex max-w-[660px] flex-wrap items-center gap-x-5 gap-y-3 rounded-xl bg-default/85 py-3 ps-3.5 pe-10 text-xs text-muted ring ring-default backdrop-blur-md">
    <UButton
      icon="i-lucide-x"
      color="neutral"
      variant="ghost"
      size="xs"
      aria-label="Hide settings"
      :aria-expanded="true"
      class="absolute top-2 right-2"
      @click="open = false"
    />
    <div class="flex items-center gap-1.5" role="radiogroup" aria-label="Colour">
      <button
        v-for="p in swatches"
        :key="p.name"
        type="button"
        role="radio"
        :aria-checked="color === p.color"
        :aria-label="p.name"
        :title="p.name"
        class="size-5 rounded-full ring-offset-2 ring-offset-(--ui-bg) transition"
        :class="color === p.color ? 'ring-2 ring-(--ui-text-highlighted)' : 'ring-1 ring-default'"
        :style="{ background: p.color || props.base }"
        @click="color = p.color"
      />
      <UPopover>
        <button
          type="button"
          role="radio"
          :aria-checked="color === custom"
          aria-label="Custom colour"
          title="Custom colour"
          class="gst-custom size-5 rounded-full ring-offset-2 ring-offset-(--ui-bg) transition"
          :class="color === custom ? 'ring-2 ring-(--ui-text-highlighted)' : 'ring-1 ring-default'"
          @click="color = custom"
        />
        <template #content>
          <UColorPicker v-model="custom" class="p-2" @update:model-value="color = $event ?? ''" />
        </template>
      </UPopover>
    </div>

    <label v-if="speed !== undefined" class="flex min-w-[190px] flex-1 items-center gap-2.5">
      <span class="w-[58px] shrink-0">Speed</span>
      <USlider v-model="speed" :min="speedMin" :max="speedMax" :step="1" size="xs" color="neutral" aria-label="Seconds per loop" class="flex-1" />
      <span class="w-7 text-right tabular-nums text-default">{{ speed }}s</span>
    </label>

    <label v-if="intensity !== undefined" class="flex min-w-[190px] flex-1 items-center gap-2.5">
      <span class="w-[58px] shrink-0">Intensity</span>
      <USlider v-model="intensity" :min="0" :max="1" :step="0.05" size="xs" color="neutral" aria-label="Intensity" class="flex-1" />
      <span class="w-7 text-right tabular-nums text-default">{{ intensity.toFixed(2) }}</span>
    </label>

    <div v-if="seed !== undefined" class="flex items-center gap-2">
      <span>Seed</span>
      <span class="w-5 tabular-nums text-default">{{ seed }}</span>
      <UButton icon="i-lucide-shuffle" size="xs" color="neutral" variant="ghost" aria-label="New seed" @click="shuffle" />
    </div>
  </div>
</template>

<style>
.gst-custom {
  background: conic-gradient(from 90deg, #f2735b, #f2c94c, #8cc63f, #2fb5a8, #2f7fe0, #8b6cf0, #d9488f, #f2735b);
}
</style>

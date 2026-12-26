<script setup lang="ts">
import { computed, ref } from 'vue'
import GradientSettings from '../_demo/GradientSettings.vue'
import { css, hsl } from '../_demo/palette'
import GradientFloor from './GradientFloor.vue'

const color = ref('')
const speed = ref(3)
// The picked colour is the middle of the three; the crest and the base sit on neighbouring hues, as in the default
const colors = computed(() => {
  if (!color.value) return undefined
  const [h] = hsl(color.value)
  return [css(h + 28, 100, 50), css(h, 100, 50), css(h - 128, 100, 50)] as [string, string, string]
})
</script>

<template>
  <div class="grid w-full">
    <GradientFloor class="gfld-panel h-[360px] rounded-[20px]" :colors="colors" :speed="speed" />
    <GradientSettings v-model:color="color" v-model:speed="speed" base="#FF0055" :speed-min="1" :speed-max="12" inline />
  </div>
</template>

<style>
.gfld-panel { box-shadow: inset 0 0 0 1px #e5e5e5, 0 1px 2px rgba(0, 0, 0, 0.04); }
.dark .gfld-panel { box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08); }
</style>

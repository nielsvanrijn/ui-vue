<script setup lang="ts">
import { computed, ref } from 'vue'
import GradientSettings from '../_demo/GradientSettings.vue'
import { foldedPalette, useDark } from '../_demo/palette'
import ApricotGradient from './ApricotGradient.vue'

const color = ref('')
const speed = ref(20)
const intensity = ref(0.75)
const seed = ref(0)
const dark = useDark()
const colors = computed(() => (color.value ? foldedPalette(color.value, dark.value) : undefined))
</script>

<template>
  <!-- Fills the whole stage, as on the original's page -->
  <div class="stage-bleed relative h-[400px] sm:h-[520px]">
    <ApricotGradient class="h-full" :colors="colors" :speed="speed" :intensity="intensity" :seed="seed" />
    <GradientSettings v-model:color="color" v-model:speed="speed" v-model:intensity="intensity" v-model:seed="seed" base="#ffb47c" />
  </div>
</template>

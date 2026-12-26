<script setup lang="ts">
import { computed, ref } from 'vue'
import GradientSettings from '../_demo/GradientSettings.vue'
import { foldedPalette, useDark } from '../_demo/palette'
import LagoonGradient from './LagoonGradient.vue'

const color = ref('')
const speed = ref(20)
const intensity = ref(0.75)
const seed = ref(2)
const dark = useDark()
const colors = computed(() => (color.value ? foldedPalette(color.value, dark.value) : undefined))
</script>

<template>
  <!-- Fills the whole stage, as on the original's page -->
  <div class="stage-bleed relative h-[400px] sm:h-[520px]">
    <LagoonGradient class="h-full" :colors="colors" :speed="speed" :intensity="intensity" :seed="seed" />
    <GradientSettings v-model:color="color" v-model:speed="speed" v-model:intensity="intensity" v-model:seed="seed" base="#5cc6bb" />
  </div>
</template>

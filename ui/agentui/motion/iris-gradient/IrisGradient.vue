<script setup lang="ts">
import FoldedGradient from '../apricot-gradient/FoldedGradient.vue'
import type { FoldedColors } from '../apricot-gradient/folded'

export interface IrisGradientProps {
  /** Own colours: paper, light, mid, deep, accent. Paper should match the background */
  colors?: FoldedColors
  /** Seconds per loop; 0 keeps a still frame */
  speed?: number
  /** How strongly the colour fades into the paper towards the top, 0–1 */
  fade?: number
  /** How strong the colour is, 0–1 */
  intensity?: number
  /** Picks another part of the noise: other fold shapes */
  seed?: number
}

const props = withDefaults(defineProps<IrisGradientProps>(), { colors: undefined, speed: 20, fade: 1, intensity: 0.75, seed: 1 })
defineSlots<{ default?: () => unknown }>()
</script>

<template>
  <FoldedGradient :seed="props.seed" prefix="irg" :colors="colors" :speed="speed" :fade="fade" :intensity="intensity">
    <slot />
  </FoldedGradient>
</template>

<style>
/* Soft iris violet; dark mode has its own set */
.irg {
  --irg-paper: #f8f7ff;
  --irg-light: #ddd7ff;
  --irg-mid: #ac9df6;
  --irg-deep: #6a50df;
  --irg-accent: #f3b6e3;
}
.dark .irg {
  --irg-paper: #111113;
  --irg-light: #1f1a3d;
  --irg-mid: #6a52d6;
  --irg-deep: #b3a4ff;
  --irg-accent: #c1509f;
}
</style>

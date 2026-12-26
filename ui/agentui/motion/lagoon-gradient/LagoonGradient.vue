<script setup lang="ts">
import FoldedGradient from '../apricot-gradient/FoldedGradient.vue'
import type { FoldedColors } from '../apricot-gradient/folded'

export interface LagoonGradientProps {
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

const props = withDefaults(defineProps<LagoonGradientProps>(), { colors: undefined, speed: 20, fade: 1, intensity: 0.75, seed: 2 })
defineSlots<{ default?: () => unknown }>()
</script>

<template>
  <FoldedGradient :seed="props.seed" prefix="lgr" :colors="colors" :speed="speed" :fade="fade" :intensity="intensity">
    <slot />
  </FoldedGradient>
</template>

<style>
/* Watery lagoon teal; dark mode has its own set */
.lgr {
  --lgr-paper: #f5fafa;
  --lgr-light: #b5e6e0;
  --lgr-mid: #5cc6bb;
  --lgr-deep: #1a8aa0;
  --lgr-accent: #8fbff5;
}
.dark .lgr {
  --lgr-paper: #111113;
  --lgr-light: #133234;
  --lgr-mid: #2a9a93;
  --lgr-deep: #5be0d3;
  --lgr-accent: #3470b8;
}
</style>

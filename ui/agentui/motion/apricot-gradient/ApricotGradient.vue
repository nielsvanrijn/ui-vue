<script setup lang="ts">
import FoldedGradient from './FoldedGradient.vue'
import type { FoldedColors } from './folded'

export interface ApricotGradientProps {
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

const props = withDefaults(defineProps<ApricotGradientProps>(), { colors: undefined, speed: 20, fade: 1, intensity: 0.75, seed: 0 })
defineSlots<{ default?: () => unknown }>()
</script>

<template>
  <FoldedGradient :seed="props.seed" prefix="apg" :colors="colors" :speed="speed" :fade="fade" :intensity="intensity">
    <slot />
  </FoldedGradient>
</template>

<style>
/* Warm apricot; dark mode has its own set */
.apg {
  --apg-paper: #fff8f1;
  --apg-light: #ffe2c4;
  --apg-mid: #ffb47c;
  --apg-deep: #ec6a3a;
  --apg-accent: #ffd46a;
}
.dark .apg {
  --apg-paper: #111113;
  --apg-light: #221512;
  --apg-mid: #d2602f;
  --apg-deep: #ffae72;
  --apg-accent: #c4466c;
}
</style>

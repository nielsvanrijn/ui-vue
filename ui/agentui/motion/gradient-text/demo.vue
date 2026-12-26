<script setup lang="ts">
import { computed, ref } from 'vue'
import GradientSettings from '../_demo/GradientSettings.vue'
import { css, hsl, useDark } from '../_demo/palette'
import GradientText from './GradientText.vue'

const run = ref(0)
const color = ref('')
const speed = ref(8)
const dark = useDark()
// Start on the picked hue, end on a neighbour, with lighter blobs of both; brighter on dark
const colors = computed(() => {
  if (!color.value) return undefined
  const [h, s] = hsl(color.value)
  const sat = Math.max(60, Math.min(95, s))
  const l = dark.value ? [70, 74, 84, 86] : [45, 52, 68, 70]
  return [css(h, sat, l[0]!), css(h - 50, sat, l[1]!), css(h, sat, l[2]!), css(h - 50, sat, l[3]!)]
})
</script>

<template>
  <div class="grtd grid justify-items-center gap-7 text-center">
    <h2 class="m-0 max-w-[672px] text-[56px]/[1.08] font-semibold tracking-[-0.035em] text-balance">
      Interfaces people actually <GradientText :key="run" :colors="colors" :speed="speed">feel.</GradientText>
    </h2>
    <button type="button" class="grtd-btn h-[30px] rounded-[9px] px-3 text-[12.5px]/[12.5px] font-medium" @click="run++">
      Replay
    </button>
    <GradientSettings v-model:color="color" v-model:speed="speed" base="#dd0674" :speed-min="2" :speed-max="20" inline />
  </div>
</template>

<style>
.grtd { color: #171717; }
.dark .grtd { color: #ededed; }
.grtd-btn { background: #fff; box-shadow: 0 0 0 1px #e5e5e5; cursor: pointer; }
.dark .grtd-btn { background: #232326; box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08); }
</style>

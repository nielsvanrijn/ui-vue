<script setup lang="ts">
import { computed, ref } from 'vue'
import RulerSlider from './RulerSlider.vue'

const weight = ref(72)
const stones = computed(() => {
  const pounds = Math.round(weight.value * 2.20462)
  return `${Math.floor(pounds / 14)} st ${pounds % 14} lb`
})
</script>

<template>
  <div class="mx-auto grid w-full max-w-105 gap-2">
    <RulerSlider v-model:value="weight" label="Weight" unit="kg" :min="40" :max="140" />
    <p class="text-center text-xs/[1.45] tracking-[-0.07px] text-toned tabular-nums">
      {{ stones }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import RangeHistogramSlider from './RangeHistogramSlider.vue'

/** Seats per price band of $10, from $10 */
const SEATS = [0, 5, 24, 31, 47, 62, 66, 51, 37, 19, 15, 18, 13, 10, 6, 5, 8, 7, 9, 10, 4, 3, 5, 6, 4, 3, 0, 4, 3, 2, 3, 3, 2, 2, 3, 0, 2, 2]
const prices = SEATS.flatMap((n, band) => Array.from({ length: n }, (_, k) => 10 + band * 10 + (k % 2) * 5))

const range = ref<[number, number]>([45, 165])
const found = computed(() => prices.filter(p => p >= range.value[0] && p <= range.value[1]).length)
const said = ref('')
const say = () => (said.value = `${found.value} of ${prices.length} seats`)
</script>

<template>
  <div class="mx-auto grid w-full max-w-110 gap-3">
    <RangeHistogramSlider
      v-model:value="range"
      label="Price per seat"
      :data="prices"
      :min="10"
      :max="390"
      :step="5"
      :bins="38"
      :format="v => `$${v}`"
      :thumb-labels="['Lowest price', 'Highest price']"
      @value-commit="say"
    />
    <p class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pt-3.25 text-[13px]/[1.45] tracking-[-0.005em] text-toned">
      <span>Vienna concerts</span>
      <span class="text-muted tabular-nums" aria-hidden="true"><span class="font-medium text-highlighted">{{ found }}</span> of {{ prices.length }}</span>
      <span class="sr-only" role="status">{{ said }}</span>
    </p>
  </div>
</template>

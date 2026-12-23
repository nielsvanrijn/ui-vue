<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ value: number }>()

// Keyed by place from the right, so a column keeps rolling when the number gains a digit
const columns = computed(() => {
  const digits = String(Math.max(0, Math.round(props.value))).split('').map(Number)
  return digits.map((d, i) => ({ place: digits.length - 1 - i, d }))
})
</script>

<template>
  <span class="atq-roll" aria-hidden="true">
    <span v-for="c in columns" :key="c.place" class="atq-col">
      <span :style="{ transform: `translateY(calc(${-c.d} * 1lh))` }">
        <span v-for="n in 10" :key="n">{{ n - 1 }}</span>
      </span>
    </span>
  </span>
</template>

<style>
.atq-roll {
  display: inline-flex;
  font-variant-numeric: tabular-nums;
  vertical-align: top;
}
.atq-col {
  display: block;
  height: 1lh;
  overflow: hidden;
}
.atq-col > span {
  display: flex;
  flex-direction: column;
  transition: transform 0.52s cubic-bezier(0.32, 0.72, 0, 1);
}
@media (prefers-reduced-motion: reduce) {
  .atq-col > span { transition: none; }
}
</style>

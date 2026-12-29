<script setup lang="ts">
import { computed } from 'vue'

// Text whose digits roll to their new value; decorative, so say the number in words next to it
const props = defineProps<{ text: string }>()

// Keyed by place around the decimal point, so a column keeps rolling when the number gains a digit
const parts = computed(() => {
  const chars = [...props.text]
  const digit = (c: string) => c >= '0' && c <= '9'
  const dot = chars.lastIndexOf('.')
  const end = dot >= 0 ? dot : chars.reduce((a, c, i) => (digit(c) ? i + 1 : a), 0)
  return chars.map((c, i) => ({ key: `${digit(c) ? 'd' : c}${end - i}`, c, d: digit(c) ? Number(c) : null }))
})
</script>

<template>
  <span class="cflr" dir="ltr" aria-hidden="true">
    <span v-for="p in parts" :key="p.key" :class="p.d === null ? 'cflr-char' : 'cflr-col'">
      <template v-if="p.d === null">{{ p.c }}</template>
      <span v-else :style="{ transform: `translateY(${p.d * -10}%)` }">
        <span v-for="n in 10" :key="n">{{ n - 1 }}</span>
      </span>
    </span>
  </span>
</template>

<style>
.cflr { display: inline-flex; font-variant-numeric: tabular-nums; white-space: pre; }
.cflr-col { height: 1lh; overflow: hidden; }
.cflr-col > span { display: flex; flex-direction: column; transition: transform 560ms cubic-bezier(0.32, 0.72, 0, 1); }
.cflr-col, .cflr-char { animation: cflr-in 260ms ease-out; }
@keyframes cflr-in { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .cflr-col > span { transition: none; }
  .cflr-col, .cflr-char { animation: none; }
}
</style>

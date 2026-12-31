<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = defineProps<{ text: string }>()

/** From the end, so that a digit keeps its place when the text grows on the left */
const chars = computed(() => [...props.text].map((c, i, all) => ({ c, key: all.length - i })))

/** Per place a count that keeps going, so 9 rolls on to 0 instead of back */
const turns = ref<Record<number, number>>({})
watch(chars, (list) => {
  const next: Record<number, number> = {}
  for (const { c, key } of list) {
    const digit = Number.parseInt(c)
    if (Number.isNaN(digit)) continue
    const was = turns.value[key]
    next[key] = was === undefined ? digit : was + ((digit - was) % 10 + 15) % 10 - 5
  }
  turns.value = next
}, { immediate: true })
</script>

<template>
  <span class="acw-roll">
    <span class="sr-only">{{ text }}</span>
    <span v-for="{ c, key } in chars" :key="key" aria-hidden="true" :class="key in turns && 'acw-wheel'" :style="key in turns ? { '--acw-n': turns[key] } : undefined">
      <template v-if="key in turns">
        <i v-for="d in 10" :key="d" :style="{ '--d': d - 1 }">{{ d - 1 }}</i>
      </template>
      <template v-else>{{ c }}</template>
    </span>
  </span>
</template>

<style>
@property --acw-n { syntax: '<number>'; inherits: true; initial-value: 0; }

.acw-roll { display: inline-flex; white-space: pre; font-variant-numeric: tabular-nums; }
.acw-wheel {
  position: relative;
  width: 1ch;
  height: 1lh;
  overflow: hidden;
  mask-image: linear-gradient(transparent, #000 12%, #000 88%, transparent);
  transition: --acw-n 0.4s var(--arc-ease-spring);
}
.acw-wheel i {
  --off: calc(mod(var(--d) - var(--acw-n) + 5, 10) - 5);
  position: absolute;
  inset: 0;
  font-style: normal;
  transform: translateY(calc(var(--off) * 1em));
  opacity: calc(1 - var(--off) * var(--off));
}
@media (prefers-reduced-motion: reduce) {
  .acw-wheel { transition: none; }
}
</style>

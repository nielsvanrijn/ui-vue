<script setup lang="ts">
import { computed } from 'vue'

/** Figures that roll to their next value, for the demo */
const props = defineProps<{ value: string }>()
// Counted from the right, so that units keep their column when a digit joins in front
const chars = computed(() => [...props.value].map((char, i, all) => ({ char, id: all.length - i, digit: /\d/.test(char) })))
</script>

<template>
  <span class="inline-flex font-medium tabular-nums">
    <span class="sr-only">{{ value }}</span>
    <span class="flex" aria-hidden="true">
      <template v-for="c in chars" :key="c.id">
        <span v-if="c.digit" class="cof-reel">
          <span :style="{ transform: `translateY(${Number(c.char) * -10}%)` }">
            <span v-for="n in 10" :key="n">{{ n - 1 }}</span>
          </span>
        </span>
        <span v-else class="whitespace-pre">{{ c.char }}</span>
      </template>
    </span>
  </span>
</template>

<style>
.cof-reel { display: block; height: 1.3em; overflow: hidden; }
.cof-reel > span { display: grid; transition: transform 0.55s var(--arc-ease-standard); }
.cof-reel > span > span { height: 1.3em; line-height: 1.3; }
@media (prefers-reduced-motion: reduce) {
  .cof-reel > span { transition: none; }
}
</style>

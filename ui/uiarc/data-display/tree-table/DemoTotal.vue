<script setup lang="ts">
import { computed } from 'vue'

/** An amount whose digits roll to the next one, for the demo */
const props = defineProps<{ value: number }>()
const text = computed(() => `$${props.value.toLocaleString('en-US')}`)
// Counted from the right, so a digit keeps its column when one joins in front
const chars = computed(() => [...text.value].map((char, i, all) => ({ char, id: all.length - i, digit: /\d/.test(char) })))
</script>

<template>
  <span class="inline-flex h-6 text-2xl/6 font-medium tracking-[-0.72px] text-highlighted tabular-nums">
    <span class="sr-only">{{ text }}</span>
    <span class="flex" aria-hidden="true">
      <template v-for="c in chars" :key="c.id">
        <span v-if="c.digit" class="arc-tt-reel"><span :style="{ translate: `0 ${Number(c.char) * -10}%` }"><span v-for="n in 10" :key="n">{{ n - 1 }}</span></span></span>
        <span v-else>{{ c.char }}</span>
      </template>
    </span>
  </span>
</template>

<style>
.arc-tt-reel { height: 32px; margin-block: -4px; overflow: hidden; mask: linear-gradient(transparent, #000 4px calc(100% - 4px), transparent); }
.arc-tt-reel > span { display: grid; transition: translate 0.92s var(--arc-ease-spring); }
.arc-tt-reel > span > span { height: 32px; line-height: 32px; }
@media (prefers-reduced-motion: reduce) {
  .arc-tt-reel > span { transition: none; }
}
</style>

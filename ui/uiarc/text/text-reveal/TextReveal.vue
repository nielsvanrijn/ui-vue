<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  /** The copy to reveal; `\n` is a deliberate line break */
  text: string
  as?: 'h1' | 'h2' | 'h3' | 'p'
  /** Seconds before the first word rises */
  delay?: number
}>(), { as: 'h2', delay: 0 })

/** Seconds between two words, and the most that all words together may take */
const STEP = 0.04
const MAX = 0.08

const lines = computed(() => {
  const split = props.text.split('\n').map(line => line.split(' ').filter(Boolean))
  const step = Math.min(STEP, MAX / Math.max(split.flat().length, 1))
  let at = 0
  return split.map(words => words.map(word => ({ word, delay: `${+(props.delay + at++ * step).toFixed(4)}s` })))
})
const spoken = computed(() => props.text.replace(/\n/g, ' '))
/** A heading can carry the sentence as its name; a paragraph cannot, so it gets a hidden copy */
const named = computed(() => props.as !== 'p')
</script>

<template>
  <component :is="as" class="arc-trv" :aria-label="named ? spoken : undefined">
    <span v-if="!named" class="sr-only select-none">{{ spoken }}</span>
    <template v-for="(words, l) in lines" :key="l">
      <span class="block" aria-hidden="true"><template v-for="({ word, delay: wait }, w) in words" :key="w"><span class="arc-trv-clip"><span class="arc-trv-word" :style="{ animationDelay: wait }">{{ word }}</span></span>{{ w < words.length - 1 ? ' ' : '' }}</template></span>{{ l < lines.length - 1 ? ' ' : '' }}
    </template>
  </component>
</template>

<style>
/* In a layer, so that classes on the component win */
@layer components {
  .arc-trv { max-width: 24ch; margin: 0; color: var(--ui-text-highlighted); text-wrap: balance; }
}
/* The word rises from behind a soft bottom edge. Padding with equal negative margins leaves room for the blur and descenders without moving the layout */
.arc-trv-clip { display: inline-block; vertical-align: top; padding: 0.1em 0.16em 0.24em; margin: -0.1em -0.16em -0.24em; mask-image: linear-gradient(#000 calc(100% - 0.18em), transparent); }
.arc-trv-word { display: inline-block; animation: arc-trv-rise 0.18s var(--arc-ease-enter) both; }
@keyframes arc-trv-rise { from { transform: translateY(0.32em); opacity: 0; filter: blur(2px); } }
@media (prefers-reduced-motion: reduce) {
  .arc-trv-clip { mask-image: none; }
  .arc-trv-word { animation: none; }
}
</style>

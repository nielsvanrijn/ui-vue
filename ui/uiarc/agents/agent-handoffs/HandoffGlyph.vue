<script lang="ts">
import type { HandoffGlyphName } from './handoffs'

/** Five by five dots, row by row */
const GLYPHS: Record<HandoffGlyphName, string> = {
  merge: '#...#.#.#...#....#....#..',
  split: '#...##..#.###..#..#.#...#',
  check: '.........##..#..##.......',
  search: '.##..#..#.#..#..##.....#.',
  spark: '..#...###.#####.###...#..',
}
</script>

<script setup lang="ts">
defineProps<{ name: HandoffGlyphName }>()
</script>

<template>
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
    <circle v-for="(c, i) in GLYPHS[name]" :key="i" :cx="2 + (i % 5) * 4" :cy="2 + Math.floor(i / 5) * 4" r="1.5" :opacity="c === '#' ? 1 : 0.13" />
  </svg>
</template>

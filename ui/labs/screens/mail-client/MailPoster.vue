<script setup lang="ts">
import { useId } from 'vue'

/** Three takes on one festival poster: the sun, the water, the dunes */
defineProps<{ take: 'A' | 'B' | 'C' }>()

const id = useId()
const waves = Array.from({ length: 11 }, (_, i) => {
  const y = 62 + i * 11 + i * i * 0.35
  const a = 2 + i * 0.75
  return `M-10 ${y}q15 ${-a} 30 0t30 0t30 0t30 0t30 0t30 0`
})
</script>

<template>
  <svg viewBox="0 0 150 212" class="block w-full" aria-hidden="true">
    <defs>
      <clipPath :id="`${id}-c`"><rect width="150" height="212" /></clipPath>
      <linearGradient :id="`${id}-s`" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ff8a4c" /><stop offset="1" stop-color="#e8433a" />
      </linearGradient>
    </defs>
    <g :clip-path="`url(#${id}-c)`" font-family="Inter, sans-serif">
      <template v-if="take === 'A'">
        <rect width="150" height="212" fill="#f3e4c8" />
        <circle cx="75" cy="106" r="52" :fill="`url(#${id}-s)`" />
        <g fill="#f3e4c8">
          <rect y="112" width="150" height="3" /><rect y="122" width="150" height="5" /><rect y="133" width="150" height="7" /><rect y="146" width="150" height="14" />
        </g>
        <text x="11" y="34" font-size="27" font-weight="800" letter-spacing="-1.4" fill="#1c2a4a">Low</text>
        <text x="139" y="192" text-anchor="end" font-size="27" font-weight="800" letter-spacing="-1.4" fill="#1c2a4a">Tide</text>
        <text x="11" y="201" font-size="5.4" font-weight="600" fill="#1c2a4a">12–20 June</text>
      </template>
      <template v-else-if="take === 'B'">
        <rect width="150" height="212" fill="#14307a" />
        <path v-for="(d, i) in waves" :key="i" :d="d" fill="none" :stroke="i % 4 === 2 ? '#ff7a59' : '#a9c8ff'" :stroke-width="1.6 + i * 0.55" />
        <text x="11" y="33" font-size="27" font-weight="800" letter-spacing="-1.4" fill="#fff">Low Tide</text>
        <text x="11" y="46" font-size="5.4" font-weight="600" fill="#a9c8ff">12–20 June</text>
      </template>
      <template v-else>
        <rect width="150" height="212" fill="#cfdcd6" />
        <path d="M0 124C28 100 52 98 78 112s44 10 72-8v108H0z" fill="#e6cfa3" />
        <path d="M0 158C34 128 62 124 92 140s36 10 58 4v68H0z" fill="#d3b077" />
        <path d="M0 178c40 2 66 14 92 10s40-20 58-32v56H0z" fill="#a97f45" />
        <text x="11" y="33" font-size="27" font-weight="800" letter-spacing="-1.4" fill="#28413a">Low Tide</text>
        <text x="11" y="46" font-size="5.4" font-weight="600" fill="#28413a">12–20 June</text>
      </template>
    </g>
  </svg>
</template>

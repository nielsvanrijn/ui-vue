<script setup lang="ts">
import { computed, useId } from 'vue'
import { seedCells } from './finder'

const props = defineProps<{ seed: string, running?: boolean, plain?: boolean }>()
const cells = computed(() => seedCells(props.seed))
const id = useId()
</script>

<template>
  <svg class="afd-folder" viewBox="0 0 64 52" :data-running="running || undefined" aria-hidden="true">
    <defs>
      <linearGradient :id="`${id}-front`" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#74c4fb" />
        <stop offset="1" stop-color="#4aa8f0" />
      </linearGradient>
    </defs>
    <path d="M3 9.5C3 7 4.6 5 7 5h14.6c1.3 0 2.4.6 3.2 1.6L27.4 10H57c2.2 0 4 1.8 4 4v30c0 2.2-1.8 4-4 4H7c-2.2 0-4-1.8-4-4z" fill="#2f8fe0" />
    <path d="M3 17c0-2.2 1.8-4 4-4h50c2.2 0 4 1.8 4 4v28c0 2.2-1.8 4-4 4H7c-2.2 0-4-1.8-4-4z" :fill="`url(#${id}-front)`" />
    <path d="M7 13.6h50" stroke="#fff" stroke-opacity="0.45" stroke-width="0.8" />
    <g v-if="!plain" fill="#1f74c6">
      <template v-for="(on, i) in cells" :key="i">
        <rect
          v-if="on"
          :x="25 + (i % 3) * 5"
          :y="24 + Math.floor(i / 3) * 5"
          width="3.6"
          height="3.6"
          rx="0.7"
          :style="{ animationDelay: `${((i % 3) + Math.floor(i / 3)) * 160}ms` }"
        />
      </template>
    </g>
  </svg>
</template>

<style>
.afd-folder { overflow: visible; filter: drop-shadow(0 1px 1px rgb(0 0 0 / 0.08)); }
.afd-folder[data-running] rect { animation: afd-twinkle 1.6s ease-in-out infinite; }
@keyframes afd-twinkle { 0%, 100% { opacity: 1; } 50% { opacity: 0.3; } }
@media (prefers-reduced-motion: reduce) {
  .afd-folder[data-running] rect { animation: none; }
}
</style>

<script setup lang="ts">
import { computed } from 'vue'

// A small trend line that draws itself in, with a dot on the latest value
const props = withDefaults(defineProps<{ values: number[], delay?: number }>(), { delay: 0 })

const W = 64
const H = 24
const PAD = { x: 2, y: 3 }

const points = computed(() => {
  const v = props.values.filter(Number.isFinite)
  if (v.length < 2) return []
  const min = Math.min(...v)
  const max = Math.max(...v)
  const span = max - min || 1
  return v.map((n, i) => [
    PAD.x + (i / (v.length - 1)) * (W - PAD.x * 2),
    H - PAD.y - ((n - min) / span) * (H - PAD.y * 2),
  ] as const)
})
const d = computed(() => points.value.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' '))
const last = computed(() => points.value[points.value.length - 1])
</script>

<template>
  <svg v-if="last" class="cxt__spark" :viewBox="`0 0 ${W} ${H}`" aria-hidden="true">
    <path :d="d" pathLength="1" :style="{ animationDelay: `${delay}ms` }" />
    <circle :cx="last[0]" :cy="last[1]" r="2.25" :style="{ animationDelay: `${delay + 520}ms` }" />
  </svg>
</template>

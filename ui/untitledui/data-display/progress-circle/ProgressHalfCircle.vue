<script setup lang="ts">
import { computed } from 'vue'
import { percentOf, progressSizes, type ProgressCircleProps } from './progress'

const props = withDefaults(defineProps<ProgressCircleProps>(), { min: 0, max: 100, size: 'sm' })

const percentage = computed(() => percentOf(props.value, props.min, props.max))
const s = computed(() => progressSizes[props.size])
const width = computed(() => 2 * (s.value.radius + s.value.strokeWidth / 2))
const height = computed(() => s.value.radius + s.value.strokeWidth)
const cy = computed(() => s.value.radius + s.value.strokeWidth / 2)
const text = computed(() => props.valueFormatter ? props.valueFormatter(props.value, percentage.value) : `${percentage.value}%`)
</script>

<template>
  <div class="flex flex-col items-center gap-0.5">
    <div role="progressbar" :aria-valuenow="value" :aria-valuemin="min" :aria-valuemax="max" :aria-label="label" class="relative flex w-max items-center justify-center">
      <svg :width="width" :height="height" :viewBox="`0 0 ${width} ${height}`" aria-hidden="true">
        <circle class="stroke-(--ui-bg-accented)" cx="50%" :cy="cy" :r="s.radius" fill="none" :stroke-width="s.strokeWidth" pathLength="100" stroke-dasharray="100" stroke-dashoffset="-50" stroke-linecap="round" />
        <!-- Mirrored so the arc fills from the left end -->
        <circle class="origin-center -scale-x-100 stroke-primary" cx="50%" :cy="cy" :r="s.radius" fill="none" :stroke-width="s.strokeWidth" pathLength="100" stroke-dasharray="100" :stroke-dashoffset="-50 - (100 - percentage) / 2" stroke-linecap="round" />
      </svg>
      <div v-if="label && size !== 'xxs'" class="absolute text-center" :class="s.half">
        <div class="text-muted" :class="s.label">{{ label }}</div>
        <div class="text-highlighted" :class="s.value">{{ text }}</div>
      </div>
      <span v-else class="absolute text-center text-highlighted" :class="[s.half, s.value]">{{ text }}</span>
    </div>
    <div v-if="label && size === 'xxs'" class="text-muted" :class="s.label">{{ label }}</div>
  </div>
</template>

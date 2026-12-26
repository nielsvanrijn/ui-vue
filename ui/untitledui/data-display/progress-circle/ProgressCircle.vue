<script setup lang="ts">
import { computed } from 'vue'
import { percentOf, progressSizes, type ProgressCircleProps } from './progress'

const props = withDefaults(defineProps<ProgressCircleProps>(), { min: 0, max: 100, size: 'sm' })

const percentage = computed(() => percentOf(props.value, props.min, props.max))
const s = computed(() => progressSizes[props.size])
const diameter = computed(() => 2 * (s.value.radius + s.value.strokeWidth / 2))
const text = computed(() => props.valueFormatter ? props.valueFormatter(props.value, percentage.value) : `${percentage.value}%`)
</script>

<template>
  <div class="flex flex-col items-center gap-0.5">
    <div role="progressbar" :aria-valuenow="value" :aria-valuemin="min" :aria-valuemax="max" :aria-label="label" class="relative flex w-max items-center justify-center">
      <svg class="-rotate-90" :width="diameter" :height="diameter" :viewBox="`0 0 ${diameter} ${diameter}`" aria-hidden="true">
        <circle class="stroke-(--ui-bg-accented)" :cx="diameter / 2" :cy="diameter / 2" :r="s.radius" fill="none" :stroke-width="s.strokeWidth" pathLength="100" stroke-dasharray="100" stroke-linecap="round" />
        <circle class="stroke-primary" :cx="diameter / 2" :cy="diameter / 2" :r="s.radius" fill="none" :stroke-width="s.strokeWidth" pathLength="100" stroke-dasharray="100" stroke-linecap="round" :stroke-dashoffset="100 - percentage" />
      </svg>
      <div v-if="label && size !== 'xxs'" class="absolute text-center">
        <div class="text-muted" :class="s.label">{{ label }}</div>
        <div class="text-highlighted" :class="s.value">{{ text }}</div>
      </div>
      <span v-else class="absolute text-highlighted" :class="s.value">{{ text }}</span>
    </div>
    <div v-if="label && size === 'xxs'" class="text-muted" :class="s.label">{{ label }}</div>
  </div>
</template>

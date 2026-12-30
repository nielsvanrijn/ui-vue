<script setup lang="ts">
import { inject, ref } from 'vue'
import { traceAxisKey, usePlace } from './axis'

/** A line across the lanes; without a time it follows the clock */
const props = defineProps<{ time?: number }>()

const axis = inject(traceAxisKey)!
const el = ref<HTMLElement>()
const place = () => ({ end: props.time })
const laid = usePlace(el, axis, place, place())
</script>

<template>
  <span ref="el" :style="laid"><slot /></span>
</template>

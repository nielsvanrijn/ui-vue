<script setup lang="ts">
import { inject, ref } from 'vue'
import { traceAxisKey, usePlace } from './axis'

const props = defineProps<{
  start: number
  /** Without one it grows with the clock */
  end?: number
  /** Id of the run it belongs to: a row of an earlier run leaves as it was */
  run: string
  /** Sits at the end of the span instead of covering it */
  tail?: boolean
  /** Reaches a little past a growing span and keeps still */
  ahead?: boolean
  /** Not visible now: leaves as it was */
  rest?: boolean
}>()

const axis = inject(traceAxisKey)!
const el = ref<HTMLElement>()
const place = () => (props.tail ? { end: props.end, gap: 2 } : { start: props.start, end: props.end, ahead: props.ahead })
const laid = usePlace(el, axis, () => (props.run !== axis.run.value || props.rest || (props.tail && !axis.chips.value) ? null : place()), place())
</script>

<template>
  <span ref="el" :style="laid"><slot /></span>
</template>

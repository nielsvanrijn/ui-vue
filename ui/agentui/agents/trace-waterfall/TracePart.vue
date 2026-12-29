<script setup lang="ts">
import { computed, inject } from 'vue'
import { traceAxisKey } from './axis'

const props = defineProps<{
  start: number
  /** Without one it grows with the clock */
  end?: number
  /** Id of the run it belongs to: a row of an earlier run leaves as it was */
  run: string
  /** Sits at the end of the span instead of covering it */
  tail?: boolean
  /** Not visible now: leaves as it was */
  rest?: boolean
}>()

const { at, from, to, range, run } = inject(traceAxisKey)!

const pct = (ms: number) => `${(ms / range.value) * 100}%`
// A span that ended during the glide keeps growing until the drawn clock gets there
const growing = computed(() => props.end == null || (from.value !== null && props.end > from.value && props.end <= to.value))
function place(): Record<string, string> {
  const end = growing.value ? Math.min(props.end ?? Infinity, Math.max(props.start, at.value)) : props.end!
  return props.tail ? { left: `calc(${pct(end)} + 2px)` } : { left: pct(props.start), width: `max(2px, ${pct(end - props.start)})` }
}
let last: Record<string, string> = {}
const style = computed(() => (props.run === run.value && !props.rest ? (last = place()) : last))
</script>

<template>
  <span :style="style"><slot /></span>
</template>

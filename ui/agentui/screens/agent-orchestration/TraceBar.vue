<script setup lang="ts">
import { computed } from 'vue'

/** A bar on the trace. While it runs it follows the clock on its own, so the rows around it stay as they are */
const props = defineProps<{
  start: number
  /** Left out while it runs */
  end?: number
  /** Length of the axis in ms */
  max: number
  clock: () => number
  running?: boolean
  /** Smallest width: a CSS length, or a share of the axis */
  least: string | number
}>()

const pct = (ms: number) => Math.max(0, Math.min(100, (ms / props.max) * 100))
const share = computed(() => pct((props.end ?? props.clock()) - props.start))
/** How far the sheen runs, in whole steps: a new distance at every tick would start its animation again */
const sweep = computed(() => `${Math.ceil(share.value)}cqw`)
const width = computed(() => {
  const w = share.value
  return typeof props.least === 'number' ? `${Math.max(w, props.least * 100)}%` : `max(${props.least}, ${w}%)`
})
</script>

<template>
  <span :style="{ left: `${pct(start)}%`, width }">
    <i v-if="running" class="ao-sheen" :style="{ width: `calc(60px + ${sweep})` }" />
    <slot />
    <i v-if="running" class="ao-glow" />
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { NetworkCall } from './tool-calls-network'

// The calls, the picked range and the clock on the overview; redrawn by itself while a run goes on
const props = defineProps<{ calls: NetworkCall[], total: number, live: boolean, now: () => number, box: () => [number, number] | null }>()

const pct = (ms: number) => `${(ms / props.total) * 100}%`
const mini = computed(() => {
  const gap = props.total * 0.006
  const lanes: number[] = []
  return [...props.calls].sort((a, b) => a.start - b.start).map((c) => {
    let lane = lanes.findIndex(end => end + gap <= c.start)
    if (lane < 0) lane = lanes.length < 4 ? lanes.length : lanes.indexOf(Math.min(...lanes))
    const end = c.end ?? Math.max(c.start, props.now())
    lanes[lane] = end
    return { id: c.id, kind: c.status === 'failed' ? 'failed' : c.kind, left: pct(c.start), width: pct(Math.max(end - c.start, props.total * 0.002)), top: 19 + lane * 7 }
  })
})
const windowBox = computed(() => {
  const box = props.box()
  if (!box || box[1] <= box[0]) return null
  const a = Math.max(0, box[0])
  return { left: pct(a), width: pct(Math.min(props.total, box[1]) - a) }
})
</script>

<template>
  <span
    v-for="m in mini"
    :key="m.id"
    class="tcn-mini"
    :data-tone="m.kind"
    :style="{ left: m.left, width: m.width, top: `${m.top}px` }"
  />
  <span v-if="windowBox" class="tcn-window" :style="windowBox" />
  <span v-if="live" class="tcn-ov-now" :style="{ left: pct(Math.min(now(), total)) }" />
</template>

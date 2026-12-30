<script setup lang="ts">
import { computed } from 'vue'
import type { NetworkCall } from './tool-calls-network'

// A call on its row's strip. Only a running call reads the clock, so only its bar is redrawn
const props = defineProps<{ call: NetworkCall, span: number, now: () => number }>()

const bar = computed(() => {
  const c = props.call
  const pct = (ms: number) => `${+((ms / props.span) * 100).toFixed(4)}%`
  const end = c.end ?? Math.max(c.start, props.now())
  const q = Math.min(c.phases?.queued ?? 0, end - c.start)
  const s = c.start + q
  const dur = Math.max(end - s, 1)
  const wait = c.kind === 'llm' ? Math.min(c.phases?.waiting ?? 0, end - s) : 0
  return {
    tone: c.status === 'failed' ? 'failed' : c.kind,
    queue: q > 0 ? { left: pct(c.start), width: pct(q) } : null,
    fill: { 'left': pct(s), 'width': `max(2px, ${pct(dur)})`, '--tcn-stripe': `${+((wait / dur) * 100).toFixed(2)}%` },
  }
})
</script>

<template>
  <span v-if="bar.queue" class="tcn-queue" :style="bar.queue" />
  <span class="tcn-bar-fill" :data-tone="bar.tone" :style="bar.fill">
    <span v-if="call.status === 'running'" class="tcn-sheen" />
  </span>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import ToolCallLens, { type ToolCall, type ToolCallNote } from './ToolCallLens.vue'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const END = Date.UTC(2026, 10, 19)
const BURST = { from: Date.UTC(2026, 10, 14, 4), to: Date.UTC(2026, 10, 14, 17) }

/** The same calls on every load */
function dice(seed: number) {
  let s = seed
  return () => {
    s = (s + 0x6D2B79F5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const TOOLS = ['search_orders', 'read_ticket', 'send_reply', 'lookup_customer']
function record(days: number, count: number, seed: number) {
  const roll = dice(seed)
  const normal = () => Math.sqrt(-2 * Math.log(roll() || 1e-9)) * Math.cos(2 * Math.PI * roll())
  const start = END - days * DAY
  const calls: ToolCall[] = []
  while (calls.length < count) {
    const t = start + roll() * days * DAY
    // Busier by day than by night
    const hour = (t % DAY) / HOUR
    if (roll() > 0.55 + 0.45 * Math.sin(((hour - 8) / 24) * 2 * Math.PI)) continue
    const bad = t >= BURST.from && t <= BURST.to
    const ms = Math.round(Math.exp((bad ? Math.log(255) : Math.log(80)) + normal() * (bad ? 0.62 : 0.5)))
    const failed = roll() < (bad ? 0.016 : 0.004)
    calls.push({ t, ms: Math.min(1250, Math.max(14, ms)), outcome: failed ? 'error' : undefined, tool: TOOLS[Math.floor(roll() * 4)] })
  }
  return { calls, start, end: END }
}

const PERIODS: Record<string, ReturnType<typeof record> & { before: number }> = {
  '24h': { ...record(1, 460, 21), before: 171 },
  '7d': { ...record(7, 3120, 7), before: 268 },
  '30d': { ...record(30, 5200, 33), before: 214 },
}
const range = ref('7d')
const now = computed(() => PERIODS[range.value]!)
const notes: ToolCallNote[] = [
  { ...BURST, text: 'Order search throttled us from 04:10 – 38 retries, longest wait 2.1s' },
]
</script>

<template>
  <div class="mx-auto w-full max-w-[728px]">
    <ToolCallLens
      v-model:range="range"
      title="Tool calls"
      subtitle="Order desk agent"
      agent="support-agent"
      :calls="now.calls"
      :start="now.start"
      :end="now.end"
      :notes="notes"
      :intro="BURST"
      :previous-p95="now.before"
      :slow-after="400"
      time-zone="UTC"
    />
  </div>
</template>

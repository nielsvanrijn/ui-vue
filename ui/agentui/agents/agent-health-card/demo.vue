<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentHealthCard from './AgentHealthCard.vue'
import type { HealthAgent, HealthSlot } from './health'

const HALF_HOUR = 1_800_000
const BARS = 40

interface Script {
  id: string
  name: string
  color?: string
  /** Usual runs and response time per half hour */
  runs: number
  ms: number
  /** Failed runs by tick, with what happened */
  bad: Record<number, [failed: number, note: string]>
}
const TEAM: Script[] = [
  { id: 'inbox', name: 'Inbox agent', runs: 17, ms: 1200, bad: { 16: [1, 'Gmail timed out'] } },
  { id: 'research', name: 'Scout agent', runs: 15, ms: 3400, bad: { 7: [1, 'Source was offline'], 45: [3, 'Search is down'], 46: [6, 'Search is down'], 47: [8, 'Search is down'], 48: [4, 'Search is down'] } },
  { id: 'billing', name: 'Ledger agent', runs: 6, ms: 910, bad: { 23: [2, 'Stripe was down'], 24: [3, 'Stripe was down'], 25: [1, 'Stripe was down'] } },
  { id: 'coder', name: 'Coding agent', runs: 16, ms: 5200, bad: { 30: [1, 'Tests ran too long'] } },
]
const LOOP = 78

// The same wobble for the same tick, so the demo looks alike on every load
const wobble = (seed: number) => {
  const x = Math.sin(seed * 12.9898) * 43758.5453
  return x - Math.floor(x)
}
// A fixed start keeps server and client alike
let origin = Date.UTC(2026, 0, 12, 14, 30) - (BARS - 1) * HALF_HOUR
let tick = BARS - 1

function slot(a: Script, i: number, t: number): HealthSlot {
  const bad = a.bad[t % LOOP]
  const runs = Math.max(bad?.[0] ?? 1, Math.round(a.runs + (wobble(t * 7 + i) - 0.5) * a.runs * 0.7))
  return { time: origin + t * HALF_HOUR, runs, failed: bad?.[0] ?? 0, ms: Math.round(a.ms * (0.88 + wobble(t * 3 + i * 11) * 0.24)), note: bad?.[1] }
}
function build(): HealthAgent[] {
  return TEAM.map((a, i) => ({
    id: a.id,
    name: a.name,
    color: a.color,
    slots: Array.from({ length: BARS }, (_, k) => slot(a, i, tick - BARS + 1 + k)),
  }))
}

const agents = ref(build())
let timer: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  origin = Math.floor(Date.now() / HALF_HOUR) * HALF_HOUR - tick * HALF_HOUR
  agents.value = build()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  timer = setInterval(() => {
    tick++
    agents.value = agents.value.map((agent, i) => ({ ...agent, slots: [...agent.slots.slice(1), slot(TEAM[i]!, i, tick)] }))
  }, 1700)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <AgentHealthCard :agents="agents" default-open />
</template>

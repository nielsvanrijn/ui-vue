<script lang="ts">
// A fixed seed, so server and browser plan the same run
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

const NAMES = ['northwind', 'acme', 'globex', 'initech', 'umbrella', 'hooli', 'stark', 'wayne', 'tyrell', 'cyberdyne', 'soylent', 'vandelay', 'wonka', 'aperture', 'oscorp', 'gringotts', 'monarch', 'pied-piper', 'dunder', 'massive', 'blue-sun', 'zorg', 'virtucon', 'nakatomi']
const TLDS = ['.io', '.com', '.ai', '.dev', '.co', '.app', '.so', '.tech', '.cloud', '.xyz']
const ROUNDS = ['Seed', 'Series A', 'Series B', 'Series C', 'Bootstrapped', 'Public']
const ROLES = ['CTO found', 'VP Sales found', 'Head of Ops found', 'CEO found', 'no buyer yet']
const ERRORS = ['Site blocked the crawler · 403', 'No company page found', 'Timed out after 3 tries']

const WORKERS = 16
const TOTAL = 240
// These three fail for good, then pass once you retry them
const FAILS = new Set([62, 148, 211])

interface Plan {
  id: string
  label: string
  result: string
  error: string
  worker: number
  start: number
  /** Ends of each attempt; a retry waits 500ms before the next */
  tries: number[]
  cost: number
}

function planRun(): Plan[] {
  const r = rng(7)
  const free = Array.from({ length: WORKERS }, () => 0)
  return Array.from({ length: TOTAL }, (_, i) => {
    const w = free.indexOf(Math.min(...free))
    const start = free[w]!
    const one = () => 650 + r() * 1150
    const retries = FAILS.has(i) ? 2 : r() < 0.09 ? 1 : 0
    const tries: number[] = []
    let t = start
    for (let k = 0; k <= retries; k++) {
      if (k) t += 500
      t += one()
      tries.push(Math.round(t))
    }
    free[w] = t + 40
    const name = NAMES[i % NAMES.length]!
    return {
      id: `lead-${i}`,
      label: `${name}${i >= NAMES.length ? `-${Math.floor(i / NAMES.length) + 1}` : ''}${TLDS[(i * 7) % TLDS.length]}`,
      result: `${ROUNDS[Math.floor(r() * ROUNDS.length)]} · ${Math.round(12 + r() * 480)} people · ${ROLES[Math.floor(r() * ROLES.length)]}`,
      error: ERRORS[i % ERRORS.length]!,
      worker: w + 1,
      start: Math.round(start),
      tries,
      cost: 0.009 + r() * 0.007,
    }
  })
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import FanoutGrid from './FanoutGrid.vue'
import type { FanoutTask } from './fan-out'

const plan = planRun()
const firstEnd = Math.max(...plan.map(p => p.tries.at(-1)!))
// After the first pass: Retry is pressed, the failed ones run once more, then a pause before it starts over
const RETRY_AT = firstEnd + 1700
const RETRY_RUN = 1500
const LOOP = RETRY_AT + RETRY_RUN + 4500

const t = ref(0)

function taskAt(p: Plan, now: number): FanoutTask {
  const base = { id: p.id, label: p.label, worker: `Researcher ${p.worker}` }
  if (now < p.start) return { id: p.id, label: p.label, status: 'queued' }
  const failsForGood = FAILS.has(Number(p.id.slice(5)))
  const last = p.tries.length - 1
  for (let k = 0; k <= last; k++) {
    const from = k ? p.tries[k - 1]! + 500 : p.start
    const end = p.tries[k]!
    const part = (to: number) => p.cost * (to - p.start) / (p.tries[last]! - p.start)
    if (now < from) return { ...base, status: 'retrying', start: p.start, attempts: k + 1, cost: part(now) }
    if (now < end) return { ...base, status: 'running', start: p.start, attempts: k + 1, cost: part(now) }
  }
  const end = p.tries[last]!
  if (!failsForGood) return { ...base, status: 'done', start: p.start, end, attempts: p.tries.length, cost: p.cost, result: p.result }
  if (now < RETRY_AT) return { ...base, status: 'failed', start: p.start, end, attempts: p.tries.length, cost: p.cost, error: p.error }
  const again = RETRY_AT + 300 + (Number(p.id.slice(5)) % 3) * 350
  if (now < again) return { ...base, status: 'running', start: RETRY_AT, attempts: p.tries.length + 1, cost: p.cost }
  return { ...base, status: 'done', start: RETRY_AT, end: again, attempts: p.tries.length + 1, cost: p.cost + 0.004, result: p.result }
}

const tasks = computed(() => plan.map(p => taskAt(p, t.value)))

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  const t0 = performance.now()
  timer = setInterval(() => { t.value = Math.round((performance.now() - t0) % LOOP) }, 100)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="fog-stage -m-6 flex min-h-[460px] items-center rounded-lg px-6 py-12 sm:-m-10 sm:px-10">
    <FanoutGrid
      class="mx-auto w-full max-w-[756px]"
      :tasks="tasks"
      job="Enrich 240 leads"
      :workers="WORKERS"
      :now="t"
      :on-retry="() => {}"
    />
  </div>
</template>

<style>
/* The original's stage: Inter on a slightly cooler grey */
.fog-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; background: #f9f9f9; }
.dark .fog-stage { background: #1f1f21; }
</style>

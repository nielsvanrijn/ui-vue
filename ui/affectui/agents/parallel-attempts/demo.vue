<script lang="ts">
import type { Attempt } from './ParallelAttempts.vue'

interface Plan {
  id: string
  name: string
  approach: string
  icon: string
  /** Seconds until it finishes, or fails */
  dur: number
  /** Where it stops: 1, or less for a failure */
  end: number
  /** Progress where reading and writing end and the tests start */
  steps: [string, number][]
  tests: [number, number]
  score?: number
  note: string
  took: number
  cost: number
}

const PLANS: Plan[] = [
  { id: 'opus', name: 'Opus 5.5', approach: 'Add a retry with backoff', icon: 'i-logos-claude-icon', dur: 9, end: 1, steps: [['Reading checkout.spec.ts', 0.22], ['Writing the retry', 0.5]], tests: [0.5, 1], score: 78, note: '20/20 runs green · adds 1.4s per test', took: 156_000, cost: 0.31 },
  { id: 'gpt', name: 'GPT-6 Sol', approach: 'Mock the payment API', icon: 'i-simple-icons-openai', dur: 7, end: 1, steps: [['Reading payment.ts', 0.22], ['Writing the mock', 0.49]], tests: [0.49, 1], score: 94, note: '20/20 runs green · suite 30% faster', took: 126_000, cost: 0.27 },
  { id: 'gemini', name: 'Gemini 3.8 Pro', approach: 'Wait for the network to settle', icon: 'i-logos-google-gemini-icon', dur: 6, end: 0.62, steps: [['Reading checkout.spec.ts', 0.22], ['Adding the waits', 0.36]], tests: [0.36, 0.62], note: 'Still flaky – 3 of 20 runs failed', took: 104_000, cost: 0.18 },
]

// One race, then a pause on the result before it starts over
const LOOP = 14.7
const START = 0.03

function attemptAt(p: Plan, t: number): Attempt {
  const base = { id: p.id, name: p.name, approach: p.approach, icon: p.icon }
  const progress = Math.min(p.end, START + (Math.max(0, t) / p.dur) * (1 - START))
  if (progress >= p.end) {
    return p.end < 1
      ? { ...base, status: 'failed', progress, note: p.note, took: p.took, cost: p.cost }
      : { ...base, status: 'done', progress: 1, score: p.score, note: p.note, took: p.took, cost: p.cost }
  }
  const step = p.steps.find(([, until]) => progress < until)?.[0]
    ?? `Running tests ${Math.min(20, 1 + Math.floor(((progress - p.tests[0]) / (p.tests[1] - p.tests[0])) * 20))}/20`
  return { ...base, status: 'running', progress, step, cost: (p.cost * progress) / p.end }
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ParallelAttempts from './ParallelAttempts.vue'

const t = ref(0)
const picked = ref<string>()
const attempts = computed(() => PLANS.map(p => attemptAt(p, t.value)))

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  const t0 = performance.now()
  timer = setInterval(() => {
    const next = ((performance.now() - t0) / 1000) % LOOP
    if (next < t.value) picked.value = undefined
    t.value = next
  }, 100)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="pac-stage -m-6 flex min-h-[460px] items-center rounded-lg px-6 py-12 sm:-m-10 sm:px-10">
    <ParallelAttempts
      v-model:picked="picked"
      class="mx-auto w-full max-w-[720px]"
      :attempts="attempts"
      task="Fix the flaky checkout test"
    />
  </div>
</template>

<style>
/* The original's stage: Inter on a slightly cooler grey */
.pac-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; background: #f9f9f9; }
.dark .pac-stage { background: #1f1f21; }
</style>

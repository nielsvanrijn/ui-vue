<script lang="ts">
import type { Attempt } from './ParallelAttempts.vue'

interface Plan {
  id: string
  name: string
  approach: string
  icon: string
  /** Seconds until the bar would be full */
  dur: number
  /** Where it stops: 1, or less for a failure */
  end: number
  /** Each step's label and the progress where it ends; the tests run from the last one to `end` */
  steps: [string, number][]
  score?: number
  note: string
  took: number
  cost: number
}

const GEMINI = 'i-simple-icons-googlegemini'

const PLANS: Plan[] = [
  { id: 'opus', name: 'Opus 5.5', approach: 'Add a retry with backoff', icon: 'i-logos-claude-icon', dur: 9.1, end: 1, steps: [['Reading checkout.spec.ts', 0.22], ['Writing the retry', 0.46]], score: 78, note: '20/20 runs green · adds 1.4s per test', took: 156_000, cost: 0.31 },
  { id: 'gpt', name: 'GPT-6 Sol', approach: 'Mock the payment API', icon: 'i-simple-icons-openai', dur: 7.3, end: 1, steps: [['Reading payment.ts', 0.22], ['Writing the mock', 0.49]], score: 94, note: '20/20 runs green · suite 30% faster', took: 126_000, cost: 0.27 },
  { id: 'gemini', name: 'Gemini 3.8 Pro', approach: 'Wait for the network to settle', icon: GEMINI, dur: 9.7, end: 0.62, steps: [['Reading checkout.spec.ts', 0.2], ['Adding the waits', 0.335]], note: 'Still flaky – 3 of 20 runs failed', took: 104_000, cost: 0.18 },
]

// One race, then a pause on the result before it starts over
const LOOP = 14.9
const START = 0.03

function attemptAt(p: Plan, t: number): Attempt {
  const base = { id: p.id, name: p.name, approach: p.approach, icon: p.icon }
  const raw = Math.min(p.end, Math.max(0, t) / p.dur)
  if (raw >= p.end) {
    return p.end < 1
      ? { ...base, status: 'failed', progress: p.end, note: p.note, took: p.took, cost: p.cost }
      : { ...base, status: 'done', progress: 1, score: p.score, note: p.note, took: p.took, cost: p.cost }
  }
  // The bar shows a sliver from the start; the cost counts up from zero
  const progress = Math.max(START, raw)
  const from = p.steps[p.steps.length - 1]![1]
  const step = p.steps.find(([, until]) => progress < until)?.[0]
    ?? `Running tests ${Math.min(20, Math.max(1, Math.ceil(((progress - from) / (p.end - from)) * 20)))}/20`
  return { ...base, status: 'running', progress, step, cost: (p.cost * raw) / p.end }
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ParallelAttempts from './ParallelAttempts.vue'

const t = ref(0)
const picked = ref<string>()
const run = ref(0)
const attempts = computed(() => PLANS.map(p => attemptAt(p, t.value)))

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  const t0 = performance.now()
  timer = setInterval(() => {
    const next = ((performance.now() - t0) / 1000) % LOOP
    if (next < t.value) {
      picked.value = undefined
      run.value++
    }
    t.value = next
  }, 100)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <ParallelAttempts
    :key="run"
    v-model:picked="picked"
    class="mx-auto w-full max-w-[720px]"
    :attempts="attempts"
    task="Fix the flaky checkout test"
  >
    <template #icon="{ attempt }">
      <UIcon :name="attempt.icon!" class="size-3.5" :class="attempt.icon === GEMINI && 'pac-gemini'" />
    </template>
  </ParallelAttempts>
</template>

<style>
.pac-gemini { background: linear-gradient(to top right, #1c7dff, #1c69ff 52%, #b04dff); }
</style>

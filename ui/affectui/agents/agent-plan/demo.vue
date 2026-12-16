<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentPlan, { type PlanStatus, type PlanStep } from './AgentPlan.vue'

const PLAN: PlanStep[] = [
  { id: 'revenue', title: 'Pull Q3 revenue and ARR', detail: 'Monthly revenue, ARR and net retention', tool: 'stripe.query' },
  { id: 'launches', title: 'Summarize product launches', detail: 'Shipped projects and adoption', tool: 'linear.search' },
  { id: 'slides', title: 'Build the KPI slides', detail: 'Six charts in the board template', tool: 'slides.create' },
  { id: 'memo', title: 'Draft the board memo', detail: 'One page, wins, risks and asks', tool: 'docs.write' },
  { id: 'send', title: 'Send the draft to Maya for review', tool: 'gmail.draft' },
]
// How long each step runs in the demo; the slides fail the first time
const TAKES: Record<string, number> = { revenue: 1300, launches: 1100, memo: 1250, slides: 1350, send: 900 }

const steps = ref<PlanStep[]>([])
const status = ref<PlanStatus>('draft')
let timers: ReturnType<typeof setTimeout>[] = []
let failOnce = true
let auto = false

function later(ms: number, fn: () => void) {
  timers.push(setTimeout(fn, ms))
}
function clear() {
  timers.forEach(clearTimeout)
  timers = []
}

function patch(id: string, change: Partial<PlanStep>) {
  steps.value = steps.value.map(s => (s.id === id ? { ...s, ...change } : s))
}

function runFrom(from: number) {
  const step = steps.value[from]
  if (!step) {
    status.value = 'done'
    if (auto) later(3700, autoplay)
    return
  }
  patch(step.id, { status: 'active', error: undefined })
  if (step.id === 'slides' && failOnce) {
    failOnce = false
    later(1400, () => {
      patch(step.id, { status: 'failed', error: 'Slides API timed out after 30s' })
      if (auto) later(1600, () => onRetry(step.id))
    })
    return
  }
  later(TAKES[step.id] ?? 1200, () => {
    patch(step.id, { status: 'done' })
    runFrom(from + 1)
  })
}

function onRun(final: PlanStep[]) {
  clear()
  steps.value = final.map(s => ({ ...s, status: 'pending', error: undefined }))
  status.value = 'running'
  later(300, () => runFrom(0))
}

function onRetry(id: string) {
  clear()
  const index = steps.value.findIndex(s => s.id === id)
  steps.value = steps.value.map((s, i) => (i >= index ? { ...s, status: 'pending', error: undefined } : s))
  later(300, () => runFrom(index))
}

function reset() {
  clear()
  auto = false
  failOnce = true
  status.value = 'draft'
  steps.value = PLAN.map(s => ({ ...s, status: 'pending' }))
}

// Review first: the memo moves up before the slides, then the plan runs, fails once, retries and loops
function autoplay() {
  reset()
  auto = true
  later(1200, () => {
    const s = steps.value.slice()
    const [memo] = s.splice(3, 1)
    s.splice(2, 0, memo!)
    steps.value = s
  })
  later(2700, () => onRun(steps.value))
}

// Any click hands the demo over to the visitor
function userRun(final: PlanStep[]) {
  auto = false
  onRun(final)
}
function userRetry(id: string) {
  auto = false
  onRetry(id)
}

reset()
onMounted(autoplay)
onBeforeUnmount(clear)
</script>

<template>
  <AgentPlan
    v-model:steps="steps"
    title="Prepare the Q3 board update"
    estimate="~2 min"
    :status="status"
    @run="userRun"
    @cancel="reset"
    @retry="userRetry"
  />
</template>

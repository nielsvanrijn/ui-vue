<script lang="ts">
import type { PlanStep } from './PlanVsActual.vue'

interface Script {
  id: string
  title: string
  plan: number
  deps?: string[]
  /** When it really starts and ends, in seconds */
  start: number
  end: number
  cost: number
}

const SCRIPT: Script[] = [
  { id: 'brief', title: 'Read the brief', plan: 20, start: 0, end: 16, cost: 0.03 },
  { id: 'copy', title: 'Draft the copy', plan: 40, deps: ['brief'], start: 17, end: 69, cost: 0.26 },
  { id: 'layout', title: 'Build the layout', plan: 60, deps: ['brief'], start: 17, end: 102, cost: 0.42 },
  { id: 'tests', title: 'Write the tests', plan: 30, deps: ['copy'], start: 70, end: 98, cost: 0.11 },
  { id: 'stripe', title: 'Wire up Stripe', plan: 45, deps: ['layout'], start: 103, end: 141, cost: 0.14 },
  { id: 'fix', title: 'Run tests and fix', plan: 35, deps: ['tests', 'stripe'], start: 142, end: 197, cost: 0.31 },
  { id: 'pr', title: 'Open the pull request', plan: 15, deps: ['fix'], start: 198, end: 212, cost: 0.03 },
]

// Ten seconds of the run pass every second; the finished run rests a few seconds before it starts over
const SPEED = 10
const END = 212
const REST = 4

function stepsAt(t: number): PlanStep[] {
  return SCRIPT.map(s => ({
    id: s.id,
    title: s.title,
    plan: s.plan * 1000,
    deps: s.deps,
    start: t >= s.start ? s.start * 1000 : undefined,
    end: t >= s.end ? s.end * 1000 : undefined,
    cost: t <= s.start ? 0 : s.cost * Math.min(1, (t - s.start) / (s.end - s.start)),
  }))
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import PlanVsActual from './PlanVsActual.vue'

const t = ref(0)
const now = computed(() => Math.min(t.value, END) * 1000)
const steps = computed(() => stepsAt(Math.min(t.value, END)))

let frame = 0
onMounted(() => {
  const t0 = performance.now()
  const tick = () => {
    t.value = (((performance.now() - t0) / 1000) * SPEED) % (END + REST * SPEED)
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
})
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<template>
  <div class="pvac-stage -m-6 flex min-h-[560px] items-center rounded-lg px-6 py-12 sm:-m-[45px] sm:px-[45px]">
    <PlanVsActual
      class="mx-auto w-full max-w-[756px]"
      :steps="steps"
      :now="now"
      task="Ship the pricing page"
      :budget="1.03"
    />
  </div>
</template>

<style>
/* The original's stage: Inter on a slightly cooler grey */
.pvac-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; background: #fafafa; }
.dark .pvac-stage { background: #1f1f21; }
</style>

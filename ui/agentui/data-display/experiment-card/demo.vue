<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useOnScreen } from '../../../motion'
import ExperimentCard, { type ExperimentMetric, type ExperimentVariant } from './ExperimentCard.vue'

const metrics: ExperimentMetric[] = [
  { id: 'conversion', label: 'Conversion', format: n => `${n.toFixed(1)}%` },
  { id: 'revenue', label: 'Revenue', format: n => `$${n.toFixed(2)}` },
  { id: 'bounce', label: 'Bounce', format: n => `${n.toFixed(1)}%`, lowerIsBetter: true },
]
const variants: ExperimentVariant[] = [
  { id: 'a', key: 'A', name: 'Start free trial', control: true, visitors: 4790, values: { conversion: 4.2, revenue: 18.4, bounce: 41.3 } },
  { id: 'b', key: 'B', name: 'Try it free', visitors: 4812, values: { conversion: 4.7, revenue: 19.1, bounce: 38.2 }, confidence: { conversion: 96, revenue: 81, bounce: 92 } },
  { id: 'c', key: 'C', name: 'Get started – $0', visitors: 4776, values: { conversion: 4.0, revenue: 21.6, bounce: 43.9 }, confidence: { conversion: 58, revenue: 94, bounce: 88 } },
]

const open = ref(false)
const metric = ref('conversion')
const winner = ref<string | null>(null)
const shipped = ref('')

// Loops open → each metric → closed until someone takes over
const steps: (() => void)[] = [
  () => (open.value = true),
  () => (metric.value = 'revenue'),
  () => (metric.value = 'bounce'),
  () => (metric.value = 'conversion'),
  () => (open.value = false),
]
let step = 0
const root = ref<HTMLElement>()
const onScreen = useOnScreen(root)
let first: ReturnType<typeof setTimeout> | undefined
let cycle: ReturnType<typeof setInterval> | undefined
function next() {
  if (!onScreen.value) return
  steps[step]!()
  step = (step + 1) % steps.length
}
function stop() {
  clearTimeout(first)
  clearInterval(cycle)
}
onMounted(() => {
  first = setTimeout(() => {
    next()
    cycle = setInterval(next, 2200)
  }, 400)
})
onBeforeUnmount(stop)
</script>

<template>
  <div ref="root" class="mx-auto flex min-h-[320px] w-full max-w-[340px] flex-col items-center gap-3" @pointerdown="stop" @pointerenter="stop" @keydown="stop">
    <ExperimentCard
      v-model:open="open"
      v-model:metric="metric"
      v-model:winner="winner"
      title="Signup button copy"
      :status="{ label: 'Running', tone: 'green' }"
      note="Day 9 of 14"
      :metrics="metrics"
      :variants="variants"
      :action="{ label: v => `Ship ${v.key}`, onClick: v => (shipped = v.name) }"
    />
    <p v-if="shipped" class="m-0 text-center text-xs text-muted">
      Shipping “{{ shipped }}”
    </p>
  </div>
</template>

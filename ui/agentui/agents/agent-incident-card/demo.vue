<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentIncidentCard, { type IncidentChange, type IncidentPoint, type IncidentStatus } from './AgentIncidentCard.vue'

const STEP = 30_000
const CALM = 30
const START = 24
const USUAL = 0.03

const wobble = (seed: number) => {
  const x = Math.sin(seed * 12.9898) * 43758.5453
  return x - Math.floor(x)
}
const CLIMB = [0.05, 0.13, 0.18, 0.21, 0.27, 0.32, 0.34]
function valueAt(i: number, down?: number) {
  if (down != null) return Math.max(0.026, 0.38 * 0.62 ** down) + (wobble(i) - 0.5) * 0.01
  if (i < CALM) return USUAL + (wobble(i) - 0.5) * 0.014
  return (CLIMB[i - CALM] ?? 0.375 + (wobble(i) - 0.5) * 0.05)
}

// A fixed start keeps server and client alike; the real clock takes over once mounted
const first = ref(Date.UTC(2026, 0, 12, 9, 30))
const points = ref<IncidentPoint[]>([])
const changes = ref<IncidentChange[]>([])
const status = ref<IncidentStatus>('ongoing')
const endedAt = ref<number>()
let fixedAt: number | undefined

function build(start: number) {
  first.value = start
  points.value = Array.from({ length: CALM + 22 }, (_, i) => ({ time: start + i * STEP, value: valueAt(i) }))
  changes.value = [{ id: 'v8', time: start + (START + 2) * STEP, label: 'Prompt v8' }]
}
build(first.value)

let timer: ReturnType<typeof setInterval> | undefined
let wait: ReturnType<typeof setTimeout> | undefined
function tick() {
  const i = points.value.length
  const down = fixedAt == null ? undefined : i - fixedAt
  points.value = [...points.value, { time: first.value + i * STEP, value: valueAt(i, down) }]
  if (down === 9) {
    status.value = 'resolved'
    endedAt.value = first.value + i * STEP
  }
  if (down === 12) clearInterval(timer)
}
onMounted(() => {
  build(Math.floor(Date.now() / 60_000) * 60_000 - (CALM + 21) * STEP)
  timer = setInterval(tick, 1100)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  clearTimeout(wait)
})

function rollBack() {
  return new Promise<void>((resolve) => {
    wait = setTimeout(() => {
      fixedAt = points.value.length - 1
      changes.value = [...changes.value, { id: 'v7', time: points.value.at(-1)!.time, label: 'Back to v7', kind: 'fix' }]
      status.value = 'recovering'
      resolve()
    }, 1600)
  })
}
</script>

<template>
  <AgentIncidentCard
    title="Bookings are failing"
    :agent="{ id: 'research', name: 'Travel agent' }"
    :status="status"
    :points="points"
    :usual="USUAL"
    :started-at="first + (CALM - 1) * STEP"
    :ended-at="endedAt"
    :changes="changes"
    :cause="{ title: 'Prompt v8 went live', detail: '2 minutes before the first error' }"
    :affected="38"
    :runs="[
      { id: '5120', label: 'Book the train to Lyon', error: 'Date is missing', icon: 'i-logos-google-calendar' },
      { id: '5117', label: 'Book a room in Lyon', error: 'Date is missing', icon: 'i-logos-google-calendar' },
      { id: '5114', label: 'Email the itinerary', error: 'No booking to attach', icon: 'i-logos-google-gmail' },
    ]"
    :action="{ label: 'Roll back to v7', busy: 'Rolling back', done: 'Rolled back' }"
    default-open
    @action="rollBack"
    @view-runs="() => {}"
  />
</template>

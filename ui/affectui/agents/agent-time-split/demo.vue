<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentTimeSplit, { type TimeSlice } from './AgentTimeSplit.vue'

const H = 3_600_000
const M = 60_000
const step = ref(0)
const work = ref(24 * H + 28 * M)
const tools = ref(6 * H + 12 * M)
const wait = ref(10 * H + 41 * M)
// Steps 7–9 of every ten the agent waits on you; otherwise it works
const waiting = ref(false)

const slices = (): TimeSlice[] => [
  { id: 'work', label: 'Working', ms: work.value },
  { id: 'tools', label: 'Tool calls', ms: tools.value },
  { id: 'wait', label: 'Waiting on you', ms: wait.value },
  { id: 'idle', label: 'Idle', ms: 3 * H + 39 * M },
]

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    step.value++
    waiting.value = [7, 8, 9].includes(((step.value - 1) % 10) + 1)
    tools.value += 3 * M
    if (waiting.value) wait.value += 6 * M
    else work.value = 24 * H + 28 * M + step.value * 7 * M
  }, 1400)
})
onBeforeUnmount(() => clearInterval(timer))

function open() {}
</script>

<template>
  <AgentTimeSplit title="Support agent this week" :live="!waiting" :slices="slices()" @action="open" />
</template>

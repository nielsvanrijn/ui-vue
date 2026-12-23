<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentIsland, { type IslandStatus, type IslandStep } from './AgentIsland.vue'

const SCRIPT: [number, IslandStep][] = [
  [0, { id: 'think', kind: 'think', label: 'Thinking about the logout bug' }],
  [2.2, { id: 'search', kind: 'search', label: 'Searching for “session expired”', detail: '7 hits' }],
  [4.4, { id: 'read-session', kind: 'read', label: 'Reading session.ts', detail: '212 lines' }],
  [6.6, { id: 'read-middleware', kind: 'read', label: 'Reading middleware.ts', detail: '88 lines' }],
  [8.8, { id: 'edit', kind: 'edit', label: 'Editing session.ts', detail: '+12 −4' }],
  [11, { id: 'test', kind: 'run', label: 'Running the tests', detail: '48 passed' }],
]
const DONE_AT = 13.2
const LOOP = 17.4
const TICK = 100

const steps = ref<IslandStep[]>([SCRIPT[0]![1]])
const status = ref<IslandStatus>('working')
const elapsed = ref(0)
// The demo's own clock – it stands still while the run is paused
let clock = 0
let timer: ReturnType<typeof setInterval> | undefined
let restart: ReturnType<typeof setTimeout> | undefined

function step() {
  if (status.value === 'paused' || status.value === 'idle') return
  clock += TICK / 1000
  if (clock >= LOOP) clock = 0
  const shown = SCRIPT.filter(([at]) => at <= clock).map(([, s]) => s)
  if (shown.length !== steps.value.length) steps.value = shown
  status.value = clock >= DONE_AT ? 'done' : 'working'
  elapsed.value = Math.min(clock, DONE_AT)
}

onMounted(() => {
  step()
  timer = setInterval(step, TICK)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  clearTimeout(restart)
})

function pauseChange(paused: boolean) {
  status.value = paused ? 'paused' : 'working'
}
function stop() {
  status.value = 'idle'
  steps.value = []
  elapsed.value = 0
  restart = setTimeout(() => {
    clock = 0
    steps.value = [SCRIPT[0]![1]]
    status.value = 'working'
  }, 4500)
}
</script>

<template>
  <div class="-m-6 flex min-h-[400px] justify-center px-4 pt-[61px] sm:-m-[45px] sm:min-h-[520px] sm:pt-[85px]">
    <AgentIsland
      :agent="{ id: 'lumen', name: 'Lumen' }"
      :steps="steps"
      :status="status"
      :progress="Math.min(1, elapsed / DONE_AT)"
      :elapsed="elapsed"
      summary="Fixed the logout bug"
      @pause-change="pauseChange"
      @stop="stop"
    />
  </div>
</template>

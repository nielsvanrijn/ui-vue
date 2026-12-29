<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentSwimlaneCard from './AgentSwimlaneCard.vue'
import type { LaneAgent, LaneStep } from './swimlane-card'

const agents: LaneAgent[] = [
  { id: 'planner', name: 'Planner' },
  { id: 'builder', name: 'Builder' },
  { id: 'designer', name: 'Designer' },
]
const steps: LaneStep[] = [
  { id: 'plan', agent: 'planner', label: 'Split issue', icon: { icon: 'i-simple-icons-linear', color: '#5e6ad2' }, start: 0.6, end: 6 },
  { id: 'build', agent: 'builder', label: 'Build setup steps', icon: 'i-simple-icons-github', start: 7, end: 18, from: 'plan' },
  { id: 'check', agent: 'designer', label: 'Compare frames', icon: 'i-logos-figma', start: 12.5, end: 21.5, from: 'build' },
  { id: 'ship', agent: 'planner', label: 'Ship preview', icon: 'i-simple-icons-vercel', start: 23, end: 30, from: ['build', 'check'] },
]
const END = 30
const REST = 4

const time = ref(0)
const running = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
function play() {
  time.value = 0
  running.value = true
  timer = setTimeout(() => {
    time.value = END
    running.value = false
    timer = setTimeout(play, REST * 1000)
  }, END * 1000)
}
onMounted(play)
onBeforeUnmount(() => clearTimeout(timer))

const menu = [
  { id: 'link', label: 'Copy link' },
  { id: 'duplicate', label: 'Duplicate' },
  { id: 'archive', label: 'Archive', danger: true },
]
</script>

<template>
  <div class="mx-auto min-h-[440px] w-full max-w-[392px] px-4 pt-16 sm:min-h-[430px] sm:pt-22">
    <AgentSwimlaneCard
      title="Onboarding Flow"
      :agents="agents"
      :steps="steps"
      :time="time"
      :running="running"
      priority="urgent"
      :menu="menu"
      default-open
    />
  </div>
</template>

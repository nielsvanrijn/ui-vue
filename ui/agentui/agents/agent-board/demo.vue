<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useOnScreen } from '../../../motion'
import AgentBoard from './AgentBoard.vue'
import type { BoardAgent, BoardOutput, BoardProject, BoardUpdate } from './board'

const agents = ref<BoardAgent[]>([
  { id: 'claude', name: 'Claude Code', logo: 'i-logos-claude-icon', tone: 'orange' },
  { id: 'kenny', name: 'Kenny', tone: 'purple' },
  { id: 'codex', name: 'Codex', logo: 'i-simple-icons-openai', tone: 'blue' },
  { id: 'keith', name: 'Keith', tone: 'pink' },
])
// Our own bots get a round badge instead of a brand logo
const badges: Record<string, { color: string, round: boolean }> = {
  kenny: { color: '#9b5cf6', round: true },
  keith: { color: '#f5294b', round: false },
}

const projects = ref<BoardProject[]>([
  { id: 'support', name: 'Support inbox', source: { name: 'Intercom', logo: 'i-simple-icons-intercom', color: '#1f8ded' } },
  { id: 'billing', name: 'billing-api', source: { name: 'GitHub', logo: 'i-simple-icons-github' } },
  { id: 'onboarding', name: 'Onboarding', source: { name: 'Linear', logo: 'i-simple-icons-linear', color: '#5e6ad2' } },
  { id: 'design', name: 'Design system', source: { name: 'Figma', logo: 'i-logos-figma' } },
])

const outputs: BoardOutput[] = [
  { id: 'replies', name: 'Replies' },
  { id: 'prs', name: 'Pull requests' },
  { id: 'tickets', name: 'Tickets' },
  { id: 'docs', name: 'Docs' },
]

const start: BoardUpdate[] = [
  { id: 's1', agent: 'claude', project: 'support', text: 'Answered 14 billing tickets', output: 'replies', ref: '#4812' },
  { id: 's2', agent: 'codex', project: 'billing', text: 'Opened PR #598 – retry failed webhooks', output: 'prs', ref: '#598' },
  { id: 's3', agent: 'claude', project: 'billing', text: 'Wrote the Stripe v2 migration', output: 'prs', ref: '#601' },
  { id: 's4', agent: 'kenny', project: 'onboarding', text: 'Drafted the welcome email', output: 'tickets', ref: 'ENG-212' },
  { id: 's5', agent: 'keith', project: 'design', text: 'Documented the new Button tokens', output: 'docs', ref: 'Buttons' },
  { id: 's6', agent: 'keith', project: 'onboarding', text: 'Rewrote the welcome checklist', output: 'docs', ref: 'Welcome' },
]

type Step = Omit<BoardUpdate, 'id'> & { asks?: string, signed?: boolean }
const steps: Step[] = [
  { agent: 'kenny', project: 'onboarding', text: 'Split ENG-212 into 3 sub-tasks', output: 'tickets', ref: 'ENG-215' },
  { agent: 'claude', project: 'support', text: 'Answered 6 refund questions', output: 'replies', ref: '#4830' },
  { agent: 'claude', project: 'billing', text: 'Backfilled 2,184 invoices', output: 'prs', ref: '#603', asks: 'Sign off the Stripe v2 migration' },
  { agent: 'codex', project: 'support', text: 'Fixed the refund macro', output: 'prs', ref: '#602' },
  { agent: 'keith', project: 'design', text: 'Added dark mode to the Card docs', output: 'docs', ref: 'Card' },
  { agent: 'codex', project: 'design', text: 'Opened PR #604 – rename color tokens', output: 'prs', ref: '#604' },
  { agent: 'claude', project: 'billing', text: 'Merged #603 after your sign-off', output: 'prs', ref: '#603', signed: true },
  { agent: 'kenny', project: 'support', text: 'Tagged 9 tickets as onboarding', output: 'tickets', ref: 'ENG-219' },
  { agent: 'codex', project: 'onboarding', text: 'Fixed the invite email link', output: 'prs', ref: '#606' },
  { agent: 'keith', project: 'billing', text: 'Wrote the v3.2 changelog', output: 'docs', ref: 'v3.2' },
]

const host = ref<HTMLElement>()
const onScreen = useOnScreen(host)
const TICK = 1700
const updates = ref<BoardUpdate[]>([...start])
const highlight = ref<string | null>(null)
let i = 0
let n = 0
let timer: ReturnType<typeof setInterval> | undefined
const timers: ReturnType<typeof setTimeout>[] = []
const idle = new Map<string, ReturnType<typeof setTimeout>>()

function setNeeds(project: string, needs?: BoardProject['needs']) {
  projects.value = projects.value.map(p => (p.id === project ? { ...p, needs } : p))
}
function work(agent: string) {
  const set = (status: BoardAgent['status']) => (agents.value = agents.value.map(a => (a.id === agent ? { ...a, status } : a)))
  set('working')
  clearTimeout(idle.get(agent))
  idle.set(agent, setTimeout(() => set('idle'), 4200))
}

function tick() {
  if (!onScreen.value) return
  if (i >= steps.length) {
    i = 0
    updates.value = [...start]
    projects.value = projects.value.map(p => ({ ...p, needs: undefined }))
    return
  }
  const { asks, signed, ...step } = steps[i++]!
  if (signed) setNeeds(step.project)
  work(step.agent)
  updates.value = [...updates.value, { ...step, id: `n${n++}` }]
  // The question shows once the spark has reached the project
  if (asks) timers.push(setTimeout(() => setNeeds(step.project, { agent: step.agent, text: asks }), 1000))
}

onMounted(() => {
  timers.push(setTimeout(() => {
    tick()
    timer = setInterval(tick, TICK)
  }, 1500))
})
onBeforeUnmount(() => {
  clearInterval(timer)
  timers.forEach(clearTimeout)
  idle.forEach(clearTimeout)
})

function onReview(project: BoardProject) {
  setNeeds(project.id)
}
</script>

<template>
  <div ref="host" class="mx-auto max-w-[772px]">
    <AgentBoard
      v-model:highlight="highlight"
      :agents="agents"
      :projects="projects"
      :outputs="outputs"
      :updates="updates"
      @review="onReview"
    >
      <template #agent-icon="{ agent, size }">
        <svg v-if="badges[agent.id]" :width="size" :height="size" viewBox="0 0 20 20" aria-hidden="true">
          <circle v-if="badges[agent.id]!.round" cx="10" cy="10" r="8.75" :fill="badges[agent.id]!.color" />
          <rect v-else x="2.5" y="3" width="15" height="14.2" rx="7" ry="6.8" :fill="badges[agent.id]!.color" />
          <path d="M6.3 7.3l1.8 3.1M10.2 6.9l.5 3.3" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" />
        </svg>
        <UIcon v-else-if="agent.logo" :name="agent.logo" class="text-highlighted" :style="{ width: `${size}px`, height: `${size}px` }" />
      </template>
      <template #project-icon="{ project }">
        <!-- Intercom's mark sits on white, so its bars read white -->
        <span v-if="project.id === 'support'" class="relative grid size-5 shrink-0 place-items-center">
          <span class="absolute inset-[3px] rounded-[2px] bg-white" />
          <UIcon name="i-simple-icons-intercom" class="relative size-5 text-[#1f8ded]" />
        </span>
        <UIcon v-else :name="project.source?.logo ?? 'i-lucide-folder-git-2'" class="size-5 shrink-0" :class="!project.source?.color && 'text-highlighted'" :style="project.source?.color ? { color: project.source.color } : undefined" />
      </template>
    </AgentBoard>
  </div>
</template>

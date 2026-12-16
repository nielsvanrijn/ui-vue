<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import DelegateBoard, { type DelegateAgent, type DelegateMode, type DelegateSuggestion, type DelegateTask } from './DelegateBoard.vue'

const HUBSPOT = { icon: 'i-simple-icons-hubspot', color: '#FF7A59' }

const agents: DelegateAgent[] = [
  { id: 'researcher', name: 'Researcher', model: 'Opus 5.5', avatar: 'i-logos-claude-icon', current: 6, rate: 0.08 },
  { id: 'writer', name: 'Writer', model: 'Sonnet 5.5', avatar: 'i-logos-claude-icon', rate: 0.03 },
  { id: 'coder', name: 'Coder', model: 'GPT-6 Sol', avatar: 'i-simple-icons-openai', current: 14, rate: 0.06 },
  { id: 'ops', name: 'Ops', model: 'Gemini 3.8 Flash', avatar: 'i-logos-google-gemini-icon', rate: 0.01 },
]

const start = (): DelegateTask[] => [
  { id: 'competitor', title: 'Competitor scan', estimate: 20, agentId: 'researcher' },
  { id: 'refactor', title: 'Refactor auth', estimate: 25, agentId: 'coder' },
  { id: 'stripe', title: 'Upgrade Stripe SDK', estimate: 8, tools: ['i-selfhst-stripe', 'i-simple-icons-github'], agentId: 'coder' },
  { id: 'release', title: 'Write release notes', estimate: 12, tools: ['i-simple-icons-notion', 'i-simple-icons-github'] },
  { id: 'flaky', title: 'Fix flaky checkout test', estimate: 20, tools: ['i-simple-icons-github'] },
  { id: 'churn', title: 'Summarize churn calls', estimate: 15, tools: ['i-logos-slack-icon', 'i-simple-icons-notion'] },
  { id: 'pricing', title: 'Update pricing page', estimate: 10, tools: ['i-logos-figma'] },
  { id: 'crm', title: 'Clean up CRM duplicates', estimate: 18, tools: [HUBSPOT] },
]

const tasks = ref(start())
const mode = ref<DelegateMode>('manual')
const suggestion = ref<DelegateSuggestion | null>(null)
const touched = ref(false)

function assign(taskId: string, agentId: string | null) {
  const task = tasks.value.find(t => t.id === taskId)
  if (!task) return
  tasks.value = [...tasks.value.filter(t => t.id !== taskId), { ...task, agentId }]
  if (suggestion.value?.taskId === taskId) suggestion.value = null
}

// A scripted round – suggest, hand off, rebalance, then Auto – on a loop until someone takes over
const script: (() => void)[] = [
  () => (suggestion.value = { taskId: 'release', agentId: 'writer' }),
  () => assign('release', 'writer'),
  () => (suggestion.value = { taskId: 'flaky', agentId: 'coder' }),
  () => assign('flaky', 'coder'),
  () => (suggestion.value = { taskId: 'stripe', agentId: 'ops' }),
  () => assign('stripe', 'ops'),
  () => (mode.value = 'auto'),
  () => {},
  () => {},
  () => {},
  () => {},
  () => {
    mode.value = 'manual'
    suggestion.value = null
    tasks.value = start()
  },
]
let step = 0
let timer: ReturnType<typeof setInterval> | undefined
function next() {
  if (touched.value) return clearInterval(timer)
  script[step % script.length]!()
  step++
}
let first: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  first = setTimeout(() => {
    next()
    timer = setInterval(next, 1500)
  }, 600)
})
onBeforeUnmount(() => {
  clearTimeout(first)
  clearInterval(timer)
})

function takeOver() {
  if (touched.value) return
  touched.value = true
  suggestion.value = null
}
</script>

<template>
  <div class="mx-auto w-full max-w-[756px] py-8" @pointerdown="takeOver" @keydown="takeOver">
    <DelegateBoard
      v-model:mode="mode"
      :agents="agents"
      :tasks="tasks"
      :suggestion="suggestion"
      :on-assign="assign"
    />
  </div>
</template>

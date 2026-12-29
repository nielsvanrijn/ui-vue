<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AgentGroup, { type GroupAgent, type GroupMessage, type GroupState } from './AgentGroup.vue'

const lead: GroupAgent = { id: 'claude', name: 'Claude', logo: 'i-logos-claude-icon' }
const TEAM: (GroupAgent & { ask: string, answer: string })[] = [
  { id: 'gemini', name: 'Gemini', logo: 'i-logos-google-gemini-icon', task: 'Sum up the feedback', ask: 'Sum up what testers said about the beta', answer: 'Done – 48 replies, two clear themes' },
  { id: 'chatgpt', name: 'ChatGPT', logo: 'i-simple-icons-openai', task: 'Draft the launch mail', ask: 'Draft the launch mail in our own voice', answer: 'Draft is ready, 140 words' },
  { id: 'cursor', name: 'Cursor', logo: 'i-simple-icons-cursor', task: 'Build the invite page', ask: 'Build the invite page behind a flag', answer: 'Page is up, all 31 tests pass' },
  { id: 'grok', name: 'Grok', logo: 'i-logos-grok-icon', task: 'Find the best send time', ask: 'Find out when our readers open mail', answer: 'Tuesday, 10 in the morning' },
  { id: 'perplexity', name: 'Perplexity', logo: 'i-simple-icons-perplexity', color: '#1fa6b8', task: 'Check every claim', ask: 'Check each claim in the mail', answer: 'One number was old – fixed it' },
  { id: 'proof', name: 'Proof', color: '#13b3a0', task: 'Proofread the lot', ask: 'Read it all once more before it goes', answer: 'Two typos gone, ready to send' },
]
// Agent i starts at step 2i and reports back at step 2i + 3
const LAST = TEAM.length * 2 + 4

const step = ref(0)
const agents = computed<GroupAgent[]>(() => TEAM.map(({ ask, answer, ...agent }, i) => {
  const state: GroupState = step.value >= i * 2 + 3 ? 'done' : step.value >= i * 2 ? 'working' : 'queued'
  return { ...agent, state }
}))
const message = computed<GroupMessage>(() => {
  const s = Math.min(step.value, TEAM.length * 2 + 1)
  const back = s % 2 === 1 && s >= 3
  const who = TEAM[back ? (s - 3) / 2 : Math.floor(s / 2)]!
  return back ? { from: who.id, to: 'claude', text: who.answer } : { from: 'claude', to: who.id, text: who.ask }
})

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => (timer = setInterval(() => (step.value = (step.value + 1) % (LAST + 1)), 1900)))
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="flex justify-center">
    <AgentGroup title="Beta launch" :lead="lead" :agents="agents" :message="message" default-open />
  </div>
</template>

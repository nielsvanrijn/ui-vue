<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentOrgChart, { type OrgEscalation, type OrgNode } from './AgentOrgChart.vue'

// Portraits from randomuser.me
const nodes = ref<OrgNode[]>([
  { id: 'lena', kind: 'person', name: 'Lena Hoffmann', role: 'Operations lead', avatar: 'https://randomuser.me/api/portraits/women/44.jpg' },
  { id: 'noah', kind: 'person', name: 'Noah Bennett', role: 'Support lead', avatar: 'https://randomuser.me/api/portraits/men/32.jpg', parent: 'lena' },
  { id: 'mara', kind: 'person', name: 'Mara Lindqvist', role: 'Engineering lead', avatar: 'https://randomuser.me/api/portraits/women/68.jpg', parent: 'lena' },
  { id: 'triage', kind: 'agent', name: 'Triage', model: 'Haiku 4.5', logo: 'i-logos-claude-icon', status: 'working', parent: 'noah', pattern: [0, 0, 0, 1, 0, 1, 1, 1, 1], task: 'Sorting 12 new tickets from the night shift.', tools: [{ name: 'Linear', logo: 'i-simple-icons-linear', color: '#5e6ad2' }, { name: 'Slack', logo: 'i-logos-slack-icon' }, { name: 'Notion', logo: 'i-simple-icons-notion' }] },
  { id: 'refunds', kind: 'agent', name: 'Refunds', model: 'Sonnet 4.5', logo: 'i-logos-claude-icon', status: 'working', parent: 'noah', pattern: [1, 1, 1, 0, 1, 0, 1, 1, 1], task: 'Checks refund requests against the policy.', tools: [{ name: 'Stripe', logo: 'i-selfhst-stripe' }, { name: 'Slack', logo: 'i-logos-slack-icon' }] },
  { id: 'review', kind: 'agent', name: 'Code review', model: 'GPT-5', logo: 'i-simple-icons-openai', status: 'working', parent: 'mara', pattern: [0, 1, 0, 1, 1, 1, 1, 0, 1], task: 'Reviewing PR #482 – export queue.', tools: [{ name: 'GitHub', logo: 'i-simple-icons-github' }, { name: 'Linear', logo: 'i-simple-icons-linear', color: '#5e6ad2' }, { name: 'Vercel', logo: 'i-simple-icons-vercel' }, { name: 'Sentry', logo: 'i-logos-sentry-icon' }] },
  { id: 'tests', kind: 'agent', name: 'Test runner', model: 'Gemini 2.5', logo: 'i-logos-google-gemini-icon', status: 'working', parent: 'review', pattern: [1, 0, 1, 1, 1, 1, 0, 1, 0], task: 'Runs the e2e suite on every review.', tools: [{ name: 'GitHub', logo: 'i-simple-icons-github' }, { name: 'Vercel', logo: 'i-simple-icons-vercel' }] },
  { id: 'docs', kind: 'agent', name: 'Docs writer', model: 'Sonnet 4.5', logo: 'i-logos-claude-icon', status: 'idle', parent: 'review', pattern: [1, 1, 1, 0, 1, 0, 1, 1, 1], task: 'Updates the docs for merged changes.', tools: [{ name: 'Notion', logo: 'i-simple-icons-notion' }, { name: 'Figma', logo: 'i-logos-figma' }, { name: 'GitHub', logo: 'i-simple-icons-github' }] },
])

const QUEUE: OrgEscalation[] = [
  { id: 'e1', from: 'refunds', label: 'Refund €640 for order #48213?' },
  { id: 'e2', from: 'tests', label: 'One flaky test – rerun or skip?' },
]
const escalations = ref<OrgEscalation[]>([])
let timers: ReturnType<typeof setTimeout>[] = []

function resolve(e: OrgEscalation) {
  escalations.value = escalations.value.filter(x => x.id !== e.id)
}
function setStatus(id: string, status: OrgNode['status']) {
  nodes.value = nodes.value.map(n => (n.id === id ? { ...n, status } : n))
}

// Requests come in, wait a while and get approved; agents pick work up and put it down – then it starts over
let round = 0
function play() {
  round++
  const r = round
  const at = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))
  setStatus('triage', 'working')
  at(1650, () => (escalations.value = [...escalations.value, { ...QUEUE[0]!, id: `e1-${r}` }]))
  at(5000, () => setStatus('docs', 'working'))
  at(7850, () => (escalations.value = [...escalations.value, { ...QUEUE[1]!, id: `e2-${r}` }]))
  at(12000, () => (escalations.value = escalations.value.filter(e => e.id !== `e1-${r}`)))
  at(15300, () => {
    escalations.value = []
    setStatus('triage', 'idle')
    setStatus('docs', 'idle')
  })
  at(18650, play)
}

onMounted(play)
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="mx-auto max-w-[804px]">
    <AgentOrgChart title="Operations" :nodes="nodes" :escalations="escalations" @approve="resolve" @reply="resolve" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useTicker } from '../../../motion'
import AgentHandoff, { type Handoff, type HandoffAgent, type HandoffItem, type HandoffTask } from './AgentHandoff.vue'

const SLACK = { logo: 'i-logos-slack-icon' }
const GITHUB = { logo: 'i-simple-icons-github' }
const NOTION = { logo: 'i-simple-icons-notion' }

type AgentId = 'research' | 'writer' | 'review'
const START_COST: Record<AgentId, number> = { research: 1.24, writer: 0.57, review: 0.3 }
// How fast each agent spends while it works: one cent per `every` ms
const RATE: Record<AgentId, { every: number, lead: number }> = {
  research: { every: 333, lead: 133 },
  writer: { every: 600, lead: 100 },
  review: { every: 1000, lead: 50 },
}
const agentsBase: Omit<HandoffAgent, 'cost'>[] = [
  { id: 'research', name: 'Researcher', model: 'Opus 5.5', avatar: 'i-logos-claude-icon', description: 'Finds the sources, pulls the facts and decides the angle.' },
  { id: 'writer', name: 'Writer', model: 'GPT-5', avatar: 'i-simple-icons-openai', description: 'Turns the brief into a first draft in the team\'s voice.' },
  { id: 'review', name: 'Reviewer', model: 'Gemini Pro', avatar: 'i-simple-icons-googlegemini', color: '#1c6dff', description: 'Checks every claim against its source before it ships.' },
]

const RELAY = [
  { title: 'Reply to churned team', slug: 'reply', ...SLACK },
  { title: 'Launch post', slug: 'launch', ...NOTION },
  { title: 'Pricing page copy', slug: 'pricing', ...NOTION },
  { title: 'Changelog v2', slug: 'changelog', ...GITHUB },
]
function initialTasks(): HandoffTask[] {
  return [
    { id: 'macro', title: 'Support macro for refunds', ...SLACK, status: 'done' },
    { id: 'api', title: 'API release notes', ...GITHUB, status: 'done' },
    { id: 'onboarding', title: 'Onboarding email', ...NOTION, status: 'done' },
    { id: 'changelog', title: 'Changelog v2', ...GITHUB, status: 'todo' },
    { id: 'pricing', title: 'Pricing page copy', ...NOTION, status: 'todo' },
    { id: 'launch', title: 'Launch post', ...NOTION, status: 'todo' },
    { id: 'reply', title: 'Reply to churned team', ...SLACK, status: 'todo' },
  ]
}
function initialHandoffs(): Handoff[] {
  return [
    { id: 'o1', from: 'research', to: 'writer', task: 'Onboarding email', items: [{ id: 'a', label: 'first-run.md', kind: 'file' }, { id: 'b', label: 'Where teams drop off', kind: 'source' }, { id: 'c', label: 'One step only', kind: 'decision' }] },
    { id: 'o2', from: 'writer', to: 'review', task: 'Onboarding email', items: [{ id: 'a', label: 'Email draft', kind: 'file' }, { id: 'b', label: 'Tone: friendly', kind: 'note' }] },
    { id: 'a1', from: 'research', to: 'writer', task: 'API release notes', items: [{ id: 'a', label: 'endpoints.yaml', kind: 'file' }, { id: 'b', label: '3 examples', kind: 'source' }, { id: 'c', label: 'Write for integrators', kind: 'decision' }] },
    { id: 'a2', from: 'writer', to: 'review', task: 'API release notes', items: [{ id: 'a', label: 'Draft v2', kind: 'file' }, { id: 'b', label: '3 examples', kind: 'source' }] },
    { id: 'm1', from: 'research', to: 'writer', task: 'Support macro for refunds', items: [{ id: 'a', label: '50 good replies', kind: 'source' }, { id: 'b', label: 'refund-policy.md', kind: 'file' }, { id: 'c', label: '2 edge cases', kind: 'fact', lost: true, why: 'Over the writer\'s context budget' }] },
    { id: 'm2', from: 'writer', to: 'review', task: 'Support macro for refunds', items: [{ id: 'a', label: 'Macro draft', kind: 'file' }, { id: 'b', label: 'Tone: warm', kind: 'note' }] },
  ]
}
function toWriter(slug: string): HandoffItem[] {
  return [
    { id: 'a', label: `${slug}-brief.md`, kind: 'file' },
    { id: 'b', label: '12 sources', kind: 'source' },
    { id: 'c', label: 'Lead with fallback', kind: 'decision' },
    { id: 'd', label: '3 user quotes', kind: 'note', lost: true, why: 'Too long for the writer\'s context – only the summary went along' },
  ]
}
const TO_REVIEWER: HandoffItem[] = [
  { id: 'a', label: 'Draft v1', kind: 'file' },
  { id: 'b', label: 'Tone: confident', kind: 'decision' },
  { id: 'c', label: 'p95 1.9s → 1.2s', kind: 'fact' },
  { id: 'd', label: '12 sources', kind: 'source', lost: true, why: 'Left behind – the draft only cites three' },
]

const tasks = ref(initialTasks())
const handoffs = ref(initialHandoffs())
const agents = ref<HandoffAgent[]>([])
const settled = { ...START_COST }
const busy = ref<{ id: AgentId, since: number } | null>(null)
function spent(id: AgentId) {
  const b = busy.value
  if (b?.id !== id) return settled[id]
  const r = RATE[id]
  return settled[id] + Math.floor((performance.now() - b.since + r.lead) / r.every) * 0.01
}
function syncAgents() {
  agents.value = agentsBase.map(a => ({ ...a, cost: `$${spent(a.id as AgentId).toFixed(2)}` }))
}
syncAgents()

function setTask(title: string, patch: Partial<HandoffTask>) {
  tasks.value = tasks.value.map(t => (t.title === title ? { ...t, ...patch } : t))
}
// The next agent only starts once the light reaches it
const PICKUP_MS = 1800
let pending: ReturnType<typeof setTimeout> | undefined
function work(id: AgentId | null, delay = 0) {
  const b = busy.value
  if (b) settled[b.id] = spent(b.id)
  busy.value = null
  clearTimeout(pending)
  if (id) pending = setTimeout(() => (busy.value = { id, since: performance.now() }), delay)
  syncAgents()
}

// The relay as a script: research, hand over, write, hand over, review – then the next task
let n = 0
function steps(t: (typeof RELAY)[number]): [number, () => void][] {
  return [
    [0, () => {
      setTask(t.title, { status: 'working', agent: 'research', note: 'Reading sources' })
      work('research')
    }],
    [3000, () => {
      handoffs.value = [...handoffs.value, { id: `h${++n}`, from: 'research', to: 'writer', task: t.title, items: toWriter(t.slug) }]
      setTask(t.title, { status: 'working', agent: 'writer', note: 'Drafting' })
      work('writer', PICKUP_MS)
    }],
    [7800, () => {
      handoffs.value = [...handoffs.value, { id: `h${++n}`, from: 'writer', to: 'review', task: t.title, items: TO_REVIEWER }]
      setTask(t.title, { status: 'working', agent: 'review', note: 'Checking claims' })
      work('review', PICKUP_MS)
    }],
    [12600, () => {
      setTask(t.title, { status: 'warning', agent: undefined, note: '2 claims unchecked' })
      work(null)
    }],
  ]
}
const TASK_MS = 14000
const script: [number, () => void][] = [
  ...RELAY.flatMap((t, i) => steps(t).map(([at, fn]) => [1800 + i * TASK_MS + at, fn] as [number, () => void])),
  [1800 + RELAY.length * TASK_MS, () => {
    tasks.value = initialTasks()
    handoffs.value = initialHandoffs()
    Object.assign(settled, START_COST)
    syncAgents()
  }],
]

let timer: ReturnType<typeof setTimeout> | undefined
const host = ref<HTMLElement>()
useTicker(host, syncAgents, { fps: 10, active: () => !!busy.value })
function run(i: number, origin: number) {
  const k = i % script.length
  const loop = Math.floor(i / script.length)
  const [at, fn] = script[k]!
  const due = origin + loop * script[script.length - 1]![0] + at
  timer = setTimeout(() => {
    fn()
    run(i + 1, origin)
  }, Math.max(0, due - performance.now()))
}
onMounted(() => run(0, performance.now()))
onBeforeUnmount(() => {
  clearTimeout(timer)
  clearTimeout(pending)
})

function assign(task: HandoffTask, agent: HandoffAgent) {
  setTask(task.title, { status: 'working', agent: agent.id, note: 'Picked up' })
}
function restore(handoff: Handoff, item: HandoffItem) {
  handoffs.value = handoffs.value.map(h => (h.id === handoff.id ? { ...h, items: h.items.map(i => (i.id === item.id ? { ...i, lost: false } : i)) } : h))
}
</script>

<template>
  <div ref="host" class="mx-auto max-w-[804px]">
    <AgentHandoff :agents="agents" :handoffs="handoffs" :tasks="tasks" @assign="assign" @restore="restore" />
  </div>
</template>

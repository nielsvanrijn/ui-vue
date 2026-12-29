<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useTicker } from '../../../motion'
import AgentGraph from './AgentGraph.vue'
import type { GraphCall, GraphNode, GraphNodeStatus } from './graph'

const CLAUDE = 'i-logos-claude-icon'
// Tints for the one-colour icons
const TINT: Record<string, string> = {
  'i-hugeicons-search-01': 'text-[#4fb0fe]',
  'i-hugeicons-database-02': 'text-[#13b3a0]',
  'i-simple-icons-hubspot': 'text-[#ff7a59]',
  'i-simple-icons-googlegemini': 'text-[#1c69ff]',
}

// Where the tools sit, in px of a 756 × 486 graph – with and without Stripe
const pin = (x: number, y: number) => ({ x: x / 756, y: y / 486 })
const SIX: Record<string, [number, number]> = { web: [639.9, 171.9], notion: [474, 65.7], hubspot: [642.7, 314.1], db: [474, 419.9], github: [213.8, 396.3], slack: [65, 171.9], you: [210.3, 91] }
const SEVEN: Record<string, [number, number]> = { web: [632.3, 171.9], notion: [474, 67.9], hubspot: [668, 314.1], db: [474, 408.4], github: [282, 418.1], stripe: [123.7, 314.1], slack: [88, 171.9], you: [282, 77.6] }

const AGENTS: GraphNode[] = [
  { id: 'lead', kind: 'agent', name: 'Orchestrator', detail: 'Opus 5.5', icon: CLAUDE, lead: true, cost: 0, doing: 'Breaking the pricing launch into tasks' },
  { id: 'research', kind: 'agent', name: 'Researcher', detail: 'Sonnet 5.5', icon: CLAUDE, cost: 0, doing: 'Comparing competitor pricing pages' },
  { id: 'analyst', kind: 'agent', name: 'Analyst', detail: 'Gemini 3.8 Pro', icon: 'i-simple-icons-googlegemini', cost: 0, doing: 'Sizing upgrades per plan' },
  { id: 'coder', kind: 'agent', name: 'Coder', detail: 'GPT-6 Sol', icon: 'i-simple-icons-openai', cost: 0, doing: 'Building the new pricing page' },
  { id: 'writer', kind: 'agent', name: 'Writer', detail: 'Sonnet 5.5', icon: CLAUDE, cost: 0, doing: 'Drafting the launch copy' },
]
const TOOLS: GraphNode[] = [
  { id: 'web', kind: 'tool', name: 'Web search', short: 'Search', icon: 'i-hugeicons-search-01' },
  { id: 'notion', kind: 'tool', name: 'Notion', icon: 'i-simple-icons-notion' },
  { id: 'hubspot', kind: 'tool', name: 'HubSpot', icon: 'i-simple-icons-hubspot' },
  { id: 'db', kind: 'tool', name: 'Database', short: 'DB', icon: 'i-hugeicons-database-02' },
  { id: 'github', kind: 'tool', name: 'GitHub', icon: 'i-simple-icons-github' },
  { id: 'slack', kind: 'tool', name: 'Slack', icon: 'i-logos-slack-icon' },
  { id: 'you', kind: 'user', name: 'You' },
]
const STRIPE: GraphNode = { id: 'stripe', kind: 'tool', name: 'Stripe', icon: 'i-selfhst-stripe' }
const EDGES: [string, string][] = [
  ['you', 'lead'], ['lead', 'research'], ['lead', 'analyst'], ['lead', 'coder'], ['lead', 'writer'], ['lead', 'slack'],
  ['research', 'web'], ['research', 'notion'], ['analyst', 'db'], ['analyst', 'hubspot'], ['coder', 'github'],
  ['writer', 'notion'], ['writer', 'slack'], ['writer', 'you'], ['coder', 'stripe'],
]

// One run of the story, every 14 s: [at, from, to, answer after, label, fails]
const CYCLE = 14_000
const SCRIPT: [number, string, string, number, string, boolean?][] = [
  [0, 'lead', 'research', 5600, 'Compare pricing of five rivals'],
  [300, 'lead', 'coder', 10400, 'Build the pricing page'],
  [600, 'lead', 'analyst', 6000, 'Size upgrades per plan'],
  [700, 'research', 'web', 900, 'pricing linear.app'],
  [900, 'lead', 'writer', 9500, 'Draft the launch copy'],
  [1000, 'coder', 'github', 800, 'get_file pricing.tsx'],
  [1200, 'analyst', 'db', 900, 'select plan, count(*)'],
  [1400, 'research', 'web', 800, 'pricing attio.com'],
  [1600, 'analyst', 'hubspot', 900, 'deals by plan'],
  [1900, 'writer', 'notion', 930, 'read the brief'],
  [2100, 'analyst', 'db', 800, 'upgrades last 90 days'],
  [2100, 'research', 'web', 900, 'pricing notion.so'],
  [2300, 'coder', 'github', 1000, 'create_branch pricing-v2'],
  [3100, 'writer', 'notion', 930, 'read findings'],
  [3500, 'coder', 'github', 900, 'get_file plans.ts'],
  [3500, 'research', 'web', 810, 'pricing figma.com'],
  [3600, 'analyst', 'hubspot', 800, 'churned seats'],
  [4200, 'analyst', 'db', 800, 'seats per team'],
  [4310, 'research', 'notion', 690, 'append findings'],
  [4500, 'writer', 'notion', 930, 'save draft'],
  [4800, 'coder', 'stripe', 800, 'list prices'],
  [5000, 'research', 'notion', 600, 'append sources'],
  [5600, 'coder', 'stripe', 700, 'create price'],
  [5600, 'writer', 'notion', 930, 'update draft'],
  [5700, 'analyst', 'hubspot', 840, 'expansion deals'],
  [6500, 'writer', 'you', 2200, 'Pick a headline'],
  [6500, 'coder', 'stripe', 800, 'update product'],
  [7500, 'coder', 'github', 1000, 'push pricing-v2', true],
  [9100, 'writer', 'slack', 840, 'post draft to #launch'],
  [9900, 'writer', 'slack', 840, 'read replies'],
  [10100, 'coder', 'github', 800, 'push pricing-v2'],
  [11000, 'coder', 'github', 700, 'open pull request'],
  [11800, 'lead', 'slack', 1240, 'post the plan'],
  [12310, 'analyst', 'db', 790, 'refresh numbers'],
  [12700, 'research', 'web', 700, 'pricing vercel.com'],
  [13500, 'you', 'lead', 12200, 'Plan the pricing launch'],
]
// [at, agent, status]
const STATES: [number, string, GraphNodeStatus][] = [
  [520, 'research', 'working'], [820, 'coder', 'working'], [1120, 'analyst', 'working'], [1420, 'writer', 'working'],
  [5600, 'research', 'done'], [6490, 'writer', 'waiting'], [6600, 'analyst', 'done'], [8500, 'coder', 'error'],
  [8700, 'writer', 'working'], [10100, 'coder', 'working'], [10400, 'writer', 'done'], [11700, 'coder', 'done'], [11700, 'lead', 'done'],
]

function layout(list: GraphNode[]) {
  const spots = list.some(n => n.id === 'stripe') ? SEVEN : SIX
  return list.map(n => (spots[n.id] ? { ...n, at: pin(...spots[n.id]!) } : n))
}
const fresh = () => layout([...AGENTS.map(a => ({ ...a, status: (a.lead ? 'working' : 'idle') as GraphNodeStatus })), ...TOOLS])
const nodes = ref<GraphNode[]>(fresh())
const calls = ref<GraphCall[]>([])
const now = ref(Date.UTC(2026, 11, 15, 9, 0, 0))
let seq = 0
// The script runs on its own time, which stands still out of view
const host = ref<HTMLElement>()
let time = 0
let queue: { at: number, fn: () => void }[] = []
function later(ms: number, fn: () => void) {
  queue.push({ at: time + ms, fn })
}
useTicker(host, (dt) => {
  time += dt
  const due = queue.filter(q => q.at <= time).sort((a, b) => a.at - b.at)
  if (!due.length) return
  queue = queue.filter(q => q.at > time)
  for (const q of due) q.fn()
}, { fps: 30 })
// Only the calls in the last minute depend on it
useTicker(host, () => (now.value = Date.now()), { fps: 1 })
function setStatus(id: string, status: GraphNodeStatus) {
  nodes.value = nodes.value.map(n => (n.id === id ? { ...n, status } : n))
}
function call(from: string, to: string, ms: number, label: string, fail = false) {
  const id = `c${++seq}`
  calls.value = [...calls.value.filter(c => Date.now() - c.at < 60_000 || c.status === 'pending'), { id, from, to, label, at: Date.now(), status: 'pending' }]
  // The original charges a call when it starts, not when it answers
  const cost = 0.006 + (seq % 3) * 0.004
  nodes.value = nodes.value.map(n => (n.id === from && n.cost != null ? { ...n, cost: n.cost + cost } : n))
  later(ms, () => {
    calls.value = calls.value.map(c => (c.id === id ? { ...c, status: fail ? 'error' : 'ok', ms } : c))
  })
}
function run() {
  for (const [at, from, to, ms, label, fail] of SCRIPT) later(at, () => call(from, to, ms, label, fail))
  for (const [at, id, status] of STATES) later(at, () => setStatus(id, status))
  // A new tool joins next to the coder, and leaves again
  later(4290, () => (nodes.value = layout([...nodes.value.slice(0, -2), STRIPE, ...nodes.value.slice(-2)])))
  later(12980, () => (nodes.value = layout(nodes.value.filter(n => n.id !== 'stripe'))))
  later(13490, () => AGENTS.forEach(a => setStatus(a.id, a.lead ? 'working' : 'idle')))
  later(CYCLE, run)
}

onMounted(() => {
  now.value = Date.now()
  // You asked for the launch – the answer comes at the end of the first run
  calls.value = [{ id: 'ask', from: 'you', to: 'lead', label: 'Plan the pricing launch', at: Date.now(), status: 'pending' }]
  later(1600 + 11_700, () => (calls.value = calls.value.map(c => (c.id === 'ask' ? { ...c, status: 'ok', ms: 13_300 } : c))))
  later(1600, run)
})
</script>

<template>
  <div ref="host" class="mx-auto max-w-189">
    <AgentGraph :nodes="nodes" :calls="calls" :edges="EDGES" :now="now">
      <template #icon="{ node }">
        <!-- You: two overlapping squares -->
        <svg v-if="node.kind === 'user'" class="size-3.25" viewBox="0 0 13 13" fill="currentColor" fill-rule="evenodd" aria-hidden="true">
          <path d="M1 4.3h6.7a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H1a1 1 0 0 1-1-1V5.3a1 1 0 0 1 1-1ZM5.3 0H12a1 1 0 0 1 1 1v6.7a1 1 0 0 1-1 1H5.3a1 1 0 0 1-1-1V1a1 1 0 0 1 1-1Z" />
        </svg>
        <UIcon v-else-if="node.icon" :name="node.icon" class="agg-icon" :class="TINT[node.icon]" />
      </template>
    </AgentGraph>
  </div>
</template>

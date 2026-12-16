<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentRouter from './AgentRouter.vue'
import type { RouterAgent, RouterRequest } from './router'

const router: RouterAgent = { id: 'router', name: 'Router', model: 'Claude Haiku', modelIcon: 'i-logos-claude-icon' }

type Work = { id: string, activity: string, queue: [number, number, number], load: number }
// Queue count while idle, while working, after; load while idle
const WORK: Work[] = [
  { id: 'billing', activity: 'Refunding order #4821', queue: [1, 3, 2], load: 0.2 },
  { id: 'tech', activity: 'Checking the reset token', queue: [2, 4, 3], load: 0.35 },
  { id: 'sales', activity: 'Drafting an offer for Acme', queue: [0, 1, 1], load: 0.1 },
]

function startAgents(): RouterAgent[] {
  return [
    { id: 'billing', name: 'Billing', model: 'Claude Sonnet', modelIcon: 'i-logos-claude-icon', color: '#a651f0', mark: '111010111', status: 'idle', load: 0.2, queue: 1 },
    { id: 'tech', name: 'Tech support', model: 'GPT-5', modelIcon: 'i-simple-icons-openai', modelIconClass: 'text-highlighted', color: '#14b3f0', mark: '010101101', status: 'idle', load: 0.35, queue: 2 },
    { id: 'sales', name: 'Sales', model: 'Gemini 2.5 Flash', modelIcon: 'i-simple-icons-googlegemini', modelIconClass: 'text-[#2468ff]', color: '#5fc88a', mark: '010111101', status: 'idle', load: 0.1, queue: 0 },
    { id: 'lead', name: 'Support lead', model: 'Human', human: true },
  ]
}

const INCOMING: Omit<RouterRequest, 'status'>[] = [
  { id: 'r1', title: 'Refund for order #4821', from: 'maria@northwind.io', channel: 'email', preview: 'I was charged twice for the same order – can you refund one?', to: 'billing', confidence: 0.94, scores: { billing: 0.94, tech: 0.12, sales: 0.04, lead: 0.1 }, reason: 'A double charge – billing.', tags: ['Refund'] },
  { id: 'r4', title: 'Can\'t log in after reset', from: 'Jonas', channel: 'chat', preview: 'The reset link opens, but the new password never works.', to: 'tech', confidence: 0.9, scores: { tech: 0.9, billing: 0.04, sales: 0.02, lead: 0.15 }, reason: 'A login problem – tech support.', tags: ['Auth', { label: 'Urgent', color: 'var(--rtr-red)' }] },
  { id: 'r5', title: 'Pricing for 300 seats', from: 'Acme', channel: 'ticket', preview: 'We\'d like an offer for 300 seats with SSO and yearly billing.', to: 'sales', confidence: 0.92, scores: { sales: 0.92, billing: 0.3, tech: 0.05, lead: 0.08 }, reason: 'A large plan with a price question – sales.', tags: [{ label: 'Enterprise', color: 'var(--rtr-violet)' }, 'SSO'] },
  { id: 'r6', title: 'Delete all my data', from: 'lena@fastmail.com', channel: 'email', preview: 'Under GDPR, please delete my account and every record you hold.', to: 'lead', confidence: 0.48, scores: { billing: 0.21, tech: 0.33, sales: 0.04, lead: 0.48 }, reason: 'A legal request – unsure, a person decides.' },
]

function startRequests(): RouterRequest[] {
  return [
    { ...INCOMING[0]!, status: 'new' },
    { id: 'r2', title: 'Invoice address change', from: 'Kai', channel: 'chat', preview: 'We moved offices, can the next invoice go to the new address?', status: 'routed', to: 'billing', confidence: 0.96, scores: { billing: 0.96, sales: 0.12, tech: 0.03, lead: 0.05 }, reason: 'Invoice details – billing.', tags: ['Invoice'] },
    { id: 'r3', title: 'API returns 502', from: 'Bolt', channel: 'ticket', preview: 'Since 09:12 every call to /v2/orders fails.', status: 'routed', to: 'tech', confidence: 0.88, scores: { tech: 0.88, billing: 0.06, sales: 0.02, lead: 0.2 }, reason: 'An outage on the API – tech support.', tags: [{ label: 'Outage', color: 'var(--rtr-red)' }, 'API'] },
  ]
}

const run = ref(0)
const agents = ref(startAgents())
const requests = ref(startRequests())

let timers: ReturnType<typeof setTimeout>[] = []
const at = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))
function patch(id: string, p: Partial<RouterRequest>) {
  requests.value = requests.value.map(r => (r.id === id ? { ...r, ...p } : r))
}
function setAgent(id: string, p: Partial<RouterAgent>) {
  agents.value = agents.value.map(a => (a.id === id ? { ...a, ...p } : a))
}

// One request every 5.2 s: routing after 1.8 s, sent 1.7 s later; the agent it reaches works until the next one is sent
function loop() {
  timers.forEach(clearTimeout)
  timers = []
  agents.value = startAgents()
  requests.value = startRequests()
  run.value++
  INCOMING.forEach((t, i) => {
    const start = i * 5210
    at(start + 1800, () => patch(t.id, { status: 'routing' }))
    at(start + 3480, () => {
      const human = agents.value.find(a => a.id === t.to)?.human
      patch(t.id, { status: human ? 'escalated' : 'routed' })
      const prev = WORK.find(w => agents.value.find(a => a.id === w.id)?.status === 'active')
      if (prev) setAgent(prev.id, { status: 'idle', activity: undefined, queue: prev.queue[2], load: prev.load })
      const w = WORK.find(x => x.id === t.to)
      if (w) setAgent(w.id, { status: 'active', activity: w.activity, queue: w.queue[1], load: w.load + 0.25 })
      const next = INCOMING[i + 1]
      if (next) requests.value = [{ ...next, status: 'new' }, ...requests.value]
    })
  })
  at(23340, loop)
}
onMounted(loop)
onBeforeUnmount(() => timers.forEach(clearTimeout))

function reroute(request: RouterRequest, agentId: string) {
  const human = agents.value.find(a => a.id === agentId)?.human
  patch(request.id, { to: agentId, status: human ? 'escalated' : 'routed' })
}
</script>

<template>
  <div class="mx-auto w-[804px] max-w-full px-[22px] py-[7px]">
    <AgentRouter :key="run" title="Support inbox" :router="router" :agents="agents" :requests="requests" @reroute="reroute" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ToolAccessMap from './ToolAccessMap.vue'
import type { AccessTool, MapAgent, ToolCall } from './tool-access-map'

const tools: AccessTool[] = [
  { id: 'github', name: 'GitHub', icon: 'i-simple-icons-github', description: 'Repos, branches and pull requests' },
  { id: 'terminal', name: 'Terminal', icon: 'i-lucide-square-terminal', description: 'Sandbox shell' },
  { id: 'stripe', name: 'Stripe', icon: 'i-selfhst-stripe', description: 'Products and prices' },
  { id: 'figma', name: 'Figma', icon: 'i-logos-figma', description: 'Design files' },
  { id: 'db', name: 'Database', icon: 'i-lucide-database', description: 'Postgres, read only' },
  { id: 'search', name: 'Web search', icon: 'i-lucide-search', description: 'Search the web' },
  { id: 'notion', name: 'Notion', icon: 'i-simple-icons-notion', description: 'Docs and wiki' },
  { id: 'slack', name: 'Slack', icon: 'i-logos-slack-icon', description: 'Team chat' },
  { id: 'hubspot', name: 'HubSpot', icon: 'i-simple-icons-hubspot', description: 'CRM' },
]
const TINT: Record<string, string> = { db: '#13b3a0', search: '#3b9cf5', hubspot: '#ff7a59' }

const agents = ref<MapAgent[]>([
  {
    id: 'researcher', name: 'Researcher', model: 'Sonnet 5.5', avatar: 'i-logos-claude-icon', status: 'running', task: 'Compare the pricing of five competitors',
    tools: [
      { id: 'db', calls: [{ id: 'r1', status: 'failed', input: { query: 'select * from competitors' }, error: 'Permission denied for table competitors', at: 31_000, duration: 340 }] },
      { id: 'search', calls: [
        { id: 'r2', status: 'done', input: { q: 'linear pricing per seat' }, output: { results: 8 }, at: 44_000, duration: 1900 },
        { id: 'r3', status: 'done', input: { q: 'notion plus plan price 2026' }, output: { results: 10 }, at: 61_000, duration: 2300 },
        { id: 'r4', status: 'running', input: { q: 'vercel pro plan limits' }, at: 192_000 },
      ] },
      { id: 'notion', calls: [{ id: 'r5', status: 'done', input: { page: 'Pricing research' }, output: { blocks: 42 }, at: 12_000, duration: 610 }] },
      { id: 'slack' },
      { id: 'hubspot', calls: [{ id: 'r6', status: 'done', input: { list: 'Churned – price' }, output: { contacts: 37 }, at: 88_000, duration: 1400 }] },
    ],
  },
  {
    id: 'coder', name: 'Coder', model: 'GPT-6 Sol', avatar: 'i-simple-icons-openai', status: 'running', task: 'Build the pricing page and wire up checkout',
    tools: [
      { id: 'github', calls: [
        { id: 'c1', status: 'done', input: { branch: 'pricing-page' }, output: { ref: 'refs/heads/pricing-page' }, at: 42_000, duration: 450 },
        { id: 'c2', status: 'done', input: { path: 'src/pages/pricing.tsx' }, output: { sha: '9f2c41e', size: 4211 }, at: 58_000, duration: 520 },
      ] },
      { id: 'terminal', calls: [
        { id: 'c3', status: 'failed', input: { cmd: 'npm test -- checkout' }, error: '2 tests failed in checkout.spec.ts', at: 151_000, duration: 21_000 },
        { id: 'c4', status: 'running', input: { cmd: 'npm test -- checkout' }, at: 195_000 },
      ] },
      { id: 'stripe', calls: [{ id: 'c5', status: 'done', input: { product: 'Pro', unit_amount: 2900 }, output: { id: 'price_1QpRo2' }, at: 97_000, duration: 730 }] },
      { id: 'figma', calls: [{ id: 'c6', status: 'done', input: { frame: 'Pricing / Desktop' }, output: { nodes: 128 }, at: 20_000, duration: 1200 }] },
      { id: 'db', calls: [{ id: 'c7', status: 'done', input: { query: 'select * from plans' }, output: { rows: 3 }, at: 74_000, duration: 280 }] },
      { id: 'search' },
    ],
  },
  {
    id: 'writer', name: 'Writer', model: 'Sonnet 5.5', avatar: 'i-logos-claude-icon', status: 'waiting', task: 'Write the copy for the three plans',
    tools: [
      { id: 'figma' },
      { id: 'search' },
      { id: 'notion', calls: [{ id: 'w1', status: 'done', input: { page: 'Brand voice' }, output: { blocks: 18 }, at: 9_000, duration: 540 }] },
      { id: 'slack', calls: [{ id: 'w2', status: 'done', input: { channel: '#pricing', text: 'Drafts are in Notion' }, output: { ok: true }, at: 140_000, duration: 390 }] },
    ],
  },
  {
    id: 'analyst', name: 'Analyst', model: 'Gemini 3.8 Pro', avatar: 'i-selfhst-google-gemini', status: 'running', task: 'Sum up 120 G2 reviews that mention price',
    tools: [
      { id: 'db', calls: [{ id: 'a1', status: 'running', input: { query: 'select body from reviews where body ilike \'%price%\'' }, at: 188_000 }] },
      { id: 'notion' },
      { id: 'hubspot', calls: [{ id: 'a2', status: 'done', input: { report: 'Lost deals by reason' }, output: { rows: 12 }, at: 66_000, duration: 2100 }] },
    ],
  },
])

function finish(agentId: string, toolId: string, callId: string, patch: Partial<ToolCall>) {
  agents.value = agents.value.map(a => a.id !== agentId
    ? a
    : { ...a, tools: a.tools.map(t => t.id !== toolId ? t : { ...t, calls: t.calls?.map(c => c.id === callId ? { ...c, ...patch } : c) }) })
}

const timers: ReturnType<typeof setTimeout>[] = []
onMounted(() => {
  timers.push(setTimeout(() => finish('coder', 'terminal', 'c4', { status: 'done', output: { passed: 14, failed: 0 }, duration: 10_000 }), 10_000))
  timers.push(setTimeout(() => finish('researcher', 'search', 'r4', { status: 'done', output: { results: 6 }, duration: 6_200 }), 6_200))
  timers.push(setTimeout(() => finish('analyst', 'db', 'a1', { status: 'done', output: { rows: 120 }, duration: 8_400 }), 8_400))
})
onBeforeUnmount(() => timers.forEach(clearTimeout))

let n = 0
function onReplay(call: ToolCall, input: unknown, tool: AccessTool, agent: MapAgent) {
  const id = `replay-${++n}`
  agents.value = agents.value.map(a => a.id !== agent.id
    ? a
    : { ...a, tools: a.tools.map(t => t.id !== tool.id ? t : { ...t, calls: [...(t.calls ?? []), { id, status: 'running', input, at: (call.at ?? 0) + 60_000, replay: true }] }) })
  timers.push(setTimeout(() => finish(agent.id, tool.id, id, { status: 'done', output: call.output ?? { ok: true }, duration: 1_400 }), 1_400))
}
</script>

<template>
  <div class="mx-auto w-full max-w-[680px] py-6">
    <ToolAccessMap :agents="agents" :tools="tools" default-agent="coder" @replay="onReplay">
      <template #tool-icon="{ tool }">
        <UIcon v-if="tool.icon" :name="tool.icon" class="size-[10px]" :style="TINT[tool.id] ? { color: TINT[tool.id] } : undefined" />
      </template>
    </ToolAccessMap>
  </div>
</template>

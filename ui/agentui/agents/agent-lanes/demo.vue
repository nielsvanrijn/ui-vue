<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentLanes, { type LaneAgent, type LaneTask } from './AgentLanes.vue'

const MIN = 60_000
// The demo clock runs 30 times faster and loops every 17 minutes
const SPEED = 30
const LOOP = 17 * MIN

const agents: LaneAgent[] = [
  { id: 'research', name: 'Researcher', model: 'Opus 5.5', avatar: 'i-logos-claude-icon' },
  { id: 'writer', name: 'Writer', model: 'Sonnet 5.5', avatar: 'i-logos-claude-icon' },
  { id: 'review', name: 'Reviewer', model: 'GPT-6 Sol', avatar: 'i-simple-icons-openai' },
  { id: 'ops', name: 'Ops', model: 'Gemini 3.8 Flash', avatar: 'i-simple-icons-googlegemini', color: '#2a6aff' },
]

const linear = { icon: 'i-simple-icons-linear', color: '#5e6ad2' }
const hubspot = { icon: 'i-simple-icons-hubspot', color: '#ff7a59' }

// Times in minutes from the start of the loop
function script(t0: number, m: number): LaneTask[] {
  const at = (min: number) => t0 + min * MIN
  const tasks: LaneTask[] = [
    {
      id: 'competitors', agentId: 'research', title: 'Competitor pricing', status: 'done',
      start: at(-27), end: at(-16), handoffTo: 'draft', tools: ['i-logos-google-icon', 'i-simple-icons-notion'],
      summary: ['Compared 6 competitors', 'Pricing table in Notion', 'Handed the brief to Writer'],
    },
    {
      id: 'interviews', agentId: 'research', title: 'Customer interviews', status: m < 13 ? 'running' : 'done',
      start: at(-9), end: m < 13 ? undefined : at(13), tools: ['i-simple-icons-notion', 'i-logos-slack-icon'],
      summary: ['Tagged 14 interview notes', 'Pulled quotes on pricing'],
    },
    {
      id: 'draft', agentId: 'writer', title: 'Draft pricing page', status: m < 4 ? 'running' : 'done',
      start: at(-15), end: m < 4 ? undefined : at(4), handoffTo: 'copy', tools: ['i-logos-figma', 'i-simple-icons-notion'],
      summary: ['Hero and plan cards written', 'FAQ drafted'],
    },
    {
      id: 'pr', agentId: 'review', title: 'PR #482 billing', status: 'done',
      start: at(-29), end: at(-19), tools: ['i-simple-icons-github', linear],
      summary: ['12 comments, 2 blocking', 'Approved after fixes'],
    },
    {
      id: 'crm', agentId: 'ops', title: 'Sync CRM', status: 'failed',
      start: at(-27), end: at(-20.5), tools: [hubspot],
      summary: ['HubSpot rate limit hit', '640 of 1,312 contacts synced'],
    },
    {
      id: 'keys', agentId: 'ops', title: 'Rotate API keys', status: m < 9 ? 'waiting' : 'running',
      start: at(-12), tools: ['i-selfhst-stripe', 'i-simple-icons-github'],
      ask: 'Rotate the live Stripe key now? Checkout restarts for about 20 seconds.',
    },
  ]
  if (m >= 4) {
    tasks.push({
      id: 'copy', agentId: 'review', title: 'Review pricing copy', status: 'running',
      start: at(4), tools: ['i-logos-figma'],
      summary: ['Checking plan names against the brief'],
    })
  }
  return tasks
}

const t0 = ref(Date.now())
const now = ref(t0.value)
const tasks = ref<LaneTask[]>(script(t0.value, 0))
let raf = 0
let began = 0
let phase = -1

function frame(ts: number) {
  if (!began) began = ts
  const m = (((ts - began) * SPEED) % LOOP) / MIN
  if (m < 0.05 && phase > 0) phase = -1
  now.value = t0.value + m * MIN
  const p = m < 4 ? 0 : m < 9 ? 1 : m < 13 ? 2 : 3
  if (p !== phase) {
    phase = p
    tasks.value = script(t0.value, m)
  }
  raf = requestAnimationFrame(frame)
}
onMounted(() => (raf = requestAnimationFrame(frame)))
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <!-- Shown slightly enlarged, like the original preview -->
  <div class="mx-auto max-w-[724px]" style="zoom: 1.05">
    <AgentLanes :agents="agents" :tasks="tasks" :now="now" @open="() => {}" />
  </div>
</template>

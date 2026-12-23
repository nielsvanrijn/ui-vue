<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import MissionTimeline, { type MissionAgent, type MissionEvent } from './MissionTimeline.vue'

const MIN = 60_000
// A fixed clock, so the server render and the first client render match
const t0 = Date.UTC(2026, 11, 15, 17, 14, 0)
const ago = (m: number) => t0 - m * MIN
const now = ref(t0)
let timer: ReturnType<typeof setInterval> | undefined

const hubspot = { icon: 'i-simple-icons-hubspot', color: '#ff7a59' }
const claude = { avatar: 'i-logos-claude-icon' }

const agents: MissionAgent[] = [
  {
    id: 'launch', name: 'Launch lead', model: 'Opus 5.5', ...claude, status: 'running', task: 'Launch the new pricing page', started: ago(26),
    tasks: [
      { id: 'plan', title: 'Plan the launch', status: 'done', start: ago(26), end: ago(19), tools: ['i-simple-icons-notion'], summary: ['Launch plan in Notion', 'Owners set for every step'] },
      { id: 'steer', title: 'Coordinate the team', status: 'running', start: ago(18), tools: ['i-logos-slack-icon'] },
    ],
    children: [
      {
        id: 'research', name: 'Researcher', model: 'Sonnet 5.5', ...claude, status: 'idle', task: 'Compare competitor pricing',
        tasks: [{ id: 'compare', title: 'Competitor pricing', status: 'done', start: ago(24), end: ago(9), tools: ['i-simple-icons-notion'], summary: ['Compared 6 competitors', 'Pricing table in Notion'] }],
      },
      {
        id: 'writer', name: 'Writer', model: 'Sonnet 5.5', ...claude, status: 'running', task: 'Draft the plan copy',
        tasks: [{ id: 'copy', title: 'Draft plan copy', status: 'running', start: ago(18), tools: ['i-logos-figma', 'i-simple-icons-notion'] }],
      },
      {
        id: 'release', name: 'Release', model: 'GPT-6 Sol', avatar: 'i-simple-icons-openai', status: 'waiting', task: 'Merge the checkout fix',
        ask: 'All 212 tests are green – merge to main?',
        tasks: [{ id: 'merge', title: 'Merge the checkout fix', status: 'waiting', start: ago(14), tools: ['i-simple-icons-github'] }],
      },
    ],
  },
  {
    id: 'support', name: 'Support lead', model: 'Sonnet 5.5', ...claude, status: 'running', task: 'Answer the open tickets', started: ago(29),
    tasks: [{ id: 'queue', title: 'Answer 38 tickets', status: 'running', start: ago(29), tools: [hubspot] }],
    children: [
      {
        id: 'billing', name: 'Billing', model: 'Sonnet 5.5', ...claude, status: 'failed', task: 'Refund $240 to Acme Corp',
        error: 'Stripe declined the refund – the card on file expired',
        tasks: [{ id: 'refund', title: 'Refund Acme Corp', status: 'failed', start: ago(21), end: ago(17), tools: ['i-selfhst-stripe'], summary: ['Card on file expired'] }],
      },
    ],
  },
  {
    id: 'ops', name: 'Ops', model: 'Gemini 3.8 Flash', avatar: 'i-simple-icons-googlegemini', color: '#2a6aff', status: 'waiting', task: 'Rotate the API keys',
    ask: 'Rotate the Stripe keys in production now?',
    tasks: [
      { id: 'crm', title: 'Sync CRM', status: 'done', start: ago(28), end: ago(23), tools: [hubspot], summary: ['1,312 contacts synced'] },
      { id: 'keys', title: 'Rotate API keys', status: 'waiting', start: ago(11), tools: ['i-selfhst-stripe', 'i-simple-icons-github'] },
    ],
  },
]

const events: MissionEvent[] = [
  { id: 'e1', agent: 'support', at: ago(40.6), kind: 'done', title: 'Answered the morning tickets', count: 5 },
  { id: 'e2', agent: 'ops', at: ago(36.6), kind: 'done', title: 'Synced the CRM' },
  { id: 'e3', agent: 'research', at: ago(23.6), kind: 'done', title: 'Compared competitor pricing', count: 56 },
  { id: 'e4', agent: 'billing', at: ago(17.6), kind: 'failed', title: 'Refund to Acme Corp' },
  { id: 'e5', agent: 'release', at: ago(14.6), kind: 'needs', title: 'Merge the checkout fix' },
  { id: 'e6', agent: 'ops', at: ago(11.6), kind: 'needs', title: 'Rotate the API keys' },
  { id: 'e7', agent: 'launch', at: ago(9.6), kind: 'done', title: 'Launch plan approved' },
]

// The block is laid out at 1100px and scaled to the stage, like the original preview
const W = 1100
const frame = ref<HTMLElement>()
// Zoom (not transform) so the frame takes the scaled height; starts at the desktop stage's ratio
const scale = ref(846 / W)
let ro: ResizeObserver | undefined
function fit() {
  if (frame.value) scale.value = Math.min(1, frame.value.clientWidth / W)
}
onMounted(() => {
  ro = new ResizeObserver(fit)
  if (frame.value) ro.observe(frame.value)
  fit()
  timer = setInterval(() => (now.value += 1000), 1000)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  clearInterval(timer)
})
</script>

<template>
  <div class="px-6 py-10">
    <div ref="frame" class="w-full">
      <div class="pb-1.5" :style="{ width: `${W}px`, zoom: scale }">
        <MissionTimeline :agents="agents" :events="events" :since="ago(45)" :now="now" />
      </div>
    </div>
  </div>
</template>

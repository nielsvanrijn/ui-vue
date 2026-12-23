<script lang="ts">
import type { FlowStatus, FlowStep } from './flow'

const STEPS: FlowStep[] = [
  { id: 'signup', kind: 'trigger', icon: 'form', title: 'New signup', detail: 'Signup form', note: 'Someone signs up on the website' },
  { id: 'research', kind: 'agent', mark: '111010101', title: 'Research the company', detail: 'Claude · web search', note: 'Reads their site, finds size and industry' },
  {
    id: 'size',
    kind: 'branch',
    icon: 'branch',
    title: 'Company size',
    detail: 'employees > 200',
    note: 'Goes on as Enterprise or Self-serve',
    paths: [
      {
        id: 'enterprise',
        label: 'Enterprise',
        steps: [
          { id: 'ping', kind: 'action', icon: 'slack', title: 'Tell sales', detail: 'Slack · #new-accounts', note: 'Posts the company brief for sales' },
          { id: 'deal', kind: 'action', icon: 'database', title: 'Create deal', detail: 'CRM · Inbound pipeline', note: 'Adds a deal with the research attached' },
        ],
      },
      {
        id: 'self',
        label: 'Self-serve',
        steps: [
          { id: 'welcome', kind: 'action', icon: 'mail', title: 'Send welcome email', detail: 'Gmail · from Flo', note: 'A personal welcome, written from the research' },
          { id: 'wait', kind: 'wait', icon: 'wait', title: 'Wait', detail: '2 days', note: 'Gives them time to look around' },
          { id: 'tips', kind: 'action', icon: 'mail', title: 'Send tips email', detail: 'Gmail · 3 quick wins', note: 'Three things worth trying first' },
        ],
      },
    ],
  },
]

// The test run: each step and how long it takes; the next starts as one passes
const RUN: [string, number][] = [['signup', 620], ['research', 1700], ['size', 620], ['welcome', 620], ['wait', 1000], ['tips', 620]]
// A short pause between one step passing and the next starting
const GAP = 120
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import FlowBuilder from './FlowBuilder.vue'

const steps = ref(STEPS)
const status = ref<Record<string, FlowStatus>>({})
const timers: ReturnType<typeof setTimeout>[] = []

function stop() {
  timers.forEach(clearTimeout)
  timers.length = 0
  const next = { ...status.value }
  for (const id in next) if (next[id] === 'running') delete next[id]
  status.value = next
}

function run() {
  stop()
  status.value = {}
  const set = (patch: Record<string, FlowStatus>) => { status.value = { ...status.value, ...patch } }
  let at = 0
  RUN.forEach(([id, ms], i) => {
    timers.push(setTimeout(() => set({ [id]: 'running' }), at))
    at += ms
    timers.push(setTimeout(() => set({ [id]: 'done', ...(id === 'size' ? { enterprise: 'skipped' as const } : {}) }), at))
    at += GAP
  })
}

onMounted(() => { timers.push(setTimeout(run, 1500)) })
onBeforeUnmount(stop)
</script>

<template>
  <div class="flb-stage -m-6 flex items-center rounded-lg px-6 py-12 sm:-m-[45px] sm:px-[45px]">
    <FlowBuilder
      v-model:steps="steps"
      class="mx-auto w-full max-w-[620px]"
      name="Onboard new signups"
      :status="status"
      :on-run="run"
      :on-stop="stop"
    />
  </div>
</template>

<style>
/* The original's stage: Inter on a slightly cooler grey */
.flb-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; background: #fafafa; }
.dark .flb-stage { background: #1f1f21; }
</style>

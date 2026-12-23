<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentActivityLog from './AgentActivityLog.vue'
import type { ActivityAgent, ActivityAnswer, ActivityEntry } from './activity-log'

const agents: ActivityAgent[] = [
  { id: 'builder', name: 'Builder', color: '#467cdf' },
  { id: 'checkout', name: 'Checkout agent', color: '#8b5cf6' },
  { id: 'copy', name: 'Copy agent', color: '#ec4899' },
]


// A fixed morning, so server and browser render the same times
const t = (h: number, m: number) => new Date(2026, 11, 14, h, m).getTime()

const script: ActivityEntry[] = [
  { id: '1', group: 'Plan', kind: 'read', agent: 'builder', action: 'read the brief in', chip: { label: '#pricing-launch', icon: 'i-logos-slack-icon' }, at: t(9, 12) },
  { id: '2', group: 'Plan', kind: 'read', agent: 'builder', action: 'pulled the frames from', chip: { label: 'Pricing / Desktop', icon: 'i-logos-figma' }, at: t(9, 13) },
  { id: '3', group: 'Plan', kind: 'tool', agent: 'builder', action: 'handed checkout and copy to two sub-agents', at: t(9, 14) },
  { id: '4', group: 'Build', thread: 'checkout', kind: 'tool', agent: 'checkout', action: 'set up the plans in', chip: { label: 'Pro · Team', icon: 'i-selfhst-stripe' }, at: t(9, 15) },
  { id: '5', group: 'Build', thread: 'copy', kind: 'edit', agent: 'copy', action: 'drafted the plan copy in', chip: { label: 'Pricing copy', icon: 'i-simple-icons-notion', color: 'currentColor' }, at: t(9, 15) },
  { id: '6', group: 'Build', kind: 'edit', agent: 'builder', action: 'created', chip: { label: 'PricingTable.tsx', icon: 'i-lucide-file' }, after: '+184', at: t(9, 17) },
  { id: '7', group: 'Build', thread: 'checkout', kind: 'edit', agent: 'checkout', action: 'added Stripe checkout to', chip: { label: 'checkout.ts', icon: 'i-lucide-file' }, after: '+62 −8', at: t(9, 18) },
  { id: '8', group: 'Build', thread: 'copy', kind: 'message', agent: 'copy', action: 'left a note', quote: 'Kept the annual toggle – @maya asked for it last week – and put the savings right next to it.', at: t(9, 19) },
  { id: '9', group: 'Build', kind: 'tool', agent: 'builder', action: 'merged both into', chip: { label: 'PR #482', icon: 'i-simple-icons-github', color: 'currentColor', href: 'https://github.com' }, merges: ['checkout', 'copy'], at: t(9, 20) },
  { id: '10', group: 'Test', kind: 'test', agent: 'builder', action: 'ran the tests', badge: '4 of 12 failed', status: 'failed', at: t(9, 21) },
  { id: '11', group: 'Test', kind: 'edit', agent: 'builder', action: 'fixed the currency format in', chip: { label: 'format.ts', icon: 'i-lucide-file' }, after: '+6 −2', at: t(9, 22) },
  { id: '12', group: 'Test', kind: 'test', agent: 'builder', action: 'ran the tests again', badge: { label: '12 of 12 passed', tone: 'success' }, at: t(9, 23) },
  { id: '13', group: 'Ship', kind: 'ask', agent: 'builder', action: 'wants to deploy', chip: { label: 'pricing-v2', icon: 'i-simple-icons-github', color: 'currentColor' }, quote: 'All 12 tests pass and the PR is merged. Deploy to production now?', at: t(9, 24) },
  { id: '14', group: 'Ship', kind: 'done', action: 'Deployed', chip: { label: 'pricing-v2', icon: 'i-simple-icons-github', color: 'currentColor' }, after: 'to production', at: t(9, 25) },
]

const START = 4
const STEP = 700
const entries = ref<ActivityEntry[]>(script.slice(0, START))
let timer: ReturnType<typeof setTimeout> | undefined

// Notes, merges, questions and the final word land at once; everything else runs first
const runs = (e: ActivityEntry) => !['message', 'ask', 'done'].includes(e.kind) && !e.merges

function step(n: number) {
  if (n > script.length) {
    timer = setTimeout(() => {
      entries.value = script.slice(0, START)
      timer = setTimeout(() => step(START + 1), STEP)
    }, 2100 - STEP)
    return
  }
  const next = script[n - 1]!
  const done = script.slice(0, n - 1).map(e => entries.value.find(x => x.id === e.id) ?? e)
  if (next.kind === 'ask') {
    entries.value = [...done, next]
    timer = setTimeout(() => answer(next, 'approved'), 2900)
    return
  }
  if (!runs(next)) {
    entries.value = [...done, next]
    timer = setTimeout(() => step(n + 1), STEP)
    return
  }
  entries.value = [...done, { ...next, status: 'running', badge: undefined }]
  timer = setTimeout(() => {
    entries.value = [...done, next]
    timer = setTimeout(() => step(n + 1), STEP)
  }, STEP)
}

function answer(entry: ActivityEntry, a: ActivityAnswer) {
  clearTimeout(timer)
  entries.value = entries.value.map(e => (e.id === entry.id ? { ...e, answer: a } : e))
  timer = setTimeout(() => step(Number(entry.id) + 1), 600)
}

onMounted(() => step(START + 1))
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="aal-stage -m-6 min-h-[577px] rounded-lg px-6 py-[47px] sm:-m-[45px] sm:px-[45px]">
    <div class="mx-auto max-w-[560px]">
      <AgentActivityLog :entries="entries" :agents="agents" task="Ship the pricing page" :on-answer="answer" />
    </div>
  </div>
</template>

<style>
/* The original's stage: Inter on a slightly cooler grey */
.aal-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
.dark .aal-stage { background: #1f1f21; }
</style>

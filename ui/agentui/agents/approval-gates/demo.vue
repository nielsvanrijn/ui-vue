<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ApprovalGates from './ApprovalGates.vue'
import type { ApprovalGate, GateDecision } from './gates'

const start = (): ApprovalGate[] => [
  {
    id: 'migrate',
    agent: 'Coder',
    icon: 'i-logos-claude-icon',
    kind: 'tool',
    action: 'Run the database migration',
    reason: 'Writes to the production database',
    status: 'approved',
    at: '6m ago',
    input: '{\n  "migration": "2026_11_05_add_seat_prices",\n  "database": "prod-eu-1",\n  "dry_run": false\n}',
  },
  {
    id: 'prices',
    agent: 'Coder',
    icon: 'i-logos-claude-icon',
    kind: 'file',
    action: 'Change prices in pricing.ts',
    reason: 'Changes what customers pay from Monday',
    status: 'open',
    at: '1m ago',
    diff: [{ file: 'src/billing/pricing.ts', lines: [
      { type: 'ctx', text: 'export const plans = {' },
      { type: 'del', text: '  pro: { seat: 8, currency: "usd" },' },
      { type: 'add', text: '  pro: { seat: 10, currency: "usd" },' },
      { type: 'del', text: '  team: { seat: 12, currency: "usd" },' },
      { type: 'add', text: '  team: { seat: 15, currency: "usd", minSeats: 3 },' },
      { type: 'ctx', text: '};' },
    ] }],
    files: ['src/billing/pricing.ts'],
    context: ['Migration approved', 'Created the Stripe prices in test mode', 'Checkout tests passed'],
    holds: ['Deploy to production', 'Post to #launch'],
  },
  {
    id: 'email',
    agent: 'Growth agent',
    kind: 'message',
    action: 'Email 1,284 trial users',
    reason: 'Sends to customers outside the team',
    status: 'open',
    at: 'just now',
    input: 'Subject: New plans, same price for you\n\nHi {first_name}, we\'re changing our plans on Monday. As a trial user you keep today\'s price for a year.',
    context: ['Exported 1,284 trial users from HubSpot', 'Drafted the announcement'],
    holds: ['Schedule the send'],
  },
]

const browser: ApprovalGate = {
  id: 'browser',
  agent: 'Researcher',
  icon: 'i-logos-google-gemini-icon',
  kind: 'agent',
  action: 'Start a browser agent',
  reason: 'Signs up for competitor trials on its own',
  status: 'open',
  at: 'just now',
  input: 'Sign up for free trials at Linear, Notion and Figma with a fresh email and note what each checkout asks for.',
  context: ['Searched competitor pricing', 'Read 3 pricing pages'],
  holds: ['Compare checkout flows'],
}

const gates = ref(start())
const view = ref<InstanceType<typeof ApprovalGates>>()

function onDecide(id: string, decision: GateDecision, value?: string) {
  gates.value = gates.value.map(g => (g.id === id ? { ...g, status: decision, note: value, at: 'just now' } : g))
}

// The demo plays a run on a loop: approve, a new request comes in, change one, reject the last
const script: [number, () => void][] = [
  [3700, () => view.value?.decide('prices', 'approved')],
  [1550, () => { gates.value = [...gates.value, { ...browser }] }],
  [2200, () => view.value?.decide('email', 'edited', 'Subject: Our new plans – your price stays')],
  [3200, () => view.value?.decide('browser', 'rejected', 'read public pages only, no sign-ups')],
  [3400, () => { gates.value = start() }],
]
let timer: ReturnType<typeof setTimeout> | undefined
function step(i: number) {
  const [wait, run] = script[i]!
  timer = setTimeout(() => {
    run()
    step((i + 1) % script.length)
  }, wait)
}
onMounted(() => {
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) step(0)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="flex justify-center px-10 py-10 max-[760px]:p-0">
    <ApprovalGates ref="view" :gates="gates" task="Launch the new pricing page" @decide="onDecide" />
  </div>
</template>

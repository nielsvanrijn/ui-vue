<script setup lang="ts">
import UIcon from '@nuxt/ui/components/Icon.vue'
import { h, onBeforeUnmount, onMounted, ref } from 'vue'
import AgentMailroom, { type MailroomMail, type MailroomTeam } from './AgentMailroom.vue'

const teams: MailroomTeam[] = [
  { id: 'billing', name: 'Billing', color: '#e5488e', count: 9, agents: [{ id: 'refunds', name: 'Refunds', mark: '###.#.###' }, { id: 'invoices', name: 'Invoices', mark: '...#.####' }] },
  { id: 'support', name: 'Support', color: '#2f7ff0', count: 14, agents: [{ id: 'access', name: 'Account access', mark: '###...#.#' }, { id: 'bugs', name: 'Bug triage', mark: '#########' }] },
  { id: 'sales', name: 'Sales', color: '#14a39a', count: 6, agents: [{ id: 'leads', name: 'New leads', mark: '####.##.#' }, { id: 'renewals', name: 'Renewals', mark: '###.#.###' }] },
]

// The one-colour Intercom mark, with its face filled in white
const IntercomMark = () => h('span', { class: 'relative grid size-3.5 place-items-center' }, [
  h('span', { class: 'absolute inset-[2.5px] rounded-[1px] bg-white' }),
  h(UIcon, { name: 'i-simple-icons-intercom', class: 'relative size-3.5 text-[#1f8ded]' }),
])

const src = {
  slack: { label: 'Slack', icon: 'i-logos-slack-icon' },
  gmail: { label: 'Gmail', icon: 'i-logos-google-gmail-2020' },
  intercom: { label: 'Intercom', icon: IntercomMark },
  stripe: { label: 'Stripe', icon: 'i-selfhst-stripe' },
  linear: { label: 'Linear', icon: 'i-simple-icons-linear', color: '#5e6ad2' },
  hubspot: { label: 'HubSpot', icon: 'i-simple-icons-hubspot', color: '#ff7a59' },
}

const START: MailroomMail[] = [
  { id: 'm1', from: 'Mia Lindqvist', subject: 'Refund for a cancelled seat', source: src.gmail, at: '1h', state: 'routed', to: 'refunds', why: 'refund request', body: 'We removed a seat last month but were still billed for it.' },
  { id: 'm2', from: 'Kai Fischer', subject: 'SSO login loops back', source: src.intercom, at: '40m', state: 'routed', to: 'access', why: 'login problem', body: 'Every time I sign in with Okta I land on the login page again.' },
  { id: 'm3', from: 'Helio Labs', subject: 'Demo for our team?', source: src.hubspot, at: '35m', state: 'routed', to: 'leads', why: 'wants a demo', body: 'We are 40 people and would love a walkthrough next week.' },
  { id: 'm4', from: '#billing-ops', subject: 'Invoice shows wrong address', source: src.slack, at: '20m', state: 'routed', to: 'invoices', why: 'invoice details', body: 'The PDF still has our old office address on it.' },
  { id: 'm5', from: 'ENG-2171', subject: 'CSV import drops rows', source: src.linear, at: '12m', state: 'routed', to: 'bugs', why: 'reproducible bug', body: 'Imports over 10,000 rows silently lose the last few hundred.' },
  { id: 'm6', from: 'Lena Park', subject: 'Charged twice for March', source: src.stripe, at: '1m', state: 'reading', to: 'refunds', why: 'double charge', body: 'My card was charged twice on March 3rd.' },
  { id: 'm7', from: 'Northwind Ops', subject: 'Need a VAT invoice for Q1', source: src.gmail, at: '3m', state: 'new', to: 'invoices', why: 'invoice request', body: 'Could you send a VAT invoice covering January to March?' },
  { id: 'm8', from: 'Tomás Ruiz', subject: 'Reset link never arrives', source: src.intercom, at: '4m', state: 'new', to: 'access', why: 'password reset', body: 'I requested a reset link three times, nothing in my inbox or spam.' },
  { id: 'm9', from: 'Dana Okafor', subject: 'Can we pause instead of cancel?', source: src.gmail, at: '5m', state: 'new', to: 'you', why: 'no pause plan yet – needs a decision', body: 'We are slow over summer – could we pause for two months instead of cancelling?' },
]

// Each arrives while the one before it is on its way
const MORE: MailroomMail[] = [
  { id: 'n1', from: '#eng-alerts', subject: 'Export crashes on large files', source: src.slack, at: '6m', to: 'bugs', why: 'crash report', body: 'Exporting a workspace over 2 GB stops at 80% every time.' },
  { id: 'n2', from: 'Aiko Tanaka', subject: 'Pricing for 40 seats?', source: src.hubspot, at: 'now', to: 'leads', why: 'pricing question', body: 'What would the Business plan cost for 40 seats, billed yearly?' },
  { id: 'n3', from: 'Bram de Vries', subject: 'Our plan renews next week', source: src.gmail, at: 'now', to: 'renewals', why: 'renewal question', body: 'Can we switch to yearly billing before the renewal goes through?' },
  { id: 'n4', from: 'Sofia Marin', subject: 'Locked out after 2FA change', source: src.gmail, at: 'now', to: 'access', why: 'account access', body: 'I got a new phone and can no longer get past two-factor sign-in.' },
]

const STEP = 1300
const REST = 3900

const mail = ref<MailroomMail[]>([])
let timer: ReturnType<typeof setTimeout> | undefined
let arrived = 0

function set(id: string, change: Partial<MailroomMail>) {
  mail.value = mail.value.map(m => (m.id === id ? { ...m, ...change } : m))
}

function restart() {
  arrived = 0
  mail.value = START.map(m => ({ ...m }))
  timer = setTimeout(step, STEP)
}

// One request at a time: read, send down the line, land – then the oldest waiting one
function step() {
  const busy = mail.value.find(m => m.state === 'reading' || m.state === 'routing')
  if (busy?.state === 'reading') {
    set(busy.id, { state: 'routing' })
    if (arrived < MORE.length) mail.value = [...mail.value, { ...MORE[arrived++]!, state: 'new' }]
    timer = setTimeout(step, STEP)
    return
  }
  if (busy) set(busy.id, { state: 'routed' })
  const next = mail.value.find(m => m.state === 'new')
  if (next) {
    set(next.id, { state: 'reading' })
    timer = setTimeout(step, STEP)
  }
  else {
    timer = setTimeout(restart, REST)
  }
}

mail.value = START.map(m => ({ ...m }))
onMounted(() => {
  timer = setTimeout(step, STEP)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="amr-demo mx-auto max-w-[804px] px-6">
    <AgentMailroom :mail="mail" :teams="teams" :dispatcher="{ id: 'dispatcher', name: 'Dispatcher', role: 'Sorts every request', mark: '#.####.#.' }" />
  </div>
</template>

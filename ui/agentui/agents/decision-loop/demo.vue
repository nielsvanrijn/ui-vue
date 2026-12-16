<script setup lang="ts">
import DecisionLoop, { type LoopAction, type LoopEvent, type LoopRule } from './DecisionLoop.vue'

const events: LoopEvent[] = [
  {
    id: 'e1',
    source: { name: 'Intercom' },
    title: 'Charged twice for my plan',
    text: 'Hi, I see two charges of $38 on my card from this morning. Can you refund one of them?',
    fields: [{ label: 'Amount', value: '$38' }, { label: 'Plan', value: 'Pro' }, { label: 'Refunds', value: '0' }],
    decision: { choice: 'refund', scores: { refund: 0.94, reply: 0.04, bug: 0.02 } },
    outcome: 'right',
  },
  {
    id: 'e2',
    source: { name: 'Gmail' },
    title: 'Export to CSV is broken',
    text: 'Since yesterday the CSV export only downloads an empty file. Happens in Chrome and Safari.',
    fields: [{ label: 'Plan', value: 'Team' }, { label: 'Seats', value: '12' }],
    decision: { choice: 'bug', scores: { bug: 0.91, reply: 0.07, refund: 0.02 } },
    outcome: 'right',
  },
  {
    id: 'e3',
    source: { name: 'Intercom' },
    title: 'Not sure the yearly plan is for me',
    text: 'I upgraded last week but I\'m not using it much. Could I switch back or get something back?',
    fields: [{ label: 'Amount', value: '$240' }, { label: 'Plan', value: 'Yearly' }],
    decision: { choice: 'refund', scores: { refund: 0.62, reply: 0.33, bug: 0.05 } },
  },
  {
    id: 'e4',
    source: { name: 'Gmail' },
    title: 'How do I add a teammate?',
    text: 'Where do I invite someone from my team? I can\'t find it in the settings.',
    fields: [{ label: 'Plan', value: 'Team' }, { label: 'Seats', value: '4' }],
    decision: { choice: 'reply', scores: { reply: 0.97, bug: 0.02, refund: 0.01 } },
    outcome: 'right',
  },
  {
    id: 'e5',
    source: { name: 'Intercom' },
    title: 'Refund for the unused add-on',
    text: 'I bought the analytics add-on by mistake and never used it – $120. Please refund it.',
    fields: [{ label: 'Amount', value: '$120' }, { label: 'Plan', value: 'Pro' }, { label: 'Refunds', value: '0' }],
    decision: { choice: 'refund', scores: { refund: 0.93, reply: 0.05, bug: 0.02 } },
  },
  {
    id: 'e6',
    source: { name: 'Gmail' },
    title: 'Invoice shows the wrong company name',
    text: 'Our invoice for November still has our old name on it. Can you send a corrected one?',
    fields: [{ label: 'Plan', value: 'Team' }],
    decision: { choice: 'reply', scores: { reply: 0.88, bug: 0.08, refund: 0.04 } },
    outcome: 'right',
  },
]

const actions: LoopAction[] = [
  { id: 'refund', label: 'Refund', via: 'Stripe', count: 41 },
  { id: 'reply', label: 'Reply', via: 'Help center', count: 128 },
  { id: 'bug', label: 'Bug report', via: 'Linear', count: 17 },
]

const field = (e: LoopEvent, label: string) => Number(e.fields?.find(f => f.label === label)?.value.replace(/[^\d.]/g, '') ?? 0)
const rules: LoopRule[] = [
  { id: 'amount', code: 'amount <= 50', why: 'Bigger refunds always go to a person', test: e => field(e, 'Amount') <= 50 },
  { id: 'refunds', code: 'refunds < 2', why: 'Stops refund loops', test: e => field(e, 'Refunds') < 2 },
]
</script>

<template>
  <div class="mx-auto w-full max-w-[772px]">
    <DecisionLoop
      :events="events"
      :actions="actions"
      :rules="rules"
      :model="{ id: 'triage', name: 'Ticket triage', subtitle: 'Claude Haiku 5.5', details: [{ label: 'Output', value: 'refund | reply | bug', icon: 'i-lucide-braces' }, { label: 'Latency', value: '0.4 s', icon: 'i-lucide-timer' }] }"
      :review="{ label: 'Human review', via: 'Support team', count: 23 }"
      :default-threshold="0.85"
    >
      <template #logo="{ id }">
        <span v-if="id === 'Intercom'" class="grid size-4 place-items-center rounded-[3.5px] bg-[#1F8DED]">
          <!-- The logo is black; lighten turns it Intercom blue and keeps the white marks -->
          <span class="relative isolate size-4 scale-[.8]">
            <span class="absolute inset-[2px] bg-white" />
            <UIcon name="i-logos-intercom-icon" class="relative block size-4" />
            <span class="absolute inset-0 bg-[#1F8DED] mix-blend-lighten" />
          </span>
        </span>
        <UIcon v-else-if="id === 'Gmail'" name="i-logos-google-gmail-2020" class="h-3 w-4" />
        <UIcon v-else-if="id === 'refund'" name="i-selfhst-stripe" class="size-4" />
        <svg v-else-if="id === 'reply'" viewBox="0 0 16 16" class="size-4" aria-hidden="true">
          <defs>
            <linearGradient id="dl-folder" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#71C6F7" /><stop offset="1" stop-color="#5BB6EE" /></linearGradient>
          </defs>
          <path d="M.5 3a1 1 0 0 1 1-1h3.7l1.2 1h8.1a1 1 0 0 1 1 1v1H.5Z" fill="#3B9CDD" />
          <rect x=".5" y="4" width="15.5" height="10.5" rx="1" fill="url(#dl-folder)" />
          <rect x="1" y="4" width="14.5" height=".6" fill="#8BD1F9" />
        </svg>
        <UIcon v-else-if="id === 'bug'" name="i-simple-icons-linear" class="size-4 text-[#5E6AD2]" />
        <span v-else-if="id === 'review'" class="grid grid-cols-3 gap-[1.5px]">
          <span v-for="i in 9" :key="i" class="size-[3px] rounded-[0.75px] bg-(--ui-text-highlighted) opacity-90" />
        </span>
      </template>
    </DecisionLoop>
  </div>
</template>

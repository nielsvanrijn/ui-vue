<script setup lang="ts">
import DecisionPipeline from './DecisionPipeline.vue'
import type { PipeLogo, PipeRun, PipeStep } from './decision-pipeline'

const intercom: PipeLogo = { icon: 'i-simple-icons-intercom', color: '#1f8ded', plate: '#fff' }
const gmail: PipeLogo = { icon: 'i-selfhst-gmail' }
const stripe: PipeLogo = { icon: 'i-selfhst-stripe' }
const linear: PipeLogo = { icon: 'i-simple-icons-linear', color: '#5e6ad2' }
const team: PipeLogo = { icon: 'i-lucide-grip' }

const steps: PipeStep[] = [
  { id: 'extract', label: 'Extract', kind: 'extract', ask: 'Amount and plan' },
  { id: 'check', label: 'Check', kind: 'check', ask: 'Charged twice?' },
  { id: 'infer', label: 'Infer', kind: 'infer', ask: 'In refund policy?' },
  { id: 'route', label: 'Route', kind: 'route', ask: 'Where to send it?' },
]

const runs: PipeRun[] = [
  {
    id: 'refund',
    source: { name: 'Intercom', logo: intercom },
    title: 'Charged twice for my plan',
    text: 'Hi, I see two charges of $38 on my card from this morning. Can you refund one of them?',
    results: {
      extract: { value: '$38 · Pro', wire: 'amount: 38', ms: 0.42, cost: 0.00002 },
      check: { value: 'true', score: 0.97, ms: 0.31, cost: 0.00001 },
      infer: { value: 'true', score: 0.92, ms: 0.38, cost: 0.00002 },
      route: { value: 'refund', score: 0.94, wire: '"refund"', ms: 0.29, cost: 0.00001 },
    },
    action: { label: 'Refund $38', via: 'Stripe', logo: stripe, status: 'Refunded' },
  },
  {
    id: 'bug',
    source: { name: 'Gmail', logo: gmail },
    title: 'Export to CSV is broken',
    text: 'Since yesterday the CSV export only downloads an empty file. Happens in Chrome and Safari.',
    results: {
      extract: { value: 'export · Team', wire: 'export', ask: 'Feature and plan', ms: 0.44, cost: 0.00002 },
      check: { value: 'true', score: 0.91, ask: 'Export empty?', ms: 0.33, cost: 0.00001 },
      infer: { value: 'true', score: 0.89, ask: 'Is it a bug?', ms: 0.36, cost: 0.00002 },
      route: { value: 'bug', score: 0.93, wire: '"bug"', ms: 0.3, cost: 0.00001 },
    },
    action: { label: 'Bug report', via: 'Linear', logo: linear, status: 'Filed ENG-2291' },
  },
  {
    id: 'review',
    source: { name: 'Intercom', logo: intercom },
    title: 'Not sure the yearly plan is for me',
    text: 'I upgraded last week but I\'m not using it much. Could I switch back or get something back?',
    results: {
      extract: { value: 'Not in input', wire: 'amount: null', missing: ['amount'], ms: 0.4, cost: 0.00002 },
      check: { value: 'true', score: 0.71, ask: 'Wants money back?', ms: 0.32, cost: 0.00001 },
      infer: { value: 'unknown', score: 0.48, ms: 0.41, cost: 0.00002 },
      route: { value: 'review', score: 0.52, wire: '"review"', ms: 0.3, cost: 0.00001 },
    },
    action: { label: 'Human review', via: 'Support team', logo: team, status: 'Waiting for a person', tone: 'warning' },
  },
]
</script>

<template>
  <div class="mx-auto w-full max-w-[804px] px-4">
    <DecisionPipeline :steps="steps" :runs="runs" />
  </div>
</template>

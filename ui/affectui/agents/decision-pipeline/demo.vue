<script setup lang="ts">
import DecisionPipeline from './DecisionPipeline.vue'
import type { PipeLogo, PipeRun, PipeStep } from './decision-pipeline'

const intercom: PipeLogo = { icon: 'i-simple-icons-intercom', color: '#1f8ded' }
const gmail: PipeLogo = { icon: 'i-simple-icons-gmail', color: '#ea4335' }
const stripe: PipeLogo = { icon: 'i-simple-icons-stripe', color: '#635bff' }
const linear: PipeLogo = { icon: 'i-simple-icons-linear', color: '#5e6ad2' }

const steps: PipeStep[] = [
  { id: 'extract', label: 'Extract', kind: 'extract', ask: 'Amount and plan' },
  { id: 'check', label: 'Check', kind: 'check', ask: 'Charged twice?' },
  { id: 'infer', label: 'Infer', kind: 'infer', ask: 'In refund policy?' },
  { id: 'route', label: 'Route', kind: 'route', ask: 'Where to send it?' },
]

const runs: PipeRun[] = [
  {
    id: 'r1',
    source: { name: 'Intercom', logo: intercom },
    title: 'Charged twice for my plan',
    text: 'Hi, I see two charges of $38 on my card from this morning.',
    results: {
      extract: { value: '$38 · Pro', wire: 'amount: 38', ms: 0.42, cost: 0.00002 },
      check: { value: 'true', score: 0.97, ms: 0.31, cost: 0.00001 },
      infer: { value: 'true', score: 0.92, ms: 0.38, cost: 0.00002 },
      route: { value: 'refund', score: 0.94, wire: '"refund"', ms: 0.29, cost: 0.00001 },
    },
    action: { label: 'Refund $38', via: 'Stripe', logo: stripe, status: 'Refunded' },
  },
  {
    id: 'r2',
    source: { name: 'Gmail', logo: gmail },
    title: 'Refund for the annual plan?',
    text: 'I renewed by accident last week and never used it. Can I get my money back?',
    results: {
      extract: { value: '$384 · Annual', wire: 'amount: 384', ms: 0.47, cost: 0.00002 },
      check: { value: 'false', score: 0.95, ms: 0.33, cost: 0.00001 },
      infer: { value: 'unclear', score: 0.58, wire: 'unclear', ms: 0.52, cost: 0.00003 },
      route: { value: 'person', score: 0.91, wire: '"person"', ms: 0.27, cost: 0.00001 },
    },
    action: { label: 'Ask Maya', person: { name: 'Billing · Maya', initials: 'M', color: '#8b5cf6' }, status: 'Assigned' },
  },
  {
    id: 'r3',
    source: { name: 'Intercom', logo: intercom },
    title: 'Export button does nothing',
    text: 'Clicking Export on the reports page just spins. Tried two browsers.',
    results: {
      extract: { value: 'Reports · Export', wire: 'area: reports', ms: 0.39, cost: 0.00002 },
      check: { value: 'false', score: 0.99, ms: 0.28, cost: 0.00001 },
      route: { value: 'bug', score: 0.96, wire: '"bug"', ms: 0.31, cost: 0.00001 },
    },
    action: { label: 'File a bug', via: 'Linear', logo: linear, status: 'Filed ENG-212' },
  },
]
</script>

<template>
  <div class="mx-auto w-full max-w-[780px] py-8">
    <DecisionPipeline :steps="steps" :runs="runs" />
  </div>
</template>

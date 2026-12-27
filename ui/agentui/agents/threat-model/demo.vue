<script setup lang="ts">
import ThreatModel, { type ThreatBoundary, type ThreatFlow, type ThreatNode } from './ThreatModel.vue'
import { woman44 } from '../../portraits'

// A support agent: it reads help docs and orders, asks Claude, refunds through Stripe and posts to Slack
const nodes: ThreatNode[] = [
  { id: 'customer', name: 'Customer', detail: 'Web chat', kind: 'person', col: 0, row: 1, photo: woman44, tags: ['Signed in'] },
  { id: 'agent', name: 'Support agent', detail: 'Your agent', kind: 'agent', col: 1, row: 1, tags: ['eu-west-1'] },
  { id: 'docs', name: 'Help docs', detail: 'Vector index', kind: 'store', col: 1, row: 0, tags: ['Public'] },
  { id: 'orders', name: 'Customers', detail: 'Postgres', kind: 'store', col: 1, row: 2, tags: ['Encrypted'] },
  { id: 'claude', name: 'Claude', detail: 'Model provider', kind: 'service', col: 2, row: 0, logo: 'i-logos-claude-icon', tags: ['30-day retention'] },
  { id: 'stripe', name: 'Stripe', detail: 'Payments', kind: 'service', col: 2, row: 1, logo: 'i-simple-icons-stripe', color: '#635bff', tags: ['PCI DSS'] },
  { id: 'slack', name: 'Slack', detail: '#support', kind: 'service', col: 2, row: 2, logo: 'i-logos-slack-icon', tags: ['Shared channel'] },
]

const boundaries: ThreatBoundary[] = [
  { id: 'cloud', label: 'Your cloud', nodes: ['agent', 'docs', 'orders'] },
  { id: 'vendors', label: 'Third parties', nodes: ['claude', 'stripe', 'slack'] },
]

const flows: ThreatFlow[] = [
  { id: 'chat', from: 'customer', to: 'agent', label: 'Chat message', data: 'pii', encrypted: true },
  { id: 'search', from: 'agent', to: 'docs', label: 'Search query', data: 'public', encrypted: true },
  { id: 'lookup', from: 'agent', to: 'orders', label: 'Order lookup', data: 'pii', encrypted: true },
  {
    id: 'prompt', from: 'agent', to: 'claude', label: 'Prompt + order', data: 'pii', encrypted: true,
    risk: { level: 'high', title: 'Customer PII sent to the model unredacted', fix: 'Redact emails and addresses before the prompt, or turn on zero data retention' },
  },
  { id: 'refund', from: 'agent', to: 'stripe', label: 'Refund request', encrypted: true },
  {
    id: 'transcript', from: 'agent', to: 'slack', label: 'Full transcript', data: 'pii', encrypted: true,
    risk: { level: 'medium', title: 'Transcripts land in a shared channel', fix: 'Post a summary without the customer\'s details' },
  },
]
</script>

<template>
  <div class="flex min-h-[560px] items-center justify-center sm:py-10">
    <div class="w-full max-w-[754px]">
      <ThreatModel name="Support agent" :nodes="nodes" :boundaries="boundaries" :flows="flows" :pace="1500" />
    </div>
  </div>
</template>


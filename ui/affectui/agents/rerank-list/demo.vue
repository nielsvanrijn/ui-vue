<script setup lang="ts">
import RerankList, { type RerankQuery, type RerankSource } from './RerankList.vue'

const docs: RerankSource = { name: 'Docs', icon: 'i-lucide-file-text', color: '#0190fe' }
const changelog: RerankSource = { name: 'Changelog', icon: 'i-lucide-text', color: '#f28a2e' }
const thread: RerankSource = { name: 'Support thread', icon: 'i-lucide-message-square', color: '#a651f0' }
const pdf: RerankSource = { name: 'PDF', icon: 'i-lucide-file-text', color: '#e5484d' }
const issues: RerankSource = { name: 'Issues', icon: 'i-lucide-circle-dot', color: '#12a594' }

const queries: RerankQuery[] = [
  {
    id: 'rotate',
    query: 'How do I rotate an API key without downtime?',
    chunks: [
      { id: 'create', title: 'API keys › Creating a key', snippet: 'Create a key under Settings → API keys and copy it – it\'s shown only once.', source: docs, similarity: 0.86, relevance: 0.31 },
      { id: 'rotate', title: 'API keys › Rotating keys', snippet: 'Create the new key first, deploy it, then revoke the old one – both work for 24 hours.', source: docs, similarity: 0.84, relevance: 0.96 },
      { id: 'changelog', title: 'Changelog 2.14', snippet: 'Keys can now overlap: an old key stays valid for 24 hours after a new one is made.', source: changelog, similarity: 0.79, relevance: 0.88 },
      { id: 'peak', title: 'Key rotation at peak', snippet: 'We rotated during peak and got 401s – revoke only once the deploy is done.', source: thread, similarity: 0.77, relevance: 0.74 },
      { id: 'security', title: 'Security overview', snippet: 'All keys are stored hashed and encrypted at rest.', source: pdf, similarity: 0.75, relevance: 0.12 },
      { id: 'incident', title: 'Runbook › Incident 412', snippet: 'The live key was revoked before the new one was out: 9 minutes of failed calls.', source: pdf, similarity: 0.68, relevance: 0.61 },
    ],
  },
  {
    id: 'twice',
    query: 'Why was my card charged twice?',
    chunks: [
      { id: 'methods', title: 'Billing › Payment methods', snippet: 'Add a card or pay by invoice under Settings → Billing.', source: docs, similarity: 0.88, relevance: 0.22 },
      { id: 'holds', title: 'Billing › Pending holds', snippet: 'A hold of the same amount can show next to the charge for up to 7 days, then drops off.', source: docs, similarity: 0.83, relevance: 0.93 },
      { id: 'pricing', title: 'Pricing', snippet: 'Plans are billed monthly or yearly, in USD or EUR.', source: docs, similarity: 0.81, relevance: 0.05 },
      { id: 'first', title: 'Charged twice on the 1st', snippet: 'It was a hold plus the charge – the hold went away on the 4th.', source: thread, similarity: 0.78, relevance: 0.85 },
      { id: 'refunds', title: 'Refunds', snippet: 'Refunds go back to the card within 5–10 business days.', source: docs, similarity: 0.76, relevance: 0.58 },
      { id: 'prorations', title: 'Invoices › Prorations', snippet: 'Upgrading mid-month adds a prorated charge for the rest of the cycle.', source: docs, similarity: 0.71, relevance: 0.79 },
    ],
  },
  {
    id: 'csv',
    query: 'Can I export my data to CSV?',
    chunks: [
      { id: 'exports', title: 'Exports › CSV and JSON', snippet: 'Export any table as CSV or JSON from its ••• menu.', source: docs, similarity: 0.9, relevance: 0.97 },
      { id: 'sheets', title: 'Integrations › Google Sheets', snippet: 'Sync a table to a sheet – it updates every 15 minutes.', source: docs, similarity: 0.82, relevance: 0.41 },
      { id: 'retention', title: 'Data retention', snippet: 'Deleted records are kept for 30 days, then removed for good.', source: pdf, similarity: 0.8, relevance: 0.18 },
      { id: 'records', title: 'API › List records', snippet: 'Page through every record with GET /records – 1,000 per page.', source: docs, similarity: 0.77, relevance: 0.66 },
      { id: '1288', title: '#1288 Export times out', snippet: 'Exports over 50k rows timed out – fixed in 2.16, they now stream.', source: issues, similarity: 0.74, relevance: 0.83 },
      { id: 'plans', title: 'Plans', snippet: 'Exports are included in every plan, with no row limit.', source: docs, similarity: 0.69, relevance: 0.71 },
    ],
  },
]
</script>

<template>
  <div class="rkl-stage -m-6 flex min-h-[600px] items-start justify-center rounded-lg px-6 pt-[79px] pb-12 sm:-m-10 sm:px-10">
    <div class="w-full max-w-[528px]">
      <RerankList :queries="queries" :model="{ id: 'rerank', name: 'Reranker', subtitle: 'Cross-encoder' }" :top-k="3" />
    </div>
  </div>
</template>

<style>
/* The original's stage: Inter on a soft grey */
.rkl-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; background: #fafafa; }
.dark .rkl-stage { background: #1f1f21; }
</style>

<script setup lang="ts">
import { ref } from 'vue'
import AgentIssueStack, { type AgentIssue } from './AgentIssueStack.vue'

const variant = ref<'stack' | 'cycle'>('stack')

const issues: AgentIssue[] = [
  {
    id: 'auth',
    ref: { kind: 'pr', label: '#412' },
    icon: 'i-lucide-key',
    color: '#ee3e9e',
    time: '4 min ago',
    title: 'Fix sign-up after the auth key rotation',
    text: 'New accounts failed to create sessions once the signing key rotated. Triage found the cause and is testing the fix.',
    priority: 'high',
    users: 78,
    owner: { id: 'triage', name: 'Triage', color: 'var(--aisd-triage)', pattern: '000101111', working: true },
  },
  {
    id: 'csv',
    ref: { kind: 'branch', label: 'feat/csv-export' },
    icon: 'i-lucide-credit-card',
    color: '#f28a2e',
    time: '18 min ago',
    title: 'Add CSV export to the billing page',
    text: 'Customers asked to download their invoices in bulk. Coder is adding an export with date range and currency.',
    priority: 'medium',
    diff: { add: 214, del: 12 },
    owner: { id: 'coder', name: 'Coder', color: '#a651f0', pattern: '101101010', working: true },
  },
  {
    id: 'react',
    ref: { kind: 'pr', label: '#415' },
    icon: 'i-lucide-arrow-up-from-line',
    color: '#0190fe',
    time: '32 min ago',
    title: 'Upgrade the app to React 19.2',
    text: 'Moves the forms to actions and drops two polyfills. Waiting on a review before it goes to staging.',
    priority: 'medium',
    diff: { add: 96, del: 131 },
    owner: { id: 'upkeep', name: 'Upkeep', color: '#f28a2e', pattern: '101000111' },
  },
  {
    id: 'docs',
    ref: { kind: 'merged', label: '#405' },
    icon: 'i-lucide-file-text',
    color: '#22a55b',
    time: '1 h ago',
    title: 'API docs updated for v2.4',
    text: 'Every new endpoint has an example now, and the old pagination guide points to the cursor version.',
    priority: 'low',
    diff: { add: 540, del: 310 },
    owner: { id: 'docs', name: 'Docs', color: '#22a55b', pattern: '111010111' },
  },
  {
    id: 'backoff',
    ref: { kind: 'branch', label: 'fix/tool-backoff' },
    icon: 'i-lucide-rotate-cw',
    color: '#a651f0',
    time: 'Just now',
    title: 'Researcher loops on a rate-limited tool',
    text: 'github.search_code returns 429 and the Researcher retries without backing off – 2,400 calls in ten minutes.',
    priority: 'urgent',
    owner: { id: 'watchdog', name: 'Watchdog', color: '#e84855', pattern: '101111000', working: true },
  },
  {
    id: 'rounding',
    ref: { kind: 'pr', label: '#409' },
    icon: 'i-lucide-receipt-text',
    color: '#13b3a0',
    time: '2 h ago',
    title: 'Round invoice totals once, not per line',
    text: 'Some totals were a cent off from the PDF. The fix rounds the sum and adds tests for 14 currencies.',
    priority: 'medium',
    users: 207,
    owner: { id: 'ledger', name: 'Ledger', color: '#13b3a0', pattern: '111111101', working: true },
  },
]
</script>

<template>
  <div class="aisd grid justify-items-center gap-6">
    <div role="radiogroup" aria-label="Variant" class="aisd-seg flex items-center gap-0.5 rounded-lg p-0.5">
      <button
        v-for="v in (['stack', 'cycle'] as const)"
        :key="v"
        type="button"
        role="radio"
        :aria-checked="variant === v"
        class="h-6 cursor-pointer rounded-md px-3 text-xs font-medium capitalize transition-colors"
        :class="variant === v && 'aisd-on'"
        @click="variant = v"
      >
        {{ v }}
      </button>
    </div>
    <AgentIssueStack :issues="issues" :variant="variant" label="Issues the agents found" />
  </div>
</template>

<style>
/* The original's Triage mark is a darker blue (#0060e2 at 78%) in light mode */
.aisd { --aisd-triage: rgb(0 96 226 / 0.92); }
.dark .aisd { --aisd-triage: #4d8dff; }
.aisd-seg { background: rgb(0 0 0 / 0.04); color: rgb(0 0 0 / 0.5); }
.aisd-on { background: #fff; color: rgb(0 0 0 / 0.88); box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 2px rgb(0 0 0 / 0.08); }
.dark .aisd-seg { background: rgb(255 255 255 / 0.06); color: rgb(255 255 255 / 0.5); }
.dark .aisd-on { background: rgb(255 255 255 / 0.12); color: rgb(255 255 255 / 0.9); box-shadow: none; }
</style>

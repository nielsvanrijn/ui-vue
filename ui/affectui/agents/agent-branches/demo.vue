<script setup lang="ts">
import AgentBranches from './AgentBranches.vue'
import type { BranchAgent, BranchTask } from './branches'

const agents: BranchAgent[] = [
  { id: 'lead', name: 'Report lead', base: 3000, mark: '000111101' },
  { id: 'market', name: 'Market research', parent: 'lead', start: 6.5, base: 2000, summary: 3000, mark: '000111111' },
  { id: 'rivals', name: 'Competitors', parent: 'lead', start: 6.5, base: 2000, summary: 2500, mark: '000111111' },
  { id: 'voice', name: 'Customer voice', parent: 'lead', start: 6.5, base: 2000, summary: 1500, mark: '000111101' },
  { id: 'facts', name: 'Fact check', parent: 'lead', start: 46.5, base: 2000, summary: 1200, mark: '111101000' },
  { id: 'style', name: 'Style edit', parent: 'lead', start: 46.5, base: 2000, summary: 800, mark: '101000111' },
]

const tasks: BranchTask[] = [
  { id: 't1', agent: 'lead', label: 'Plan', start: 0, end: 6, tokens: 4000 },
  { id: 't2', agent: 'market', label: 'Search', start: 8, end: 14, tokens: 16000 },
  { id: 't3', agent: 'market', label: 'Read 12 sources', start: 14, end: 22, tokens: 98000 },
  { id: 't4', agent: 'market', label: 'Sum up', start: 22, end: 25, tokens: 3000 },
  { id: 't5', agent: 'rivals', label: 'Crawl 5 sites', start: 8, end: 18, tokens: 52000 },
  { id: 't6', agent: 'rivals', label: 'Compare pricing', start: 18, end: 28, tokens: 23000 },
  { id: 't7', agent: 'rivals', label: 'Sum up', start: 28, end: 32, tokens: 4000 },
  { id: 't8', agent: 'voice', label: 'Query CRM', start: 8, end: 13, tokens: 11000 },
  { id: 't9', agent: 'voice', label: 'Cluster 1,284 tickets', start: 13, end: 23, tokens: 42000 },
  { id: 't10', agent: 'lead', label: 'Write the draft', start: 35, end: 46, tokens: 14000 },
  { id: 't11', agent: 'facts', label: 'Check 18 claims', start: 48, end: 55, tokens: 28000 },
  { id: 't12', agent: 'style', label: 'Tone', start: 48, end: 52, tokens: 9000 },
  { id: 't13', agent: 'lead', label: 'Final edit', start: 58, end: 64, tokens: 6000 },
]
</script>

<template>
  <div class="mx-auto max-w-[772px]">
    <AgentBranches title="Q4 market report" :agents="agents" :tasks="tasks" :duration="64" />
  </div>
</template>

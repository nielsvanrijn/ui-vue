<script setup lang="ts">
import AgentHandoffs from './AgentHandoffs.vue'
import type { Handoff, HandoffAgent } from './handoffs'

const AGENTS: HandoffAgent[] = [
  { id: 'intercom', name: 'Intercom', icon: 'i-simple-icons-intercom' },
  { id: 'sorter', name: 'Sorter', glyph: 'merge' },
  { id: 'jira', name: 'Jira', icon: 'i-logos-jira' },
  { id: 'gitlab', name: 'GitLab', icon: 'i-logos-gitlab-icon' },
  { id: 'supabase', name: 'Supabase', icon: 'i-logos-supabase-icon' },
]
const HANDOFFS: Handoff[] = [
  { from: 'intercom', to: 'sorter', note: 'Export stops after page two', tokens: 2100, seconds: 31 },
  { from: 'sorter', to: 'supabase', note: 'Look up the slow query', tokens: 9200, seconds: 55 },
  { from: 'supabase', to: 'jira', note: 'The index is missing', tokens: 6800, seconds: 27 },
  { from: 'jira', to: 'gitlab', note: 'Migration with two tests', tokens: 11800, seconds: 61 },
  { from: 'gitlab', to: 'sorter', note: 'Live, exports take a second', tokens: 3400, seconds: 30 },
  { from: 'sorter', to: 'intercom', note: 'Solved and answered', tokens: 1100, seconds: 18 },
]
</script>

<template>
  <div class="mx-auto w-full max-w-145">
    <AgentHandoffs :agents="AGENTS" :handoffs="HANDOFFS" :default-time="127" />
  </div>
</template>

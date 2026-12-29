<script setup lang="ts">
import { ref } from 'vue'
import AppShellFloating from './AppShellFloating.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import type { WorkAreaOptions } from '../app-shell/shell'

const active = ref('New chat')
const workArea: WorkAreaOptions = {
  newTab: {
    sources: [
      { id: 'geo', title: 'GEO: Generative Engine Optimization', source: 'arxiv.org' },
      { id: 'tokens', title: 'Design tokens – naming guide', source: 'notion.so', artifact: 'naming-guide.md' },
      { id: 'checklist', title: 'Q3 launch checklist', source: 'linear.app', artifact: 'launch-checklist.md' },
      { id: 'budget', title: 'Q3 launch budget', source: 'sheets.google.com', artifact: 'q3-budget.xlsx' },
    ],
  },
  // A suggestion with an artifact opens it in its New tab
  artifacts: {
    'naming-guide.md': { doc: { title: 'Design tokens – naming guide', paragraphs: ['Name a token after its role, not its value: text-muted, not grey-500.', 'Keep one scale per property and reuse it across components.'] } },
    'launch-checklist.md': { doc: { title: 'Q3 launch checklist', bullets: ['[x] Freeze the feature list', '[x] Brief the support team', '[ ] Record the demo video', '[ ] Send the launch email'] } },
    'q3-budget.xlsx': { table: [['Item', 'Owner', 'Budget'], ['Paid social', 'Mara', '12000'], ['Events', 'Jonas', '8500'], ['Content', 'Lea', '4200'], ['Total', '', '=SUM(C2:C4)']] },
  },
}
</script>

<template>
  <AppShellFloating
    :active="active"
    :projects="['Q3 Campaign', 'Brand assets', 'Hiring', 'Research']"
    :user="{ name: 'Alex Morgan', email: 'alex@acme.com' }"
    :work-area="workArea"
    @navigate="active = $event"
  >
    <div class="grid h-full place-items-center px-8 py-12">
      <EmptyState
        bare
        title="Your page goes here"
        text="The shell brings both sidebars and the scroll container – put any screen inside."
        class="max-w-[430px]"
      />
    </div>
  </AppShellFloating>
</template>

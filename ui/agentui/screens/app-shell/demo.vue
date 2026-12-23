<script setup lang="ts">
import { ref } from 'vue'
import AppShell from './AppShell.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import type { WorkAreaOptions } from './shell'

const active = ref('New chat')
const workArea: WorkAreaOptions = {
  editable: true,
  newTab: {
    sources: [
      { id: 'geo', title: 'GEO: Generative Engine Optimization', source: 'arxiv.org' },
      { id: 'tokens', title: 'Design tokens – naming guide', source: 'notion.so', artifact: 'design-tokens-naming.md' },
      { id: 'checklist', title: 'Q3 launch checklist', source: 'linear.app', artifact: 'q3-launch-checklist.md' },
      { id: 'budget', title: 'Q3 launch budget', source: 'sheets.google.com', artifact: 'q3-launch-budget.csv' },
    ],
  },
  // A suggestion with an artifact opens it in its New tab
  artifacts: {
    'design-tokens-naming.md': { updated: 'Updated Mon', doc: { title: 'Design tokens – naming guide', paragraphs: ['Tokens are named for what they do, not for how they look: color-text-muted, not gray-500. A name reads from the general to the specific.'], bullets: ['Category first: color, space, radius, shadow', 'Then the role: text, surface, line', 'State last: hover, pressed, disabled'] } },
    'q3-launch-checklist.md': { updated: 'Updated 2h ago', doc: { title: 'Q3 launch checklist', paragraphs: ['Everything that has to be true before the launch on Sep 30. Tick it off as it lands.'], bullets: ['[x] Pricing page copy final', '[x] Changelog drafted', '[ ] Onboarding emails scheduled', '[ ] Support macros updated', '[ ] Launch post reviewed'] } },
    'q3-launch-budget.csv': {
      updated: 'Updated yesterday',
      table: [['Channel', 'Weekly', 'Weeks', 'Total'], ['Search', '1,200', '6', '=B2*C2'], ['Social', '800', '6', '=B3*C3'], ['Newsletter', '300', '4', '=B4*C4'], ['Events', '2,500', '1', '=B5*C5'], ['Total', '=SUM(B2:B5)', '', '=SUM(D2:D5)']],
      sheet: { styles: { '0:0': { bold: true }, '0:1': { bold: true }, '0:2': { bold: true }, '0:3': { bold: true }, '5:0': { bold: true }, '5:3': { bold: true }, ...Object.fromEntries([1, 2, 3, 4, 5].map(r => [`${r}:3`, { format: 'currency' as const }])) } },
    },
  },
}
</script>

<template>
  <AppShell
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
  </AppShell>
</template>

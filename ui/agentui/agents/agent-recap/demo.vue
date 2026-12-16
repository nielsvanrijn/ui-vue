<script setup lang="ts">
import AgentRecap from './AgentRecap.vue'
import type { RecapAction, RecapEvent } from './recap'

const events: RecapEvent[] = [
  { id: 'refund', kind: 'needs', at: '2026-10-30T02:14', logo: 'i-logos-slack-icon', title: 'Refund $240 to Acme Corp', detail: 'Support agent · over the $200 auto-approve limit', action: 'Approve', doneLabel: 'Approved' },
  { id: 'merge', kind: 'needs', at: '2026-10-30T04:37', logo: 'i-simple-icons-github', title: 'Merge the checkout fix', detail: 'All 212 tests green · needs a code owner', action: 'Merge', doneLabel: 'Merged' },
  { id: 'sync', kind: 'failed', at: '2026-10-30T03:02', logo: 'i-simple-icons-googledrive', logoColor: '#1fa463', title: 'Contact sync to the CRM', detail: 'Token expired after 1,284 of 3,900 contacts' },
  { id: 'tickets', kind: 'done', at: '2026-10-29T19:05', logo: 'i-logos-slack-icon', title: 'Answered support tickets', detail: 'first reply in 2 min', count: 38 },
  { id: 'prs', kind: 'done', at: '2026-10-29T20:10', logo: 'i-simple-icons-github', title: 'Closed stale pull requests', count: 6 },
  { id: 'triage', kind: 'done', at: '2026-10-29T22:30', logo: 'i-simple-icons-linear', logoColor: '#5e6ad2', title: 'Triaged new issues', detail: '4 marked urgent', count: 17 },
]

// Pretend the work takes a moment, so the row shows it working
function onAction(_event: RecapEvent, action: RecapAction) {
  if (action === 'review') return
  return new Promise(resolve => setTimeout(resolve, 700))
}
</script>

<template>
  <div class="mx-auto max-w-[50.25rem]">
    <AgentRecap
      :events="events"
      since="2026-10-29T18:40"
      until="2026-10-30T08:10"
      :on-action="onAction"
      @undo="() => {}"
      @redo="() => {}"
    />
  </div>
</template>

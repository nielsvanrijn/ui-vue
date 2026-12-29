<script setup lang="ts">
import AgentObservabilityStack, { type AgentSignal } from './AgentObservabilityStack.vue'

const euro = (v: number) => `€${v.toFixed(2)}`
const thousand = (v: number) => (v >= 1000 ? `${Math.round(v / 1000)}K` : String(v))
const clock = (hour: number, minute = 0) => `${hour % 24}:${String(minute).padStart(2, '0')}`

function slots(bad: Record<number, number>) {
  return Array.from({ length: 36 }, (_, i) => bad[i] ?? 0)
}
const DAYS = ['Dec 16', 'Dec 17', 'Dec 18', 'Dec 19', 'Dec 20', 'Dec 21', 'Dec 22', 'Dec 23', 'Dec 24', 'Dec 25', 'Dec 26', 'Dec 27', 'Dec 28', 'Today']
const SPEND = [[8, 5, 4], [10, 6, 3], [9, 8, 4], [13, 6, 5], [12, 9, 5], [4, 3, 2], [5, 2, 2], [14, 7, 6], [16, 8, 5], [12, 11, 4], [18, 9, 5], [17, 12, 6], [15, 10, 7], [22.4, 9.8, 6.1]]

const signals: AgentSignal[] = [
  {
    id: 'handoff',
    title: 'Onboarding mail',
    value: '72%',
    facts: [{ icon: 'handoff', label: '2 handoffs' }, { icon: 'time', label: '8 min' }],
    agent: { id: 'triage', name: 'Editor', color: 'teal', working: true },
    view: {
      type: 'lanes',
      agents: [{ id: 'inbox', name: 'Planner', color: 'blue' }, { id: 'research', name: 'Writer', color: 'purple' }, { id: 'triage', name: 'Editor', color: 'teal', working: true }],
      tasks: [
        { id: 'outline', label: 'Outline', agent: 'inbox', start: 0, end: 22, took: '2:10' },
        { id: 'draft', label: 'Write draft', agent: 'research', start: 26, end: 55, from: 'outline', took: '3:05' },
        { id: 'edit', label: 'Check tone', agent: 'triage', start: 52, end: 82, from: 'draft', took: '2:40' },
        { id: 'send', label: 'Send', agent: 'inbox', start: 84, end: 100 },
      ],
      now: 76,
    },
  },
  {
    id: 'errors',
    title: 'Search errors are climbing',
    value: '6.8%',
    facts: [{ icon: 'alert', label: '29 failed runs' }, { icon: 'time', label: '14 min' }],
    agent: { id: 'refunds', name: 'Search agent', color: 'blue' },
    view: {
      type: 'trend',
      points: [0.9, 1.2, 0.8, 1, 1.4, 1.1, 0.9, 1.3, 1, 0.8, 1.1, 0.9, 1.2, 1.1, 2, 3.4, 3.1, 4.6, 5.9, 5.6, 6.4, 6.8],
      change: { at: 13, label: 'New index' },
      measure: 'Error rate',
      format: v => `${v}%`,
      times: Array.from({ length: 22 }, (_, i) => clock(9 + Math.floor((i * 2 + 10) / 60), (i * 2 + 10) % 60)),
    },
  },
  {
    id: 'limits',
    title: 'Run limits',
    value: '94%',
    facts: [{ icon: 'runs', label: 'Run 207' }],
    agent: { id: 'coder', name: 'Coding agent', color: 'pink', working: true },
    view: {
      type: 'limits',
      limits: [
        { label: 'Tokens', used: 268000, max: 400000, format: thousand },
        { label: 'Tool calls', used: 47, max: 50 },
        { label: 'Retries', used: 4, max: 5 },
        { label: 'Cost', used: 1.8, max: 4, format: euro },
        { label: 'Minutes', used: 21, max: 45 },
        { label: 'Subagents', used: 2, max: 6 },
      ],
    },
  },
  {
    id: 'crew',
    title: 'Travel guide',
    value: '1/3',
    facts: [{ icon: 'agents', label: '3 subagents' }, { icon: 'time', label: '5 min' }],
    agent: { id: 'research', name: 'Guide agent', color: 'purple', working: true },
    view: {
      type: 'crew',
      lead: { id: 'research', name: 'Guide agent', color: 'purple' },
      agents: [
        { id: 'inbox', name: 'Scout', task: 'Read 18 city guides', state: 'done', color: 'blue', details: [{ label: 'Tool calls', value: '22' }, { label: 'Tokens', value: '51K' }] },
        { id: 'billing', name: 'Mapper', task: 'Plot the walking routes', state: 'working', time: '2:06', color: 'orange', details: [{ label: 'Tool calls', value: '9' }, { label: 'Tokens', value: '17K' }] },
        { id: 'atlas', name: 'Writer', task: 'Write up three days', state: 'queued', color: 'teal', details: [{ label: 'Waits for', value: 'Mapper' }] },
      ],
    },
  },
  {
    id: 'context',
    title: 'Context window',
    value: '64%',
    facts: [{ icon: 'tokens', label: '128K of 200K tokens' }],
    agent: { id: 'coder', name: 'Coding agent', color: 'pink', working: true },
    view: {
      type: 'blocks',
      parts: [{ label: 'System', share: 9, color: 'purple' }, { label: 'Files', share: 34, color: 'blue' }, { label: 'Chat', share: 21, color: 'orange' }],
    },
  },
  {
    id: 'health',
    title: 'Agent health',
    value: '98.6%',
    facts: [{ icon: 'runs', label: '1,482 runs' }],
    time: 'Last 18 h',
    view: {
      type: 'health',
      agents: [
        { id: 'refunds', name: 'Search agent', color: 'blue', slots: slots({ 9: 0.25 }), value: '99.7%' },
        { id: 'billing', name: 'Billing agent', color: 'teal', slots: slots({ 24: 0.3, 25: 0.85, 26: 0.65, 27: 0.25 }), value: '96.2%' },
        { id: 'coder', name: 'Coding agent', color: 'pink', slots: slots({ 15: 0.25 }), value: '99.4%' },
      ],
      times: Array.from({ length: 36 }, (_, i) => clock(20 + Math.floor(i / 2), (i % 2) * 30)),
    },
  },
  {
    id: 'spend',
    title: 'Model spend',
    value: '€38.30',
    facts: [{ icon: 'tokens', label: '5.4M tokens' }],
    time: 'Last 14 days',
    view: {
      type: 'columns',
      series: [{ label: 'Coding', color: 'blue' }, { label: 'Search', color: 'pink' }, { label: 'Mail', color: 'amber' }],
      columns: DAYS.map((label, i) => ({ label, values: SPEND[i]! })),
      format: euro,
    },
  },
]
</script>

<template>
  <AgentObservabilityStack :signals="signals" label="What the agents are doing" />
</template>

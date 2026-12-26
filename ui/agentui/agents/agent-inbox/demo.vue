<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentInbox, { type AgentTask } from './AgentInbox.vue'

const sec = 1000

const migrateSteps = [
  { label: 'Read schema and 14 migrations', time: '6m ago' },
  { label: 'Wrote migration 0042_split_users', time: '4m ago' },
  { label: 'Dry run on staging – no errors', time: '2m ago' },
  { label: 'Wants to run it on production', time: '1m ago' },
]

function initial(t0: number): AgentTask[] {
  return [
    {
      id: 'migrate',
      title: 'Migrate users table',
      description: 'Split users into accounts and profiles on Postgres 17. The dry run on staging passed.',
      agent: 'Opus 5.5',
      status: 'waiting',
      startedAt: t0 - 372.2 * sec,
      sources: 9,
      tools: 14,
      steps: migrateSteps,
    },
    {
      id: 'crm',
      title: 'Clean up CRM contacts',
      description: 'Matched 1,312 likely duplicates, then the merge hit the API rate limit.',
      agent: 'Haiku 5.5',
      status: 'failed',
      sources: 2,
      tools: 6,
      steps: [
        { label: 'Loaded 18,240 contacts', time: '9m ago' },
        { label: 'Matched 1,312 likely duplicates', time: '8m ago' },
        { label: 'Merge stopped – API rate limit (429)', time: '7m ago' },
      ],
    },
    {
      id: 'review',
      title: 'Review PR #482',
      description: 'Billing webhooks: reading the diff and the test run, writing comments.',
      agent: 'Sonnet 5.5',
      status: 'running',
      startedAt: t0 - 220.2 * sec,
      sources: 12,
      tools: 21,
      steps: [
        { label: 'Read 12 changed files', time: '2m ago' },
        { label: 'Ran the test suite – 214 passed', time: '1m ago' },
        { label: 'Writing review comments', time: 'now' },
      ],
    },
    {
      id: 'notes',
      title: 'Release notes v2.4',
      description: 'Grouping 23 merged pull requests into features and fixes.',
      agent: 'Sonnet 5.5',
      status: 'running',
      startedAt: t0 - 78.2 * sec,
      sources: 23,
      tools: 5,
      steps: [
        { label: 'Collected 23 merged pull requests', time: '1m ago' },
        { label: 'Drafting the highlights', time: 'now' },
      ],
    },
    {
      id: 'digest',
      title: 'Weekly metrics digest',
      description: 'Pulled numbers from three dashboards and posted the summary to #metrics.',
      agent: 'Haiku 5.5',
      status: 'done',
      elapsed: 252 * sec,
      sources: 3,
      tools: 8,
      steps: [
        { label: 'Pulled numbers from 3 dashboards', time: '22m ago' },
        { label: 'Posted to #metrics', time: '18m ago' },
      ],
    },
  ]
}

const run = ref(0)
const tasks = ref<AgentTask[]>(initial(Date.now()))
const open = ref<string | null>(null)

function update(id: string, patch: Partial<AgentTask>) {
  tasks.value = tasks.value.map(t => (t.id === id ? { ...t, ...patch } : t))
}

// One loop: unfold the waiting task, approve it, let it run, finish, start over
let timers: ReturnType<typeof setTimeout>[] = []
function cycle() {
  timers.forEach(clearTimeout)
  run.value++
  tasks.value = initial(Date.now())
  open.value = null
  const at = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))
  at(700, () => (open.value = 'migrate'))
  at(3350, () => update('migrate', {
    status: 'running',
    startedAt: Date.now() - 359.5 * sec,
    steps: [...migrateSteps, { label: 'Approved by you – running on production', time: 'now' }],
  }))
  at(4700, () => (open.value = null))
  at(7600, () => update('migrate', {
    status: 'done',
    elapsed: 408 * sec,
    tools: 17,
    steps: [...migrateSteps, { label: 'Approved by you – running on production', time: 'now' }, { label: 'Migrated 48,210 rows', time: 'now' }],
  }))
  at(11700, cycle)
}
onMounted(cycle)
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <!-- On desktop the original centres a 560px box in the stage and lets the board run past it.
       Where the stage is narrower the box borrows its side padding, so the board keeps three columns. -->
  <div class="mx-auto w-full max-w-[718px] min-[861px]:mt-6 min-[861px]:w-[min(718px,calc(100%_+_144px))] min-[861px]:mx-[calc((100%_-_min(718px,calc(100%_+_144px)))/2)]">
    <AgentInbox :key="run" v-model:open="open" class="ainb-demo-in" :tasks="tasks" @open="() => {}" />
  </div>
</template>

<style>
.ainb-demo-in {
  animation: ainb-demo-in 0.32s ease;
}
@keyframes ainb-demo-in {
  from { opacity: 0.4; }
}
</style>

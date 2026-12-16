<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AgentCrew from './AgentCrew.vue'
import type { CrewAgent, CrewHandoff, CrewProject, CrewSteerAction, CrewStatus } from './crew'

const LINEAR = { name: 'Linear', icon: 'i-simple-icons-linear', color: '#5e6ad2' }
const GITHUB = { name: 'GitHub', icon: 'i-simple-icons-github' }
const NOTION = { name: 'Notion', icon: 'i-simple-icons-notion' }
const VERCEL = { name: 'Vercel', icon: 'i-simple-icons-vercel' }

const WAITING = 'Waiting for work'

function checkoutCrew(): CrewAgent {
  return {
    id: 'lead',
    name: 'Lead',
    model: 'Claude Opus',
    status: 'active',
    activity: 'Planning the fix',
    task: 'Fix the crash when a customer checks out an empty cart',
    context: 0.18,
    contextLimit: 200_000,
    cost: 0.52,
    tools: [LINEAR, GITHUB],
    children: [
      {
        id: 'research',
        name: 'Researcher',
        model: 'Claude Sonnet',
        status: 'idle',
        activity: WAITING,
        task: 'Find where the checkout crash starts',
        context: 0.04,
        contextLimit: 200_000,
        cost: 0.21,
        tools: [LINEAR, NOTION],
        children: [{ id: 'web', name: 'Web search', status: 'idle', activity: 'Idle', context: 0.02, contextLimit: 64_000 }],
      },
      {
        id: 'coder',
        name: 'Coder',
        model: 'Claude Sonnet',
        status: 'idle',
        activity: WAITING,
        task: 'Patch cart.ts so empty carts never reach total()',
        context: 0.06,
        contextLimit: 200_000,
        cost: 0.04,
        tools: [GITHUB, VERCEL],
        children: [
          { id: 'lint', name: 'Linter', status: 'idle', activity: 'Idle', context: 0.03, contextLimit: 32_000 },
          { id: 'tests', name: 'Test runner', status: 'idle', activity: 'Idle', context: 0.05, contextLimit: 64_000 },
        ],
      },
      {
        id: 'review',
        name: 'Reviewer',
        model: 'Claude Opus',
        status: 'idle',
        activity: WAITING,
        context: 0.03,
        contextLimit: 200_000,
        tools: [GITHUB],
        children: [{ id: 'docs', name: 'Docs writer', status: 'idle', activity: 'Idle', context: 0.05, contextLimit: 128_000 }],
      },
    ],
  }
}

function onboardingCrew(): CrewAgent {
  return {
    id: 'lead-ob',
    name: 'Lead',
    model: 'Claude Opus',
    status: 'waiting',
    activity: 'Wants sign-off on the copy',
    context: 0.44,
    contextLimit: 200_000,
    tools: [NOTION],
    children: [
      { id: 'writer', name: 'Writer', model: 'Claude Sonnet', status: 'done', activity: 'Drafted 5 emails', context: 0.36, contextLimit: 200_000, tools: [NOTION] },
      { id: 'designer', name: 'Designer', model: 'Claude Sonnet', status: 'active', activity: 'Laying out the welcome email', context: 0.61, contextLimit: 200_000 },
    ],
  }
}

const projectId = ref('checkout')
const crews = ref<Record<string, CrewAgent>>({ checkout: checkoutCrew(), onboarding: onboardingCrew() })
const root = computed(() => crews.value[projectId.value]!)
const handoffs = ref<CrewHandoff[]>([])

function walk(a: CrewAgent, fn: (a: CrewAgent) => void) {
  fn(a)
  a.children?.forEach(c => walk(c, fn))
}
function patch(changes: Record<string, Partial<CrewAgent>>) {
  const next: CrewAgent = JSON.parse(JSON.stringify(crews.value.checkout))
  walk(next, a => (changes[a.id] ? Object.assign(a, changes[a.id]) : undefined))
  crews.value = { ...crews.value, checkout: next }
}

const projects = computed<CrewProject[]>(() => ['checkout', 'onboarding'].map((id) => {
  let working = 0
  let needsYou = 0
  walk(crews.value[id]!, (a) => {
    if (a.status === 'active') working++
    if (a.status === 'waiting') needsYou++
  })
  return { id, name: id === 'checkout' ? 'Fix the checkout crash' : 'Onboarding emails', working, needsYou }
}))

// One handoff after another; who works changes as the light leaves
let n = 0
function hand(from: string, to: string, label: string, changes: Record<string, Partial<CrewAgent>>) {
  handoffs.value = [...handoffs.value, { id: `h${++n}`, from, to, label }]
  patch(changes)
}
const story: [at: number, fn: () => void][] = [
  [1000, () => hand('lead', 'research', 'Find where empty carts crash', {
    lead: { activity: 'Delegating', context: 0.22 },
    research: { status: 'active', activity: 'Reading the bug report', context: 0.16, last: { from: 'Lead', text: 'Find where empty carts crash' } },
  })],
  [2600, () => hand('research', 'web', 'Search the docs', {
    research: { activity: 'Tracing cart.ts', context: 0.31 },
    web: { status: 'active', activity: 'Searching docs', context: 0.22 },
  })],
  [4400, () => hand('web', 'research', '3 matching reports', {
    research: { activity: 'Comparing reports', context: 0.44, last: { from: 'Web search', text: '3 matching reports' } },
    web: { status: 'done', activity: 'Found 3 matches', context: 0.41 },
  })],
  [6000, () => hand('research', 'lead', 'Root cause: cart.ts:142', {
    lead: { activity: 'Assigning the patch', context: 0.29, last: { from: 'Researcher', text: 'Root cause: cart.ts:142' } },
    research: { status: 'done', activity: 'Found the cause', context: 0.52 },
  })],
  [7400, () => hand('lead', 'coder', 'Guard empty carts, add tests', {
    lead: { activity: 'Watching the patch' },
    coder: { status: 'active', activity: 'Editing cart.ts', context: 0.38, last: { from: 'Lead', text: 'Guard empty carts, add tests' } },
  })],
  [9000, () => hand('coder', 'lint', 'Lint 3 files', {
    coder: { activity: 'Writing 2 tests', context: 0.56 },
    lint: { status: 'active', activity: 'Linting 3 files', context: 0.4 },
  })],
  [10400, () => hand('lint', 'coder', 'All clean', {
    coder: { last: { from: 'Linter', text: 'All clean' } },
    lint: { status: 'done', activity: 'All clean', context: 0.47 },
  })],
  [11000, () => hand('coder', 'tests', 'Run the cart tests', {
    coder: { activity: 'Waiting on tests', context: 0.68 },
    tests: { status: 'active', activity: '182/214 passing', context: 0.58 },
  })],
  [12600, () => patch({ tests: { activity: '214/214 passing', context: 0.73 } })],
  [13200, () => hand('tests', 'coder', '214/214 pass', {
    coder: { activity: 'Opening PR #482', context: 0.83, last: { from: 'Test runner', text: '214/214 pass' } },
    tests: { status: 'done', activity: 'All 214 pass' },
  })],
  [14800, () => hand('coder', 'review', 'Review PR #482', {
    coder: { status: 'done', activity: 'Opened PR #482', context: 0.86 },
    review: { status: 'active', activity: 'Reading the diff', context: 0.34, last: { from: 'Coder', text: 'Review PR #482' } },
  })],
  [16600, () => hand('review', 'docs', 'Write the release note', {
    review: { activity: 'Checking the tests', context: 0.47 },
    docs: { status: 'active', activity: 'Writing the release note', context: 0.28 },
  })],
  [18400, () => hand('docs', 'review', 'Release note ready', {
    review: { last: { from: 'Docs writer', text: 'Release note ready' } },
    docs: { status: 'done', activity: 'Note written', context: 0.35 },
  })],
  [19400, () => hand('review', 'lead', 'Approved – ready to merge', {
    lead: { status: 'waiting', activity: 'Merge PR #482?', context: 0.33, last: { from: 'Reviewer', text: 'Approved – ready to merge' } },
    review: { status: 'done', activity: 'Approved PR #482', context: 0.52 },
  })],
  [24600, () => (crews.value = { ...crews.value, checkout: checkoutCrew() })],
]
const LOOP = 25000

const pending: ReturnType<typeof setTimeout>[] = []
function play(offset: number) {
  pending.length = 0
  for (const [at, fn] of story) pending.push(setTimeout(() => projectId.value === 'checkout' && fn(), offset + at))
  pending.push(setTimeout(() => play(0), offset + LOOP))
}
onMounted(() => play(0))
onBeforeUnmount(() => pending.forEach(clearTimeout))

const steerStatus: Partial<Record<CrewSteerAction, CrewStatus>> = { pause: 'paused', stop: 'idle', resume: 'active', approve: 'active', decline: 'idle', retry: 'active' }
function onSteer(agent: CrewAgent, action: CrewSteerAction) {
  const status = steerStatus[action]
  if (status && projectId.value === 'checkout') patch({ [agent.id]: { status } })
}
</script>

<template>
  <div class="mx-auto max-w-[760px]">
    <AgentCrew
      v-model:project="projectId"
      :root="root"
      :handoffs="handoffs"
      :projects="projects"
      title="Fix the checkout crash"
      :on-steer="onSteer"
    />
  </div>
</template>

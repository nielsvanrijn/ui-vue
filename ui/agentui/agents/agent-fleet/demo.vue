<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentFleet from './AgentFleet.vue'
import type { FleetAgent, FleetResolveAction } from './fleet'

const CLAUDE = 'i-logos-claude-icon'
const OPENAI = 'i-simple-icons-openai'
const GEMINI = 'i-simple-icons-googlegemini'
const SLACK = 'i-logos-slack-icon'
const NOTION = 'i-simple-icons-notion'
const GITHUB = 'i-simple-icons-github'
const HUBSPOT = 'i-simple-icons-hubspot'
const FIGMA = 'i-logos-figma'
const STRIPE = 'i-selfhst-stripe'

// Fixed start so the server render and the first client render match
const T0 = Date.UTC(2026, 11, 15, 9, 0, 0)

// Spend per second of the running agents
const RATE: Record<string, number> = { launch: 0.0065, coder: 0.03, tester: 0.0065, support: 0.0068, billing: 0.0175, bugs: 0.0125, release: 0.0061 }

const done = (title: string, took: string, tool?: string) => ({ title, took, tool })

function build(base: number): FleetAgent[] {
  const ago = (m: number) => base - m * 60_000
  return [
    {
      id: 'launch', name: 'Launch lead', model: 'Opus 5.5', avatar: CLAUDE, tools: [SLACK, NOTION, GITHUB],
      task: 'Launch the new pricing page by Friday', status: 'running', cost: 0.36, started: ago(14),
      children: [
        {
          id: 'research', name: 'Researcher', model: 'Sonnet 5.5', avatar: CLAUDE, tools: [NOTION, HUBSPOT],
          task: 'Compare the pricing of five competitors', status: 'done', cost: 0.31, started: ago(13), ended: ago(6),
          steps: [done('Search competitor pricing pages', '1m 12s', 'i-lucide-search'), done('Read five pricing pages', '3m 40s'), done('Build the comparison table', '1m 05s', NOTION), done('Summarise for the lead', '58s')],
        },
        {
          id: 'writer', name: 'Writer', model: 'Sonnet 5.5', avatar: CLAUDE, tools: [NOTION, FIGMA],
          task: 'Write the copy for the three plans', status: 'waiting', cost: 0.18, started: ago(12),
          ask: 'Call the middle plan "Team" or "Growth"? Both fit the research.',
          steps: [done('Draft headlines', '2m 10s'), { title: 'Pick a name for the middle plan', status: 'waiting' }, { title: 'Write plan descriptions', status: 'queued' }],
        },
        {
          id: 'coder', name: 'Coder', model: 'GPT-6 Sol', avatar: OPENAI, tools: [GITHUB, STRIPE, FIGMA],
          task: 'Build the page and wire up checkout', status: 'running', cost: 0.7, started: ago(11),
          steps: [done('Scaffold the page', '2m 30s', GITHUB), done('Plan cards from Figma', '4m 02s', FIGMA), { title: 'Wire up checkout', status: 'running', tool: STRIPE }, { title: 'Open a pull request', status: 'queued' }],
          children: [
            {
              id: 'tester', name: 'Tester', model: 'GPT-6 Mini', avatar: OPENAI, tools: [GITHUB, STRIPE],
              task: 'Run the checkout tests', status: 'running', cost: 0.07, started: ago(3),
              steps: [done('Install dependencies', '41s'), done('Run unit tests', '1m 20s'), { title: 'Run checkout e2e', status: 'running' }],
            },
          ],
        },
      ],
    },
    {
      id: 'support', name: 'Support lead', model: 'Sonnet 5.5', avatar: CLAUDE, tools: [HUBSPOT, SLACK],
      task: 'Answer the 48 open tickets in the queue', status: 'running', cost: 0.11, started: ago(26),
      children: [
        { id: 'triage', name: 'Triage', model: 'Gemini 3.8 Flash', avatar: GEMINI, tools: [HUBSPOT], task: 'Sort the tickets by product and urgency', status: 'done', cost: 0.04, started: ago(25), ended: ago(20), steps: [done('Read 48 tickets', '3m 10s'), done('Tag by product', '1m 02s'), done('Rank by urgency', '48s')] },
        { id: 'billing', name: 'Billing', model: 'Sonnet 5.5', avatar: CLAUDE, tools: [STRIPE, HUBSPOT], task: 'Reply to 19 questions about invoices', status: 'running', cost: 0.39, started: ago(20), steps: [done('Look up 19 invoices', '6m 30s', STRIPE), done('Draft replies', '8m 12s'), { title: 'Send replies', status: 'running', tool: HUBSPOT }, { title: 'Close the tickets', status: 'queued' }] },
        { id: 'bugs', name: 'Bug reports', model: 'GPT-6 Mini', avatar: OPENAI, tools: [GITHUB, HUBSPOT], task: 'Reproduce and file 11 bug reports', status: 'running', cost: 0.22, started: ago(18), steps: [done('Reproduce 11 bugs', '9m 40s'), { title: 'File the issues', status: 'running', tool: GITHUB }, { title: 'Link the tickets', status: 'queued' }] },
        { id: 'escalate', name: 'Escalation', model: 'Sonnet 5.5', avatar: CLAUDE, tools: [SLACK], task: 'Hand upset customers to a human', status: 'queued', cost: 0, steps: [{ title: 'Wait for triage', status: 'queued' }] },
      ],
    },
    {
      id: 'release', name: 'Release manager', model: 'GPT-6 Sol', avatar: OPENAI, tools: [GITHUB, SLACK],
      task: 'Ship version 2.4 to the App Store', status: 'running', cost: 0.27, started: ago(38),
      children: [
        { id: 'changelog', name: 'Changelog', model: 'Sonnet 5.5', avatar: CLAUDE, tools: [GITHUB, NOTION], task: 'Write the release notes from 42 commits', status: 'done', cost: 0.09, started: ago(30), ended: ago(26), steps: [done('Read 42 commits', '1m 30s', GITHUB), done('Group the changes', '1m 10s'), done('Write the notes', '1m 20s', NOTION)] },
        { id: 'ios', name: 'iOS build', model: 'GPT-6 Mini', avatar: OPENAI, tools: [GITHUB], task: 'Sign and upload the iOS build', status: 'failed', cost: 0.06, started: ago(24), ended: ago(21), error: 'App Store Connect rejected the upload: missing privacy manifest.', steps: [done('Sign the build', '1m 40s'), { title: 'Upload to App Store Connect', status: 'failed' }] },
        { id: 'shots', name: 'Screenshots', model: 'Gemini 3.8 Flash', avatar: GEMINI, tools: [FIGMA], task: 'Render the store screenshots in 8 languages', status: 'done', cost: 0.15, started: ago(36), ended: ago(28), steps: [done('Export frames', '2m 10s', FIGMA), done('Translate captions', '3m 30s'), done('Render 8 sets', '2m 20s')] },
      ],
    },
    {
      id: 'market', name: 'Market analyst', model: 'Gemini 3.8 Pro', avatar: GEMINI, tools: [NOTION, SLACK],
      task: 'Write the weekly competitor report', status: 'done', cost: 0.21, started: ago(60), ended: ago(18),
      children: [
        { id: 'scraper', name: 'Scraper', model: 'Gemini 3.8 Flash', avatar: GEMINI, tools: [NOTION], task: 'Read the changelogs of 12 competitors', status: 'done', cost: 0.08, started: ago(59), ended: ago(45), steps: [done('Fetch 12 changelogs', '6m 10s'), done('Extract the changes', '7m 50s', NOTION)] },
        { id: 'analyst', name: 'Analyst', model: 'Sonnet 5.5', avatar: CLAUDE, tools: [HUBSPOT, NOTION], task: 'Summarize 300 new reviews on G2', status: 'done', cost: 0.34, started: ago(52), ended: ago(29), steps: [done('Collect 300 reviews', '8m 20s'), done('Cluster by theme', '9m 05s'), done('Write the summary', '5m 35s', NOTION)] },
        { id: 'editor', name: 'Editor', model: 'Opus 5.5', avatar: CLAUDE, tools: [NOTION, SLACK], task: 'Turn the notes into a two-page brief', status: 'done', cost: 0.19, started: ago(29), ended: ago(18), steps: [done('Write the brief', '8m 40s', NOTION), done('Post it to the team', '2m 20s', SLACK)] },
      ],
    },
  ]
}

const agents = ref<FleetAgent[]>(build(T0))
const now = ref(T0)
const open = ref<string | null>('launch')
let timer: ReturnType<typeof setInterval> | undefined
let cycle: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  // Rebase the sample on the real clock, then let costs climb and walk through the agents
  const base = Date.now()
  agents.value = build(base)
  now.value = base
  timer = setInterval(() => {
    now.value = Date.now()
    const bump = (a: FleetAgent): FleetAgent => ({
      ...a,
      cost: a.status === 'running' ? (a.cost ?? 0) + (RATE[a.id] ?? 0.005) / 5 : a.cost,
      children: a.children?.map(bump),
    })
    agents.value = agents.value.map(bump)
  }, 200)
  cycle = setInterval(() => {
    const i = agents.value.findIndex(a => a.id === open.value)
    open.value = agents.value[(i + 1) % agents.value.length]!.id
  }, 4200)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  clearInterval(cycle)
})

// A click takes over from the tour
function pick(id: string | null) {
  clearInterval(cycle)
  open.value = id
}

function update(id: string, patch: Partial<FleetAgent>) {
  const walk = (list: FleetAgent[]): FleetAgent[] => list.map(a => (a.id === id ? { ...a, ...patch } : { ...a, children: a.children && walk(a.children) }))
  agents.value = walk(agents.value)
}

function resolve(agent: FleetAgent, action: FleetResolveAction) {
  if (action === 'approve') update(agent.id, { status: 'running', steps: agent.steps?.map(s => (s.status === 'waiting' ? { ...s, status: undefined, took: '1m 02s' } : s.status === 'queued' ? { ...s, status: 'running' } : s)) })
  if (action === 'reject') update(agent.id, { status: 'stopped' })
  if (action === 'retry') update(agent.id, { status: 'running', ended: undefined, started: Date.now() })
  if (action === 'dismiss') update(agent.id, { status: 'stopped' })
}
</script>

<template>
  <div class="mx-auto max-w-[616px]">
    <AgentFleet :open="open" title="Fleet" :agents="agents" :now="now" @update:open="pick" @resolve="resolve">
      <template #avatar="{ agent }">
        <UIcon :name="agent.avatar ?? 'i-lucide-bot'" class="size-[13px]" :class="agent.avatar === GEMINI && 'fleet-gemini'" />
      </template>
      <template #tool="{ tool }">
        <UIcon :name="tool" class="size-2.5" :class="tool === HUBSPOT && 'text-[#ff7a59]'" />
      </template>
    </AgentFleet>
  </div>
</template>

<style>
.fleet-gemini { background: linear-gradient(to top right, #1c7dff, #1c69ff 52%, #b04dff); }
</style>

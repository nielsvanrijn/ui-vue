<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AgentMonitor, { type AgentGlyph, type AgentRunState, type AgentRunStep } from './AgentMonitor.vue'

const linear = { name: 'i-simple-icons-linear', color: '#5e6ad2' }
const drive = { name: 'i-simple-icons-googledrive', color: '#1fa463' }

interface Beat {
  step: Omit<AgentRunStep, 'state'>
  doing: string
  took: number
  /** Fails with this message the first time */
  fails?: string
  /** Shown as a fresh step when the failed one is retried */
  retry?: Omit<AgentRunStep, 'state'>
}
interface Scenario {
  agent: { name: string, role: string, mark: AgentGlyph }
  /** USD per second while working */
  rate: number
  /** Ask before this step */
  askAt?: string
  ask?: { title: string, command: string, icon: AgentGlyph }
  outcome: { note: string }
  beats: Beat[]
}

const SCENARIOS: Scenario[] = [
  {
    agent: { name: 'Claude Opus 5.5', role: 'Release agent · web-app v3.2', mark: 'i-logos-claude-icon' },
    rate: 0.006,
    askAt: 'publish',
    ask: { title: 'Ready to ship', command: 'gh release create v3.2.0 --latest', icon: 'i-simple-icons-github' },
    outcome: { note: 'v3.2.0 is live · 14 changes' },
    beats: [
      { step: { id: 'issues', label: 'Collected 14 issues', icon: linear, tool: 'Linear', detail: 'Pulled every issue closed in the v3.2 cycle.', output: 'cycle:"v3.2" state:done' }, doing: 'Collecting the v3.2 issues', took: 1700 },
      { step: { id: 'commits', label: 'Compared 38 commits', icon: 'i-simple-icons-github', tool: 'GitHub', detail: 'Compared the release branch with main.', output: 'git log v3.1…main' }, doing: 'Comparing v3.1…main', took: 2300 },
      { step: { id: 'notes', label: 'Drafted the release notes', icon: 'i-simple-icons-notion', tool: 'Notion', detail: 'Wrote the notes in the Releases database.', output: 'notion.so/releases/v3-2' }, doing: 'Drafting the release notes', took: 2800 },
      { step: { id: 'preview', label: 'Built the preview in 41s', kind: 'run', tool: 'Terminal', detail: 'Built and deployed a preview of the web app.', output: 'pnpm build && vercel deploy' }, doing: 'Building the preview', took: 2600 },
      { step: { id: 'publish', label: 'Published v3.2.0', icon: 'i-simple-icons-github', tool: 'GitHub', detail: 'Created the release and marked it latest.', output: 'gh release create v3.2.0 --latest' }, doing: 'Publishing v3.2.0', took: 1600 },
      { step: { id: 'announce', label: 'Announced in #releases', icon: 'i-logos-slack-icon', tool: 'Slack', detail: 'Posted the notes to the team channel.', output: '#releases' }, doing: 'Announcing in #releases', took: 1300 },
    ],
  },
  {
    agent: { name: 'GPT-5', role: 'Support agent · ticket #4821', mark: 'i-simple-icons-openai' },
    rate: 0.0037,
    outcome: { note: 'Refund sent · ticket closed' },
    beats: [
      { step: { id: 'thread', label: 'Read the customer thread', icon: 'i-logos-slack-icon', tool: 'Slack', detail: 'Read the whole support thread.', output: '#support › SUP-4821' }, doing: 'Reading the customer thread', took: 2000 },
      { step: { id: 'policy', label: 'Found the refund policy', icon: 'i-simple-icons-notion', tool: 'Notion', detail: 'Looked up the refund rules.', output: 'notion.so/policies/refunds' }, doing: 'Looking up the refund policy', took: 2100 },
      {
        step: { id: 'orders', label: 'Orders sheet was locked', icon: drive, tool: 'Google Drive', detail: 'The sheet was open for editing elsewhere.', output: 'Orders 2026.xlsx' },
        doing: 'Checking the orders sheet',
        took: 2000,
        fails: 'The orders sheet is locked',
        retry: { id: 'orders-2', label: 'Matched order #20931', icon: drive, tool: 'Google Drive', detail: 'Found the order the customer wrote about.', output: 'Orders 2026.xlsx › #20931' },
      },
      { step: { id: 'reply', label: 'Wrote the reply', kind: 'edit', tool: 'Editor', detail: 'Drafted the answer with the refund details.', output: 'reply.md' }, doing: 'Writing the reply', took: 2700 },
      { step: { id: 'close', label: 'Closed SUP-4821', icon: linear, tool: 'Linear', detail: 'Marked the ticket done.', output: 'SUP-4821 → Done' }, doing: 'Closing SUP-4821', took: 1200 },
    ],
  },
]

const ASK_FOR = 6500
const RETRY_AFTER = 4200
const HOLD_FINISHED = 5200
const HOLD_IDLE = 2600

const which = ref(0)
const scenario = computed(() => SCENARIOS[which.value]!)
const state = ref<AgentRunState>('idle')
const steps = ref<AgentRunStep[]>([])
const since = ref<number>()
const until = ref<number>()
const pausedFor = ref(0)
const cost = ref<number>()
const error = ref<string>()

let plan: Beat[] = []
let timer: ReturnType<typeof setTimeout> | undefined
let costTimer: ReturnType<typeof setInterval> | undefined
let index = 0
let left = 0
let stepStarted = 0
let pausedAt = 0
let asked = false
let failedOnce = false

function set(i: number, change: Partial<AgentRunStep>) {
  steps.value = steps.value.map((s, k) => (k === i ? { ...s, ...change } : s))
}

function startStep(i: number) {
  index = i
  const b = plan[i]
  if (!b) {
    state.value = 'finished'
    until.value = Date.now()
    timer = setTimeout(goIdle, HOLD_FINISHED)
    return
  }
  if (b.step.id === scenario.value.askAt && !asked) {
    state.value = 'waiting'
    timer = setTimeout(allow, ASK_FOR)
    return
  }
  stepStarted = Date.now()
  set(i, { state: 'running', since: stepStarted, label: b.doing })
  left = b.took
  schedule()
}
function schedule() {
  clearTimeout(timer)
  timer = setTimeout(() => {
    const b = plan[index]!
    if (b.fails && !failedOnce) {
      failedOnce = true
      set(index, { state: 'failed', took: b.took, label: b.step.label })
      error.value = b.fails
      state.value = 'failed'
      timer = setTimeout(retry, RETRY_AFTER)
      return
    }
    set(index, { state: 'done', took: b.took, label: b.step.label })
    startStep(index + 1)
  }, left)
}

function allow() {
  clearTimeout(timer)
  asked = true
  state.value = 'running'
  startStep(index)
}
function decline() {
  clearTimeout(timer)
  state.value = 'cancelled'
  until.value = Date.now()
  timer = setTimeout(goIdle, HOLD_FINISHED)
}
function pause() {
  clearTimeout(timer)
  left = Math.max(0, left - (Date.now() - stepStarted))
  pausedAt = Date.now()
  state.value = 'paused'
}
function resume() {
  const gap = Date.now() - pausedAt
  pausedFor.value += gap
  const running = steps.value[index]
  if (running?.since) set(index, { since: running.since + gap })
  stepStarted = Date.now()
  state.value = 'running'
  schedule()
}
// The failed step stays in the list; a fresh one takes its place in the plan
function retry() {
  clearTimeout(timer)
  const b = plan[index]
  if (!b?.retry) return start()
  const fresh: Beat = { step: b.retry, doing: b.doing, took: 2100 }
  plan = [...plan.slice(0, index + 1), fresh, ...plan.slice(index + 1)]
  const list = [...steps.value]
  list.splice(index + 1, 0, { ...fresh.step, label: fresh.doing, state: 'queued' })
  steps.value = list
  error.value = undefined
  state.value = 'running'
  startStep(index + 1)
}

function goIdle() {
  clearTimeout(timer)
  state.value = 'idle'
  steps.value = []
  since.value = undefined
  until.value = undefined
  cost.value = undefined
  timer = setTimeout(() => {
    which.value = (which.value + 1) % SCENARIOS.length
    start()
  }, HOLD_IDLE)
}

function start() {
  clearTimeout(timer)
  asked = false
  failedOnce = false
  plan = [...scenario.value.beats]
  steps.value = plan.map(b => ({ ...b.step, label: b.doing, state: 'queued' }))
  since.value = Date.now()
  until.value = undefined
  pausedFor.value = 0
  cost.value = 0
  state.value = 'running'
  startStep(0)
}

const host = ref<HTMLElement>()
let seen: IntersectionObserver | undefined

onMounted(() => {
  // Begin a moment after the card comes into view
  seen = new IntersectionObserver((entries) => {
    if (!entries.some(e => e.isIntersecting)) return
    seen?.disconnect()
    timer = setTimeout(start, 600)
  })
  if (host.value) seen.observe(host.value)
  costTimer = setInterval(() => {
    if (cost.value == null) return
    if (state.value === 'running') cost.value += scenario.value.rate / 10
    else if (state.value === 'waiting') cost.value += 0.00008
  }, 100)
})
onBeforeUnmount(() => {
  seen?.disconnect()
  clearTimeout(timer)
  clearInterval(costTimer)
})
</script>

<template>
  <div ref="host" class="grid justify-items-center">
    <!-- The live demo shows it a bit narrower than its 372px maximum -->
    <div class="grid w-full max-w-[340px] justify-items-center">
      <AgentMonitor
        :state="state"
        :agent="scenario.agent"
        :steps="steps"
        :since="since"
        :until="until"
        :paused-for="pausedFor"
        :cost="cost"
        :ask="scenario.ask"
        :outcome="scenario.outcome"
        :error="error"
        @pause="pause"
        @resume="resume"
        @cancel="decline"
        @allow="allow"
        @decline="decline"
        @retry="retry"
        @open-log="() => {}"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useTicker } from '../../../motion'
import RunInspector, { type RunIcon, type RunSpan } from './RunInspector.vue'

// The whole run, in seconds on its clock; the demo shows it as it grows
interface Plan extends Omit<RunSpan, 'start' | 'end' | 'status' | 'children'> {
  s: number
  e: number
  fails?: boolean
  children?: Plan[]
}

const claude: RunIcon = { icon: 'i-logos-claude-icon' }
const openai = 'i-simple-icons-openai'
const github = 'i-simple-icons-github'
const notion = 'i-simple-icons-notion'
const search: RunIcon = { icon: 'i-lucide-search', color: '#2fb889' }

const ORCHESTRATOR: Plan = {
  id: 'main', name: 'Orchestrator', kind: 'agent', model: 'Opus 5.5', icon: claude, task: 'Launch the new pricing page by Friday', s: 0, e: 82.5,
  children: [
    { id: 'plan', name: 'Plan the launch', kind: 'llm', icon: claude, model: 'Opus 5.5', s: 0.2, e: 7.1, tokensIn: 6200, tokensOut: 900, cost: 0.1, output: 'Three agents: research, copy, build. Ship behind a flag on Thursday.' },
    {
      id: 'research', name: 'Researcher', kind: 'agent', model: 'Sonnet 5.5', icon: claude, task: 'Compare the pricing of five competitors', s: 7.4, e: 37.6,
      children: [
        { id: 'r1', name: 'Search Linear pricing', kind: 'tool', icon: search, tool: 'web_search', args: { query: 'Linear pricing per seat' }, s: 8.2, e: 13.6, result: '4 plans, $8–$14 per seat' },
        { id: 'r2', name: 'Search Notion pricing', kind: 'tool', icon: search, tool: 'web_search', args: { query: 'Notion pricing per seat' }, s: 8.6, e: 15.8, result: '4 plans, $10–$20 per seat' },
        { id: 'r3', name: 'Query plan usage', kind: 'tool', icon: { icon: 'i-lucide-database', color: '#4f8dff' }, tool: 'sql_query', args: { table: 'plan_usage' }, s: 14, e: 17.5, result: '62% of teams sit on the middle plan' },
        { id: 'r4', name: 'Read G2 reviews', kind: 'tool', icon: { icon: 'i-lucide-globe', color: '#4f8dff' }, tool: 'fetch_page', args: { url: 'g2.com/categories/project-management' }, s: 12, e: 25, result: '120 reviews read' },
        { id: 'r5', name: 'Summarize findings', kind: 'llm', icon: { icon: 'i-lucide-sparkles', color: '#4fb0fe' }, model: 'Sonnet 5.5', s: 28, e: 37.3, tokensIn: 9800, tokensOut: 1200, cost: 0.05, output: 'Price the middle plan at $12 a seat; competitors bundle AI into the top plan.' },
      ],
    },
    {
      id: 'writer', name: 'Writer', kind: 'agent', model: 'Sonnet 5.5', icon: claude, task: 'Write the copy for the three plans', s: 9, e: 46.2,
      children: [
        { id: 'w1', name: 'Read brand voice', kind: 'tool', icon: notion, tool: 'notion_read', args: { page: 'Brand voice' }, s: 9.5, e: 13.1 },
        { id: 'w2', name: 'Read pricing frames', kind: 'tool', icon: 'i-logos-figma', tool: 'figma_read', args: { file: 'Pricing v3' }, s: 13.3, e: 18.4 },
        { id: 'w3', name: 'Draft plan copy', kind: 'llm', icon: claude, model: 'Sonnet 5.5', s: 18.6, e: 41.6, tokensIn: 7400, tokensOut: 2100, cost: 0.09, output: 'Headlines, three plan cards and an FAQ of six questions.' },
        { id: 'w4', name: 'Save draft', kind: 'tool', icon: notion, tool: 'notion_write', args: { page: 'Pricing copy' }, s: 42, e: 45.6 },
      ],
    },
    {
      id: 'coder', name: 'Coder', kind: 'agent', model: 'GPT-6 Sol', icon: openai, task: 'Build the page and wire up checkout', s: 11, e: 70,
      children: [
        { id: 'c1', name: 'Create branch', kind: 'tool', icon: github, tool: 'git_branch', args: { name: 'pricing-page' }, s: 11.5, e: 13.6 },
        { id: 'c2', name: 'Write pricing page', kind: 'llm', icon: openai, model: 'GPT-6 Sol', s: 13.8, e: 33.8, tokensIn: 8100, tokensOut: 3900, cost: 0.17, output: 'pages/pricing.vue and three plan components' },
        { id: 'c3', name: 'Create prices', kind: 'tool', icon: 'i-selfhst-stripe', tool: 'stripe_prices', args: { plans: 3 }, s: 34, e: 37 },
        { id: 'c4', name: 'Run checkout tests', kind: 'tool', icon: github, tool: 'run_tests', args: { command: 'pnpm test checkout' }, s: 44, e: 52.4, fails: true, error: '2 of 14 checkout tests fail – coupon codes aren\'t applied to seat prices' },
        { id: 'c5', name: 'Fix coupon handling', kind: 'llm', icon: openai, model: 'GPT-6 Sol', s: 52.8, e: 60.6, tokensIn: 4200, tokensOut: 800, cost: 0.06, output: 'Coupons now apply per seat before tax.' },
        { id: 'c6', name: 'Run checkout tests', kind: 'tool', icon: github, tool: 'run_tests', args: { command: 'pnpm test checkout' }, s: 61, e: 68.1, result: '14 of 14 pass' },
      ],
    },
    { id: 'update', name: 'Update plans', kind: 'llm', icon: claude, model: 'Opus 5.5', s: 73, e: 76.3, tokensIn: 3100, tokensOut: 400, cost: 0.016 },
    { id: 'post', name: 'Post to #launch', kind: 'tool', icon: 'i-logos-slack-icon', tool: 'slack_post', args: { channel: '#launch' }, s: 76.6, e: 81.4 },
  ],
}

const INSPECTOR: Plan = {
  id: 'inspector', name: 'Inspector', kind: 'agent', model: 'Haiku 5.5', icon: claude, task: 'Watches cost, errors and what reaches main', s: 0, e: 82.2,
  children: [
    { id: 'i1', name: 'Check budget', kind: 'tool', icon: { icon: 'i-lucide-shield-check', color: '#a970ff' }, tool: 'budget_check', args: { limit: '$2' }, s: 2, e: 4.4, result: '$0.03 of $2 used' },
    { id: 'i2', name: 'Scan for secrets', kind: 'tool', icon: github, tool: 'secret_scan', args: { branch: 'pricing-page' }, s: 40, e: 42.4, result: 'Nothing found' },
    { id: 'i3', name: 'Review failed tests', kind: 'llm', icon: claude, model: 'Haiku 5.5', s: 53, e: 57.5, tokensIn: 2600, tokensOut: 300, cost: 0.004, output: 'A real bug, not a flaky test – flagged to Coder.' },
    { id: 'i4', name: 'Check PR diff', kind: 'tool', icon: github, tool: 'pr_diff', args: { pr: 482 }, s: 72.4, e: 75.1, result: '+412 −38 in 9 files' },
  ],
}

// The run at second t: what has started, with finished parts closed and costs climbing while they run
function at(p: Plan, t: number): RunSpan | null {
  if (p.s > t) return null
  const done = p.e <= t
  const share = done ? 1 : (t - p.s) / (p.e - p.s)
  const { s, e, fails, children, ...rest } = p
  return {
    ...rest,
    start: s * 1000,
    end: done ? e * 1000 : undefined,
    status: done ? (fails ? 'failed' : 'done') : 'running',
    error: done ? p.error : undefined,
    result: done ? p.result : undefined,
    output: done ? p.output : undefined,
    cost: p.cost != null ? p.cost * share : undefined,
    tokensIn: p.tokensIn != null ? Math.round(p.tokensIn * share) : undefined,
    tokensOut: p.tokensOut != null ? Math.round(p.tokensOut * share) : undefined,
    children: children?.map(c => at(c, t)).filter((c): c is RunSpan => !!c),
  }
}

const SPEED = 6
const END = 82.5
const HOLD = 4
const t = ref(0.1)
const run = computed(() => at(ORCHESTRATOR, t.value)!)
const supervisor = computed(() => at(INSPECTOR, t.value) ?? undefined)
const selected = ref<string | null>(null)
const call = ref<string | null>(null)

const box = ref<HTMLElement>()
let real = 0
let phase = 0
useTicker(box, (dt) => {
  real += dt / 1000
  const loop = END / SPEED + HOLD
  t.value = Math.min(END, ((real % loop) * SPEED) || 0.1)
  // Once the tests fail, the demo picks the Coder and opens the failed call, then lets go
  const p = t.value < 52.6 ? 0 : t.value < 76 ? 1 : 2
  if (p !== phase) {
    phase = p
    selected.value = p === 1 ? 'coder' : null
    call.value = p === 1 ? 'c4' : null
  }
}, { fps: 15 })

// Laid out at 1100px and scaled to the stage, like the original preview; narrow previews stack at full size
const W = 1100
// The same fit in CSS, so the server-rendered first frame is already scaled
const FIT = `min(1, tan(atan2(100cqw, ${W}px)))`
const canvas = ref<HTMLElement>()
const scale = ref(1)
const height = ref<number>()
let ro: ResizeObserver | undefined
function fit() {
  if (!box.value || !canvas.value) return
  scale.value = Math.min(1, box.value.clientWidth / W)
  height.value = canvas.value.offsetHeight * scale.value
}
onMounted(() => {
  ro = new ResizeObserver(fit)
  if (box.value) ro.observe(box.value)
  if (canvas.value) ro.observe(canvas.value)
  fit()
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <div class="rid w-full px-6 py-10">
    <div ref="box" class="rid__box" :style="{ '--rid-h': height ? `${height}px` : `calc(720px * ${FIT})` }">
      <div ref="canvas" class="rid__canvas" :style="{ '--rid-w': `${W}px`, '--rid-s': height ? scale : FIT }">
        <RunInspector
          v-model:selected="selected"
          v-model:call="call"
          :run="run"
          :supervisor="supervisor"
          :now="t * 1000"
        />
      </div>
    </div>
  </div>
</template>

<style>
/* Not inherited: the height changes while cards grow, and would restyle the whole block each time */
@property --rid-h { syntax: '*'; inherits: false; }
.rid { container-type: inline-size; }
.rid__box { height: var(--rid-h); }
.rid__canvas { width: var(--rid-w); min-height: 720px; transform-origin: top left; transform: scale(var(--rid-s)); }
@container (width < 760px) {
  .rid__box { height: auto; }
  .rid__canvas { width: auto; min-height: 0; transform: none; }
}
</style>

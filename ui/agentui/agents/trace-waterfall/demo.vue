<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import TraceWaterfall from './TraceWaterfall.vue'
import type { TraceSpan } from './trace'

// The finished run; the demo replays it at six times the speed
type Plan = Omit<TraceSpan, 'status' | 'children'> & { end: number, failed?: boolean, children?: Plan[] }

const run: Plan = {
  id: 'run', name: 'Orchestrator', kind: 'agent', detail: 'Opus 5.5', icon: 'claude', start: 0, end: 81_600,
  input: 'Launch the new pricing page by Friday',
  output: 'Pricing page is live behind a flag – PR #482 open, copy in Notion, plans in HubSpot, #launch told',
  children: [
    { id: 'plan', name: 'Plan the launch', kind: 'llm', detail: 'Opus 5.5', model: 'Opus 5.5', icon: 'claude', start: 900, end: 7800, tokensIn: 3240, tokensOut: 880, cost: 0.12,
      input: 'Split “launch the new pricing page” into research, copy and build', output: '3 sub-agents: Researcher, Writer, Coder – Slack and HubSpot at the end' },
    { id: 'research', name: 'Researcher', kind: 'subagent', detail: 'Sonnet 5.5', icon: 'claude', start: 8100, end: 37_800,
      input: 'Compare the pricing of five competitors', output: 'Most charge per seat; two have a free tier – summary in Notion', children: [
        { id: 'ws1', name: 'web_search', kind: 'tool', detail: 'Linear pricing', icon: 'search', start: 9000, end: 14_400, cost: 0.005,
          input: 'linear.app pricing per seat 2026', output: '8 results – linear.app/pricing first' },
        { id: 'ws2', name: 'web_search', kind: 'tool', detail: 'Notion pricing', icon: 'search', start: 9300, end: 16_500, cost: 0.005,
          input: 'notion pricing plans business', output: '10 results – notion.com/pricing first' },
        { id: 'usage', name: 'Query plan usage', kind: 'tool', detail: 'Postgres', icon: 'database', start: 9700, end: 13_200,
          input: 'select plan, count(*) from workspaces group by plan', output: 'Free 8,412 · Pro 1,906 · Team 311' },
        { id: 'g2', name: 'Read G2 reviews', kind: 'tool', detail: '120 pages', icon: 'globe', start: 15_000, end: 27_600, cost: 0.02,
          input: 'g2.com reviews that mention price, last 12 months', output: '120 reviews read – 38 mention per-seat pricing' },
        { id: 'sum', name: 'Summarize findings', kind: 'llm', detail: 'Gemini 3.8 Flash', model: 'Gemini 3.8 Flash', icon: 'gemini', start: 27_900, end: 37_200, tokensIn: 41_200, tokensOut: 1400, cost: 0.02,
          input: '5 pricing pages, 120 reviews, our plan usage', output: 'Per seat wins; keep a free tier; Team at $12 undercuts Linear' },
      ] },
    { id: 'writer', name: 'Writer', kind: 'subagent', detail: 'Sonnet 5.5', icon: 'claude', start: 11_400, end: 48_600,
      input: 'Write the copy for the three plans', output: 'Copy for Free, Pro and Team – saved in Notion', children: [
        { id: 'brand', name: 'Read brand voice', kind: 'tool', detail: 'Notion', icon: 'notion', start: 12_000, end: 15_600,
          input: 'Brand / Voice and tone', output: '2 pages, 1,840 words' },
        { id: 'frames', name: 'Read pricing frames', kind: 'tool', detail: 'Figma', icon: 'figma', start: 12_300, end: 17_400,
          input: 'Pricing / Desktop, Pricing / Mobile', output: '3 frames – 6 text slots per plan' },
        { id: 'draft', name: 'Draft plan copy', kind: 'llm', detail: 'Sonnet 5.5', model: 'Sonnet 5.5', icon: 'claude', start: 18_000, end: 41_400, tokensIn: 9800, tokensOut: 4100, cost: 0.09,
          input: 'Voice guide, research summary, 3 frames with 6 slots each', output: 'Free: “Start for free” · Pro: “For growing teams” · Team: “Everything, together”' },
        { id: 'save', name: 'Save draft', kind: 'tool', detail: 'Notion', icon: 'notion', start: 42_000, end: 45_600,
          input: 'Launch / Pricing copy v1', output: 'Page updated – 3 sections' },
      ] },
    { id: 'coder', name: 'Coder', kind: 'subagent', detail: 'GPT-6 Sol', icon: 'openai', start: 15_600, end: 74_400,
      input: 'Build the page and wire up checkout', output: 'PR #482 – pricing page, Stripe prices, checkout tests green', children: [
        { id: 'branch', name: 'Create branch', kind: 'tool', detail: 'GitHub', icon: 'github', start: 16_200, end: 18_300,
          input: 'feat/pricing-page from main', output: 'Branch created' },
        { id: 'page', name: 'Write pricing page', kind: 'llm', detail: 'GPT-6 Sol', model: 'GPT-6 Sol', icon: 'openai', start: 18_600, end: 38_400, tokensIn: 18_400, tokensOut: 6200, cost: 0.16,
          input: 'Figma frames, plan copy, the existing /pricing route', output: 'pricing/page.tsx, PlanCard.tsx, 3 more files – 412 lines' },
        { id: 'prices', name: 'Create prices', kind: 'tool', detail: 'Stripe', icon: 'stripe', start: 39_000, end: 42_000,
          input: 'Pro $8 / seat / month, Team $12 / seat / month', output: '2 prices created in test mode' },
        { id: 'tests', name: 'Run checkout tests', kind: 'tool', detail: 'GitHub', icon: 'github', start: 42_600, end: 51_000, failed: true,
          input: 'pnpm test checkout', error: '2 of 14 checkout tests fail – coupon codes aren\'t applied to seat prices' },
        { id: 'fix', name: 'Fix coupon handling', kind: 'llm', detail: 'GPT-6 Sol', model: 'GPT-6 Sol', icon: 'openai', start: 51_600, end: 59_400, tokensIn: 12_600, tokensOut: 1900, cost: 0.07,
          input: 'The two failing tests and checkout/coupon.ts', output: 'Apply the coupon per seat, not to the total – 1 file changed' },
        { id: 'retry', name: 'Run checkout tests', kind: 'tool', detail: 'retry', icon: 'github', start: 60_000, end: 67_200,
          input: 'pnpm test checkout', output: '14 of 14 passed' },
        { id: 'pr', name: 'Open pull request', kind: 'tool', detail: '#482', icon: 'github', start: 67_800, end: 73_200,
          input: 'feat/pricing-page → main', output: 'PR #482 opened, 2 reviewers asked' },
      ] },
    { id: 'hubspot', name: 'Update plans', kind: 'tool', detail: 'HubSpot', icon: 'hubspot', start: 74_700, end: 78_000,
      input: 'Products: Free, Pro, Team', output: '3 products updated' },
    { id: 'slack', name: 'Post to #launch', kind: 'tool', detail: 'Slack', icon: 'slack', start: 75_000, end: 79_800,
      input: 'Pricing page is ready for review – PR #482', output: 'Posted, 3 reactions' },
  ],
}

const ICONS: Record<string, { name: string, color?: string, stroke?: number }> = {
  claude: { name: 'i-logos-claude-icon' },
  openai: { name: 'i-simple-icons-openai' },
  gemini: { name: 'i-logos-google-gemini-icon' },
  search: { name: 'i-lucide-search', color: '#13b3a0', stroke: 2.2 },
  database: { name: 'i-lucide-database', color: '#0070d6' },
  globe: { name: 'i-lucide-globe', color: '#4fb0fe' },
  notion: { name: 'i-simple-icons-notion' },
  figma: { name: 'i-logos-figma' },
  github: { name: 'i-simple-icons-github' },
  stripe: { name: 'i-selfhst-stripe' },
  hubspot: { name: 'i-simple-icons-hubspot', color: '#ff7a59' },
  slack: { name: 'i-logos-slack-icon' },
}

const SPEED = 6
const HOLD = 3400
const cycle = ref(0)
const t = ref(0)

// The tree as it stands at time t: spans that have not started are left out, running ones grow.
// The prompt counts at once; output tokens and most of the cost come in as the call runs.
function at(p: Plan, time: number, suffix: string): TraceSpan | null {
  if (p.start > time) return null
  const done = p.end <= time
  const k = done ? 1 : (time - p.start) / (p.end - p.start)
  const { end, failed, children, ...rest } = p
  return {
    ...rest,
    id: p.id + suffix,
    status: done ? (failed ? 'failed' : 'done') : 'running',
    end: done ? end : undefined,
    cost: p.cost == null ? undefined : p.cost * (done ? 1 : 0.22 + 0.78 * k),
    tokensIn: p.tokensIn,
    tokensOut: p.tokensOut == null ? undefined : Math.round(p.tokensOut * k),
    children: children?.map(c => at(c, time, suffix)).filter((c): c is TraceSpan => !!c),
  }
}
const root = computed(() => at(run, t.value, cycle.value ? `-${cycle.value}` : '')!)
const id = (base: string) => base + (cycle.value ? `-${cycle.value}` : '')

// Finished sub-agents fold away, and the failed test opens its details for a moment
const scripted = ref(true)
const collapsed = ref<string[]>([])
const openId = ref<string | null>(null)
function direct(time: number) {
  if (!scripted.value) return
  const fold = [['research', 41_500], ['writer', 50_300]] as const
  const next = fold.filter(([, when]) => time >= when).map(([s]) => id(s))
  if (next.length !== collapsed.value.length) collapsed.value = next
  const open = time >= 53_600 && time < 66_600 ? id('tests') : null
  if (open !== openId.value) openId.value = open
}

let raf = 0
let begin = 0
function frame(now: number) {
  raf = requestAnimationFrame(frame)
  const elapsed = Math.max(0, now - begin) * SPEED
  if (elapsed <= run.end + HOLD * SPEED) {
    t.value = Math.min(run.end, elapsed)
    direct(t.value)
  }
  else {
    begin = now
    cycle.value++
    collapsed.value = []
    openId.value = null
    t.value = 0
  }
}
onMounted(() => {
  begin = performance.now()
  raf = requestAnimationFrame(frame)
})
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <!-- Room for the tallest state, so the stage keeps its height while the trace grows -->
  <div class="mx-auto min-h-[654px] w-full max-w-[756px] py-6" @pointerdown="scripted = false" @keydown="scripted = false">
    <TraceWaterfall v-model:collapsed="collapsed" v-model:open-id="openId" :root="root" :now="t">
      <template #icon="{ span, size }">
        <UIcon v-if="span.icon && ICONS[span.icon]" :name="ICONS[span.icon]!.name" :style="{ width: `${size}px`, height: `${size}px`, color: ICONS[span.icon]!.color, '--icon-stroke': ICONS[span.icon]!.stroke }" />
      </template>
    </TraceWaterfall>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import TraceWaterfall from './TraceWaterfall.vue'
import type { TraceSpan } from './trace'

// The finished run; the demo replays it at six times the speed
type Plan = Omit<TraceSpan, 'status' | 'children'> & { end: number, failed?: boolean, children?: Plan[] }

const run: Plan = {
  id: 'run', name: 'Orchestrator', kind: 'agent', detail: 'Opus 5.5', icon: 'claude', start: 0, end: 81_600,
  input: 'Launch the new pricing page by Friday',
  children: [
    { id: 'plan', name: 'Plan the launch', kind: 'llm', detail: 'Opus 5.5', model: 'Opus 5.5', icon: 'claude', start: 900, end: 7800, tokensIn: 3240, tokensOut: 880, cost: 0.12,
      input: 'Launch the new pricing page by Friday', output: 'Research competitors, write the plan copy, build the page and set up the prices.' },
    { id: 'research', name: 'Researcher', kind: 'subagent', detail: 'Sonnet 5.5', icon: 'claude', start: 8100, end: 37_800, input: 'How do Linear and Notion price their plans?', children: [
      { id: 'ws1', name: 'web_search', kind: 'tool', detail: 'Linear pricing', icon: 'search', start: 9000, end: 14_400, cost: 0.005, input: 'linear.app pricing seats' },
      { id: 'ws2', name: 'web_search', kind: 'tool', detail: 'Notion pricing', icon: 'search', start: 9300, end: 16_500, cost: 0.005, input: 'notion.so pricing plans' },
      { id: 'usage', name: 'Query plan usage', kind: 'tool', detail: 'Postgres', icon: 'database', start: 9700, end: 13_200, input: 'select plan, count(*) from workspaces group by plan' },
      { id: 'g2', name: 'Read G2 reviews', kind: 'tool', detail: '120 pages', icon: 'globe', start: 15_000, end: 27_600, cost: 0.02 },
      { id: 'sum', name: 'Summarize findings', kind: 'llm', detail: 'Gemini 3.8 Flash', model: 'Gemini 3.8 Flash', icon: 'gemini', start: 27_900, end: 37_200, tokensIn: 14_200, tokensOut: 1100, cost: 0.02,
        output: 'Both charge per seat; annual saves about 20%.' },
    ] },
    { id: 'writer', name: 'Writer', kind: 'subagent', detail: 'Sonnet 5.5', icon: 'claude', start: 11_400, end: 48_600, children: [
      { id: 'brand', name: 'Read brand voice', kind: 'tool', detail: 'Notion', icon: 'notion', start: 12_000, end: 15_600 },
      { id: 'frames', name: 'Read pricing frames', kind: 'tool', detail: 'Figma', icon: 'figma', start: 12_300, end: 17_400 },
      { id: 'draft', name: 'Draft plan copy', kind: 'llm', detail: 'Sonnet 5.5', model: 'Sonnet 5.5', icon: 'claude', start: 18_000, end: 41_400, tokensIn: 18_400, tokensOut: 2600, cost: 0.09 },
      { id: 'save', name: 'Save draft', kind: 'tool', detail: 'Notion', icon: 'notion', start: 42_000, end: 45_600 },
    ] },
    { id: 'coder', name: 'Coder', kind: 'subagent', detail: 'GPT-6 Sol', icon: 'openai', start: 15_600, end: 74_400, children: [
      { id: 'branch', name: 'Create branch', kind: 'tool', detail: 'GitHub', icon: 'github', start: 16_200, end: 18_300, input: 'git checkout -b pricing-v2' },
      { id: 'page', name: 'Write pricing page', kind: 'llm', detail: 'GPT-6 Sol', model: 'GPT-6 Sol', icon: 'openai', start: 18_600, end: 38_400, tokensIn: 31_500, tokensOut: 6200, cost: 0.16 },
      { id: 'prices', name: 'Create prices', kind: 'tool', detail: 'Stripe', icon: 'stripe', start: 39_000, end: 42_000 },
      { id: 'tests', name: 'Run checkout tests', kind: 'tool', detail: 'GitHub', icon: 'github', start: 42_600, end: 51_000, failed: true,
        input: 'pnpm test checkout', error: '2 of 14 checkout tests fail – coupon codes aren\'t applied to seat prices' },
      { id: 'fix', name: 'Fix coupon handling', kind: 'llm', detail: 'GPT-6 Sol', model: 'GPT-6 Sol', icon: 'openai', start: 51_600, end: 59_400, tokensIn: 19_800, tokensOut: 1780, cost: 0.07 },
      { id: 'retry', name: 'Run checkout tests', kind: 'tool', detail: 'retry', icon: 'github', start: 60_000, end: 67_200, input: 'pnpm test checkout', output: '14 of 14 passed' },
      { id: 'pr', name: 'Open pull request', kind: 'tool', detail: '#482', icon: 'github', start: 67_800, end: 73_200 },
    ] },
    { id: 'hubspot', name: 'Update plans', kind: 'tool', detail: 'HubSpot', icon: 'hubspot', start: 74_700, end: 78_000 },
    { id: 'slack', name: 'Post to #launch', kind: 'tool', detail: 'Slack', icon: 'slack', start: 75_000, end: 79_800 },
  ],
}

const ICONS: Record<string, { name: string, color?: string }> = {
  claude: { name: 'i-logos-claude-icon' },
  openai: { name: 'i-simple-icons-openai' },
  gemini: { name: 'i-logos-google-gemini' },
  search: { name: 'i-lucide-search', color: '#14b8a6' },
  database: { name: 'i-lucide-database', color: '#336791' },
  globe: { name: 'i-lucide-globe', color: '#3b82f6' },
  notion: { name: 'i-simple-icons-notion' },
  figma: { name: 'i-logos-figma' },
  github: { name: 'i-simple-icons-github' },
  stripe: { name: 'i-selfhst-stripe' },
  hubspot: { name: 'i-simple-icons-hubspot', color: '#ff7a59' },
  slack: { name: 'i-logos-slack-icon' },
}

const SPEED = 6
const HOLD = 3200
const cycle = ref(0)
const t = ref(0)

// The tree as it stands at time t: spans that have not started are left out, running ones grow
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
    cost: p.cost == null ? undefined : p.cost * k,
    tokensIn: p.tokensIn == null ? undefined : Math.round(p.tokensIn * k),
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
  const fold = [['research', 39_500], ['writer', 50_500]] as const
  const next = fold.filter(([, when]) => time >= when).map(([s]) => id(s))
  if (next.length !== collapsed.value.length) collapsed.value = next
  const open = time >= 53_000 && time < 66_000 ? id('tests') : null
  if (open !== openId.value) openId.value = open
}

let raf = 0
let begin = 0
function frame(now: number) {
  const elapsed = Math.max(0, now - begin) * SPEED
  if (elapsed > run.end + HOLD * SPEED) {
    begin = now
    cycle.value++
    collapsed.value = []
    openId.value = null
    t.value = 0
  }
  else {
    t.value = Math.min(run.end, elapsed)
  }
  direct(t.value)
  raf = requestAnimationFrame(frame)
}
onMounted(() => {
  begin = performance.now()
  raf = requestAnimationFrame(frame)
})
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <div class="mx-auto w-full max-w-[756px] py-6" @pointerdown="scripted = false" @keydown="scripted = false">
    <TraceWaterfall v-model:collapsed="collapsed" v-model:open-id="openId" :root="root" :now="t">
      <template #icon="{ span, size }">
        <UIcon v-if="span.icon && ICONS[span.icon]" :name="ICONS[span.icon]!.name" :style="{ width: `${size}px`, height: `${size}px`, color: ICONS[span.icon]!.color }" />
      </template>
    </TraceWaterfall>
  </div>
</template>

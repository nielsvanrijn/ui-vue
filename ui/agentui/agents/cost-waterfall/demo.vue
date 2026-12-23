<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import CostWaterfall from './CostWaterfall.vue'
import type { CostMode, CostStep } from './waterfall'

const CLAUDE = { icon: 'i-logos-claude-icon' }
const GEMINI = { icon: 'i-simple-icons-googlegemini', iconClass: 'text-[#1c6aff]' }

// The finished run, with when each step starts in demo seconds; steps play 2.5× faster than their durations
type Planned = Omit<CostStep, 'status' | 'children'> & { t: number, children?: Planned[] }
const plan: Planned[] = [
  { id: 'plan', t: 0.2, name: 'Plan the report', kind: 'llm', model: 'Opus 5.5', ...CLAUDE, tokensIn: 4120, tokensOut: 960, cost: 0.044, duration: 3000,
    input: 'Write a report on LLM API prices in 2026 for the pricing team.', output: '1. Research current prices  2. Write the report  3. Review it' },
  { id: 'research', t: 1.47, name: 'Researcher', kind: 'agent', model: 'Gemini 3.8 Flash', ...GEMINI, duration: 8500,
    input: 'Collect current list prices and cache discounts for the big LLM APIs.', output: 'A table of 12 models with input, output and cached prices.',
    children: [
      { id: 's1', t: 1.47, name: 'web_search', kind: 'tool', detail: 'API prices 2026', icon: 'i-lucide-search', iconClass: 'cwf-demo-search text-[#13b3a0]', cost: 0.01, duration: 1300, input: '{ "query": "LLM API pricing 2026" }', output: '10 results' },
      { id: 's2', t: 2, name: 'web_search', kind: 'tool', detail: 'cache discounts', icon: 'i-lucide-search', iconClass: 'cwf-demo-search text-[#13b3a0]', cost: 0.01, duration: 1100, input: '{ "query": "prompt cache discount per provider" }', output: '8 results' },
      { id: 's3', t: 2.5, name: 'fetch_pages', kind: 'tool', detail: '9 pages', icon: 'i-lucide-globe', iconClass: 'text-[#4fb0fe]', duration: 2100, input: '9 URLs from the searches', output: '9 pages, 212 KB of text' },
      { id: 's4', t: 3.41, name: 'Summarize sources', kind: 'llm', model: 'Gemini 3.8 Flash', ...GEMINI, tokensIn: 38_400, tokensOut: 1260, cost: 0.0135, duration: 3600,
        input: 'Turn these 9 pages into one price table.', output: '| Model | In | Out | Cached |\n| … 12 rows … |' },
    ] },
  { id: 'write', t: 4.95, name: 'Write the report', kind: 'llm', model: 'Opus 5.5', ...CLAUDE, tokensIn: 21_800, tokensOut: 5600, cost: 0.25, duration: 7500,
    input: 'Write a 1,500-word report from this research table. Lead with what a typical agent run costs, then compare providers.',
    output: '“A typical agent run of 120k tokens costs between $0.04 and $0.90 – the model you pick matters ten times more than the provider…”' },
  { id: 'review', t: 8.02, name: 'Reviewer', kind: 'agent', model: 'Haiku 5.5', ...CLAUDE, duration: 3300,
    input: 'Check the report\'s facts and links.', output: '2 corrections, 3 dead links',
    children: [
      { id: 'facts', t: 8.02, name: 'Check facts', kind: 'llm', model: 'Haiku 5.5', ...CLAUDE, tokensIn: 26_000, tokensOut: 700, cost: 0.0295, duration: 2000, input: 'Compare every price in the report with the table.', output: 'Two prices are out of date: Flash output and Haiku cached input.' },
      { id: 'links', t: 8.9, name: 'check_links', kind: 'tool', detail: '31 links', icon: 'i-lucide-globe', iconClass: 'text-[#4fb0fe]', duration: 1100, input: '31 links in the report', error: '3 of 31 links returned 404' },
    ] },
  { id: 'apply', t: 9.42, name: 'Apply review', kind: 'llm', model: 'Sonnet 5.5', ...CLAUDE, tokensIn: 24_500, tokensOut: 1900, cost: 0.102, duration: 2800, input: 'Fix the two prices and drop the dead links.', output: 'Report updated – 2 prices, 3 links.' },
  { id: 'save', t: 10.58, name: 'Save report', kind: 'tool', detail: 'Notion', icon: 'i-simple-icons-notion', duration: 875, input: '{ "page": "LLM API prices 2026" }', output: 'Saved to Notion' },
]
const SPEED = 2.5
const LOOP = 17.46
const end = (p: Planned): number => (p.children ? Math.max(...p.children.map(end)) : p.t + (p.duration ?? 0) / 1000 / SPEED)

// The run as it stood at second t: started steps only, the running ones part-way
function at(t: number, list: Planned[]): CostStep[] {
  return list.filter(p => p.t <= t).map(({ t: start, children, ...p }) => {
    const kids = children ? at(t, children) : undefined
    if (kids) {
      const running = t < end({ t: start, children, ...p })
      return { ...p, children: kids, status: running ? 'running' : 'done', duration: running ? Math.round((t - start) * SPEED * 1000) : p.duration, output: running ? undefined : p.output }
    }
    const k = Math.min(1, ((t - start) * SPEED * 1000) / (p.duration || 1))
    const running = k < 1
    // Input tokens are paid up front, output tokens as they stream
    const tin = p.tokensIn ?? 0
    const tout = p.tokensOut ?? 0
    const upfront = p.cost != null && tin + tout ? (p.cost * tin) / (tin + 5 * tout) : 0
    return {
      ...p,
      status: running ? 'running' : p.error ? 'failed' : 'done',
      tokensOut: p.tokensOut != null ? Math.round(tout * k) : undefined,
      cost: p.cost == null || (running && !tin) ? undefined : upfront + (p.cost - upfront) * k,
      duration: Math.round((p.duration ?? 0) * k),
      output: running ? undefined : p.output,
    }
  })
}

const steps = ref<CostStep[]>([])
const mode = ref<CostMode>('cost')
const collapsed = ref<string[]>([])
const openId = ref<string | null>(null)
const touched = ref(false)
// Live through the short gaps between steps, until the last one is saved
const run = ref<'running' | 'done'>('running')

let timer: ReturnType<typeof setInterval> | undefined
let t0 = 0
let last = 0
function tick() {
  if (touched.value) {
    steps.value = at(LOOP, plan)
    run.value = 'done'
    clearInterval(timer)
    return
  }
  const t = ((performance.now() - t0) / 1000) % LOOP
  if (t < last) {
    mode.value = 'cost'
    collapsed.value = []
    openId.value = null
  }
  last = t
  steps.value = at(t, plan)
  run.value = t < 11.05 ? 'running' : 'done'
  if (t >= 5.36 && !collapsed.value.length) collapsed.value = ['research']
  // Finished: open the most expensive step, then show the tokens view
  openId.value = t >= 11.7 && t < 14.14 ? 'write' : null
  mode.value = t >= 14.24 && t < 16.71 ? 'tokens' : 'cost'
}

onMounted(() => {
  t0 = performance.now() - 300
  tick()
  timer = setInterval(tick, 100)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="mx-auto min-h-[582px] w-full max-w-[756px] py-8" @pointerdown="touched = true" @keydown="touched = true">
    <CostWaterfall
      v-model:mode="mode"
      v-model:collapsed="collapsed"
      v-model:open-id="openId"
      :steps="steps"
      :status="run"
      task="Report on LLM API prices in 2026"
    />
  </div>
</template>

<style>
.cwf-demo-search { --icon-stroke: 2.2; }
</style>

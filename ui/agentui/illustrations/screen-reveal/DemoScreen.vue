<script lang="ts">
import type { FlowStep } from '../../agents/flow-builder/flow'
import type { TraceSpan } from '../../agents/trace-waterfall/trace'
import type { ForecastPoint } from '../../data-display/token-forecast/TokenForecast.vue'

export type DemoPage = 'usage' | 'overview' | 'workflow' | 'run' | 'board'

const HEAD: Record<DemoPage, [string, string]> = {
  usage: ['Usage', 'Tokens · This year'],
  overview: ['Overview', 'Last 7 days'],
  workflow: ['Workflows', 'New trial signups'],
  run: ['Runs', 'Import the spring catalog'],
  board: ['Board', 'Sprint 14'],
}

// Weekly tokens in millions: used until the week of Oct 19, then the forecast with its likely range
const USED = [2.5, 2.55, 2.62, 2.7, 2.78, 2.86, 2.95, 3.05, 3.2, 3.5, 3.85, 4.1, 4.4, 5.2, 6.1, 7.4]
const AHEAD = [[7.9, 7.75, 8.1], [8.35, 8, 8.6], [8.45, 8.1, 9], [8.95, 8.3, 9.4], [9, 8.4, 9.8], [9.4, 8.5, 10.2], [9.45, 8.6, 10.5], [9.7, 8.5, 10.7], [9.65, 8.5, 11], [9.8, 8.4, 11.1]] as const
const TICKS: Record<number, string> = { 0: 'Jul', 4: 'Aug', 9: 'Sep', 13: 'Oct', 17: 'Nov', 22: 'Dec' }
const POINTS: ForecastPoint[] = [
  ...USED.map(v => ({ value: v * 1e6 })),
  ...AHEAD.map(([f, low, high]) => ({ forecast: f * 1e6, low: low * 1e6, high: high * 1e6 })),
].map((p, i) => ({ ...p, label: `Week ${28 + i}`, tick: TICKS[i] }))
const EVENTS = [
  { at: 6, label: 'Claude added', logo: 'i-logos-claude-icon' },
  { at: 11, label: 'Codex added', logo: 'i-simple-icons-openai' },
]

const AGENTS = [
  { id: 'research', name: 'Market researcher', tokens: '2.1M', color: '#4f8df7' },
  { id: 'support', name: 'Support helper', tokens: '1.6M', color: '#9b6cf6' },
  { id: 'reviewer', name: 'Pull request reader', tokens: '1.2M', color: 'var(--rvd-faint)' },
  { id: 'copy', name: 'Copy editor', tokens: '840k', color: '#ef5a8c' },
  { id: 'evals', name: 'Eval runner', tokens: '610k', color: '#2fb37c' },
  { id: 'inbox', name: 'Inbox sorter', tokens: '480k', color: '#eba04a' },
  { id: 'planner', name: 'Trip planner', tokens: '320k', color: '#28b3b0' },
  { id: 'notes', name: 'Meeting scribe', tokens: '250k', color: '#7c83f5' },
]

const TOOLS = [{ id: 'search', name: 'Web search' }, { id: 'code', name: 'Code runner' }, { id: 'browser', name: 'Browser' }, { id: 'mail', name: 'Email' }]
const CALLS = { search: [32, 86, 48, 49, 68, 61, 46, 70, 29, 79, 54, 97, 66, 41], code: [71, 59, 69, 60, 0, 67, 62, 30, 39, 37, 47, 23, 35, 52], browser: [16, 50, 0, 0, 12, 0, 0, 37, 41, 0, 34, 0, 18, 22], mail: [9, 0, 0, 7, 5, 6, 0, 0, 0, 13, 0, 0, 15, 8] }
const DAYS = Array.from({ length: 14 }, (_, i) => ({ label: String(6 + i), counts: Object.fromEntries(TOOLS.map(t => [t.id, CALLS[t.id as keyof typeof CALLS][i]!])) }))

const STATS = [
  { label: 'Runs', value: 1284, change: 12.4 },
  { label: 'Finished without help', value: '94%', change: 2.1 },
  { label: 'Spend', value: '$412', change: -6.3, lowerIsBetter: true },
]
const SLICES = [
  { id: 'work', label: 'Working', ms: 88e6 },
  { id: 'tools', label: 'Tool calls', ms: 24e6 },
  { id: 'wait', label: 'Waiting on you', ms: 38e6 },
  { id: 'idle', label: 'Idle', ms: 13e6 },
]

const STEPS: FlowStep[] = [
  { id: 'trial', kind: 'trigger', icon: 'form', title: 'New trial', detail: 'Signup form', note: 'Someone starts a trial' },
  { id: 'look', kind: 'agent', title: 'Look up the company', detail: 'Claude · web search', note: 'Finds size and industry' },
  {
    id: 'team', kind: 'branch', icon: 'branch', title: 'Team size', detail: 'seats > 20', note: 'Goes on as Team or Solo',
    paths: [
      { id: 'big', label: 'Team', steps: [{ id: 'tell', kind: 'action', icon: 'slack', title: 'Tell sales', detail: 'Slack · #trials', note: 'Posts the brief' }] },
      { id: 'solo', label: 'Solo', steps: [{ id: 'mail', kind: 'action', icon: 'mail', title: 'Send welcome', detail: 'Gmail', note: 'A short welcome' }] },
    ],
  },
]

const span = (id: string, name: string, kind: TraceSpan['kind'], start: number, end: number, detail?: string, children?: TraceSpan[]): TraceSpan => ({
  id, name, kind, status: 'done', start: start * 1000, end: end * 1000, detail, children,
  ...(kind === 'llm' ? { tokensIn: (end - start) * 820, tokensOut: (end - start) * 140, cost: (end - start) * 0.011 } : {}),
})
const TRACE = span('run', 'Catalog importer', 'agent', 0, 64, 'Opus 5.6', [
  span('plan', 'Plan the import', 'llm', 1, 6, 'Opus 5.6'),
  span('read', 'Reader', 'subagent', 6, 27, 'Sonnet 5.6', [
    span('sheet', 'Read the sheet', 'tool', 7, 11, '1,240 rows'),
    span('match', 'Match categories', 'llm', 11, 22, 'Sonnet 5.6'),
    span('check', 'Check prices', 'tool', 22, 26, '6 differ'),
  ]),
  span('write', 'Writer', 'subagent', 20, 52, 'Sonnet 5.6', [
    span('draft', 'Write descriptions', 'llm', 21, 41, '318 products'),
    span('photos', 'Pick photos', 'tool', 30, 44),
    span('save', 'Save products', 'tool', 45, 51),
  ]),
  span('report', 'Post the report', 'tool', 53, 57, '#catalog'),
])

const COLUMNS = [
  { name: 'To do', cards: [['Rate limits per workspace', 'Agents share one budget'], ['Empty state for runs', 'First visit, nothing yet'], ['Export usage as CSV', 'Asked for by finance']] },
  { name: 'In progress', cards: [['Resume a paused run', 'Pick up at the last step'], ['Faster board search', 'Index titles and labels']] },
  { name: 'In review', cards: [['Approval by email', 'Reply yes to go on'], ['Dark charts', 'Softer grid and labels'], ['Retry failed webhooks', 'Three times, then ask']] },
]
</script>

<script setup lang="ts">
import { computed, ref } from 'vue'
import AgentMark from '../../agents/agent-board/AgentMark.vue'
import AgentTimeSplit from '../../agents/agent-time-split/AgentTimeSplit.vue'
import FlowBuilder from '../../agents/flow-builder/FlowBuilder.vue'
import ToolActivity from '../../agents/tool-activity/ToolActivity.vue'
import TraceWaterfall from '../../agents/trace-waterfall/TraceWaterfall.vue'
import StatCard from '../../data-display/stat-card/StatCard.vue'
import TokenForecast from '../../data-display/token-forecast/TokenForecast.vue'

defineProps<{ page: DemoPage }>()

const period = ref('6m')
const from = computed(() => (period.value === '6m' ? 0 : 9))
const points = computed(() => POINTS.slice(from.value))
const events = computed(() => EVENTS.map(e => ({ ...e, at: e.at - from.value })).filter(e => e.at >= 0))

const RAIL = ['i-hugeicons-pencil-edit-02', 'i-hugeicons-folder-01', 'i-hugeicons-dashboard-square-01']
const FOLDERS = ['i-hugeicons-folder-open', 'i-hugeicons-folder-01', 'i-hugeicons-folder-01']
</script>

<template>
  <!-- A whole app screen on 1440 × 820, its parts marked for the film -->
  <div class="rvd">
    <div class="rvd-rail">
      <span class="rvd-logo" data-reveal="rail"><UIcon name="i-lucide-asterisk" /></span>
      <span class="rvd-find" data-reveal="rail"><UIcon name="i-hugeicons-search-01" /></span>
      <span v-for="icon in RAIL" :key="icon" class="rvd-item" data-reveal="rail"><UIcon :name="icon" /></span>
      <span class="rvd-line" data-reveal="rail" />
      <span v-for="(icon, i) in FOLDERS" :key="i" class="rvd-item" data-reveal="rail"><UIcon :name="icon" /></span>
    </div>
    <div class="rvd-page">
      <header>
        <b data-reveal="title">{{ HEAD[page][0] }}</b>
        <span data-reveal="title">{{ HEAD[page][1] }}</span>
      </header>

      <div v-if="page === 'usage'" class="rvd-body rvd-usage">
        <div data-reveal="rise">
          <TokenForecast title="Agent Token Forecast" v-model:period="period" :points="points" :events="events" :periods="[{ id: '6m', label: '6 months' }, { id: '3m', label: '3 months' }]" used-label="Used this week" forecast-label="Forecast by year end" />
        </div>
        <section class="rvd-card" data-reveal="rise">
          <h4>Agents <span>This week · {{ AGENTS.length }} agents</span></h4>
          <p v-for="a in AGENTS" :key="a.id"><AgentMark :id="a.id" :color="a.color" />{{ a.name }}<span>{{ a.tokens }}</span></p>
        </section>
        <div data-reveal="rise">
          <ToolActivity title="Tool calls" :tools="TOOLS" :days="DAYS" />
        </div>
      </div>

      <div v-else-if="page === 'overview'" class="rvd-body rvd-overview">
        <div v-for="s in STATS" :key="s.label" data-reveal="rise"><StatCard v-bind="s" change-label="vs last week" /></div>
        <div class="rvd-wide" data-reveal="rise"><ToolActivity title="Tool calls" :tools="TOOLS" :days="DAYS" /></div>
        <div data-reveal="rise"><AgentTimeSplit title="Time this week" :slices="SLICES" /></div>
      </div>

      <div v-else-if="page === 'workflow'" class="rvd-body">
        <div class="rvd-flow" data-reveal="rise"><FlowBuilder name="New trial signups" :default-steps="STEPS" :height="600" /></div>
      </div>

      <div v-else-if="page === 'run'" class="rvd-body">
        <div class="rvd-trace" data-reveal="rise"><TraceWaterfall title="Import the spring catalog" :root="TRACE" :now="64_000" /></div>
      </div>

      <div v-else class="rvd-body rvd-board">
        <section v-for="c in COLUMNS" :key="c.name" data-reveal="rise">
          <h4>{{ c.name }} <span>{{ c.cards.length }}</span></h4>
          <article v-for="[title, text] in c.cards" :key="title"><b>{{ title }}</b><span>{{ text }}</span></article>
        </section>
      </div>

      <div v-if="page === 'usage' || page === 'overview'" class="rvd-tabs" data-reveal="after"><b>Week</b><span>Month</span><span>Year</span></div>
    </div>
  </div>
</template>

<style>
.rvd {
  --rvd-bg: #f7f7f7;
  --rvd-page: #fff;
  --rvd-card: #fff;
  --rvd-soft: #f7f7f7;
  --rvd-line: rgba(0, 0, 0, 0.07);
  --rvd-ink: rgba(0, 0, 0, 0.88);
  --rvd-text: rgba(0, 0, 0, 0.61);
  --rvd-faint: rgba(0, 0, 0, 0.45);
  --rvd-logo: #000;
  --rvd-on-logo: #fff;
  --rvd-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.05);
  --icon-stroke: 1.5;
  display: flex;
  box-sizing: border-box;
  width: 1440px;
  height: 820px;
  padding: 8px 8px 8px 0;
  overflow: hidden;
  border-radius: 20px;
  background: var(--rvd-bg);
  box-shadow: 0 0 0 0.5px var(--rvd-line), 0 24px 60px -24px rgba(0, 0, 0, 0.14);
  color: var(--rvd-ink);
  font-size: 13px;
  line-height: 20px;
  -webkit-font-smoothing: antialiased;
}
.dark .rvd {
  --rvd-bg: #141415;
  --rvd-page: #1a1a1c;
  --rvd-card: #1f1f21;
  --rvd-soft: #18181a;
  --rvd-line: rgba(255, 255, 255, 0.08);
  --rvd-ink: rgba(255, 255, 255, 0.92);
  --rvd-text: rgba(255, 255, 255, 0.64);
  --rvd-faint: rgba(255, 255, 255, 0.46);
  --rvd-logo: #fff;
  --rvd-on-logo: #000;
  --rvd-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
}
.rvd :is(h4, p) { margin: 0; font-weight: inherit; }
.rvd b { font-weight: 500; }
.rvd-rail { display: flex; flex: none; flex-direction: column; align-items: center; width: 48px; padding-top: 9px; color: var(--rvd-text); }
.rvd-rail :is(svg, .iconify) { width: 16px; height: 16px; }
.rvd-rail > span { display: grid; flex: none; place-items: center; width: 32px; height: 30px; }
.rvd-rail .rvd-logo { width: 22px; height: 22px; border-radius: 7px; background: var(--rvd-logo); color: var(--rvd-on-logo); }
.rvd-rail .rvd-find { height: 32px; margin: 16px 0 14px; border-radius: 9px; background: var(--rvd-card); box-shadow: var(--rvd-shadow); color: var(--rvd-faint); }
.rvd-rail .rvd-line { height: 1px; margin: 24px 0; background: var(--rvd-line); }
.rvd-page { position: relative; flex: 1 1 0; min-width: 0; overflow: hidden; border-radius: 14px; background: var(--rvd-page); box-shadow: 0 0 0 0.5px var(--rvd-line); }
.rvd-page > header { display: flex; align-items: center; gap: 10px; height: 48px; padding-inline: 20px; border-bottom: 1px solid var(--rvd-line); }
.rvd-page > header span { color: var(--rvd-faint); }
.rvd-body { display: grid; align-items: start; gap: 12px; padding: 18px 20px; }
.rvd-usage { grid-template-columns: 507px 520px; }
.rvd-overview { grid-template-columns: repeat(3, 300px); }
.rvd-wide { grid-column: span 2; }
.rvd-flow { width: 760px; }
.rvd-trace { width: 860px; }
.rvd-board { grid-template-columns: repeat(3, 280px); }
.rvd-card, .rvd-board section { padding: 14px 16px; border-radius: 12px; box-shadow: var(--rvd-shadow); background: var(--rvd-card); }
.rvd h4 { margin-bottom: 8px; font-weight: 500; }
.rvd h4 span { margin-inline-start: 6px; color: var(--rvd-faint); font-weight: 400; }
.rvd-card p { display: flex; align-items: center; gap: 10px; height: 46px; border-top: 1px solid var(--rvd-line); }
.rvd-card p > span:last-child { margin-inline-start: auto; color: var(--rvd-faint); }
.rvd-board section { display: grid; gap: 8px; padding: 10px; background: var(--rvd-soft); }
.rvd-board h4 { margin: 0 4px; }
.rvd-board article { display: grid; gap: 2px; padding: 12px; border-radius: 9px; background: var(--rvd-card); box-shadow: var(--rvd-shadow); }
.rvd-board article span { color: var(--rvd-faint); font-size: 12px; line-height: 16px; }
.rvd-tabs { position: absolute; top: 10px; inset-inline-start: 420px; display: flex; gap: 2px; color: var(--rvd-faint); font-size: 12px; }
.rvd-tabs > * { padding: 4px 8px; border-radius: 6px; }
.rvd-tabs b { background: var(--rvd-soft); color: var(--rvd-ink); }
</style>

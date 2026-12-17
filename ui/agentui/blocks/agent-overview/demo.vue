<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AgentOverview from './AgentOverview.vue'
import type { ActivityDay, ActivityTool } from '../../agents/tool-activity/ToolActivity.vue'
import type { TimeSlice } from '../../agents/agent-time-split/AgentTimeSplit.vue'
import type { BudgetModel, BudgetRun } from '../../agents/token-budget/TokenBudget.vue'
import type { LatencyPoint } from '../../agents/latency-range/LatencyRange.vue'

const open = () => {}

const tools: ActivityTool[] = [
  { id: 'search', name: 'Web search' },
  { id: 'code', name: 'Code runner' },
  { id: 'browser', name: 'Browser' },
  { id: 'email', name: 'Email' },
  { id: 'db', name: 'Database' },
]
const COUNTS: Record<string, number[]> = {
  search: [32, 86, 48, 49, 68, 61, 46, 70, 29, 79, 54, 97, 66, 8],
  code: [71, 59, 69, 60, 0, 67, 62, 30, 39, 37, 47, 23, 35, 8],
  browser: [16, 50, 0, 0, 0, 0, 0, 37, 41, 0, 34, 0, 0, 0],
  email: [9, 0, 0, 0, 5, 6, 0, 0, 0, 13, 0, 0, 15, 0],
  db: [0, 0, 31, 23, 12, 19, 31, 11, 0, 0, 0, 33, 0, 4],
}
const days: ActivityDay[] = Array.from({ length: 14 }, (_, i) => ({
  label: String(13 + i),
  counts: Object.fromEntries(tools.map(t => [t.id, COUNTS[t.id]![i]!])),
}))

const H = 3_600_000
const M = 60_000
const slices: TimeSlice[] = [
  { id: 'work', label: 'Working', ms: 24 * H + 42 * M },
  { id: 'tools', label: 'Tool calls', ms: 6 * H + 18 * M },
  { id: 'wait', label: 'Waiting on you', ms: 10 * H + 41 * M },
  { id: 'idle', label: 'Idle', ms: 3 * H + 39 * M },
]

const models: BudgetModel[] = [
  { id: 'opus', name: 'Opus 5.5' },
  { id: 'gpt', name: 'GPT-5' },
  { id: 'gemini', name: 'Gemini Pro' },
  { id: 'haiku', name: 'Haiku 5.5' },
]
const RUNS: [string, number][] = [
  ['gemini', 187104], ['opus', 157528], ['opus', 176892], ['opus', 154570], ['gpt', 190898], ['haiku', 68688],
  ['haiku', 99101], ['opus', 186099], ['opus', 150608], ['haiku', 62717], ['haiku', 117684], ['opus', 216735],
  ['opus', 222316], ['opus', 371000], ['gpt', 172539], ['opus', 204793], ['haiku', 135708], ['gpt', 166847],
  ['gpt', 140675], ['gpt', 124492], ['opus', 203454], ['opus', 163108], ['opus', 157583], ['haiku', 104347],
  ['opus', 215340], ['opus', 168577],
]
const runs: BudgetRun[] = RUNS.map(([model, tokens], i) => ({ id: String(i), label: `Run #${1200 + i}`, model, tokens }))

// p50, p95 per hour from 04:00 to 19:00; one slow hour at 15:00
const HOURS: [number, number, number][] = [
  [781, 2126, 189], [644, 1826, 205], [721, 1751, 270], [733, 1932, 302], [692, 1773, 349], [760, 2206, 443],
  [971, 2419, 584], [1086, 2705, 663], [1174, 3180, 807], [1140, 3176, 885], [1129, 3159, 778], [1059, 4300, 724],
  [1011, 2776, 552], [859, 2146, 451], [737, 1978, 372], [662, 2042, 311],
]
const points: LatencyPoint[] = HOURS.map(([p50, p95, n], i) => ({ label: String(4 + i).padStart(2, '0'), p50, p95, runs: n }))

// The migration moves on and lands; the clock before the next run ticks
const TOTAL = 846_000
const progress = ref(0.214)
const now = ref(8 * 60 + 58)
const win = ref<[number, number]>([9 * 60, 10 * 60])
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    progress.value = progress.value >= 1 ? 0.214 : Math.min(1, progress.value + 0.004)
    now.value = now.value >= 10 * 60 + 20 ? 8 * 60 + 40 : now.value + 0.05
  }, 250)
})
onBeforeUnmount(() => clearInterval(timer))

const transit = computed(() => ({
  title: 'Customer migration',
  from: { code: 'Postgres', label: 'prod-eu-1' },
  to: { code: 'Supabase', label: 'eu-central-1' },
  progress: progress.value,
  eta: (1 - progress.value) * TOTAL,
  took: TOTAL,
  status: progress.value >= 1 ? 'done' as const : 'running' as const,
  agent: { id: 'migrator', name: 'Migrator' },
  onAction: open,
}))
const runWindow = computed(() => ({
  title: 'Next run',
  range: [8 * 60 + 30, 11 * 60 + 30] as [number, number],
  start: win.value[0],
  end: win.value[1],
  now: Math.floor(now.value),
  onChange: (s: number, e: number) => (win.value = [s, e]),
  agent: { id: 'indexer', name: 'Indexer' },
  label: 'Reindex search',
  onAction: open,
}))
</script>

<template>
  <AgentOverview
    :activity="{ title: 'Tool calls', tools, days, onAction: open }"
    :time-split="{ title: 'Time this week', slices, onAction: open }"
    :budget="{ title: 'Tokens per run', runs, limit: 250_000, models, onAction: open }"
    :latency="{ title: 'Response time', points, target: 2500, onAction: open }"
    :transit="transit"
    :window="runWindow"
  />
</template>

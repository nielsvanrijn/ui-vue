<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AgentOverview from './AgentOverview.vue'
import type { ActivityDay, ActivityTool } from '../../agents/tool-activity/ToolActivity.vue'
import type { TimeSlice } from '../../agents/agent-time-split/AgentTimeSplit.vue'
import type { BudgetModel, BudgetRun } from '../../agents/token-budget/TokenBudget.vue'
import type { LatencyPoint } from '../../agents/latency-range/LatencyRange.vue'

// Laid out at 1012px and zoomed to the preview, as the original does; narrow previews stack the cards at full size
const WIDTH = 1012
const frame = ref<HTMLElement>()
// Start at the full-width zoom so the server render matches the first frame
const zoom = ref(774 / WIDTH)
const fixed = ref(true)
let ro: ResizeObserver | undefined

// Every card runs the same live loop as on its own page
const open = () => {}
const timers: ReturnType<typeof setTimeout>[] = []

// --- Tool activity: today's calls come in batches of four; after a busy day it starts over
const tools: ActivityTool[] = [
  { id: 'search', name: 'Web search' },
  { id: 'code', name: 'Code runner' },
  { id: 'browser', name: 'Browser' },
  { id: 'email', name: 'Email' },
  { id: 'db', name: 'Database' },
]
const COUNTS: Record<string, number[]> = {
  search: [32, 86, 48, 49, 68, 61, 46, 70, 29, 79, 54, 97, 66, 0],
  code: [71, 59, 69, 60, 0, 67, 62, 30, 39, 37, 47, 23, 35, 0],
  browser: [16, 50, 0, 0, 0, 0, 0, 37, 41, 0, 34, 0, 0, 0],
  email: [9, 0, 0, 0, 5, 6, 0, 0, 0, 13, 0, 0, 15, 0],
  db: [0, 0, 31, 23, 12, 19, 31, 11, 0, 0, 0, 33, 0, 0],
}
const freshDays = (): ActivityDay[] => Array.from({ length: 14 }, (_, i) => ({
  label: String(13 + i),
  counts: Object.fromEntries(tools.map(t => [t.id, COUNTS[t.id]![i]!])),
}))
const days = ref(freshDays())
const CYCLE = ['search', 'search', 'code', 'search', 'db', 'code', 'search', 'browser', 'code', 'search', 'db', 'search', 'code', 'browser', 'search']
const TICKS = 90
let tick = 0
function callStep() {
  if (tick === TICKS) {
    tick = 0
    days.value = freshDays()
  }
  else {
    const id = CYCLE[tick++ % CYCLE.length]!
    const last = days.value.at(-1)!
    days.value = [...days.value.slice(0, -1), { ...last, counts: { ...last.counts, [id]: (last.counts[id] ?? 0) + 4 } }]
  }
  timers[0] = setTimeout(callStep, tick === TICKS ? 5500 : 700)
}

// --- Time split: three steps in ten it waits on you, otherwise it works
const H = 3_600_000
const M = 60_000
let splitStep = 0
const waiting = ref(false)
const work = ref(24 * H + 28 * M)
const toolTime = ref(6 * H + 12 * M)
const wait = ref(10 * H + 41 * M)
const slices = computed<TimeSlice[]>(() => [
  { id: 'work', label: 'Working', ms: work.value },
  { id: 'tools', label: 'Tool calls', ms: toolTime.value },
  { id: 'wait', label: 'Waiting on you', ms: wait.value },
  { id: 'idle', label: 'Idle', ms: 3 * H + 39 * M },
])
function splitTick() {
  splitStep++
  toolTime.value += 3 * M
  waiting.value = [7, 8, 9].includes(((splitStep - 1) % 10) + 1)
  if (waiting.value) wait.value += 6 * M
  else work.value = 24 * H + 28 * M + splitStep * 7 * M
}

// --- Token budget: a new run every couple of seconds
const models: BudgetModel[] = [
  { id: 'opus', name: 'Opus 5.5' },
  { id: 'gpt', name: 'GPT-5' },
  { id: 'gemini', name: 'Gemini Pro' },
  { id: 'haiku', name: 'Haiku 5.5' },
]
const PATTERN: [string, number][] = [
  ['gemini', 187104], ['opus', 157528], ['opus', 176892], ['opus', 154570], ['gpt', 190898], ['haiku', 68688],
  ['haiku', 99101], ['opus', 186099], ['opus', 150608], ['haiku', 62717], ['haiku', 117684], ['opus', 216735],
  ['opus', 222316], ['opus', 371000], ['gpt', 172539], ['opus', 204793], ['haiku', 135708], ['gpt', 166847],
  ['gpt', 140675], ['gpt', 124492], ['opus', 203454], ['opus', 163108], ['opus', 157583], ['haiku', 104347],
  ['opus', 215340], ['opus', 168577], ['opus', 217684], ['opus', 153175], ['gpt', 120809], ['gpt', 179124],
  ['opus', 198488], ['opus', 151612], ['gpt', 121869], ['gemini', 123878], ['opus', 170976], ['gpt', 186211],
  ['opus', 169749], ['haiku', 116121], ['haiku', 81914], ['gpt', 135374], ['gemini', 156746], ['opus', 177729],
  ['haiku', 123934], ['gpt', 121925], ['opus', 220809], ['haiku', 103621], ['gemini', 136490], ['haiku', 96758],
  ['gemini', 124715], ['gpt', 161434], ['gpt', 131970], ['gemini', 126836], ['gpt', 162941], ['haiku', 97818],
  ['gpt', 166679], ['opus', 187159], ['gemini', 182695], ['opus', 165954], ['opus', 180463], ['opus', 215842],
  ['gpt', 168186], ['gpt', 134258], ['gpt', 147762], ['opus', 180351], ['haiku', 80017], ['opus', 202784],
  ['opus', 152896], ['gpt', 184927], ['gpt', 294014], ['opus', 166847], ['gpt', 343112], ['opus', 195474],
  ['gpt', 147427], ['gemini', 178621], ['gpt', 182528], ['opus', 327631], ['haiku', 61368], ['opus', 164469],
  ['gpt', 174363], ['gpt', 182997], ['gpt', 158482], ['opus', 166170], ['opus', 201021], ['opus', 191504],
]
const RUNS = 26
const budgetRun = (n: number): BudgetRun => {
  const [model, tokens] = PATTERN[n < PATTERN.length ? n : RUNS + ((n - RUNS) % (PATTERN.length - RUNS))]!
  return { id: String(n), label: `Run #${1200 + n}`, model, tokens }
}
let runCursor = 0
const runs = ref<BudgetRun[]>(Array.from({ length: RUNS }, () => budgetRun(runCursor++)))

// --- Latency: a new hour comes in; one slow hour at 15:00
const DAY: [number, number, number][] = [
  [631, 1544, 227], [781, 2126, 189], [644, 1826, 205], [721, 1751, 270], [733, 1932, 302], [692, 1773, 349],
  [760, 2206, 443], [971, 2419, 584], [1086, 2705, 663], [1174, 3180, 807], [1140, 3176, 885], [1129, 3159, 778],
  [1059, 4300, 724], [1011, 2776, 552], [859, 2146, 451], [737, 1978, 372], [662, 2042, 311], [753, 1981, 241],
  [654, 1652, 204], [638, 1714, 176], [720, 1811, 158], [767, 1792, 142], [662, 1892, 131], [772, 1690, 166],
]
const hour = (k: number): LatencyPoint => {
  const [p50, p95, n] = DAY[k % 24]!
  return { label: String((3 + k) % 24).padStart(2, '0'), p50, p95, runs: n }
}
const HOURS = 16
let nextHour = HOURS
const points = ref<LatencyPoint[]>(Array.from({ length: HOURS }, (_, k) => hour(k)))

// --- Transit: 14m 06s played back in under 14 seconds, holds on Done, then starts over
const TOTAL = 846_000
const HOLD = 3_600
const START = 0.01
const progressAt = (s: number) => START + 0.0585 * s + 0.00103 * s * s
const progress = ref(START)
const landed = ref(false)
let transitT0 = 0
let landedAt = 0
function transitTick() {
  const t = performance.now()
  if (landed.value) {
    if (t - landedAt < HOLD) return
    transitT0 = t
    landed.value = false
    progress.value = START
    return
  }
  progress.value = Math.min(1, progressAt((t - transitT0) / 1000))
  if (progress.value >= 1) {
    landed.value = true
    landedAt = t
  }
}

// --- Run window: now runs from 08:40 to 10:19 at five minutes a second, then starts over
const FROM = 8 * 60 + 40
const TO = 10 * 60 + 19
const win = ref<[number, number]>([9 * 60, 10 * 60])
const now = ref(FROM)

onMounted(() => {
  ro = new ResizeObserver(() => {
    const w = frame.value?.clientWidth ?? WIDTH
    fixed.value = w >= 600
    zoom.value = fixed.value ? Math.min(1, w / WIDTH) : 1
  })
  if (frame.value) ro.observe(frame.value)
  transitT0 = performance.now()
  timers[0] = setTimeout(callStep, 700)
  timers.push(
    setInterval(splitTick, 1400),
    setInterval(() => (runs.value = [...runs.value.slice(1), budgetRun(runCursor++)]), 2200),
    setInterval(() => (points.value = [...points.value.slice(1), hour(nextHour++)]), 2800),
    setInterval(transitTick, 200),
    setInterval(() => (now.value = now.value >= TO ? FROM : now.value + 1), 200),
  )
})
onBeforeUnmount(() => {
  timers.forEach(t => clearTimeout(t))
  ro?.disconnect()
})

const transit = computed(() => ({
  title: 'Customer migration',
  from: { code: 'Postgres', label: 'prod-eu-1' },
  to: { code: 'Supabase', label: 'eu-central-1' },
  progress: progress.value,
  eta: (1 - progress.value) * TOTAL,
  took: TOTAL,
  status: landed.value ? 'done' as const : 'running' as const,
  agent: { id: 'migrator', name: 'Migrator' },
  onAction: open,
}))
const runWindow = computed(() => ({
  title: 'Next run',
  range: [8 * 60 + 30, 11 * 60 + 30] as [number, number],
  start: win.value[0],
  end: win.value[1],
  now: now.value,
  onChange: (s: number, e: number) => (win.value = [s, e]),
  agent: { id: 'indexer', name: 'Indexer' },
  label: 'Reindex search',
  onAction: open,
}))
</script>

<template>
  <div ref="frame" class="mx-auto w-full max-w-[774px] py-9">
    <div :style="fixed ? { width: `${WIDTH}px`, zoom } : undefined">
      <AgentOverview
        :activity="{ title: 'Tool calls', tools, days, onAction: open }"
        :time-split="{ title: 'Time this week', slices, live: !waiting, onAction: open }"
        :budget="{ title: 'Tokens per run', runs, limit: 250_000, models, onAction: open }"
        :latency="{ title: 'Response time', points, target: 2500, onAction: open }"
        :transit="transit"
        :window="runWindow"
      />
    </div>
  </div>
</template>

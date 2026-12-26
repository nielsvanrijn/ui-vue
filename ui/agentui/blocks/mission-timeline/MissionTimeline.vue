<script lang="ts">
import type { LaneTaskStatus, LaneTool } from '../../agents/agent-lanes/AgentLanes.vue'
import type { RecapEvent, RecapKind } from '../../agents/agent-recap/recap'

export type MissionStatus = 'running' | 'waiting' | 'failed' | 'done' | 'idle'
export type MissionFilter = 'all' | 'running' | 'waiting' | 'failed'

export interface MissionTask {
  id: string
  title: string
  status: LaneTaskStatus
  /** Epoch ms */
  start: number
  /** Epoch ms – without it the block reaches "now" */
  end?: number
  /** Up to three apps it works in – falls back to the agent's tools */
  tools?: LaneTool[]
  /** Two or three short points for the block's tooltip */
  summary?: string[]
}

export interface MissionAgent {
  id: string
  name: string
  model?: string
  /** Iconify name for the avatar tile */
  avatar?: string
  /** Tint of the avatar icon */
  color?: string
  status: MissionStatus
  /** What it is on – the title of its inbox card */
  task: string
  /** The question for a waiting agent */
  ask?: string
  /** What went wrong for a failed agent */
  error?: string
  cost?: number
  /** Epoch ms */
  started?: number
  ended?: number
  tools?: LaneTool[]
  tasks?: MissionTask[]
  children?: MissionAgent[]
}

/** An Agent Recap event plus the id of the agent it belongs to */
export type MissionEvent = Omit<RecapEvent, 'at'> & { agent: string, at: number }

const MIN = 60_000

const FILTERS: { kind: MissionFilter, label: string }[] = [
  { kind: 'all', label: 'All' },
  { kind: 'running', label: 'Running' },
  { kind: 'waiting', label: 'Needs you' },
  { kind: 'failed', label: 'Failed' },
]

function matches(f: MissionFilter, s: MissionStatus) {
  if (f === 'all') return true
  if (f === 'waiting') return s === 'waiting' || s === 'failed'
  return s === f
}

function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
  const h = Math.floor(s / 3600)
  return `${h}h ${String(Math.floor(s / 60) % 60).padStart(2, '0')}m`
}

function spanLabel(ms: number) {
  const m = Math.max(0, Math.round(ms / MIN))
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`
}

const SPARK = 'M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z'
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import AgentLanes, { type LaneAgent, type LaneTask } from '../../agents/agent-lanes/AgentLanes.vue'

export interface MissionTimelineProps {
  agents: MissionAgent[]
  events: MissionEvent[]
  /** When you last looked (epoch ms) – the curve starts here */
  since: number
  /** A clock you control – otherwise real time */
  now?: number
  /** How far back the lanes reach, in ms */
  span?: number
  /** For v-model:filter */
  filter?: MissionFilter
  defaultFilter?: MissionFilter
  title?: string
}

const props = withDefaults(defineProps<MissionTimelineProps>(), {
  span: 30 * MIN,
  filter: undefined,
  defaultFilter: 'all',
  title: 'Mission timeline',
})
const emit = defineEmits<{
  'update:filter': [filter: MissionFilter]
  'approve': [agent: MissionAgent]
  'reject': [agent: MissionAgent]
  'retry': [agent: MissionAgent]
}>()

const uid = useId()
const tick = ref(0)
const nowMs = computed(() => props.now ?? (tick.value || props.since))

// --- Answers hold until the agent's status changes in the data
type Answer = { status: MissionStatus, from: MissionStatus, at: number }
const answers = ref<Record<string, Answer>>({})

const flat = computed(() => {
  const out: { agent: MissionAgent, status: MissionStatus, answer?: Answer }[] = []
  const walk = (list: MissionAgent[]) => list.forEach((a) => {
    const answer = answers.value[a.id]
    out.push({ agent: a, status: answer?.status ?? a.status, answer })
    if (a.children) walk(a.children)
  })
  walk(props.agents)
  return out
})
watch(() => flat.value.map(x => `${x.agent.id}:${x.agent.status}`).join(), () => {
  const next = { ...answers.value }
  for (const { agent } of flat.value) {
    if (next[agent.id] && next[agent.id]!.from !== agent.status) delete next[agent.id]
  }
  answers.value = next
})

function answer(agent: MissionAgent, status: MissionStatus) {
  const from = flat.value.find(x => x.agent.id === agent.id)?.agent.status ?? agent.status
  answers.value = { ...answers.value, [agent.id]: { status, from, at: nowMs.value } }
}
function approve(agent: MissionAgent) {
  answer(agent, 'running')
  emit('approve', agent)
}
function reject(agent: MissionAgent) {
  answer(agent, 'failed')
  emit('reject', agent)
}
function retry(agent: MissionAgent) {
  answer(agent, 'running')
  emit('retry', agent)
}

// --- Filter
const filterState = ref<MissionFilter>(props.defaultFilter)
const current = computed(() => props.filter ?? filterState.value)
function setFilter(f: MissionFilter) {
  if (props.filter === undefined) filterState.value = f
  emit('update:filter', f)
}
const counts = computed(() => Object.fromEntries(FILTERS.map(f => [f.kind, flat.value.filter(x => matches(f.kind, x.status)).length])) as Record<MissionFilter, number>)
const chips = ref<HTMLButtonElement[]>([])

// The fill slides to the picked chip and takes its width; before mount the chip itself is filled
const seg = ref<HTMLElement>()
const fill = ref<{ x: number, w: number } | null>(null)
function placeFill() {
  const el = chips.value[FILTERS.findIndex(f => f.kind === current.value)]
  if (el) fill.value = { x: el.offsetLeft, w: el.offsetWidth }
}
let segRo: ResizeObserver | undefined
onMounted(() => {
  placeFill()
  segRo = new ResizeObserver(placeFill)
  if (seg.value) segRo.observe(seg.value)
  watch([current, counts], () => nextTick(placeFill))
})
onBeforeUnmount(() => segRo?.disconnect())

function onFilterKey(e: KeyboardEvent) {
  const i = FILTERS.findIndex(f => f.kind === current.value)
  const n = FILTERS.length
  const next = e.key === 'ArrowRight' || e.key === 'ArrowDown'
    ? (i + 1) % n
    : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
      ? (i - 1 + n) % n
      : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
  if (next < 0) return
  e.preventDefault()
  setFilter(FILTERS[next]!.kind)
  nextTick(() => chips.value[next]?.focus())
}

const visible = computed(() => flat.value.filter(x => matches(current.value, x.status)))
const visibleIds = computed(() => new Set(visible.value.map(x => x.agent.id)))

// --- Lanes
const laneAgents = computed<LaneAgent[]>(() => visible.value.map(({ agent: a }) => ({ id: a.id, name: a.name, model: a.model, avatar: a.avatar, color: a.color })))
const laneTasks = computed<LaneTask[]>(() => visible.value.flatMap(({ agent: a, answer: ans }) => (a.tasks ?? []).map((t) => {
  let status = t.status
  let end = t.end
  if (ans?.status === 'running' && (t.status === 'waiting' || (t.status === 'failed' && ans.from === 'failed'))) {
    status = 'running'
    end = undefined
  }
  else if (ans?.status === 'failed' && t.status === 'waiting') {
    status = 'failed'
    end = ans.at
  }
  return { id: t.id, agentId: a.id, title: t.title, status, start: t.start, end, tools: t.tools ?? a.tools, summary: t.summary, ask: t.status === 'waiting' ? a.ask : undefined }
})))
function byLane(t: LaneTask) {
  return flat.value.find(x => x.agent.id === t.agentId)?.agent
}

// --- Curve
const allEvents = computed(() => props.events.map((e) => {
  const ans = answers.value[e.agent]
  let kind: RecapKind = e.kind
  if (ans && e.kind === 'needs') kind = ans.status === 'failed' ? 'failed' : 'done'
  return { ...e, kind }
}))
const events = computed(() => allEvents.value.filter(e => visibleIds.value.has(e.agent)).sort((a, b) => a.at - b.at))
const totals = computed(() => ({
  done: events.value.filter(e => e.kind === 'done').length,
  needs: events.value.filter(e => e.kind === 'needs').length,
  failed: events.value.filter(e => e.kind === 'failed').length,
}))
const length = computed(() => Math.max(MIN, nowMs.value - props.since))
const xOf = (t: number) => Math.min(1, Math.max(0, (t - props.since) / length.value))

const N = 240
const SIGMA = 0.025
const chart = computed(() => {
  const peaks = events.value.map(e => ({
    id: e.id,
    kind: e.kind,
    x: xOf(e.at),
    h: Math.min(0.86, 0.374 + 0.11 * Math.log(e.count ?? 1) + (e.kind === 'done' ? 0 : 0.035)),
  }))
  // A smooth maximum: close peaks merge without stacking up
  const at = (x: number) => peaks.reduce((s, p) => s + (p.h * Math.exp(-((x - p.x) ** 2) / (2 * SIGMA ** 2))) ** 4, 0) ** 0.25
  const Y = (v: number) => (0.958 - Math.min(0.9, v)) * 100
  const pts = Array.from({ length: N + 1 }, (_, i) => [(i / N) * 1000, Y(at(i / N))] as const)
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(2)}`).join('')
  const hours: number[] = []
  for (let t = Math.ceil(props.since / 3_600_000) * 3_600_000; t < nowMs.value; t += 3_600_000) hours.push(xOf(t) * 1000)
  return { line, area: `${line}L1000,100L0,100Z`, dots: peaks.map(p => ({ ...p, y: Y(at(p.x)) })), hours }
})
const fmtTime = (t: number) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

const chartEl = ref<HTMLElement>()
const pointed = ref<string | null>(null)
function onMove(ev: PointerEvent) {
  const box = chartEl.value?.getBoundingClientRect()
  if (!box?.width) return
  const x = (ev.clientX - box.left) / box.width
  let best: { id: string, x: number } | null = null
  for (const d of chart.value.dots) {
    if (Math.abs(d.x - x) * box.width < 20 && (!best || Math.abs(d.x - x) < Math.abs(best.x - x))) best = d
  }
  pointed.value = best?.id ?? null
}
const pointedDot = computed(() => chart.value.dots.find(d => d.id === pointed.value))
const pointedEvent = computed(() => events.value.find(e => e.id === pointed.value))
const focusAgent = computed(() => pointedEvent.value?.agent ?? null)

// --- Inbox
const inbox = computed(() => visible.value.filter(x => x.status === 'waiting' || x.status === 'failed'))
const openId = ref<string | null>(null)
function waited(x: { agent: MissionAgent, answer?: Answer }) {
  const t = x.agent.tasks?.find(k => k.status === 'waiting' && !k.end)?.start ?? x.agent.started
  return t != null ? clock(nowMs.value - t) : ''
}
const sr = computed(() => {
  const w = inbox.value.filter(x => x.status === 'waiting').length
  const f = inbox.value.length - w
  return `${w} waiting for you, ${f} failed`
})

// --- The row keeps the height it had with every agent, so a filter doesn't make things jump
const main = ref<HTMLElement>()
const rowMin = ref(0)
watch(() => props.agents, () => (rowMin.value = 0))

let timer: ReturnType<typeof setInterval> | undefined
let ro: ResizeObserver | undefined
onMounted(() => {
  tick.value = Date.now()
  timer = setInterval(() => (tick.value = Date.now()), 1000)
  if (main.value && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(([e]) => {
      const h = (e?.target as HTMLElement | undefined)?.offsetHeight ?? 0
      if (h > rowMin.value) rowMin.value = Math.ceil(h)
    })
    ro.observe(main.value.firstElementChild ?? main.value)
  }
})
onBeforeUnmount(() => {
  clearInterval(timer)
  ro?.disconnect()
})
</script>

<template>
  <section class="mtl @container grid min-w-0 gap-4 text-[13px] leading-5" :aria-label="title">
    <header class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h2 class="mtl-fg m-0 min-w-0 flex-1 truncate text-[15px] leading-[22px] font-medium">
        {{ title }}
      </h2>
      <div ref="seg" role="radiogroup" aria-label="Show agents" class="mtl-seg relative flex gap-0.5 rounded-[9px] p-0.5" :data-fill="fill ? '' : undefined" @keydown="onFilterKey">
        <span v-if="fill" class="mtl-fill" aria-hidden="true" :style="{ width: `${fill.w}px`, transform: `translateX(${fill.x}px)` }" />
        <button
          v-for="f in FILTERS"
          :key="f.kind"
          ref="chips"
          type="button"
          role="radio"
          :aria-checked="current === f.kind"
          :tabindex="current === f.kind ? 0 : -1"
          class="mtl-chip relative flex h-7 cursor-pointer items-center gap-1.5 rounded-[7px] px-2.5 text-[12.5px] leading-5 font-medium whitespace-nowrap"
          @click="setFilter(f.kind)"
        >
          {{ f.label }}<span class="mtl-faint tabular-nums">{{ counts[f.kind] }}</span>
        </button>
      </div>
    </header>

    <!-- Since you looked -->
    <section class="mtl-card rounded-[14px] px-4 pt-4 pb-3" :aria-labelledby="`${uid}-since`">
      <header class="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div class="min-w-0">
          <h3 :id="`${uid}-since`" class="mtl-strong m-0 text-[13px] leading-5 font-medium">
            Since you looked
          </h3>
          <p class="mtl-dim mt-0.5 mb-0 flex items-center gap-1.5 text-xs leading-[18px]">
            Since {{ fmtTime(since) }}
            <span class="mtl-pill rounded-[5px] px-1.5 text-[11.5px] font-medium tabular-nums">{{ spanLabel(length) }}</span>
          </p>
        </div>
        <ul class="mtl-dim m-0 flex list-none flex-wrap items-center gap-x-3 gap-y-1 p-0 pt-1 text-xs leading-4 tabular-nums" aria-label="Summary">
          <li class="flex items-center gap-[5px]">
            <svg class="size-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="5.75" /><path d="m5.6 8.1 1.7 1.7 3.2-3.4" /></svg>
            <b class="mtl-fg font-medium">{{ totals.done }}</b> done
          </li>
          <li class="flex items-center gap-[5px]">
            <svg class="size-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="5.25" r="2.5" /><path d="M3.25 13.25c.6-2.3 2.5-3.75 4.75-3.75s4.15 1.45 4.75 3.75" /></svg>
            <b class="mtl-fg font-medium">{{ totals.needs }}</b> {{ totals.needs === 1 ? 'needs' : 'need' }} you
          </li>
          <li class="flex items-center gap-[5px]">
            <svg class="size-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.13 2.75a1 1 0 0 1 1.74 0l5.2 9a1 1 0 0 1-.87 1.5H2.8a1 1 0 0 1-.87-1.5Z" /><path d="M8 6.5v2.75M8 11.2v.05" /></svg>
            <b class="mtl-fg font-medium">{{ totals.failed }}</b> failed
          </li>
        </ul>
      </header>

      <div ref="chartEl" class="relative mt-3.5 h-24 touch-none" aria-hidden="true" @pointermove="onMove" @pointerleave="pointed = null">
        <svg class="absolute inset-0 size-full overflow-visible" viewBox="0 0 1000 100" preserveAspectRatio="none">
          <defs>
            <linearGradient :id="`${uid}-fade`" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
              <stop offset="0" stop-color="var(--mtl-area)" />
              <stop offset="1" stop-color="var(--mtl-area)" stop-opacity="0" />
            </linearGradient>
          </defs>
          <g stroke="var(--mtl-grid)">
            <line v-for="y in [0.52, 25, 50, 75, 99.48]" :key="y" x1="0" x2="1000" :y1="y" :y2="y" vector-effect="non-scaling-stroke" />
            <line v-for="x in chart.hours" :key="x" :x1="x" :x2="x" y1="0" y2="100" vector-effect="non-scaling-stroke" />
          </g>
          <path :d="chart.area" :fill="`url(#${uid}-fade)`" />
          <path :d="chart.line" fill="none" stroke="var(--mtl-line)" stroke-width="1.5" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
          <line v-if="pointedDot" :x1="pointedDot.x * 1000" :x2="pointedDot.x * 1000" y1="0" y2="100" stroke="var(--mtl-line)" stroke-opacity="0.5" vector-effect="non-scaling-stroke" />
        </svg>
        <span
          v-for="d in chart.dots"
          :key="d.id"
          class="mtl-dot absolute size-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full"
          :data-kind="d.kind"
          :data-on="pointed === d.id || undefined"
          :style="{ left: `${d.x * 100}%`, top: `${d.y}%` }"
        />
        <div
          v-if="pointedDot && pointedEvent"
          class="pointer-events-none absolute z-10 -translate-x-1/2 rounded-md bg-inverted px-2 py-[3px] text-xs leading-[18px] whitespace-nowrap text-inverted shadow-md"
          :style="{ left: `${Math.min(88, Math.max(12, pointedDot.x * 100))}%`, top: `calc(${pointedDot.y}% - 32px)` }"
        >
          {{ fmtTime(pointedEvent.at) }} · {{ pointedEvent.title }}
        </div>
      </div>
      <div class="mtl-faint mt-1 flex justify-between text-[10.5px] leading-[14px] tabular-nums" aria-hidden="true">
        <span>{{ fmtTime(since) }}</span>
        <span>{{ fmtTime(nowMs) }}</span>
      </div>
    </section>

    <div class="grid items-stretch gap-4 @min-[860px]:grid-cols-[1fr_340px]" :style="{ minHeight: rowMin ? `${rowMin}px` : undefined }">
      <div ref="main" class="min-w-0">
        <AgentLanes
          :agents="laneAgents"
          :tasks="laneTasks"
          :now="nowMs"
          :span="span"
          :highlight="focusAgent"
          show-zero-running
          :name-width="196"
          :on-approve="(t: LaneTask) => { const a = byLane(t); if (a) approve(a) }"
          :on-reject="(t: LaneTask) => { const a = byLane(t); if (a) reject(a) }"
        />
      </div>

      <aside class="mtl-tray flex min-h-60 min-w-0 flex-col rounded-[14px] p-1" :aria-labelledby="`${uid}-inbox`">
        <span class="sr-only" role="status" aria-live="polite">{{ sr }}</span>
        <header class="grid h-[34px] shrink-0 grid-cols-[20px_auto_1fr] items-center gap-1 ps-2.5 pe-2">
          <svg class="mtl-info size-3.5 opacity-70" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><path :d="SPARK" /><circle cx="11.6" cy="11.4" r="1.1" opacity="0.55" /></svg>
          <h3 :id="`${uid}-inbox`" class="mtl-dim2 m-0 truncate text-[11px] leading-5 font-medium tracking-[0.08em] uppercase">
            Needs you
          </h3>
          <span class="mtl-badge grid h-[18px] min-w-5 place-items-center justify-self-start rounded-md px-[5px] text-[11px] leading-5 font-medium tabular-nums">{{ inbox.length }}</span>
        </header>
        <ul class="m-0 grid list-none content-start gap-1.5 p-0">
          <li
            v-for="x in inbox"
            :key="x.agent.id"
            class="mtl-icard rounded-[10px]"
            :data-status="x.status"
            :data-open="openId === x.agent.id || undefined"
            :data-mtl-faded="focusAgent && focusAgent !== x.agent.id ? '' : undefined"
          >
            <button
              type="button"
              class="grid w-full cursor-pointer gap-1 rounded-[10px] px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              :aria-expanded="openId === x.agent.id"
              :aria-controls="`${uid}-i-${x.agent.id}`"
              @click="openId = openId === x.agent.id ? null : x.agent.id"
              @keydown.esc="openId = null"
            >
              <span class="flex min-w-0 items-center gap-2">
                <span class="mtl-tone grid h-5 w-4 shrink-0 place-items-center">
                  <svg class="size-3.5" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><path :d="SPARK" /><circle cx="11.6" cy="11.4" r="1.1" opacity="0.55" /></svg>
                </span>
                <span class="mtl-fg2 truncate text-[13px] leading-[18px] font-medium" dir="auto">{{ x.agent.task }}</span>
              </span>
              <span v-if="x.status === 'waiting' ? x.agent.ask : x.agent.error" class="mtl-muted line-clamp-2 text-xs leading-4" dir="auto">
                {{ x.status === 'waiting' ? x.agent.ask : x.agent.error }}
              </span>
              <span class="mtl-muted mt-0.5 flex items-center gap-2 text-[12.5px] leading-4 tabular-nums">
                <span class="mtl-tone mtl-state grid size-3 shrink-0 place-items-center" aria-hidden="true">
                  <svg v-if="x.status === 'failed'" class="size-3" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.8" fill="currentColor" /><path class="mtl-cut" d="M6 3.6v2.8M6 8.3v.1" stroke-width="1.5" stroke-linecap="round" /></svg>
                  <svg v-else class="size-3" viewBox="0 0 12 12" fill="currentColor"><path d="M6 1.6 11 10.2H1Z" /></svg>
                </span>
                {{ x.status === 'failed' ? 'Failed' : `Waiting for you · ${waited(x)}` }}
              </span>
            </button>
            <div :id="`${uid}-i-${x.agent.id}`" class="mtl-fold grid" :data-open="openId === x.agent.id || undefined" :inert="openId !== x.agent.id || undefined">
              <div class="min-h-0 overflow-hidden">
                <div class="mtl-more mx-2.5 mb-2.5 flex items-center gap-2.5 rounded-lg py-1.5 ps-2.5 pe-1.5">
                  <span class="mtl-dim2 min-w-0 flex-1 truncate text-xs leading-5" dir="auto">{{ x.status === 'failed' ? `Stopped in ${x.agent.name}` : `Asked by ${x.agent.name}` }}</span>
                  <span class="flex shrink-0 gap-1.5">
                    <template v-if="x.status === 'waiting'">
                      <button type="button" class="mtl-btn" @click="reject(x.agent)">Reject</button>
                      <button type="button" class="mtl-btn" data-solid @click="approve(x.agent)">Approve</button>
                    </template>
                    <button v-else type="button" class="mtl-btn" data-solid @click="retry(x.agent)">Retry</button>
                  </span>
                </div>
              </div>
            </div>
          </li>
        </ul>
      </aside>
    </div>
  </section>
</template>

<style>
.mtl {
  --mtl-fg: rgb(0 0 0 / 0.88);
  --mtl-strong: var(--ui-text-highlighted);
  --mtl-text: rgb(0 0 0 / 0.61);
  --mtl-dim: rgb(0 0 0 / 0.45);
  --mtl-faint: rgb(0 0 0 / 0.27);
  --mtl-card: var(--ui-bg);
  --mtl-shadow: 0 0 0 1px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.05);
  --mtl-seg: rgb(0 0 0 / 0.05);
  --mtl-seg-on: var(--ui-bg);
  --mtl-seg-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.06);
  --mtl-pill: rgb(0 0 0 / 0.05);
  --mtl-line: rgb(0 0 0 / 0.5);
  --mtl-area: rgb(0 0 0 / 0.075);
  --mtl-grid: rgb(0 0 0 / 0.05);
  --mtl-done: rgb(0 0 0 / 0.55);
  --mtl-needs: #f28a2e;
  --mtl-failed: #f04438;
  --mtl-waiting: #e8b000;
  --mtl-info: #4fb0fe;
  /* Inbox */
  --mtl-tray: #f4f4f5;
  --mtl-icard: #fff;
  --mtl-iline: #e9e9ec;
  --mtl-iline-open: #dcdce1;
  --mtl-lift: 0 4px 14px -6px rgb(166 81 240 / 0.12);
  --mtl-fg2: #1c1c1f;
  --mtl-muted: #55555c;
  --mtl-dim2: #8e8e96;
  --mtl-badge: rgb(166 81 240 / 0.06);
  --mtl-more: rgb(0 0 0 / 0.05);
  color: var(--mtl-fg);
}
.dark .mtl,
[data-theme="dark"] .mtl {
  --mtl-fg: rgb(255 255 255 / 0.9);
  --mtl-text: rgb(255 255 255 / 0.62);
  --mtl-dim: rgb(255 255 255 / 0.45);
  --mtl-faint: rgb(255 255 255 / 0.28);
  --mtl-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --mtl-shadow: 0 0 0 1px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --mtl-seg: rgb(255 255 255 / 0.07);
  --mtl-seg-on: #2a2a2e;
  --mtl-seg-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --mtl-pill: rgb(255 255 255 / 0.08);
  --mtl-line: rgb(255 255 255 / 0.5);
  --mtl-area: rgb(255 255 255 / 0.1);
  --mtl-grid: rgb(255 255 255 / 0.05);
  --mtl-done: rgb(255 255 255 / 0.65);
  --mtl-needs: #f2a15c;
  --mtl-failed: #ff6b5f;
  --mtl-waiting: #e6c24d;
  --mtl-tray: #161618;
  --mtl-icard: #1e1e21;
  --mtl-iline: #2c2c31;
  --mtl-iline-open: #3a3a40;
  --mtl-lift: 0 6px 18px -8px rgb(0 0 0 / 0.6);
  --mtl-fg2: #ededed;
  --mtl-muted: #b6b6bd;
  --mtl-dim2: #85858d;
  --mtl-badge: rgb(255 255 255 / 0.07);
  --mtl-more: rgb(255 255 255 / 0.07);
}
.mtl-fg { color: var(--mtl-fg); }
.mtl-strong { color: var(--mtl-strong); }
.mtl-dim { color: var(--mtl-dim); }
.mtl-faint { color: var(--mtl-faint); }
.mtl-info { color: var(--mtl-info); }
.mtl-fg2 { color: var(--mtl-fg2); }
.mtl-muted { color: var(--mtl-muted); }
.mtl-dim2 { color: var(--mtl-dim2); }
.mtl-pill { background: var(--mtl-pill); color: var(--mtl-text); }
.mtl-badge { background: var(--mtl-badge); color: var(--mtl-muted); }
.mtl-card { background: var(--mtl-card); box-shadow: var(--mtl-shadow); color: var(--mtl-text); }
.mtl-tray { background: var(--mtl-tray); }
.mtl-more { background: var(--mtl-more); }

.mtl-seg { background: var(--mtl-seg); }
.mtl-chip {
  color: var(--mtl-text);
  transition: color 0.2s;
}
.mtl-chip:hover,
.mtl-chip[aria-checked="true"] { color: var(--mtl-fg); }
.mtl-seg:not([data-fill]) .mtl-chip[aria-checked="true"], .mtl-fill { background: var(--mtl-seg-on); box-shadow: var(--mtl-seg-shadow); }
.mtl-fill {
  position: absolute;
  top: 2px;
  left: 0;
  height: 28px;
  border-radius: 7px;
  transition: transform 0.38s cubic-bezier(0.32, 0.72, 0, 1), width 0.38s cubic-bezier(0.32, 0.72, 0, 1);
}
.mtl-chip:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }

.mtl-dot {
  background: var(--mtl-done);
  box-shadow: 0 0 0 1.5px var(--mtl-card);
  transition: scale 0.36s cubic-bezier(0.32, 0.72, 0.24, 1), background-color 0.24s;
  animation: mtl-pop 0.36s cubic-bezier(0.32, 0.72, 0.24, 1);
}
.mtl-dot[data-kind="needs"] { background: var(--mtl-needs); }
.mtl-dot[data-kind="failed"] { background: var(--mtl-failed); }
.mtl-dot[data-on] { scale: 1.7; }

.mtl-icard {
  background: var(--mtl-icard);
  box-shadow: 0 0 0 1px var(--mtl-iline), 0 1px 2px rgb(166 81 240 / 0.04);
  transition: box-shadow 0.2s, opacity 0.24s;
}
.mtl-icard[data-open] { box-shadow: 0 0 0 1px var(--mtl-iline-open), var(--mtl-lift); }
.mtl-icard[data-status="waiting"] .mtl-tone { color: var(--mtl-waiting); }
.mtl-icard[data-status="failed"] .mtl-tone { color: var(--mtl-failed); }
.mtl-cut { stroke: var(--mtl-icard); }
.mtl-tone { transition: color 0.3s; }
.mtl-tray { animation: mtl-in 0.32s ease; }
.mtl-state { animation: mtl-state 0.36s cubic-bezier(0.32, 0.72, 0.24, 1); }

.mtl-fold {
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows 0.46s cubic-bezier(0.32, 0.72, 0.24, 1), opacity 0.24s ease;
}
.mtl-fold[data-open] {
  grid-template-rows: 1fr;
  opacity: 1;
  transition: grid-template-rows 0.46s cubic-bezier(0.32, 0.72, 0.24, 1), opacity 0.32s ease 0.1s;
}

.mtl-btn {
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 10px;
  border-radius: 8px;
  font-size: 12px;
  line-height: 20px;
  font-weight: 500;
  cursor: pointer;
  color: var(--mtl-fg2);
  background: var(--mtl-icard);
  box-shadow: inset 0 0 0 1px var(--mtl-iline);
  transition: background-color 0.16s ease, opacity 0.16s ease;
}
.mtl-btn:hover { background: var(--mtl-tray); }
.mtl-btn[data-solid] { color: var(--mtl-icard); background: var(--mtl-fg2); box-shadow: none; }
.mtl-btn[data-solid]:hover { opacity: 0.9; }
.mtl-btn:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }

/* Inbox cards of other agents while a dot is pointed at */
.mtl [data-mtl-faded] { opacity: 0.3; }

@keyframes mtl-in { from { opacity: 0.4; } }
@keyframes mtl-pop { from { scale: 0; } }
@keyframes mtl-state { from { opacity: 0; transform: scale(0.6); } }
@media (prefers-reduced-motion: reduce) {
  .mtl *, .mtl *::before, .mtl *::after { animation: none !important; transition: none !important; }
}
</style>

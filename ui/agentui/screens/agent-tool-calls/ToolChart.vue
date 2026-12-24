<script lang="ts">
import type { ToolCallsAgent, ToolCallsTool, ToolMode } from './tool-calls'

export type CardState = 'running' | 'waiting' | 'failed' | 'off' | 'idle'
export type AgentState = 'running' | 'waiting' | 'paused' | 'idle'

export interface ChartCard {
  tool: ToolCallsTool
  mode: ToolMode
  state: CardState
  calls: number
  /** Average ms of the finished calls */
  avg?: number
}

const CARD_MIN = 150
const CARD_MAX = 176.5
const GAP_X = 10
const CORNER = 6

/** An elbow path through the points with rounded corners */
function elbow(points: [number, number][]) {
  const pts = points.filter((p, i) => i === 0 || p[0] !== points[i - 1]![0] || p[1] !== points[i - 1]![1])
  let d = `M${pts[0]![0]},${pts[0]![1]}`
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1]!
    const [x, y] = pts[i]!
    const [nx, ny] = pts[i + 1]!
    const r = Math.min(CORNER, Math.hypot(x - px, y - py) / 2, Math.hypot(nx - x, ny - y) / 2)
    const ax = x - Math.sign(x - px) * r
    const ay = y - Math.sign(y - py) * r
    const bx = x + Math.sign(nx - x) * r
    const by = y + Math.sign(ny - y) * r
    d += ` L${ax},${ay} Q${x},${y} ${bx},${by}`
  }
  const last = pts[pts.length - 1]!
  return `${d} L${last[0]},${last[1]}`
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import PixelMark from '../../agents/_shared/PixelMark.vue'
import { rolledPattern } from '../../agents/_shared/pixel-patterns'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import StatusChip, { type ChipTone } from './StatusChip.vue'
import ToolLogo from './ToolLogo.vue'
import { MAKER_MARK, fmtMs } from './tool-calls'

const props = defineProps<{
  agent: ToolCallsAgent
  agentState: AgentState
  cards: ChartCard[]
  /** Calls in the range, for the agent's label */
  total: number
  rangeLabel: string
  /** The agent or tool whose panel is open */
  selected?: string | null
  /** A tool to keep lit while the others fade (an open tool or call) */
  focusTool?: string | null
  loading?: boolean
  empty?: boolean
}>()

const emit = defineEmits<{
  open: [kind: 'agent' | 'tool', id: string]
  connect: []
}>()

const AGENT = '@agent'
const MODE_LABEL: Record<ToolMode, string> = { auto: 'Allowed', ask: 'Ask first', off: 'Paused' }
const STATE_LABEL: Record<CardState, string> = { running: 'Calling', waiting: 'Needs you', failed: 'Failed', off: 'Paused', idle: 'Ready' }
const AGENT_LABEL: Record<AgentState, string> = { running: 'Working', waiting: 'Needs you', paused: 'Paused', idle: 'Idle' }

const wrap = ref<HTMLElement>()
const width = ref(0)
// A chart area of 640px or less lays the tools out in two stretched columns
const compact = ref(false)
const placeholders = computed(() => (props.loading ? 7 : 0))
const count = computed(() => (props.loading ? placeholders.value : props.empty ? 0 : props.cards.length))
const cols = computed(() => {
  const n = count.value
  if (!n) return 1
  if (compact.value) return Math.min(2, n)
  const fit = width.value ? Math.max(1, Math.floor((width.value + GAP_X) / (CARD_MIN + GAP_X))) : 4
  return Math.max(1, Math.min(n > 3 ? Math.ceil(n / 2) : n, fit))
})

/* ---------- Connector lines ---------- */

type Link = { id: string, d: string, state: CardState | 'loading' | 'empty' }
const links = ref<Link[]>([])
const dot = ref<[number, number] | null>(null)

function measure() {
  const root = wrap.value
  if (!root) return
  width.value = root.parentElement?.clientWidth ?? root.clientWidth
  compact.value = (root.closest<HTMLElement>('.atc-area')?.clientWidth ?? Infinity) <= 640
  const box = root.getBoundingClientRect()
  // The docs stage scales the screen with a transform; measure in layout pixels
  const k = root.offsetWidth ? box.width / root.offsetWidth : 1
  const agentEl = root.querySelector<HTMLElement>('[data-node="@agent"]')
  if (!agentEl) return
  const rel = (el: Element) => {
    const r = el.getBoundingClientRect()
    return { x: (r.left - box.left) / k, y: (r.top - box.top) / k, w: r.width / k, h: r.height / k }
  }
  const a = rel(agentEl)
  const ax = Math.round(a.x + a.w / 2) + 0.5
  const ay = a.y + a.h
  dot.value = [ax, ay]
  const tiles = [...root.querySelectorAll<HTMLElement>('[data-tile]')].map(el => ({ id: el.dataset.tile!, ...rel(el) }))
  if (!tiles.length) {
    links.value = []
    return
  }
  // Rows by their top edge; the bus of a row runs halfway between it and what is above
  const tops = [...new Set(tiles.map(t => Math.round(t.y)))].sort((p, q) => p - q)
  const busY = tops.map((top, i) => Math.round(i === 0 ? (ay + top) / 2 : (tops[i - 1]! + tiles.find(t => Math.round(t.y) === tops[i - 1])!.h + top) / 2) + 0.5)
  // The trunk to lower rows runs down the gap nearest the agent's middle
  const first = tiles.filter(t => Math.round(t.y) === tops[0])
  const gaps = first.slice(1).map((t, i) => (first[i]!.x + first[i]!.w + t.x) / 2)
  const trunk = gaps.length ? Math.round(gaps.reduce((b, g) => (Math.abs(g - ax) < Math.abs(b - ax) ? g : b))) + 0.5 : ax
  links.value = tiles.map((t) => {
    const row = tops.indexOf(Math.round(t.y))
    const cx = Math.round(t.x + t.w / 2) + 0.5
    const pts: [number, number][] = row === 0
      ? [[ax, ay], [ax, busY[0]!], [cx, busY[0]!], [cx, t.y]]
      : [[ax, ay], [ax, busY[0]!], [trunk, busY[0]!], [trunk, busY[row]!], [cx, busY[row]!], [cx, t.y]]
    const card = props.cards.find(c => c.tool.id === t.id)
    return { id: t.id, d: elbow(pts), state: props.loading ? 'loading' : props.empty ? 'empty' : card?.state ?? 'idle' }
  })
}

let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(() => measure())
  if (wrap.value?.parentElement) ro.observe(wrap.value.parentElement)
  measure()
})
onBeforeUnmount(() => ro?.disconnect())
watch(() => [props.cards.map(c => `${c.tool.id}:${c.state}`).join(), props.loading, props.empty, cols.value], () => nextTick(measure))

const ordered = computed(() => {
  const list = links.value
  // Paused lines underneath, the running one on top
  const rank = (s: Link['state']) => (s === 'off' ? 0 : s === 'running' ? 2 : 1)
  return [...list].sort((p, q) => rank(p.state) - rank(q.state))
})
const lit = (id: string) => !props.focusTool || props.focusTool === id

// A light runs down a line once: when a call to its tool starts, and on load for a call already running
const pulses = ref<Record<string, number>>({})
let pulseN = 0
watch(() => props.cards.map(c => [c.tool.id, c.state] as const), (next, prev) => {
  const was = new Map(prev)
  for (const [id, s] of next) {
    if (s === 'running' && was.get(id) !== 'running') pulses.value = { ...pulses.value, [id]: ++pulseN }
  }
}, { immediate: true })
function dropPulse(id: string) {
  const rest = { ...pulses.value }
  delete rest[id]
  pulses.value = rest
}

/* ---------- Keyboard ---------- */

const current = ref(AGENT)
const ids = computed(() => [AGENT, ...props.cards.map(c => c.tool.id)])
watch(ids, (list) => {
  if (!list.includes(current.value)) current.value = AGENT
})
watch(() => props.selected, (id) => {
  if (id && ids.value.includes(id)) current.value = id
})
function focusNode(id: string) {
  current.value = id
  nextTick(() => wrap.value?.querySelector<HTMLElement>(`[data-node="${id}"]`)?.focus())
}
function onKey(e: KeyboardEvent, id: string) {
  const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    emit('open', id === AGENT ? 'agent' : 'tool', id)
    return
  }
  if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault()
    focusNode(e.key === 'Home' ? AGENT : ids.value[ids.value.length - 1]!)
    return
  }
  const dir = dirs[e.key]
  if (!dir || !wrap.value) return
  e.preventDefault()
  const centre = (el: Element) => {
    const r = el.getBoundingClientRect()
    return [r.left + r.width / 2, r.top + r.height / 2] as const
  }
  const from = wrap.value.querySelector(`[data-node="${id}"]`)
  if (!from) return
  const [fx, fy] = centre(from)
  let best: { id: string, score: number } | null = null
  for (const el of wrap.value.querySelectorAll<HTMLElement>('[data-node]')) {
    const other = el.dataset.node!
    if (other === id) continue
    const [x, y] = centre(el)
    const dx = x - fx
    const dy = y - fy
    const along = dx * dir[0] + dy * dir[1]
    if (along <= 4) continue
    const across = Math.abs(dir[0] ? dy : dx)
    const score = along + across * 2
    if (!best || score < best.score) best = { id: other, score }
  }
  if (best) focusNode(best.id)
}

const maker = computed(() => (props.agent.maker ? MAKER_MARK[props.agent.maker] : undefined))
const agentTone = computed(() => (props.agentState === 'waiting' ? 'waiting' : props.agentState === 'running' ? 'running' : 'quiet'))
const toneOf = (s: CardState): ChipTone => (s === 'off' || s === 'idle' ? 'quiet' : s)

function cardLabel(c: ChartCard) {
  const parts = [c.tool.name, c.tool.source, STATE_LABEL[c.state], MODE_LABEL[c.mode], `${c.calls} ${c.calls === 1 ? 'call' : 'calls'}`]
  if (c.avg !== undefined) parts.push(`${fmtMs(c.avg)} on average`)
  return parts.join(', ')
}
</script>

<template>
  <div
    ref="wrap"
    class="atc-org relative mx-auto grid w-full justify-items-center"
    role="list"
    :aria-label="`${agent.name} and its tools`"
    :aria-busy="loading || undefined"
  >
    <svg class="atc-links pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true">
      <g v-for="l in ordered" :key="l.id" :data-state="l.state" :data-dim="!lit(l.id) || undefined">
        <path class="atc-link" :d="l.d" :stroke-dasharray="l.state === 'empty' ? '3 3' : undefined" />
        <path v-if="pulses[l.id]" :key="pulses[l.id]" class="atc-flow" :d="l.d" pathLength="100" @animationend="dropPulse(l.id)" />
      </g>
      <circle v-if="dot && (count || empty)" class="atc-dot" :data-state="loading || empty ? 'quiet' : undefined" :cx="dot[0]" :cy="dot[1]" r="3" />
    </svg>

    <!-- Agent -->
    <div
      v-if="loading"
      data-node="@agent"
      class="atc-card atc-card--agent flex items-center gap-2.5 px-3"
      role="listitem"
      aria-label="Loading the agent"
    >
      <Skeleton :width="30" :height="30" :radius="8" />
      <span class="grid flex-1 gap-1.5"><Skeleton :width="112" :height="8" /><Skeleton :width="76" :height="6" /></span>
    </div>
    <div
      v-else
      data-node="@agent"
      class="atc-card atc-card--agent flex items-center gap-2.5 px-3"
      role="listitem"
      :tabindex="current === AGENT ? 0 : -1"
      :data-selected="selected === AGENT || undefined"
      :aria-label="`${agent.name}, agent, ${AGENT_LABEL[agentState]}, ${cards.length} tools, ${total} calls ${rangeLabel}`"
      aria-keyshortcuts="Enter ArrowLeft ArrowRight ArrowUp ArrowDown Home End"
      @click="current = AGENT; emit('open', 'agent', agent.id)"
      @keydown="onKey($event, AGENT)"
      @focus="current = AGENT"
    >
      <span class="atc-mark size-[30px]">
        <PixelMark :cells="agent.id === 'ops' ? [1, 1, 1, 0, 0, 0, 1, 0, 1] : rolledPattern(agent.id)" color="var(--atc-pixel)" :size="16" :twinkle="agentState === 'running'" transition="opacity 240ms ease" />
      </span>
      <span class="grid min-w-0 flex-1">
        <b class="truncate text-sm/5 font-medium text-(--as-strong)" dir="auto">{{ agent.name }}</b>
        <small class="flex items-center gap-1 text-xs/4 text-(--as-muted)">
          <UIcon v-if="maker" :name="maker.icon" class="size-3 shrink-0" :style="{ color: maker.color }" />
          <span class="truncate">{{ agent.model }}</span>
        </small>
      </span>
      <StatusChip :tone="agentTone" :label="AGENT_LABEL[agentState]" :icon="agentState === 'idle' ? 'i-hugeicons-loading-03' : agentState === 'paused' ? 'i-hugeicons-pause' : undefined" />
    </div>

    <!-- Tools -->
    <div v-if="count" class="atc-org__row grid gap-x-2.5 gap-y-6" :style="{ gridTemplateColumns: `repeat(${cols}, minmax(0, ${compact ? '1fr' : `${CARD_MAX}px`}))` }">
      <template v-if="loading">
        <div v-for="i in placeholders" :key="i" :data-tile="`sk${i}`" data-node-skip class="atc-card atc-card--tile flex items-center gap-2.5 px-2.5">
          <Skeleton :width="30" :height="30" :radius="8" />
          <span class="grid flex-1 gap-1.5"><Skeleton :width="`${70 + (i * 17) % 25}%`" :height="8" /><Skeleton :width="`${50 + (i * 11) % 20}%`" :height="6" /></span>
        </div>
      </template>
      <template v-else>
        <div
          v-for="c in cards"
          :key="c.tool.id"
          :data-node="c.tool.id"
          :data-tile="c.tool.id"
          :data-state="c.state"
          :data-selected="selected === c.tool.id || undefined"
          :data-dim="!lit(c.tool.id) || undefined"
          class="atc-card atc-card--tile relative flex items-center gap-2.5 px-2.5"
          role="listitem"
          :tabindex="current === c.tool.id ? 0 : -1"
          :title="c.tool.description"
          :aria-label="cardLabel(c)"
          aria-keyshortcuts="Enter ArrowLeft ArrowRight ArrowUp ArrowDown Home End"
          @click="current = c.tool.id; emit('open', 'tool', c.tool.id)"
          @keydown="onKey($event, c.tool.id)"
          @focus="current = c.tool.id"
        >
          <span class="atc-mark size-[30px]"><ToolLogo :logo="c.tool.logo" :color="c.tool.color" :icon="c.tool.icon" /></span>
          <span class="grid min-w-0 flex-1">
            <b class="truncate text-[13px]/[18px] font-medium text-(--as-strong)" :class="c.state !== 'idle' && 'pr-3.5'" dir="auto">{{ c.tool.name }}</b>
            <small class="flex min-w-0 items-center gap-2 text-xs/4 whitespace-nowrap text-(--as-muted) tabular-nums">
              <span class="flex items-center gap-[3px]" :title="`${c.calls} calls`">
                <UIcon name="i-hugeicons-arrow-data-transfer-horizontal" class="size-3 shrink-0 text-(--as-faint)" />
                {{ c.calls ? `${c.calls} ${c.calls === 1 ? 'call' : 'calls'}` : 'No calls' }}
              </span>
              <span v-if="c.mode === 'ask'" class="truncate">Ask first</span>
              <span v-else-if="c.avg !== undefined" class="flex min-w-0 items-center gap-[3px]" title="Average time of a call">
                <UIcon name="i-hugeicons-clock-01" class="size-3 shrink-0 text-(--as-faint)" />
                <span class="truncate">{{ fmtMs(c.avg) }}</span>
              </span>
            </small>
          </span>
          <StatusChip v-if="c.state !== 'idle'" class="absolute top-1.5 right-1.5" compact :tone="toneOf(c.state)" :label="STATE_LABEL[c.state]" />
        </div>
      </template>
    </div>

    <!-- No tools yet -->
    <button
      v-else-if="empty"
      type="button"
      data-tile="@add"
      class="atc-add flex h-14 w-[184px] items-center gap-2.5 rounded-[10px] px-2.5 text-left"
      @click="emit('connect')"
    >
      <span class="atc-mark size-[30px]"><UIcon name="i-hugeicons-plug-01" class="size-4 text-(--as-muted)" /></span>
      <span class="grid">
        <b class="text-[13px]/[18px] font-medium text-(--as-ink)">Connect a tool</b>
        <small class="text-xs/4 text-(--as-muted)">Search, a database</small>
      </span>
    </button>
  </div>
</template>

<style>
.atc-org {
  --atc-pixel: #2f7cf6;
  --atc-line: color-mix(in srgb, #4fb0fe 55%, transparent);
  --atc-line-hot: #4fb0fe;
  --atc-flow: #0070d6;
  row-gap: 40px;
}
:where(.dark, [data-theme='dark']) .atc-org {
  --atc-pixel: rgba(77, 141, 255, 0.85);
  --atc-line: color-mix(in srgb, #4fb0fe 47%, transparent);
  --atc-flow: #90cdfe;
}
.atc-card {
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  outline: none;
  cursor: pointer;
  transition: opacity 240ms ease, box-shadow 160ms ease;
}
.atc-card--agent { width: 300px; height: 64px; }
.atc-card--tile { width: 100%; height: 56px; }
@container (max-width: 640px) {
  .atc-org { row-gap: 32px; }
  .atc-org__row { gap: 20px 8px; }
  .atc-card--agent { width: 100%; }
  .atc-card--tile { height: 52px; }
}
.atc-card:hover { box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 1px 3px rgba(0, 0, 0, 0.08); }
.atc-card[data-selected] { box-shadow: 0 0 0 1px var(--as-line-strong), 0 2px 6px rgba(0, 0, 0, 0.1); }
.atc-card:focus-visible { box-shadow: 0 0 0 2px var(--as-focus); }
.atc-card[data-state='off']:not([data-selected]) > :not(.atc-chip) { opacity: 0.5; }
.atc-card[data-dim] { opacity: 0.35; }
.atc-mark {
  display: grid;
  flex: none;
  place-items: center;
  border-radius: 8px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.atc-add {
  border: 1px dashed var(--as-line-strong);
  background: var(--as-main);
}
.atc-add:hover { background: var(--as-hover); }
.atc-add:focus-visible { outline: 2px solid var(--as-focus); outline-offset: 2px; }
.atc-links path { fill: none; stroke-width: 2; transition: stroke 240ms ease, opacity 240ms ease; }
.atc-link { stroke: var(--atc-line); }
.atc-links [data-state='off'] .atc-link,
.atc-links [data-state='empty'] .atc-link,
.atc-links [data-state='loading'] .atc-link { stroke: var(--as-line-strong); }
.atc-links [data-state='running'] .atc-link { stroke: color-mix(in srgb, var(--atc-line-hot) 80%, transparent); }
.atc-links [data-dim] path { opacity: 0.3; }
.atc-flow {
  stroke: var(--atc-flow);
  stroke-dasharray: 14 200;
  stroke-dashoffset: -86;
  opacity: 0;
  animation: atc-flow 1.4s linear;
}
@keyframes atc-flow {
  0% { stroke-dashoffset: 14; opacity: 1; animation-timing-function: cubic-bezier(0.5, 0, 1, 1); }
  72% { stroke-dashoffset: -86; opacity: 1; animation-timing-function: ease-in; }
  100% { stroke-dashoffset: -86; opacity: 0; }
}
.atc-dot { fill: var(--as-main); stroke: var(--atc-line-hot); stroke-width: 1.5; }
.atc-dot[data-state='quiet'] { stroke: var(--as-line-strong); }
@media (prefers-reduced-motion: reduce) {
  .atc-flow { display: none; }
  .atc-card { transition: none; }
}
</style>

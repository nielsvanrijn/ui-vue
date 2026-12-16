<script lang="ts">
import type { Filter, NetworkCall, SortKey } from './tool-calls-network'

export const ROW_H = 28
const LIVE_SPAN = 36_000
const LIVE_LEAD = 2_000
const EASE_MS = 450
const BODY_LINES = 60

export const FILTERS: { id: Filter, label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'llm', label: 'LLM' },
  { id: 'tool', label: 'Tools' },
  { id: 'errors', label: 'Errors' },
  { id: 'retries', label: 'Retries' },
]

export function matchesFilter(c: NetworkCall, f: Filter) {
  if (f === 'llm') return c.kind === 'llm'
  if (f === 'tool') return c.kind === 'tool'
  if (f === 'errors') return c.status === 'failed'
  if (f === 'retries') return !!c.retries?.length
  return true
}

export function callSize(c: NetworkCall) {
  return c.kind === 'llm' ? (c.tokensIn ?? 0) + (c.tokensOut ?? 0) : (c.bytes ?? 0)
}

export function sortValue(c: NetworkCall, key: SortKey, now: number) {
  if (key === 'name') return `${c.name} ${c.detail ?? ''}`.toLowerCase()
  if (key === 'size') return callSize(c)
  if (key === 'time') return (c.end ?? now) - c.start
  return c.start
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, useId, watch } from 'vue'
import {
  AGENT_PALETTE,
  MARKS,
  body,
  clock,
  jsonTokens,
  shortBytes,
  shortCount,
  shortTime,
  tickLabel,
  type NetworkAgent,
} from './tool-calls-network'

type Tab = 'request' | 'response' | 'timing' | 'retries'

const props = withDefaults(defineProps<{
  calls: NetworkCall[]
  agents?: NetworkAgent[]
  /** The clock in ms from the start of the run */
  now?: number
  /** Epoch ms – without `now` the component keeps its own clock */
  startedAt?: number
  /** Defaults to true while a call is queued or running */
  live?: boolean
  /** The call whose details are open (v-model:open-id) */
  openId?: string | null
  defaultOpenId?: string | null
  /** Rows before the list scrolls */
  rows?: number
  /** Names the list for screen readers */
  title?: string
}>(), {
  agents: () => [],
  now: undefined,
  startedAt: undefined,
  live: undefined,
  openId: undefined,
  defaultOpenId: null,
  rows: 12,
  title: 'Tool calls',
})

const emit = defineEmits<{
  'update:openId': [id: string | null]
  'openChange': [id: string | null, call?: NetworkCall]
}>()

defineSlots<{
  icon?: (p: { call: NetworkCall, size: number }) => unknown
}>()

const uid = useId()

/* clock */
const ownClock = ref(0)
const mountedAt = ref(0)
const clockNow = computed(() => props.now ?? ownClock.value)
const isLive = computed(() => props.live ?? props.calls.some(c => c.status === 'running' || c.status === 'queued'))
const endOf = (c: NetworkCall) => c.end ?? Math.max(c.start, clockNow.value)
const runEnd = computed(() => props.calls.reduce((m, c) => Math.max(m, endOf(c)), 0))
const elapsed = computed(() => (isLive.value ? Math.max(clockNow.value, runEnd.value) : runEnd.value))

/* agents */
const agentInfo = computed(() => {
  const map = new Map<string, { name: string, color: string, mark: number }>()
  props.agents.forEach((a, i) => map.set(a.id, {
    name: a.name,
    color: a.color ?? AGENT_PALETTE[i % AGENT_PALETTE.length]!,
    mark: MARKS[i % MARKS.length]!,
  }))
  return map
})
const agentOf = (c: NetworkCall) => agentInfo.value.get(c.agent) ?? { name: c.agent, color: AGENT_PALETTE[0]!, mark: MARKS[0]! }
const busyAgents = computed(() => new Set(props.calls.filter(c => c.status === 'running').map(c => c.agent)))

/* filters, search, sort */
const filter = ref<Filter>('all')
const query = ref('')
const sortKey = ref<SortKey>('start')
const sortDir = ref<1 | -1>(1)

const counts = computed(() => Object.fromEntries(FILTERS.map(f => [f.id, props.calls.filter(c => matchesFilter(c, f.id)).length])) as Record<Filter, number>)

const shown = computed(() => {
  const q = query.value.trim().toLowerCase()
  const list = props.calls.filter(c => matchesFilter(c, filter.value)
    && (!q || `${c.name} ${c.detail ?? ''} ${agentOf(c).name}`.toLowerCase().includes(q)))
  const key = sortKey.value
  const now = clockNow.value
  return list
    .map((c, i) => ({ c, i, v: sortValue(c, key, now) }))
    .sort((a, b) => (a.v < b.v ? -sortDir.value : a.v > b.v ? sortDir.value : a.i - b.i))
    .map(x => x.c)
})

function sortBy(key: SortKey) {
  if (sortKey.value === key) sortDir.value = sortDir.value === 1 ? -1 : 1
  else {
    sortKey.value = key
    sortDir.value = key === 'size' || key === 'time' ? -1 : 1
  }
}
const ariaSort = (key: SortKey) => (sortKey.value === key ? (sortDir.value === 1 ? 'ascending' : 'descending') : 'none')

function filterKey(e: KeyboardEvent) {
  const i = FILTERS.findIndex(f => f.id === filter.value)
  let n = i
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % FILTERS.length
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + FILTERS.length) % FILTERS.length
  else if (e.key === 'Home') n = 0
  else if (e.key === 'End') n = FILTERS.length - 1
  else return
  e.preventDefault()
  filter.value = FILTERS[n]!.id
  nextTick(() => (e.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>('[aria-checked=true]')?.focus())
}

/* overview strip */
const total = computed(() => Math.max(90_000, Math.ceil((elapsed.value + 15_000) / 15_000) * 15_000))
const stripW = ref(732)
const ticks = computed(() => {
  const steps = [5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600].map(s => s * 1000)
  const pxPerMs = stripW.value / total.value
  const step = steps.find(s => s * pxPerMs >= 100) ?? steps[steps.length - 1]!
  const out: number[] = []
  for (let t = step; t < total.value; t += step) out.push(t)
  return out
})
const pct = (ms: number, span = total.value) => `${(ms / span) * 100}%`
const mini = computed(() => {
  const gap = total.value * 0.004
  const lanes: number[] = []
  return [...props.calls].sort((a, b) => a.start - b.start).map((c) => {
    let lane = lanes.findIndex(end => end + gap <= c.start)
    if (lane < 0) lane = lanes.length < 4 ? lanes.length : lanes.indexOf(Math.min(...lanes))
    const end = endOf(c)
    lanes[lane] = end
    return { id: c.id, kind: c.status === 'failed' ? 'failed' : c.kind, left: pct(c.start), width: pct(Math.max(end - c.start, total.value * 0.002)), top: 19 + lane * 7 }
  })
})

const range = ref<[number, number] | null>(null)
const strip = ref<HTMLElement>()
let drag: { from: number, moved: boolean } | null = null
const msAt = (e: PointerEvent) => {
  const r = strip.value!.getBoundingClientRect()
  return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * total.value
}
function stripDown(e: PointerEvent) {
  if (e.button !== 0) return
  strip.value?.setPointerCapture(e.pointerId)
  drag = { from: msAt(e), moved: false }
}
function stripMove(e: PointerEvent) {
  if (!drag) return
  const at = msAt(e)
  if (Math.abs(at - drag.from) < total.value * 0.006 && !drag.moved) return
  drag.moved = true
  range.value = [Math.min(drag.from, at), Math.max(drag.from, at)]
}
function stripUp() {
  if (drag && !drag.moved) range.value = null
  drag = null
}
function stripKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (range.value) { range.value = null; e.preventDefault() }
    return
  }
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  e.preventDefault()
  const T = total.value
  const step = T * 0.05 * (e.key === 'ArrowLeft' ? -1 : 1)
  if (!range.value) {
    const end = Math.min(T, elapsed.value)
    range.value = [Math.max(0, end - T * 0.25), end]
    return
  }
  let [a, b] = range.value
  if (e.shiftKey) b = Math.min(T, Math.max(a + T * 0.02, b + step))
  else {
    const w = b - a
    a = Math.min(T - w, Math.max(0, a + step))
    b = a + w
  }
  range.value = [a, b]
}
const rangeLabel = computed(() => (range.value ? `${tickLabel(range.value[0])} to ${tickLabel(range.value[1])} picked` : ''))

/* waterfall view, eased between modes */
const mode = computed(() => (range.value ? `r${range.value.join()}` : isLive.value ? 'live' : 'done'))
const target = computed<[number, number]>(() => {
  if (range.value) return range.value
  if (isLive.value) {
    const end = Math.max(clockNow.value + LIVE_LEAD, LIVE_SPAN)
    return [end - LIVE_SPAN, end]
  }
  return [0, Math.max(runEnd.value, 1000)]
})
const tween = shallowRef<{ from: [number, number], t0: number } | null>(null)
const frame = ref(0)
let shownView: [number, number] = [0, LIVE_SPAN]
const view = computed<[number, number]>(() => {
  void frame.value
  const tg = target.value
  const tw = tween.value
  let v = tg
  if (tw) {
    const t = Math.min(1, (performance.now() - tw.t0) / EASE_MS)
    const k = 1 - (1 - t) ** 3
    v = [tw.from[0] + (tg[0] - tw.from[0]) * k, tw.from[1] + (tg[1] - tw.from[1]) * k]
  }
  shownView = v
  return v
})
let raf = 0
let reduced = false
watch(mode, () => {
  if (reduced || typeof window === 'undefined') return
  tween.value = { from: shownView, t0: performance.now() }
  cancelAnimationFrame(raf)
  const step = () => {
    frame.value++
    if (performance.now() - tween.value!.t0 < EASE_MS) raf = requestAnimationFrame(step)
    else tween.value = null
  }
  raf = requestAnimationFrame(step)
})

const viewNowPct = computed(() => {
  const [a, b] = view.value
  const p = (clockNow.value - a) / (b - a)
  return isLive.value && p >= 0 && p <= 1 ? `${p * 100}%` : null
})
const windowBox = computed(() => {
  const [a, b] = range.value ?? (isLive.value ? target.value : [0, 0])
  if (b <= a) return null
  const A = Math.max(0, a)
  const B = Math.min(total.value, b)
  return { left: pct(A), width: pct(B - A) }
})

function bar(c: NetworkCall) {
  const [a, b] = view.value
  const span = b - a
  const end = endOf(c)
  const q = Math.min(c.phases?.queued ?? 0, end - c.start)
  const s = c.start + q
  const dur = Math.max(end - s, 1)
  const wait = c.kind === 'llm' ? Math.min(c.phases?.waiting ?? 0, end - s) : 0
  const tone = c.status === 'failed' ? 'failed' : c.kind
  return {
    tone,
    queue: q > 0 ? { left: `${((c.start - a) / span) * 100}%`, width: `${(q / span) * 100}%` } : null,
    left: `${((s - a) / span) * 100}%`,
    width: `max(2px, ${(dur / span) * 100}%)`,
    stripe: (wait / dur) * 100,
  }
}

/* list, virtualized */
const scroller = ref<HTMLElement>()
const scrollTop = ref(0)
const listH = computed(() => props.rows * ROW_H + 4)
const range0 = computed(() => Math.max(0, Math.floor(scrollTop.value / ROW_H) - 4))
const visible = computed(() => shown.value.slice(range0.value, range0.value + props.rows + 8).map((c, k) => ({ c, i: range0.value + k })))
let stuck = true
function onScroll() {
  const el = scroller.value!
  scrollTop.value = el.scrollTop
  stuck = el.scrollTop + el.clientHeight >= el.scrollHeight - 6
}

const fresh = reactive(new Set<string>())
const timers = new Set<ReturnType<typeof setTimeout>>()
let known: Set<string> | null = null
watch(() => props.calls.map(c => c.id), (ids) => {
  if (!known) return
  const added = ids.filter(id => !known!.has(id))
  known = new Set(ids)
  if (!added.length) return
  if (!reduced) {
    added.forEach((id) => {
      fresh.add(id)
      const t = setTimeout(() => { fresh.delete(id); timers.delete(t) }, 700)
      timers.add(t)
    })
  }
  if (stuck && sortKey.value === 'start' && sortDir.value === 1) {
    nextTick(() => {
      const el = scroller.value
      if (el) el.scrollTo({ top: el.scrollHeight, behavior: reduced ? 'auto' : 'smooth' })
    })
  }
})

/* focus and open */
const localOpen = ref<string | null>(props.defaultOpenId)
const openId = computed(() => (props.openId !== undefined ? props.openId : localOpen.value))
const openCall = computed(() => props.calls.find(c => c.id === openId.value) ?? null)
function setOpen(id: string | null) {
  localOpen.value = id
  emit('update:openId', id)
  emit('openChange', id, props.calls.find(c => c.id === id))
}
const focusId = ref<string | null>(null)
const focusIndex = computed(() => {
  const i = shown.value.findIndex(c => c.id === (focusId.value ?? openId.value))
  return i < 0 ? 0 : i
})
const rowId = (id: string) => `${uid}-row-${id}`

function focusRow(i: number) {
  const c = shown.value[Math.max(0, Math.min(shown.value.length - 1, i))]
  if (!c) return
  focusId.value = c.id
  if (openId.value) setOpen(c.id)
  const el = scroller.value!
  const top = i * ROW_H
  if (top < el.scrollTop) el.scrollTop = top
  else if (top + ROW_H + 4 > el.scrollTop + el.clientHeight) el.scrollTop = top + ROW_H + 4 - el.clientHeight
  scrollTop.value = el.scrollTop
  nextTick(() => document.getElementById(rowId(c.id))?.focus({ preventScroll: true }))
}
function rowKey(e: KeyboardEvent, i: number, c: NetworkCall) {
  const page = props.rows - 1
  const map: Record<string, number> = { ArrowDown: i + 1, ArrowUp: i - 1, PageDown: i + page, PageUp: i - page, Home: 0, End: shown.value.length - 1 }
  if (e.key in map) {
    e.preventDefault()
    focusRow(map[e.key]!)
  }
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    setOpen(openId.value === c.id ? null : c.id)
  }
  else if (e.key === 'Escape' && openId.value) {
    e.preventDefault()
    setOpen(null)
  }
}
function rowClick(c: NetworkCall) {
  focusId.value = c.id
  setOpen(openId.value === c.id ? null : c.id)
}
function closeDetails() {
  const id = openId.value
  setOpen(null)
  if (id) nextTick(() => document.getElementById(rowId(id))?.focus({ preventScroll: true }))
}

/* details */
const tab = ref<Tab>('request')
const tabs: { id: Tab, label: string }[] = [
  { id: 'request', label: 'Request' },
  { id: 'response', label: 'Response' },
  { id: 'timing', label: 'Timing' },
  { id: 'retries', label: 'Retries' },
]
function tabKey(e: KeyboardEvent) {
  const i = tabs.findIndex(t => t.id === tab.value)
  const n = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1
  if (n < 0) return
  e.preventDefault()
  tab.value = tabs[n]!.id
  nextTick(() => document.getElementById(`${uid}-tab-${tab.value}`)?.focus())
}
const showAll = ref(false)
watch(openId, () => { showAll.value = false })
watch(tab, () => { showAll.value = false })

const requestText = computed(() => body(openCall.value?.request))
const responseText = computed(() => body(openCall.value?.response))
const clip = (text: string) => {
  const lines = text.split('\n')
  return showAll.value || lines.length <= BODY_LINES ? { text, more: 0 } : { text: lines.slice(0, BODY_LINES).join('\n'), more: lines.length - BODY_LINES }
}
const copied = ref<string | null>(null)
async function copy(which: string, text: string) {
  try {
    await navigator.clipboard.writeText(text)
    copied.value = which
    const t = setTimeout(() => { copied.value = null; timers.delete(t) }, 1400)
    timers.add(t)
  }
  catch { /* clipboard blocked */ }
}

const timing = computed(() => {
  const c = openCall.value
  if (!c) return []
  const end = endOf(c)
  const q = c.phases?.queued ?? 0
  const w = c.kind === 'llm' ? (c.phases?.waiting ?? 0) : 0
  const rest = Math.max(0, end - c.start - q - w)
  const all = Math.max(end - c.start, 1)
  const rows: { label: string, ms: number, tone: string, from: number }[] = [{ label: 'Queued', ms: q, tone: 'queue', from: 0 }]
  if (c.kind === 'llm') rows.push({ label: 'Waiting / TTFT', ms: w, tone: 'wait', from: q })
  rows.push({ label: c.kind === 'llm' ? 'Streaming' : 'Tool exec', ms: rest, tone: c.status === 'failed' ? 'failed' : c.kind, from: q + w })
  return rows.map(r => ({ ...r, left: `${(r.from / all) * 100}%`, width: `${(r.ms / all) * 100}%` }))
})

/* text */
const stamp = (ms: number) => `${Math.floor(ms / 60_000)}:${((ms % 60_000) / 1000).toFixed(1).padStart(4, '0')}`
const kindWord = (c: NetworkCall) => (c.kind === 'llm' ? 'LLM call' : 'Tool call')
const statusWord = (c: NetworkCall) => ({ queued: 'Queued', running: 'Running', done: 'Done', failed: 'Failed' })[c.status]
const sizeText = (c: NetworkCall) => (c.kind === 'llm' ? `${shortCount(callSize(c))} tok` : c.bytes != null ? shortBytes(c.bytes) : '–')
const timeText = (c: NetworkCall) => shortTime(endOf(c) - c.start)
const rowLabel = (c: NetworkCall) => {
  const status = [statusWord(c), c.status === 'done' || c.status === 'failed' ? c.code : undefined].filter(v => v != null).join(' ')
  const retried = c.retries?.length ? `, retried ${c.retries.length}×` : ''
  return `${c.name}${c.detail ? ` ${c.detail}` : ''}, ${kindWord(c)} by ${agentOf(c).name}, ${status}${retried}, ${timeText(c)}`
}
const subLine = (c: NetworkCall) => [kindWord(c), agentOf(c).name, c.code, timeText(c)].filter(v => v != null).join(' · ')
const tokens = computed(() => props.calls.reduce((s, c) => s + (c.tokensIn ?? 0) + (c.tokensOut ?? 0), 0))
const failed = computed(() => counts.value.errors)

/* legend tooltip */
const legend = ref(false)
const LEGEND = [
  { tone: 'queue', label: 'Queued' },
  { tone: 'wait', label: 'Waiting / TTFT' },
  { tone: 'llm', label: 'Streaming' },
  { tone: 'tool', label: 'Tool exec' },
  { tone: 'failed', label: 'Failed' },
]

/* lifecycle */
const root = ref<HTMLElement>()
let ro: ResizeObserver | null = null
let clockTimer: ReturnType<typeof setInterval> | null = null
onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  known = new Set(props.calls.map(c => c.id))
  mountedAt.value = Date.now()
  ro = new ResizeObserver(() => { if (strip.value) stripW.value = strip.value.clientWidth })
  if (strip.value) ro.observe(strip.value)
  clockTimer = setInterval(() => {
    if (props.now === undefined && isLive.value) ownClock.value = Date.now() - (props.startedAt ?? mountedAt.value)
  }, 200)
  const el = scroller.value
  if (el && sortKey.value === 'start') {
    el.scrollTop = el.scrollHeight
    scrollTop.value = el.scrollTop
  }
})
onBeforeUnmount(() => {
  ro?.disconnect()
  if (clockTimer) clearInterval(clockTimer)
  cancelAnimationFrame(raf)
  timers.forEach(clearTimeout)
})
</script>

<template>
  <div ref="root" class="tcn @container relative flex flex-col overflow-hidden text-left">
    <!-- toolbar -->
    <div class="tcn-bar">
      <div role="radiogroup" aria-label="Show" class="tcn-seg" @keydown="filterKey">
        <button
          v-for="f in FILTERS"
          :key="f.id"
          type="button"
          role="radio"
          class="tcn-seg-btn"
          :aria-checked="filter === f.id"
          :tabindex="filter === f.id ? 0 : -1"
          @click="filter = f.id"
        >
          {{ f.label }}<span class="tcn-count">{{ counts[f.id] }}</span>
        </button>
      </div>
      <label class="tcn-search">
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" class="size-3.5 shrink-0"><path d="M17.5 17.5 22 22M20 11a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
        <input v-model="query" type="search" placeholder="Filter calls" aria-label="Filter calls by name or agent" autocomplete="off" spellcheck="false">
      </label>
    </div>

    <!-- overview -->
    <div class="tcn-ov-wrap">
      <div
        ref="strip"
        role="group"
        tabindex="0"
        aria-label="Timeline – drag to pick a time range, or press an arrow key"
        class="tcn-ov"
        @pointerdown="stripDown"
        @pointermove="stripMove"
        @pointerup="stripUp"
        @pointercancel="stripUp"
        @keydown="stripKey"
      >
        <span v-for="t in ticks" :key="t" class="tcn-tick" :style="{ left: pct(t) }"><span>{{ tickLabel(t) }}</span></span>
        <span
          v-for="m in mini"
          :key="m.id"
          class="tcn-mini"
          :data-tone="m.kind"
          :style="{ left: m.left, width: m.width, top: `${m.top}px` }"
        />
        <span v-if="windowBox" class="tcn-window" :style="windowBox" />
        <span v-if="isLive" class="tcn-ov-now" :style="{ left: pct(Math.min(clockNow, total)) }" />
      </div>
      <span class="sr-only" aria-live="polite">{{ rangeLabel }}</span>
    </div>

    <!-- table -->
    <div class="tcn-table">
      <div role="treegrid" :aria-label="title" :aria-rowcount="shown.length + 1" class="flex flex-col">
        <div role="row" aria-rowindex="1" class="tcn-grid tcn-head">
          <span role="columnheader" aria-label="Status" />
          <span role="columnheader" :aria-sort="ariaSort('name')">
            <button type="button" class="tcn-hbtn" :data-on="sortKey === 'name' || undefined" @click="sortBy('name')">
              Name<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" :class="{ 'is-up': sortKey === 'name' && sortDir === 1 }"><path d="M18 9s-4.42 6-6 6-6-6-6-6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
          </span>
          <span role="columnheader" class="tcn-col-agent tcn-hlabel">Agent</span>
          <span role="columnheader" class="tcn-col-size justify-end" :aria-sort="ariaSort('size')">
            <button type="button" class="tcn-hbtn" :data-on="sortKey === 'size' || undefined" @click="sortBy('size')">
              Size<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" :class="{ 'is-up': sortKey === 'size' && sortDir === 1 }"><path d="M18 9s-4.42 6-6 6-6-6-6-6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
          </span>
          <span role="columnheader" class="justify-end" :aria-sort="ariaSort('time')">
            <button type="button" class="tcn-hbtn" :data-on="sortKey === 'time' || undefined" @click="sortBy('time')">
              Time<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" :class="{ 'is-up': sortKey === 'time' && sortDir === 1 }"><path d="M18 9s-4.42 6-6 6-6-6-6-6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
          </span>
          <span role="columnheader" class="relative" :aria-sort="ariaSort('start')">
            <button
              type="button"
              class="tcn-hbtn"
              :data-on="sortKey === 'start' || undefined"
              :aria-describedby="`${uid}-legend`"
              @click="sortBy('start')"
              @pointerenter="legend = true"
              @pointerleave="legend = false"
              @focus="legend = true"
              @blur="legend = false"
            >
              Waterfall<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" :class="{ 'is-up': sortKey === 'start' && sortDir === 1 }"><path d="M18 9s-4.42 6-6 6-6-6-6-6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
          </span>
        </div>

        <div role="rowgroup" class="relative">
          <div ref="scroller" class="tcn-scroll" :style="{ height: `${listH}px` }" @scroll.passive="onScroll">
            <div class="relative" :style="{ height: `${shown.length * ROW_H + 4}px` }">
              <div
                v-for="{ c, i } in visible"
                :id="rowId(c.id)"
                :key="c.id"
                role="row"
                :aria-rowindex="i + 2"
                :aria-label="rowLabel(c)"
                :aria-selected="openId === c.id"
                :tabindex="i === focusIndex ? 0 : -1"
                class="tcn-grid tcn-row"
                :class="{ 'is-open': openId === c.id, 'is-new': fresh.has(c.id) }"
                :data-status="c.status"
                :style="{ transform: `translateY(${3 + i * ROW_H}px)` }"
                @click="rowClick(c)"
                @keydown="rowKey($event, i, c)"
                @focus="focusId = c.id"
              >
                <span role="gridcell" class="justify-center"><span class="tcn-dot" /></span>
                <span role="gridcell" class="min-w-0 gap-2 overflow-hidden" :title="`${c.name}${c.detail ? ` ${c.detail}` : ''}`">
                  <span class="tcn-tile">
                    <slot name="icon" :call="c" :size="11"><UIcon v-if="c.icon" :name="c.icon" class="size-[11px]" /></slot>
                  </span>
                  <span class="flex min-w-0 items-baseline gap-1.5">
                    <span class="tcn-name">{{ c.name }}</span>
                    <span v-if="c.detail" class="tcn-detail">{{ c.detail }}</span>
                  </span>
                  <span v-if="c.status === 'failed' && c.code != null" class="tcn-code">{{ typeof c.code === 'number' ? c.code : c.code }}</span>
                  <span v-if="c.retries?.length" class="tcn-retry">×{{ c.retries.length + 1 }}</span>
                </span>
                <span role="gridcell" class="tcn-col-agent min-w-0 gap-1.5">
                  <span class="tcn-mark" :class="{ 'is-busy': busyAgents.has(c.agent) }" :style="{ '--tcn-agent': agentOf(c).color }" aria-hidden="true">
                    <i v-for="k in 9" :key="k" :class="{ off: !(agentOf(c).mark & (1 << (9 - k))) }" :style="{ animationDelay: `${(k * 137) % 900}ms` }" />
                  </span>
                  <span class="tcn-muted truncate">{{ agentOf(c).name }}</span>
                </span>
                <span role="gridcell" class="tcn-col-size tcn-muted justify-end tabular-nums">{{ sizeText(c) }}</span>
                <span role="gridcell" class="justify-end tabular-nums">
                  <span class="tcn-muted" :class="{ 'tcn-fail-text': c.status === 'failed' }">{{ timeText(c) }}</span>
                </span>
                <span role="gridcell" class="tcn-wf">
                  <template v-for="b in [bar(c)]" :key="'b'">
                    <span v-if="b.queue" class="tcn-queue" :style="b.queue" />
                    <span class="tcn-bar-fill" :data-tone="b.tone" :style="{ left: b.left, width: b.width, '--tcn-stripe': `${b.stripe}%` }">
                      <span v-if="c.status === 'running'" class="tcn-sheen" />
                    </span>
                  </template>
                  <span v-if="viewNowPct" class="tcn-wf-now" :style="{ left: viewNowPct }" />
                </span>
              </div>
            </div>
          </div>
          <div v-if="!shown.length" class="tcn-empty">
            {{ calls.length ? 'No calls match' : 'No calls yet' }}
          </div>
        </div>
      </div>

      <span
        :id="`${uid}-legend`"
        role="tooltip"
        class="tcn-legend"
        :class="{ 'is-on': legend }"
      >
        <span v-for="l in LEGEND" :key="l.tone" class="tcn-legend-row"><i :data-tone="l.tone" />{{ l.label }}</span>
      </span>

      <!-- details -->
      <Transition name="tcn-slide">
        <div v-if="openCall" role="region" :aria-label="`${openCall.name} details`" class="tcn-details">
          <div class="tcn-d-head">
            <span class="tcn-tile is-lg">
              <slot name="icon" :call="openCall" :size="14"><UIcon v-if="openCall.icon" :name="openCall.icon" class="size-3.5" /></slot>
            </span>
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="tcn-d-name truncate">{{ openCall.name }}<span v-if="openCall.detail" class="tcn-d-detail">{{ ` ${openCall.detail}` }}</span></span>
              <span class="tcn-d-sub truncate">{{ subLine(openCall) }}</span>
            </span>
            <span class="tcn-badge" :data-status="openCall.status">{{ statusWord(openCall) }}</span>
            <button type="button" class="tcn-icon-btn size-7" aria-label="Close details" @click="closeDetails">
              <svg viewBox="0 0 24 24" fill="none" class="size-3.5" aria-hidden="true"><path d="M19 5 5 19M5 5l14 14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
            </button>
          </div>
          <div class="px-3.5">
            <div role="tablist" aria-label="Call details" class="tcn-seg" @keydown="tabKey">
              <button
                v-for="t in tabs"
                :id="`${uid}-tab-${t.id}`"
                :key="t.id"
                type="button"
                role="tab"
                class="tcn-seg-btn"
                :aria-selected="tab === t.id"
                :aria-controls="`${uid}-panel`"
                :tabindex="tab === t.id ? 0 : -1"
                @click="tab = t.id"
              >
                {{ t.label }}<span v-if="t.id === 'retries' && openCall.retries?.length" class="tcn-count">{{ openCall.retries.length }}</span>
              </button>
            </div>
          </div>
          <div :id="`${uid}-panel`" role="tabpanel" :aria-labelledby="`${uid}-tab-${tab}`" class="tcn-panel">
            <template v-if="tab === 'request' || tab === 'response'">
              <div v-if="tab === 'response' && openCall.error" class="tcn-error">
                {{ openCall.error }}
              </div>
              <template v-for="txt in [tab === 'request' ? requestText : responseText]" :key="tab">
                <div v-if="txt" class="relative">
                  <pre class="tcn-pre" tabindex="0" :aria-label="tab === 'request' ? 'Request' : 'Response'"><code><span v-for="(tk, k) in jsonTokens(clip(txt).text)" :key="k" :class="tk.k === 'key' ? 'tcn-k' : undefined">{{ tk.t }}</span></code></pre>
                  <button
                    type="button"
                    class="tcn-icon-btn tcn-copy size-[26px]"
                    :aria-label="`Copy ${tab}`"
                    @click="copy(tab, txt)"
                  >
                    <svg v-if="copied === tab" viewBox="0 0 24 24" fill="none" class="size-[13px]" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
                    <svg v-else viewBox="0 0 24 24" fill="none" class="size-[13px]" aria-hidden="true"><path d="M9 15c0-2.83 0-4.24.88-5.12C10.76 9 12.17 9 15 9h1c2.83 0 4.24 0 5.12.88.88.88.88 2.29.88 5.12v1c0 2.83 0 4.24-.88 5.12-.88.88-2.29.88-5.12.88h-1c-2.83 0-4.24 0-5.12-.88C9 20.24 9 18.83 9 16v-1Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /><path d="M17 9c0-2.96-.05-4.49-.91-5.54a3.6 3.6 0 0 0-.51-.5C14.45 2 12.8 2 9.5 2 6.2 2 4.55 2 3.46 2.96a3.6 3.6 0 0 0-.5.5C2 4.55 2 6.2 2 9.5c0 3.3 0 4.95.96 6.04.15.18.32.35.5.5C4.51 16.95 6.04 17 9 17" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
                  </button>
                  <span class="sr-only" aria-live="polite">{{ copied === tab ? 'Copied' : '' }}</span>
                  <button v-if="clip(txt).more" type="button" class="tcn-more" @click="showAll = true">
                    Show all · {{ clip(txt).more }} more lines
                  </button>
                </div>
                <p v-else-if="openCall.status === 'running' || openCall.status === 'queued'" class="tcn-wait">
                  {{ tab === 'request' ? 'Sending the request' : 'Waiting for the response' }}
                </p>
                <p v-else-if="!openCall.error" class="tcn-none">
                  No {{ tab }} body
                </p>
              </template>
            </template>

            <div v-else-if="tab === 'timing'" class="tcn-timing">
              <div v-for="r in timing" :key="r.label" class="tcn-t-row">
                <span class="tcn-muted">{{ r.label }}</span>
                <span class="tcn-t-track"><span class="tcn-t-fill" :data-tone="r.tone" :style="{ left: r.left, width: `max(2px, ${r.width})` }" /></span>
                <span class="tcn-muted text-right tabular-nums">{{ shortTime(r.ms) }}</span>
              </div>
              <div class="tcn-t-row is-total">
                <span>Total</span>
                <span class="tcn-muted">started at {{ stamp(openCall.start) }}</span>
                <span class="text-right tabular-nums">{{ timeText(openCall) }}</span>
              </div>
            </div>

            <div v-else class="tcn-retries">
              <template v-if="openCall.retries?.length">
                <div v-for="(r, k) in openCall.retries" :key="k" class="tcn-r-row">
                  <span class="tcn-r-n">{{ k + 1 }}</span>
                  <span class="flex min-w-0 flex-1 flex-col">
                    <span>Attempt {{ k + 1 }}<span v-if="r.code != null" class="tcn-code ml-1.5">{{ r.code }}</span></span>
                    <span class="tcn-muted truncate">{{ r.error ?? 'Failed' }} · at {{ stamp(r.start) }}</span>
                  </span>
                  <span class="tcn-muted tabular-nums">{{ shortTime(r.duration) }}</span>
                </div>
                <div class="tcn-r-row">
                  <span class="tcn-r-n is-final">{{ openCall.retries.length + 1 }}</span>
                  <span class="flex min-w-0 flex-1 flex-col">
                    <span>Attempt {{ openCall.retries.length + 1 }}</span>
                    <span class="tcn-muted truncate">{{ statusWord(openCall) }}{{ openCall.code != null ? ` ${openCall.code}` : '' }} · at {{ stamp(openCall.start) }}</span>
                  </span>
                  <span class="tcn-muted tabular-nums">{{ timeText(openCall) }}</span>
                </div>
              </template>
              <p v-else class="tcn-none">
                No retries – it went through the first time.
              </p>
            </div>
          </div>
        </div>
      </Transition>
    </div>

    <!-- footer -->
    <div class="tcn-foot">
      <span class="flex min-w-0 items-center gap-[13px] overflow-hidden whitespace-nowrap">
        <span class="tcn-stat">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19 9H6.66c-1 0-1.51 0-1.64-.31-.12-.3.23-.67.94-1.4L8.29 5M5 15h12.34c1 0 1.51 0 1.64.31.12.3-.23.67-.94 1.4L15.71 19" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
          {{ calls.length }}<span class="tcn-hide-sm"> calls</span>
        </span>
        <span v-if="failed" class="tcn-stat">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" class="tcn-fail-icon"><circle cx="12" cy="12" r="9.25" stroke="currentColor" stroke-width="1.8" /><path d="m14.5 9.5-5 5m0-5 5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
          {{ failed }}<span class="tcn-hide-sm"> failed</span>
        </span>
        <span class="tcn-stat">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><ellipse cx="12" cy="6.5" rx="7.5" ry="3" stroke="currentColor" stroke-width="1.8" /><path d="M4.5 6.5V12c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3V6.5M4.5 12v5.5c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3V12" stroke="currentColor" stroke-width="1.8" /></svg>
          {{ shortCount(tokens) }}<span class="tcn-hide-sm"> tokens</span>
        </span>
        <span class="tcn-stat">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9.25" stroke="currentColor" stroke-width="1.8" /><path d="M12 8v4l2.5 2.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
          <span :class="{ 'tcn-shimmer': isLive }">{{ clock(elapsed) }}</span>
        </span>
      </span>
      <span v-if="isLive" class="tcn-live"><span class="tcn-live-dot" /><span class="tcn-hide-sm">Live</span><span class="sr-only">Run in progress</span></span>
    </div>
  </div>
</template>

<style scoped>
.tcn {
  --tcn-bg: #fff;
  --tcn-fg: rgba(0, 0, 0, 0.88);
  --tcn-fg2: rgba(0, 0, 0, 0.61);
  --tcn-fg3: rgba(0, 0, 0, 0.45);
  --tcn-line: rgba(0, 0, 0, 0.06);
  --tcn-fill: rgba(0, 0, 0, 0.043);
  --tcn-well: rgba(0, 0, 0, 0.03);
  --tcn-raise: #fff;
  --tcn-raise-sh: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 2px rgba(0, 0, 0, 0.08);
  --tcn-hover: rgba(0, 0, 0, 0.03);
  --tcn-sel: rgba(0, 0, 0, 0.05);
  --tcn-dot: rgba(0, 0, 0, 0.2);
  --tcn-run: rgba(0, 96, 226, 0.78);
  --tcn-red: rgb(229, 55, 27);
  --tcn-red-text: rgba(215, 36, 0, 0.855);
  --tcn-red-bg: rgba(245, 43, 0, 0.094);
  --tcn-red-line: rgba(215, 36, 0, 0.34);
  --tcn-llm-bg: rgba(91, 91, 214, 0.1);
  --tcn-llm-line: rgba(91, 91, 214, 0.3);
  --tcn-llm-stripe: rgba(91, 91, 214, 0.2);
  --tcn-tool-bg: rgba(0, 123, 172, 0.086);
  --tcn-tool-line: rgba(0, 123, 172, 0.28);
  --tcn-tool-stripe: rgba(0, 123, 172, 0.18);
  --tcn-mini-llm: rgba(91, 91, 214, 0.42);
  --tcn-mini-tool: rgba(0, 123, 172, 0.36);
  --tcn-mini-fail: rgba(215, 36, 0, 0.5);
  --tcn-queue: rgba(0, 0, 0, 0.27);
  --tcn-now: rgba(0, 96, 226, 0.45);
  --tcn-window: rgba(0, 0, 0, 0.035);
  --tcn-window-line: rgba(0, 0, 0, 0.14);
  --tcn-ok-text: rgba(0, 125, 46, 0.88);
  --tcn-ok-bg: rgba(0, 164, 51, 0.098);
  --tcn-live-text: rgba(0, 109, 203, 0.95);
  --tcn-live-bg: rgba(0, 143, 245, 0.098);
  --ui-tcnc-a0: rgba(0, 96, 226, 0.78);
  --ui-tcnc-a1: rgba(166, 81, 240, 0.85);
  --ui-tcnc-a2: rgba(20, 160, 120, 0.85);
  --ui-tcnc-a3: rgba(242, 138, 46, 0.9);
  --ui-tcnc-a4: rgba(226, 64, 140, 0.85);
  --ui-tcnc-a5: rgba(110, 110, 120, 0.85);

  background: var(--tcn-bg);
  color: var(--tcn-fg);
  border-radius: 14px;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  font-size: 12px;
  line-height: 16px;
  --tcn-cols: 16px minmax(0, 1fr) 116px 64px 52px minmax(0, 1.195fr);
}
.dark .tcn,
[data-theme='dark'] .tcn {
  --tcn-bg: rgb(28, 28, 31);
  --tcn-fg: rgba(255, 255, 255, 0.9);
  --tcn-fg2: rgba(255, 255, 255, 0.62);
  --tcn-fg3: rgba(255, 255, 255, 0.45);
  --tcn-line: rgba(255, 255, 255, 0.08);
  --tcn-fill: rgba(255, 255, 255, 0.07);
  --tcn-well: rgba(255, 255, 255, 0.04);
  --tcn-raise: rgba(255, 255, 255, 0.1);
  --tcn-raise-sh: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.3);
  --tcn-hover: rgba(255, 255, 255, 0.035);
  --tcn-sel: rgba(255, 255, 255, 0.07);
  --tcn-dot: rgba(255, 255, 255, 0.28);
  --tcn-run: rgba(77, 141, 255, 0.9);
  --tcn-red: rgb(255, 107, 95);
  --tcn-red-text: rgb(255, 138, 122);
  --tcn-red-bg: rgba(255, 53, 35, 0.17);
  --tcn-red-line: rgba(255, 107, 95, 0.4);
  --tcn-llm-bg: rgba(140, 140, 255, 0.15);
  --tcn-llm-line: rgba(140, 140, 255, 0.38);
  --tcn-llm-stripe: rgba(140, 140, 255, 0.26);
  --tcn-tool-bg: rgba(92, 198, 238, 0.13);
  --tcn-tool-line: rgba(92, 198, 238, 0.34);
  --tcn-tool-stripe: rgba(92, 198, 238, 0.24);
  --tcn-mini-llm: rgba(140, 140, 255, 0.42);
  --tcn-mini-tool: rgba(92, 198, 238, 0.38);
  --tcn-mini-fail: rgba(255, 107, 95, 0.55);
  --tcn-queue: rgba(255, 255, 255, 0.25);
  --tcn-now: rgba(77, 141, 255, 0.55);
  --tcn-window: rgba(255, 255, 255, 0.035);
  --tcn-window-line: rgba(255, 255, 255, 0.18);
  --tcn-ok-text: rgb(95, 200, 138);
  --tcn-ok-bg: rgba(0, 240, 74, 0.12);
  --tcn-live-text: rgb(112, 184, 255);
  --tcn-live-bg: rgba(0, 119, 255, 0.227);
  --ui-tcnc-a0: rgba(77, 141, 255, 0.85);
  --ui-tcnc-a4: rgba(244, 114, 182, 0.85);
  --ui-tcnc-a5: rgba(170, 170, 180, 0.85);
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.3);
}

.tcn-muted { color: var(--tcn-fg2); }

/* toolbar */
.tcn-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; height: 48px; }
.tcn-seg { display: inline-flex; gap: 2px; padding: 2px; border-radius: 8px; background: var(--tcn-fill); }
.tcn-seg-btn {
  display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 9px; border-radius: 6px;
  font-weight: 500; color: var(--tcn-fg2); white-space: nowrap; cursor: pointer;
  transition: background-color .15s, color .15s, box-shadow .15s;
}
.tcn-seg-btn:hover { color: var(--tcn-fg); }
.tcn-seg-btn[aria-checked='true'], .tcn-seg-btn[aria-selected='true'] { background: var(--tcn-raise); color: var(--tcn-fg); box-shadow: var(--tcn-raise-sh); }
.tcn-count { font-weight: 400; color: var(--tcn-fg3); font-variant-numeric: tabular-nums; }
.tcn-search {
  display: flex; align-items: center; gap: 6px; width: 240px; height: 28px; padding-left: 9px; border-radius: 8px;
  background: var(--tcn-fill); color: var(--tcn-fg3); box-shadow: inset 0 0 0 0.5px transparent; transition: box-shadow .15s; cursor: text;
}
.tcn-search:focus-within { box-shadow: inset 0 0 0 0.5px var(--tcn-window-line), inset 0 0 0 1px var(--tcn-line); }
.tcn-search input { flex: 1; min-width: 0; height: 100%; background: transparent; border: 0; outline: none; font-size: 12px; color: var(--tcn-fg); padding-right: 8px; }
.tcn-search input::placeholder { color: var(--tcn-fg3); }
.tcn-search input::-webkit-search-cancel-button { display: none; }

/* overview */
.tcn-ov-wrap { padding: 0 12px 10px; }
.tcn-ov {
  position: relative; height: 52px; border-radius: 8px; background: var(--tcn-well); overflow: hidden;
  box-shadow: inset 0 0 0 0.5px var(--tcn-line); cursor: crosshair; touch-action: none; outline: none;
}
.tcn-ov:focus-visible { box-shadow: inset 0 0 0 0.5px var(--tcn-line), 0 0 0 2px var(--tcn-now); }
.tcn-tick { position: absolute; top: 0; bottom: 0; width: 0.5px; background: var(--tcn-line); pointer-events: none; }
.tcn-tick > span { position: absolute; left: 5px; top: 3px; font-size: 11px; line-height: 14px; color: var(--tcn-fg3); white-space: nowrap; }
.tcn-mini { position: absolute; height: 4.5px; border-radius: 1.5px; background: var(--tcn-mini-llm); pointer-events: none; transition: width .3s linear, left .4s ease; }
.tcn-mini[data-tone='tool'] { background: var(--tcn-mini-tool); }
.tcn-mini[data-tone='failed'] { background: var(--tcn-mini-fail); }
.tcn-window { position: absolute; top: 0; bottom: 0; border-radius: 4px; background: var(--tcn-window); box-shadow: inset 0 0 0 0.5px var(--tcn-window-line); pointer-events: none; }
.tcn-ov-now { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--tcn-now); pointer-events: none; }

/* table */
.tcn-table { position: relative; border-top: 1px solid var(--tcn-line); }
.tcn-grid { display: grid; grid-template-columns: var(--tcn-cols); column-gap: 10px; padding: 0 12px 0 10px; align-items: center; }
.tcn-grid > [role='columnheader'], .tcn-grid > [role='gridcell'] { display: flex; align-items: center; height: 28px; min-width: 0; }
.tcn-head { height: 28px; box-shadow: inset 0 -0.5px 0 var(--tcn-line); scrollbar-gutter: stable; overflow: hidden; }
.tcn-hlabel { font-weight: 500; color: var(--tcn-fg3); }
.tcn-hbtn {
  display: inline-flex; align-items: center; gap: 4px; height: 20px; padding: 0 5px; margin: 0 -5px; border-radius: 5px;
  font-weight: 500; color: var(--tcn-fg3); cursor: pointer; white-space: nowrap; transition: color .15s, background-color .15s;
}
.tcn-hbtn:hover { color: var(--tcn-fg); background: var(--tcn-fill); }
.tcn-hbtn[data-on] { color: var(--tcn-fg); }
.tcn-hbtn svg { width: 10px; height: 10px; opacity: 0; transition: opacity .15s, transform .2s; }
.tcn-hbtn:hover svg { opacity: .4; }
.tcn-hbtn[data-on] svg { opacity: .7; }
.tcn-hbtn svg.is-up { transform: rotate(180deg); }
.tcn-scroll { overflow-y: auto; overflow-x: hidden; scrollbar-gutter: stable; overscroll-behavior: contain; }

.tcn-row {
  position: absolute; left: 0; right: 0; top: 0; height: 28px; cursor: default; outline: none;
  transition: transform .32s cubic-bezier(.2, .7, .2, 1), background-color .12s;
}
.tcn-row:hover { background: var(--tcn-hover); }
.tcn-row.is-open { background: var(--tcn-sel); }
.tcn-row:focus-visible { box-shadow: inset 0 0 0 2px var(--tcn-now); }
.tcn-row.is-new > * { animation: tcn-row-in .45s cubic-bezier(.2, .7, .2, 1) backwards; }
.tcn-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--tcn-dot); }
.tcn-row[data-status='failed'] .tcn-dot { background: var(--tcn-red); }
.tcn-row[data-status='running'] .tcn-dot { background: var(--tcn-run); animation: tcn-pulse 1.2s ease-in-out infinite; }
.tcn-row[data-status='queued'] .tcn-dot { background: transparent; box-shadow: inset 0 0 0 1px var(--tcn-dot); }
.tcn-tile {
  display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; width: 18px; height: 18px; border-radius: 5px;
  background: var(--tcn-raise); box-shadow: var(--tcn-raise-sh); color: var(--tcn-fg);
}
.tcn-tile.is-lg { width: 26px; height: 26px; border-radius: 7px; }
.tcn-name { font-size: 13px; line-height: 20px; flex-shrink: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tcn-detail { font-size: 12px; line-height: 20px; color: var(--tcn-fg3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.tcn-row[data-status='running'] .tcn-name,
.tcn-row[data-status='running'] [role='gridcell']:nth-child(5) > span { animation: tcn-shimmer-kf 1.8s linear infinite; }
.tcn-row[data-status='running'] .tcn-name { --tcn-sh: var(--tcn-fg); }
.tcn-row[data-status='running'] [role='gridcell']:nth-child(5) > span { --tcn-sh: var(--tcn-fg2); }
.tcn-row[data-status='running'] .tcn-name,
.tcn-row[data-status='running'] [role='gridcell']:nth-child(5) > span,
.tcn-shimmer {
  background: linear-gradient(90deg, var(--tcn-sh) 0%, var(--tcn-sh) 38%, rgba(128, 128, 128, 0.35) 50%, var(--tcn-sh) 62%, var(--tcn-sh) 100%);
  background-size: 250% 100%; -webkit-background-clip: text; background-clip: text; color: transparent;
}
.tcn-shimmer { --tcn-sh: var(--tcn-fg3); animation: tcn-shimmer-kf 1.8s linear infinite; }
.tcn-code { flex-shrink: 0; height: 16px; padding: 0 5px; border-radius: 4px; font-size: 11px; font-weight: 500; line-height: 16px; color: var(--tcn-red-text); background: var(--tcn-red-bg); }
.tcn-retry { flex-shrink: 0; height: 16px; padding: 0 5px; border-radius: 4px; font-size: 11px; font-weight: 500; line-height: 16px; color: var(--tcn-fg2); background: var(--tcn-fill); }
.tcn-fail-text { color: var(--tcn-red-text); }

.tcn-mark { display: grid; grid-template-columns: repeat(3, 3px); gap: 1.5px; width: 16px; height: 16px; padding: 2px 2.5px; flex-shrink: 0; align-content: center; }
.tcn-mark i { width: 3px; height: 3px; border-radius: 0.75px; background: var(--tcn-agent); }
.tcn-mark i.off { opacity: 0; }
.tcn-mark.is-busy i { animation: tcn-twinkle .9s ease-in-out infinite alternate; }
.tcn-mark.is-busy i.off { animation-name: tcn-twinkle-off; }

.tcn-wf { position: relative; overflow: hidden; }
.tcn-queue { position: absolute; top: 13.5px; height: 1px; background: var(--tcn-queue); }
.tcn-bar-fill {
  position: absolute; top: 8px; height: 12px; border-radius: 4px; overflow: hidden;
  --tcn-b: var(--tcn-llm-bg); --tcn-l: var(--tcn-llm-line); --tcn-s: var(--tcn-llm-stripe);
  background:
    repeating-linear-gradient(-45deg, var(--tcn-s) 0 1.5px, transparent 1.5px 4px) 0 0 / var(--tcn-stripe) 100% no-repeat,
    var(--tcn-b);
  box-shadow: inset 0 0 0 0.5px var(--tcn-l);
}
.tcn-bar-fill[data-tone='tool'] { --tcn-b: var(--tcn-tool-bg); --tcn-l: var(--tcn-tool-line); --tcn-s: var(--tcn-tool-stripe); }
.tcn-bar-fill[data-tone='failed'] { --tcn-b: var(--tcn-red-bg); --tcn-l: var(--tcn-red-line); --tcn-s: var(--tcn-red-line); }
.tcn-row.is-new .tcn-bar-fill { animation: tcn-grow .5s cubic-bezier(.2, .7, .2, 1) backwards; transform-origin: left center; }
.tcn-sheen { position: absolute; inset: 0; border-radius: inherit; }
.tcn-sheen::before {
  content: ''; position: absolute; inset: 0;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.55), transparent) 0 0 / 40% 100% no-repeat;
  animation: tcn-sheen-kf 1.6s linear infinite;
}
.tcn-sheen::after { content: ''; position: absolute; top: 1px; bottom: 1px; right: 0; width: 1.5px; border-radius: 1px; background: var(--tcn-run); opacity: .7; box-shadow: 0 0 4px var(--tcn-run); }
.dark .tcn-sheen::before, [data-theme='dark'] .tcn-sheen::before { background-image: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.16), transparent); }
.tcn-wf-now { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--tcn-now); opacity: .6; }
.tcn-empty { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: var(--tcn-fg3); pointer-events: none; }

.tcn-legend {
  position: absolute; z-index: 3; top: 24px; right: 12px; display: flex; flex-direction: column; gap: 6px; padding: 10px 12px;
  border-radius: 10px; background: var(--tcn-bg); color: var(--tcn-fg2); pointer-events: none;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 10px 24px -8px rgba(0, 0, 0, 0.18), 0 1px 2px rgba(0, 0, 0, 0.05);
  opacity: 0; transform: translateY(-3px); transition: opacity .15s, transform .15s;
}
.dark .tcn-legend, [data-theme='dark'] .tcn-legend { background: rgb(44, 44, 48); box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 10px 24px -8px rgba(0, 0, 0, 0.6); }
.tcn-legend.is-on { opacity: 1; transform: none; }
.tcn-legend-row { display: flex; align-items: center; gap: 8px; height: 16px; white-space: nowrap; }
.tcn-legend-row i, .tcn-t-fill { display: block; width: 18px; height: 8px; border-radius: 2.5px; background: var(--tcn-llm-bg); box-shadow: inset 0 0 0 0.5px var(--tcn-llm-line); }
.tcn-legend-row i[data-tone='queue'], .tcn-t-fill[data-tone='queue'] { height: 1px; border-radius: 0; background: var(--tcn-queue); box-shadow: none; }
.tcn-legend-row i[data-tone='wait'], .tcn-t-fill[data-tone='wait'] { background: repeating-linear-gradient(-45deg, var(--tcn-llm-stripe) 0 1.5px, transparent 1.5px 4px), var(--tcn-llm-bg); }
.tcn-legend-row i[data-tone='tool'], .tcn-t-fill[data-tone='tool'] { background: var(--tcn-tool-bg); box-shadow: inset 0 0 0 0.5px var(--tcn-tool-line); }
.tcn-legend-row i[data-tone='failed'], .tcn-t-fill[data-tone='failed'] { background: var(--tcn-red-bg); box-shadow: inset 0 0 0 0.5px var(--tcn-red-line); }

/* details */
.tcn-details {
  position: absolute; z-index: 2; top: 0; right: 0; bottom: 0; width: 440px; display: flex; flex-direction: column;
  background: var(--tcn-bg); box-shadow: -0.5px 0 0 rgba(0, 0, 0, 0.08), -16px 0 32px -18px rgba(0, 0, 0, 0.22);
}
.dark .tcn-details, [data-theme='dark'] .tcn-details { box-shadow: -0.5px 0 0 rgba(255, 255, 255, 0.1), -16px 0 32px -18px rgba(0, 0, 0, 0.7); }
.tcn-d-head { display: flex; align-items: center; gap: 10px; height: 54px; padding: 2px 8px 0 14px; flex-shrink: 0; }
.tcn-d-name { font-size: 13px; font-weight: 500; line-height: 18px; }
.tcn-d-detail { font-weight: 400; color: var(--tcn-fg3); }
.tcn-d-sub { color: var(--tcn-fg3); }
.tcn-badge { flex-shrink: 0; height: 20px; padding: 0 7px; border-radius: 5px; font-weight: 500; line-height: 20px; color: var(--tcn-ok-text); background: var(--tcn-ok-bg); }
.tcn-badge[data-status='failed'] { color: var(--tcn-red-text); background: var(--tcn-red-bg); }
.tcn-badge[data-status='running'] { color: var(--tcn-live-text); background: var(--tcn-live-bg); }
.tcn-badge[data-status='queued'] { color: var(--tcn-fg2); background: var(--tcn-fill); }
.tcn-icon-btn { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; border-radius: 6px; color: var(--tcn-fg3); cursor: pointer; transition: background-color .15s, color .15s; }
.tcn-icon-btn:hover { background: var(--tcn-fill); color: var(--tcn-fg); }
.tcn-panel { flex: 1; min-height: 0; overflow-y: auto; padding: 10px 14px 14px; }
.tcn-pre {
  margin: 0; padding: 12px; border-radius: 8px; background: var(--tcn-well); box-shadow: inset 0 0 0 0.5px var(--tcn-line);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; line-height: 18px; white-space: pre-wrap; word-break: break-word;
  max-height: 250px; overflow: auto; outline: none;
}
.tcn-pre:focus-visible { box-shadow: inset 0 0 0 0.5px var(--tcn-line), 0 0 0 2px var(--tcn-now); }
.tcn-k { color: var(--tcn-fg2); }
.tcn-copy { position: absolute; top: 6px; right: 6px; }
.tcn-more { margin-top: 8px; height: 24px; padding: 0 9px; border-radius: 6px; font-weight: 500; color: var(--tcn-fg2); background: var(--tcn-fill); cursor: pointer; }
.tcn-error { margin-bottom: 8px; padding: 9px 12px; border-radius: 8px; color: var(--tcn-red-text); background: var(--tcn-red-bg); line-height: 18px; }
.tcn-wait { --tcn-sh: var(--tcn-fg3); padding: 6px 0; animation: tcn-shimmer-kf 1.8s linear infinite; background: linear-gradient(90deg, var(--tcn-sh) 0%, var(--tcn-sh) 38%, rgba(128, 128, 128, 0.25) 50%, var(--tcn-sh) 62%, var(--tcn-sh) 100%) 0 0 / 250% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; width: max-content; }
.tcn-none { padding: 6px 0; color: var(--tcn-fg3); }
.tcn-timing { display: flex; flex-direction: column; border-radius: 8px; background: var(--tcn-well); box-shadow: inset 0 0 0 0.5px var(--tcn-line); padding: 4px 12px; }
.tcn-t-row { display: grid; grid-template-columns: 110px minmax(0, 1fr) 56px; gap: 10px; align-items: center; height: 30px; }
.tcn-t-row + .tcn-t-row { box-shadow: 0 -0.5px 0 var(--tcn-line); }
.tcn-t-row.is-total { font-weight: 500; }
.tcn-t-row.is-total .tcn-muted { font-weight: 400; }
.tcn-t-track { position: relative; height: 10px; display: flex; align-items: center; }
.tcn-t-fill { position: absolute; height: 10px; width: auto; }
.tcn-t-fill[data-tone='queue'] { height: 1px; }
.tcn-retries { display: flex; flex-direction: column; gap: 2px; }
.tcn-r-row { display: flex; align-items: center; gap: 10px; padding: 8px 4px; }
.tcn-r-row + .tcn-r-row { box-shadow: 0 -0.5px 0 var(--tcn-line); }
.tcn-r-n { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: 50%; font-size: 11px; font-weight: 500; color: var(--tcn-red-text); background: var(--tcn-red-bg); flex-shrink: 0; }
.tcn-r-n.is-final { color: var(--tcn-ok-text); background: var(--tcn-ok-bg); }

.tcn-slide-enter-active, .tcn-slide-leave-active { transition: transform .28s cubic-bezier(.2, .7, .2, 1), opacity .28s; }
.tcn-slide-enter-from, .tcn-slide-leave-to { transform: translateX(24px); opacity: 0; }

/* footer */
.tcn-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; height: 40px; padding: 0 12px 0 14px; border-top: 1px solid var(--tcn-line); color: var(--tcn-fg3); }
.tcn-stat { display: inline-flex; align-items: center; gap: 5px; font-variant-numeric: tabular-nums; }
.tcn-stat svg { width: 14px; height: 14px; flex-shrink: 0; }
.tcn-fail-icon { color: var(--tcn-red); }
.tcn-live { display: inline-flex; align-items: center; gap: 5px; height: 20px; padding: 0 7px; border-radius: 5px; font-weight: 500; color: var(--tcn-live-text); background: var(--tcn-live-bg); flex-shrink: 0; }
.tcn-live-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; animation: tcn-pulse 1.6s ease-in-out infinite; }

/* responsive */
@container (max-width: 700px) {
  .tcn-grid { grid-template-columns: 16px minmax(0, 1fr) 64px 52px minmax(0, 1fr); }
  .tcn-col-agent { display: none !important; }
}
@container (max-width: 520px) {
  .tcn-grid { grid-template-columns: 16px minmax(0, 1.3fr) 48px minmax(0, 1fr); }
  .tcn-col-size { display: none !important; }
  .tcn-bar { flex-wrap: wrap; height: auto; }
  .tcn-seg { max-width: 100%; overflow-x: auto; scrollbar-width: none; }
  .tcn-search { width: 100%; }
  .tcn-details { width: 100%; }
}
@container (max-width: 420px) {
  .tcn-hide-sm { display: none; }
  .tcn-live { padding: 0 7px; }
}

@media (prefers-reduced-motion: reduce) {
  .tcn *, .tcn *::before, .tcn *::after { animation: none !important; transition: none !important; }
}
</style>

<style>
@keyframes tcn-row-in { from { opacity: 0; transform: translateY(6px); } }
@keyframes tcn-grow { from { transform: scaleX(0); } }
@keyframes tcn-pulse { 50% { opacity: .35; } }
@keyframes tcn-shimmer-kf { from { background-position: 100% 0; } to { background-position: -50% 0; } }
@keyframes tcn-sheen-kf { from { background-position: -60% 0; } to { background-position: 160% 0; } }
@keyframes tcn-twinkle { from { opacity: 1; } to { opacity: .55; } }
@keyframes tcn-twinkle-off { from { opacity: 0; } to { opacity: .6; } }
</style>

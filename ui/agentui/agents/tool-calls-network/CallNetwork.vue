<script lang="ts">
import type { Filter, NetworkCall, SortKey } from './tool-calls-network'

export const ROW_H = 28
const LIVE_SPAN = 36_000
const LIVE_LEAD = 2_700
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
import { useTicker } from '../../../motion'
import CallBar from './CallBar.vue'
import CallStrip from './CallStrip.vue'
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
  type ToolCallsNetworkProps,
} from './tool-calls-network'

type Tab = 'request' | 'response' | 'timing' | 'retries'

// The insides of ToolCallsNetwork, which hands the clock over as a function: a tick then reaches only what moves
const props = defineProps<Omit<ToolCallsNetworkProps, 'now' | 'rows' | 'title' | 'agents'> & {
  now: () => number | undefined
  agents: NetworkAgent[]
  rows: number
  title: string
}>()

const emit = defineEmits<{
  'update:openId': [id: string | null]
  'openChange': [id: string | null, call?: NetworkCall]
}>()

defineSlots<{
  icon?: (p: { call: NetworkCall, size: number }) => unknown
}>()

const uid = useId()
/** A text that follows the clock without redrawing the table around it */
const LiveText = (p: { text: () => string }) => p.text()
LiveText.props = ['text']

/* clock */
const ownClock = ref(0)
const mountedAt = ref(0)
const clockNow = computed(() => props.now() ?? ownClock.value)
const isLive = computed(() => props.live ?? props.calls.some(c => c.status === 'running' || c.status === 'queued'))
const endOf = (c: NetworkCall) => c.end ?? Math.max(c.start, clockNow.value)
const readNow = () => clockNow.value
/** For labels, which need not change more than once a second */
const secondNow = computed(() => Math.floor(clockNow.value / 1000) * 1000)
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
  const now = key === 'time' ? clockNow.value : 0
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
const pct = (ms: number) => `${(ms / total.value) * 100}%`
// The overview moves in half pixels
const stripStep = computed(() => Math.max(1, total.value / Math.max(1, stripW.value) / 2))
const stripNow = computed(() => Math.floor(clockNow.value / stripStep.value) * stripStep.value)
const readStripNow = () => stripNow.value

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

// Bars have a fixed place on a strip per row; only the strips slide along with the view
const span = computed(() => +(view.value[1] - view.value[0]).toFixed(3))
const stripShift = () => `translateX(${(-(view.value[0] / span.value) * 100).toFixed(3)}%)`
// Read by the template without following it
let shift = stripShift()
const shiftNow = () => shift
watch(stripShift, (now) => {
  shift = now
  scroller.value?.querySelectorAll<HTMLElement>('.tcn-strip').forEach(el => (el.style.transform = now))
}, { flush: 'post' })

const viewNowPct = computed(() => {
  const p = (clockNow.value - view.value[0]) / span.value
  return isLive.value && p >= 0 && p <= 1 ? `${(p * 100).toFixed(3)}%` : null
})
const readWindow = (): [number, number] | null => {
  if (range.value) return range.value
  if (!isLive.value) return null
  const end = Math.max(stripNow.value + LIVE_LEAD, LIVE_SPAN)
  return [end - LIVE_SPAN, end]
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
const localOpen = ref<string | null>(props.defaultOpenId ?? null)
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
const sizeText = (c: NetworkCall) => (c.kind === 'llm' ? (c.tokensIn ?? c.tokensOut) != null ? `${shortCount(callSize(c))} tok` : '–' : c.bytes != null ? shortBytes(c.bytes) : '–')
const timeText = (c: NetworkCall) => shortTime(endOf(c) - c.start)
const timeLabel = (c: NetworkCall) => shortTime((c.end ?? Math.max(c.start, secondNow.value)) - c.start)
const rowLabel = (c: NetworkCall) => {
  const status = [statusWord(c), c.status === 'done' || c.status === 'failed' ? c.code : undefined].filter(v => v != null).join(' ')
  const retried = c.retries?.length ? `, retried ${c.retries.length}×` : ''
  return `${c.name}${c.detail ? ` ${c.detail}` : ''}, ${kindWord(c)} by ${agentOf(c).name}, ${status}${retried}, ${timeLabel(c)}`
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
useTicker(root, () => (ownClock.value = Date.now() - (props.startedAt ?? mountedAt.value)), { fps: 5, active: () => props.now() === undefined && isLive.value })
onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  known = new Set(props.calls.map(c => c.id))
  mountedAt.value = Date.now()
  ro = new ResizeObserver(() => { if (strip.value) stripW.value = strip.value.clientWidth })
  if (strip.value) ro.observe(strip.value)
  const el = scroller.value
  if (el && sortKey.value === 'start') {
    el.scrollTop = el.scrollHeight
    scrollTop.value = el.scrollTop
  }
})
onBeforeUnmount(() => {
  ro?.disconnect()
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
        <UIcon name="i-hugeicons-search-01" class="size-3.5 shrink-0" />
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
        <CallStrip :calls="calls" :total="total" :live="isLive" :now="readStripNow" :box="readWindow" />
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
              Name<UIcon name="i-hugeicons-arrow-down-01" class="tcn-sort" :class="{ 'is-up': sortKey === 'name' && sortDir === 1 }" />
            </button>
          </span>
          <span role="columnheader" class="tcn-col-agent tcn-hlabel">Agent</span>
          <span role="columnheader" class="tcn-col-size justify-end" :aria-sort="ariaSort('size')">
            <button type="button" class="tcn-hbtn" :data-on="sortKey === 'size' || undefined" @click="sortBy('size')">
              Size<UIcon name="i-hugeicons-arrow-down-01" class="tcn-sort" :class="{ 'is-up': sortKey === 'size' && sortDir === 1 }" />
            </button>
          </span>
          <span role="columnheader" class="justify-end" :aria-sort="ariaSort('time')">
            <button type="button" class="tcn-hbtn" :data-on="sortKey === 'time' || undefined" @click="sortBy('time')">
              Time<UIcon name="i-hugeicons-arrow-down-01" class="tcn-sort" :class="{ 'is-up': sortKey === 'time' && sortDir === 1 }" />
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
              Waterfall<UIcon name="i-hugeicons-arrow-down-01" class="tcn-sort" :class="{ 'is-up': sortKey === 'start' && sortDir === 1 }" />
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
                :style="{ transform: `translateY(${4 + i * ROW_H}px)` }"
                @click="rowClick(c)"
                @keydown="rowKey($event, i, c)"
                @focus="focusId = c.id"
              >
                <span role="gridcell" class="justify-center"><span class="tcn-dot" /></span>
                <span role="gridcell" class="min-w-0 gap-2 overflow-hidden" :title="`${c.name}${c.detail ? ` ${c.detail}` : ''}`">
                  <span class="tcn-tile">
                    <slot name="icon" :call="c" :size="11" />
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
                    <i v-for="k in 9" :key="k" :class="{ off: !(agentOf(c).mark & (1 << (9 - k))) }" :style="{ animationDelay: `${(Math.floor((k - 1) / 3) + ((k - 1) % 3)) * 120}ms` }" />
                  </span>
                  <span class="tcn-muted truncate">{{ agentOf(c).name }}</span>
                </span>
                <span role="gridcell" class="tcn-col-size tcn-muted justify-end tabular-nums" :class="{ 'tcn-faint': sizeText(c) === '–' }">{{ sizeText(c) }}</span>
                <span role="gridcell" class="justify-end tabular-nums">
                  <span class="tcn-muted" :class="{ 'tcn-fail-text': c.status === 'failed' }"><LiveText :text="() => timeText(c)" /></span>
                </span>
                <span role="gridcell" class="tcn-wf">
                  <span class="tcn-strip" :style="{ transform: shiftNow() }"><CallBar :call="c" :span="span" :now="readNow" /></span>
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
              <slot name="icon" :call="openCall" :size="14" />
            </span>
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="tcn-d-name truncate">{{ openCall.name }}<span v-if="openCall.detail" class="tcn-d-detail">{{ ` ${openCall.detail}` }}</span></span>
              <span class="tcn-d-sub truncate"><LiveText :text="() => subLine(openCall!)" /></span>
            </span>
            <span class="tcn-badge" :data-status="openCall.status">{{ statusWord(openCall) }}</span>
            <button type="button" class="tcn-icon-btn size-7" aria-label="Close details" @click="closeDetails">
              <UIcon name="i-hugeicons-cancel-01" class="size-3.5" />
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
                    <UIcon v-else name="i-hugeicons-copy-01" class="size-[13px]" />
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
          <UIcon name="i-hugeicons-arrow-data-transfer-horizontal" class="tcn-stat-ic" />
          {{ calls.length }}<span class="tcn-hide-sm"> calls</span>
        </span>
        <span class="tcn-stat">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" class="tcn-fail-icon" :class="{ 'is-on': failed }"><circle cx="12" cy="12" r="9.25" stroke="currentColor" stroke-width="1.8" /><path d="m14.5 9.5-5 5m0-5 5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
          {{ failed }}<span class="tcn-hide-sm"> failed</span>
        </span>
        <span class="tcn-stat">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><ellipse cx="12" cy="6.5" rx="7.5" ry="3" stroke="currentColor" stroke-width="1.8" /><path d="M4.5 6.5V12c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3V6.5M4.5 12v5.5c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3V12" stroke="currentColor" stroke-width="1.8" /></svg>
          {{ shortCount(tokens) }}<span class="tcn-hide-sm"> tokens</span>
        </span>
        <span class="tcn-stat">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9.25" stroke="currentColor" stroke-width="1.8" /><path d="M12 8v4l2.5 2.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
          <span :class="{ 'tcn-shimmer': isLive }"><LiveText :text="() => clock(elapsed)" /></span>
        </span>
      </span>
      <span v-if="isLive" class="tcn-live"><span class="tcn-live-dot" /><span class="tcn-hide-sm">Live</span><span class="sr-only">Run in progress</span></span>
    </div>
  </div>
</template>

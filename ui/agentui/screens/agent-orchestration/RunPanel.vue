<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import AoChip from './AoChip.vue'
import AoMark from './AoMark.vue'
import TraceBar from './TraceBar.vue'
import TraceNow from './TraceNow.vue'
import {
  EVENT_ICON, EVENT_LABEL, STATUS_LABEL, axisLabel, clock, dur, layoutTree, money, niceAxis, tok,
  type AoAgent, type AoEvent, type AoFigures, type AoNode, type AoSpan, type AoTab,
} from './orchestration'

const props = defineProps<{
  agents: AoAgent[]
  figures: Map<string, AoFigures>
  spans: AoSpan[]
  /** Events up to the clock, newest first */
  events: AoEvent[]
  now: number
  /** The finer clock the running bars and the now line follow */
  at: () => number
  selected: string | null
  summary: { done: number, total: number, tokensIn: number, tokensOut: number, tokensCached: number, cost: number }
  loading?: boolean
  empty?: boolean
}>()
const emit = defineEmits<{ open: [id: string] }>()
const tab = defineModel<AoTab>('tab', { required: true })
const height = defineModel<number>('height', { required: true })
const folded = defineModel<boolean>('folded', { default: false })

const MIN_H = 160
const maxH = ref(610)

const tree = computed(() => layoutTree(props.agents))
const order = computed(() => tree.value.order)
const byId = computed(() => new Map(props.agents.map(a => [a.id, a])))
const branch = computed(() => {
  const n = props.selected ? tree.value.nodes.get(props.selected) : undefined
  if (!n) return null
  const ids = new Set<string>()
  const walk = (x: AoNode) => {
    ids.add(x.agent.id)
    x.children.forEach(walk)
  }
  walk(n)
  return ids
})

// --- Tabs: one stop, arrows move
const TABS: { id: AoTab, icon: string }[] = [
  { id: 'Trace', icon: 'i-hugeicons-layers-01' },
  { id: 'Tokens & cost', icon: 'i-hugeicons-coins-01' },
  { id: 'Events', icon: 'i-hugeicons-check-list' },
]
const tabEls = ref<HTMLButtonElement[]>([])
const errors = computed(() => props.events.filter(e => e.type === 'error').length)
// The selected tab sits on a fill that slides between tabs
const tabsReady = ref(false)
const fill = ref({ x: 0, w: 0 })
function measureFill() {
  const b = tabEls.value[TABS.findIndex(t => t.id === tab.value)]
  if (b) fill.value = { x: b.offsetLeft, w: b.offsetWidth }
}
// Tabs turn to icons and the axis thins out on a narrow stage
const rootEl = ref<HTMLElement>()
const ticksW = ref(800)
let ro: ResizeObserver | undefined
onMounted(() => {
  measureFill()
  tabsReady.value = true
  document.fonts?.ready.then(measureFill)
  ro = new ResizeObserver(() => {
    measureFill()
    const w = rootEl.value?.querySelector<HTMLElement>('.ao-trace__ticks')?.clientWidth
    if (w) ticksW.value = w
  })
  if (rootEl.value) ro.observe(rootEl.value)
})
onBeforeUnmount(() => ro?.disconnect())
watch([tab, errors, () => props.loading], () => nextTick(measureFill))
function onTabKey(e: KeyboardEvent, i: number) {
  const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key]
  if (to == null) return
  e.preventDefault()
  const t = TABS[(to + TABS.length) % TABS.length]!
  tab.value = t.id
  nextTick(() => tabEls.value[TABS.indexOf(t)]?.focus())
}
function focusTab() {
  tabEls.value[TABS.findIndex(t => t.id === tab.value)]?.focus()
}

// --- Resize from the top edge
let drag: { y: number, h: number, s: number } | null = null
function onGripDown(e: PointerEvent) {
  if (e.button !== 0) return
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  const s = el.getBoundingClientRect().width / el.offsetWidth || 1
  drag = { y: e.clientY, h: height.value, s }
  maxH.value = Math.max(MIN_H, ((el.closest('.ao') as HTMLElement | null)?.offsetHeight ?? 800) - 220)
  folded.value = false
}
function onGripMove(e: PointerEvent) {
  if (!drag) return
  height.value = Math.round(Math.min(maxH.value, Math.max(MIN_H, drag.h - (e.clientY - drag.y) / drag.s)))
}
const onGripUp = () => (drag = null)
function onGripKey(e: KeyboardEvent) {
  const step = e.shiftKey ? 64 : 16
  const map: Record<string, number> = { ArrowUp: height.value + step, ArrowDown: height.value - step, Home: MIN_H, End: maxH.value }
  const v = map[e.key]
  if (v == null) return
  e.preventDefault()
  folded.value = false
  height.value = Math.min(maxH.value, Math.max(MIN_H, v))
}

// --- Trace
const axis = computed(() => {
  const ends = props.spans.map(s => s.end ?? props.now)
  // About 88px per step, at least five steps; labels closer than 60px show every other one
  const { step, max } = niceAxis(Math.max(props.now, ...ends) / 1000, Math.max(5, ticksW.value / 88))
  const ticks: number[] = []
  for (let t = 0; t <= max + 1e-6; t += step) ticks.push(t)
  const every = Math.max(1, Math.ceil(60 / ((step / max) * ticksW.value)))
  return { step, max: max * 1000, ticks, every }
})
const pct = (ms: number) => `${Math.max(0, Math.min(100, (ms / axis.value.max) * 100))}%`
const spansOf = computed(() => {
  const m = new Map<string, AoSpan[]>()
  for (const s of props.spans) {
    if (s.kind === 'agent') continue
    if (!m.has(s.agent)) m.set(s.agent, [])
    m.get(s.agent)!.push(s)
  }
  return m
})
const expanded = ref(new Set<string>())
function toggle(id: string, on = !expanded.value.has(id)) {
  const next = new Set(expanded.value)
  if (on) next.add(id)
  else next.delete(id)
  expanded.value = next
}

interface Row { key: string, agent: AoAgent, depth: number, call?: AoSpan }
const rows = computed<Row[]>(() => {
  const out: Row[] = []
  for (const n of order.value) {
    out.push({ key: n.agent.id, agent: n.agent, depth: n.parent ? n.depth : 0 })
    if (expanded.value.has(n.agent.id)) for (const s of spansOf.value.get(n.agent.id) ?? []) out.push({ key: s.id, agent: n.agent, depth: (n.parent ? n.depth : 0) + 1, call: s })
  }
  return out
})
/** Calls sit on the track's own scale (cqw), so they stay put while their bar grows */
function callStyle(s: AoSpan, a: AoAgent) {
  const cqw = (ms: number) => `${(ms / axis.value.max) * 100}cqw`
  const left = cqw(s.start - a.start!)
  return { left, width: `max(2px, ${s.end == null ? `100% - ${left}` : cqw(s.end - s.start)})` }
}
const rowLabel = (r: Row) => {
  if (r.call) return `${r.call.name}, ${r.call.kind === 'llm' ? 'LLM call' : 'tool call'}, ${dur((r.call.end ?? props.now) - r.call.start)}${r.call.detail ? `, ${r.call.detail}` : ''}`
  const ms = props.figures.get(r.agent.id)?.ms
  return `${r.agent.name}, ${STATUS_LABEL[r.agent.status]}${ms != null ? `, ${dur(ms)}` : ''}`
}

// Opening an agent unfolds its calls and brings its row into view
const traceEl = ref<HTMLElement>()
const rowEls = new Map<string, HTMLElement>()
function setRow(key: string, el: unknown) {
  if (el instanceof HTMLElement) rowEls.set(key, el)
  else rowEls.delete(key)
}
watch(() => props.selected, (id) => {
  if (!id) return
  toggle(id, true)
  nextTick(() => {
    const el = rowEls.get(id)
    const sc = el?.closest('.ao-run__body') as HTMLElement | null
    if (!el || !sc) return
    const top = el.offsetTop - 28 - 8
    if (top < sc.scrollTop || el.offsetTop + 28 > sc.scrollTop + sc.clientHeight) sc.scrollTo({ top, behavior: 'smooth' })
  })
})

// --- Roving focus inside each list
const focusKey = ref<Record<AoTab, string | null>>({ 'Trace': null, 'Tokens & cost': null, 'Events': null })
function stopOf(t: AoTab, keys: string[]) {
  const k = focusKey.value[t]
  return k && keys.includes(k) ? k : keys[0]
}
const traceKeys = computed(() => rows.value.map(r => r.key))
const costKeys = computed(() => order.value.map(n => n.agent.id))
const eventKeys = computed(() => props.events.map(e => e.id))
function move(t: AoTab, keys: string[], to: string | undefined, els: Map<string, HTMLElement>) {
  if (!to) return
  focusKey.value = { ...focusKey.value, [t]: to }
  nextTick(() => {
    const el = els.get(to)
    el?.focus({ preventScroll: true })
    el?.scrollIntoView({ block: 'nearest' })
  })
}
function listKey(e: KeyboardEvent, t: AoTab, keys: string[], cur: string, els: Map<string, HTMLElement>) {
  const i = keys.indexOf(cur)
  const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: keys.length - 1 }[e.key]
  if (to == null) return false
  e.preventDefault()
  move(t, keys, keys[Math.max(0, Math.min(keys.length - 1, to))], els)
  return true
}
function onTraceKey(e: KeyboardEvent, r: Row) {
  if (listKey(e, 'Trace', traceKeys.value, r.key, rowEls)) return
  const id = r.agent.id
  if (e.key === 'ArrowRight' && !r.call) {
    e.preventDefault()
    if (!expanded.value.has(id) && spansOf.value.get(id)?.length) toggle(id, true)
    else move('Trace', traceKeys.value, spansOf.value.get(id)?.[0]?.id, rowEls)
  }
  else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    if (r.call) move('Trace', traceKeys.value, id, rowEls)
    else if (expanded.value.has(id)) toggle(id, false)
    else move('Trace', traceKeys.value, r.agent.parent, rowEls)
  }
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    emit('open', id)
  }
}
const costEls = new Map<string, HTMLElement>()
const eventEls = new Map<string, HTMLElement>()
const setEl = (m: Map<string, HTMLElement>, k: string, el: unknown) => (el instanceof HTMLElement ? m.set(k, el) : m.delete(k))
function onCostKey(e: KeyboardEvent, id: string) {
  if (listKey(e, 'Tokens & cost', costKeys.value, id, costEls)) return
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    emit('open', id)
  }
}
function onEventKey(e: KeyboardEvent, ev: AoEvent) {
  listKey(e, 'Events', eventKeys.value, ev.id, eventEls)
}

// --- Tokens & cost
const maxCost = computed(() => Math.max(0.0001, ...props.agents.map(a => props.figures.get(a.id)?.cost ?? 0)))
const costLabel = (a: AoAgent, n: AoNode) => {
  const f = props.figures.get(a.id)
  if (f?.ms == null) return `${a.name}: not started`
  const n0 = (v?: number) => (v == null ? '–' : Math.round(v).toLocaleString('en-US'))
  return `${a.name}: ${n0(f.tokensIn)} input, ${n0(f.tokensOut)} output, ${n0(f.tokensCached)} cached tokens, ${money(f.cost)}${n.children.length ? `, branch ${money(f.branch)}` : ''}`
}
const nameOf = (id: string) => byId.value.get(id)?.name ?? id

// --- Summary
const tokTitle = computed(() => {
  const f = (v: number) => Math.round(v).toLocaleString('en-US')
  return `${f(props.summary.tokensIn)} in · ${f(props.summary.tokensOut)} out · ${f(props.summary.tokensCached)} cached`
})
const ring = computed(() => {
  const c = 2 * Math.PI * 2.25
  const share = props.summary.total ? props.summary.done / props.summary.total : 0
  return { c, off: c * (1 - share) }
})

const SKELETON = [[0, 0, 0.82], [1, 0.01, 0.37], [2, 0.03, 0.42], [3, 0.08, 0.28], [2, 0.14, 0.47], [3, 0.24, 0.31], [1, 0.38, 0.5], [2, 0.44, 0.33]] as const

defineExpose({ focusTab })
</script>

<template>
  <section ref="rootEl" class="ao-run" aria-label="Run" :data-folded="folded || undefined" :style="{ height: folded ? '44px' : `${height}px` }">
    <div
      class="ao-run__grip"
      role="separator"
      aria-orientation="horizontal"
      aria-label="Resize run panel"
      :aria-valuenow="folded ? 44 : height"
      :aria-valuemin="MIN_H"
      :aria-valuemax="maxH"
      tabindex="0"
      @pointerdown="onGripDown"
      @pointermove="onGripMove"
      @pointerup="onGripUp"
      @pointercancel="onGripUp"
      @keydown="onGripKey"
    />
    <header class="ao-run__head">
      <div class="ao-tabs" role="tablist" aria-label="Run details" :data-fill="tabsReady || undefined">
        <span v-if="tabsReady" class="ao-tabs__fill" aria-hidden="true" :style="{ transform: `translateX(${fill.x}px)`, width: `${fill.w}px` }" />
        <button
          v-for="(t, i) in TABS"
          :key="t.id"
          :ref="el => (tabEls[i] = el as HTMLButtonElement)"
          type="button"
          role="tab"
          :aria-selected="tab === t.id"
          :tabindex="tab === t.id ? 0 : -1"
          :aria-label="t.id === 'Events' && errors ? `Events, ${errors} error${errors === 1 ? '' : 's'}` : undefined"
          @click="tab = t.id; folded = false"
          @keydown="onTabKey($event, i)"
        >
          <UIcon :name="t.icon" class="ao-tabs__icon" />
          <span class="ao-tabs__label">{{ t.id }}</span>
          <span v-if="t.id === 'Events' && errors && !loading" class="ao-tabs__count ao-num">{{ errors }}</span>
        </button>
      </div>
      <dl class="ao-sum" aria-label="Run summary">
        <div :title="`${summary.done}/${summary.total} agents done`">
          <dt class="sr-only">Agents done</dt>
          <dd>
            <svg class="ao-progress" viewBox="0 0 14 14" aria-hidden="true">
              <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" stroke-width="1.5" />
              <circle v-if="!loading" cx="7" cy="7" r="2.25" fill="none" stroke="currentColor" stroke-width="4.5" :stroke-dasharray="ring.c" :stroke-dashoffset="ring.off" transform="rotate(-90 7 7)" />
            </svg>
            <Skeleton v-if="loading" :width="28" :height="8" :radius="4" />
            <span v-else class="ao-num">{{ summary.done }}/{{ summary.total }}</span>
          </dd>
        </div>
        <div title="Elapsed">
          <dt class="sr-only">Elapsed</dt>
          <dd><UIcon name="i-hugeicons-clock-01" class="ao-sum__icon" /><Skeleton v-if="loading" :width="38" :height="8" :radius="4" /><span v-else class="ao-num ao-sum__time">{{ clock(now) }}</span></dd>
        </div>
        <div :title="loading ? undefined : tokTitle">
          <dt class="sr-only">Tokens</dt>
          <dd><UIcon name="i-hugeicons-sparkles" class="ao-sum__icon" /><Skeleton v-if="loading" :width="40" :height="8" :radius="4" /><span v-else class="ao-num ao-sum__tokens">{{ tok(summary.tokensIn + summary.tokensOut) }}</span></dd>
        </div>
        <div title="Cost so far">
          <dt class="sr-only">Cost</dt>
          <dd><Skeleton v-if="loading" :width="40" :height="8" :radius="4" /><span v-else class="ao-num ao-sum__cost">{{ money(summary.cost) }}</span></dd>
        </div>
      </dl>
      <button type="button" class="as-icon-btn ao-run__fold" :aria-label="folded ? 'Unfold run panel' : 'Fold run panel'" :aria-expanded="!folded" @click="folded = !folded">
        <UIcon :name="folded ? 'i-hugeicons-arrow-up-01' : 'i-hugeicons-arrow-down-01'" class="size-[15px]" />
      </button>
    </header>

    <div v-show="!folded" class="ao-run__body" role="tabpanel" :aria-label="tab">
      <!-- Trace -->
      <template v-if="tab === 'Trace'">
        <EmptyState v-if="empty" bare icon="i-hugeicons-file-02" title="No agents yet" text="Every LLM and tool call shows up here as a bar once the run starts." class="ao-run__empty" />
        <div v-else ref="traceEl" class="ao-trace" :data-selection="branch ? '' : undefined">
          <div class="ao-trace__axis" aria-hidden="true">
            <span class="pl-1.5">Agent · call</span>
            <span class="ao-trace__ticks">
              <template v-if="!loading">
                <span
                  v-for="(t, i) in axis.ticks.slice(0, -1)"
                  :key="t"
                  :data-last="i === axis.ticks.length - 2 || undefined"
                  :style="{ left: pct(t * 1000), visibility: i % axis.every ? 'hidden' : undefined }"
                >{{ axisLabel(t) }}</span>
              </template>
            </span>
            <span />
          </div>
          <div class="ao-trace__rows" role="tree" aria-label="Trace" :aria-busy="loading || undefined">
            <span class="ao-trace__grid" aria-hidden="true">
              <template v-if="!loading">
                <i v-for="t in axis.ticks" :key="t" :style="{ left: pct(t * 1000) }" />
                <TraceNow :max="axis.max" :clock="at" />
              </template>
            </span>
            <template v-if="loading">
              <div v-for="([d, s, w], i) in SKELETON" :key="i" class="ao-trace__row" aria-hidden="true">
                <span class="ao-trace__name" :style="{ paddingLeft: `${d * 14 + 22}px` }"><Skeleton :width="18" :height="18" :radius="5" /><Skeleton :width="100 + ((i * 37) % 40)" :height="8" :radius="4" /></span>
                <span class="ao-trace__track"><span class="absolute top-[10px]" :style="{ left: `${s * 100}%`, width: `${w * 100}%` }"><Skeleton :height="8" :radius="4" /></span></span>
                <span class="flex justify-end"><Skeleton :width="32" :height="7" :radius="4" /></span>
              </div>
            </template>
            <template v-else>
              <div
                v-for="r in rows"
                :key="r.key"
                :ref="el => setRow(r.key, el)"
                class="ao-trace__row"
                :data-call="r.call ? r.call.kind : undefined"
                :data-on="(selected === r.agent.id) || undefined"
                :data-dim="(branch && !branch.has(r.agent.id)) || undefined"
                role="treeitem"
                :aria-level="r.depth + 1"
                :aria-expanded="!r.call && spansOf.get(r.agent.id)?.length ? expanded.has(r.agent.id) : undefined"
                :aria-selected="!r.call && selected === r.agent.id"
                :aria-label="rowLabel(r)"
                :tabindex="stopOf('Trace', traceKeys) === r.key ? 0 : -1"
                @click="focusKey.Trace = r.key; emit('open', r.agent.id)"
                @keydown="onTraceKey($event, r)"
              >
                <span v-if="!r.call" class="ao-trace__name ao-trace__name--agent" :style="{ '--d': r.depth }">
                  <button
                    type="button"
                    class="ao-trace__chev"
                    tabindex="-1"
                    aria-hidden="true"
                    :data-open="expanded.has(r.agent.id) || undefined"
                    :style="{ visibility: spansOf.get(r.agent.id)?.length ? undefined : 'hidden' }"
                    @click.stop="toggle(r.agent.id)"
                  >
                    <UIcon name="i-hugeicons-arrow-right-01" />
                  </button>
                  <AoMark :agent="r.agent" size="bare" />
                  <span class="ao-trace__title" dir="auto" :title="r.agent.name">{{ r.agent.name }}</span>
                  <AoChip v-if="r.agent.status !== 'done'" :status="r.agent.status" bare class="ml-auto" />
                </span>
                <span v-else class="ao-trace__name ao-trace__name--call" :style="{ '--d': r.depth }">
                  <i class="ao-trace__sq" :data-kind="r.call.kind" />
                  <span class="ao-trace__call" :title="r.call.name">{{ r.call.name }}</span>
                  <span v-if="r.call.detail" class="ao-trace__detail" :title="r.call.detail">{{ r.call.detail }}</span>
                </span>

                <span class="ao-trace__track">
                  <template v-if="!r.call">
                    <TraceBar
                      v-if="r.agent.start != null && figures.get(r.agent.id)?.ms != null"
                      class="ao-bar"
                      :data-status="r.agent.status"
                      :data-open="expanded.has(r.agent.id) || undefined"
                      :running="r.agent.status === 'running'"
                      :start="r.agent.start"
                      :end="r.agent.end"
                      :max="axis.max"
                      :clock="at"
                      :least="0.002"
                    >
                      <template v-if="!expanded.has(r.agent.id)">
                        <i v-for="s in spansOf.get(r.agent.id)" :key="s.id" class="ao-bar__call" :data-kind="s.kind" :style="callStyle(s, r.agent)" />
                      </template>
                    </TraceBar>
                  </template>
                  <TraceBar
                    v-else
                    class="ao-call"
                    :data-kind="r.call.kind"
                    :data-status="r.call.status"
                    :running="r.call.status === 'running'"
                    :start="r.call.start"
                    :end="r.call.end"
                    :max="axis.max"
                    :clock="at"
                    least="2px"
                  />
                </span>
                <span class="ao-trace__dur ao-num">
                  <template v-if="r.call">{{ dur((r.call.end ?? now) - r.call.start) }}</template>
                  <template v-else>{{ figures.get(r.agent.id)?.ms == null ? STATUS_LABEL[r.agent.status] : dur(figures.get(r.agent.id)?.ms) }}</template>
                </span>
              </div>
            </template>
          </div>
        </div>
      </template>

      <!-- Tokens & cost -->
      <template v-else-if="tab === 'Tokens & cost'">
        <EmptyState v-if="empty" bare icon="i-hugeicons-coins-01" title="No tokens yet" text="What every agent reads, writes and costs shows up here as the run goes." class="ao-run__empty" />
        <table v-else class="ao-cost" aria-label="Tokens and cost per agent" :aria-busy="loading || undefined">
          <thead>
            <tr>
              <th scope="col">Agent</th>
              <th scope="col" class="ao-cost__model">Model</th>
              <th scope="col" data-num>Input</th>
              <th scope="col" data-num>Output</th>
              <th scope="col" data-num class="ao-cost__cached">Cached</th>
              <th scope="col" data-num>Cost</th>
              <th scope="col" class="ao-cost__share"><span class="sr-only">Share of the cost</span></th>
              <th scope="col" data-num class="ao-cost__branch">Branch</th>
            </tr>
          </thead>
          <tbody>
            <template v-if="loading">
              <tr v-for="i in 6" :key="i" aria-hidden="true">
                <th><span class="ao-cost__agent" :style="{ paddingLeft: `${(i % 3) * 14}px` }"><Skeleton :width="16" :height="16" :radius="5" /><Skeleton :width="90" :height="8" :radius="4" /></span></th>
                <td class="ao-cost__model"><Skeleton :width="70" :height="8" :radius="4" /></td>
                <td v-for="c in 4" :key="c" data-num><Skeleton class="ml-auto" :width="34" :height="8" :radius="4" /></td>
                <td class="ao-cost__share"><Skeleton :height="6" :radius="3" /></td>
                <td class="ao-cost__branch" />
              </tr>
            </template>
            <template v-else>
              <tr
                v-for="n in order"
                :key="n.agent.id"
                :ref="el => setEl(costEls, n.agent.id, el)"
                :data-on="selected === n.agent.id || undefined"
                :data-dim="(branch && !branch.has(n.agent.id)) || undefined"
                :tabindex="stopOf('Tokens & cost', costKeys) === n.agent.id ? 0 : -1"
                :aria-label="costLabel(n.agent, n)"
                @click="focusKey['Tokens & cost'] = n.agent.id; emit('open', n.agent.id)"
                @keydown="onCostKey($event, n.agent.id)"
              >
                <th scope="row">
                  <span class="ao-cost__agent" :style="{ paddingLeft: `${(n.parent ? n.depth : 0) * 14}px` }">
                    <AoMark :agent="n.agent" size="bare" />
                    <span class="ao-cost__name" dir="auto" :title="n.agent.name">{{ n.agent.name }}</span>
                  </span>
                </th>
                <td class="ao-cost__model" :title="n.agent.model">{{ n.agent.model }}</td>
                <td data-num>{{ figures.get(n.agent.id)?.ms == null ? '–' : tok(figures.get(n.agent.id)?.tokensIn) }}</td>
                <td data-num>{{ figures.get(n.agent.id)?.ms == null ? '–' : tok(figures.get(n.agent.id)?.tokensOut) }}</td>
                <td data-num class="ao-cost__cached">{{ figures.get(n.agent.id)?.ms == null ? '–' : tok(figures.get(n.agent.id)?.tokensCached) }}</td>
                <td data-num data-strong>{{ figures.get(n.agent.id)?.ms == null ? '–' : money(figures.get(n.agent.id)?.cost) }}</td>
                <td class="ao-cost__share" aria-hidden="true">
                  <span class="ao-cost__bar"><i :style="{ width: `${((figures.get(n.agent.id)?.cost ?? 0) / maxCost) * 100}%` }" /></span>
                </td>
                <td data-num class="ao-cost__branch">{{ n.children.length && figures.get(n.agent.id)?.ms != null ? money(figures.get(n.agent.id)?.branch) : '' }}</td>
              </tr>
            </template>
          </tbody>
          <tfoot v-if="!loading">
            <tr>
              <th scope="row">Run</th>
              <td class="ao-cost__model" />
              <td data-num>{{ tok(summary.tokensIn) }}</td>
              <td data-num>{{ tok(summary.tokensOut) }}</td>
              <td data-num class="ao-cost__cached">{{ tok(summary.tokensCached) }}</td>
              <td data-num data-strong>{{ money(summary.cost) }}</td>
              <td class="ao-cost__share" />
              <td class="ao-cost__branch" />
            </tr>
          </tfoot>
        </table>
      </template>

      <!-- Events -->
      <template v-else>
        <EmptyState v-if="empty" bare icon="i-hugeicons-check-list" title="No events yet" text="Handoffs, tool calls, approvals and errors show up here as they happen." class="ao-run__empty" />
        <ol v-else class="ao-events" aria-label="Events, newest first" :aria-busy="loading || undefined">
          <template v-if="loading">
            <li v-for="i in 6" :key="i" class="ao-event" aria-hidden="true">
              <Skeleton :width="34" :height="8" :radius="4" /><Skeleton :width="14" :height="14" :radius="4" /><Skeleton :width="90" :height="8" :radius="4" /><Skeleton :width="180 + i * 23" :height="8" :radius="4" /><Skeleton :width="44" :height="14" :radius="4" />
            </li>
          </template>
          <li v-for="ev in events" v-else :key="ev.id">
            <button
              :ref="el => setEl(eventEls, ev.id, el)"
              type="button"
              class="ao-event"
              :data-type="ev.type"
              :data-dim="(branch && !branch.has(ev.agent)) || undefined"
              :tabindex="stopOf('Events', eventKeys) === ev.id ? 0 : -1"
              :aria-label="`${clock(ev.at)}, ${nameOf(ev.agent)}, ${EVENT_LABEL[ev.type]}: ${ev.text}`"
              @click="focusKey.Events = ev.id; emit('open', ev.agent)"
              @keydown="onEventKey($event, ev)"
            >
              <span class="ao-event__at ao-num">{{ clock(ev.at) }}</span>
              <UIcon :name="EVENT_ICON[ev.type]" class="ao-event__icon" />
              <span class="ao-event__who" dir="auto" :title="nameOf(ev.agent)">{{ nameOf(ev.agent) }}</span>
              <span class="ao-event__text" dir="auto" :title="ev.text">{{ ev.text }}</span>
              <span class="ao-tag" :data-type="ev.type">{{ EVENT_LABEL[ev.type] }}</span>
            </button>
          </li>
        </ol>
      </template>
    </div>
  </section>
</template>

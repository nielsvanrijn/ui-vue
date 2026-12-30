<script lang="ts">
const ROW = 22
const ROWS = 10
const CARD_W = 280
const METRICS = [
  { value: 'time', label: 'Time' },
  { value: 'tokens', label: 'Tokens' },
  { value: 'cost', label: 'Cost' },
] as const
const KIND_LABEL = { agent: 'Agent', llm: 'LLM call', tool: 'Tool call' } as const
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useTicker } from '../../../motion'
import { calmTexts } from '../_shared/calm'
import { useKeepInside } from '../_shared/keep-inside'
import FlamePixelMark from './FlamePixelMark.vue'
import { dollars, endOf, find, fmtTick, fmtTime, fmtTokens, isRunning, layout, niceCeil, sameBlock, sum, ticks, type FlameBlock, type FlameMetric, type FlameNode } from './flame'

export interface AgentFlameGraphProps {
  root: FlameNode
  /** The clock in ms from the start of the run */
  now?: number
  /** When the run started (epoch ms) – the graph keeps a clock of its own */
  startedAt?: number
  /** What sizes the blocks, for v-model:metric */
  metric?: FlameMetric
  defaultMetric?: FlameMetric
  /** The block that fills the width, for v-model:zoom-id – null for the whole run */
  zoomId?: string | null
  defaultZoomId?: string | null
  /** The search, for v-model:query */
  query?: string
  defaultQuery?: string
  title?: string
  /** First crumb of the breadcrumb */
  rootLabel?: string
  formatCost?: (amount: number) => string
  /** Listening offers Retry on failed blocks – in their card, or R on a focused failed block */
  onRetry?: (block: FlameNode) => void
}

const props = withDefaults(defineProps<AgentFlameGraphProps>(), {
  metric: undefined,
  defaultMetric: 'time',
  zoomId: undefined,
  defaultZoomId: null,
  query: undefined,
  defaultQuery: '',
  rootLabel: 'Run',
  formatCost: dollars,
})
defineSlots<{ icon?: (props: { node: FlameNode }) => unknown }>()
const emit = defineEmits<{
  'update:metric': [metric: FlameMetric]
  'update:zoomId': [id: string | null]
  'update:query': [query: string]
}>()

const metricState = ref<FlameMetric>(props.defaultMetric)
const metric = computed(() => props.metric ?? metricState.value)
function setMetric(m: FlameMetric) {
  if (props.metric === undefined) metricState.value = m
  emit('update:metric', m)
}
const zoomState = ref<string | null>(props.defaultZoomId)
const zoomId = computed(() => (props.zoomId !== undefined ? props.zoomId : zoomState.value))
function setZoom(id: string | null) {
  const next = id === props.root.id ? null : id
  if (props.zoomId === undefined) zoomState.value = next
  emit('update:zoomId', next)
}
const queryState = ref(props.defaultQuery)
const query = computed(() => props.query ?? queryState.value)
function setQuery(q: string) {
  if (props.query === undefined) queryState.value = q
  emit('update:query', q)
}

// Clock: given, or our own from startedAt (started on mount)
const ownClock = ref<number | null>(null)
const graph = ref<HTMLElement>()
const readClock = () => (ownClock.value = Date.now() - props.startedAt!)
onMounted(() => watch(() => props.startedAt, since => since != null && readClock(), { immediate: true }))
useTicker(graph, readClock, { fps: 4, active: () => props.startedAt != null })
const clock = computed(() => props.now ?? ownClock.value)
const live = computed(() => isRunning(props.root))

const path = computed(() => find(props.root, zoomId.value) ?? [props.root])
const zoom = computed(() => path.value[path.value.length - 1]!)
// Zoomed in, the ancestors stay on top, dimmed, for context
const pinned = computed(() => path.value.slice(0, -1))
const off = computed(() => pinned.value.length)

const domainEnd = computed(() => {
  const end = endOf(zoom.value, clock.value)
  // While the run grows, leave room on the right: the next round span past ~106%
  return live.value && zoom.value === props.root ? zoom.value.start + niceCeil((end - zoom.value.start) * 1.065) : end
})
// The tree comes in anew with every tick; a block that shows the same keeps its old object and does not render
// Of the plot, in px
const width = ref(700)
// Blocks that show up as a sliver have nothing to unfold
const slivers = new Set<string>()
const byId = computed<Map<string, FlameBlock>>((old) => {
  const next = layout(zoom.value, metric.value, clock.value, domainEnd.value)
  return new Map(next.map((b) => {
    const was = old?.get(b.node.id)
    if (!was) slivers[(b.x1 - b.x0) * width.value < 12 ? 'add' : 'delete'](b.node.id)
    return [b.node.id, was && sameBlock(was, b) ? was : b]
  }))
})
const blocks = computed(() => [...byId.value.values()])
const depth = computed(() => blocks.value.reduce((m, b) => Math.max(m, b.depth), 0) + 1 + off.value)

// Zoom, metric and rescale steps glide; the live clock moves everything linearly, in step with the now line
const gliding = ref(false)
let glideTimer: ReturnType<typeof setTimeout> | undefined
function glide() {
  gliding.value = true
  clearTimeout(glideTimer)
  glideTimer = setTimeout(() => (gliding.value = false), 550)
}
watch([zoomId, metric], glide)
// Zoomed in on a live run the domain grows with every tick: that is no step
watch(domainEnd, () => !(live.value && zoom.value !== props.root) && glide())

// Width of the plot, for labels and the axis
const plot = ref<HTMLElement>()
let ro: ResizeObserver | undefined
onMounted(() => {
  if (!plot.value || typeof ResizeObserver === 'undefined') return
  width.value = plot.value.clientWidth
  ro = new ResizeObserver(() => (width.value = plot.value?.clientWidth ?? width.value))
  ro.observe(plot.value)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  clearTimeout(leaveTimer)
  clearTimeout(glideTimer)
})

const span = computed(() => {
  if (metric.value === 'time') return Math.max(1, domainEnd.value - zoom.value.start)
  return sum(zoom.value, metric.value)
})
const axis = computed(() => {
  if (!span.value) return []
  return ticks(span.value, metric.value).map(v => ({
    v,
    x: (v / span.value) * width.value,
    label: v === 0 ? '0' : metric.value === 'time' ? fmtTick(v) : metric.value === 'tokens' ? fmtTokens(v) : props.formatCost(v),
  })).filter(t => t.x <= width.value - 24 || t.v === 0)
})
// Whole screen pixels, as the browser draws them, so a slow clock only writes what can be seen
const ratio = ref(0)
onMounted(() => (ratio.value = window.devicePixelRatio || 1))
const snap = (x: number) => (ratio.value ? Math.round(x * ratio.value) / ratio.value : x)
// Ticks of about a pixel need no gliding in between
const creeping = ref(false)
watch(clock, (to, from) => {
  const step = to == null || from == null || !ratio.value ? Infinity : (Math.abs(to - from) / span.value) * width.value * ratio.value
  creeping.value = metric.value === 'time' && zoom.value === props.root && step < 1.5
})
const nowX = computed(() => {
  if (!live.value || metric.value !== 'time' || clock.value == null) return null
  const x = ((clock.value - zoom.value.start) / span.value) * width.value
  return x >= 0 && x <= width.value ? snap(x) : null
})

function valueOf(b: FlameBlock) {
  return metric.value === 'time' ? fmtTime(b.total.time) : metric.value === 'tokens' ? fmtTokens(b.total.tokens) : props.formatCost(b.total.cost)
}
// Drawn width: a pixel short of the block's share, for the gap between neighbours
function px(b: FlameBlock) {
  return Math.max(1, snap(b.x1 * width.value - 1) - snap(b.x0 * width.value))
}

// Search
const q = computed(() => query.value.trim().toLowerCase())
function matches(n: FlameNode) {
  if (!q.value) return false
  const hay = n.kind === 'agent' ? [n.name] : [n.name, n.model, n.tool, n.detail]
  return hay.some(s => s?.toLowerCase().includes(q.value))
}
const matched = computed(() => new Set(blocks.value.filter(b => matches(b.node)).map(b => b.node.id)))
const share = computed(() => {
  if (!q.value) return null
  // Count a match inside another match only once
  const top = blocks.value.filter((b) => {
    if (!matched.value.has(b.node.id)) return false
    for (let p = b.parent; p; p = byId.value.get(p)?.parent ?? null) if (matched.value.has(p)) return false
    return true
  })
  const key = metric.value === 'time' ? 'time' : metric.value
  const all = byId.value.get(zoom.value.id)?.total[key] ?? 0
  const part = top.reduce((t, b) => t + b.total[key], 0)
  return { count: matched.value.size, pct: all ? Math.round((part / all) * 100) : 0 }
})

// Totals in the header
const totals = computed(() => ({
  time: endOf(props.root, clock.value) - props.root.start,
  tokens: sum(props.root, 'tokens'),
  cost: sum(props.root, 'cost'),
}))

// Focus, hover and the card
const focusId = ref<string | null>(null)
const hoverId = ref<string | null>(null)
const keyboard = ref(false)
const cardId = computed(() => hoverId.value ?? (keyboard.value ? focusId.value : null))
const card = computed(() => (cardId.value ? byId.value.get(cardId.value) ?? null : null))
const cardEl = ref<HTMLElement>()
const retryEl = ref<HTMLElement | { $el: HTMLElement }>()
const scroller = ref<HTMLElement>()
const scrollTop = ref(0)
const cardPos = computed(() => {
  const b = card.value
  if (!b || !plot.value) return null
  const left = Math.max(0, Math.min(b.x0 * width.value, width.value - CARD_W))
  return { left: left + plot.value.offsetLeft, top: plot.value.offsetTop + (b.depth + off.value + 1) * ROW + 6 - scrollTop.value }
})
useKeepInside(cardEl, cardPos, { anchor: () => (cardId.value ? blockEls.get(cardId.value) : null) })
let leaveTimer: ReturnType<typeof setTimeout> | undefined
function enter(id: string) {
  clearTimeout(leaveTimer)
  hoverId.value = id
}
function leave() {
  clearTimeout(leaveTimer)
  leaveTimer = setTimeout(() => (hoverId.value = null), 140)
}

const blockEls = new Map<string, HTMLElement>()
function focusBlock(id: string | undefined) {
  if (!id) return
  focusId.value = id
  keyboard.value = true
  blockEls.get(id)?.focus()
}
watch(zoomId, () => {
  hoverId.value = null
  if (focusId.value && !byId.value.has(focusId.value)) focusId.value = zoom.value.id
})

function activate(b: FlameBlock) {
  setZoom(b.node.id === zoom.value.id ? (path.value[path.value.length - 2]?.id ?? null) : b.node.id)
}
function zoomOut() {
  if (path.value.length > 1) setZoom(path.value[path.value.length - 2]!.id)
}

function onKey(e: KeyboardEvent, b: FlameBlock) {
  keyboard.value = true
  const row = blocks.value.filter(x => x.depth === b.depth).sort((x, y) => x.x0 - y.x0)
  const i = row.indexOf(b)
  switch (e.key) {
    case 'ArrowRight': focusBlock(row[i + 1]?.node.id); break
    case 'ArrowLeft': focusBlock(row[i - 1]?.node.id); break
    case 'ArrowUp': focusBlock(b.parent ?? undefined); break
    case 'ArrowDown': focusBlock(blocks.value.filter(x => x.parent === b.node.id).sort((x, y) => x.x0 - y.x0)[0]?.node.id); break
    case 'Home': focusBlock(zoom.value.id); break
    case 'Enter':
    case ' ': activate(b); break
    case 'Escape':
    case 'Backspace': zoomOut(); break
    case 'r':
    case 'R':
      if (b.node.status === 'failed' && props.onRetry) props.onRetry(b.node)
      else return
      break
    case 'Tab':
      if (!e.shiftKey && b.node.status === 'failed' && props.onRetry && card.value?.node.id === b.node.id) {
        e.preventDefault()
        nextTick(() => {
          const el = retryEl.value
          ;(el && '$el' in el ? el.$el : el)?.focus()
        })
      }
      return
    default: return
  }
  e.preventDefault()
}
function onCardKey(e: KeyboardEvent) {
  if (e.key === 'Escape' || (e.key === 'Tab' && e.shiftKey)) {
    e.preventDefault()
    focusBlock(focusId.value ?? undefined)
  }
}
function onRootKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement
  if (t.tagName === 'INPUT' || t.closest('[role=treeitem]')) return
  if (e.key === 'Escape' || e.key === 'Backspace') zoomOut()
}

function onMetricKey(e: KeyboardEvent) {
  const i = METRICS.findIndex(m => m.value === metric.value)
  const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
  if (!d) return
  e.preventDefault()
  const next = METRICS[(i + d + METRICS.length) % METRICS.length]!
  setMetric(next.value)
  ;((e.currentTarget as HTMLElement).querySelector(`[data-metric="${next.value}"]`) as HTMLElement | null)?.focus()
}

const calm = calmTexts()
const label = (b: FlameBlock) => calm(b.node.id, `${b.node.status} ${running(b.node)}`, () => labelOf(b))
function labelOf(b: FlameBlock) {
  const n = b.node
  const state = n.status === 'failed' ? 'failed' : running(n) ? 'running' : null
  const parts = [n.name, KIND_LABEL[n.kind], ...(state ? [state] : []), fmtTime(b.total.time)]
  if (b.total.tokens) parts.push(`${fmtTokens(b.total.tokens)} tokens`)
  if (b.total.cost) parts.push(props.formatCost(b.total.cost))
  return parts.join(', ')
}
function running(n: FlameNode) {
  return n.status === 'running' || (n.end == null && n.status !== 'failed' && n.status !== 'done' && live.value)
}

function tone(n: FlameNode) {
  return n.status === 'failed' ? 'failed' : n.kind
}
const searchId = useId()
</script>

<template>
  <section ref="graph" class="ui-afg @container relative min-w-0 rounded-[14px] text-[13px] leading-5" @keydown="onRootKey">
    <header class="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5">
      <div class="grid min-w-0 flex-1">
        <div class="flex items-center gap-2">
          <h3 class="afg-title m-0 truncate text-[13px] leading-5 font-medium">{{ title ?? root.name }}</h3>
          <span v-if="live" class="afg-live inline-flex h-[18px] items-center gap-[5px] rounded-[4px] px-1.5 text-xs leading-4 font-medium">
            <span class="afg-pulse size-1.5 rounded-full bg-current" aria-hidden="true" />Live
          </span>
        </div>
        <p class="afg-total m-0 truncate text-xs leading-4 tabular-nums" :data-live="live || undefined">
          {{ fmtTime(totals.time) }} · {{ fmtTokens(totals.tokens) }} tokens · {{ formatCost(totals.cost) }}
        </p>
      </div>
      <div class="afg-seg relative flex h-7 w-[200px] shrink-0 rounded-lg p-0.5 @max-[520px]:w-full" role="radiogroup" aria-label="Size blocks by" @keydown="onMetricKey">
        <span class="afg-thumb absolute inset-y-0.5 left-0.5 w-[calc((100%-4px)/3)] rounded-md" :style="{ transform: `translateX(${METRICS.findIndex(m => m.value === metric) * 100}%)` }" aria-hidden="true" />
        <button
          v-for="m in METRICS"
          :key="m.value"
          type="button"
          role="radio"
          :data-metric="m.value"
          :aria-checked="metric === m.value"
          :tabindex="metric === m.value ? 0 : -1"
          class="afg-seg-btn relative h-6 flex-1 cursor-pointer rounded-md px-3 text-xs leading-4 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary"
          @click="setMetric(m.value)"
        >
          {{ m.label }}
        </button>
      </div>
    </header>

    <div class="relative flex h-11 items-center gap-4 px-4">
      <span class="afg-rule absolute inset-x-0 top-0 h-px" aria-hidden="true" />
      <nav class="flex min-w-0 flex-1 items-center gap-2" aria-label="Zoom">
        <ol class="m-0 -ml-1.5 flex min-w-0 list-none items-center gap-1 p-0">
          <li v-for="(n, i) in path" :key="n.id" class="afg-crumb flex min-w-0 items-center gap-1" :class="i > 0 && i < path.length - 1 && path.length > 3 && '@max-[520px]:hidden'">
            <UIcon v-if="i > 0" name="i-lucide-chevron-right" class="afg-dim size-3 shrink-0" />
            <button
              type="button"
              class="afg-crumb-btn flex h-6 min-w-0 cursor-pointer items-center gap-1.5 rounded-md px-1.5 text-[13px] leading-5 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary"
              :aria-current="i === path.length - 1 ? 'location' : undefined"
              @click="setZoom(i === 0 ? null : n.id)"
            >
              <span class="afg-dim grid size-3.5 shrink-0 place-items-center">
                <UIcon v-if="i === 0" name="i-hugeicons-play" class="afg-play size-3" />
                <FlamePixelMark v-else-if="n.kind === 'agent'" :seed="n.id" :pattern="n.mark" />
                <slot v-else-if="n.icon || $slots.icon" name="icon" :node="n">
                  <UIcon :name="n.icon!" class="size-3" />
                </slot>
              </span>
              <span class="truncate">{{ i === 0 ? rootLabel : n.name }}</span>
            </button>
          </li>
        </ol>
        <span class="afg-hint truncate text-xs leading-4" :class="!share && '@max-[520px]:hidden'" role="status">
          <template v-if="share">{{ share.count }} {{ share.count === 1 ? 'match' : 'matches' }} · {{ share.pct }}% of {{ zoom === root ? 'the run' : zoom.name }}</template>
          <template v-else-if="path.length === 1">Click a block to zoom in</template>
        </span>
      </nav>
      <label :for="searchId" class="afg-search flex h-7 w-[200px] shrink-0 items-center gap-[7px] rounded-md pr-1 pl-[9px] transition-shadow @max-[520px]:w-36">
        <UIcon name="i-hugeicons-search-01" class="size-3.5 shrink-0" />
        <input
          :id="searchId"
          :value="query"
          type="search"
          placeholder="Search"
          aria-label="Search blocks"
          class="h-full min-w-0 flex-1 bg-transparent text-[13px] outline-none"
          @input="setQuery(($event.target as HTMLInputElement).value)"
        >
      </label>
    </div>

    <div class="px-3 pt-6 pb-[15px]">
      <div ref="plot" class="relative" :class="gliding ? 'afg-gliding' : creeping && 'afg-creeping'">
        <!-- Grid: ticks and the now line, behind the blocks -->
        <div class="pointer-events-none absolute inset-x-0 -top-6 h-[244px]" aria-hidden="true">
          <span v-for="t in axis" :key="`${metric}-${t.v}`" class="afg-tick absolute inset-y-0 w-[0.5px]" :data-zero="t.v === 0 || undefined" :style="{ left: `${t.x}px` }">
            <span class="afg-dim absolute top-0.5 left-[5px] text-xs leading-4 whitespace-nowrap tabular-nums">{{ t.label }}</span>
          </span>
          <span v-if="nowX != null" class="afg-now absolute inset-y-0 w-px" :style="{ left: `${nowX}px` }" />
        </div>
        <div ref="scroller" class="relative overflow-x-hidden overflow-y-auto overscroll-contain" :style="{ height: `${ROWS * ROW}px` }" @scroll="scrollTop = ($event.target as HTMLElement).scrollTop">
          <div
            role="tree"
            :aria-label="`Call stack of ${zoom.name}`"
            class="relative"
            :style="{ height: `${Math.max(ROWS, depth) * ROW}px` }"
          >
            <button
              v-for="(n, i) in pinned"
              :key="`pin-${n.id}`"
              type="button"
              tabindex="-1"
              class="afg-block afg-pin absolute inset-x-0 cursor-pointer rounded-[4px] text-left"
              data-kind="agent"
              :style="{ top: `${i * ROW + 1}px`, height: `${ROW - 2}px` }"
              :aria-label="`Zoom out to ${n.name}`"
              @click="setZoom(i === 0 ? null : n.id)"
            >
              <span class="afg-inner flex h-full min-w-0 items-center gap-[5px] pr-0.5 pl-1.5 text-xs leading-4">
                <FlamePixelMark v-if="n.kind === 'agent'" :seed="n.id" :pattern="n.mark" />
                <span class="min-w-0 flex-1 truncate pr-1 font-medium">{{ n.name }}</span>
                <span class="afg-val shrink-0 rounded-[2px] px-1 tabular-nums">{{ metric === 'time' ? fmtTime(endOf(n, clock) - n.start) : metric === 'tokens' ? fmtTokens(sum(n, 'tokens')) : formatCost(sum(n, 'cost')) }}</span>
              </span>
            </button>
            <div
              v-for="b in blocks"
              :key="b.node.id"
              v-memo="[b, off, width, ratio, metric, live, q, matched.has(b.node.id), focusId === b.node.id, (focusId ?? zoom.id) === b.node.id, formatCost, $slots.icon]"
              :ref="el => { if (el) blockEls.set(b.node.id, el as HTMLElement); else blockEls.delete(b.node.id) }"
              role="treeitem"
              :aria-level="b.depth + 1"
              :aria-label="label(b)"
              :aria-selected="focusId === b.node.id"
              :tabindex="(focusId ?? zoom.id) === b.node.id ? 0 : -1"
              class="afg-block absolute cursor-pointer rounded-[4px] outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-primary"
              :class="q && (matched.has(b.node.id) ? 'afg-match' : 'opacity-30')"
              :data-kind="tone(b.node)"
              :style="{
                left: `${snap(b.x0 * width)}px`,
                width: `${px(b)}px`,
                top: `${(b.depth + off) * ROW + 1}px`,
                height: `${ROW - 2}px`,
                '--afg-tint': b.node.color && b.node.status !== 'failed' ? `color-mix(in oklab, ${b.node.color} 16%, transparent)` : undefined,
              }"
              :data-running="running(b.node) || undefined"
              :data-sliver="slivers.has(b.node.id) || undefined"
              @click="keyboard = false; focusId = b.node.id; activate(b)"
              @focus="focusId = b.node.id; keyboard = ($event.target as HTMLElement).matches(':focus-visible')"
              @blur="keyboard = false"
              @keydown="onKey($event, byId.get(b.node.id)!)"
              @mouseenter="enter(b.node.id)"
              @mouseleave="leave"
            >
              <span class="afg-inner flex h-full min-w-0 items-center gap-[5px] pr-0.5 pl-1.5 text-xs leading-4" :style="{ opacity: px(b) >= 40 ? 1 : 0 }">
                <FlamePixelMark v-if="b.node.kind === 'agent'" :seed="b.node.id" :pattern="b.node.mark" :running="running(b.node)" />
                <span v-else-if="b.node.icon || $slots.icon" class="grid size-3 shrink-0 place-items-center">
                  <slot name="icon" :node="b.node">
                    <UIcon :name="b.node.icon!" class="size-3" />
                  </slot>
                </span>
                <span class="min-w-0 flex-1 truncate pr-1" :class="b.node.kind === 'agent' && 'font-medium'">{{ b.node.name }}</span>
                <span v-if="px(b) >= 150" class="afg-val shrink-0 rounded-[2px] px-1 tabular-nums">{{ valueOf(b) }}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div
      v-if="card && cardPos"
      ref="cardEl"
      :key="card.node.id"
      class="afg-card absolute z-30 grid gap-3 rounded-xl p-3 text-[12.5px]"
      :style="{ left: `${cardPos.left}px`, top: `${cardPos.top}px`, width: `${CARD_W}px` }"
      @mouseenter="enter(card.node.id)"
      @mouseleave="leave"
      @keydown="onCardKey"
    >
      <div class="afg-card-head flex items-start gap-2.5 pb-2.5">
        <span class="afg-block grid size-7 shrink-0 place-items-center rounded-lg" :data-kind="tone(card.node)">
          <FlamePixelMark v-if="card.node.kind === 'agent'" :seed="card.node.id" :pattern="card.node.mark" :running="running(card.node)" />
          <span v-else class="afg-inner grid size-3.5 place-items-center">
            <slot name="icon" :node="card.node">
              <UIcon :name="card.node.icon ?? (card.node.kind === 'llm' ? 'i-lucide-sparkles' : 'i-lucide-wrench')" class="size-3.5" />
            </slot>
          </span>
        </span>
        <span class="grid min-w-0 flex-1 leading-snug">
          <span class="afg-title truncate text-[13.5px]">{{ card.node.name }}</span>
          <span class="afg-dim truncate">{{ KIND_LABEL[card.node.kind] }}<template v-if="(card.node.model ?? card.node.tool) && (card.node.model ?? card.node.tool) !== card.node.name"> · {{ card.node.model ?? card.node.tool }}</template></span>
        </span>
        <span v-if="card.node.status === 'failed'" class="shrink-0 rounded-md bg-error/10 px-1.5 py-0.5 text-[12px] font-medium text-error">Failed</span>
        <span v-else-if="running(card.node)" class="afg-live shrink-0 rounded-md px-1.5 py-0.5 text-[12px] font-medium">Running</span>
      </div>
      <dl class="m-0 grid grid-cols-2 gap-x-4 gap-y-2">
        <div><dt class="afg-dim">Total</dt><dd class="afg-title m-0 text-[13px] tabular-nums">{{ fmtTime(card.total.time) }}</dd></div>
        <div>
          <dt class="afg-dim">Self</dt>
          <dd class="afg-title m-0 text-[13px] tabular-nums">
            {{ fmtTime(card.self) }}<span v-if="card.self < card.total.time" class="afg-dim"> · {{ Math.round((card.self / Math.max(1, card.total.time)) * 100) }}%</span>
          </dd>
        </div>
        <div><dt class="afg-dim">Tokens</dt><dd class="afg-title m-0 text-[13px] tabular-nums">{{ card.total.tokens ? fmtTokens(card.total.tokens) : '–' }}</dd></div>
        <div><dt class="afg-dim">Cost</dt><dd class="afg-title m-0 text-[13px] tabular-nums">{{ card.total.cost ? formatCost(card.total.cost) : '–' }}</dd></div>
      </dl>
      <p v-if="card.node.error" class="m-0 rounded-lg bg-error/10 px-2.5 py-2 text-error">{{ card.node.error }}</p>
      <p v-if="card.node.detail" class="m-0">{{ card.node.detail }}</p>
      <div v-if="card.node.status === 'failed' && onRetry" class="flex items-center gap-2">
        <UButton ref="retryEl" label="Retry" icon="i-lucide-rotate-cw" color="neutral" variant="outline" size="sm" @click="onRetry(card.node)" />
        <span class="afg-dim">or press <kbd class="afg-search rounded px-1.5 py-0.5 font-sans text-[12px]">R</kbd></span>
      </div>
    </div>
  </section>
</template>

<style>
/* Colours follow the theme: alphas of the highlighted text colour over the card */
.ui-afg {
  --afg-ease: cubic-bezier(0.32, 0.72, 0, 1);
  --afg-fg: var(--ui-text-highlighted);
  --afg-bg: var(--ui-bg);
  --afg-a: 61%;
  --afg-title: color-mix(in srgb, var(--afg-fg) 88%, transparent);
  --afg-muted: color-mix(in srgb, var(--afg-fg) var(--afg-a), transparent);
  --afg-dim: color-mix(in srgb, var(--afg-fg) 45%, transparent);
  --afg-hint: color-mix(in srgb, var(--afg-fg) 27%, transparent);
  --afg-line: color-mix(in srgb, var(--afg-fg) 6%, transparent);
  --afg-fill: color-mix(in srgb, var(--afg-fg) 5%, transparent);
  --afg-field: color-mix(in srgb, var(--afg-fg) 4.3%, transparent);
  --afg-tick: color-mix(in srgb, var(--afg-fg) 5%, transparent);
  --afg-tick-0: color-mix(in srgb, var(--afg-fg) 10%, transparent);
  --afg-glow: color-mix(in srgb, var(--afg-fg) 10%, transparent);
  --afg-veil: 51%;
  --afg-now: rgb(0 96 226 / 0.5);
  --afg-dot: rgb(0 96 226 / 0.78);
  --afg-live: rgb(0 109 203 / 0.95);
  --afg-live-bg: rgb(0 143 245 / 0.098);
  --afg-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --afg-thumb-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 2px rgb(0 0 0 / 0.1);
  --afg-agent: color-mix(in srgb, var(--afg-fg) 4.3%, transparent);
  --afg-agent-ring: color-mix(in srgb, var(--afg-fg) 10%, transparent);
  --afg-agent-text: color-mix(in srgb, var(--afg-fg) 78%, transparent);
  --afg-llm: rgb(91 91 214 / 0.1);
  --afg-llm-ring: rgb(91 91 214 / 0.3);
  --afg-llm-text: rgb(74 74 194);
  --afg-tool: rgb(0 123 172 / 0.086);
  --afg-tool-ring: rgb(0 123 172 / 0.28);
  --afg-tool-text: rgb(0 106 148);
  --afg-failed: rgb(245 43 0 / 0.094);
  --afg-failed-ring: rgb(215 36 0 / 0.34);
  --afg-failed-text: rgb(215 36 0 / 0.855);
  background: var(--afg-bg);
  color: var(--afg-muted);
  box-shadow: var(--afg-shadow);
}
.dark .ui-afg {
  --afg-bg: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --afg-a: 62%;
  --afg-title: color-mix(in srgb, var(--afg-fg) 92%, transparent);
  --afg-hint: color-mix(in srgb, var(--afg-fg) 28%, transparent);
  --afg-line: color-mix(in srgb, var(--afg-fg) 8%, transparent);
  --afg-fill: color-mix(in srgb, var(--afg-fg) 7%, transparent);
  --afg-field: color-mix(in srgb, var(--afg-fg) 6%, transparent);
  --afg-tick-0: color-mix(in srgb, var(--afg-fg) 12%, transparent);
  --afg-glow: color-mix(in srgb, var(--afg-fg) 14%, transparent);
  --afg-veil: 22%;
  --afg-now: rgb(77 141 255 / 0.6);
  --afg-dot: rgb(77 141 255 / 0.85);
  --afg-live: rgb(112 184 255);
  --afg-live-bg: rgb(0 119 255 / 0.227);
  --afg-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --afg-thumb-shadow: var(--afg-shadow);
  --afg-agent: color-mix(in srgb, var(--afg-fg) 7%, transparent);
  --afg-agent-ring: color-mix(in srgb, var(--afg-fg) 14%, transparent);
  --afg-agent-text: color-mix(in srgb, var(--afg-fg) 82%, transparent);
  --afg-llm: rgb(129 129 255 / 0.16);
  --afg-llm-ring: rgb(129 129 255 / 0.38);
  --afg-llm-text: rgb(185 185 255);
  --afg-tool: rgb(56 178 224 / 0.13);
  --afg-tool-ring: rgb(56 178 224 / 0.36);
  --afg-tool-text: rgb(127 210 242);
  --afg-failed: rgb(255 53 35 / 0.17);
  --afg-failed-ring: rgb(255 107 95 / 0.4);
  --afg-failed-text: rgb(255 138 122);
}
.ui-afg .afg-title { color: var(--afg-title); }
.ui-afg .afg-dim { color: var(--afg-dim); }
.ui-afg .afg-hint { color: var(--afg-hint); animation: afg-slide 260ms ease backwards; }
.ui-afg .afg-rule { background: var(--afg-line); }
.ui-afg .afg-live { color: var(--afg-live); background: var(--afg-live-bg); }
.ui-afg .afg-pulse { animation: afg-pulse 1.4s ease-in-out infinite; }
.ui-afg .afg-total { color: var(--afg-dim); }
.ui-afg .afg-total[data-live] {
  position: relative;
}
/* A band of the card's own colour glides over the text and lets it fade */
.ui-afg .afg-total[data-live]::after {
  content: "";
  position: absolute;
  inset: 0 auto 0 -200%;
  width: 300%;
  background: linear-gradient(90deg, transparent 38%, color-mix(in srgb, var(--afg-bg) var(--afg-veil), transparent) 50%, transparent 62%) 0 0 / 33.3333% 100%;
  animation: afg-shine 1.4s linear infinite;
  pointer-events: none;
}
.ui-afg .afg-seg { background: var(--afg-fill); }
.ui-afg .afg-thumb { background: var(--afg-bg); box-shadow: var(--afg-thumb-shadow); transition: transform 260ms var(--afg-ease); }
.ui-afg .afg-seg-btn { color: var(--afg-muted); }
.ui-afg .afg-seg-btn[aria-checked="true"], .ui-afg .afg-seg-btn:hover { color: var(--afg-title); }
.ui-afg .afg-crumb { animation: afg-slide 260ms var(--afg-ease) backwards; }
.ui-afg .afg-crumb-btn { color: var(--afg-muted); }
.ui-afg .afg-crumb-btn[aria-current], .ui-afg .afg-crumb-btn:hover { color: var(--afg-title); }
.ui-afg .afg-crumb-btn:hover { background: var(--afg-field); }
.ui-afg .afg-search { color: var(--afg-dim); background: var(--afg-field); box-shadow: inset 0 0 0 0.5px transparent; }
.ui-afg .afg-search:focus-within { box-shadow: inset 0 0 0 0.5px var(--afg-agent-ring); }
.ui-afg .afg-search, .ui-afg .afg-play { --icon-stroke: 2; }
.ui-afg .afg-search input { color: var(--afg-title); }
.ui-afg .afg-search input::placeholder { color: var(--afg-dim); }
.ui-afg .afg-search input::-webkit-search-cancel-button { display: none; }
.ui-afg .afg-tick { background: var(--afg-tick); animation: afg-fade 320ms ease backwards; }
.ui-afg .afg-tick[data-zero] { background: var(--afg-tick-0); }
.ui-afg .afg-now { background: var(--afg-now); transition: left 140ms linear; }
.ui-afg .afg-now::before {
  content: "";
  position: absolute;
  top: 20px;
  left: -2px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--afg-dot);
  box-shadow: 0 0 0 3px var(--afg-bg);
}

/* Blocks: the card colour under a tint per kind, with a hairline ring */
.ui-afg .afg-block {
  --afg-tint: var(--afg-agent);
  --afg-ring: var(--afg-agent-ring);
  --afg-text: var(--afg-agent-text);
  background: linear-gradient(var(--afg-tint), var(--afg-tint)) var(--afg-bg);
  box-shadow: inset 0 0 0 0.5px var(--afg-ring);
  overflow: hidden;
  transition: left 140ms linear, width 140ms linear, top 480ms var(--afg-ease), opacity 240ms ease, box-shadow 160ms ease;
  animation: afg-grow 560ms var(--afg-ease), afg-fade 240ms ease;
}
.ui-afg .afg-block[data-sliver] { animation: afg-fade 240ms ease; }
.ui-afg .afg-block[data-kind="llm"] { --afg-tint: var(--afg-llm); --afg-ring: var(--afg-llm-ring); --afg-text: var(--afg-llm-text); }
.ui-afg .afg-block[data-kind="tool"] { --afg-tint: var(--afg-tool); --afg-ring: var(--afg-tool-ring); --afg-text: var(--afg-tool-text); }
.ui-afg .afg-block[data-kind="failed"] { --afg-tint: var(--afg-failed); --afg-ring: var(--afg-failed-ring); --afg-text: var(--afg-failed-text); }
.ui-afg .afg-block:hover { box-shadow: inset 0 0 0 1px var(--afg-ring); }
.ui-afg .afg-match { box-shadow: inset 0 0 0 1px var(--ui-primary); }
.ui-afg .afg-inner { position: relative; z-index: 1; color: var(--afg-text); transition: opacity 200ms ease; }
.ui-afg .afg-val { margin-left: auto; color: var(--afg-muted); background: var(--afg-bg); font-weight: 400; }
.ui-afg .afg-block[data-kind="failed"] .afg-val { color: var(--afg-failed-text); }
.ui-afg .afg-gliding .afg-block { transition-duration: 450ms; transition-timing-function: var(--afg-ease); }
.ui-afg .afg-creeping .afg-block { transition: top 480ms var(--afg-ease), opacity 240ms ease, box-shadow 160ms ease; }
.ui-afg .afg-creeping .afg-now { transition: none; }
.ui-afg .afg-pin { opacity: 0.55; animation: afg-fade 320ms ease backwards; }
.ui-afg .afg-pin:hover { opacity: 0.8; }

/* Running: a sheen sweeping across and a breathing leading edge */
.ui-afg .afg-block[data-running]::before {
  content: "";
  position: absolute;
  inset: 0 0 0 -60px;
  background: linear-gradient(90deg, transparent, var(--afg-bg), transparent) 0 0 / 60px 100% no-repeat;
  opacity: 0.7;
  animation: afg-sweep 1.5s linear infinite;
  pointer-events: none;
}
.ui-afg .afg-block[data-running]::after {
  content: "";
  position: absolute;
  inset: 0 0 0 auto;
  width: 28px;
  background: linear-gradient(90deg, transparent, var(--afg-glow));
  animation: afg-glow 1.1s ease-in-out infinite alternate;
  pointer-events: none;
}
.ui-afg .afg-card { background: var(--afg-bg); color: var(--afg-muted); box-shadow: var(--afg-shadow), 0 8px 24px rgb(0 0 0 / 0.16); animation: afg-pop 200ms var(--afg-ease) backwards; transform-origin: top left; }
.ui-afg .afg-card-head { border-bottom: 1px solid var(--afg-line); }

@keyframes afg-grow { from { clip-path: inset(0 100% 0 0 round 4px); } to { clip-path: inset(0 round 4px); } }
@keyframes afg-fade { from { opacity: 0; } }
@keyframes afg-sweep { to { transform: translateX(100%); } }
@keyframes afg-glow { from { opacity: 0.45; } to { opacity: 1; } }
@keyframes afg-pulse { 50% { opacity: 0.35; } }
@keyframes afg-shine { to { transform: translateX(66.6667%); } }
@keyframes afg-pop { from { opacity: 0; transform: scale(0.97); } }
@keyframes afg-slide { from { opacity: 0; transform: translateX(-4px); } }

@media (prefers-reduced-motion: reduce) {
  .ui-afg *,
  .ui-afg *::before,
  .ui-afg *::after { animation: none !important; transition: none !important; }
}
</style>

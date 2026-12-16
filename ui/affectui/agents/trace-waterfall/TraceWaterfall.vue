<script lang="ts">
import type { TraceSpan } from './trace'

interface Row {
  span: TraceSpan
  level: number
  parent: string | null
  hasChildren: boolean
  descendants: number
  cost: number
  tokens: number
  marks: TraceSpan[]
}

function flatten(root: TraceSpan): Row[] {
  const out: Row[] = []
  const walk = (s: TraceSpan, level: number, parent: string | null): { cost: number, tokens: number, count: number, marks: TraceSpan[] } => {
    const row: Row = { span: s, level, parent, hasChildren: !!s.children?.length, descendants: 0, cost: 0, tokens: 0, marks: [] }
    out.push(row)
    let cost = s.cost ?? 0
    let tokens = (s.tokensIn ?? 0) + (s.tokensOut ?? 0)
    let count = 0
    const marks: TraceSpan[] = []
    for (const c of s.children ?? []) {
      const r = walk(c, level + 1, s.id)
      cost += r.cost
      tokens += r.tokens
      count += r.count + 1
      if (c.kind === 'llm' || c.kind === 'tool') marks.push(c)
      marks.push(...r.marks)
    }
    Object.assign(row, { cost, tokens, descendants: count, marks })
    return { cost, tokens, count, marks }
  }
  walk(root, 1, null)
  return out
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { formatDollars, formatDuration, formatTick, formatTokens, KIND_LABEL, niceRange, STATUS_LABEL, tickStep } from './trace'

export interface TraceWaterfallProps {
  /** The whole run as a tree – pass it again whenever something changes */
  root: TraceSpan
  /** The clock in ms from the start of the run – e.g. a faster one for a demo or a replay */
  now?: number
  /** When the run started (epoch ms) – without now, the component ticks its own clock from here */
  startedAt?: number
  /** Ids of folded spans, controlled */
  collapsed?: string[]
  defaultCollapsed?: string[]
  /** The span whose details are open, controlled */
  openId?: string | null
  defaultOpenId?: string | null
  /** Marks the slowest finished LLM or tool call */
  markSlowest?: boolean
  /** The shortest time the axis shows, in ms */
  minRange?: number
  formatCost?: (amount: number) => string
  title?: string
}

const props = withDefaults(defineProps<TraceWaterfallProps>(), {
  now: undefined,
  startedAt: undefined,
  collapsed: undefined,
  defaultCollapsed: () => [],
  openId: undefined,
  defaultOpenId: null,
  markSlowest: true,
  minRange: 10_000,
  formatCost: formatDollars,
  title: 'Trace',
})

const emit = defineEmits<{
  'update:collapsed': [collapsed: string[]]
  'update:openId': [id: string | null]
  'openChange': [id: string | null, span?: TraceSpan]
}>()

defineSlots<{
  /** Replaces the small mark in front of a span */
  icon?: (props: { span: TraceSpan, size: number }) => unknown
}>()

const uid = useId()
const rows = computed(() => flatten(props.root))
const byId = computed(() => new Map(rows.value.map(r => [r.span.id, r])))
const running = computed(() => rows.value.some(r => r.span.status === 'running'))

// Clock
const tick = ref<number | null>(null)
let raf = 0
const lastEnd = computed(() => Math.max(0, ...rows.value.map(r => r.span.end ?? r.span.start)))
const now = computed(() => props.now ?? (running.value && tick.value != null ? tick.value : lastEnd.value))
function startClock() {
  cancelAnimationFrame(raf)
  if (props.now !== undefined || props.startedAt === undefined || !running.value) return
  const frame = () => {
    tick.value = Date.now() - props.startedAt!
    raf = requestAnimationFrame(frame)
  }
  frame()
}
watch([running, () => props.startedAt, () => props.now === undefined], startClock)

const endOf = (s: TraceSpan) => (s.end ?? Math.max(s.start, now.value))
const dur = (s: TraceSpan) => endOf(s) - s.start

// Axis: glides to the next round range when the run outgrows it
const targetRange = computed(() => niceRange(Math.max(now.value, ...rows.value.map(r => endOf(r.span))), props.minRange))
const range = ref(targetRange.value)
let rangeRaf = 0
let reduced = false
watch(targetRange, (to) => {
  cancelAnimationFrame(rangeRaf)
  const from = range.value
  if (reduced) {
    range.value = to
    return
  }
  const t0 = performance.now()
  const frame = (t: number) => {
    const k = Math.min(1, (t - t0) / 420)
    range.value = from + (to - from) * (1 - (1 - k) ** 3)
    if (k < 1) rangeRaf = requestAnimationFrame(frame)
  }
  rangeRaf = requestAnimationFrame(frame)
})
const ticks = computed(() => {
  const step = tickStep(targetRange.value)
  const out: number[] = []
  for (let t = 0; t < range.value - step * 0.2; t += step) out.push(t)
  return out
})
const pct = (ms: number) => `${(ms / range.value) * 100}%`

// Folding – controlled or not
const innerCollapsed = ref<string[]>([...props.defaultCollapsed])
const collapsedIds = computed(() => new Set(props.collapsed ?? innerCollapsed.value))
function setCollapsed(id: string, fold: boolean) {
  const next = new Set(collapsedIds.value)
  if (fold) next.add(id)
  else next.delete(id)
  innerCollapsed.value = [...next]
  emit('update:collapsed', [...next])
}
const hiddenIds = computed(() => {
  const hidden = new Set<string>()
  for (const r of rows.value) {
    if (r.parent && (hidden.has(r.parent) || collapsedIds.value.has(r.parent))) hidden.add(r.span.id)
  }
  return hidden
})
const visible = computed(() => rows.value.filter(r => !hiddenIds.value.has(r.span.id)))

// Details – controlled or not
const innerOpen = ref<string | null>(props.defaultOpenId)
const openId = computed(() => (props.openId !== undefined ? props.openId : innerOpen.value))
const openRow = computed(() => (openId.value ? byId.value.get(openId.value) ?? null : null))
function setOpen(id: string | null) {
  innerOpen.value = id
  emit('update:openId', id)
  emit('openChange', id, id ? byId.value.get(id)?.span : undefined)
}

const slowest = computed(() => {
  if (!props.markSlowest) return null
  const done = rows.value.filter(r => (r.span.kind === 'llm' || r.span.kind === 'tool') && r.span.status === 'done' && r.span.end != null)
  if (done.length < 2) return null
  return done.reduce((a, b) => (dur(b.span) > dur(a.span) ? b : a)).span.id
})

const stats = computed(() => {
  const all = rows.value
  return {
    duration: formatDuration(dur(props.root)),
    cost: props.formatCost(all[0]?.cost ?? 0),
    tokens: formatTokens(all[0]?.tokens ?? 0),
    llm: all.filter(r => r.span.kind === 'llm').length,
    tools: all.filter(r => r.span.kind === 'tool').length,
    errors: all.filter(r => r.span.status === 'failed').length,
  }
})
const statList = computed<{ k: string, v: string | number, live: boolean, error?: boolean }[]>(() => [
  { k: 'Duration', v: stats.value.duration, live: true },
  { k: 'Cost', v: stats.value.cost, live: true },
  { k: 'Tokens', v: stats.value.tokens, live: true },
  { k: 'LLM calls', v: stats.value.llm, live: false },
  { k: 'Tool calls', v: stats.value.tools, live: false },
  { k: 'Errors', v: stats.value.errors, live: false, error: stats.value.errors > 0 },
])
const runState = computed(() => (props.root.status === 'running' ? 'Live' : props.root.status === 'failed' ? 'Failed' : 'Done'))

function kindLabel(r: Row) {
  return r.span.kind === 'agent' && r.level === 1 ? 'Agent run' : KIND_LABEL[r.span.kind]
}
function meta(r: Row) {
  return `${formatDuration(dur(r.span))}${r.cost > 0 ? ` · ${props.formatCost(r.cost)}` : ''}`
}

// Roving focus over the visible rows
const focusId = ref<string | null>(null)
const tabId = computed(() => (focusId.value && visible.value.some(r => r.span.id === focusId.value) ? focusId.value : visible.value[0]?.span.id))
function focusRow(id: string | undefined) {
  if (!id) return
  focusId.value = id
  nextTick(() => body.value?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)?.focus())
}
function onKey(e: KeyboardEvent, r: Row) {
  const list = visible.value
  const i = list.findIndex(x => x.span.id === r.span.id)
  const folded = collapsedIds.value.has(r.span.id)
  switch (e.key) {
    case 'ArrowDown': focusRow(list[Math.min(list.length - 1, i + 1)]?.span.id); break
    case 'ArrowUp': focusRow(list[Math.max(0, i - 1)]?.span.id); break
    case 'Home': focusRow(list[0]?.span.id); break
    case 'End': focusRow(list.at(-1)?.span.id); break
    case 'ArrowRight':
      if (r.hasChildren && folded) setCollapsed(r.span.id, false)
      else if (r.hasChildren) focusRow(r.span.children![0]!.id)
      break
    case 'ArrowLeft':
      if (r.hasChildren && !folded) setCollapsed(r.span.id, true)
      else if (r.parent) focusRow(r.parent)
      break
    case 'Enter':
    case ' ':
      setOpen(openId.value === r.span.id ? null : r.span.id)
      break
    case 'Escape':
      if (!openId.value) return
      setOpen(null)
      break
    default: return
  }
  e.preventDefault()
}
function closeDetails() {
  const id = openId.value
  setOpen(null)
  focusRow(id ?? undefined)
}

// The details window sits below its row, or above it near the bottom
const body = ref<HTMLElement>()
const dialogPos = ref<Record<string, string>>({})
function placeDialog() {
  const id = openId.value
  if (!id || !body.value) return
  const row = body.value.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)
  if (!row) return
  const top = row.offsetTop
  const h = row.offsetHeight
  dialogPos.value = top + h / 2 > body.value.clientHeight / 2
    ? { bottom: `${body.value.clientHeight - top + 6}px`, transformOrigin: 'bottom right' }
    : { top: `${top + h + 4}px`, transformOrigin: 'top right' }
}
watch(openId, () => nextTick(placeDialog))
watch(() => visible.value.length, () => nextTick(placeDialog))

// Rows that leave close up a beat after each other, bottom first
let leaving: HTMLElement[] = []
function onBeforeLeave(el: Element) {
  leaving.push(el as HTMLElement)
  if (leaving.length > 1) return
  queueMicrotask(() => {
    const n = leaving.length
    leaving.forEach((x, i) => (x.style.transitionDelay = `${(n - 1 - i) * 28}ms`))
    leaving = []
  })
}

onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  startClock()
  placeDialog()
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  cancelAnimationFrame(rangeRaf)
})
</script>

<template>
  <div class="trwc @container w-full min-w-0 rounded-xl text-[13px]">
    <header class="flex h-[45px] items-center gap-2 border-b border-(--trwc-line) py-3 ps-4 pe-3.5">
      <span class="flex w-4 shrink-0 justify-center" aria-hidden="true">
        <svg viewBox="0 0 14 14" class="size-3.5"><path d="M6 1.4 7.2 5 10.8 6.2 7.2 7.4 6 11 4.8 7.4 1.2 6.2 4.8 5Z" fill="var(--trwc-accent)" /><circle cx="11.6" cy="11.6" r="1.1" fill="var(--trwc-accent)" opacity="0.55" /></svg>
      </span>
      <span class="shrink-0 font-medium text-(--trwc-strong)">{{ title }}</span>
      <span class="min-w-0 flex-1 truncate text-(--trwc-muted)">{{ root.input ?? root.name }}</span>
      <span class="trwc-badge" :data-state="runState">
        <span v-if="runState === 'Live'" class="trwc-pulse" aria-hidden="true" />{{ runState }}
      </span>
      <span class="sr-only" aria-live="polite">{{ title }}: {{ runState }}</span>
    </header>

    <dl class="trwc-stats m-0 grid grid-cols-6 border-b border-(--trwc-line) py-3">
      <div v-for="s in statList" :key="s.k" class="trwc-stat grid min-w-0 gap-0.5">
        <dt class="trwc-label truncate">{{ s.k }}</dt>
        <dd class="m-0 h-6">
          <span class="text-[15px] leading-6 font-medium tabular-nums" :class="[s.error ? 'text-(--trwc-red-text)' : 'text-(--trwc-text)', s.live && running && 'trwc-shine']">{{ s.v }}</span>
        </dd>
      </div>
    </dl>

    <div ref="body" class="trwc-body relative pb-[18px]">
      <!-- Ticks, grid lines and the now line -->
      <div class="trwc-axis pointer-events-none absolute inset-y-0" aria-hidden="true">
        <TransitionGroup name="trwc-tick">
          <span v-for="t in ticks" :key="t" class="trwc-tick" :data-zero="t === 0 || undefined" :style="{ left: pct(t) }">
            <span class="trwc-tick-label">{{ formatTick(t) }}</span>
          </span>
        </TransitionGroup>
        <span v-if="running" class="trwc-now" :style="{ left: pct(now) }" />
      </div>

      <div class="flex h-[30px] items-center border-b border-(--trwc-line) ps-4">
        <span class="trwc-label trwc-span-label">Span</span>
      </div>

      <TransitionGroup
        tag="div"
        name="trwc-row"
        role="tree"
        :aria-label="title"
        class="relative pt-1"
        @before-leave="onBeforeLeave"
      >
        <div
          v-for="r in rows"
          :key="r.span.id"
          :data-id="r.span.id"
          role="treeitem"
          class="trwc-row"
          :data-hidden="hiddenIds.has(r.span.id) || undefined"
          :data-open="openId === r.span.id || undefined"
          :aria-level="r.level"
          :aria-expanded="r.hasChildren ? !collapsedIds.has(r.span.id) : undefined"
          :aria-selected="openId === r.span.id"
          :aria-label="`${r.span.name}, ${kindLabel(r)}, ${STATUS_LABEL[r.span.status]}, ${meta(r)}`"
          :tabindex="tabId === r.span.id ? 0 : -1"
          @keydown="onKey($event, r)"
          @focus="focusId = r.span.id"
          @click="focusId = r.span.id; setOpen(openId === r.span.id ? null : r.span.id)"
        >
          <div class="trwc-name flex h-[30px] min-w-0 items-center">
            <span v-if="r.level > 1" class="trwc-guides h-full shrink-0" :style="{ width: `${(r.level - 1) * 14}px` }" aria-hidden="true" />
            <span class="trwc-chev" :data-folded="collapsedIds.has(r.span.id) || undefined" aria-hidden="true" @click.stop="r.hasChildren && setCollapsed(r.span.id, !collapsedIds.has(r.span.id))">
              <svg v-if="r.hasChildren" viewBox="0 0 12 12" class="size-3"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </span>
            <span class="trwc-icon" aria-hidden="true">
              <slot name="icon" :span="r.span" :size="12">
                <UIcon v-if="r.span.icon" :name="r.span.icon" class="size-3" />
                <span v-else class="size-2 rounded-[2px]" :data-kind="r.span.kind" :style="{ background: `var(--trwc-${r.span.kind === 'subagent' ? 'agent' : r.span.kind}-mark)` }" />
              </slot>
            </span>
            <span class="flex min-w-0 flex-1 items-center gap-1.5 ps-2">
              <span class="max-w-full shrink-0 truncate" :class="r.span.kind === 'agent' || r.span.kind === 'subagent' ? 'font-medium text-(--trwc-strong)' : 'text-(--trwc-text)'">{{ r.span.name }}</span>
              <span v-if="r.span.detail" class="trwc-detail min-w-0 truncate text-xs text-(--trwc-muted)">{{ r.span.detail }}</span>
              <span class="trwc-meta ms-auto shrink-0 text-xs text-(--trwc-soft) tabular-nums">{{ meta(r) }}</span>
            </span>
            <span v-if="r.hasChildren && collapsedIds.has(r.span.id)" class="trwc-count">+{{ r.descendants }}</span>
            <svg v-if="r.span.status === 'running' && !r.hasChildren" viewBox="0 0 12 12" class="trwc-spin ms-1 size-3 shrink-0" aria-hidden="true"><circle cx="6" cy="6" r="4.5" fill="none" stroke="var(--trwc-accent)" stroke-width="2" opacity="0.25" /><path d="M6 1.5a4.5 4.5 0 0 1 4.5 4.5" fill="none" stroke="var(--trwc-accent)" stroke-width="2" stroke-linecap="round" /></svg>
            <UIcon v-if="r.span.status === 'failed'" name="i-lucide-triangle-alert" class="ms-1 size-3 shrink-0 text-(--trwc-red-text)" aria-hidden="true" />
          </div>

          <div class="trwc-lane relative h-[30px] min-w-0">
            <span
              class="trwc-bar"
              :data-kind="r.span.kind === 'subagent' ? 'agent' : r.span.kind"
              :data-status="r.span.status"
              :data-sub="r.level > 1 && (r.span.kind === 'agent' || r.span.kind === 'subagent') || undefined"
              :style="{ left: pct(r.span.start), width: `max(2px, ${pct(dur(r.span))})` }"
            >
              <span
                v-for="m in r.marks"
                :key="m.id"
                class="trwc-mark"
                :data-on="collapsedIds.has(r.span.id) || undefined"
                :data-kind="m.status === 'failed' ? 'failed' : m.kind"
                :style="{ left: `${((m.start - r.span.start) / (dur(r.span) || 1)) * 100}%`, width: `max(2px, ${(dur(m) / (dur(r.span) || 1)) * 100}%)` }"
              />
            </span>
            <span class="trwc-chip" :style="{ left: `calc(${pct(endOf(r.span))} + 2px)` }">
              <span class="text-xs tabular-nums" :class="[r.span.status === 'failed' ? 'text-(--trwc-red-text)' : 'text-(--trwc-soft)', r.span.status === 'running' && 'trwc-shine']">{{ meta(r) }}</span>
              <span v-if="slowest === r.span.id" class="trwc-slowest">Slowest</span>
            </span>
          </div>
        </div>
      </TransitionGroup>

      <!-- Details -->
      <Transition name="trwc-dialog">
        <div
          v-if="openRow"
          :key="openRow.span.id"
          role="dialog"
          :aria-label="`${openRow.span.name} details`"
          class="trwc-dialog"
          :style="dialogPos"
          @keydown.esc.stop="closeDetails"
        >
          <div class="flex items-center gap-2.5">
            <span class="trwc-icon trwc-icon-lg" aria-hidden="true">
              <slot name="icon" :span="openRow.span" :size="15">
                <UIcon v-if="openRow.span.icon" :name="openRow.span.icon" class="size-[15px]" />
                <span v-else class="size-2.5 rounded-[2px]" :style="{ background: `var(--trwc-${openRow.span.kind === 'subagent' ? 'agent' : openRow.span.kind}-mark)` }" />
              </slot>
            </span>
            <span class="grid min-w-0 flex-1">
              <span class="truncate leading-[18px] font-medium text-(--trwc-strong)">{{ openRow.span.name }}</span>
              <span class="truncate text-xs text-(--trwc-muted)">{{ kindLabel(openRow) }}{{ openRow.span.detail ? ` · ${openRow.span.detail}` : '' }}</span>
            </span>
            <span class="trwc-status" :data-status="openRow.span.status">{{ STATUS_LABEL[openRow.span.status] }}</span>
            <button type="button" class="trwc-close" aria-label="Close details" @click="closeDetails">
              <svg viewBox="0 0 14 14" class="size-3.5"><path d="M3.4 3.4l7.2 7.2M10.6 3.4l-7.2 7.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
            </button>
          </div>
          <dl class="trwc-facts m-0 grid gap-2 rounded-lg px-2.5 py-2" :style="{ gridTemplateColumns: `repeat(${2 + (openRow.cost > 0 ? 1 : 0) + (openRow.tokens > 0 ? 1 : 0)}, minmax(0, 1fr))` }">
            <div><dt class="trwc-label">Duration</dt><dd class="m-0 leading-5 font-medium text-(--trwc-text) tabular-nums">{{ formatDuration(dur(openRow.span)) }}</dd></div>
            <div><dt class="trwc-label">Started</dt><dd class="m-0 leading-5 font-medium text-(--trwc-text) tabular-nums">+{{ formatDuration(openRow.span.start) }}</dd></div>
            <div v-if="openRow.cost > 0"><dt class="trwc-label">Cost</dt><dd class="m-0 leading-5 font-medium text-(--trwc-text) tabular-nums">{{ formatCost(openRow.cost) }}</dd></div>
            <div v-if="openRow.tokens > 0"><dt class="trwc-label">Tokens</dt><dd class="m-0 leading-5 font-medium text-(--trwc-text) tabular-nums">{{ formatTokens(openRow.tokens) }}</dd></div>
          </dl>
          <p v-if="openRow.span.error" class="trwc-error m-0 flex gap-2 rounded-lg px-2.5 py-2 text-xs">
            <UIcon name="i-lucide-triangle-alert" class="mt-0.5 size-3 shrink-0" aria-hidden="true" />
            <span>{{ openRow.span.error }}</span>
          </p>
          <div v-if="openRow.span.input" class="grid gap-0.5">
            <span class="trwc-label">Input</span>
            <p class="m-0 text-xs text-(--trwc-soft)">{{ openRow.span.input }}</p>
          </div>
          <div v-if="openRow.span.output" class="grid gap-0.5">
            <span class="trwc-label">Output</span>
            <p class="m-0 text-xs text-(--trwc-soft)">{{ openRow.span.output }}</p>
          </div>
        </div>
      </Transition>
    </div>
  </div>
</template>

<style>
.trwc {
  --trwc-bg: #fff;
  --trwc-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --trwc-strong: #000;
  --trwc-text: rgb(0 0 0 / 0.88);
  --trwc-soft: rgb(0 0 0 / 0.61);
  --trwc-muted: rgb(0 0 0 / 0.45);
  --trwc-line: rgb(0 0 0 / 0.06);
  --trwc-grid: rgb(0 0 0 / 0.043);
  --trwc-grid-zero: rgb(0 0 0 / 0.1);
  --trwc-guide: rgb(0 0 0 / 0.08);
  --trwc-shine-hi: rgb(0 0 0 / 0.22);
  --trwc-accent: rgb(0 96 226 / 0.765);
  --trwc-now: rgb(0 96 226 / 0.45);
  --trwc-open: rgb(0 96 226 / 0.05);
  --trwc-agent-bg: rgb(0 0 0 / 0.043);
  --trwc-agent-edge: rgb(0 0 0 / 0.1);
  --trwc-agent-mark: rgb(0 0 0 / 0.3);
  --trwc-llm-bg: rgb(166 81 240 / 0.1);
  --trwc-llm-edge: rgb(166 81 240 / 0.3);
  --trwc-llm-mark: rgb(166 81 240 / 0.72);
  --trwc-tool-bg: rgb(20 179 240 / 0.085);
  --trwc-tool-edge: rgb(20 179 240 / 0.28);
  --trwc-tool-mark: rgb(20 179 240 / 0.62);
  --trwc-red-bg: rgb(245 43 0 / 0.094);
  --trwc-red-edge: rgb(240 68 56 / 0.62);
  --trwc-red-text: rgb(215 36 0 / 0.855);
  --trwc-live-text: rgb(0 109 203 / 0.95);
  --trwc-live-bg: rgb(0 143 245 / 0.098);
  --trwc-done-text: rgb(30 138 79);
  --trwc-done-bg: rgb(95 200 138 / 0.12);
  --trwc-slow-text: rgb(178 94 0);
  --trwc-slow-bg: rgb(255 156 0 / 0.16);
  --trwc-facts: rgb(0 0 0 / 0.024);
  --trwc-dialog-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.18), 0 1px 2px rgb(0 0 0 / 0.05);
  --trwc-hover: rgb(0 0 0 / 0.04);
  background: var(--trwc-bg);
  box-shadow: var(--trwc-ring);
  color: var(--trwc-text);
}
.dark .trwc,
[data-theme='dark'] .trwc {
  --trwc-bg: rgb(28 28 31);
  --trwc-ring: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --trwc-strong: #fff;
  --trwc-text: rgb(255 255 255 / 0.9);
  --trwc-soft: rgb(255 255 255 / 0.62);
  --trwc-muted: rgb(255 255 255 / 0.45);
  --trwc-line: rgb(255 255 255 / 0.08);
  --trwc-grid: rgb(255 255 255 / 0.05);
  --trwc-grid-zero: rgb(255 255 255 / 0.12);
  --trwc-guide: rgb(255 255 255 / 0.1);
  --trwc-shine-hi: rgb(255 255 255 / 0.35);
  --trwc-accent: rgb(112 184 255);
  --trwc-now: rgb(79 176 254 / 0.55);
  --trwc-open: rgb(79 176 254 / 0.08);
  --trwc-agent-bg: rgb(255 255 255 / 0.07);
  --trwc-agent-edge: rgb(255 255 255 / 0.14);
  --trwc-agent-mark: rgb(255 255 255 / 0.4);
  --trwc-llm-bg: rgb(185 138 240 / 0.16);
  --trwc-llm-edge: rgb(185 138 240 / 0.38);
  --trwc-llm-mark: rgb(185 138 240 / 0.8);
  --trwc-tool-bg: rgb(92 198 238 / 0.13);
  --trwc-tool-edge: rgb(92 198 238 / 0.34);
  --trwc-tool-mark: rgb(92 198 238 / 0.75);
  --trwc-red-bg: rgb(255 53 35 / 0.17);
  --trwc-red-edge: rgb(255 107 95 / 0.75);
  --trwc-red-text: rgb(255 138 122);
  --trwc-live-text: rgb(112 184 255);
  --trwc-live-bg: rgb(0 119 255 / 0.227);
  --trwc-done-text: rgb(95 200 138);
  --trwc-done-bg: rgb(125 207 159 / 0.14);
  --trwc-slow-text: rgb(255 179 92);
  --trwc-slow-bg: rgb(251 106 0 / 0.145);
  --trwc-facts: rgb(255 255 255 / 0.03);
  --trwc-dialog-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6);
  --trwc-hover: rgb(255 255 255 / 0.05);
}
.trwc :focus-visible { outline: 2px solid var(--trwc-accent); outline-offset: -2px; }
.trwc-label {
  font-size: 10px;
  line-height: 16px;
  font-weight: 500;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--trwc-muted);
}
.trwc-badge {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 5px;
  height: 20px;
  padding: 0 7px;
  border-radius: 5px;
  font-size: 12px;
  font-weight: 500;
  color: var(--trwc-live-text);
  background: var(--trwc-live-bg);
}
.trwc-badge[data-state='Done'] { color: var(--trwc-done-text); background: var(--trwc-done-bg); }
.trwc-badge[data-state='Failed'] { color: var(--trwc-red-text); background: var(--trwc-red-bg); }
.trwc-pulse { width: 6px; height: 6px; border-radius: 50%; background: currentColor; animation: trwc-pulse 1.4s ease-in-out infinite; }

.trwc-stat { padding: 0 16px; border-left: 1px solid var(--trwc-line); }
.trwc-stat:first-child { padding-left: 22px; border-left: 0; }
.trwc-stat:last-child { padding-right: 10px; }
.trwc-shine {
  background: linear-gradient(90deg, currentColor 0%, currentColor 38%, var(--trwc-shine-hi) 50%, currentColor 62%, currentColor 100%) 0 0 / 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: trwc-shine 1.1s linear infinite;
}

.trwc-axis { left: 256px; right: 16px; }
.trwc-tick {
  position: absolute;
  inset-block: 0;
  width: 0.5px;
  background: var(--trwc-grid);
  transition: left 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms;
}
.trwc-tick[data-zero] { background: var(--trwc-grid-zero); }
.trwc-tick-label {
  position: absolute;
  top: 7px;
  left: 6px;
  font-size: 12px;
  line-height: 16px;
  white-space: nowrap;
  color: var(--trwc-muted);
  font-variant-numeric: tabular-nums;
}
.trwc-tick-enter-from, .trwc-tick-leave-to { opacity: 0; }
.trwc-tick-leave-active { position: absolute; }
.trwc-now {
  position: absolute;
  top: 28px;
  bottom: 0;
  z-index: 2;
  width: 1px;
  background: var(--trwc-now);
}
.trwc-now::before {
  content: '';
  position: absolute;
  top: 0;
  left: -2px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--trwc-accent);
}

.trwc-row {
  display: grid;
  grid-template-columns: 232px minmax(0, 1fr);
  column-gap: 14px;
  height: 30px;
  padding: 0 16px 0 10px;
  overflow: hidden;
  outline-offset: -2px;
  cursor: default;
  transition: height 360ms cubic-bezier(0.32, 0.72, 0.24, 1), opacity 260ms, background-color 140ms;
  animation: trwc-row 420ms cubic-bezier(0.32, 0.72, 0.24, 1);
}
.trwc-row:hover { background: var(--trwc-hover); }
.trwc-row[data-open] { background: var(--trwc-open); }
.trwc-row[data-hidden] { height: 0; opacity: 0; pointer-events: none; }
.trwc-row-leave-active { transition: height 300ms cubic-bezier(0.32, 0.72, 0.24, 1), opacity 200ms; }
.trwc-row-leave-to { height: 0; opacity: 0; }
.trwc-guides { background: repeating-linear-gradient(90deg, transparent 0 7.75px, var(--trwc-guide) 7.75px 8.25px, transparent 8.25px 14px); }
.trwc-chev {
  display: grid;
  place-items: center;
  width: 16px;
  height: 20px;
  flex-shrink: 0;
  border-radius: 4px;
  color: var(--trwc-muted);
  transition: background-color 140ms, color 140ms;
}
.trwc-chev:has(svg) { cursor: pointer; }
.trwc-chev:has(svg):hover { background: var(--trwc-hover); color: var(--trwc-text); }
.trwc-chev svg { transition: transform 240ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.trwc-chev[data-folded] svg { transform: rotate(-90deg); }
.trwc-icon {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  margin-left: 4px;
  flex-shrink: 0;
  border-radius: 5px;
  background: var(--trwc-bg);
  box-shadow: var(--trwc-ring);
  color: var(--trwc-strong);
}
.trwc-icon-lg { width: 28px; height: 28px; margin: 0; border-radius: 6px; }
.trwc-count {
  flex-shrink: 0;
  height: 18px;
  margin-left: 6px;
  padding: 0 5px;
  border-radius: 4px;
  font-size: 11px;
  line-height: 18px;
  font-weight: 500;
  color: var(--trwc-soft);
  background: var(--trwc-line);
  font-variant-numeric: tabular-nums;
  animation: trwc-pop 220ms cubic-bezier(0.32, 0.72, 0.24, 1);
}
.trwc-spin { animation: trwc-spin 0.9s linear infinite; }
.trwc-meta { display: none; }

.trwc-bar {
  position: absolute;
  top: 8px;
  height: 14px;
  border-radius: 4px;
  overflow: hidden;
  transform-origin: left;
  transition: left 420ms cubic-bezier(0.22, 1, 0.36, 1), width 420ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 160ms, background-color 240ms, opacity 240ms;
  animation: trwc-grow 560ms cubic-bezier(0.32, 0.72, 0.24, 1);
  --bg: var(--trwc-agent-bg);
  --edge: var(--trwc-agent-edge);
  --mark: var(--trwc-agent-mark);
  background: var(--bg);
  box-shadow: inset 0 0 0 0.5px var(--edge);
}
.trwc-bar[data-kind='llm'] { --bg: var(--trwc-llm-bg); --edge: var(--trwc-llm-edge); --mark: var(--trwc-llm-mark); }
.trwc-bar[data-kind='tool'] { --bg: var(--trwc-tool-bg); --edge: var(--trwc-tool-edge); --mark: var(--trwc-tool-mark); }
.trwc-bar[data-sub][data-status='done'] { opacity: 0.75; }
.trwc-bar[data-status='failed'] { background: var(--trwc-red-bg); box-shadow: inset 0 0 0 1px var(--trwc-red-edge); }
.trwc-bar[data-status='running'] {
  background: linear-gradient(90deg, var(--bg) 30%, color-mix(in srgb, var(--mark) 45%, transparent));
  transition: left 420ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 160ms, background-color 240ms, opacity 240ms;
}
.trwc-bar[data-status='running']::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg, transparent 30%, rgb(255 255 255 / 0.45) 50%, transparent 70%) 0 0 / 50% 100% no-repeat;
  animation: trwc-sheen 1.6s linear infinite;
}
.dark .trwc-bar[data-status='running']::before { background-image: linear-gradient(100deg, transparent 30%, rgb(255 255 255 / 0.12) 50%, transparent 70%); }
.trwc-bar[data-status='running']::after {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 3px;
  background: var(--mark);
  box-shadow: 0 0 8px 1px var(--mark);
}
.trwc-mark {
  position: absolute;
  top: 5.5px;
  height: 3px;
  border-radius: 1.5px;
  opacity: 0;
  transform: scaleY(0);
  transition: opacity 200ms, transform 200ms cubic-bezier(0.32, 0.72, 0.24, 1);
  background: var(--trwc-tool-mark);
}
.trwc-mark[data-kind='llm'] { background: var(--trwc-llm-mark); }
.trwc-mark[data-kind='failed'] { background: var(--trwc-red-edge); }
.trwc-mark[data-on] { opacity: 1; transform: none; }
.trwc-chip {
  position: absolute;
  top: 6px;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 18px;
  padding: 0 4px;
  border-radius: 4px;
  white-space: nowrap;
  background: var(--trwc-bg);
  transition: left 420ms cubic-bezier(0.22, 1, 0.36, 1);
}
.trwc-row:hover .trwc-chip { background: transparent; }
.trwc-bar[data-status='running'] ~ .trwc-chip { transition: none; }
.trwc-slowest {
  height: 16px;
  padding: 0 5px;
  border-radius: 4px;
  font-size: 10px;
  line-height: 16px;
  font-weight: 500;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--trwc-slow-text);
  background: var(--trwc-slow-bg);
  animation: trwc-pop 260ms cubic-bezier(0.32, 0.72, 0.24, 1);
}

.trwc-dialog {
  position: absolute;
  right: 8px;
  z-index: 20;
  display: grid;
  gap: 10px;
  width: min(320px, calc(100% - 16px));
  padding: 12px;
  border-radius: 10px;
  background: var(--trwc-bg);
  box-shadow: var(--trwc-dialog-shadow);
}
.trwc-dialog-enter-active, .trwc-dialog-leave-active { transition: opacity 220ms, transform 220ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.trwc-dialog-enter-from, .trwc-dialog-leave-to { opacity: 0; transform: scale(0.96); }
.trwc-status {
  height: 18px;
  padding: 0 6px;
  border-radius: 4px;
  font-size: 11px;
  line-height: 18px;
  font-weight: 500;
  color: var(--trwc-live-text);
  background: var(--trwc-live-bg);
}
.trwc-status[data-status='done'] { color: var(--trwc-done-text); background: var(--trwc-done-bg); }
.trwc-status[data-status='failed'] { color: var(--trwc-red-text); background: var(--trwc-red-bg); }
.trwc-close {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--trwc-muted);
  cursor: pointer;
  transition: background-color 140ms, color 140ms;
}
.trwc-close:hover { background: var(--trwc-hover); color: var(--trwc-text); }
.trwc-facts { background: var(--trwc-facts); box-shadow: inset 0 0 0 0.5px var(--trwc-line); }
.trwc-error { color: var(--trwc-red-text); background: var(--trwc-red-bg); line-height: 16px; }

@keyframes trwc-pulse { 50% { opacity: 0.35; } }
@keyframes trwc-shine { from { background-position: 100% 0; } to { background-position: -150% 0; } }
@keyframes trwc-row { from { height: 0; opacity: 0; } }
@keyframes trwc-grow { from { transform: scaleX(0); } }
@keyframes trwc-pop { from { transform: scale(0.6); opacity: 0; } }
@keyframes trwc-spin { to { transform: rotate(360deg); } }
@keyframes trwc-sheen { from { background-position: -100% 0; } to { background-position: 200% 0; } }

@container (max-width: 560px) {
  .trwc-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); row-gap: 12px; }
  .trwc-stat:nth-child(4) { padding-left: 22px; border-left: 0; }
  .trwc-axis { left: 10px; }
  .trwc-span-label { visibility: hidden; }
  .trwc-row { grid-template-columns: minmax(0, 1fr); height: 50px; }
  .trwc-name { height: 28px; }
  .trwc-lane { height: 22px; }
  .trwc-lane .trwc-bar { top: 2px; }
  .trwc-chip { display: none; }
  .trwc-meta { display: inline; }
}
@container (max-width: 360px) {
  .trwc-detail { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .trwc, .trwc *, .trwc *::before { transition: none !important; animation: none !important; }
}
</style>

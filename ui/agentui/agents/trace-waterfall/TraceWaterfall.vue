<script lang="ts">
import type { TraceSpan } from './trace'

interface Row {
  span: TraceSpan
  level: number
  parent: string | null
  hasChildren: boolean
  descendants: number
  cost: number
  tokensIn: number
  tokensOut: number
  marks: TraceSpan[]
}

function flatten(root: TraceSpan): Row[] {
  const out: Row[] = []
  const walk = (s: TraceSpan, level: number, parent: string | null): Pick<Row, 'cost' | 'tokensIn' | 'tokensOut' | 'descendants' | 'marks'> => {
    const row: Row = { span: s, level, parent, hasChildren: !!s.children?.length, descendants: 0, cost: 0, tokensIn: 0, tokensOut: 0, marks: [] }
    out.push(row)
    const sum = { cost: s.cost ?? 0, tokensIn: s.tokensIn ?? 0, tokensOut: s.tokensOut ?? 0, descendants: 0, marks: [] as TraceSpan[] }
    for (const c of s.children ?? []) {
      const r = walk(c, level + 1, s.id)
      sum.cost += r.cost
      sum.tokensIn += r.tokensIn
      sum.tokensOut += r.tokensOut
      sum.descendants += r.descendants + 1
      if (c.kind === 'llm' || c.kind === 'tool') sum.marks.push(c)
      sum.marks.push(...r.marks)
    }
    Object.assign(row, sum)
    return sum
  }
  walk(root, 1, null)
  return out
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, useId, watch } from 'vue'
import { useTicker } from '../../../motion'
import { traceAxisKey } from './axis'
import TraceAxis from './TraceAxis.vue'
import TracePart from './TracePart.vue'
import { formatDollars, formatDuration, formatTokens, KIND_LABEL, niceRange, STATUS_LABEL, tickStep } from './trace'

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
const body = ref<HTMLElement>()
const lastEnd = computed(() => Math.max(0, ...rows.value.map(r => r.span.end ?? r.span.start)))
const now = computed(() => props.now ?? (running.value && tick.value != null ? tick.value : lastEnd.value))
// Ten times a second for the texts; the bars glide in between
useTicker(body, () => (tick.value = Date.now() - props.startedAt!), {
  fps: 10,
  active: () => props.now === undefined && props.startedAt !== undefined && running.value,
})

// The drawn clock: takes as long to reach a new time as that took to come in
const at = ref(now.value)
const from = ref<number | null>(null)
let fedAt = 0
let passed = 0
let length = 0
const onScreen = useTicker(body, (dt) => {
  passed += dt
  const k = Math.min(1, passed / length)
  at.value = from.value! + (now.value - from.value!) * k
  if (k === 1) from.value = null
}, { active: () => from.value !== null })
watch(now, (to) => {
  const t = performance.now()
  length = t - fedAt
  fedAt = t
  passed = 0
  // A slow clock, a jump back or reduced motion goes there at once
  if (reduced || !onScreen.value || length > 300 || to < at.value) {
    from.value = null
    at.value = to
  }
  else from.value = at.value
})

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
    const k = Math.min(1, (t - t0) / 700)
    range.value = from + (to - from) * (k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2)
    if (k < 1) rangeRaf = requestAnimationFrame(frame)
  }
  rangeRaf = requestAnimationFrame(frame)
})
const ticks = computed(() => {
  const step = tickStep(targetRange.value)
  const out: number[] = []
  for (let t = 0; t < targetRange.value - step * 0.2; t += step) out.push(t)
  return out
})
provide(traceAxisKey, { at, from, to: now, range, run: computed(() => props.root.id) })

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
    tokens: formatTokens((all[0]?.tokensIn ?? 0) + (all[0]?.tokensOut ?? 0)),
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

const facts = computed(() => {
  const r = openRow.value
  if (!r) return []
  const out = [
    { k: 'Duration', v: formatDuration(dur(r.span)) },
    { k: 'Started', v: `+${formatDuration(r.span.start)}` },
  ]
  if (r.cost > 0) out.push({ k: 'Cost', v: props.formatCost(r.cost) })
  if (r.tokensIn + r.tokensOut > 0) out.push({ k: 'Tokens in', v: formatTokens(r.tokensIn) }, { k: 'Tokens out', v: formatTokens(r.tokensOut) })
  if (r.hasChildren) out.push({ k: 'Spans', v: String(r.descendants) })
  return out
})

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

// The details window sits below its row, or above it once there is room for a typical window
const DIALOG_ROOM = 234
const dialog = ref<HTMLElement>()
const dialogPos = ref<Record<string, string>>({})
function placeDialog() {
  const id = openId.value
  const list = body.value?.querySelector<HTMLElement>('[role=tree]')
  const row = list?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id ?? '')}"]`)
  if (!id || !list || !row) return
  const top = list.offsetTop + row.offsetTop
  const first = list.offsetTop + ((list.firstElementChild as HTMLElement | null)?.offsetTop ?? 0)
  const h = Math.max(DIALOG_ROOM, dialog.value?.offsetHeight ?? 0)
  dialogPos.value = top - DIALOG_ROOM - 6 >= first
    ? { top: `${top - h - 6}px`, transformOrigin: '8% 100%' }
    : { top: `${top + row.offsetHeight + 6}px`, transformOrigin: '8% 0' }
}
watch(openId, () => nextTick(placeDialog))
watch(() => visible.value.length, () => nextTick(placeDialog))

// Rows that leave close up a beat after each other, bottom first
let leaving: HTMLElement[] = []
function onBeforeLeave(el: Element) {
  const row = el as HTMLElement
  const stale = row.dataset.run !== props.root.id
  if (stale) {
    // The chip slides inside the bar end, unless that would push it past the lane start
    const chip = row.querySelector<HTMLElement>('.trwc-chip')
    if (chip && chip.offsetLeft < chip.offsetWidth + 4) chip.dataset.out = ''
    row.dataset.stale = ''
  }
  leaving.push(row)
  if (leaving.length > 1) return
  queueMicrotask(() => {
    // Close bottom-first; a finished run's rows ripple up faster, capped so the top ones go together
    const shown = leaving.filter(x => !x.dataset.hidden).reverse()
    shown.forEach((x, i) => (x.style.transitionDelay = `${x.dataset.stale === undefined ? i * 28 : Math.min(240, i * 20)}ms`))
    leaving = []
  })
}

onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  placeDialog()
})
onBeforeUnmount(() => cancelAnimationFrame(rangeRaf))
</script>

<template>
  <div class="trwc @container w-full min-w-0 rounded-xl text-[13px] leading-5 text-(--trwc-soft)">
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
      <TraceAxis :ticks="ticks" :running="running" />

      <div class="flex h-[30px] items-center border-b border-(--trwc-line) ps-4">
        <span class="trwc-label trwc-span-label">Span</span>
      </div>

      <TransitionGroup
        tag="div"
        name="trwc-row"
        role="tree"
        :aria-label="title"
        class="relative flex flex-col pt-1"
        @before-leave="onBeforeLeave"
      >
        <div
          v-for="r in rows"
          :key="r.span.id"
          :data-id="r.span.id"
          :data-run="root.id"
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
              <UIcon v-if="r.hasChildren" name="i-hugeicons-arrow-down-01" class="block size-3" />
            </span>
            <span class="trwc-icon" aria-hidden="true">
              <slot name="icon" :span="r.span" :size="12">
                <UIcon v-if="r.span.icon" :name="r.span.icon" class="size-3" />
                <span v-else class="size-2 rounded-[2px]" :data-kind="r.span.kind" :style="{ background: `var(--trwc-${r.span.kind === 'subagent' ? 'agent' : r.span.kind}-mark)` }" />
              </slot>
            </span>
            <span class="flex min-w-0 flex-1 items-center gap-1.5 ps-2">
              <span class="max-w-full shrink-0 truncate" :class="r.span.kind === 'agent' || r.span.kind === 'subagent' ? 'font-medium text-(--trwc-strong)' : 'text-(--trwc-text)'">{{ r.span.name }}</span>
              <span v-if="r.span.detail" class="trwc-detail min-w-0 truncate text-xs leading-5 text-(--trwc-muted)">{{ r.span.detail }}</span>
              <span class="trwc-meta ms-auto shrink-0 text-xs text-(--trwc-soft) tabular-nums">{{ meta(r) }}</span>
            </span>
            <span v-if="r.hasChildren && collapsedIds.has(r.span.id)" class="trwc-count">+{{ r.descendants }}</span>
            <svg v-if="r.span.status === 'running' && !r.hasChildren" viewBox="0 0 12 12" class="trwc-spin ms-1 size-3 shrink-0" aria-hidden="true"><circle cx="6" cy="6" r="4.25" fill="none" stroke="var(--trwc-accent)" stroke-width="1.25" opacity="0.25" /><path d="M6 1.75a4.25 4.25 0 0 1 4.25 4.25" fill="none" stroke="var(--trwc-accent)" stroke-width="1.25" stroke-linecap="round" /></svg>
            <UIcon v-if="r.span.status === 'failed'" name="i-lucide-triangle-alert" class="ms-1 size-3 shrink-0 text-(--trwc-red-text)" aria-hidden="true" />
          </div>

          <div class="trwc-lane relative h-[30px] min-w-0">
            <TracePart
              class="trwc-bar"
              :start="r.span.start"
              :end="r.span.end"
              :run="root.id"
              :data-kind="r.span.kind === 'subagent' ? 'agent' : r.span.kind"
              :data-status="r.span.status"
              :data-folded="collapsedIds.has(r.span.id) || undefined"
            />
            <TracePart
              v-for="m in r.marks"
              :key="m.id"
              :start="m.start"
              :end="m.end"
              :run="root.id"
              class="trwc-mark"
              :rest="!collapsedIds.has(r.span.id)"
              :data-on="collapsedIds.has(r.span.id) || undefined"
              :data-kind="m.status === 'failed' ? 'failed' : m.kind"
            />
            <TracePart class="trwc-chip" :start="r.span.start" :end="r.span.end" :run="root.id" tail>
              <span class="text-xs tabular-nums" :class="[r.span.status === 'failed' ? 'text-(--trwc-red-text)' : 'text-(--trwc-soft)', r.span.status === 'running' && 'trwc-shine']">{{ meta(r) }}</span>
              <span v-if="slowest === r.span.id" class="trwc-slowest">Slowest</span>
            </TracePart>
          </div>
        </div>
      </TransitionGroup>

      <!-- Details -->
      <Transition name="trwc-dialog">
        <div
          v-if="openRow"
          :key="openRow.span.id"
          ref="dialog"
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
          <dl class="trwc-facts m-0 grid grid-cols-3 gap-2 rounded-lg px-2.5 py-2">
            <div v-for="f in facts" :key="f.k" class="min-w-0">
              <dt class="trwc-label truncate">{{ f.k }}</dt>
              <dd class="m-0 leading-5 font-medium text-(--trwc-text) tabular-nums">{{ f.v }}</dd>
            </div>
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
  --trwc-focus: rgb(0 96 226 / 0.7);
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
  --trwc-red-line: rgb(240 68 56 / 0.34);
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
  --trwc-focus: rgb(77 141 255 / 0.8);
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
  --trwc-now-dot: rgb(79 176 254);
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
  --trwc-red-line: rgb(255 107 95 / 0.4);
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
.trwc :focus-visible { outline: 2px solid var(--trwc-focus); outline-offset: -2px; }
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
  transition: opacity 420ms;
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
.trwc-tick-leave-active { position: absolute; transition: none; }
.trwc-now {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 2;
  width: 1px;
  background: var(--trwc-now);
}
.trwc-now::before {
  content: '';
  position: absolute;
  top: 27.5px;
  left: -2px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--trwc-now-dot, var(--trwc-accent));
  box-shadow: 0 0 0 3px var(--trwc-bg);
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
/* Rows of a finished run close under the new one, unfolded */
.trwc-row[data-stale] { order: 1; }
.trwc-row[data-stale] .trwc-chev > span { transform: none; transition: none; }
.trwc-row[data-stale] .trwc-count { display: none; }
.trwc-row[data-stale] .trwc-bar { opacity: 1; }
.trwc-row[data-stale] .trwc-mark, .trwc-row[data-stale] .trwc-slowest { display: none; }
.trwc-row[data-stale] .trwc-chip:not([data-out]) { transform: translateX(calc(-100% - 2px)); background: transparent; }
.trwc-row[data-stale] .trwc-bar[data-kind='tool']:not([data-status='failed']) ~ .trwc-chip > span { color: var(--trwc-tool-mark); }
.trwc-row-leave-to { height: 0; opacity: 0; }
.trwc-guides { background: repeating-linear-gradient(90deg, transparent 0 7.75px, var(--trwc-guide) 7.75px 8.25px, transparent 8.25px 14px); }
.trwc-chev {
  --icon-stroke: 1.8;
  display: grid;
  place-items: center;
  width: 16px;
  height: 20px;
  flex-shrink: 0;
  border-radius: 4px;
  color: var(--trwc-muted);
  transition: background-color 140ms, color 140ms;
}
.trwc-chev:has(span) { cursor: pointer; }
.trwc-chev:has(span):hover { background: var(--trwc-hover); color: var(--trwc-text); }
.trwc-chev span { transition: transform 240ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.trwc-chev[data-folded] span { transform: rotate(-90deg); }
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
  transition: box-shadow 160ms, background-color 240ms, opacity 240ms;
  animation: trwc-grow 560ms cubic-bezier(0.32, 0.72, 0.24, 1);
  --bg: var(--trwc-agent-bg);
  --edge: var(--trwc-agent-edge);
  --mark: var(--trwc-agent-mark);
  background: var(--bg);
  box-shadow: inset 0 0 0 0.5px var(--edge);
}
.trwc-bar[data-kind='llm'] { --bg: var(--trwc-llm-bg); --edge: var(--trwc-llm-edge); --mark: var(--trwc-llm-mark); }
.trwc-bar[data-kind='tool'] { --bg: var(--trwc-tool-bg); --edge: var(--trwc-tool-edge); --mark: var(--trwc-tool-mark); }
.trwc-bar[data-folded] { opacity: 0.75; }
.trwc-bar[data-status='failed'] { background: var(--trwc-red-bg); box-shadow: inset 0 0 0 0.5px var(--trwc-red-line); }
/* A dark band sweeps along a running bar while its leading edge glows */
.trwc-bar[data-status='running']::before {
  content: '';
  position: absolute;
  inset: 0;
  opacity: 0.7;
  background: linear-gradient(90deg, transparent, var(--trwc-bg), transparent) calc(0% - 60px) 0 / 60px 100% no-repeat;
  animation: trwc-sweep 1.5s linear infinite;
}
.trwc-bar[data-status='running']::after {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 28px;
  background: linear-gradient(90deg, transparent, var(--edge));
  animation: trwc-glow 1.1s ease-in-out infinite alternate;
}
.trwc-mark {
  position: absolute;
  top: 12.5px;
  height: 5px;
  border-radius: 1.5px;
  pointer-events: none;
  opacity: 0;
  transform: scaleY(0.2);
  transition: opacity 200ms, transform 200ms cubic-bezier(0.32, 0.72, 0.24, 1);
  background: var(--trwc-tool-mark);
}
.trwc-mark[data-kind='llm'] { background: var(--trwc-llm-mark); }
.trwc-mark[data-kind='failed'] { background: var(--trwc-red-edge); }
.trwc-mark[data-on] { opacity: 0.9; transform: none; transition-delay: 140ms; }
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
}
.trwc-row:hover .trwc-chip, .trwc-row[data-open] .trwc-chip { background: transparent; }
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
.trwc-dialog-enter-active { transition: opacity 160ms, transform 160ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.trwc-dialog-leave-active { transition: opacity 120ms, transform 120ms ease-in; }
.trwc-dialog-enter-from, .trwc-dialog-leave-to { opacity: 0; transform: translateY(-3px) scale(0.97); }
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
@keyframes trwc-sweep { to { background-position: calc(100% + 60px) 0; } }
@keyframes trwc-glow { from { opacity: 0.45; } to { opacity: 1; } }

/* Also tablet widths, where the chips after each bar no longer fit the lane */
@container (max-width: 640px) {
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
  .trwc, .trwc *, .trwc *::before, .trwc *::after { transition: none !important; animation: none !important; }
}
</style>

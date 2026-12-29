<script lang="ts">
import type { ShellGroup, ShellNavItem } from '../app-shell/shell'

const NAV: ShellNavItem[] = [
  { label: 'Orchestrations', icon: 'i-hugeicons-hierarchy' },
  { label: 'Runs', icon: 'i-hugeicons-play-circle', count: 3 },
  { label: 'Agents', icon: 'i-hugeicons-user-multiple' },
  { label: 'Traces', icon: 'i-hugeicons-analytics-01' },
  { label: 'Tools', icon: 'i-hugeicons-tools' },
]
const GROUPS: ShellGroup[] = [{
  label: 'Workspace',
  items: [
    { label: 'Knowledge', icon: 'i-hugeicons-book-open-01' },
    { label: 'Settings', icon: 'i-hugeicons-settings-01' },
  ],
}]
const RUN_MIN = 160
const RUN_HEAD = 44
const STEP_GAP = 5000
const FIRST_STEP = 5000
const TICK = 1000
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import AppShell from '../app-shell/AppShell.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Button from '../../buttons/button/Button.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import ToolChart, { type AgentState, type CardState, type ChartCard } from './ToolChart.vue'
import CallsTable from './CallsTable.vue'
import DetailPanel from './DetailPanel.vue'
import ConnectPicker from './ConnectPicker.vue'
import PathMenu, { type PathMenuItem } from './PathMenu.vue'
import ToolLogo from './ToolLogo.vue'
import {
  RANGES, SAMPLE_AGENT, SAMPLE_AVAILABLE, SAMPLE_FIRST_DONE, SAMPLE_NOW, SAMPLE_OTHER_AGENTS, SAMPLE_STEPS, SAMPLE_TOOLS,
  fmtMs, fmtTokens, rangeStart, sampleCalls,
  type AvailableTool, type CallRange, type ToolCall, type ToolCallsAgent, type ToolCallsSelection, type ToolCallsTool, type ToolMode,
} from './tool-calls'

const props = withDefaults(defineProps<{
  /** The workspace in the sidebar */
  workspace?: string
  agent?: ToolCallsAgent
  tools?: ToolCallsTool[]
  /** Every call, in any order; left out, the sample is used and keeps coming */
  calls?: ToolCall[]
  /** Tools that can be connected, for the picker */
  available?: AvailableTool[]
  /** Other agents in the agent menu */
  otherAgents?: { id: string, name: string, note?: string }[]
  /** What now is when the screen opens (ms) */
  now?: number
  /** The clock runs on; with the sample the agent keeps making calls */
  live?: boolean
  defaultRange?: CallRange
  loading?: boolean
  /** An agent without tools */
  empty?: boolean
  /** Open item of the sidebar */
  active?: string
}>(), { live: true, defaultRange: 'today', active: 'Agents' })

const emit = defineEmits<{
  navigate: [label: string]
  select: [selection: ToolCallsSelection | null]
  resolve: [call: ToolCall, answer: 'approve' | 'reject']
  modeChange: [tool: ToolCallsTool, mode: ToolMode]
  disconnect: [tool: ToolCallsTool]
  addTool: [tool?: AvailableTool]
  pause: [paused: boolean]
  retry: [call: ToolCall]
  switchAgent: [id: string]
}>()

const current = ref(props.active)
watch(() => props.active, v => (current.value = v))
const agent = computed(() => props.agent ?? SAMPLE_AGENT)
const sample = computed(() => !props.calls)

/* ---------- Clock and calls ---------- */

const start = props.now ?? SAMPLE_NOW
const now = ref(start)
const own = shallowRef<ToolCall[]>(sampleCalls(props.live))
const list = computed(() => (props.empty ? [] : props.calls ?? own.value))
const paused = ref(false)
const announce = ref('')

function patch(id: string, change: Partial<ToolCall>) {
  own.value = own.value.map(c => (c.id === id ? { ...c, ...change } : c))
}
function add(call: ToolCall) {
  own.value = [call, ...own.value]
  announce.value = `${toolById.value[call.tool]?.name ?? call.tool}: ${call.status === 'waiting' ? 'needs you' : 'called'}`
}

const timers = new Set<ReturnType<typeof setTimeout>>()
function later(ms: number, fn: () => void) {
  const t = setTimeout(() => {
    timers.delete(t)
    fn()
  }, ms)
  timers.add(t)
}
/** Starts a call now and finishes it after its time */
function run(step: Omit<ToolCall, 'id' | 'at' | 'run'>, id: string) {
  const mode = modeOf(step.tool)
  if (mode === 'off' || !toolById.value[step.tool]) return
  if (mode === 'ask') {
    add({ ...step, id, at: now.value, status: 'waiting', ms: undefined, output: undefined, tokens: undefined, run: 'run_8f3a2c' })
    return
  }
  add({ ...step, id, at: now.value, status: 'running', ms: undefined, output: undefined, tokens: undefined, run: 'run_8f3a2c' })
  later(step.ms ?? 1000, () => patch(id, { status: step.status, ms: step.ms, output: step.output, error: step.error, tokens: step.tokens }))
}

let clock: ReturnType<typeof setInterval> | undefined
let steps: ReturnType<typeof setInterval> | undefined
let stepIndex = 0
const screen = ref<HTMLElement>()
const onScreen = useOnScreen(screen)
let made = 0
onMounted(() => {
  if (!props.live) return
  const t0 = performance.now()
  clock = setInterval(() => {
    if (onScreen.value) now.value = start + (performance.now() - t0)
  }, TICK)
  if (!sample.value || props.empty) return
  const first = own.value.find(c => c.id === 'c15')
  if (first?.status === 'running') later(Math.max(300, SAMPLE_FIRST_DONE.ms - (now.value - first.at)), () => patch('c15', { status: 'done', ...SAMPLE_FIRST_DONE }))
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const next = () => {
    if (paused.value || !onScreen.value) return
    run(SAMPLE_STEPS[stepIndex++ % SAMPLE_STEPS.length]!, `live${made++}`)
  }
  later(FIRST_STEP, () => {
    next()
    steps = setInterval(next, STEP_GAP)
  })
})
onBeforeUnmount(() => {
  clearInterval(clock)
  clearInterval(steps)
  timers.forEach(clearTimeout)
})

/* ---------- Tools, access and range ---------- */

const modes = ref<Record<string, ToolMode>>({})
const removed = ref<string[]>([])
const added = ref<ToolCallsTool[]>([])
const toolList = computed(() => (props.empty ? [] : [...(props.tools ?? SAMPLE_TOOLS), ...added.value].filter(t => !removed.value.includes(t.id))))
const toolById = computed(() => Object.fromEntries([...(props.tools ?? SAMPLE_TOOLS), ...added.value].map(t => [t.id, t])))
const modeOf = (id: string): ToolMode => modes.value[id] ?? toolById.value[id]?.mode ?? 'auto'
const availableList = computed(() => [...(props.available ?? SAMPLE_AVAILABLE)].filter(t => !toolList.value.some(x => x.id === t.id)))

const range = ref<CallRange>(props.defaultRange)
const rangeInfo = computed(() => RANGES.find(r => r.value === range.value)!)
const inRange = computed(() => {
  const from = rangeStart(range.value, now.value)
  return list.value.filter(c => c.at >= from).sort((a, b) => b.at - a.at)
})

const cards = computed<ChartCard[]>(() => toolList.value.map((tool) => {
  const mine = inRange.value.filter(c => c.tool === tool.id)
  const timed = mine.filter(c => c.ms !== undefined && c.status !== 'running')
  const mode = modeOf(tool.id)
  const last = mine.find(c => c.status !== 'running' && c.status !== 'waiting')
  const state: CardState = mine.some(c => c.status === 'running') ? 'running'
    : mine.some(c => c.status === 'waiting') ? 'waiting'
      : mode === 'off' ? 'off'
        : last?.status === 'failed' ? 'failed' : 'idle'
  return { tool, mode, state, calls: mine.length, avg: timed.length ? timed.reduce((s, c) => s + c.ms!, 0) / timed.length : undefined }
}))
const agentState = computed<AgentState>(() => {
  if (paused.value) return 'paused'
  if (inRange.value.some(c => c.status === 'waiting')) return 'waiting'
  if (inRange.value.some(c => c.status === 'running')) return 'running'
  return 'idle'
})

const summary = computed(() => {
  const l = inRange.value
  const failed = l.filter(c => c.status === 'failed').length
  const done = l.filter(c => c.status === 'done').length
  const timed = l.filter(c => c.ms !== undefined && c.status !== 'running')
  return {
    calls: l.length,
    done,
    failed,
    succeeded: l.length ? Math.round(((l.length - failed) / l.length) * 100) : 0,
    avg: timed.length ? fmtMs(timed.reduce((s, c) => s + c.ms!, 0) / timed.length) : '–',
    tokens: fmtTokens(l.reduce((s, c) => s + (c.status === 'running' ? 0 : c.tokens ?? 0), 0)),
  }
})

/* ---------- Selection ---------- */

const selection = ref<ToolCallsSelection | null>(null)
let back: HTMLElement | null = null
function open(sel: ToolCallsSelection) {
  if (!selection.value) back = document.activeElement as HTMLElement | null
  const same = selection.value?.kind === sel.kind && selection.value.id === sel.id
  selection.value = same ? null : sel
  emit('select', selection.value)
  if (same) back?.focus()
}
function close() {
  if (!selection.value) return
  selection.value = null
  emit('select', null)
  nextTick(() => back?.focus())
}
watch(() => selection.value?.kind === 'call' && !list.value.some(c => c.id === selection.value!.id), gone => gone && close())
const focusTool = computed(() => {
  const s = selection.value
  if (s?.kind === 'tool') return s.id
  if (s?.kind === 'call') return list.value.find(c => c.id === s.id)?.tool ?? null
  return null
})
const chartSelected = computed(() => (selection.value?.kind === 'agent' ? '@agent' : focusTool.value))

/* ---------- Table ---------- */

const tab = ref<'calls' | 'failed'>('calls')

// The tab fill slides to the picked tab once it is measured
const tablist = useTemplateRef<HTMLElement>('tablist')
// The picker dims the whole shell, sidebar included
const shell = useTemplateRef<{ $el: HTMLElement }>('shell')
const fill = ref<{ x: number, w: number } | null>(null)
function measureFill() {
  const b = tablist.value?.querySelector<HTMLElement>(`[data-tab="${tab.value}"]`)
  if (b) fill.value = { x: b.offsetLeft, w: b.offsetWidth }
}
let fillRo: ResizeObserver | undefined
watch(tablist, (el) => {
  fillRo?.disconnect()
  if (!el) return
  fillRo = new ResizeObserver(measureFill)
  fillRo.observe(el)
  measureFill()
}, { flush: 'post' })
watch(tab, () => nextTick(measureFill))
onBeforeUnmount(() => fillRo?.disconnect())
const filterTool = computed(() => (selection.value?.kind === 'tool' ? selection.value.id : null))
const rows = computed(() => inRange.value.filter(c => (tab.value === 'failed' ? c.status === 'failed' : true) && (!filterTool.value || c.tool === filterTool.value)))
function tabKey(e: KeyboardEvent) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  e.preventDefault()
  tab.value = tab.value === 'calls' ? 'failed' : 'calls'
  nextTick(() => (e.currentTarget as HTMLElement)?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus())
}

const runH = ref(320)
const folded = ref(false)
// The calls drawer starts at 240px on a chart area of 640px or less, 320px otherwise, until it is dragged
const area = useTemplateRef<HTMLElement>('area')
const runDefault = ref(320)
let runTouched = false
let areaRo: ResizeObserver | undefined
onMounted(() => {
  areaRo = new ResizeObserver(([e]) => {
    if (!e) return
    runDefault.value = e.contentRect.width <= 640 ? 240 : 320
    if (!runTouched) runH.value = runDefault.value
  })
  if (area.value) areaRo.observe(area.value)
})
onBeforeUnmount(() => areaRo?.disconnect())
const maxRun = () => Math.max(RUN_MIN, Math.floor((screen.value?.clientHeight ?? 830) / 2))
function grip(e: PointerEvent) {
  const y0 = e.clientY
  const h0 = runH.value
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  // The docs stage scales the screen; read the scale off the root
  const scale = (screen.value?.getBoundingClientRect().height ?? 1) / (screen.value?.offsetHeight || 1) || 1
  runTouched = true
  const move = (ev: PointerEvent) => (runH.value = Math.min(maxRun(), Math.max(RUN_MIN, h0 - (ev.clientY - y0) / scale)))
  const up = () => {
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
  }
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  folded.value = false
}
function gripKey(e: KeyboardEvent) {
  const step = e.shiftKey ? 64 : 16
  const map: Record<string, number> = { ArrowUp: step, ArrowDown: -step }
  if (e.key === 'Home' || e.key === 'End' || map[e.key]) runTouched = true
  if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault()
    runH.value = e.key === 'Home' ? maxRun() : RUN_MIN
  }
  else if (map[e.key]) {
    e.preventDefault()
    runH.value = Math.min(maxRun(), Math.max(RUN_MIN, runH.value + map[e.key]!))
  }
}
const tableWrap = ref<HTMLElement>()
function showCalls() {
  folded.value = false
  tab.value = 'calls'
  nextTick(() => tableWrap.value?.querySelector<HTMLElement>('tbody tr[tabindex="0"]')?.focus())
}

/* ---------- Actions ---------- */

function resolve(call: ToolCall, answer: 'approve' | 'reject') {
  emit('resolve', call, answer)
  if (!sample.value) return
  if (answer === 'reject') {
    patch(call.id, { status: 'rejected' })
    return
  }
  const ms = 1100
  patch(call.id, { status: 'running', at: now.value })
  later(ms, () => patch(call.id, { status: 'done', ms, tokens: 90, output: typeof call.input.channel === 'string' ? `Posted to ${call.input.channel}` : 'Done' }))
}
function setMode(tool: ToolCallsTool, mode: ToolMode) {
  modes.value = { ...modes.value, [tool.id]: mode }
  emit('modeChange', tool, mode)
}
function disconnect(tool: ToolCallsTool) {
  removed.value = [...removed.value, tool.id]
  added.value = added.value.filter(t => t.id !== tool.id)
  emit('disconnect', tool)
  close()
}
function retry(call: ToolCall) {
  emit('retry', call)
  if (!sample.value) return
  const id = `retry${made++}`
  run({ tool: call.tool, ms: call.ms && call.ms < 5000 ? call.ms : 1400, status: 'done', input: call.input, output: 'Worked on the second try', tokens: 320 }, id)
  open({ kind: 'call', id })
}
function togglePause() {
  paused.value = !paused.value
  emit('pause', paused.value)
}

const picker = ref(false)
let pickerBack: HTMLElement | null = null
function openPicker() {
  pickerBack = document.activeElement as HTMLElement | null
  picker.value = true
  emit('addTool')
}
function closePicker() {
  picker.value = false
  nextTick(() => pickerBack?.focus())
}
function connect(t: AvailableTool) {
  emit('addTool', t)
  const tool: ToolCallsTool = { id: t.id, name: t.name, fn: t.id, logo: t.logo, color: t.color, icon: t.icon, source: t.source, description: t.description, mode: 'ask' }
  removed.value = removed.value.filter(id => id !== t.id)
  added.value = [...added.value.filter(x => x.id !== t.id), tool]
  picker.value = false
  open({ kind: 'tool', id: t.id })
}
function pickerOpen(id: string) {
  picker.value = false
  open({ kind: 'tool', id })
}

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.defaultPrevented || !(picker.value || selection.value)) return
  // Keep the Escape from reaching the page around the screen
  e.stopPropagation()
  if (picker.value) closePicker()
  else close()
}

/* ---------- Path menus ---------- */

const agentItems = computed<PathMenuItem[]>(() => [
  { id: agent.value.id, label: agent.value.name, sub: agentState.value === 'idle' ? `${toolList.value.length} tools · idle` : agentState.value === 'paused' ? 'Paused' : 'Working now', icon: 'i-hugeicons-user-group', checked: true },
  ...(props.otherAgents ?? SAMPLE_OTHER_AGENTS).map(a => ({ id: a.id, label: a.name, sub: a.note, icon: 'i-hugeicons-user-group', checked: false })),
  { id: '@settings', label: 'Agent settings', icon: 'i-hugeicons-settings-01', divided: true },
])
const rangeItems = computed<PathMenuItem[]>(() => RANGES.map(r => ({ id: r.value, label: r.label, icon: 'i-hugeicons-calendar-03', checked: r.value === range.value })))
function pickAgent(id: string) {
  if (id === '@settings') emit('navigate', 'Agent settings')
  else if (id !== agent.value.id) emit('switchAgent', id)
}
const ready = computed(() => !props.loading && !props.empty)
</script>

<template>
  <AppShell
    ref="shell"
    :active="current"
    :workspace="workspace"
    :nav="NAV"
    :groups="GROUPS"
    :side-cards="false"
    @navigate="current = $event; emit('navigate', $event)"
  >
    <div ref="screen" class="atc relative flex h-full min-h-0" @keydown="onKey">
      <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

      <div class="atc-content flex min-h-0 min-w-0 flex-1 flex-col" :data-panel="selection && ready ? '' : undefined">
        <!-- Chart -->
        <div ref="area" class="atc-area relative flex min-h-0 flex-1 flex-col overflow-auto">
          <div class="atc-top flex h-[38px] shrink-0 items-center justify-between gap-2 px-2.5 pt-2.5">
            <nav class="flex h-7 items-center rounded-md bg-(--as-chip) text-[13px]" aria-label="Agent and time range">
              <PathMenu :items="agentItems" label="Agent" :text="agent.name" :width="236" class="atc-path-agent" @select="pickAgent">
                <span v-if="live && ready" class="atc-env">Live</span>
              </PathMenu>
              <i class="atc-path-agent px-0.5 text-(--as-faint) not-italic" aria-hidden="true">/</i>
              <PathMenu :items="rangeItems" label="Time range" :text="rangeInfo.label" @select="range = $event as CallRange" />
            </nav>
            <div class="flex gap-2" role="group" aria-label="Agent controls">
              <button type="button" class="atc-tbtn" aria-label="Connect tool" @click="openPicker">
                <UIcon name="i-hugeicons-plus-sign" class="size-3.5 text-(--as-muted)" /> <span class="atc-tbtn__label">Connect tool</span>
              </button>
              <button type="button" class="atc-tbtn" :aria-label="paused ? 'Resume agent' : 'Pause agent'" :aria-pressed="paused" @click="togglePause">
                <UIcon :name="paused ? 'i-hugeicons-play' : 'i-hugeicons-pause'" class="size-3.5 text-(--as-muted)" /> <span class="atc-tbtn__label">{{ paused ? 'Resume agent' : 'Pause agent' }}</span>
              </button>
            </div>
          </div>
          <section class="atc-chart grid min-h-[300px] flex-1 place-items-center px-6 pt-5 pb-7" :aria-label="`${agent.name} and its tools`">
            <ToolChart
              :agent="agent"
              :agent-state="empty ? 'idle' : agentState"
              :cards="cards"
              :total="summary.calls"
              :range-label="rangeInfo.short"
              :selected="chartSelected"
              :focus-tool="focusTool"
              :loading="loading"
              :empty="empty"
              @open="(kind, id) => open({ kind, id })"
              @connect="openPicker"
            />
          </section>
        </div>

        <!-- Tool calls -->
        <section class="atc-run relative flex shrink-0 flex-col" :style="{ height: `${folded ? RUN_HEAD : runH}px` }" aria-label="Tool calls">
          <div
            class="atc-grip absolute inset-x-0 -top-[3px] z-10 h-1.5"
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize tool calls"
            :aria-valuenow="Math.round(folded ? RUN_HEAD : runH)"
            :aria-valuemin="RUN_MIN"
            :aria-valuemax="maxRun()"
            tabindex="0"
            @pointerdown="grip"
            @keydown="gripKey"
            @dblclick="runH = runDefault; runTouched = false"
          />
          <header class="atc-run__head flex h-11 shrink-0 items-center gap-2 pr-2 pl-2.5">
            <div ref="tablist" class="relative flex gap-0.5" role="tablist" aria-label="Tool calls" @keydown="tabKey">
              <span v-if="fill" class="atc-tabfill absolute top-0 left-0 h-7 rounded-md" :style="{ transform: `translateX(${fill.x}px)`, width: `${fill.w}px` }" aria-hidden="true" />
              <button
                type="button"
                role="tab"
                class="atc-tab"
                data-tab="calls"
                :data-filled="fill ? '' : undefined"
                :aria-selected="tab === 'calls'"
                :tabindex="tab === 'calls' ? 0 : -1"
                aria-label="Tool calls"
                @click="tab = 'calls'; folded = false"
              >
                <UIcon name="i-hugeicons-tools" class="size-3.5" /> <span class="atc-tab__label">Tool calls</span>
              </button>
              <button
                type="button"
                role="tab"
                class="atc-tab"
                data-tab="failed"
                :data-filled="fill ? '' : undefined"
                :aria-selected="tab === 'failed'"
                :aria-label="ready ? `Failed, ${summary.failed}` : 'Failed'"
                :tabindex="tab === 'failed' ? 0 : -1"
                @click="tab = 'failed'; folded = false"
              >
                <UIcon name="i-hugeicons-alert-02" class="size-3.5" /> <span class="atc-tab__label">Failed</span>
                <span v-if="ready && summary.failed" class="atc-tab__count">{{ summary.failed }}</span>
              </button>
            </div>
            <span v-if="filterTool && toolById[filterTool]" class="atc-filter flex h-6 items-center gap-1.5 rounded-md pr-1 pl-1.5 text-xs font-medium text-(--as-ink)">
              <ToolLogo :logo="toolById[filterTool]!.logo" :color="toolById[filterTool]!.color" :icon="toolById[filterTool]!.icon" :size="12" />
              {{ toolById[filterTool]!.name }}
              <button type="button" class="grid size-4 place-items-center rounded text-(--as-muted) hover:text-(--as-ink)" :aria-label="`Show calls to every tool`" @click="close">
                <UIcon name="i-hugeicons-cancel-01" class="size-3" />
              </button>
            </span>
            <dl v-if="ready" class="atc-sum m-0 mr-1 ml-auto flex items-center gap-4 text-xs text-(--as-muted) tabular-nums" :aria-label="`Tool calls ${rangeInfo.short}`">
              <div :title="`${summary.calls} calls ${rangeInfo.short}`">
                <dt class="sr-only">
                  Calls
                </dt>
                <dd class="m-0 flex items-center gap-1.5">
                  <UIcon name="i-hugeicons-tools" class="size-[13px] text-(--as-faint)" />{{ summary.calls }}
                </dd>
              </div>
              <div :title="`${summary.done} done, ${summary.failed} failed`">
                <dt class="sr-only">
                  Succeeded
                </dt>
                <dd class="m-0 flex items-center gap-1.5">
                  <UIcon name="i-hugeicons-checkmark-circle-02" class="size-[13px] text-(--as-faint)" />{{ summary.succeeded }}%
                </dd>
              </div>
              <div class="atc-sum__time" title="Average time of a call">
                <dt class="sr-only">
                  Average time
                </dt>
                <dd class="m-0 flex items-center gap-1.5">
                  <UIcon name="i-hugeicons-clock-01" class="atc-sum__icon size-[13px] text-(--as-faint)" />{{ summary.avg }}
                </dd>
              </div>
              <div class="atc-sum__tokens" title="Tokens the results added to the agent's context">
                <dt class="sr-only">
                  Tokens
                </dt>
                <dd class="m-0 flex items-center gap-1.5">
                  <span class="font-medium text-(--as-ink)">{{ summary.tokens }}</span> tokens
                </dd>
              </div>
            </dl>
            <div v-else-if="loading" class="mr-1 ml-auto flex items-center gap-4" aria-hidden="true">
              <Skeleton v-for="w in [28, 22, 26, 30]" :key="w" :width="w" :height="6" />
            </div>
            <span v-else class="ml-auto" />
            <button type="button" class="as-icon-btn" :aria-label="folded ? 'Unfold tool calls' : 'Fold tool calls'" :aria-expanded="!folded" @click="folded = !folded">
              <UIcon name="i-hugeicons-arrow-down-01" class="size-[15px] transition-[rotate]" :class="folded && 'rotate-180'" />
            </button>
          </header>
          <div v-show="!folded" ref="tableWrap" class="flex min-h-0 flex-1 flex-col" role="tabpanel" :aria-label="tab === 'calls' ? 'Tool calls' : 'Failed'">
            <CallsTable
              v-if="!empty"
              :calls="rows"
              :tools="toolById"
              :now="now"
              :selected="selection?.kind === 'call' ? selection.id : null"
              :loading="loading"
              @open="id => open({ kind: 'call', id })"
            >
              <template #empty>
                <EmptyState
                  v-if="filterTool"
                  bare
                  icon="i-hugeicons-tools"
                  title="No calls"
                  :text="`The agent made no call to ${toolById[filterTool]?.name} ${rangeInfo.short}${tab === 'failed' ? ' that failed' : ''}.`"
                />
                <EmptyState v-else-if="tab === 'failed'" bare icon="i-hugeicons-checkmark-circle-02" title="Nothing failed" :text="`Every call ${rangeInfo.short} went through.`" />
                <EmptyState v-else bare icon="i-hugeicons-tools" title="No calls" :text="`The agent made no calls ${rangeInfo.short}.`" />
              </template>
            </CallsTable>
            <div v-else class="grid flex-1 place-items-center px-6 pb-6">
              <EmptyState bare icon="i-hugeicons-plug-01" title="No tool calls yet" text="Connect a tool – every call the agent makes shows up here with what went in and what came back." class="max-w-[360px]">
                <template #action>
                  <Button size="sm" variant="secondary" icon="i-hugeicons-plus-sign" @click="openPicker">
                    Connect tool
                  </Button>
                </template>
              </EmptyState>
            </div>
          </div>
        </section>
      </div>

      <!-- Panel -->
      <Transition name="atc-slide">
        <DetailPanel
          v-if="selection && ready"
          class="absolute top-[9px] right-[9px] bottom-[9px] z-[2] w-[390px]"
          :selection="selection"
          :agent="agent"
          :agent-state="agentState"
          :cards="cards"
          :calls="inRange"
          :now="now"
          :range-label="rangeInfo.short"
          @close="close"
          @open="open"
          @resolve="resolve"
          @mode="setMode"
          @disconnect="disconnect"
          @connect="openPicker"
          @retry="retry"
          @show-calls="showCalls"
        />
      </Transition>

      <Teleport v-if="picker" :to="shell?.$el" :disabled="!shell?.$el">
        <ConnectPicker
          :agent="agent"
          :connected="toolList"
          :available="availableList"
          @close="closePicker"
          @connect="connect"
          @open-tool="pickerOpen"
        />
      </Teleport>
    </div>
  </AppShell>
</template>

<style>
.atc-area {
  background-image: radial-gradient(circle at 1px 1px, rgba(0, 0, 0, 0.16) 1px, transparent 0);
  background-position: 10px 11px;
  background-size: 20px 20px;
}
:where(.dark, [data-theme='dark']) .atc-area { background-image: radial-gradient(circle at 1px 1px, rgba(255, 255, 255, 0.12) 1px, transparent 0); }
.atc-env {
  padding: 0 5px;
  border-radius: 4px;
  background: var(--as-chip);
  color: var(--as-muted);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.5px;
  line-height: 16px;
  text-transform: uppercase;
}
.atc-tbtn {
  display: flex;
  height: 28px;
  align-items: center;
  gap: 6px;
  padding: 0 8px;
  border-radius: 6px;
  background: var(--as-chip);
  color: var(--as-ink);
  font-size: 13px;
  font-weight: 500;
}
.atc-tbtn { transition: background-color 140ms ease; }
.atc-tbtn:hover { background: var(--as-chip-hover); }
.atc-tbtn:focus-visible { outline: 2px solid var(--as-focus); outline-offset: 1px; }
.atc-run { background: var(--as-main); box-shadow: inset 0 0.5px 0 var(--as-line-strong); }
.atc-run__head { box-shadow: inset 0 -0.5px 0 var(--as-line); }
.atc-grip { cursor: row-resize; outline: none; }
.atc-grip:hover,
.atc-grip:focus-visible { background: linear-gradient(transparent 2px, var(--as-focus) 2px, var(--as-focus) 4px, transparent 4px); }
.atc-tab {
  display: flex;
  height: 28px;
  align-items: center;
  gap: 6px;
  padding: 0 8px;
  border-radius: 6px;
  color: var(--as-muted);
  font-size: 13px;
}
.atc-tab { position: relative; transition: color 200ms ease; }
.atc-tab:hover { color: var(--as-ink); }
.atc-tab[aria-selected='true'] { background: var(--as-chip); color: var(--as-ink); }
.atc-tab[data-filled] { background: none; }
.atc-tabfill { background: var(--as-chip); transition: transform 380ms cubic-bezier(0.32, 0.72, 0, 1), width 380ms cubic-bezier(0.32, 0.72, 0, 1); }
.atc-tab:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; }
.atc-tab__count {
  min-width: 16px;
  padding: 0 4px;
  border-radius: 4px;
  background: rgba(235, 60, 30, 0.1);
  color: #dd4122;
  font-size: 11px;
  line-height: 16px;
  text-align: center;
}
:where(.dark, [data-theme='dark']) .atc-tab__count { background: rgba(255, 53, 35, 0.17); color: #ff8a7a; }
.atc-filter { background: var(--as-chip); }
/* The content makes room for the panel while the panel slides in */
.atc-content { transition: margin-right 300ms var(--as-ease); }
.atc-content[data-panel] { margin-right: 399px; }
.atc-slide-enter-active,
.atc-slide-leave-active { transition: opacity 260ms var(--as-ease), transform 260ms var(--as-ease); }
.atc-slide-enter-from,
.atc-slide-leave-to { opacity: 0; transform: translateX(8px); }
.atc-area, .atc-content { container-type: inline-size; }
.as-root[data-narrow] .atc-top { padding-left: 52px; }
.as-root[data-narrow] .atc-col-tokens { display: none; }
@container (max-width: 640px) {
  .atc-tab__label, .atc-sum__tokens, .atc-sum__icon { display: none; }
  .atc-sum { gap: 10px; }
  .atc-tbtn { width: 28px; padding: 0; justify-content: center; }
  .atc-tbtn__label { display: none; }
}
@container (max-width: 640px) {
  .atc-chart { padding: 12px 12px 16px; }
}
@container (max-width: 480px) {
  .atc-path-agent { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .atc-slide-enter-active,
  .atc-slide-leave-active,
  .atc-content,
  .atc-tabfill,
  .atc-tab { transition: none; }
}
</style>

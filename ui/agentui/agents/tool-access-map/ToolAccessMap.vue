<script lang="ts">
// Map geometry in px
const CARD_W = 130
const CARD_H = 46
const PITCH = 58
const AGENT_W = 200
const AGENT_H = 87
const PAD = 14
const RADIUS = 8
const NARROW = 540
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import {
  AGENT_STATUS, STATE_WORDS, formatClock, formatDuration, pretty, summarize, toolState,
  type AccessTool, type AgentTool, type MapAgent, type ToolCall, type ToolState,
} from './tool-access-map'

export interface ToolAccessMapProps {
  /** Pass them again whenever a call starts or comes back */
  agents: MapAgent[]
  /** Every tool of the run, in layout order – the first half on the left; defaults to the tools of all agents */
  tools?: AccessTool[]
  /** Controlled id of the agent on the map – v-model:agent */
  agent?: string
  defaultAgent?: string
  formatTime?: (ms: number) => string
  title?: string
}

const props = withDefaults(defineProps<ToolAccessMapProps>(), {
  tools: undefined,
  agent: undefined,
  defaultAgent: undefined,
  formatTime: formatClock,
  title: 'Tool access',
})
const emit = defineEmits<{
  'update:agent': [id: string]
  /** Replay was pressed – input is the call's own or the changed one */
  'replay': [call: ToolCall, input: unknown, tool: AccessTool, agent: MapAgent]
}>()
defineSlots<{
  'avatar'?: (p: { agent: MapAgent, size: number }) => unknown
  'tool-icon'?: (p: { tool: AccessTool }) => unknown
}>()

const uid = useId()

/* ---------- Agent ---------- */
const innerAgent = ref(props.defaultAgent ?? props.agents[0]?.id)
const agentId = computed(() => props.agent ?? innerAgent.value)
const current = computed(() => props.agents.find(a => a.id === agentId.value) ?? props.agents[0])
function pickAgent(id: string) {
  if (id === agentId.value) return
  innerAgent.value = id
  emit('update:agent', id)
}
const tabs = ref<HTMLElement[]>([])
function onTabKey(e: KeyboardEvent, i: number) {
  const n = props.agents.length
  let next = -1
  if (e.key === 'ArrowRight') next = (i + 1) % n
  else if (e.key === 'ArrowLeft') next = (i - 1 + n) % n
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = n - 1
  if (next < 0) return
  e.preventDefault()
  pickAgent(props.agents[next]!.id)
  tabs.value[next]?.focus()
}

/* ---------- Tools ---------- */
const allTools = computed<AccessTool[]>(() => {
  if (props.tools) return props.tools
  const seen = new Map<string, AccessTool>()
  props.agents.forEach(a => a.tools.forEach(t => seen.has(t.id) || seen.set(t.id, { id: t.id, name: t.id })))
  return [...seen.values()]
})
const access = (toolId: string) => current.value?.tools.find(t => t.id === toolId)

interface Placed { tool: AccessTool, own?: AgentTool, state: ToolState, calls: ToolCall[], side: 'left' | 'right', k: number, x: number, y: number }

/* ---------- Layout ---------- */
const panel = ref<HTMLElement>()
const width = ref(680)
let ro: ResizeObserver | undefined
onMounted(() => {
  if (!panel.value) return
  ro = new ResizeObserver(([e]) => { if (e) width.value = e.contentRect.width })
  ro.observe(panel.value)
})
onBeforeUnmount(() => ro?.disconnect())
const narrow = computed(() => width.value < NARROW)

const leftCount = computed(() => Math.ceil(allTools.value.length / 2))
const colHeight = (n: number) => Math.max(0, n * PITCH - (PITCH - CARD_H))
const mapH = computed(() => Math.max(colHeight(leftCount.value), colHeight(allTools.value.length - leftCount.value), AGENT_H) + PAD * 2)
const midY = computed(() => mapH.value / 2)
const agentX = computed(() => (width.value - AGENT_W) / 2)

const placed = computed<Placed[]>(() => allTools.value.map((tool, i) => {
  const left = i < leftCount.value
  const k = left ? i : i - leftCount.value
  const n = left ? leftCount.value : allTools.value.length - leftCount.value
  const own = access(tool.id)
  return {
    tool,
    own,
    state: toolState(own),
    calls: own?.calls ?? [],
    side: left ? 'left' : 'right',
    k,
    x: left ? 0 : width.value - CARD_W,
    y: midY.value - colHeight(n) / 2 + k * PITCH,
  }
}))

function linePath(p: Placed) {
  const cy = p.y + CARD_H / 2
  const dy = midY.value - cy
  const fromX = p.side === 'left' ? CARD_W : width.value - CARD_W
  const toX = p.side === 'left' ? agentX.value : agentX.value + AGENT_W
  if (Math.abs(dy) < 0.5) return `M${fromX} ${cy}H${toX}`
  const jx = (fromX + toX) / 2
  const sx = p.side === 'left' ? 1 : -1
  const sy = Math.sign(dy)
  const r = Math.min(RADIUS, Math.abs(dy) / 2)
  return `M${fromX} ${cy}H${jx - sx * r}Q${jx} ${cy} ${jx} ${cy + sy * r}V${midY.value - sy * r}Q${jx} ${midY.value} ${jx + sx * r} ${midY.value}H${toX}`
}

/* ---------- Bar on top ---------- */
const reach = computed(() => placed.value.filter(p => p.state !== 'none').length)
const callCount = computed(() => placed.value.reduce((n, p) => n + p.calls.length, 0))
const runningCount = computed(() => placed.value.reduce((n, p) => n + p.calls.filter(c => c.status === 'running').length, 0))
// The badge fades out on zero and keeps its last number meanwhile
const shownRunning = ref(1)
watch(runningCount, (n) => { if (n) shownRunning.value = n }, { immediate: true })

function lastLine(p: Placed) {
  if (p.state === 'none') return 'No access'
  if (p.state === 'idle') return 'Not used yet'
  const last = p.calls.at(-1)!
  return last.duration != null ? `Last call ${formatDuration(last.duration)}` : 'Used'
}
const toolLabel = (p: Placed) => p.state === 'none'
  ? `${p.tool.name}, no access`
  : `${p.tool.name}, ${STATE_WORDS[p.state]}, ${p.calls.length} ${p.calls.length === 1 ? 'call' : 'calls'} – open its calls`

/* ---------- Motion on agent switch ---------- */
const play = ref(0)
watch(agentId, () => { play.value++; closeCalls(false) })

/* ---------- Calls view ---------- */
const openTool = ref<string | null>(null)
const opened = computed(() => placed.value.find(p => p.tool.id === openTool.value) ?? null)
const selected = ref(0)
// Newest first, so a running call sits on top
const ordered = computed(() => (opened.value?.calls ?? []).slice().reverse())
const selectedCall = computed(() => ordered.value[selected.value] ?? null)
const toolButtons = ref<Record<string, HTMLButtonElement>>({})
const list = ref<HTMLElement>()
const editing = ref(false)
const draft = ref('')

function openCalls(p: Placed) {
  if (p.state === 'none') return
  openTool.value = p.tool.id
  selected.value = 0
  editing.value = false
  nextTick(() => list.value?.focus())
}
function closeCalls(refocus = true) {
  const id = openTool.value
  openTool.value = null
  editing.value = false
  if (refocus && id) nextTick(() => toolButtons.value[id]?.focus())
}
watch(() => opened.value?.calls.length, (n, o) => {
  // A replayed call arrives on top: follow it
  if (n != null && o != null && n > o) selected.value = 0
})

function onListKey(e: KeyboardEvent) {
  const n = opened.value?.calls.length ?? 0
  if (!n) return
  if (e.key === 'ArrowDown') selected.value = Math.min(n - 1, selected.value + 1)
  else if (e.key === 'ArrowUp') selected.value = Math.max(0, selected.value - 1)
  else if (e.key === 'Home') selected.value = 0
  else if (e.key === 'End') selected.value = n - 1
  else return
  e.preventDefault()
  editing.value = false
}
function onViewKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    if (editing.value) editing.value = false
    else closeCalls()
  }
}

const isObjectInput = computed(() => selectedCall.value != null && typeof selectedCall.value.input === 'object' && selectedCall.value.input !== null)
function startEdit() {
  if (!selectedCall.value) return
  draft.value = isObjectInput.value ? JSON.stringify(selectedCall.value.input, null, 2) : String(selectedCall.value.input ?? '')
  editing.value = true
}
const parsedDraft = computed<{ ok: boolean, value?: unknown }>(() => {
  if (!editing.value) return { ok: true, value: selectedCall.value?.input }
  if (!isObjectInput.value) return { ok: true, value: draft.value }
  try { return { ok: true, value: JSON.parse(draft.value) } }
  catch { return { ok: false } }
})
const canReplay = computed(() => !!selectedCall.value && selectedCall.value.status !== 'running' && parsedDraft.value.ok)
function replay() {
  const c = selectedCall.value
  const p = opened.value
  if (!c || !p || !current.value || !canReplay.value) return
  emit('replay', c, parsedDraft.value.value, p.tool, current.value)
  editing.value = false
}
function onDraftKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    replay()
  }
}
</script>

<template>
  <div class="ui-tamc @container w-full min-w-0">
    <header class="tamc-bar">
      <svg class="tamc-glyph" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M2.8 8h10.4M8 3v10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity="0.45" />
        <rect x="5.2" y="5.2" width="5.6" height="5.6" rx="1.4" fill="currentColor" />
        <circle cx="2.2" cy="8" r="1.4" fill="currentColor" />
        <circle cx="13.8" cy="8" r="1.4" fill="currentColor" />
      </svg>
      <h3 class="tamc-title">
        {{ title }}
      </h3>
      <span class="tamc-counts" aria-live="polite">
        <span class="tamc-badge tamc-live" data-tone="running" :data-off="!runningCount || undefined" :aria-hidden="!runningCount || undefined"><svg class="tamc-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="3" stroke-opacity="0.25" /><path d="M12 3.5A8.5 8.5 0 0 1 20.5 12" stroke="currentColor" stroke-width="3" stroke-linecap="round" /></svg><span>{{ shownRunning }}</span><span>running</span></span>
        <span class="flex">
          <span class="tamc-count" style="min-width: 68px">{{ reach }}/{{ allTools.length }} tools</span>
          <span class="tamc-count" style="min-width: 66px"><span aria-hidden="true">· </span>{{ callCount }} {{ callCount === 1 ? 'call' : 'calls' }}</span>
        </span>
      </span>
    </header>

    <div role="tablist" aria-label="Agents" class="tamc-tabs">
      <button
        v-for="(a, i) in agents"
        :id="`${uid}-tab-${a.id}`"
        :key="a.id"
        :ref="(el) => { if (el) tabs[i] = el as HTMLElement }"
        type="button"
        role="tab"
        class="tamc-tab"
        :aria-selected="a.id === current?.id"
        :aria-controls="`${uid}-panel`"
        :tabindex="a.id === current?.id ? 0 : -1"
        @click="pickAgent(a.id)"
        @keydown="onTabKey($event, i)"
      >
        <span class="tamc-tile tamc-tile-18" aria-hidden="true">
          <slot name="avatar" :agent="a" :size="11"><UIcon v-if="a.avatar" :name="a.avatar" class="size-[11px]" /></slot>
        </span>
        {{ a.name }}
      </button>
    </div>

    <div
      v-if="current"
      :id="`${uid}-panel`"
      ref="panel"
      role="tabpanel"
      class="tamc-panel"
      :aria-labelledby="`${uid}-tab-${current.id}`"
      :aria-label="`Tools of ${current.name}`"
    >
      <!-- The map -->
      <div class="tamc-map" :data-narrow="narrow || undefined" :data-hidden="opened ? '' : undefined" :inert="!!opened" :style="narrow ? undefined : { height: `${mapH}px` }">
        <svg v-if="!narrow" class="tamc-lines" :width="width" :height="mapH" aria-hidden="true">
          <g :key="play">
            <path v-for="p in placed" :key="`off-${p.tool.id}`" :d="linePath(p)" pathLength="1" class="tamc-off" />
            <template v-for="p in placed" :key="`on-${p.tool.id}`">
              <path v-if="p.state !== 'none'" :d="linePath(p)" pathLength="1" class="tamc-on" :style="{ animationDelay: `${p.k * 45}ms` }" />
              <g v-if="p.state === 'running'" class="tamc-glint">
                <path :d="linePath(p)" pathLength="1" style="stroke-dasharray: 0.28 2; opacity: 0.25" />
                <path :d="linePath(p)" pathLength="1" style="stroke-dasharray: 0.16 2; opacity: 0.5" />
                <path :d="linePath(p)" pathLength="1" style="stroke-dasharray: 0.07 2" />
              </g>
            </template>
            <circle class="tamc-port" :data-on="placed.some(p => p.side === 'left' && p.state !== 'none') || undefined" :cx="agentX" :cy="midY" r="3" />
            <circle class="tamc-port" :data-on="placed.some(p => p.side === 'right' && p.state !== 'none') || undefined" :cx="agentX + AGENT_W" :cy="midY" r="3" />
          </g>
        </svg>

        <div :key="play" class="tamc-agent" :style="narrow ? undefined : { left: `${agentX}px`, top: `${midY}px` }">
          <div class="tamc-agent-in">
            <div class="tamc-agent-head">
              <span class="tamc-tile tamc-tile-22" aria-hidden="true">
                <slot name="avatar" :agent="current" :size="13"><UIcon v-if="current.avatar" :name="current.avatar" class="size-[13px]" /></slot>
              </span>
              <span class="tamc-agent-names">
                <span class="tamc-agent-name">{{ current.name }}</span>
                <span v-if="current.model" class="tamc-agent-model">{{ current.model }}</span>
              </span>
              <span class="tamc-badge tamc-agent-badge" :data-tone="current.status">
                <template v-if="current.status === 'running'"><svg class="tamc-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="3" stroke-opacity="0.25" /><path d="M12 3.5A8.5 8.5 0 0 1 20.5 12" stroke="currentColor" stroke-width="3" stroke-linecap="round" /></svg></template>{{ AGENT_STATUS[current.status] }}
              </span>
            </div>
            <p v-if="current.task" class="tamc-task">
              {{ current.task }}
            </p>
          </div>
        </div>

        <div class="tamc-tools">
          <button
            v-for="p in placed"
            :key="p.tool.id"
            :ref="(el) => { if (el) toolButtons[p.tool.id] = el as HTMLButtonElement }"
            type="button"
            class="tamc-tool"
            :data-state="p.state"
            :aria-label="toolLabel(p)"
            :aria-disabled="p.state === 'none' || undefined"
            :style="narrow ? undefined : { left: `${p.x}px`, top: `${p.y}px` }"
            @click="openCalls(p)"
          >
            <span class="tamc-tool-row tamc-fadeable">
              <span class="tamc-tile tamc-tile-16" aria-hidden="true">
                <slot name="tool-icon" :tool="p.tool"><UIcon v-if="p.tool.icon" :name="p.tool.icon" class="size-[10px]" /></slot>
              </span>
              <span class="tamc-tool-name">{{ p.tool.name }}</span>
              <span v-if="p.calls.length" class="tamc-tool-n">{{ p.calls.length }}×</span>
            </span>
            <span class="tamc-tool-sub">
              <span v-if="p.state === 'running'" class="tamc-badge tamc-badge-sm" data-tone="running">Running</span>
              <span v-else-if="p.state === 'failed'" class="tamc-badge tamc-badge-sm" data-tone="failed">Failed</span>
              <span v-else class="tamc-tool-last" :class="p.state === 'none' && 'tamc-fadeable'">{{ lastLine(p) }}</span>
            </span>
          </button>
        </div>
      </div>

      <!-- The calls of one tool -->
      <Transition name="tamc-view">
        <section v-if="opened" class="tamc-view" :aria-label="`Calls to ${opened.tool.name}`" @keydown="onViewKey">
          <div class="tamc-view-head">
            <button type="button" class="tamc-back" aria-label="Back to the map" @click="closeCalls()">
              <UIcon name="i-hugeicons-arrow-left-01" class="size-3" />
            </button>
            <span class="tamc-tile tamc-tile-16" aria-hidden="true">
              <slot name="tool-icon" :tool="opened.tool"><UIcon v-if="opened.tool.icon" :name="opened.tool.icon" class="size-[10px]" /></slot>
            </span>
            <span class="tamc-view-name">{{ opened.tool.name }}</span>
            <span class="tamc-view-desc">{{ opened.tool.description }}</span>
            <span class="tamc-count">{{ opened.calls.length }} {{ opened.calls.length === 1 ? 'call' : 'calls' }}</span>
          </div>

          <div class="tamc-view-body">
            <ol
              ref="list"
              class="tamc-list"
              aria-label="Calls"
              role="listbox"
              tabindex="0"
              :aria-activedescendant="selectedCall ? `${uid}-call-${selectedCall.id}` : undefined"
              @keydown="onListKey"
            >
              <li v-if="!opened.calls.length" class="tamc-empty">
                No calls yet
              </li>
              <li
                v-for="(c, i) in ordered"
                :id="`${uid}-call-${c.id}`"
                :key="c.id"
                role="option"
                class="tamc-call"
                :aria-selected="i === selected"
                @click="selected = i; editing = false"
              >
                <span class="tamc-call-icon" :data-status="c.status" aria-hidden="true">
                  <svg v-if="c.status === 'running'" class="tamc-spin tamc-spin-gray" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="3" stroke-opacity="0.25" /><path d="M12 3.5A8.5 8.5 0 0 1 20.5 12" stroke="currentColor" stroke-width="3" stroke-linecap="round" /></svg>
                  <UIcon v-else-if="c.status === 'failed'" name="i-lucide-triangle-alert" class="size-3" />
                  <UIcon v-else-if="c.replay" name="i-lucide-rotate-ccw" class="size-3" />
                  <UIcon v-else name="i-hugeicons-tick-02" class="size-3" />
                </span>
                <span class="tamc-call-sum">{{ summarize(c.input) }}</span>
                <span class="tamc-call-time">{{ c.status === 'running' ? '…' : c.duration != null ? formatDuration(c.duration) : '' }}</span>
                <span class="sr-only">, {{ c.status }}</span>
              </li>
            </ol>

            <div v-if="selectedCall" class="tamc-detail">
              <div class="tamc-label">
                Input<span v-if="selectedCall.at != null" class="tamc-label-aside">{{ formatTime(selectedCall.at) }}</span>
              </div>
              <textarea
                v-if="editing"
                v-model="draft"
                class="tamc-code tamc-edit"
                :data-invalid="!parsedDraft.ok || undefined"
                :aria-invalid="!parsedDraft.ok"
                aria-label="Changed input – ⌘ Enter runs it"
                spellcheck="false"
                :rows="Math.min(10, draft.split('\n').length + 1)"
                @keydown="onDraftKey"
              />
              <pre v-else class="tamc-code" tabindex="0">{{ pretty(selectedCall.input) }}</pre>

              <div class="tamc-label">
                {{ selectedCall.status === 'failed' ? 'Error' : 'Output' }}<span v-if="selectedCall.duration != null && selectedCall.status !== 'running'" class="tamc-label-aside">{{ formatDuration(selectedCall.duration) }}</span>
              </div>
              <p v-if="selectedCall.status === 'running'" class="tamc-code tamc-waiting">
                Waiting for the result
              </p>
              <pre v-else-if="selectedCall.status === 'failed'" class="tamc-code tamc-error" tabindex="0">{{ selectedCall.error ?? pretty(selectedCall.output) }}</pre>
              <pre v-else class="tamc-code" tabindex="0">{{ selectedCall.output === undefined ? '—' : pretty(selectedCall.output) }}</pre>

              <div class="tamc-actions">
                <button v-if="editing" type="button" class="tamc-btn" @click="editing = false">
                  Cancel
                </button>
                <button v-else type="button" class="tamc-btn" :disabled="selectedCall.status === 'running'" @click="startEdit">
                  Edit input
                </button>
                <button type="button" class="tamc-btn tamc-btn-dark" :disabled="!canReplay" @click="replay">
                  <UIcon name="i-lucide-rotate-ccw" class="size-3" />{{ editing ? 'Run' : 'Replay' }}
                </button>
              </div>
            </div>
          </div>
        </section>
      </Transition>
    </div>
  </div>
</template>

<style>
.ui-tamc {
  --tamc-focus: rgb(0 96 226 / 0.7);
  --ui-tamc-used: #83c7fe;
  --ui-tamc-off: #d9d9dc;
  --ui-tamc-glint: #4fb0fe;
  --ui-tamc-dim: 0.45;
  --tamc-card: #fff;
  --tamc-strong: #000;
  --tamc-ink: rgba(0, 0, 0, 0.88);
  --tamc-text: rgba(0, 0, 0, 0.61);
  --tamc-muted: rgba(0, 0, 0, 0.45);
  --tamc-faint: rgba(0, 0, 0, 0.27);
  --tamc-tab: rgba(0, 0, 0, 0.05);
  --tamc-code-bg: rgba(0, 0, 0, 0.024);
  --tamc-code-line: rgba(0, 0, 0, 0.06);
  --tamc-ghost-line: rgba(0, 0, 0, 0.1);
  --tamc-blue: rgba(0, 109, 203, 0.95);
  --tamc-blue-bg: rgba(0, 143, 245, 0.098);
  --tamc-red: rgba(215, 36, 0, 0.855);
  --tamc-red-bg: rgba(245, 43, 0, 0.094);
  --tamc-amber: #a15c07;
  --tamc-amber-bg: rgba(245, 158, 11, 0.13);
  --tamc-green: rgba(0, 125, 46, 0.88);
  --tamc-green-bg: rgba(0, 164, 51, 0.098);
  --tamc-dark-btn: rgba(0, 0, 0, 0.88);
  --tamc-dark-btn-text: #fcfcfc;
  --tamc-raised: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --tamc-ring: #0b84f3;
  color: var(--tamc-text);
  font-size: 13px;
}
.dark .ui-tamc,
[data-theme='dark'] .ui-tamc {
  --tamc-focus: rgb(77 141 255 / 0.8);
  --ui-tamc-used: #0190fe;
  --ui-tamc-off: #3a3a3f;
  --ui-tamc-glint: #b9e0ff;
  --tamc-card: #1c1c1f;
  --tamc-strong: #fff;
  --tamc-ink: rgba(255, 255, 255, 0.9);
  --tamc-text: rgba(255, 255, 255, 0.62);
  --tamc-muted: rgba(255, 255, 255, 0.45);
  --tamc-faint: rgba(255, 255, 255, 0.28);
  --tamc-tab: rgba(255, 255, 255, 0.07);
  --tamc-code-bg: rgba(255, 255, 255, 0.035);
  --tamc-code-line: rgba(255, 255, 255, 0.08);
  --tamc-ghost-line: rgba(255, 255, 255, 0.1);
  --tamc-blue: #70b8ff;
  --tamc-blue-bg: rgba(0, 119, 255, 0.227);
  --tamc-red: #ff8a7a;
  --tamc-red-bg: rgba(255, 53, 35, 0.17);
  --tamc-amber: #fbbf24;
  --tamc-amber-bg: rgba(245, 158, 11, 0.18);
  --tamc-green: #5fc88a;
  --tamc-green-bg: rgba(0, 240, 74, 0.12);
  --tamc-dark-btn: rgba(255, 255, 255, 0.92);
  --tamc-dark-btn-text: #141416;
  --tamc-raised: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
}

/* Bar */
.tamc-bar { display: flex; align-items: center; gap: 8px; height: 30px; padding: 0 2px 10px; }
.tamc-glyph { flex-shrink: 0; color: var(--tamc-muted); }
.tamc-title { flex: 1; min-width: 0; margin: 0; font-size: 13px; font-weight: 500; line-height: 20px; color: var(--tamc-strong); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tamc-counts { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.tamc-count { text-align: end; font-size: 12px; line-height: 16px; color: var(--tamc-muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
.tamc-badge {
  display: inline-flex; align-items: center; gap: 4px; height: 18px; padding: 0 6px; border-radius: 4px;
  font-size: 11px; font-weight: 500; line-height: 16px; white-space: nowrap; color: var(--tamc-muted); background: var(--tamc-tab);
}
.tamc-badge[data-tone='running'] { color: var(--tamc-blue); background: var(--tamc-blue-bg); }
.tamc-badge[data-tone='failed'] { color: var(--tamc-red); background: var(--tamc-red-bg); }
.tamc-badge[data-tone='waiting'] { color: var(--tamc-amber); background: var(--tamc-amber-bg); }
.tamc-badge[data-tone='done'] { color: var(--tamc-green); background: var(--tamc-green-bg); }
.tamc-badge:has(> .tamc-spin) { padding-left: 4px; }
.tamc-badge-sm { height: 16px; padding: 0 5px; font-size: 10.5px; }
.tamc-live { font-variant-numeric: tabular-nums; transition: opacity 200ms, transform 200ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.tamc-live[data-off] { opacity: 0; transform: scale(0.96); }
.tamc-spin { width: 10px; height: 10px; flex-shrink: 0; animation: tamc-spin 0.9s linear infinite; }
.tamc-spin-gray { color: var(--tamc-muted); }

/* Tabs */
.tamc-tabs { display: flex; flex-wrap: wrap; gap: 6px; padding: 1px 1px 4px; }
.tamc-tab {
  display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px 0 5px; border-radius: 7px;
  background: var(--tamc-tab); font-size: 12px; font-weight: 500; line-height: 20px; color: var(--tamc-text); cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease, box-shadow 160ms ease;
}
.tamc-tab:hover { color: var(--tamc-ink); }
.tamc-tab[aria-selected='true'] { background: var(--tamc-card); box-shadow: var(--tamc-raised); color: var(--tamc-ink); }
.tamc-list:focus-visible { outline: 1.5px solid color-mix(in srgb, var(--tamc-ring) 55%, transparent); outline-offset: 0; }
.tamc-tab:focus-visible, .tamc-tool:focus-visible, .tamc-back:focus-visible, .tamc-btn:focus-visible, .tamc-code:focus-visible {
  outline: 2px solid var(--tamc-focus); outline-offset: 2px;
}
.tamc-tab:focus-visible { outline-offset: -2px; }
.tamc-tile { display: grid; place-items: center; flex-shrink: 0; background: var(--tamc-card); box-shadow: var(--tamc-raised); color: var(--tamc-strong); }
.tamc-tile-16 { width: 16px; height: 16px; border-radius: 4px; }
.tamc-tile-18 { width: 18px; height: 18px; border-radius: 5px; }
.tamc-tile-22 { width: 22px; height: 22px; border-radius: 6px; }

/* Map */
.tamc-panel { display: grid; position: relative; }
.tamc-panel > * { grid-area: 1 / 1; }
.tamc-map { position: relative; transition: opacity 200ms ease; }
.tamc-map[data-hidden] { opacity: 0; }
.tamc-lines { position: absolute; inset: 0; overflow: visible; pointer-events: none; }
.tamc-lines path { fill: none; stroke-width: 1.5; }
.tamc-off { stroke: var(--ui-tamc-off); stroke-dasharray: 0.012 0.024; animation: tamc-fade 300ms ease backwards; }
.tamc-on { stroke: var(--ui-tamc-used); stroke-dasharray: 1; stroke-linecap: round; animation: tamc-grow 460ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; transition: stroke 200ms; }
.tamc-glint path { stroke: var(--ui-tamc-glint); stroke-linecap: round; animation: tamc-glint 1.3s linear 460ms infinite both; }
.tamc-port { fill: var(--tamc-card); stroke: var(--ui-tamc-off); stroke-width: 1.5; transition: stroke 300ms; animation: tamc-fade 200ms ease backwards; }
.tamc-port[data-on] { stroke: var(--ui-tamc-used); }

.tamc-agent { position: absolute; width: 200px; height: 87px; padding: 10px; border-radius: 10px; background: var(--tamc-card); box-shadow: var(--tamc-raised); overflow: hidden; transform: translateY(-50%); animation: tamc-in 300ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.tamc-agent-in { animation: tamc-rise 320ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.tamc-agent-head { display: flex; align-items: center; gap: 8px; height: 30px; }
.tamc-agent-names { display: flex; flex-direction: column; flex: 1; min-width: 0; align-self: flex-start; }
.tamc-agent-name { font-size: 13px; font-weight: 500; line-height: 16px; color: var(--tamc-strong); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tamc-agent-model { font-size: 11px; line-height: 14px; color: var(--tamc-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tamc-agent-badge { align-self: flex-start; }
.tamc-task { margin: 6px 0 0; font-size: 12px; line-height: 16px; color: var(--tamc-text); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }

.tamc-tool {
  position: absolute; display: flex; flex-direction: column; justify-content: center; gap: 2px; width: 130px; height: 46px; padding: 0 10px 0 8px; border-radius: 9px;
  background: var(--tamc-card); box-shadow: var(--tamc-raised); text-align: start; cursor: pointer;
  transition: background-color 320ms, box-shadow 320ms;
}
.tamc-tool:not([data-state='none']):hover { box-shadow: var(--tamc-raised), 0 4px 12px -4px rgba(0, 0, 0, 0.12); }
.tamc-tool[data-state='none'] { background: transparent; box-shadow: 0 0 0 0.5px var(--tamc-ghost-line); cursor: default; }
.tamc-tool[data-state='none'] .tamc-fadeable { opacity: var(--ui-tamc-dim); }
.tamc-tool[data-state='none'] .tamc-tile { filter: grayscale(1); }
.tamc-fadeable { transition: opacity 320ms; }
.tamc-tool .tamc-tile { transition: filter 320ms; }
.tamc-tool-row { display: flex; align-items: center; gap: 6px; height: 16px; }
.tamc-tool-name { flex: 1; min-width: 0; font-size: 12px; font-weight: 500; line-height: 16px; color: var(--tamc-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tamc-tool-n { font-size: 11px; line-height: 16px; color: var(--tamc-muted); font-variant-numeric: tabular-nums; }
.tamc-tool-sub { display: flex; align-items: center; height: 16px; padding-left: 22px; font-variant-numeric: tabular-nums; }
.tamc-tool-last { font-size: 11px; line-height: 16px; color: var(--tamc-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* Narrow: a grid under the agent */
.tamc-map[data-narrow] { display: flex; flex-direction: column; gap: 12px; padding: 8px 0; }
.tamc-map[data-narrow] .tamc-agent { position: relative; width: 100%; transform: none; animation: none; }
.tamc-map[data-narrow] .tamc-tools { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 8px; }
.tamc-map[data-narrow] .tamc-tool { position: relative; width: auto; }

/* Calls view */
.tamc-view {
  align-self: start; margin-top: 8px; padding: 4px 12px 12px; border-radius: 12px; background: var(--tamc-card); box-shadow: var(--tamc-raised); z-index: 1;
}
.tamc-view-head { display: flex; align-items: center; gap: 8px; height: 36px; }
.tamc-back { display: grid; place-items: center; width: 24px; height: 24px; margin-left: -2px; border-radius: 6px; color: var(--tamc-muted); cursor: pointer; }
.tamc-back:hover { background: var(--tamc-tab); color: var(--tamc-ink); }
.tamc-view-name { font-size: 13px; font-weight: 500; line-height: 20px; color: var(--tamc-strong); white-space: nowrap; }
.tamc-view-desc { flex: 1; min-width: 0; font-size: 13px; line-height: 20px; color: var(--tamc-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tamc-view-body { display: grid; grid-template-columns: minmax(0, 9fr) minmax(0, 11fr); gap: 12px; min-height: 260px; }
.tamc-list { display: flex; flex-direction: column; gap: 2px; margin: 0; padding: 2px; list-style: none; border-radius: 8px; outline: none; }
.tamc-call { display: flex; align-items: center; gap: 8px; height: 30px; padding: 0 6px; border-radius: 7px; cursor: pointer; }
.tamc-call:hover { background: color-mix(in srgb, var(--tamc-tab) 60%, transparent); }
.tamc-call[aria-selected='true'] { background: var(--tamc-tab); }
.tamc-call-icon { display: grid; place-items: center; width: 14px; flex-shrink: 0; color: var(--tamc-muted); }
.tamc-call-icon[data-status='failed'] { color: var(--tamc-red); }
.tamc-call-sum { flex: 1; min-width: 0; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; line-height: 16px; color: var(--tamc-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tamc-call-time { width: 34px; flex-shrink: 0; text-align: end; font-size: 11px; line-height: 20px; color: var(--tamc-muted); font-variant-numeric: tabular-nums; }
.tamc-empty { padding: 8px 6px; font-size: 12px; color: var(--tamc-muted); }
.tamc-detail { display: flex; flex-direction: column; min-width: 0; }
.tamc-label { display: flex; margin: 2px 0 6px; font-size: 10px; font-weight: 500; line-height: 16px; letter-spacing: 0.05em; text-transform: uppercase; color: var(--tamc-muted); }
.tamc-label + .tamc-code + .tamc-label, .tamc-code + .tamc-label { margin-top: 6px; }
.tamc-label-aside { margin-left: auto; font-size: 11px; letter-spacing: 0; text-transform: none; color: var(--tamc-faint); font-variant-numeric: tabular-nums; }
.tamc-code {
  margin: 0; padding: 8px 10px; max-height: 160px; overflow: auto; border-radius: 7px; background: var(--tamc-code-bg); box-shadow: inset 0 0 0 0.5px var(--tamc-code-line);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; line-height: 17px; color: var(--tamc-ink); white-space: pre-wrap; word-break: break-word;
}
.tamc-edit { width: 100%; resize: vertical; border: 0; outline: none; box-shadow: inset 0 0 0 1px var(--ui-tamc-used); }
.tamc-edit[data-invalid] { box-shadow: inset 0 0 0 1px var(--tamc-red); }
.tamc-error { color: var(--tamc-red); background: var(--tamc-red-bg); box-shadow: none; font-family: inherit; font-size: 12px; }
.tamc-waiting {
  font-family: inherit; font-size: 12px; color: transparent; -webkit-background-clip: text; background-clip: text;
  background-image: linear-gradient(90deg, var(--tamc-muted) 0, var(--tamc-muted) 40%, var(--tamc-faint) 50%, var(--tamc-muted) 60%, var(--tamc-muted) 100%);
  background-size: 200% 100%; background-color: var(--tamc-code-bg); animation: tamc-shimmer 1.6s linear infinite;
}
.tamc-actions { display: flex; justify-content: flex-end; gap: 6px; margin-top: auto; padding-top: 12px; }
.tamc-btn {
  display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px; border-radius: 6px; background: var(--tamc-card); box-shadow: var(--tamc-raised);
  font-size: 13px; font-weight: 500; line-height: 20px; color: var(--tamc-ink); cursor: pointer;
}
.tamc-btn:disabled { opacity: 0.4; cursor: default; }
.tamc-btn-dark { background: var(--tamc-dark-btn); color: var(--tamc-dark-btn-text); box-shadow: none; }

.tamc-view-enter-active { transition: opacity 200ms ease, transform 260ms cubic-bezier(0.22, 1, 0.36, 1); }
.tamc-view-leave-active { transition: opacity 140ms ease; }
.tamc-view-enter-from { opacity: 0; transform: translateY(8px); }
.tamc-view-leave-to { opacity: 0; }

@keyframes tamc-spin { to { transform: rotate(360deg); } }
@keyframes tamc-grow { from { stroke-dashoffset: -1; } to { stroke-dashoffset: 0; } }
@keyframes tamc-glint { from { stroke-dashoffset: -1; } to { stroke-dashoffset: 0.3; } }
@keyframes tamc-in { from { opacity: 0; transform: translateY(-50%) scale(0.97); } }
@keyframes tamc-fade { from { opacity: 0; } }
@keyframes tamc-rise { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@keyframes tamc-shimmer { from { background-position: 100% 0; } to { background-position: -100% 0; } }

@container (max-width: 540px) {
  .tamc-view-body { grid-template-columns: minmax(0, 1fr); }
}
@media (prefers-reduced-motion: reduce) {
  .ui-tamc *, .ui-tamc *::before { animation: none !important; transition: none !important; }
  .tamc-glint { display: none; }
}
</style>

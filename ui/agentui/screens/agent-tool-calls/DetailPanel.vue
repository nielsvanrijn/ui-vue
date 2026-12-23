<script lang="ts">
import type { ToolMode } from './tool-calls'

const MODES: { value: ToolMode, label: string }[] = [
  { value: 'auto', label: 'Allowed' },
  { value: 'ask', label: 'Ask first' },
  { value: 'off', label: 'Paused' },
]
</script>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import PixelMark from '../../agents/_shared/PixelMark.vue'
import { rolledPattern } from '../../agents/_shared/pixel-patterns'
import SegmentedControl from '../../navigation/segmented-control/SegmentedControl.vue'
import StatusChip, { type ChipTone } from './StatusChip.vue'
import ToolLogo from './ToolLogo.vue'
import { STATUS_LABEL, STATUS_TONE } from './CallsTable.vue'
import type { AgentState, ChartCard } from './ToolChart.vue'
import {
  ago, fmtMs, fmtRunning, fmtTokens, fmtClock, inputGist,
  type ToolCall, type ToolCallsAgent, type ToolCallsSelection, type ToolCallsTool,
} from './tool-calls'

const props = defineProps<{
  selection: ToolCallsSelection
  agent: ToolCallsAgent
  agentState: AgentState
  cards: ChartCard[]
  /** Calls in the range */
  calls: ToolCall[]
  now: number
  /** e.g. "today" */
  rangeLabel: string
}>()

const emit = defineEmits<{
  close: []
  open: [selection: ToolCallsSelection]
  resolve: [call: ToolCall, answer: 'approve' | 'reject']
  mode: [tool: ToolCallsTool, mode: ToolMode]
  disconnect: [tool: ToolCallsTool]
  connect: []
  retry: [call: ToolCall]
  showCalls: [tool: ToolCallsTool]
}>()

const AGENT_LABEL: Record<AgentState, string> = { running: 'Working', waiting: 'Needs you', paused: 'Paused', idle: 'Idle' }
const AGENT_TONE: Record<AgentState, ChipTone> = { running: 'running', waiting: 'waiting', paused: 'quiet', idle: 'quiet' }

const call = computed(() => (props.selection.kind === 'call' ? props.calls.find(c => c.id === props.selection.id) : undefined))
const card = computed(() => {
  const id = props.selection.kind === 'tool' ? props.selection.id : call.value?.tool
  return props.cards.find(c => c.tool.id === id)
})
const tool = computed(() => card.value?.tool)
const toolCalls = computed(() => (tool.value ? props.calls.filter(c => c.tool === tool.value!.id) : []))
const waiting = computed(() => toolCalls.value.filter(c => c.status === 'waiting'))
const history = computed(() => toolCalls.value.filter(c => c.status !== 'waiting').slice(0, 4))

const stats = computed(() => {
  const list = props.calls
  const failed = list.filter(c => c.status === 'failed').length
  const timed = list.filter(c => c.ms !== undefined && c.status !== 'running')
  const tokens = list.reduce((s, c) => s + (c.status === 'running' ? 0 : c.tokens ?? 0), 0)
  return [
    { label: 'Calls', value: String(list.length) },
    { label: 'Failed', value: list.length ? `${failed} · ${Math.round((failed / list.length) * 100)}%` : '0' },
    { label: 'Avg. time', value: timed.length ? fmtMs(timed.reduce((s, c) => s + c.ms!, 0) / timed.length) : '–' },
    { label: 'Tokens', value: fmtTokens(tokens) },
  ]
})

const toolState = computed<{ tone: ChipTone, label: string }>(() => {
  const s = card.value?.state
  if (s === 'running') return { tone: 'running', label: 'Calling' }
  if (s === 'waiting') return { tone: 'waiting', label: 'Needs you' }
  if (s === 'off') return { tone: 'quiet', label: 'Paused' }
  if (s === 'failed') return { tone: 'failed', label: 'Failed' }
  return { tone: 'done', label: 'Ready' }
})
const modeText = computed(() => {
  const t = tool.value?.name
  const a = props.agent.name
  if (card.value?.mode === 'ask') return `${a} waits for someone to approve each call to ${t}.`
  if (card.value?.mode === 'off') return `${a} can't call ${t} until you allow it again. It stays connected.`
  return `${a} calls ${t} on its own whenever it needs to.`
})
const historyLine = computed(() => {
  const list = toolCalls.value
  if (!list.length) return `No calls ${props.rangeLabel}.`
  const failed = list.filter(c => c.status === 'failed').length
  const timed = list.filter(c => c.ms !== undefined && c.status !== 'running')
  const parts = [`${list.length} ${list.length === 1 ? 'call' : 'calls'}`]
  if (failed) parts.push(`${failed} failed`)
  if (timed.length && card.value?.mode !== 'ask') parts.push(`${fmtMs(timed.reduce((s, c) => s + c.ms!, 0) / timed.length)} on average`)
  return `${parts.join(' · ')} ${props.rangeLabel}`
})

/** What a waiting call wants, in words */
function asks(c: ToolCall) {
  const name = tool.value?.name ?? c.tool
  const where = typeof c.input.channel === 'string' ? ` in ${c.input.channel}` : typeof c.input.to === 'string' ? ` to ${c.input.to}` : ''
  return `Wants to call ${name}${where}: “${inputGist(c.input)}”`
}

const confirming = ref(false)
watch(() => props.selection.id, () => (confirming.value = false))
function disconnect() {
  if (!tool.value) return
  if (!confirming.value) {
    confirming.value = true
    return
  }
  confirming.value = false
  emit('disconnect', tool.value)
}

const copied = ref<string | null>(null)
async function copy(what: 'input' | 'output', text: string) {
  try {
    await navigator.clipboard.writeText(text)
    copied.value = what
    setTimeout(() => (copied.value = null), 1400)
  }
  catch {
    // Clipboard blocked: nothing to do
  }
}
const inputJson = computed(() => (call.value ? JSON.stringify(call.value.input, null, 2) : ''))
const callDuration = computed(() => {
  const c = call.value
  if (!c) return '–'
  return c.status === 'running' ? fmtRunning(props.now - c.at) : c.ms !== undefined ? fmtMs(c.ms) : '–'
})
const mode = computed({
  get: () => card.value?.mode ?? 'auto',
  set: (m: ToolMode) => tool.value && emit('mode', tool.value, m),
})
</script>

<template>
  <section class="atc-panel flex min-h-0 flex-col" role="region" :aria-label="call ? `Call to ${tool?.name}` : selection.kind === 'agent' ? agent.name : tool?.name">
    <!-- Head -->
    <header class="flex shrink-0 items-center gap-2.5 py-3 pr-2.5 pl-3">
      <span class="atc-mark size-[30px]">
        <PixelMark v-if="selection.kind === 'agent'" :cells="agent.id === 'ops' ? [1, 1, 1, 0, 0, 0, 1, 0, 1] : rolledPattern(agent.id)" color="var(--atc-pixel)" :size="16" transition="opacity 240ms ease" />
        <ToolLogo v-else :logo="tool?.logo" :color="tool?.color" :icon="tool?.icon" />
      </span>
      <span class="grid min-w-0 flex-1">
        <b class="truncate text-[13px]/[18px] font-medium text-(--as-strong)" dir="auto">{{ selection.kind === 'agent' ? agent.name : tool?.name ?? 'Tool' }}</b>
        <small class="truncate text-xs/4 text-(--as-muted)">
          <template v-if="selection.kind === 'agent'">{{ agent.model }} · Agent</template>
          <template v-else-if="call">{{ tool?.fn }} · {{ fmtClock(call.at) }}</template>
          <template v-else>{{ tool?.source }}</template>
        </small>
      </span>
      <StatusChip v-if="selection.kind === 'agent'" :tone="AGENT_TONE[agentState]" :label="AGENT_LABEL[agentState]" />
      <StatusChip v-else-if="call" :tone="STATUS_TONE[call.status]" :label="STATUS_LABEL[call.status]" />
      <StatusChip v-else :tone="toolState.tone" :label="toolState.label" />
      <button type="button" class="as-icon-btn size-6!" aria-label="Close panel" @click="emit('close')">
        <UIcon name="i-hugeicons-cancel-01" class="size-3.5" />
      </button>
    </header>

    <div class="min-h-0 flex-1 overflow-auto px-3.5 pb-4">
      <!-- Agent -->
      <template v-if="selection.kind === 'agent'">
        <p class="atc-p mt-1">
          {{ agent.task }}
        </p>
        <dl class="atc-stats mt-4">
          <div v-for="s in stats" :key="s.label">
            <dt>{{ s.label }}</dt>
            <dd>{{ s.value }}</dd>
          </div>
        </dl>
        <h3 class="atc-h mt-6">
          Tools <span class="font-normal text-(--as-faint)">{{ cards.length }}</span>
        </h3>
        <ul class="m-0 mt-1.5 grid list-none p-0">
          <li v-for="c in cards" :key="c.tool.id">
            <button type="button" class="atc-row flex h-[30px] w-full items-center gap-2.5" @click="emit('open', { kind: 'tool', id: c.tool.id })">
              <ToolLogo :logo="c.tool.logo" :color="c.tool.color" :icon="c.tool.icon" :size="14" />
              <span class="min-w-0 flex-1 truncate text-left text-(--as-ink)">{{ c.tool.name }}</span>
              <span class="text-xs text-(--as-muted) tabular-nums">{{ c.mode === 'off' ? 'Off' : `${c.calls} ${c.calls === 1 ? 'call' : 'calls'}` }}</span>
            </button>
          </li>
          <li>
            <button type="button" class="atc-row flex h-[30px] w-full items-center gap-2.5 text-(--as-muted)" @click="emit('connect')">
              <UIcon name="i-hugeicons-plus-sign" class="size-3.5" />
              <span class="text-[12.5px]">Connect a tool</span>
            </button>
          </li>
        </ul>
      </template>

      <!-- Tool -->
      <template v-else-if="!call && tool">
        <p class="atc-p mt-1">
          {{ tool.description }}
        </p>
        <template v-if="waiting.length">
          <h3 class="atc-h mt-6">
            Needs you <span class="font-normal text-(--as-faint)">{{ waiting.length }}</span>
          </h3>
          <div v-for="c in waiting" :key="c.id" class="atc-ask mt-2">
            <p class="m-0 flex gap-2">
              <UIcon name="i-hugeicons-clock-01" class="mt-0.5 size-3.5 shrink-0 text-(--as-muted)" />
              <span>{{ asks(c) }}</span>
            </p>
            <div class="mt-2 flex justify-end gap-1.5">
              <button type="button" class="atc-btn" @click="emit('resolve', c, 'reject')">
                Reject
              </button>
              <button type="button" class="atc-btn atc-btn--go" @click="emit('resolve', c, 'approve')">
                <UIcon name="i-hugeicons-tick-02" class="size-3.5" /> Approve
              </button>
            </div>
          </div>
        </template>
        <h3 class="atc-h mt-6">
          Agent access
        </h3>
        <SegmentedControl v-model="mode" class="mt-2" full-width size="sm" aria-label="Agent access" :options="MODES" />
        <p class="mt-1.5 mb-0 text-xs/[18px] text-(--as-muted)">
          {{ modeText }}
        </p>
        <h3 class="atc-h mt-6">
          History
        </h3>
        <p class="atc-p mt-1.5">
          {{ historyLine }}
        </p>
        <ul v-if="history.length" class="m-0 mt-1 grid list-none p-0">
          <li v-for="c in history" :key="c.id">
            <button type="button" class="atc-row flex h-[30px] w-full items-center gap-2.5" @click="emit('open', { kind: 'call', id: c.id })">
              <StatusChip class="size-3.5! rounded-[3px]! bg-transparent!" compact :tone="STATUS_TONE[c.status]" :label="STATUS_LABEL[c.status]" />
              <span class="min-w-0 flex-1 truncate text-left text-(--as-ink)">{{ inputGist(c.input) }}</span>
              <span class="shrink-0 text-xs text-(--as-muted) tabular-nums">{{ ago(c.at, now) }}</span>
            </button>
          </li>
        </ul>
        <button v-if="toolCalls.length" type="button" class="atc-link-btn mt-1.5" @click="emit('showCalls', tool)">
          All {{ toolCalls.length }} {{ toolCalls.length === 1 ? 'call' : 'calls' }} in the table
          <UIcon name="i-hugeicons-arrow-down-01" class="size-3" />
        </button>
        <details class="atc-tech mt-6">
          <summary class="atc-h flex cursor-pointer items-center gap-1.5">
            <UIcon name="i-hugeicons-arrow-right-01" class="atc-tech__chev size-3" />
            Technical details
          </summary>
          <dl class="m-0 mt-2 grid grid-cols-[88px_1fr] gap-y-1.5 text-xs/[18px]">
            <dt class="text-(--as-muted)">
              Function
            </dt>
            <dd class="atc-mono m-0 text-(--as-ink)">
              {{ tool.fn }}
            </dd>
            <dt class="text-(--as-muted)">
              Source
            </dt>
            <dd class="m-0 text-(--as-ink)">
              {{ tool.source }}
            </dd>
            <template v-if="tool.params?.length">
              <dt class="text-(--as-muted)">
                Parameters
              </dt>
              <dd class="m-0 grid gap-1">
                <span v-for="p in tool.params" :key="p.name" class="atc-mono text-(--as-ink)">{{ p.name }}<span class="text-(--as-muted)">: {{ p.type }}{{ p.required ? '' : '?' }}</span></span>
              </dd>
            </template>
          </dl>
        </details>
      </template>

      <!-- Call -->
      <template v-else-if="call">
        <div v-if="call.status === 'waiting'" class="atc-ask mt-1">
          <p class="m-0 flex gap-2">
            <UIcon name="i-hugeicons-clock-01" class="mt-0.5 size-3.5 shrink-0 text-(--as-muted)" />
            <span>{{ asks(call) }}</span>
          </p>
          <div class="mt-2 flex justify-end gap-1.5">
            <button type="button" class="atc-btn" @click="emit('resolve', call, 'reject')">
              Reject
            </button>
            <button type="button" class="atc-btn atc-btn--go" @click="emit('resolve', call, 'approve')">
              <UIcon name="i-hugeicons-tick-02" class="size-3.5" /> Approve
            </button>
          </div>
        </div>
        <dl class="atc-stats" :class="call.status === 'waiting' ? 'mt-6' : 'mt-1'">
          <div>
            <dt>Duration</dt>
            <dd class="tabular-nums">
              {{ callDuration }}
            </dd>
          </div>
          <div>
            <dt>Tokens</dt>
            <dd class="tabular-nums">
              {{ call.tokens !== undefined && call.status !== 'running' ? fmtTokens(call.tokens) : '–' }}
            </dd>
          </div>
          <div>
            <dt>Started</dt>
            <dd>{{ ago(call.at, now) }}</dd>
          </div>
          <div>
            <dt>Run</dt>
            <dd class="atc-mono text-[13px]!">
              {{ call.run ?? '–' }}
            </dd>
          </div>
        </dl>
        <div class="mt-6 flex items-center justify-between">
          <h3 class="atc-h">
            Input
          </h3>
          <button type="button" class="as-icon-btn size-6!" :aria-label="copied === 'input' ? 'Copied' : 'Copy input'" @click="copy('input', inputJson)">
            <UIcon :name="copied === 'input' ? 'i-hugeicons-tick-02' : 'i-hugeicons-copy-01'" class="size-3.5" />
          </button>
        </div>
        <pre class="atc-code mt-1">{{ inputJson }}</pre>
        <div class="mt-5 flex items-center justify-between">
          <h3 class="atc-h">
            Output
          </h3>
          <button v-if="call.output || call.error" type="button" class="as-icon-btn size-6!" :aria-label="copied === 'output' ? 'Copied' : 'Copy output'" @click="copy('output', call.output ?? call.error ?? '')">
            <UIcon :name="copied === 'output' ? 'i-hugeicons-tick-02' : 'i-hugeicons-copy-01'" class="size-3.5" />
          </button>
        </div>
        <pre v-if="call.status === 'done' && call.output" class="atc-code mt-1">{{ call.output }}</pre>
        <template v-else-if="call.status === 'failed'">
          <pre class="atc-code atc-code--error mt-1">{{ call.error ?? 'The call failed.' }}</pre>
          <button type="button" class="atc-btn mt-2" @click="emit('retry', call)">
            <UIcon name="i-hugeicons-refresh" class="size-3.5" /> Retry call
          </button>
        </template>
        <p v-else class="atc-p mt-1 text-(--as-muted)!">
          {{ call.status === 'waiting' ? 'Runs once someone approves it.' : call.status === 'running' ? 'Waiting for the answer…' : call.status === 'rejected' ? 'Someone rejected it, so it never ran.' : 'No output.' }}
        </p>
        <button type="button" class="atc-link-btn mt-5" @click="emit('open', { kind: 'tool', id: call.tool })">
          All calls to {{ tool?.name ?? call.tool }}
          <UIcon name="i-hugeicons-arrow-right-01" class="size-3" />
        </button>
      </template>
    </div>

    <footer v-if="selection.kind === 'tool' && tool" class="shrink-0 px-3.5 py-3">
      <button type="button" class="atc-danger flex items-center gap-1.5" @click="disconnect" @blur="confirming = false">
        <UIcon name="i-hugeicons-plug-01" class="size-3.5" />
        {{ confirming ? `Click again to disconnect ${tool.name}` : `Disconnect ${tool.name}` }}
      </button>
    </footer>
  </section>
</template>

<style>
.atc-panel {
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
  font-size: 13px;
  line-height: 20px;
}
.atc-p { margin-bottom: 0; color: var(--as-ink); font-size: 13px; line-height: 20px; }
.atc-h { color: var(--as-muted); font-size: 10.5px; font-weight: 500; letter-spacing: 0.5px; line-height: 16px; text-transform: uppercase; }
.atc-stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  border-radius: 8px;
  box-shadow: inset 0 0 0 1px var(--as-line);
  overflow: hidden;
}
.atc-stats > div { padding: 10px 12px; }
.atc-stats > div:nth-child(odd) { box-shadow: inset -1px 0 0 var(--as-line); }
.atc-stats > div:nth-child(n + 3) { border-top: 1px solid var(--as-line); }
.atc-stats dt { color: var(--as-muted); font-size: 10.5px; font-weight: 500; letter-spacing: 0.5px; line-height: 16px; text-transform: uppercase; }
.atc-stats dd { margin-top: 4px; color: var(--as-ink); font-size: 15px; line-height: 20px; }
.atc-row { margin: 0 -6px; width: calc(100% + 12px); padding: 0 6px; border-radius: 6px; }
.atc-row:hover { background: var(--as-hover); }
.atc-row:focus-visible,
.atc-link-btn:focus-visible,
.atc-btn:focus-visible,
.atc-danger:focus-visible,
.atc-tech summary:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; border-radius: 6px; }
.atc-ask {
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--as-tray);
  box-shadow: inset 0 0 0 1px var(--as-line);
  color: var(--as-ink);
}
.atc-btn {
  display: inline-flex;
  height: 28px;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  border-radius: 6px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-field);
  color: var(--as-ink);
  font-size: 13px;
  font-weight: 500;
}
.atc-btn:hover { background: var(--as-chip-hover); }
.atc-btn--go { background: #0a84ff; box-shadow: none; color: #fff; }
.atc-btn--go:hover { background: #0070e0; }
:where(.dark, [data-theme='dark']) .atc-btn--go { background: #3d9bf7; }
:where(.dark, [data-theme='dark']) .atc-btn--go:hover { background: #57aaf8; }
.atc-link-btn { display: flex; width: fit-content; align-items: center; gap: 4px; color: var(--as-ink); font-size: 12.5px; }
.atc-link-btn:hover { text-decoration: underline; text-underline-offset: 2px; }
.atc-code {
  margin-bottom: 0;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--as-tray);
  box-shadow: inset 0 0 0 1px var(--as-line);
  color: var(--as-ink);
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 12px;
  line-height: 18px;
  white-space: pre-wrap;
  word-break: break-word;
}
.atc-code--error { background: color-mix(in srgb, #ff3523 8%, var(--as-tray)); color: #dd4122; }
:where(.dark, [data-theme='dark']) .atc-code--error { color: #ff8a7a; }
.atc-tech summary { list-style: none; }
.atc-tech summary::-webkit-details-marker { display: none; }
.atc-tech__chev { transition: rotate 160ms ease; }
.atc-tech[open] .atc-tech__chev { rotate: 90deg; }
.atc-panel footer { box-shadow: inset 0 1px 0 var(--as-line); }
.atc-danger { color: #dd4122; font-size: 12.5px; font-weight: 500; }
:where(.dark, [data-theme='dark']) .atc-danger { color: #ff6b5a; }
</style>

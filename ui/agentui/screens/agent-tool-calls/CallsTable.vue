<script lang="ts">
import type { CallStatus } from './tool-calls'
import type { ChipTone } from './StatusChip.vue'

export const STATUS_LABEL: Record<CallStatus, string> = { running: 'Running', waiting: 'Needs you', done: 'Done', failed: 'Failed', rejected: 'Rejected' }
export const STATUS_TONE: Record<CallStatus, ChipTone> = { running: 'running', waiting: 'waiting', done: 'done', failed: 'failed', rejected: 'quiet' }
</script>

<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import StatusChip from './StatusChip.vue'
import ToolLogo from './ToolLogo.vue'
import { fmtClock, fmtMs, fmtRunning, fmtTokens, inputLine, type ToolCall, type ToolCallsTool } from './tool-calls'

const props = defineProps<{
  calls: ToolCall[]
  tools: Record<string, ToolCallsTool>
  now: number
  selected?: string | null
  loading?: boolean
}>()

const emit = defineEmits<{ open: [id: string] }>()
defineSlots<{ empty?: () => unknown }>()

const body = ref<HTMLElement>()
const current = ref<string | null>(null)
watch(() => props.selected, (id) => {
  if (id) current.value = id
})
watch(() => props.calls.map(c => c.id).join(), () => {
  if (current.value && !props.calls.some(c => c.id === current.value)) current.value = null
})
const tabStop = (id: string, i: number) => (current.value ? current.value === id : i === 0)

function focusRow(id: string) {
  current.value = id
  nextTick(() => {
    const row = body.value?.querySelector<HTMLElement>(`[data-call="${id}"]`)
    row?.focus()
    row?.scrollIntoView({ block: 'nearest' })
  })
}
function onKey(e: KeyboardEvent, i: number) {
  const id = props.calls[i]!.id
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    emit('open', id)
    return
  }
  const to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? props.calls.length - 1 : -2
  if (to === -2) return
  e.preventDefault()
  const next = props.calls[Math.max(0, Math.min(props.calls.length - 1, to))]
  if (next) focusRow(next.id)
}

const duration = (c: ToolCall) => (c.status === 'running' ? fmtRunning(props.now - c.at) : c.ms !== undefined ? fmtMs(c.ms) : '–')
const tokens = (c: ToolCall) => (c.tokens !== undefined && c.status !== 'running' ? fmtTokens(c.tokens) : '–')
const rowLabel = (c: ToolCall) => [fmtClock(c.at), props.tools[c.tool]?.name ?? c.tool, STATUS_LABEL[c.status], duration(c), inputLine(c.input)].join(', ')
</script>

<template>
  <div ref="body" class="atc-tablewrap relative min-h-0 flex-1 overflow-auto">
    <table class="atc-table w-full" aria-label="Tool calls, newest first" :aria-busy="loading || undefined">
      <colgroup>
        <col class="atc-col-time w-[128px]">
        <col class="w-[172px]">
        <col class="atc-col-input">
        <col class="atc-col-status w-[116px]">
        <col class="atc-col-len w-[88px]">
        <col class="atc-col-tokens w-[76px]">
        <col class="atc-col-run w-[124px]">
      </colgroup>
      <thead>
        <tr>
          <th scope="col" class="atc-time pl-4 text-xs">
            Time
          </th>
          <th scope="col">
            Tool
          </th>
          <th scope="col" class="atc-col-input">
            Input
          </th>
          <th scope="col">
            Status
          </th>
          <th scope="col" class="text-right">
            Duration
          </th>
          <th scope="col" class="atc-col-tokens text-right">
            Tokens
          </th>
          <th scope="col" class="atc-col-run pr-4">
            Run
          </th>
        </tr>
      </thead>
      <tbody v-if="loading">
        <tr v-for="i in 8" :key="i">
          <td class="atc-time pl-4">
            <Skeleton :width="52" :height="8" />
          </td>
          <td>
            <span class="flex items-center gap-2"><Skeleton :width="20" :height="20" :radius="5" /><Skeleton :width="56 + (i * 13) % 40" :height="8" /></span>
          </td>
          <td class="atc-col-input">
            <Skeleton :width="`${40 + (i * 17) % 30}%`" :height="8" />
          </td>
          <td>
            <Skeleton :width="54" :height="20" :radius="5" />
          </td>
          <td>
            <Skeleton class="ml-auto" :width="34" :height="8" />
          </td>
          <td class="atc-col-tokens">
            <Skeleton class="ml-auto" :width="28" :height="8" />
          </td>
          <td class="atc-col-run pr-4">
            <Skeleton :width="68" :height="8" />
          </td>
        </tr>
      </tbody>
      <TransitionGroup v-else tag="tbody" name="atc-rise">
        <tr
          v-for="(c, i) in calls"
          :key="c.id"
          :data-call="c.id"
          :data-status="c.status"
          :data-selected="selected === c.id || undefined"
          :tabindex="tabStop(c.id, i) ? 0 : -1"
          :aria-label="rowLabel(c)"
          @click="current = c.id; emit('open', c.id)"
          @keydown="onKey($event, i)"
          @focus="current = c.id"
        >
          <td class="atc-time pl-4 text-xs text-(--as-muted) tabular-nums" :title="new Date(c.at).toLocaleString('en-US')">
            {{ fmtClock(c.at) }}
          </td>
          <th scope="row" class="font-normal">
            <span class="flex min-w-0 items-center gap-2">
              <span class="atc-mark size-5 rounded-[5px]!"><ToolLogo :logo="tools[c.tool]?.logo" :color="tools[c.tool]?.color" :icon="tools[c.tool]?.icon" :size="12" /></span>
              <span class="truncate text-(--as-ink)" dir="auto">{{ tools[c.tool]?.name ?? c.tool }}</span>
            </span>
          </th>
          <td class="atc-mono atc-col-input truncate text-(--as-muted)" :title="inputLine(c.input)">
            {{ inputLine(c.input) }}
          </td>
          <td>
            <StatusChip :tone="STATUS_TONE[c.status]" :label="STATUS_LABEL[c.status]" />
          </td>
          <td class="text-right text-(--as-ink) tabular-nums">
            {{ duration(c) }}
          </td>
          <td class="atc-col-tokens text-right text-(--as-ink) tabular-nums">
            {{ tokens(c) }}
          </td>
          <td class="atc-mono atc-col-run truncate pr-4 text-(--as-muted)" :title="c.run">
            {{ c.run ?? '–' }}
          </td>
        </tr>
      </TransitionGroup>
    </table>
    <div v-if="!loading && !calls.length" class="grid place-items-center px-6 pt-5 pb-8">
      <slot name="empty" />
    </div>
  </div>
</template>

<style>
.atc-tablewrap { container-type: inline-size; }
.atc-table th.atc-time { font-size: 12px; }
.atc-table { table-layout: fixed; border-collapse: separate; border-spacing: 0; font-size: 13px; }
.atc-table th,
.atc-table td { height: 34px; padding: 0 10px; overflow: hidden; text-align: left; white-space: nowrap; text-overflow: ellipsis; }
.atc-table thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  height: 28px;
  background: var(--as-main);
  box-shadow: inset 0 -0.5px 0 var(--as-line);
  color: var(--as-muted);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.5px;
  text-transform: uppercase;
}
.atc-table .pl-4 { padding-left: 16px; }
.atc-table .pr-4 { padding-right: 16px; }
.atc-table thead .text-right { text-align: right; }
.atc-table td.text-right { text-align: right; }
.atc-mono { font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace); font-size: 12px; }
.atc-table tbody tr { cursor: pointer; outline: none; }
.atc-table tbody tr { transition: background-color 120ms ease; }
.atc-table tbody tr:hover { background: var(--as-hover); }
.atc-table tbody tr[data-selected] { background: var(--as-select); }
.atc-table tbody tr:focus-visible { box-shadow: inset 0 0 0 2px var(--as-focus); }
.atc-rise-enter-active { transition: opacity 360ms var(--as-ease), transform 360ms var(--as-ease); }
.atc-rise-enter-from { opacity: 0; transform: translateY(-4px); }
.atc-rise-leave-active { display: none; }
@container (max-width: 900px) {
  .atc-col-run { display: none; }
}
@container (max-width: 680px) {
  .atc-col-tokens { display: none; }
}
/* Four columns that share the width, and scroll sideways below 416px */
@container (max-width: 640px) {
  .atc-table { min-width: 416px; }
  .atc-col-input { display: none; }
  .atc-col-time { width: 76px; }
  .atc-col-status { width: 104px; }
  .atc-col-len { width: 64px; }
  .atc-table .atc-time { padding-left: 10px; }
}
@media (prefers-reduced-motion: reduce) {
  .atc-rise-enter-active { transition: none; }
}
</style>

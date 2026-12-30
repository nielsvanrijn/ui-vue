<script lang="ts">
import type { CostKind } from './waterfall'

const KIND: Record<CostKind, { icon: string, label: string, io: [string, string] }> = {
  agent: { icon: 'i-lucide-bot', label: 'Sub-agent', io: ['Task', 'Result'] },
  llm: { icon: 'i-lucide-sparkle', label: 'LLM call', io: ['Prompt', 'Response'] },
  tool: { icon: 'i-lucide-wrench', label: 'Tool call', io: ['Input', 'Output'] },
}
const RUN = {
  running: { label: 'Live', class: 'bg-(--cwf-live-bg) text-(--cwf-live)' },
  done: { label: 'Done', class: 'bg-(--cwf-done-bg) text-(--cwf-done)' },
  failed: { label: 'Failed', class: 'bg-(--cwf-failed-bg) text-(--cwf-red)' },
} as const
</script>

<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { calmTexts } from '../_shared/calm'
import { glider, streamGlider } from '../_shared/glide'
import {
  type CostMode, type CostRow, type CostStatus, type CostStep,
  flatten, formatDollars, formatMs, formatTokens, niceMax, niceStep,
} from './waterfall'

const props = withDefaults(defineProps<{
  /** The run's steps in order; sub-agents hold theirs as children */
  steps: CostStep[]
  /** What the run is about – muted next to the title */
  task?: string
  /** Overrides the run's state – Live while a step runs by default */
  status?: CostStatus
  mode?: CostMode
  defaultMode?: CostMode
  /** Ids of folded sub-agents */
  collapsed?: string[]
  defaultCollapsed?: string[]
  /** The step whose details are open */
  openId?: string | null
  defaultOpenId?: string | null
  /** Long runs: the rows scroll past this height in px */
  maxHeight?: number
  formatCost?: (amount: number) => string
  title?: string
}>(), {
  mode: undefined,
  defaultMode: 'cost',
  collapsed: undefined,
  defaultCollapsed: () => [],
  openId: undefined,
  defaultOpenId: null,
  formatCost: formatDollars,
  title: 'Run cost',
})
const emit = defineEmits<{
  'update:mode': [mode: CostMode]
  'update:collapsed': [collapsed: string[]]
  'update:openId': [id: string | null]
  'open-change': [id: string | null, step?: CostStep]
}>()

const id = useId()

const modeState = ref<CostMode>(props.defaultMode)
const mode = computed(() => props.mode ?? modeState.value)
function setMode(m: CostMode) {
  if (m === mode.value) return
  modeState.value = m
  emit('update:mode', m)
}

const collapsedState = ref<string[]>([...props.defaultCollapsed])
const collapsed = computed(() => new Set(props.collapsed ?? collapsedState.value))
function setCollapsed(next: Set<string>) {
  collapsedState.value = [...next]
  emit('update:collapsed', [...next])
}
function fold(stepId: string, folded: boolean) {
  const next = new Set(collapsed.value)
  if (folded) next.add(stepId)
  else next.delete(stepId)
  setCollapsed(next)
}

const openState = ref<string | null>(props.defaultOpenId)
const openId = computed(() => (props.openId !== undefined ? props.openId : openState.value))

const rows = computed(() => flatten(props.steps))
const byId = computed(() => new Map(rows.value.map(r => [r.step.id, r])))
const isHidden = (r: CostRow) => r.path.some(p => collapsed.value.has(p))
const visible = computed(() => rows.value.filter(r => !isHidden(r)))

function setOpen(next: string | null) {
  openState.value = next
  emit('update:openId', next)
  emit('open-change', next, next ? byId.value.get(next)?.step : undefined)
}

// Totals and the axis
const leaves = computed(() => rows.value.filter(r => !r.step.children?.length))
const total = computed(() => {
  let cost = 0
  let tin = 0
  let tout = 0
  for (const r of rows.value) {
    const s = r.step
    cost += Number.isFinite(s.cost) ? s.cost! : 0
    tin += Number.isFinite(s.tokensIn) ? s.tokensIn! : 0
    tout += Number.isFinite(s.tokensOut) ? s.tokensOut! : 0
  }
  return { cost, tin, tout, tokens: tin + tout }
})
const top = computed(() => {
  let best: CostRow | null = null
  for (const r of leaves.value) if ((r.cost ?? 0) > 0 && (!best || r.cost! > best.cost!)) best = r
  return best
})
// A lone step is not "the most expensive" of anything yet
const topMark = computed(() => (rows.value.length > 1 ? top.value?.step.id : undefined))
const runStatus = computed<CostStatus>(() => {
  if (props.status) return props.status
  return rows.value.some(r => r.step.status === 'running') ? 'running' : 'done'
})
const live = computed(() => runStatus.value === 'running')

const max = computed(() => {
  // The running sum can peak above the total when credits come later
  let peak = 0
  for (const r of rows.value) {
    const own = mode.value === 'cost' ? (r.cost ?? 0) : (r.tokensIn ?? 0) + (r.tokensOut ?? 0)
    peak = Math.max(peak, r.at[mode.value] + Math.max(0, own), r.at[mode.value])
  }
  // Cents only: the axis never ends below $0.10
  return mode.value === 'cost' ? Math.max(0.1, niceMax(peak)) : niceMax(peak || 1000)
})
const ticks = computed(() => {
  const step = niceStep(max.value)
  const out: number[] = []
  for (let v = 0; v < max.value - step * 0.01; v += step) out.push(+v.toPrecision(12))
  return out
})
function tickLabel(v: number) {
  return mode.value === 'cost' ? props.formatCost(v) : formatTokens(v)
}

function measure(r: CostRow) {
  return mode.value === 'cost' ? (r.cost ?? 0) : (r.tokensIn ?? 0) + (r.tokensOut ?? 0)
}
function bar(r: CostRow) {
  const start = r.at[mode.value]
  const v = measure(r)
  const a = Math.min(start, start + v)
  return { x: (a / max.value) * 100, w: (Math.abs(v) / max.value) * 100 }
}
const vGlide = glider(600, 'cubic-bezier(0.22, 1, 0.36, 1)')
const vStream = streamGlider(600, 'cubic-bezier(0.22, 1, 0.36, 1)')
const vPlace = streamGlider(0)
// The output tokens' share, marked at the bar's end in the tokens view
function outShare(r: CostRow) {
  if (mode.value !== 'tokens') return '0%'
  const all = (r.tokensIn ?? 0) + (r.tokensOut ?? 0)
  return all > 0 ? `${((r.tokensOut ?? 0) / all) * 100}%` : '0%'
}

const dash = '–'
function show(v: number | null, f: (n: number) => string) {
  return v == null ? dash : f(v)
}
const calm = calmTexts()
const label = (r: CostRow) => calm(r.step.id, r.step.status, () => labelOf(r))
function labelOf(r: CostRow) {
  const s = r.step
  const parts = [s.name, KIND[s.kind].label, s.status === 'running' ? 'running' : s.status === 'failed' ? 'failed' : 'done']
  if (r.cost != null) parts.push(props.formatCost(r.cost))
  if (r.tokensIn != null || r.tokensOut != null) parts.push(`${formatTokens(r.tokensIn ?? 0)} tokens in, ${formatTokens(r.tokensOut ?? 0)} out`)
  if (r.duration != null) parts.push(formatMs(r.duration))
  return parts.join(', ')
}

// Roving focus over the visible rows
const focusId = ref<string | null>(null)
const rowEls = new Map<string, HTMLElement>()
function setRowEl(stepId: string, el: unknown) {
  if (el instanceof HTMLElement) rowEls.set(stepId, el)
  else rowEls.delete(stepId)
}
const tabId = computed(() => (focusId.value && visible.value.some(r => r.step.id === focusId.value) ? focusId.value : visible.value[0]?.step.id ?? null))
function focusRow(stepId: string) {
  focusId.value = stepId
  nextTick(() => rowEls.get(stepId)?.focus())
}

function onKey(e: KeyboardEvent, r: CostRow) {
  const list = visible.value
  const i = list.findIndex(x => x.step.id === r.step.id)
  const isAgent = !!r.step.children?.length
  const go = (k: number) => {
    const t = list[Math.max(0, Math.min(list.length - 1, k))]
    if (t) focusRow(t.step.id)
  }
  if (e.target !== e.currentTarget && e.key !== 'Escape') return
  switch (e.key) {
    case 'ArrowDown': go(i + 1); break
    case 'ArrowUp': go(i - 1); break
    case 'Home': go(0); break
    case 'End': go(list.length - 1); break
    case 'ArrowRight':
      if (isAgent && collapsed.value.has(r.step.id)) fold(r.step.id, false)
      else if (isAgent) go(i + 1)
      else return
      break
    case 'ArrowLeft':
      if (isAgent && !collapsed.value.has(r.step.id)) fold(r.step.id, true)
      else if (r.parent) focusRow(r.parent)
      else return
      break
    case 'Enter':
    case ' ':
      setOpen(openId.value === r.step.id ? null : r.step.id)
      break
    case 'Escape':
      if (openId.value !== r.step.id) return
      setOpen(null)
      focusRow(r.step.id)
      break
    default: return
  }
  e.preventDefault()
}

function onRowClick(r: CostRow) {
  focusId.value = r.step.id
  setOpen(openId.value === r.step.id ? null : r.step.id)
}

function jumpToTop() {
  const t = top.value
  if (!t) return
  if (t.path.some(p => collapsed.value.has(p))) {
    const next = new Set(collapsed.value)
    t.path.forEach(p => next.delete(p))
    setCollapsed(next)
  }
  setOpen(t.step.id)
  focusRow(t.step.id)
}

// Long details are a tab stop so the keyboard can scroll them
const scrollable = ref<Record<string, boolean>>({})
function measureBox(el: unknown, key: string) {
  if (!(el instanceof HTMLElement)) return
  const can = el.scrollHeight > el.clientHeight + 1
  if (scrollable.value[key] !== can) scrollable.value = { ...scrollable.value, [key]: can }
}

const announce = ref('')
watch(runStatus, s => (announce.value = `Run ${RUN[s].label.toLowerCase()}`))
</script>

<template>
  <div
    class="cwf @container w-full min-w-0 overflow-hidden rounded-xl bg-(--cwf-card) text-[13px] leading-5 text-(--cwf-fg2) shadow-(--cwf-shadow)"
    role="group"
    :aria-labelledby="`${id}-title`"
  >
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <!-- Bar -->
    <div class="flex items-center gap-2 border-b border-(--cwf-line) py-2.5 pr-3 pl-4">
      <span class="relative h-3.5 w-4 shrink-0 text-(--cwf-icon)" aria-hidden="true">
        <UIcon name="i-simple-icons-googlegemini" class="absolute top-[0.5px] left-[3.5px] size-[10.8px]" />
        <span class="absolute top-[10.4px] left-[11.4px] size-[2px] rounded-full bg-current opacity-55" />
      </span>
      <span :id="`${id}-title`" class="shrink-0 font-medium text-(--cwf-fg-strong)">{{ title }}</span>
      <span v-if="task" class="min-w-0 flex-1 truncate text-(--cwf-fg3)">{{ task }}</span>
      <span v-else class="flex-1" />
      <span class="relative grid shrink-0 grid-cols-2 rounded-[7px] bg-(--cwf-tint) p-0.5" role="group" aria-label="Measure">
        <span
          class="absolute inset-y-0.5 left-0.5 w-[calc(50%-2px)] rounded-[5px] bg-(--cwf-card) shadow-(--cwf-shadow) transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          :class="mode === 'tokens' && 'translate-x-full'"
          aria-hidden="true"
        />
        <button
          v-for="m in (['cost', 'tokens'] as const)"
          :key="m"
          type="button"
          class="cwf-focus relative h-6 rounded-[5px] px-2.5 text-[12px] leading-4 font-medium transition-colors pointer-coarse:h-9"
          :class="mode === m ? 'text-(--cwf-fg)' : 'text-(--cwf-fg2) hover:text-(--cwf-fg)'"
          :aria-pressed="mode === m"
          @click="setMode(m)"
        >
          {{ m === 'cost' ? 'Cost' : 'Tokens' }}
        </button>
      </span>
      <span class="inline-flex h-5 shrink-0 items-center gap-[5px] rounded-[5px] px-[7px] text-[12px] leading-4 font-medium" :class="RUN[runStatus].class">
        <span v-if="live" class="cwf-pulse size-1.5 rounded-full bg-current" />
        {{ RUN[runStatus].label }}
      </span>
    </div>

    <!-- Totals -->
    <dl class="m-0 grid grid-cols-[1fr_1fr_1.4fr] border-b border-(--cwf-line) py-3 @max-[520px]:grid-cols-2">
      <div class="flex min-w-0 flex-col gap-0.5 pr-4 pl-[22px]">
        <dt class="cwf-cap">
          Total cost
        </dt>
        <dd class="m-0 text-[15px] leading-6 font-medium text-(--cwf-fg)">
          <span class="tabular-nums" :class="live && 'cwf-shimmer'">{{ formatCost(total.cost) }}</span>
        </dd>
      </div>
      <div class="flex min-w-0 flex-col gap-0.5 border-l border-(--cwf-line) px-4">
        <dt class="cwf-cap">
          Total tokens
        </dt>
        <dd class="m-0 flex items-baseline gap-2 truncate text-[15px] leading-6 font-medium text-(--cwf-fg)">
          <span class="tabular-nums" :class="live && 'cwf-shimmer'">{{ formatTokens(total.tokens) }}</span>
          <span class="truncate text-[12px] leading-4 font-normal text-(--cwf-fg3) tabular-nums">{{ formatTokens(total.tin) }} in · {{ formatTokens(total.tout) }} out</span>
        </dd>
      </div>
      <div class="flex min-w-0 flex-col gap-0.5 border-l border-(--cwf-line) px-4 @max-[520px]:col-span-2 @max-[520px]:mt-3 @max-[520px]:border-t @max-[520px]:border-l-0 @max-[520px]:pt-3">
        <dt class="cwf-cap">
          Most expensive
        </dt>
        <dd class="m-0 flex min-w-0 text-[15px] leading-6 font-medium text-(--cwf-fg)">
          <button
            v-if="top"
            type="button"
            class="cwf-focus -mx-1.5 flex max-w-full min-w-0 items-baseline gap-2 rounded-md px-1.5 text-left transition-colors hover:bg-(--cwf-tint)"
            @click="jumpToTop"
          >
            <span class="truncate">{{ top.step.name }}</span>
            <span class="shrink-0 text-[12px] leading-4 font-normal text-(--cwf-fg3) tabular-nums">{{ formatCost(top.cost!) }}</span>
          </button>
          <span v-else>–</span>
        </dd>
      </div>
    </dl>

    <div class="relative">
      <!-- Axis: grid lines and tick labels over the heads and rows -->
      <div class="cwf-grid pointer-events-none absolute inset-0 @max-[520px]:hidden" aria-hidden="true">
        <div class="relative col-start-2">
          <span
            v-for="(t, k) in ticks"
            :key="t"
            v-glide="{ x: (t / max) * 100 }"
            class="absolute inset-y-0 w-[0.5px]"
            :class="k === 0 ? 'bg-(--cwf-axis)' : 'bg-(--cwf-grid)'"
            :style="{ left: `${(t / max) * 100}%` }"
          >
            <span class="absolute top-[7px] left-1.5 text-[12px] leading-4 whitespace-nowrap text-(--cwf-fg3) tabular-nums">{{ tickLabel(t) }}</span>
          </span>
        </div>
      </div>

      <!-- Column heads -->
      <div class="cwf-grid cwf-cap h-[30px] items-center border-b border-(--cwf-line)" aria-hidden="true">
        <span class="pl-1.5 @max-[520px]:hidden">Step</span>
        <span class="@max-[520px]:hidden" />
        <span class="text-right @max-[720px]:hidden">In</span>
        <span class="text-right @max-[720px]:hidden">Out</span>
        <span class="text-right @max-[520px]:hidden">
          <span class="@max-[720px]:hidden">Cost</span>
          <span class="hidden @max-[720px]:inline">{{ mode === 'tokens' ? 'Tokens' : 'Cost' }}</span>
        </span>
        <span class="text-right @max-[520px]:hidden">Time</span>
      </div>

      <!-- Rows -->
      <div class="overflow-auto" :style="maxHeight ? { maxHeight: `${maxHeight}px` } : undefined">
        <p v-if="!rows.length" class="m-0 py-6 text-center text-[12px] text-(--cwf-fg3)">
          Waiting for the first step…
        </p>
        <ul v-else class="relative m-0 list-none p-0" role="tree" :aria-labelledby="`${id}-title`">
          <li
            v-for="r in rows"
            :key="r.step.id"
            class="cwf-fold grid"
            :class="isHidden(r) ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]'"
            :inert="isHidden(r) || undefined"
            role="none"
          >
            <div
              :ref="el => setRowEl(r.step.id, el)"
              role="treeitem"
              class="cwf-item min-h-0 overflow-hidden outline-none"
              :aria-level="r.depth + 1"
              :aria-expanded="r.step.children?.length ? !collapsed.has(r.step.id) : undefined"
              :aria-label="label(r)"
              :tabindex="tabId === r.step.id ? 0 : -1"
              @keydown="onKey($event, r)"
              @focus="focusId = r.step.id"
            >
              <div
                class="cwf-grid cwf-row h-8 cursor-pointer items-center transition-colors hover:bg-(--cwf-open) @max-[520px]:h-auto @max-[520px]:gap-y-1.5 @max-[520px]:py-2"
                :class="openId === r.step.id && 'bg-(--cwf-open)'"
                @click="onRowClick(r)"
              >
                <!-- Step -->
                <div class="flex h-8 min-w-0 items-center">
                  <span v-if="r.depth" class="cwf-guide h-8 shrink-0" :style="{ width: `${r.depth * 14}px` }" />
                  <span class="grid h-5 w-4 shrink-0 place-items-center rounded text-(--cwf-fg3)">
                    <button
                      v-if="r.step.children?.length"
                      type="button"
                      tabindex="-1"
                      class="grid size-4 place-items-center rounded hover:text-(--cwf-fg) pointer-coarse:size-7"
                      :aria-label="collapsed.has(r.step.id) ? `Open ${r.step.name}` : `Fold ${r.step.name}`"
                      @click.stop="fold(r.step.id, !collapsed.has(r.step.id))"
                    >
                      <UIcon name="i-hugeicons-arrow-down-01" class="cwf-chev size-3 transition-transform duration-200" :class="collapsed.has(r.step.id) && '-rotate-90'" />
                    </button>
                  </span>
                  <span class="ml-1 grid size-5 shrink-0 place-items-center rounded-[5px] bg-(--cwf-card) shadow-(--cwf-shadow)">
                    <UIcon :name="r.step.icon ?? KIND[r.step.kind].icon" class="size-3" :class="r.step.iconClass" />
                  </span>
                  <span class="ml-2 flex min-w-0 flex-1 items-baseline gap-1.5">
                    <span class="shrink-0 truncate" :class="r.step.children?.length ? 'font-medium text-(--cwf-fg-strong)' : 'text-(--cwf-fg)'">{{ r.step.name }}</span>
                    <span v-if="r.step.model || r.step.detail" class="min-w-0 truncate text-[12px] text-(--cwf-fg3)">{{ r.step.model ?? r.step.detail }}</span>
                  </span>
                  <span v-if="r.step.children?.length && collapsed.has(r.step.id)" class="cwf-pop ml-1.5 shrink-0 rounded bg-(--cwf-badge) px-[5px] text-[11px] leading-[18px] font-medium text-(--cwf-fg2) tabular-nums">+{{ r.descendants }}</span>
                  <span v-if="topMark === r.step.id" class="cwf-pop ml-1.5 shrink-0 rounded bg-(--cwf-top-bg) px-[5px] text-[10px] leading-4 font-medium tracking-[0.3px] text-(--cwf-top) uppercase">Top</span>
                  <span v-if="r.step.status === 'running' && !r.step.children?.length" class="ml-1 grid h-3 w-4 shrink-0 place-items-center">
                    <span class="cwf-spin size-3 rounded-full" />
                  </span>
                  <svg v-else-if="r.step.status === 'failed'" class="mr-0.5 ml-1 size-3 shrink-0 text-(--cwf-red)" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.925 21h-3.85c-4.63 0-6.945 0-7.799-1.506c-.853-1.506.331-3.503 2.7-7.495L6.9 8.753C9.176 4.918 10.313 3 12 3s2.824 1.918 5.1 5.753L19.023 12c2.369 3.992 3.553 5.989 2.7 7.495C20.87 21 18.555 21 13.924 21M12 9v4" /><path d="M12.125 16.75H12m.25 0a.25.25 0 1 1-.5 0a.25.25 0 0 1 .5 0" /></svg>
                </div>

                <!-- Waterfall -->
                <div class="relative h-8 self-stretch @max-[520px]:col-span-3 @max-[520px]:row-start-2 @max-[520px]:h-4" aria-hidden="true">
                  <span
                    v-stream="bar(r)"
                    class="cwf-bar absolute top-[9px] h-3.5"
                    :data-kind="r.step.status === 'failed' ? 'failed' : r.step.kind"
                    :data-open="openId === r.step.id || undefined"
                  >
                    <span class="cwf-out absolute inset-y-0 right-0" :style="{ width: outShare(r) }" />
                  </span>
                  <template v-if="r.step.status === 'running'">
                    <span v-place="bar(r)" class="cwf-bar cwf-sheen absolute top-[9px] h-3.5" />
                    <span v-stream="bar(r)" class="cwf-bar cwf-glow absolute top-[9px] h-3.5" :data-kind="r.step.kind" />
                  </template>
                </div>

                <!-- Numbers -->
                <span class="text-right text-[12px] leading-4 tabular-nums @max-[720px]:hidden"><span :class="r.step.status === 'running' && 'cwf-shimmer cwf-shimmer-soft'">{{ show(r.tokensIn, formatTokens) }}</span></span>
                <span class="text-right text-[12px] leading-4 tabular-nums @max-[720px]:hidden"><span :class="r.step.status === 'running' && 'cwf-shimmer cwf-shimmer-soft'">{{ show(r.tokensOut, formatTokens) }}</span></span>
                <span class="text-right text-[12px] leading-4 text-(--cwf-fg) tabular-nums" :class="r.step.children?.length ? 'font-medium' : undefined">
                  <span class="@max-[720px]:hidden"><span :class="r.step.status === 'running' && 'cwf-shimmer'">{{ show(r.cost, formatCost) }}</span></span>
                  <span class="hidden @max-[720px]:inline">{{ mode === 'tokens' ? show(r.tokensIn == null && r.tokensOut == null ? null : measure(r), formatTokens) : show(r.cost, formatCost) }}</span>
                </span>
                <span class="text-right text-[12px] leading-4 tabular-nums" :class="r.step.status === 'failed' && 'text-(--cwf-red)'"><span :class="r.step.status === 'running' && 'cwf-shimmer cwf-shimmer-soft'">{{ show(r.duration, formatMs) }}</span></span>
              </div>

              <!-- Details -->
              <div class="grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]" :class="openId === r.step.id ? 'grid-rows-[1fr]' : 'grid-rows-[0fr] delay-150'" :inert="openId !== r.step.id || undefined">
                <!-- Fades in as it opens; on close it fades first, then folds -->
                <div class="min-h-0 overflow-hidden transition-opacity" :class="openId === r.step.id ? 'opacity-100 delay-75 duration-200' : 'opacity-0 duration-150'">
                  <div class="grid grid-cols-2 gap-2 bg-(--cwf-open) pt-1 pr-4 pb-2.5 @max-[520px]:grid-cols-1" :style="{ paddingLeft: `${58 + r.depth * 14}px` }">
                    <div
                      v-for="(box, k) in [
                        { key: 'in', label: KIND[r.step.kind].io[0], text: r.step.input, err: false },
                        r.step.error ? { key: 'err', label: 'Error', text: r.step.error, err: true } : { key: 'out', label: KIND[r.step.kind].io[1], text: r.step.output, err: false },
                      ]"
                      :key="k"
                      class="flex min-w-0 flex-col gap-1 rounded-lg bg-(--cwf-card) px-2.5 py-2 shadow-(--cwf-shadow)"
                    >
                      <span class="cwf-cap" :class="box.err && 'text-(--cwf-red)'">{{ box.label }}</span>
                      <p
                        :ref="el => openId === r.step.id && measureBox(el, `${r.step.id}-${box.key}`)"
                        class="cwf-focus -mx-1 m-0 max-h-32 overflow-auto rounded px-1 text-[12px] leading-[18px] whitespace-pre-wrap"
                        :class="box.err ? 'text-(--cwf-red)' : box.text ? 'text-(--cwf-fg)' : 'text-(--cwf-fg3)'"
                        :tabindex="scrollable[`${r.step.id}-${box.key}`] ? 0 : undefined"
                        @keydown.esc.stop="setOpen(null); focusRow(r.step.id)"
                      >{{ box.text || (r.step.status === 'running' && box.key !== 'in' ? 'Still running…' : 'Nothing recorded') }}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<style>
.cwf-chev { --icon-stroke: 1.8; }
.cwf {
  --cwf-card: var(--ui-bg);
  --cwf-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --cwf-fg-strong: #000;
  --cwf-fg: rgb(0 0 0 / 0.88);
  --cwf-fg2: rgb(0 0 0 / 0.61);
  --cwf-fg3: rgb(0 0 0 / 0.45);
  --cwf-line: rgb(0 0 0 / 0.06);
  --cwf-axis: rgb(0 0 0 / 0.1);
  --cwf-grid: rgb(0 0 0 / 0.043);
  --cwf-guide: rgb(0 0 0 / 0.08);
  --cwf-tint: rgb(0 0 0 / 0.04);
  --cwf-badge: rgb(0 0 0 / 0.06);
  --cwf-open: rgb(0 0 0 / 0.03);
  --cwf-icon: rgb(0 96 226 / 0.765);
  --cwf-live: rgb(0 96 226 / 0.765);
  --cwf-live-bg: rgb(0 119 255 / 0.1);
  --cwf-done: rgb(0 125 46 / 0.88);
  --cwf-done-bg: rgb(0 164 51 / 0.098);
  --cwf-top: rgb(178 94 0);
  --cwf-top-bg: rgb(255 156 0 / 0.16);
  --cwf-red: rgb(215 36 0 / 0.855);
  --cwf-failed-bg: rgb(245 43 0 / 0.094);
  /* How much the band takes away: from the full text colour and from the muted one */
  --cwf-veil: 0.602;
  --cwf-veil-soft: 0.426;
  --cwf-llm: 166 81 240;
  --cwf-tool: 20 179 240;
  --cwf-agent: 0 0 0;
  --cwf-err: 240 68 56;
}
.dark .cwf {
  --cwf-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --cwf-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --cwf-fg-strong: #fff;
  --cwf-fg: rgb(255 255 255 / 0.9);
  --cwf-fg2: rgb(255 255 255 / 0.62);
  --cwf-fg3: rgb(255 255 255 / 0.45);
  --cwf-line: rgb(255 255 255 / 0.08);
  --cwf-axis: rgb(255 255 255 / 0.12);
  --cwf-grid: rgb(255 255 255 / 0.05);
  --cwf-guide: rgb(255 255 255 / 0.1);
  --cwf-tint: rgb(255 255 255 / 0.06);
  --cwf-badge: rgb(255 255 255 / 0.08);
  --cwf-open: rgb(255 255 255 / 0.035);
  --cwf-icon: rgb(79 176 254);
  --cwf-live: rgb(112 184 255);
  --cwf-live-bg: rgb(0 119 255 / 0.227);
  --cwf-done: rgb(95 200 138);
  --cwf-done-bg: rgb(0 240 74 / 0.12);
  --cwf-top: rgb(255 179 92);
  --cwf-top-bg: rgb(251 106 0 / 0.145);
  --cwf-red: rgb(255 138 122);
  --cwf-failed-bg: rgb(255 53 35 / 0.17);
  --cwf-veil: 0.611;
  --cwf-veil-soft: 0.435;
  --cwf-llm: 185 138 240;
  --cwf-tool: 92 198 238;
  --cwf-agent: 255 255 255;
  --cwf-err: 255 107 95;
}
.cwf-cap {
  font-size: 10px;
  line-height: 16px;
  font-weight: 500;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  color: var(--cwf-fg3);
}
.cwf-grid {
  display: grid;
  grid-template-columns: minmax(0, 19fr) minmax(0, 21fr) 44px 44px 52px 50px;
  column-gap: 12px;
  padding: 0 16px 0 10px;
}
@container (max-width: 720px) {
  .cwf-grid { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 60px 50px; }
}
@container (max-width: 520px) {
  .cwf-grid { grid-template-columns: minmax(0, 1fr) 60px 50px; padding: 0 16px; }
}
.cwf-guide {
  background: repeating-linear-gradient(90deg, transparent 0 7.75px, var(--cwf-guide) 7.75px 8.25px, transparent 8.25px 14px);
}
.cwf-bar {
  --c: var(--cwf-llm);
  --bg: 0.1;
  --ring: 0.3;
  --out: 0.2;
  --sel: 0.72;
  min-width: 2px;
  border-radius: 4px;
  background: rgb(var(--c) / var(--bg));
  box-shadow: inset 0 0 0 0.5px rgb(var(--c) / var(--ring));
  overflow: hidden;
  transform-origin: left;
  animation: cwf-grow 520ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
.cwf-bar[data-kind='tool'] { --c: var(--cwf-tool); --bg: 0.085; --ring: 0.28; --out: 0.17; }
.cwf-bar[data-kind='agent'] { --c: var(--cwf-agent); --bg: 0.043; --ring: 0.1; --out: 0.06; border-radius: 3px; }
.cwf-bar[data-kind='failed'] { --c: var(--cwf-err); --ring: 0.34; --out: 0.16; background: var(--cwf-failed-bg); }
.dark .cwf-bar { --bg: 0.16; --ring: 0.38; --out: 0.22; --sel: 0.8; }
.dark .cwf-bar[data-kind='tool'] { --bg: 0.13; --ring: 0.34; --out: 0.2; }
.dark .cwf-bar[data-kind='agent'] { --bg: 0.07; --ring: 0.14; --out: 0.08; }
.dark .cwf-bar[data-kind='failed'] { --ring: 0.4; --out: 0.2; }
.cwf-bar[data-open] { box-shadow: inset 0 0 0 1px rgb(var(--c) / var(--sel)); }
.cwf-out { background: rgb(var(--c) / var(--out)); transition: width 600ms cubic-bezier(0.22, 1, 0.36, 1); }
/* Over a running bar, next to it: anything animated inside a gliding bar would be worked out on every frame */
.cwf-bar:is(.cwf-sheen, .cwf-glow) { box-shadow: none; }
.cwf-bar.cwf-sheen { background: none; }
.cwf-sheen::before {
  content: '';
  position: absolute;
  inset: 0 50% 0 0;
  background: linear-gradient(90deg, transparent, var(--cwf-card), transparent);
  opacity: 0.7;
  animation: cwf-sheen 1.6s linear infinite;
}
.cwf-bar.cwf-glow {
  background: linear-gradient(90deg, transparent, rgb(var(--c) / var(--ring)));
  animation: cwf-grow 520ms cubic-bezier(0.22, 1, 0.36, 1) backwards, cwf-pulse 1.6s ease-in-out infinite;
}
/* The band is a strip in the card's colour over the text: only that strip moves */
.cwf-shimmer { position: relative; display: inline-block; clip-path: inset(0); }
.cwf-shimmer::after {
  content: '';
  position: absolute;
  inset: 0 auto 0 -375%;
  width: 475%;
  background: linear-gradient(90deg, transparent 38%, var(--cwf-card) 50%, transparent 62%) 100% 0 / 52.6316% 100% no-repeat;
  opacity: var(--cwf-veil);
  pointer-events: none;
  animation: cwf-shimmer 1.8s linear infinite;
}
.cwf-shimmer-soft::after { opacity: var(--cwf-veil-soft); }
.cwf-spin {
  border: 1.5px solid color-mix(in srgb, var(--cwf-live) 22%, transparent);
  border-top-color: var(--cwf-live);
  border-right-color: var(--cwf-live);
  animation: cwf-rotate 0.9s linear infinite;
}
.cwf-pulse { animation: cwf-pulse 1.6s ease-in-out infinite; }
.cwf-pop { animation: cwf-pop 260ms cubic-bezier(0.22, 1, 0.36, 1); }
.cwf-fold {
  transition: grid-template-rows 320ms cubic-bezier(0.22, 1, 0.36, 1);
  animation: cwf-in 400ms cubic-bezier(0.22, 1, 0.36, 1);
}
.cwf-item:focus-visible > .cwf-row { box-shadow: inset 0 0 0 2px var(--ui-primary); }
.cwf-focus:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
@keyframes cwf-in { from { grid-template-rows: 0fr; opacity: 0; transform: translateY(-4px); } }
@keyframes cwf-grow { from { transform: scaleX(0); } }
@keyframes cwf-sheen { from { transform: translateX(-100%); } to { transform: translateX(200%); } }
@keyframes cwf-shimmer { to { transform: translateX(78.9474%); } }
@keyframes cwf-pulse { 50% { opacity: 0.45; } }
@keyframes cwf-rotate { to { transform: rotate(360deg); } }
@keyframes cwf-pop { from { opacity: 0; transform: scale(0.9); } }
@media (prefers-reduced-motion: reduce) {
  .cwf *, .cwf *::before, .cwf *::after { transition: none !important; animation: none !important; }
}
</style>

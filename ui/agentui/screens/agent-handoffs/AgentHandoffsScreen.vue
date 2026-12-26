<script lang="ts">
import type { ShellNavItem } from '../app-shell/shell'

const NAV: ShellNavItem[] = [
  { label: 'Overview', icon: 'i-hugeicons-dashboard-square-01' },
  { label: 'Agents', icon: 'i-hugeicons-user-multiple' },
  { label: 'Runs', icon: 'i-hugeicons-play-circle' },
  { label: 'Workflows', icon: 'i-hugeicons-flow-connection' },
  { label: 'Tools', icon: 'i-hugeicons-wrench-01' },
]
const ROW_STATE: Record<string, string> = {
  active: 'In progress',
  done: 'Handed over',
  waiting: 'Waiting for you',
  failed: 'Failed',
  skipped: 'Skipped',
}
// One step of the sample run, in ms
const BEAT = 2600
const MIN_TABLE = 120
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { DropdownMenuItem } from '@nuxt/ui'
import AppShell from '../app-shell/AppShell.vue'
import type { ShellUser } from '../app-shell/shell'
import HandoffSwimlanes from '../../agents/handoff-swimlanes/HandoffSwimlanes.vue'
import AgentMark from '../../agents/handoff-swimlanes/AgentMark.vue'
import { PALETTE, type SwimLane, type SwimStatus, type SwimTask } from '../../agents/handoff-swimlanes/handoff-swimlanes'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import type { ArhStep, ArhTask } from './handoffs'

const props = withDefaults(defineProps<{
  title?: string
  runId?: string
  lanes: SwimLane[]
  tasks: ArhTask[]
  /** The run step by step; the screen plays them and holds at an approval */
  steps?: ArhStep[]
  /** Pins the run to one step instead of playing it */
  step?: number
  loading?: boolean
  empty?: boolean
  workspace?: string
  user?: ShellUser
  active?: string
}>(), { title: 'Ship the billing fix', active: 'Runs' })

const emit = defineEmits<{
  approve: [task: SwimTask]
  reject: [task: SwimTask]
  stop: []
  navigate: [label: string]
}>()

// --- The run: pinned, played from steps, or the tasks' own statuses
const played = ref(0)
const stopped = ref(false)
const at = computed(() => props.step ?? played.value)
let timer: ReturnType<typeof setTimeout> | undefined
const reduced = ref(false)
function schedule() {
  clearTimeout(timer)
  const steps = props.steps
  if (!steps?.length || props.step != null || stopped.value) return
  const cur = steps[played.value]
  // Holds at an approval and at the end
  if (cur?.waiting?.length || played.value >= steps.length - 1) return
  timer = setTimeout(() => {
    played.value++
    schedule()
  }, cur?.ms ?? BEAT)
}
onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // With reduced motion the run holds at its first approval instead of playing
  if (reduced.value && props.steps) played.value = Math.max(0, props.steps.findIndex(s => s.waiting?.length))
  else schedule()
})
onBeforeUnmount(() => clearTimeout(timer))

const tasks = computed<ArhTask[]>(() => {
  const s = props.steps?.[at.value]
  if (!s) return props.tasks
  const status = (id: string): SwimStatus => {
    if (stopped.value && s.active.includes(id)) return 'skipped'
    if (s.done.includes(id)) return 'done'
    if (s.failed?.includes(id)) return 'failed'
    if (s.waiting?.includes(id)) return 'waiting'
    if (s.active.includes(id)) return 'active'
    return 'queued'
  }
  return props.tasks.map(t => ({ ...t, status: status(t.id) }))
})

const runState = computed(() => {
  if (stopped.value) return 'Stopped'
  if (tasks.value.some(t => t.status === 'waiting')) return 'Waiting for you'
  const end = tasks.value.find(t => t.kind === 'end')
  if (end ? end.status === 'done' : tasks.value.length && tasks.value.filter(t => t.kind !== 'start').every(t => t.status === 'done' || t.status === 'skipped')) return 'Shipped'
  return 'Running'
})

function approve(task: SwimTask) {
  emit('approve', task)
  if (props.step == null && props.steps) {
    played.value = Math.min(props.steps.length - 1, played.value + 1)
    schedule()
  }
}
function reject(task: SwimTask) {
  emit('reject', task)
  stop()
}
function stop() {
  stopped.value = true
  clearTimeout(timer)
  emit('stop')
}
function restart() {
  stopped.value = false
  played.value = 0
  schedule()
}

// --- Handoffs: one row per edge into a started task, newest first
const laneIndex = computed(() => new Map(props.lanes.map((l, i) => [l.id, i])))
function laneColor(id: string) {
  const i = laneIndex.value.get(id) ?? 0
  const l = props.lanes[i]
  if (l?.color) return l.color
  if (l?.kind === 'person') return 'var(--as-ink)'
  if (l?.kind === 'tool') return 'var(--as-muted)'
  return PALETTE[props.lanes.slice(0, i).filter(x => (x.kind ?? 'agent') === 'agent').length % PALETTE.length]!
}
type Row = { key: string, from: ArhTask, to: ArhTask, status: SwimStatus, order: number, ask?: boolean }
const rows = computed<Row[]>(() => {
  const list = tasks.value
  const byId = new Map(list.map(t => [t.id, t]))
  const out: Row[] = []
  list.forEach((t, i) => {
    if (t.kind === 'start' || !t.status || t.status === 'queued') return
    const after = t.after ?? (i > 0 ? [list[i - 1]!.id] : [])
    for (const a of after) {
      const p = byId.get(a)
      if (p) out.push({ key: `${p.id}-${t.id}`, from: p, to: t, status: t.status, order: i })
    }
  })
  out.sort((a, b) => (b.to.at ?? '').localeCompare(a.to.at ?? '') || b.order - a.order)
  // The first handoff into a waiting task asks for the decision; the others just wait
  const asked = new Set<string>()
  for (const r of out) {
    if (r.status !== 'waiting' || asked.has(r.to.id)) continue
    asked.add(r.to.id)
    r.ask = true
  }
  return out
})
const STEP_STATE: Record<string, string> = { done: 'Done', failed: 'Failed', waiting: 'Waiting', active: 'In progress', skipped: 'Skipped', queued: 'Queued' }
// Opens the task's card in the diagram
function showInDiagram(t: ArhTask) {
  const box = [...(diagram.value?.querySelectorAll<HTMLElement>('button[aria-label]') ?? [])].find(b => b.getAttribute('aria-label')!.startsWith(t.title))
  box?.click()
}
const laneName = (id: string) => props.lanes.find(l => l.id === id)?.name ?? id
const laneOf = (id: string) => props.lanes.find(l => l.id === id)

const openRow = ref<string | null>(null)
const focusRow = ref<string | null>(null)
const rowStop = computed(() => (rows.value.some(r => r.key === focusRow.value) ? focusRow.value : rows.value[0]?.key))
const rowEls = new Map<string, HTMLElement>()
function setRowEl(key: string, el: unknown) {
  if (el instanceof HTMLElement) rowEls.set(key, el)
  else rowEls.delete(key)
}
function onRowKey(e: KeyboardEvent, r: Row) {
  const i = rows.value.findIndex(x => x.key === r.key)
  if (e.key === 'Enter' || e.key === ' ') {
    if (e.target !== e.currentTarget) return
    e.preventDefault()
    openRow.value = openRow.value === r.key ? null : r.key
    return
  }
  const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
  if (!d) return
  e.preventDefault()
  const next = rows.value[Math.max(0, Math.min(rows.value.length - 1, i + d))]
  if (!next) return
  focusRow.value = next.key
  rowEls.get(next.key)?.focus()
}
const rowLabel = (r: Row) => `${laneName(r.from.lane)} to ${laneName(r.to.lane)}: ${r.from.output ?? r.from.title}, ${r.ask ? 'Needs you' : ROW_STATE[r.status] ?? r.status}${r.to.at ? `, ${r.to.at}` : ''}${openRow.value === r.key ? ', open' : ''}`

// --- The line between diagram and handoffs: more or less room for the handoffs
const panel = useTemplateRef<HTMLElement>('panel')
const diagram = useTemplateRef<HTMLElement>('diagram')
const natural = ref(0)
const extra = ref(0)
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(() => {
    const inner = diagram.value?.firstElementChild as HTMLElement | null
    if (inner) natural.value = inner.scrollHeight
  })
  const inner = diagram.value?.firstElementChild
  if (inner) ro.observe(inner)
})
onBeforeUnmount(() => ro?.disconnect())

// The original's phone layout follows the shell's width (600px and below)
const phone = ref(false)
let shellRo: ResizeObserver | undefined
onMounted(() => {
  const shell = panel.value?.closest('.as-root')
  if (!shell) return
  shellRo = new ResizeObserver(([e]) => (phone.value = !!e && e.contentRect.width <= 600))
  shellRo.observe(shell)
})
onBeforeUnmount(() => shellRo?.disconnect())
const maxExtra = computed(() => Math.max(0, natural.value - 96))
const diagramH = computed(() => (natural.value ? `${Math.max(96, natural.value - extra.value)}px` : undefined))
let drag: { y: number, start: number } | null = null
function onGripDown(e: PointerEvent) {
  drag = { y: e.clientY, start: extra.value }
  ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
}
function onGripMove(e: PointerEvent) {
  if (!drag) return
  const scale = (panel.value?.getBoundingClientRect().height ?? 1) / (panel.value?.offsetHeight || 1)
  extra.value = Math.max(0, Math.min(maxExtra.value, drag.start + (drag.y - e.clientY) / scale))
}
function onGripKey(e: KeyboardEvent) {
  const step = e.shiftKey ? 48 : 12
  if (e.key === 'ArrowUp') extra.value = Math.min(maxExtra.value, extra.value + step)
  else if (e.key === 'ArrowDown') extra.value = Math.max(0, extra.value - step)
  else if (e.key === 'Home') extra.value = maxExtra.value
  else if (e.key === 'End') extra.value = 0
  else return
  e.preventDefault()
}

const menu = computed<DropdownMenuItem[][]>(() => [
  [{ type: 'label', label: props.runId ? `Run #${props.runId}` : 'Run' }],
  [
    { label: 'Copy link', icon: 'i-hugeicons-link-01', onSelect: () => { navigator.clipboard?.writeText(location.href).catch(() => {}) } },
    { label: 'Run again', icon: 'i-hugeicons-reload', onSelect: restart },
  ],
  [{ label: 'Open the workflow', icon: 'i-hugeicons-flow-connection', onSelect: () => emit('navigate', 'Workflows') }],
])
watch(() => props.steps, () => {
  played.value = 0
  schedule()
})
</script>

<template>
  <AppShell
    :active="active"
    :workspace="workspace"
    :user="user"
    :nav="NAV"
    @navigate="emit('navigate', $event)"
  >
    <div ref="panel" class="arh flex h-full min-h-0 flex-col gap-2 px-7 pt-5" :data-phone="phone || undefined">
      <header class="mb-2.5 flex h-7 shrink-0 items-center gap-2.5">
        <template v-if="loading">
          <Skeleton :width="160" :height="12" />
          <span class="flex-1" />
          <Skeleton :width="90" :height="28" :radius="6" />
        </template>
        <template v-else>
          <h1 class="truncate text-[15px]/6 font-medium text-(--as-strong)" dir="auto" :title="title">
            {{ title }}
          </h1>
          <span class="sr-only" role="status">{{ runState }}</span>
          <span class="flex-1" />
          <button v-if="!stopped && runState !== 'Shipped'" type="button" class="arh-ring arh-stop-btn as-card flex h-7 items-center gap-1.5 rounded-md px-2.5 text-(--as-ink)" aria-label="Stop run" @click="stop">
            <UIcon name="i-hugeicons-stop-circle" class="size-4 text-(--as-muted)" /><span class="arh-stop">Stop run</span>
          </button>
          <span v-else class="arh-badge flex h-6 items-center rounded-md px-2 text-xs font-medium" :data-state="stopped ? 'stopped' : 'shipped'">{{ runState }}</span>
          <UDropdownMenu :items="menu" :content="{ align: 'end' }" :ui="{ content: 'as-vars' }">
            <button type="button" class="arh-ring as-card grid size-7 place-items-center rounded-md text-(--as-ink)" aria-label="More">
              <UIcon name="i-hugeicons-more-horizontal" class="size-4" />
            </button>
          </UDropdownMenu>
        </template>
      </header>

      <div v-if="loading" class="grid gap-3 pt-2" aria-busy="true">
        <span v-for="i in 7" :key="i" class="flex items-center gap-3"><Skeleton :width="90" :height="10" /><Skeleton :width="80 + (i * 47) % 160" :height="28" :radius="6" :style="{ marginLeft: `${(i * 83) % 500}px` }" /></span>
        <Skeleton width="100%" :height="10" class="mt-6" />
        <Skeleton v-for="i in 3" :key="`r${i}`" width="100%" :height="32" :radius="6" />
      </div>

      <div v-else-if="empty" class="grid min-h-0 flex-1 place-items-center pb-16">
        <EmptyState bare icon="i-hugeicons-flow-connection" title="The run hasn't started" text="When it does, every agent, person and tool shows up here as a lane, with each handoff below." class="max-w-[380px]" />
      </div>

      <div v-else class="flex min-h-0 flex-1 flex-col">
        <div ref="diagram" class="shrink-0 overflow-y-auto [--hs-surface:var(--as-main)]" :class="phone ? 'ml-3 pr-6' : '-ml-0.5 pr-2.5'" :style="{ height: diagramH }">
          <HandoffSwimlanes
            bare
            :title="title"
            :lanes="lanes"
            :tasks="tasks"
            :lane-height="50"
            :on-approve="approve"
            :on-reject="reject"
          />
        </div>

        <div class="relative min-h-0 flex-1" :class="phone ? 'mt-5' : 'mt-3'">
          <div
            class="arh-grip absolute inset-x-[-28px] -top-1 z-[2] h-[9px] cursor-row-resize"
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize the handoffs"
            :aria-valuenow="Math.round(extra)"
            :aria-valuemin="0"
            :aria-valuemax="Math.round(maxExtra)"
            tabindex="0"
            @pointerdown="onGripDown"
            @pointermove="onGripMove"
            @pointerup="drag = null"
            @dblclick="extra = 0"
            @keydown="onGripKey"
          />
          <div class="arh-table -mx-5 flex h-full flex-col overflow-y-auto px-3 pt-0.5 pb-2" :style="{ minHeight: `${MIN_TABLE}px` }" role="table" aria-label="Handoffs">
            <div class="arh-cols arh-head grid h-8 shrink-0 items-center gap-4 px-2 text-xs text-(--as-muted)" role="row">
              <span role="columnheader">From</span>
              <span role="columnheader">To</span>
              <span role="columnheader" class="arh-what">What changed hands</span>
              <span role="columnheader" class="arh-state">State</span>
              <span role="columnheader" class="text-right">At</span>
            </div>
            <p v-if="!rows.length" class="px-2 py-6 text-(--as-muted)">
              No handoffs yet
            </p>
            <div class="grid">
              <div v-for="r in rows" :key="r.key" class="arh-item" :data-open="openRow === r.key || undefined">
                <div class="arh-item__in">
                  <div
                    :ref="el => setRowEl(r.key, el)"
                    class="arh-row arh-cols grid min-h-11 cursor-pointer items-center gap-4 rounded-md px-2 text-(--as-ink)"
                    role="row"
                    :tabindex="rowStop === r.key ? 0 : -1"
                    :aria-expanded="openRow === r.key"
                    :aria-controls="`arh-more-${r.key}`"
                    :aria-label="rowLabel(r)"
                    @click="openRow = openRow === r.key ? null : r.key"
                    @focus="focusRow = r.key"
                    @keydown="onRowKey($event, r)"
                  >
                    <span class="flex min-w-0 items-center gap-2" role="cell">
                      <UIcon v-if="laneOf(r.from.lane)?.logo" :name="laneOf(r.from.lane)!.logo!" class="size-3.5 shrink-0" />
                      <AgentMark v-else :id="r.from.lane" :color="laneColor(r.from.lane)" :pattern="laneOf(r.from.lane)?.mark" :full="laneOf(r.from.lane)?.kind === 'person'" :size="16" />
                      <span class="truncate">{{ laneName(r.from.lane) }}</span>
                    </span>
                    <span class="-ml-2.5 flex min-w-0 items-center gap-2" role="cell">
                      <UIcon name="i-hugeicons-arrow-right-01" class="size-3 shrink-0 text-(--as-muted)" />
                      <UIcon v-if="laneOf(r.to.lane)?.logo" :name="laneOf(r.to.lane)!.logo!" class="ml-1 size-3.5 shrink-0" />
                      <AgentMark v-else class="ml-1" :id="r.to.lane" :color="laneColor(r.to.lane)" :pattern="laneOf(r.to.lane)?.mark" :full="laneOf(r.to.lane)?.kind === 'person'" :working="r.status === 'active'" :size="16" />
                      <span class="truncate">{{ laneName(r.to.lane) }}</span>
                    </span>
                    <span v-if="r.ask" class="arh-what flex min-w-0 items-center gap-2" role="cell">
                      <span class="arh-badge inline-flex h-5 shrink-0 items-center px-[7px] text-xs font-medium" data-state="ask">Needs you</span>
                      <span class="truncate" dir="auto">{{ r.to.title }}</span>
                    </span>
                    <span v-else class="arh-what truncate text-(--as-muted)" role="cell" dir="auto">{{ r.from.output ?? r.from.title }}</span>
                    <span v-if="r.ask" class="arh-ask flex items-center justify-end gap-1.5" role="cell" @click.stop>
                      <button type="button" class="arh-ring arh-btn flex h-[26px] items-center gap-1 rounded-md px-[9px] text-xs font-medium" @click="reject(r.to)">
                        <UIcon name="i-hugeicons-cancel-01" class="size-3.5 text-(--as-muted)" />Reject
                      </button>
                      <button type="button" class="arh-ring arh-btn flex h-[26px] items-center gap-1 rounded-md px-[9px] text-xs font-medium" data-primary @click="approve(r.to)">
                        <UIcon name="i-hugeicons-checkmark-circle-02" class="size-3.5" />Approve
                      </button>
                    </span>
                    <template v-else>
                      <span class="arh-state" role="cell">
                        <span class="arh-badge inline-flex h-5 items-center px-[7px] text-xs font-medium" :data-state="r.status">{{ ROW_STATE[r.status] ?? r.status }}</span>
                      </span>
                      <span class="arh-at flex items-center justify-end gap-1.5 text-(--as-muted) tabular-nums" role="cell">
                        {{ r.to.at }}
                        <UIcon name="i-hugeicons-arrow-down-01" class="arh-chev size-3" />
                      </span>
                    </template>
                  </div>
                  <div :id="`arh-more-${r.key}`" class="arh-fold grid" role="row" :inert="openRow !== r.key || undefined">
                    <div class="min-h-0 overflow-hidden" role="cell">
                      <div class="arh-more pb-2">
                        <div v-for="(t, side) in [r.from, r.to]" :key="side" class="arh-step arh-cols grid h-12 items-start gap-4 px-2 py-[5px]">
                          <span class="flex min-w-0 items-center gap-2 pt-px" :data-first="!side || undefined">
                            <UIcon v-if="laneOf(t.lane)?.logo" :name="laneOf(t.lane)!.logo!" class="size-3.5 shrink-0" />
                            <AgentMark v-else :id="t.lane" :color="laneColor(t.lane)" :pattern="laneOf(t.lane)?.mark" :full="laneOf(t.lane)?.kind === 'person'" :size="16" />
                            <span class="truncate text-(--as-ink)">{{ laneName(t.lane) }}</span>
                          </span>
                          <p class="arh-step__text col-span-2 m-0 grid min-w-0">
                            <b class="truncate leading-5 font-medium text-(--as-ink)" dir="auto">{{ t.title }}</b>
                            <span v-if="t.detail" class="truncate text-xs/[18px] text-(--as-muted)" dir="auto" :title="t.detail">{{ t.detail }}</span>
                          </p>
                          <span class="arh-state">
                            <span class="arh-badge inline-flex h-5 items-center px-[7px] text-xs font-medium" :data-state="t.status === 'waiting' ? 'waiting' : t.status === 'failed' ? 'failed' : t.status === 'active' ? 'active' : 'done'">{{ STEP_STATE[t.status ?? 'done'] ?? 'Done' }}</span>
                          </span>
                          <span class="text-right leading-5 text-(--as-muted) tabular-nums">{{ t.status === 'done' ? t.duration : '' }}</span>
                        </div>
                        <div class="arh-cols mt-1 grid gap-4 px-2">
                          <button type="button" class="arh-ring arh-link col-start-2 -ml-1.5 flex h-6 w-fit items-center gap-1 rounded-[5px] px-1.5 text-xs font-medium text-(--as-ink)" @click="showInDiagram(r.to)">
                            Show in diagram<UIcon name="i-hugeicons-arrow-up-right-01" class="size-3 text-(--as-muted)" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<style>
.arh-cols { grid-template-columns: minmax(0, 0.9fr) minmax(0, 1fr) minmax(0, 1.45fr) 128px 72px; }
.arh-row { transition: background-color 0.12s; }
.arh-row:hover { background: var(--as-hover); }
.arh-item { display: grid; grid-template-rows: 1fr; border-radius: 6px; transition: background-color 0.16s; animation: arh-grow 0.46s cubic-bezier(0.32, 0.72, 0.24, 1) both; }
.arh-item__in { min-height: 0; overflow: hidden; }
.arh-item[data-open] { background: var(--as-hover); }
.arh-item[data-open] .arh-row:hover { background: transparent; }
.arh-chev { transition: transform 0.24s cubic-bezier(0.32, 0.72, 0.24, 1); }
.arh-item[data-open] .arh-chev { transform: rotate(180deg); }
.arh-ask { grid-column: span 2; }
.arh-at { justify-self: end; }
.arh-btn { background: var(--as-card); color: var(--as-ink); box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 1px 2px rgba(0, 0, 0, 0.1); transition: opacity 0.14s; }
.arh-btn[data-primary] { background: var(--as-ink); color: var(--as-card); box-shadow: none; }
.arh-btn:hover { opacity: 0.88; }
.arh-link:hover { background: var(--as-hover); }
.arh-step > [data-first] { position: relative; }
.arh-step > [data-first]::after { content: ""; position: absolute; left: 7.5px; top: 21px; height: 26px; width: 1px; background: var(--as-line-strong); }
.arh-more { opacity: 0; transform: translateY(-4px); transition: opacity 0.2s, transform 0.36s cubic-bezier(0.32, 0.72, 0.24, 1); }
.arh-item[data-open] .arh-more { opacity: 1; transform: none; transition: opacity 0.26s ease 0.08s, transform 0.36s cubic-bezier(0.32, 0.72, 0.24, 1); }
@keyframes arh-grow { from { grid-template-rows: 0fr; opacity: 0; } }
.arh-row:focus { outline: none; }
.arh-row:focus-visible { box-shadow: inset 0 0 0 2px var(--as-focus); }
.arh-item + .arh-item:not([data-open]) { box-shadow: inset 0 0.5px 0 var(--as-line); }
.arh-head { box-shadow: inset 0 -0.5px 0 var(--as-line); }
.arh-grip::after { content: ""; position: absolute; inset: 4px 0 auto; height: 1px; background: var(--as-line); transition: background-color 0.15s; }
.arh-grip:hover::after, .arh-grip:focus-visible::after { background: var(--as-accent); }
.arh-grip:focus { outline: none; }
.arh-badge { color: var(--as-muted); background: var(--as-chip); border-radius: 10px; }
.arh-badge[data-state="ask"] { color: #a15c00; background: rgba(255, 178, 36, 0.16); }
:where(.dark, [data-theme="dark"]) .arh-badge[data-state="ask"] { color: #ffb84d; background: rgba(255, 178, 36, 0.14); }
.arh-badge[data-state="active"] { color: #0070d6; background: rgba(1, 144, 254, 0.1); }
.arh-badge[data-state="waiting"] { color: #8a6a00; background: #fbf2d6; }
.arh-badge[data-state="failed"], .arh-badge[data-state="stopped"] { color: #c4320a; background: rgba(240, 68, 56, 0.1); }
.arh-badge[data-state="shipped"] { color: #1e8a4f; background: rgba(95, 200, 138, 0.18); }
:where(.dark, [data-theme="dark"]) .arh-badge[data-state="active"] { color: #4fb0fe; background: rgba(79, 176, 254, 0.14); }
:where(.dark, [data-theme="dark"]) .arh-badge[data-state="waiting"] { color: #e6c24d; background: #3b3626; }
:where(.dark, [data-theme="dark"]) .arh-badge[data-state="failed"], :where(.dark, [data-theme="dark"]) .arh-badge[data-state="stopped"] { color: #ff7a6b; background: rgba(255, 99, 105, 0.14); }
:where(.dark, [data-theme="dark"]) .arh-badge[data-state="shipped"] { color: #6fd398; background: rgba(70, 200, 120, 0.14); }
.arh-detail { background: var(--as-tray); }
.arh-fold { grid-template-rows: 0fr; transition: grid-template-rows 0.36s cubic-bezier(0.32, 0.72, 0.24, 1); }
.arh-item[data-open] .arh-fold { grid-template-rows: 1fr; }
.arh-ring:focus { outline: none; }
.arh-ring:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; }
/* The original drops State in a narrow shell or under a 680px table, and goes to three columns on phones */
.arh-table { container-type: inline-size; }
@container (max-width: 680px) { .arh-state { display: none; } .arh-cols { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.4fr) 64px; } }
.as-root[data-narrow] .arh { padding-top: 56px; }
.as-root[data-narrow] .arh-state { display: none; }
.as-root[data-narrow] .arh-cols { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.4fr) 64px; }
.as-root[data-narrow] .arh[data-phone] { gap: 12px; padding: 52px 12px 0; }
.arh[data-phone] .arh-table { margin-inline: -12px; padding-inline: 4px; }
.arh[data-phone] .arh-grip { left: -12px; right: -12px; }
.arh[data-phone] .arh-what { display: none; }
.arh[data-phone] .arh-cols { grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr) auto; column-gap: 10px; }
.arh[data-phone] .arh-stop { display: none; }
.arh[data-phone] .arh-stop-btn { width: 28px; padding: 0; justify-content: center; }
@media (prefers-reduced-motion: reduce) {
  .arh-fold, .arh-more, .arh-item, .arh-chev { transition: none !important; animation: none; }
}
</style>

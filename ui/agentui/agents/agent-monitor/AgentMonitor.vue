<script lang="ts">
import type { Component } from 'vue'

export type AgentRunState = 'idle' | 'running' | 'waiting' | 'paused' | 'finished' | 'failed' | 'cancelled'
export type AgentStepKind = 'read' | 'search' | 'edit' | 'run' | 'think' | 'web'
/** An Iconify name, an Iconify name with a colour, or a component that renders a logo */
export type AgentGlyph = string | { name: string, color?: string } | Component

export interface AgentRunStep {
  id: string
  label: string
  kind?: AgentStepKind
  /** Logo of the tool the step used */
  icon?: AgentGlyph
  state: 'queued' | 'running' | 'done' | 'failed'
  /** When the step began (ms since epoch) */
  since?: number
  /** How long it took (ms) */
  took?: number
  /** Info card: the tool's name */
  tool?: string
  /** Info card: a sentence on what happened */
  detail?: string
  /** Info card: the command it ran or the place it touched */
  output?: string
}

const KIND_ICON: Record<AgentStepKind, string> = {
  read: 'i-lucide-file-text',
  search: 'i-lucide-search',
  edit: 'i-lucide-pencil',
  run: 'i-lucide-square-terminal',
  think: 'i-lucide-brain',
  web: 'i-lucide-globe',
}

const PILL: Record<AgentRunState, { label: string, tone: string }> = {
  idle: { label: 'Idle', tone: 'idle' },
  running: { label: 'Running', tone: 'run' },
  waiting: { label: 'Needs you', tone: 'wait' },
  paused: { label: 'Paused', tone: 'idle' },
  finished: { label: 'Finished', tone: 'ok' },
  failed: { label: 'Failed', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'idle' },
}

function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}
function secs(ms: number) {
  return ms < 60000 ? `${(ms / 1000).toFixed(1)}s` : clock(ms)
}
function words(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface AgentMonitorProps {
  state?: AgentRunState
  agent?: { name: string, role?: string, mark?: AgentGlyph }
  steps?: AgentRunStep[]
  /** Overrides what the well says while running */
  current?: { label: string, kind?: AgentStepKind, icon?: AgentGlyph }
  /** When the run began (ms) */
  since?: number
  /** When it ended (ms) */
  until?: number
  /** Time spent paused (ms), left out of the clock */
  pausedFor?: number
  /** USD spent so far */
  cost?: number
  ask?: { title: string, command?: string, icon?: AgentGlyph }
  outcome?: { added?: number, removed?: number, files?: number, note?: string }
  error?: string
  /** Start folded, as the small bar */
  defaultFolded?: boolean
  /** Folded state, for v-model:folded */
  folded?: boolean
  onAllow?: () => void
  onDecline?: () => void
  onPause?: () => void
  onResume?: () => void
  onCancel?: () => void
  onRetry?: () => void
  onOpenLog?: () => void
}

const props = withDefaults(defineProps<AgentMonitorProps>(), {
  state: 'idle',
  agent: () => ({ name: 'Agent' }),
  steps: () => [],
  pausedFor: 0,
  defaultFolded: false,
  folded: undefined,
})
const emit = defineEmits<{ 'update:folded': [folded: boolean] }>()

const uid = useId()
const root = ref<HTMLElement>()

/* ---------- Fold ---------- */
const foldState = ref(props.defaultFolded)
const isFolded = computed(() => props.folded ?? foldState.value)
const foldBtn = ref<HTMLButtonElement>()
const bar = ref<HTMLButtonElement>()
function setFolded(next: boolean) {
  openInfo.value = null
  if (props.folded === undefined) foldState.value = next
  emit('update:folded', next)
  void nextTick(() => (next ? bar.value : foldBtn.value)?.focus())
}

/* ---------- Time ---------- */
const now = ref(0)
const frozen = ref<number | null>(null)
let tick: ReturnType<typeof setInterval> | undefined
const still = (s: AgentRunState) => s !== 'running' && s !== 'waiting'
onMounted(() => {
  now.value = Date.now()
  if (still(props.state)) frozen.value = now.value
  tick = setInterval(() => (now.value = Date.now()), 250)
  watch(() => props.state, (s) => {
    frozen.value = still(s) ? Date.now() : null
  })
})
onBeforeUnmount(() => clearInterval(tick))
const at = computed(() => frozen.value ?? now.value)
const elapsed = computed(() => {
  if (props.since == null || !now.value) return 0
  return Math.max(0, (props.until ?? at.value) - props.since - (props.pausedFor ?? 0))
})

/* ---------- Steps ---------- */
const list = computed(() => {
  const seen = new Set<string>()
  return props.steps.filter(s => s && !seen.has(s.id) && seen.add(s.id))
})
const running = computed(() => list.value.find(s => s.state === 'running'))
const finished = computed(() => list.value.filter(s => s.state === 'done' || s.state === 'failed'))
const rows = computed(() => finished.value.slice().reverse())
const doneCount = computed(() => finished.value.length + (running.value ? 1 : 0))
const busy = computed(() => props.state === 'running' || props.state === 'waiting')

function stepMs(s: AgentRunStep) {
  if (s.took != null) return s.took
  if (s.state === 'running' && s.since != null && now.value) return Math.max(0, at.value - s.since)
  return 0
}
function glyph(s: { icon?: AgentGlyph, kind?: AgentStepKind }): AgentGlyph {
  return s.icon ?? KIND_ICON[s.kind ?? 'think']
}
function ic(g?: AgentGlyph): { name?: string, style?: Record<string, string>, comp?: Component } {
  if (!g) return {}
  if (typeof g === 'string') return { name: g }
  if ('name' in g && typeof g.name === 'string' && !('setup' in g) && !('render' in g)) return { name: g.name, style: (g as { color?: string }).color ? { color: (g as { color: string }).color } : undefined }
  return { comp: g as Component }
}
// Logos draw in the ink colour (or their own); kind icons are faint
function glyphCls(s: { icon?: AgentGlyph }) {
  return s.icon ? 'amo-ink' : 'amo-t45'
}

const well = computed(() => {
  if (props.state === 'running' || props.state === 'paused' || props.state === 'idle') {
    const c = props.current ?? running.value
    if (c) return { key: `step:${'id' in c ? c.id : c.label}`, label: c.label, icon: glyph(c) }
    if (props.state === 'idle') return { key: 'idle', label: 'No task yet', icon: undefined }
    return { key: 'busy', label: 'Working…', icon: 'i-lucide-loader' }
  }
  return { key: props.state, label: '', icon: undefined }
})
const stepTime = computed(() => clock(elapsed.value))

// The strip: one bar per finished step and the running one, as wide as the time it took
const strip = computed(() => {
  const bars = list.value
    .filter(s => s.state !== 'queued')
    .map(s => ({ id: s.id, ms: Math.max(stepMs(s), 1), state: s.state, label: s.label }))
  return bars
})
const stripLabel = computed(() => strip.value.map(b => `${b.label}, ${b.state === 'running' ? 'running' : secs(b.ms)}`).join('; ') || 'No steps yet')

/* ---------- Cost ---------- */
const costText = computed(() => {
  if (props.cost == null) return ''
  if (props.cost > 0 && props.cost < 0.001) return '<$0.001'
  return `$${props.cost.toFixed(props.cost < 1 ? 3 : 2)}`
})
const costWords = computed(() => (props.cost == null ? '' : `${props.cost.toFixed(3)} US dollars spent`))

/* ---------- Info card ---------- */
const openInfo = ref<string | null>(null)
const hover = ref<string | null>(null)
const rowEls = ref<Record<string, HTMLElement>>({})
const scroller = ref<HTMLElement>()
const infoClose = ref<HTMLButtonElement[]>()
function setRow(id: string, el: unknown) {
  if (el) rowEls.value[id] = el as HTMLElement
  else delete rowEls.value[id]
}
function toggleInfo(id: string) {
  openInfo.value = openInfo.value === id ? null : id
  if (openInfo.value) void nextTick(() => infoClose.value?.[0]?.focus())
}
function closeInfo() {
  const id = openInfo.value
  openInfo.value = null
  if (id) void nextTick(() => rowEls.value[id]?.querySelector('button')?.focus())
}
function fromBar(id: string) {
  const row = rowEls.value[id]
  if (!row) return
  row.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  toggleInfo(id)
}
function pointBar(id: string | null) {
  hover.value = id
  if (id) rowEls.value[id]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}
const infoStep = computed(() => list.value.find(s => s.id === openInfo.value))

function onDocDown(e: PointerEvent) {
  if (!openInfo.value) return
  const t = e.target as Node
  const card = root.value?.querySelector('.amo-info')
  const row = rowEls.value[openInfo.value]
  if (card?.contains(t) || row?.contains(t)) return
  openInfo.value = null
}
onMounted(() => document.addEventListener('pointerdown', onDocDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocDown))

// Scroll fades on the step list
const fadeTop = ref(false)
const fadeBottom = ref(false)
function onScroll() {
  const el = scroller.value
  if (!el) return
  fadeTop.value = el.scrollTop > 1
  fadeBottom.value = el.scrollTop + el.clientHeight < el.scrollHeight - 1
}
onMounted(() => watch(() => rows.value.length, () => nextTick(onScroll), { immediate: true }))
function onListKey(e: KeyboardEvent) {
  if (e.target !== scroller.value) return
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    scroller.value?.scrollBy({ top: e.key === 'ArrowDown' ? 26 : -26, behavior: 'smooth' })
  }
}

/* ---------- Keyboard on the card ---------- */
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && openInfo.value) {
    e.preventDefault()
    closeInfo()
    return
  }
  if (props.state !== 'waiting' || e.target !== root.value) return
  if (e.key === 'Enter' && props.onAllow) {
    e.preventDefault()
    props.onAllow()
  }
  else if (e.key === 'Escape' && props.onDecline) {
    e.preventDefault()
    props.onDecline()
  }
}

const regionLabel = computed(() => {
  const what = props.state === 'waiting' ? props.ask?.title : props.state === 'failed' ? props.error : well.value.label
  return [props.agent.name, PILL[props.state].label, what].filter(Boolean).join(', ')
})

// Folded: the tools picked up, oldest first – the one in use last
const stack = computed(() => {
  const seen = new Map<string, { key: string, icon: AgentGlyph, step: AgentRunStep }>()
  for (const s of list.value) {
    if (s.state === 'queued' || !s.icon) continue
    const key = ic(s.icon).name ?? s.id
    seen.delete(key)
    seen.set(key, { key, icon: s.icon, step: s })
  }
  return [...seen.values()].slice(-4)
})
const foldTag = computed(() => {
  if (props.state === 'waiting') return { text: 'Needs you', tone: 'wait' }
  if (props.state === 'finished') return { text: '✓', tone: 'ok' }
  if (props.state === 'failed') return { text: 'Failed', tone: 'bad' }
  return null
})
</script>

<template>
  <div class="amo max-w-[372px] text-[13px] leading-5" :class="isFolded ? 'w-fit max-w-full' : 'w-full'">
    <!-- Folded: the small bar -->
    <button
      v-if="isFolded"
      ref="bar"
      type="button"
      class="amo-card amo-open flex h-11 max-w-full cursor-pointer items-center gap-3 rounded-[18px] pr-3.5 pl-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      :aria-label="regionLabel"
      :data-state="state"
      @click="setFolded(false)"
    >
      <span class="amo-tile grid size-7 shrink-0 place-items-center rounded-[7px]" aria-hidden="true">
        <UIcon v-if="ic(agent.mark).name" :name="ic(agent.mark).name!" :style="ic(agent.mark).style" class="amo-ink size-3.5" />
        <component :is="ic(agent.mark).comp" v-else-if="agent.mark" />
        <span v-else class="amo-ink text-[13px] font-medium">{{ agent.name.charAt(0) }}</span>
      </span>
      <span class="amo-ink min-w-0 truncate font-medium">{{ agent.name }}</span>
      <span class="ml-1 flex shrink-0 items-center" aria-hidden="true">
        <span
          v-for="(t, i) in stack"
          :key="t.key"
          class="amo-tile amo-stack relative -ml-1.5 grid size-6 place-items-center rounded-md first:ml-0"
          :class="i < stack.length - 1 && 'amo-faded'"
          :style="{ zIndex: i }"
        >
          <span class="amo-glyph grid place-items-center">
            <UIcon v-if="ic(t.icon).name" :name="ic(t.icon).name!" :style="ic(t.icon).style" class="amo-ink size-3.5" />
            <component :is="ic(t.icon).comp" v-else />
          </span>
          <span class="amo-tip pointer-events-none absolute bottom-full left-1/2 mb-1.5 rounded-md bg-inverted px-1.5 py-0.5 text-[11.5px] whitespace-nowrap text-inverted shadow-sm">{{ t.step.label }}<template v-if="t.step.took != null"> · {{ secs(t.step.took) }}</template></span>
        </span>
      </span>
      <span :key="foldTag?.text ?? 'clock'" class="amo-morph flex shrink-0 items-center gap-2">
        <span class="amo-t45 text-[12px] tabular-nums">{{ clock(elapsed) }}</span>
        <span v-if="foldTag" class="amo-pill rounded-[4px] px-1.5 text-[11px] leading-[18px] font-medium" :data-tone="foldTag.tone">{{ foldTag.text }}</span>
      </span>
    </button>

    <section
      v-else
      ref="root"
      :key="agent.name"
      class="amo-card amo-open relative w-full rounded-[14px] p-3.5 pb-2.5 outline-none focus-visible:ring-2 focus-visible:ring-primary"
      :aria-label="regionLabel"
      :data-state="state"
      :tabindex="state === 'waiting' ? 0 : -1"
      @keydown="onKey"
    >
      <!-- Head -->
      <div class="flex h-[30px] items-center">
        <span class="amo-tile grid size-[26px] shrink-0 place-items-center rounded-[7px]" aria-hidden="true">
          <UIcon v-if="ic(agent.mark).name" :name="ic(agent.mark).name!" :style="ic(agent.mark).style" class="amo-ink size-3.5" />
          <component :is="ic(agent.mark).comp" v-else-if="agent.mark" />
          <span v-else class="amo-ink text-[13px] font-medium">{{ agent.name.charAt(0) }}</span>
        </span>
        <span class="ml-2 grid min-w-0 flex-1">
          <span class="amo-ink truncate text-[13px] leading-4 font-medium">{{ agent.name }}</span>
          <span v-if="agent.role" class="amo-t45 truncate text-[11px] leading-[14px]">{{ agent.role }}</span>
        </span>
        <span
          v-if="costText"
          :key="busy ? 'live' : 'still'"
          class="ml-2 shrink-0 text-[11px] leading-[14px] tabular-nums"
          :class="busy ? 'amo-shine' : 'amo-t45 amo-morph'"
        >
          <span aria-hidden="true">{{ costText }}</span>
          <span class="sr-only">{{ costWords }}</span>
        </span>
        <span class="amo-pill ml-2 inline-flex h-[18px] shrink-0 items-center gap-[5px] overflow-hidden rounded-[4px] px-1.5" :data-tone="PILL[state].tone">
          <span class="amo-dot size-1.5 shrink-0 rounded-[2px]" :class="busy && 'amo-breathe'" aria-hidden="true" />
          <span class="relative grid overflow-hidden">
            <Transition name="amo-roll">
              <span :key="state" class="col-start-1 row-start-1 text-[11px] leading-[18px] font-medium whitespace-nowrap">{{ PILL[state].label }}</span>
            </Transition>
          </span>
        </span>
        <button
          ref="foldBtn"
          type="button"
          class="amo-t28 -mr-1 ml-1.5 grid size-[22px] shrink-0 cursor-pointer place-items-center rounded-md transition-colors hover:bg-(--amo-well) focus-visible:outline-2 focus-visible:outline-primary"
          aria-label="Fold away"
          @click="setFolded(true)"
        >
          <UIcon name="i-lucide-chevrons-down-up" class="size-3" />
        </button>
      </div>

      <!-- The well: current step, the ask, or how it ended -->
      <div
        class="amo-well relative mt-2.5 flex h-9 items-center overflow-hidden rounded-lg"
        :data-tone="state === 'waiting' ? 'wait' : undefined"
        role="status"
        aria-live="polite"
      >
        <span class="relative h-full min-w-0 flex-1 overflow-hidden">
          <Transition name="amo-roll">
            <span v-if="state === 'waiting'" key="ask" class="absolute inset-0 flex items-center gap-[7px] pl-1.5">
              <span class="amo-tile grid size-6 shrink-0 place-items-center rounded-md" aria-hidden="true">
                <UIcon v-if="!ask?.icon || ic(ask.icon).name" :name="ic(ask?.icon).name ?? 'i-lucide-hand'" :style="ic(ask?.icon).style" class="amo-ink size-3.5" />
                <component :is="ic(ask.icon).comp" v-else />
              </span>
              <span class="amo-t90 shrink-0 text-xs font-medium whitespace-nowrap">{{ ask?.title ?? 'Needs your OK' }}</span>
              <code v-if="ask?.command" class="amo-tile amo-t90 min-w-0 truncate rounded-[5px] px-1.5 font-mono text-[11px] leading-5" :title="ask.command">{{ ask.command }}</code>
            </span>
            <span v-else-if="state === 'finished'" key="finished" class="absolute inset-0 flex items-center gap-[7px] px-2.5">
              <span class="amo-t90 shrink-0 text-xs font-medium whitespace-nowrap">Finished in {{ words(elapsed) }}</span>
              <span class="amo-t45 min-w-0 truncate text-xs">
                <template v-if="outcome?.added != null"><span class="amo-ok">+{{ outcome.added }}</span> </template>
                <template v-if="outcome?.removed != null"><span class="amo-bad">−{{ outcome.removed }}</span> </template>
                <template v-if="outcome?.files != null">{{ outcome.files }} {{ outcome.files === 1 ? 'file' : 'files' }} </template>
                <template v-if="outcome?.note">{{ outcome.note }}</template>
              </span>
            </span>
            <span v-else-if="state === 'failed' || state === 'cancelled'" :key="state" class="absolute inset-0 flex items-center gap-[7px] px-2.5">
              <span class="amo-pill size-1.5 shrink-0 rounded-[2px]" :data-tone="state === 'failed' ? 'bad' : 'idle'" aria-hidden="true"><span class="amo-dot block size-full rounded-[2px] opacity-100" /></span>
              <span class="amo-t90 min-w-0 truncate text-xs font-medium">{{ state === 'failed' ? (error ?? 'The run failed') : `Cancelled after ${words(elapsed)}` }}</span>
            </span>
            <span v-else-if="!well.icon" :key="well.key" class="amo-t28 absolute inset-0 flex items-center px-2.5 text-xs">{{ well.label }}</span>
            <span v-else :key="well.key" class="absolute inset-0 flex items-center gap-[7px] pl-1.5">
              <span class="amo-tile grid size-6 shrink-0 place-items-center rounded-md" aria-hidden="true">
                <UIcon v-if="ic(well.icon).name" :name="ic(well.icon).name!" :style="ic(well.icon).style" class="size-3.5" :class="glyphCls(running ?? {})" />
                <component :is="ic(well.icon).comp" v-else />
              </span>
              <span
                class="min-w-0 truncate text-xs font-medium"
                :class="state === 'running' ? 'amo-shine' : 'amo-t90'"
                :title="well.label"
              >{{ well.label }}</span>
            </span>
          </Transition>
        </span>
        <span v-if="state !== 'finished' && state !== 'idle' && state !== 'cancelled'" :key="well.key" class="amo-t45 amo-morph shrink-0 pr-2.5 pl-2 text-xs tabular-nums">
          <span class="sr-only">Running for </span>{{ stepTime }}
        </span>
      </div>

      <!-- Time strip -->
      <div v-if="strip.length || state === 'waiting'" class="mt-3 flex h-1.5 gap-0.5" role="img" :aria-label="`Time per step: ${stripLabel}`">
        <button
          v-for="b in strip"
          :key="b.id"
          type="button"
          tabindex="-1"
          class="amo-bar relative min-w-1.5 cursor-pointer overflow-hidden rounded-[3px]"
          :data-tone="state === 'finished' ? 'ok' : b.state === 'running' ? 'run' : b.state === 'failed' ? 'bad' : (hover === b.id || openInfo === b.id) ? 'hot' : undefined"
          :class="hover && hover !== b.id && 'opacity-50'"
          :style="{ flexGrow: b.ms, flexBasis: 0 }"
          :aria-hidden="true"
          @pointerenter="pointBar(b.id)"
          @pointerleave="pointBar(null)"
          @click="b.state !== 'running' && fromBar(b.id)"
        />
        <span v-if="state === 'waiting'" class="amo-pill amo-bar w-3 shrink-0 rounded-[3px]" data-tone="wait" aria-hidden="true"><span class="amo-dot amo-breathe block size-full rounded-[3px]" /></span>
      </div>

      <!-- Finished steps, newest on top -->
      <div v-if="rows.length" class="relative mt-3">
        <div
          ref="scroller"
          class="amo-list max-h-[78px] overflow-y-auto overscroll-contain rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary"
          :class="[fadeTop && 'amo-fade-top', fadeBottom && 'amo-fade-bottom']"
          :tabindex="rows.length > 3 ? 0 : undefined"
          :aria-label="rows.length > 3 ? 'Finished steps' : undefined"
          @scroll="onScroll"
          @keydown="onListKey"
        >
          <TransitionGroup tag="ul" name="amo-row" class="m-0 list-none p-0">
            <li
              v-for="s in rows"
              :key="s.id"
              :ref="el => setRow(s.id, el)"
            >
              <button
                type="button"
                class="amo-rowbtn flex h-[26px] w-full cursor-pointer items-center gap-2 rounded-[7px] px-2 text-left text-xs transition-[opacity,background-color] duration-200 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                :class="[(hover && hover !== s.id) && 'opacity-50', openInfo === s.id && 'amo-row-open']"
                :aria-expanded="openInfo === s.id"
                :aria-controls="openInfo === s.id ? `${uid}-info` : undefined"
                @click="toggleInfo(s.id)"
                @pointerenter="hover = s.id"
                @pointerleave="hover = null"
              >
                <span class="amo-tile grid size-[18px] shrink-0 place-items-center rounded-[5px]" aria-hidden="true">
                  <UIcon v-if="ic(glyph(s)).name" :name="ic(glyph(s)).name!" :style="ic(glyph(s)).style" class="size-[11px]" :class="glyphCls(s)" />
                  <component :is="ic(glyph(s)).comp" v-else />
                </span>
                <span class="amo-t62 min-w-0 flex-1 truncate" :title="s.label">{{ s.label }}</span>
                <span class="shrink-0 tabular-nums" :class="s.state === 'failed' ? 'amo-bad' : 'amo-t28'">{{ s.state === 'failed' ? 'Failed' : secs(stepMs(s)) }}</span>
              </button>
            </li>
          </TransitionGroup>
        </div>

        <!-- Step info card -->
        <div
          v-if="infoStep"
          :id="`${uid}-info`"
          class="amo-card amo-info absolute inset-x-1 top-full z-20 mt-1 rounded-lg p-3 text-[13px]"
          role="dialog"
          :aria-label="infoStep.label"
          @keydown.esc.stop.prevent="closeInfo"
        >
          <div class="flex items-center gap-2">
            <span class="grid size-5 shrink-0 place-items-center" aria-hidden="true">
              <UIcon v-if="ic(glyph(infoStep)).name" :name="ic(glyph(infoStep)).name!" :style="ic(glyph(infoStep)).style" class="size-3.5" :class="glyphCls(infoStep)" />
              <component :is="ic(glyph(infoStep)).comp" v-else />
            </span>
            <span class="amo-ink min-w-0 flex-1 truncate font-medium">{{ infoStep.tool ?? infoStep.label }}</span>
            <span class="amo-t28 shrink-0 tabular-nums">{{ secs(stepMs(infoStep)) }}</span>
            <button
              ref="infoClose"
              type="button"
              class="amo-t45 -mr-1 grid size-6 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-(--amo-well) focus-visible:outline-2 focus-visible:outline-primary"
              aria-label="Close"
              @click="closeInfo"
            >
              <UIcon name="i-lucide-x" class="size-3.5" />
            </button>
          </div>
          <p class="amo-t62 m-0 mt-1.5">
            {{ infoStep.detail ?? infoStep.label }}
          </p>
          <code v-if="infoStep.output" class="amo-well amo-t90 mt-2 block truncate rounded-md px-2 py-1 font-mono text-[12px]" :title="infoStep.output">{{ infoStep.output }}</code>
        </div>
      </div>

      <!-- Controls -->
      <div class="-mx-1 flex h-7 items-center" :class="!rows.length && strip.length ? 'mt-3' : 'mt-2.5'">
        <div class="relative flex items-center">
          <Transition name="amo-mx">
            <div :key="state" class="flex items-center">
              <span v-if="state === 'running' || state === 'paused'" class="flex items-center gap-1 pl-1">
                <button v-if="state === 'running' && onPause" type="button" class="amo-soft" @click="onPause()">
                  <span class="amo-t45 flex size-[11px] items-center justify-center gap-[1.75px]" aria-hidden="true"><i class="h-[6.5px] w-px rounded-full bg-current" /><i class="h-[6.5px] w-px rounded-full bg-current" /></span>Pause
                </button>
                <button v-if="state === 'paused' && onResume" type="button" class="amo-soft" @click="onResume()">
                  <UIcon name="i-lucide-play" class="amo-t45 size-[11px]" />Resume
                </button>
                <button v-if="onCancel" type="button" class="amo-soft" @click="onCancel()">
                  <span class="amo-t45 grid size-[11px] place-items-center"><UIcon name="i-lucide-x" class="size-[9px]" /></span>Cancel
                </button>
              </span>
              <span v-else-if="state === 'waiting'" class="flex items-center gap-1">
                <button v-if="onDecline" type="button" class="amo-ghost amo-t62" @click="onDecline()">
                  Decline <kbd class="amo-kbd">Esc</kbd>
                </button>
                <button v-if="onAllow" type="button" class="amo-solid" @click="onAllow()">
                  Allow <kbd class="amo-kbd">⏎</kbd>
                </button>
              </span>
              <button v-else-if="state === 'failed' && onRetry" type="button" class="amo-solid gap-1.5" @click="onRetry()">
                <UIcon name="i-lucide-rotate-ccw" class="size-3" />Try again
              </button>
            </div>
          </Transition>
        </div>
        <span class="amo-t28 min-w-0 flex-1 pr-2 text-right text-[11px] tabular-nums">
          <template v-if="list.length"><span class="sr-only">Steps done: </span>{{ doneCount }}/{{ list.length }}</template>
        </span>
        <button v-if="onOpenLog" type="button" class="amo-ghost amo-t45" @click="onOpenLog()">
          Log<span class="grid size-3 place-items-center"><UIcon name="i-lucide-arrow-up-right" class="size-2.5" /></span>
        </button>
      </div>
    </section>
  </div>
</template>

<style>
.amo {
  --amo-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  --amo-ink-c: var(--ui-text-highlighted);
  --amo-card: var(--ui-bg);
  --amo-well: var(--ui-bg-elevated);
  --amo-ring: 0 0 0 1px #efeeee;
  --amo-lift: 0 10px 6px rgb(0 0 0 / 0.02), 0 5px 5px rgb(0 0 0 / 0.03), 0 1px 2px rgb(0 0 0 / 0.04);
  --amo-tile: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --amo-run: #0070d6;
  --amo-run-bg: rgb(0 96 226 / 0.08);
  --amo-run-bar: rgb(0 96 226 / 0.28);
  --amo-wait: #b25e00;
  --amo-wait-bg: rgb(232 176 0 / 0.13);
  --amo-ok: #1e8a4f;
  --amo-ok-bg: rgb(95 200 138 / 0.09);
  --amo-bad: #c4320a;
  --amo-bad-bg: rgb(240 68 56 / 0.07);
  --amo-idle-bg: rgb(0 0 0 / 0.04);
  --amo-kbd: rgb(0 0 0 / 0.05);
}
.dark .amo {
  --amo-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --amo-well: color-mix(in oklab, var(--ui-bg), #000 8%);
  --amo-ring: 0 0 0 1px rgb(255 255 255 / 0.08);
  --amo-lift: 0 10px 16px -6px rgb(0 0 0 / 0.5);
  --amo-tile: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --amo-run: #4fb0fe;
  --amo-run-bg: rgb(79 176 254 / 0.16);
  --amo-run-bar: rgb(91 154 255 / 0.28);
  --amo-wait: #e6c24d;
  --amo-wait-bg: rgb(230 194 77 / 0.14);
  --amo-ok: #5fc88a;
  --amo-ok-bg: rgb(125 207 159 / 0.14);
  --amo-bad: #ff6b5f;
  --amo-bad-bg: rgb(255 107 95 / 0.12);
  --amo-idle-bg: rgb(255 255 255 / 0.04);
  --amo-kbd: rgb(255 255 255 / 0.07);
}
.amo-ink { color: var(--amo-ink-c); }
.amo-t90 { color: color-mix(in srgb, var(--amo-ink-c) 89%, transparent); }
.amo-t62 { color: color-mix(in srgb, var(--amo-ink-c) 62%, transparent); }
.amo-t45 { color: color-mix(in srgb, var(--amo-ink-c) 45%, transparent); }
.amo-t28 { color: color-mix(in srgb, var(--amo-ink-c) 28%, transparent); }
.amo-ok { color: var(--amo-ok); }
.amo-bad { color: var(--amo-bad); }
.amo-card {
  background: var(--amo-card);
  box-shadow: var(--amo-ring), var(--amo-lift);
}
.amo-tile {
  background: var(--amo-card);
  box-shadow: var(--amo-tile);
}
.amo-well { background: var(--amo-well); transition: background-color 0.3s; }
.amo-well[data-tone="wait"] { background: var(--amo-wait-bg); }
.amo-pill { --amo-c: color-mix(in srgb, var(--amo-ink-c) 45%, transparent); background: var(--amo-idle-bg); color: var(--amo-c); transition: background-color 0.3s, color 0.3s; }
.amo-pill[data-tone="run"] { --amo-c: var(--amo-run); background: var(--amo-run-bg); }
.amo-pill[data-tone="wait"] { --amo-c: var(--amo-wait); background: var(--amo-wait-bg); }
.amo-pill[data-tone="ok"] { --amo-c: var(--amo-ok); background: var(--amo-ok-bg); }
.amo-pill[data-tone="bad"] { --amo-c: var(--amo-bad); background: var(--amo-bad-bg); }
.amo-dot { background: var(--amo-c); opacity: 0.55; }
.amo-breathe { opacity: 1; animation: amo-breathe 1.4s ease-in-out infinite; }
.amo-bar {
  background-color: color-mix(in srgb, var(--amo-ink-c) 9%, transparent);
  transition: flex-grow 0.3s linear, background-color 0.4s, opacity 0.2s;
  animation: amo-grow 0.42s var(--amo-ease) backwards;
}
.amo-bar[data-tone="hot"] { background-color: color-mix(in srgb, var(--amo-ink-c) 22%, transparent); }
.amo-bar[data-tone="run"] { background-color: var(--amo-run-bar); }
.amo-bar[data-tone="ok"] { background-color: var(--amo-ok-bg); }
.amo-bar[data-tone="bad"] { background-image: repeating-linear-gradient(-45deg, var(--amo-bad-bg) 0 2px, transparent 2px 4px); }
.amo-bar[data-tone="run"]::before {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.22), transparent) -100% 0 / 50% 100% no-repeat;
  animation: amo-sheen 1.6s ease-in-out infinite;
}
.amo-shine {
  color: transparent;
  background: linear-gradient(90deg, var(--amo-sh-a) 38%, var(--amo-sh-b) 50%, var(--amo-sh-a) 62%) 100% 0 / 300% 100%;
  background-clip: text;
  animation: amo-shine 1.5s linear infinite;
  --amo-sh-a: color-mix(in srgb, var(--amo-ink-c) 88%, transparent);
  --amo-sh-b: color-mix(in srgb, var(--amo-ink-c) 22%, transparent);
}
.dark .amo-shine {
  --amo-sh-a: color-mix(in srgb, var(--amo-ink-c) 90%, transparent);
  --amo-sh-b: color-mix(in srgb, var(--amo-ink-c) 95%, transparent);
}
.amo-soft, .amo-ghost, .amo-solid {
  display: inline-flex;
  align-items: center;
  cursor: pointer;
  border-radius: 7px;
  font-weight: 500;
  white-space: nowrap;
  transition: background-color 0.15s, color 0.15s, transform 0.15s;
}
.amo-soft:active, .amo-ghost:active, .amo-solid:active { transform: scale(0.97); }
.amo-soft:focus-visible, .amo-ghost:focus-visible, .amo-solid:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.amo-soft {
  height: 24px;
  gap: 4px;
  padding: 0 9px 0 7px;
  font-size: 11.5px;
  line-height: 20px;
  background: var(--amo-well);
  color: color-mix(in srgb, var(--amo-ink-c) 62%, transparent);
}
.amo-soft:hover { color: var(--amo-ink-c); }
.amo-ghost, .amo-solid { height: 26px; gap: 5px; padding: 0 8px; font-size: 12px; line-height: 20px; }
.amo-solid { padding: 0 10px; }
.amo-ghost:hover { background: var(--amo-well); }
.amo-solid { background: var(--amo-ink-c); color: var(--ui-bg); }
.dark .amo-solid { color: #111113; }
.amo-kbd {
  display: inline-grid;
  place-items: center;
  height: 15px;
  min-width: 18px;
  padding: 0 4px;
  border-radius: 4px;
  font-family: inherit;
  font-size: 10px;
  font-weight: 500;
  line-height: 15px;
  background: var(--amo-kbd);
  color: color-mix(in srgb, var(--amo-ink-c) 45%, transparent);
}
.amo-solid .amo-kbd { background: color-mix(in srgb, var(--ui-bg) 18%, transparent); color: color-mix(in srgb, var(--ui-bg) 80%, transparent); }
.dark .amo-solid .amo-kbd { background: rgb(0 0 0 / 0.1); color: rgb(0 0 0 / 0.6); }
.amo-rowbtn:hover, .amo-row-open { background: var(--amo-well); }
.amo-list { scrollbar-width: none; transition: height 0.42s var(--amo-ease); }
.amo-list.amo-fade-top { mask-image: linear-gradient(to bottom, transparent, #000 14px); }
.amo-list.amo-fade-bottom { mask-image: linear-gradient(to top, transparent, #000 14px); }
.amo-list.amo-fade-top.amo-fade-bottom { mask-image: linear-gradient(to bottom, transparent, #000 14px, #000 calc(100% - 14px), transparent); }
.amo-open { animation: amo-open 0.34s var(--amo-ease) backwards; }
.amo-morph { animation: amo-morph 0.38s var(--amo-ease) backwards; }
.amo-mx-enter-active { animation: amo-morph 0.38s var(--amo-ease) backwards; }
.amo-mx-leave-active { position: absolute; left: 0; animation: amo-morph 0.38s var(--amo-ease) reverse both; }
.amo-roll-enter-active { animation: amo-in 0.38s var(--amo-ease) backwards; }
.amo-roll-leave-active { animation: amo-out 0.38s var(--amo-ease) both; }
.amo-row-enter-active { animation: amo-drop 0.46s var(--amo-ease) backwards; }
.amo-faded .amo-glyph {
  opacity: 0.45;
  filter: grayscale(1);
  transition: opacity 240ms, filter 240ms;
}
.amo-stack:hover .amo-glyph { opacity: 1; filter: none; }
.amo-tip {
  opacity: 0;
  transform: translate(-50%, 3px);
  transition: opacity 180ms, transform 180ms var(--amo-ease);
}
.amo-stack:hover .amo-tip { opacity: 1; transform: translate(-50%, 0); }
.amo-stack {
  transition: transform 240ms var(--amo-ease);
  animation: amo-morph 360ms var(--amo-ease) backwards;
}
.amo-stack:hover {
  transform: translateY(-2px);
  z-index: 10 !important;
}
.amo-info { animation: amo-pop 260ms var(--amo-ease) backwards; }
@keyframes amo-open { from { opacity: 0; transform: scale(0.92); } }
@keyframes amo-morph { from { opacity: 0; transform: scale(0.88); filter: blur(3px); } }
@keyframes amo-in { from { opacity: 0; transform: translateY(70%); filter: blur(2px); } }
@keyframes amo-out { to { opacity: 0; transform: translateY(-70%); filter: blur(2px); } }
@keyframes amo-drop { from { margin-top: -26px; opacity: 0; filter: blur(2px); } }
@keyframes amo-pop { from { opacity: 0; transform: translateY(-4px) scale(0.97); } }
@keyframes amo-grow { from { clip-path: inset(0 100% 0 0 round 3px); } to { clip-path: inset(0 round 3px); } }
@keyframes amo-shine { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes amo-sheen { from { background-position: -100% 0; } to { background-position: 200% 0; } }
@keyframes amo-breathe { 50% { opacity: 0.35; } }
@media (prefers-reduced-motion: reduce) {
  .amo *, .amo *::before, .amo *::after {
    animation: none !important;
    transition-duration: 1ms !important;
  }
}
</style>

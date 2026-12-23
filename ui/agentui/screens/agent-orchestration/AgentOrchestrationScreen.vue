<script lang="ts">
import type { ShellGroup, ShellNavItem } from '../app-shell/shell'

const NAV: ShellNavItem[] = [
  { label: 'Orchestrations', icon: 'i-hugeicons-hierarchy-square-02' },
  { label: 'Runs', icon: 'i-hugeicons-play-circle', count: 3 },
  { label: 'Agents', icon: 'i-hugeicons-user-multiple' },
  { label: 'Traces', icon: 'i-hugeicons-analytics-01' },
  { label: 'Datasets', icon: 'i-hugeicons-database-01' },
]
const GROUPS: ShellGroup[] = [{
  label: 'Workspace',
  items: [
    { label: 'Knowledge', icon: 'i-hugeicons-book-02' },
    { label: 'Settings', icon: 'i-hugeicons-settings-01' },
  ],
}]
const PANEL_W = 388
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import type { ShellUser } from '../app-shell/shell'
import AgentPanel from './AgentPanel.vue'
import OrchCanvas from './OrchCanvas.vue'
import RunPanel from './RunPanel.vue'
import {
  SAMPLE_AGENTS, SAMPLE_EVENTS, SAMPLE_PROJECTS, SAMPLE_RUNS, SAMPLE_TOOLS, spansFromTasks,
  type AoAgent, type AoAnswer, type AoEvent, type AoFigures, type AoLabels, type AoRunAction, type AoSpan, type AoTab, type AoTool,
} from './orchestration'

const props = withDefaults(defineProps<{
  workspace?: string
  project?: string
  runId?: string
  agents?: AoAgent[]
  tools?: AoTool[]
  spans?: AoSpan[]
  events?: AoEvent[]
  /** How far the run is when the screen opens, in ms – the figures in agents describe this moment */
  elapsed?: number
  /** The clock runs on; false opens it paused */
  live?: boolean
  defaultTab?: AoTab
  labels?: AoLabels
  user?: ShellUser
  loading?: boolean
  /** A run that hasn't started */
  empty?: boolean
  /** Label of the open sidebar item */
  active?: string
}>(), {
  project: 'Market research',
  runId: 'run_8f3a2c',
  elapsed: 94_000,
  live: true,
  defaultTab: 'Trace',
  active: 'Orchestrations',
})
const emit = defineEmits<{
  navigate: [label: string]
  select: [agent: AoAgent | null]
  resolve: [agent: AoAgent, answer: AoAnswer]
  runControl: [action: AoRunAction]
}>()

const L = computed(() => ({ start: 'Start run', pause: 'Pause run', resume: 'Resume', stop: 'Stop', restart: 'Run again', ...props.labels }))
const toolMap = computed(() => new Map((props.tools ?? SAMPLE_TOOLS).map(t => [t.id, t])))

// --- The run's own state: statuses change with answers and Stop
const clone = (list: AoAgent[]) => list.map(a => ({ ...a, tasks: a.tasks?.map(t => ({ ...t })) }))
const list = ref<AoAgent[]>(clone(props.agents ?? SAMPLE_AGENTS))
const extraEvents = ref<AoEvent[]>([])
/** When each agent's figures were last true – running ones add their rate from there */
let from: Record<string, number> = {}
const now = ref(props.empty ? 0 : props.elapsed)
const paused = ref(!props.live)
const stopped = ref(false)
function reset() {
  list.value = clone(props.agents ?? SAMPLE_AGENTS)
  extraEvents.value = []
  from = {}
  now.value = props.empty ? 0 : props.elapsed
  stopped.value = false
}
watch(() => [props.agents, props.elapsed, props.empty] as const, reset)

const ticking = computed(() => !paused.value && !stopped.value && !props.loading && !props.empty)
let timer: ReturnType<typeof setInterval> | undefined
let lastTick = 0
onMounted(() => {
  lastTick = performance.now()
  timer = setInterval(() => {
    const t = performance.now()
    if (ticking.value) now.value += t - lastTick
    lastTick = t
  }, 100)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  clearTimeout(toastTimer)
})

function figuresOf(a: AoAgent): AoFigures {
  const ms = a.start != null && a.status !== 'queued' ? Math.max(0, (a.end ?? now.value) - a.start) : null
  if (ms == null) return { ms }
  const run = a.status === 'running' && a.rate ? Math.max(0, now.value - (from[a.id] ?? props.elapsed)) / 1000 : 0
  const t = run * (a.rate?.tokens ?? 0)
  return {
    ms,
    tokensIn: a.tokensIn != null ? a.tokensIn + t * 0.86 : undefined,
    tokensOut: a.tokensOut != null ? a.tokensOut + t * 0.14 : undefined,
    tokensCached: a.tokensCached,
    cost: a.cost != null ? a.cost + run * (a.rate?.cost ?? 0) : undefined,
  }
}
const figures = computed(() => {
  const m = new Map<string, AoFigures>()
  for (const a of list.value) m.set(a.id, figuresOf(a))
  const kids = new Map<string, AoAgent[]>()
  for (const a of list.value) if (a.parent) kids.set(a.parent, [...(kids.get(a.parent) ?? []), a])
  const sum = (a: AoAgent): number => {
    const f = m.get(a.id)!
    const b = (f.cost ?? 0) + (kids.get(a.id) ?? []).reduce((s, c) => s + sum(c), 0)
    f.branch = b
    return b
  }
  list.value.filter(a => !a.parent).forEach(sum)
  return m
})
/** Writes the live figures into the agent, before its status changes */
function bake(a: AoAgent) {
  const f = figuresOf(a)
  a.tokensIn = f.tokensIn
  a.tokensOut = f.tokensOut
  a.cost = f.cost
  from[a.id] = now.value
}

const agentsShown = computed(() => (props.empty ? [] : list.value))
const spans = computed(() => {
  if (props.empty || props.loading) return []
  if (props.spans) return props.spans.filter(s => s.start <= now.value)
  return list.value.flatMap(a => spansFromTasks(a, now.value, toolMap.value))
})
const events = computed(() => {
  if (props.empty || props.loading) return []
  return [...(props.events ?? SAMPLE_EVENTS), ...extraEvents.value].filter(e => e.at <= now.value).sort((a, b) => b.at - a.at)
})
const summary = computed(() => {
  let tokensIn = 0
  let tokensOut = 0
  let tokensCached = 0
  let cost = 0
  for (const a of agentsShown.value) {
    const f = figures.value.get(a.id)
    tokensIn += f?.tokensIn ?? 0
    tokensOut += f?.tokensOut ?? 0
    tokensCached += f?.tokensCached ?? 0
    cost += f?.cost ?? 0
  }
  return { done: agentsShown.value.filter(a => a.status === 'done').length, total: agentsShown.value.length, tokensIn, tokensOut, tokensCached, cost }
})

// --- Agent panel
const selected = ref<string | null>(null)
const current = computed(() => list.value.find(a => a.id === selected.value) ?? null)
const panel = ref<InstanceType<typeof AgentPanel>>()
const canvas = ref<InstanceType<typeof OrchCanvas>>()
const runPanel = ref<InstanceType<typeof RunPanel>>()
let returnTo: HTMLElement | null = null
function open(id: string, moveFocus = false) {
  if (props.loading || props.empty) return
  const el = document.activeElement as HTMLElement | null
  if (el && !el.closest('.ao-panel')) returnTo = el
  selected.value = id
  emit('select', current.value)
  if (moveFocus) nextTick(() => panel.value?.focusTabs())
}
function close() {
  if (!selected.value) return
  selected.value = null
  emit('select', null)
  const back = returnTo
  returnTo = null
  nextTick(() => back?.isConnected && back.focus({ preventScroll: true }))
}
function onCanvasOpen(id: string) {
  open(id, document.activeElement?.classList.contains('ao-card') ?? false)
}

// --- Answers
const toast = ref('')
let toastTimer: ReturnType<typeof setTimeout> | undefined
function say(text: string) {
  toast.value = text
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = ''), 3200)
}
function resolve(answer: AoAnswer) {
  const a = current.value
  if (!a || a.status !== 'waiting') return
  bake(a)
  if (answer === 'approve') {
    a.status = 'running'
    a.ask = undefined
    a.rate ??= { tokens: 90, cost: 0.0007 }
    a.tasks = [...(a.tasks ?? []), { title: 'Draft the report with the two quotes', tool: 'docs', tokens: 1200, llm: 4000, ms: 600_000, status: 'running' }]
    extraEvents.value.push({ id: `x${extraEvents.value.length}`, at: now.value, agent: a.id, type: 'approval', text: 'You approved – it goes on' })
    say(`${a.name} goes on`)
  }
  else {
    const stop = (x: AoAgent) => {
      if (x.status === 'running' || x.status === 'waiting') {
        bake(x)
        x.end = now.value
      }
      if (x.status !== 'done' && x.status !== 'failed') x.status = 'stopped'
      x.ask = undefined
      list.value.filter(c => c.parent === x.id).forEach(stop)
    }
    stop(a)
    extraEvents.value.push({ id: `x${extraEvents.value.length}`, at: now.value, agent: a.id, type: 'error', text: 'You rejected – its branch stopped' })
    say(`${a.name} stopped with its branch`)
  }
  emit('resolve', a, answer)
  nextTick(() => panel.value?.focusTabs())
}

// --- Run controls
const ctrlEls = ref<Record<string, HTMLButtonElement | null>>({})
function control(action: AoRunAction) {
  emit('runControl', action)
  if (action === 'pause') paused.value = true
  else if (action === 'resume') paused.value = false
  else if (action === 'stop') {
    for (const a of list.value) {
      if (a.status === 'running' || a.status === 'waiting') {
        bake(a)
        a.end = now.value
        a.status = 'stopped'
        a.ask = undefined
      }
      else if (a.status === 'queued') a.status = 'stopped'
    }
    stopped.value = true
    say('Run stopped')
    nextTick(() => ctrlEls.value.restart?.focus())
  }
  else if (action === 'restart') {
    reset()
    paused.value = false
    nextTick(() => ctrlEls.value.stop?.focus())
  }
}
const env = computed(() => (props.empty ? 'Not started' : stopped.value ? 'Stopped' : paused.value ? 'Paused' : 'Live'))

// --- Path menus
type MenuId = 'project' | 'run'
const menu = ref<MenuId | null>(null)
const menuEls = ref<HTMLButtonElement[]>([])
const crumbEls = ref<Record<MenuId, HTMLButtonElement | null>>({ project: null, run: null })
const copied = ref(false)
const menuItems = computed(() => menu.value === 'project'
  ? SAMPLE_PROJECTS.map(p => ({ id: p, label: p, current: p === props.project, icon: 'i-hugeicons-folder-01' }))
  : [
      ...SAMPLE_RUNS.map((r, i) => ({ id: r.id, label: i === 0 ? props.runId : r.id, meta: r.when, current: i === 0, icon: 'i-hugeicons-play-circle', mono: true })),
      { id: 'compare', label: 'Compare runs', icon: 'i-hugeicons-git-compare', sep: true },
      { id: 'copy', label: copied.value ? 'Copied' : 'Copy run ID', icon: 'i-hugeicons-copy-01' },
      { id: 'download', label: 'Download trace', icon: 'i-hugeicons-download-04' },
    ])
function openMenu(id: MenuId, focusAt: 'first' | 'last' = 'first') {
  menu.value = id
  nextTick(() => {
    const items = menuEls.value.filter(Boolean)
    ;(focusAt === 'first' ? items[0] : items.at(-1))?.focus()
  })
}
function closeMenu(refocus = true) {
  const id = menu.value
  menu.value = null
  if (refocus && id) nextTick(() => crumbEls.value[id]?.focus())
}
function onCrumbKey(e: KeyboardEvent, id: MenuId) {
  if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    openMenu(id)
  }
  else if (e.key === 'ArrowUp') {
    e.preventDefault()
    openMenu(id, 'last')
  }
}
function onMenuKey(e: KeyboardEvent) {
  const items = menuEls.value.filter(Boolean)
  const i = items.indexOf(document.activeElement as HTMLButtonElement)
  const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key]
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    closeMenu()
  }
  else if (e.key === 'Tab') closeMenu(false)
  else if (to != null) {
    e.preventDefault()
    items[(to + items.length) % items.length]?.focus()
  }
}
async function pick(id: string) {
  if (id === 'copy') {
    try {
      await navigator.clipboard.writeText(props.runId)
      copied.value = true
      setTimeout(() => (copied.value = false), 1400)
      say('Run ID copied')
    }
    catch { /* clipboard blocked */ }
  }
  closeMenu()
}
function onDocPointer(e: PointerEvent) {
  if (menu.value && !(e.target as HTMLElement).closest('.ao-menu-anchor')) closeMenu(false)
}
onMounted(() => document.addEventListener('pointerdown', onDocPointer))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocPointer))

// --- Run panel
const tab = ref<AoTab>(props.defaultTab)
const runHeight = ref(256)
const runFolded = ref(false)

function onRootKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && selected.value && !menu.value) {
    e.preventDefault()
    close()
  }
}
const flowing = computed(() => ticking.value)
</script>

<template>
  <AppShell
    :active="active"
    :workspace="workspace"
    :user="user"
    :nav="NAV"
    :groups="GROUPS"
    :side-cards="false"
    @navigate="emit('navigate', $event)"
  >
    <div class="ao" :data-paused="!ticking || undefined" @keydown="onRootKey">
      <div class="ao__area">
        <OrchCanvas
          ref="canvas"
          :agents="agentsShown"
          :figures="figures"
          :tools="toolMap"
          :selected="selected"
          :cover="current ? PANEL_W + 20 : 0"
          :flowing="flowing"
          :loading="loading"
          :empty="empty"
          :start-label="L.start"
          @open="onCanvasOpen"
          @start="control('start')"
        />

        <div class="ao-top" :style="{ right: current ? `${PANEL_W + 20}px` : '10px' }">
          <nav class="ao-path" aria-label="Run path">
            <span class="ao-menu-anchor">
              <button
                :ref="el => (crumbEls.project = el as HTMLButtonElement)"
                type="button"
                class="ao-crumb"
                aria-haspopup="menu"
                :aria-expanded="menu === 'project'"
                :aria-label="`Project ${project}`"
                :title="project"
                @click="menu === 'project' ? closeMenu() : openMenu('project')"
                @keydown="onCrumbKey($event, 'project')"
              >
                <span class="ao-crumb__text" dir="auto">{{ project }}</span>
                <UIcon name="i-hugeicons-arrow-down-01" class="ao-crumb__chev" />
              </button>
              <div v-if="menu === 'project'" class="ao-menu" role="menu" aria-label="Projects" @keydown="onMenuKey">
                <button v-for="(it, i) in menuItems" :key="it.id" :ref="el => (menuEls[i] = el as HTMLButtonElement)" type="button" role="menuitem" class="ao-menu__item" tabindex="-1" @click="pick(it.id)">
                  <UIcon :name="it.icon" class="ao-menu__icon" /><span class="ao-menu__label">{{ it.label }}</span>
                  <UIcon v-if="'current' in it && it.current" name="i-hugeicons-tick-02" class="ao-menu__check" />
                </button>
              </div>
            </span>
            <i aria-hidden="true">/</i>
            <span class="ao-menu-anchor">
              <button
                :ref="el => (crumbEls.run = el as HTMLButtonElement)"
                type="button"
                class="ao-crumb"
                aria-haspopup="menu"
                :aria-expanded="menu === 'run'"
                :aria-label="`Run ${runId}, ${env}`"
                :title="runId"
                @click="menu === 'run' ? closeMenu() : openMenu('run')"
                @keydown="onCrumbKey($event, 'run')"
              >
                <span class="ao-crumb__text ao-crumb__mono">{{ runId }}</span>
                <span class="ao-env" :data-env="env">{{ env }}</span>
                <UIcon name="i-hugeicons-arrow-down-01" class="ao-crumb__chev" />
              </button>
              <div v-if="menu === 'run'" class="ao-menu" role="menu" aria-label="Runs" @keydown="onMenuKey">
                <template v-for="(it, i) in menuItems" :key="it.id">
                  <span v-if="'sep' in it && it.sep" class="ao-menu__sep" role="separator" />
                  <button :ref="el => (menuEls[i] = el as HTMLButtonElement)" type="button" role="menuitem" class="ao-menu__item" tabindex="-1" @click="pick(it.id)">
                    <UIcon :name="it.icon" class="ao-menu__icon" />
                    <span class="ao-menu__label" :class="'mono' in it && it.mono ? 'ao-crumb__mono' : ''">{{ it.label }}</span>
                    <span v-if="'meta' in it" class="ao-menu__meta">{{ it.meta }}</span>
                    <UIcon v-if="'current' in it && it.current" name="i-hugeicons-tick-02" class="ao-menu__check" />
                  </button>
                </template>
              </div>
            </span>
          </nav>

          <div class="ao-controls" role="group" aria-label="Run controls">
            <template v-if="empty">
              <button type="button" class="ao-btn ao-btn--raised" :title="L.start" @click="control('start')">
                <UIcon name="i-hugeicons-play" class="ao-btn__icon" /><span>{{ L.start }}</span>
              </button>
            </template>
            <template v-else-if="stopped">
              <button :ref="el => (ctrlEls.restart = el as HTMLButtonElement)" type="button" class="ao-btn" :title="L.restart" @click="control('restart')">
                <UIcon name="i-hugeicons-refresh" class="ao-btn__icon" /><span>{{ L.restart }}</span>
              </button>
            </template>
            <template v-else>
              <button type="button" class="ao-btn" :title="paused ? L.resume : L.pause" @click="control(paused ? 'resume' : 'pause')">
                <UIcon :name="paused ? 'i-hugeicons-play' : 'i-hugeicons-pause'" class="ao-btn__icon" /><span>{{ paused ? L.resume : L.pause }}</span>
              </button>
              <button :ref="el => (ctrlEls.stop = el as HTMLButtonElement)" type="button" class="ao-btn" :title="L.stop" @click="control('stop')">
                <UIcon name="i-hugeicons-stop" class="ao-btn__icon" /><span>{{ L.stop }}</span>
              </button>
            </template>
          </div>
        </div>

        <Transition name="ao-panel">
          <AgentPanel
            v-if="current"
            :key="current.id"
            ref="panel"
            :agent="current"
            :agents="list"
            :figures="figures"
            :tools="toolMap"
            @close="close"
            @open="open($event, false)"
            @resolve="resolve"
          />
        </Transition>

        <div class="ao-toast" role="status" aria-live="polite">
          <Transition name="ao-toast">
            <span v-if="toast" class="ao-toast__box">{{ toast }}</span>
          </Transition>
        </div>
      </div>

      <RunPanel
        ref="runPanel"
        v-model:tab="tab"
        v-model:height="runHeight"
        v-model:folded="runFolded"
        :agents="agentsShown"
        :figures="figures"
        :spans="spans"
        :events="events"
        :now="now"
        :selected="selected"
        :summary="summary"
        :loading="loading"
        :empty="empty"
        @open="open($event, false)"
      />
    </div>
  </AppShell>
</template>

<style>
.ao {
  --ao-card: #fff;
  --ao-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --ao-shadow-sel: 0 0 0 0.5px rgba(0, 0, 0, 0.12), 0 2px 6px rgba(0, 0, 0, 0.08);
  --ao-shadow-float: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 4px 16px -4px rgba(0, 0, 0, 0.08);
  --ao-well: rgba(0, 0, 0, 0.027);
  --ao-dots: rgba(0, 0, 0, 0.16);
  --ao-link: rgb(131, 199, 254);
  --ao-link-muted: rgba(0, 0, 0, 0.12);
  --ao-flow: rgb(0, 112, 214);
  --ao-run: rgba(0, 109, 203, 0.95);
  --ao-run-bg: rgba(0, 143, 245, 0.098);
  --ao-done: rgba(0, 125, 46, 0.88);
  --ao-done-bg: rgba(0, 164, 51, 0.098);
  --ao-wait: rgb(178, 94, 0);
  --ao-wait-bg: rgba(255, 156, 0, 0.16);
  --ao-fail: rgba(215, 36, 0, 0.855);
  --ao-fail-bg: rgba(245, 43, 0, 0.094);
  --ao-fail-ring: rgba(240, 68, 56, 0.34);
  --ao-bar: rgba(0, 0, 0, 0.043);
  --ao-bar-ring: rgba(0, 0, 0, 0.1);
  --ao-llm: rgba(166, 81, 240, 0.72);
  --ao-tool: rgba(20, 179, 240, 0.62);
  --ao-now: rgba(0, 96, 226, 0.45);
  --ao-grid: rgba(0, 0, 0, 0.05);
  --ao-note: rgba(0, 0, 0, 0.024);
  --ao-note-ring: rgba(0, 0, 0, 0.06);
  --ao-row-on: rgba(0, 112, 214, 0.06);
  --ao-sheen: rgba(255, 255, 255, 0.55);
  --ao-glow: rgba(0, 0, 0, 0.1);
  --ao-bar-on: rgba(0, 0, 0, 0.3);
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--as-main);
  color: var(--as-text);
  font-size: 13px;
  line-height: 18.571px;
}
:where(.dark, [data-theme="dark"]) .ao {
  --ao-card: #1b1b1e;
  --ao-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --ao-shadow-sel: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 2px 6px rgba(0, 0, 0, 0.4);
  --ao-shadow-float: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 4px 16px -4px rgba(0, 0, 0, 0.5);
  --ao-well: rgba(255, 255, 255, 0.04);
  --ao-dots: rgba(255, 255, 255, 0.12);
  --ao-link: rgba(79, 176, 254, 0.62);
  --ao-link-muted: rgba(255, 255, 255, 0.14);
  --ao-flow: rgb(144, 205, 254);
  --ao-run: rgb(79, 176, 254);
  --ao-run-bg: rgba(0, 119, 255, 0.227);
  --ao-done: rgb(95, 200, 138);
  --ao-done-bg: rgba(0, 240, 74, 0.12);
  --ao-wait: rgb(255, 179, 92);
  --ao-wait-bg: rgba(251, 106, 0, 0.145);
  --ao-fail: rgb(255, 138, 122);
  --ao-fail-bg: rgba(255, 53, 35, 0.17);
  --ao-fail-ring: rgba(255, 107, 95, 0.4);
  --ao-bar: rgba(255, 255, 255, 0.07);
  --ao-bar-ring: rgba(255, 255, 255, 0.14);
  --ao-llm: rgba(185, 138, 240, 0.8);
  --ao-tool: rgba(92, 198, 238, 0.75);
  --ao-now: rgba(79, 176, 254, 0.55);
  --ao-grid: rgba(255, 255, 255, 0.05);
  --ao-note: rgba(255, 255, 255, 0.04);
  --ao-note-ring: rgba(255, 255, 255, 0.08);
  --ao-row-on: rgba(79, 176, 254, 0.08);
  --ao-sheen: rgba(255, 255, 255, 0.16);
  --ao-glow: rgba(255, 255, 255, 0.14);
  --ao-bar-on: rgba(255, 255, 255, 0.4);
}
.ao-num { font-variant-numeric: tabular-nums; }
.ao__area { position: relative; flex: 1 1 auto; min-height: 0; }
.ao :focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; }
.ao .ao-card:focus-visible { outline-offset: 2px; }

/* Top bar */
.ao-top { position: absolute; z-index: 5; top: 10px; left: 10px; display: flex; align-items: center; justify-content: space-between; gap: 8px; pointer-events: none; transition: right 0.3s cubic-bezier(0.22, 1, 0.36, 1); }
.ao-top > * { pointer-events: auto; }
.ao-path { display: flex; align-items: center; min-width: 0; border-radius: 6px; background: linear-gradient(var(--as-chip), var(--as-chip)), var(--as-main); }
.ao-path > i { padding: 0 2px; color: var(--as-faint); font-style: normal; }
.ao-menu-anchor { position: relative; display: flex; min-width: 0; }
.ao-crumb { display: flex; align-items: center; gap: 6px; height: 28px; min-width: 0; padding: 0 8px; border-radius: 6px; color: var(--as-ink); font-weight: 500; }
.ao-crumb:hover, .ao-crumb[aria-expanded="true"] { background: var(--as-chip); }
.ao-crumb__text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ao-crumb__mono { font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: 12px; font-weight: 400; }
.ao-crumb__chev { flex: none; width: 12px; height: 12px; color: var(--as-faint); }
.ao-env { flex: none; padding: 0 5px; border-radius: 4px; background: var(--as-chip); color: var(--as-muted); font-size: 10px; line-height: 16px; letter-spacing: 0.5px; text-transform: uppercase; }
.ao-controls { display: flex; flex: none; gap: 8px; }
.ao-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 28px; padding: 0 8px; border-radius: 6px; background: linear-gradient(var(--as-chip), var(--as-chip)), var(--as-main); color: var(--as-ink); font-weight: 500; white-space: nowrap; transition: background-color 0.14s, box-shadow 0.14s, filter 0.14s; }
.ao-btn:hover:not(:disabled) { background: linear-gradient(var(--as-chip-hover), var(--as-chip-hover)), var(--as-main); }
.ao-btn:disabled { opacity: 0.5; }
.ao-btn__icon { width: 14px; height: 14px; color: var(--as-muted); }
.ao-btn--raised { padding: 0 10px; background: var(--ao-card); box-shadow: var(--ao-shadow); }
.ao-btn--raised:hover:not(:disabled) { background: var(--ao-card); filter: brightness(0.97); }
:where(.dark, [data-theme="dark"]) .ao-btn--raised:hover:not(:disabled) { filter: brightness(1.15); }
.ao-btn--primary { padding: 0 10px; background: var(--as-accent); color: #fff; }
.ao-btn--primary:hover:not(:disabled) { background: var(--as-accent); filter: brightness(1.08); }
.ao-btn--primary .ao-btn__icon { color: #fff; }

/* Menus */
.ao-menu { position: absolute; z-index: 30; top: calc(100% + 6px); left: 0; display: flex; flex-direction: column; min-width: 220px; padding: 4px; border-radius: 10px; background: var(--ao-card); box-shadow: var(--ao-shadow-float); animation: ao-pop 0.14s cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.ao-menu__item { display: flex; align-items: center; gap: 8px; height: 30px; padding: 0 8px; border-radius: 6px; color: var(--as-ink); text-align: left; white-space: nowrap; }
.ao-menu__item:hover, .ao-menu__item:focus-visible { background: var(--as-hover); outline: none; }
.ao-menu__icon { width: 15px; height: 15px; flex: none; color: var(--as-muted); }
.ao-menu__label { flex: 1; overflow: hidden; text-overflow: ellipsis; }
.ao-menu__meta { color: var(--as-muted); font-size: 12px; }
.ao-menu__check { width: 14px; height: 14px; color: var(--as-accent); }
.ao-menu__sep { height: 0.5px; margin: 4px 6px; background: var(--as-line-strong); }
@keyframes ao-pop { from { opacity: 0; transform: translateY(-4px) scale(0.98); } }

/* Canvas */
.ao-vp { position: absolute; inset: 0; overflow: hidden; background-color: var(--as-main); background-image: radial-gradient(circle at 1px 1px, var(--ao-dots) 0.7px, transparent 1.05px); cursor: grab; touch-action: none; user-select: none; }
.ao-vp[data-panning] { cursor: grabbing; }
.ao-world { position: absolute; top: 0; left: 0; transform-origin: 0 0; }
.ao-world[data-glide] { transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1); }
.ao-links { position: absolute; top: 0; left: 0; width: 1px; height: 1px; overflow: visible; pointer-events: none; }
.ao-links g { transition: opacity 0.24s; }
.ao-links [data-dim] { opacity: 0.35; }
.ao-link { fill: none; stroke: var(--ao-link); stroke-width: 1.5px; }
[data-muted] > .ao-link { stroke: var(--ao-link-muted); }
.ao-flow__line { fill: none; stroke-width: 2px; stroke-linecap: round; }
.ao-flow__stop { stop-color: var(--ao-flow); }
.ao-dot { fill: var(--ao-card); stroke: var(--ao-link); stroke-width: 1.5px; transition: opacity 0.24s; }
.ao-dot[data-muted] { stroke: var(--ao-link-muted); }
.ao-dot[data-dim] { opacity: 0.35; }

.ao-card { position: absolute; display: flex; flex-direction: column; gap: 8px; width: 240px; height: 110px; padding: 12px 12px 4px; border-radius: 10px; background: var(--ao-card); box-shadow: var(--ao-shadow); color: var(--as-text); cursor: pointer; transition: box-shadow 0.16s, opacity 0.24s; }
.ao-card:hover { box-shadow: var(--ao-shadow-sel); }
.ao-card[data-selected] { box-shadow: var(--ao-shadow-sel); }
.ao-card[data-status="queued"], .ao-card[data-status="stopped"] { opacity: 0.6; }
.ao-card[data-dim] { opacity: 0.38; transition-duration: 0.16s, 0.2s; }
.ao-card[data-dim][data-status="queued"], .ao-card[data-dim][data-status="stopped"] { opacity: 0.28; }
.ao-card--skeleton { cursor: default; }
.ao-card__role, .ao-card__role-sk { position: absolute; top: -26px; left: 0; }
.ao-card__role { max-width: 100%; padding: 2px 6px; overflow: hidden; border-radius: 5px; background: var(--as-chip); color: var(--as-muted); font-size: 10px; font-weight: 500; line-height: 16px; letter-spacing: 0.5px; text-overflow: ellipsis; text-transform: uppercase; white-space: nowrap; }
.ao-card__head { display: flex; align-items: center; gap: 8px; height: 24px; min-width: 0; }
.ao-card__head > b { flex: 1; min-width: 0; overflow: hidden; color: var(--as-strong); font-weight: 500; line-height: 20px; text-overflow: ellipsis; white-space: nowrap; }
.ao-card__task { overflow: hidden; font-size: 12.5px; line-height: 18px; text-overflow: ellipsis; white-space: nowrap; }
.ao-card__well { display: flex; align-items: center; gap: 8px; height: 36px; margin: 0 -8px; padding: 0 10px 0 8px; border-radius: 7px; background: var(--ao-well); }
.ao-card__model { flex: 1; min-width: 0; overflow: hidden; color: var(--as-muted); font-size: 12px; line-height: 16px; text-overflow: ellipsis; white-space: nowrap; }
.ao-card__cost { flex: none; color: var(--as-ink); font-size: 12px; font-weight: 500; line-height: 16px; white-space: nowrap; }
.ao-card__time { color: var(--as-muted); }

.ao-mark { display: grid; flex: none; place-items: center; width: 24px; height: 24px; border-radius: 7px; background: var(--ao-card); box-shadow: var(--ao-shadow); }
.ao-mark__icon { width: 14px; height: 14px; }
.ao-mark[data-size="row"] { width: 20px; height: 20px; border-radius: 6px; }
.ao-mark[data-size="row"] .ao-mark__icon { width: 12px; height: 12px; }
.ao-mark[data-size="big"] { width: 30px; height: 30px; border-radius: 8px; }
.ao-mark[data-size="big"] .ao-mark__icon { width: 16px; height: 16px; }
.ao-mark[data-size="bare"] { width: 16px; height: 16px; background: none; box-shadow: none; }
.ao-mark[data-size="bare"] .ao-mark__icon { width: 13px; height: 13px; }
.ao-mark__icon[data-ink], .ao-ink { color: var(--as-strong); }

.ao-tools { display: flex; flex: none; margin: -3px; padding: 3px; }
.ao-tool { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 5px; background: var(--ao-card); box-shadow: var(--ao-shadow); color: var(--as-text); }
.ao-tool + .ao-tool { margin-left: -5px; }
.ao-tool > * { width: 11px; height: 11px; }
.ao-tool--row { width: 22px; height: 22px; }
.ao-tool--row > * { width: 12px; height: 12px; }

.ao-chip { display: inline-flex; flex: none; align-items: center; gap: 4px; height: 20px; padding: 0 6px 0 5px; border-radius: 5px; background: var(--as-chip); color: var(--as-muted); font-size: 11px; font-weight: 500; line-height: 16px; white-space: nowrap; }
.ao-chip__icon { width: 11px; height: 11px; flex: none; }
.ao-chip[data-status="running"], .ao-state[data-status="running"] { --ao-c: var(--ao-run); background-color: var(--ao-run-bg); }
.ao-chip[data-status="done"] { --ao-c: var(--ao-done); background-color: var(--ao-done-bg); }
.ao-chip[data-status="waiting"] { --ao-c: var(--ao-wait); background-color: var(--ao-wait-bg); }
.ao-chip[data-status="failed"] { --ao-c: var(--ao-fail); background-color: var(--ao-fail-bg); }
.ao-chip[data-status]:not([data-status="queued"], [data-status="stopped"]) { color: var(--ao-c); }
.ao-state { display: grid; flex: none; place-items: center; color: var(--as-muted); background: none !important; }
.ao-state[data-status="running"] { color: var(--ao-run); }
.ao-state[data-status="waiting"] { color: var(--ao-wait); }
.ao-state[data-status="failed"] { color: var(--ao-fail); }

/* Toolbar */
.ao-tb { position: absolute; z-index: 4; bottom: 14px; display: flex; align-items: center; gap: 2px; padding: 4px; border-radius: 10px; background: var(--ao-card); box-shadow: var(--ao-shadow-float); color: var(--as-muted); transform: translateX(-50%); transition: left 0.3s cubic-bezier(0.22, 1, 0.36, 1); cursor: default; }
.ao-tb__btn, .ao-tb__zoom { display: grid; place-items: center; height: 28px; border-radius: 6px; transition: background-color 0.14s, color 0.14s; }
.ao-tb__btn { width: 28px; }
.ao-tb__btn > * { width: 15px; height: 15px; }
.ao-tb__zoom { width: 44px; font-size: 12px; }
.ao-tb__btn:hover, .ao-tb__zoom:hover { background: var(--as-hover); color: var(--as-ink); }
.ao-tb__sep { width: 1px; height: 16px; margin: 0 4px; background: var(--as-line-strong); }

.ao-empty-canvas { position: absolute; inset: 0 0 64px; display: grid; place-items: center; cursor: default; }
.ao-empty-canvas .est { max-width: 280px; }

/* Agent panel */
.ao-panel { position: absolute; z-index: 6; top: 10px; right: 10px; bottom: 10px; display: flex; flex-direction: column; width: 388px; max-width: calc(100% - 20px); overflow: hidden; border-radius: 12px; background: var(--ao-card); box-shadow: var(--ao-shadow-float); color: var(--as-text); }
.ao-panel:focus { outline: none; }
.ao-panel-enter-active { transition: transform 0.26s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.26s cubic-bezier(0.22, 1, 0.36, 1); }
.ao-panel-enter-from { transform: translateX(8px); opacity: 0; }
.ao-panel__head { display: flex; flex: none; align-items: center; gap: 10px; height: 56px; padding: 0 8px 0 12px; }
.ao-panel__title { display: grid; flex: 1; min-width: 0; }
.ao-panel__title > b { overflow: hidden; color: var(--as-strong); font-weight: 500; line-height: 20px; text-overflow: ellipsis; white-space: nowrap; }
.ao-panel__title > small { overflow: hidden; color: var(--as-muted); font-size: 12px; line-height: 16px; text-overflow: ellipsis; white-space: nowrap; }
.ao-chip--panel { margin-right: 2px; }
.ao-panel__tabs { position: relative; display: flex; flex: none; gap: 2px; padding: 0 10px 8px; box-shadow: inset 0 -0.5px var(--as-line); }
.ao-panel__tabs[data-fill] > button { position: relative; transition: color 0.2s; }
.ao-panel__tabs[data-fill] > [aria-selected="true"] { background: none; }
.ao-panel__tabs > button, .ao-tabs > button { display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 9px; border-radius: 6px; color: var(--as-muted); white-space: nowrap; transition: background-color 0.14s, color 0.14s; }
.ao-panel__tabs > button:hover, .ao-tabs > button:hover { color: var(--as-ink); }
.ao-panel__tabs > [aria-selected="true"], .ao-tabs > [aria-selected="true"] { background: var(--as-chip); color: var(--as-ink); }
.ao-panel__count { color: var(--as-faint); font-size: 12px; }
.ao-panel__body { display: flex; flex: 1; flex-direction: column; gap: 16px; min-height: 0; padding: 14px 14px 16px; overflow-y: auto; overscroll-behavior: contain; }
.ao-panel__body:focus-visible { outline-offset: -2px; }
.ao-panel__task { margin: 0; color: var(--as-ink); line-height: 20px; }
.ao-panel__none { margin: 0; color: var(--as-muted); }
.ao-note { display: flex; flex: none; flex-direction: column; gap: 10px; padding: 10px 12px; border-radius: 8px; background: var(--ao-note); box-shadow: inset 0 0 0 0.5px var(--ao-note-ring); }
.ao-note__text { display: flex; gap: 8px; color: var(--as-ink); line-height: 20px; }
.ao-note__icon { flex: none; width: 14px; height: 14px; margin-top: 3px; color: var(--as-muted); }
.ao-note[data-tone="error"] .ao-note__icon { color: var(--ao-fail); }
.ao-note__actions { display: flex; justify-content: flex-end; gap: 6px; }
.ao-note__actions--start { justify-content: flex-start; padding-left: 22px; }
.ao-link-btn { display: inline-flex; align-items: center; gap: 4px; color: var(--as-accent); font-weight: 500; }
.ao-link-btn:hover { text-decoration: underline; }
.ao-stats { display: grid; flex: none; grid-template-columns: 1fr 1fr; margin: 0; border-radius: 8px; box-shadow: inset 0 0 0 0.5px var(--as-line-strong); }
.ao-stats > div { display: grid; gap: 2px; padding: 10px 12px; }
.ao-stats > div:nth-child(2) { box-shadow: inset 0.5px 0 var(--as-line); }
.ao-stats > div:nth-child(3) { box-shadow: inset 0 0.5px var(--as-line); }
.ao-stats > div:nth-child(4) { box-shadow: inset 0.5px 0.5px var(--as-line); }
.ao-stats dt, .ao-label { color: var(--as-muted); font-size: 10px; font-weight: 500; line-height: 16px; letter-spacing: 0.5px; text-transform: uppercase; }
.ao-stats dd { margin: 0; color: var(--as-ink); font-size: 15px; font-weight: 500; line-height: 22px; }
.ao-section { display: grid; flex: none; gap: 6px; }
.ao-label { display: flex; gap: 6px; margin: 0; }
.ao-label__count { color: var(--as-faint); }
.ao-list { display: grid; gap: 2px; margin: 0 -6px; padding: 0; list-style: none; }
.ao-row { display: flex; align-items: center; gap: 10px; width: 100%; height: 36px; padding: 0 6px; border-radius: 7px; color: var(--as-ink); text-align: left; transition: background-color 0.12s; }
button.ao-row:hover { background: var(--as-hover); }
.ao-row__name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ao-row__meta { flex: none; color: var(--as-muted); font-size: 12px; }
.ao-tasks { display: grid; margin: 0; padding: 0; list-style: none; }
.ao-task { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; gap: 10px; padding: 10px 0; box-shadow: inset 0 -0.5px var(--as-line); }
.ao-task:last-child { box-shadow: none; }
.ao-task__state { display: grid; place-items: center; height: 20px; color: var(--as-faint); }
.ao-task__state > * { width: 16px; height: 16px; }
.ao-task__state[data-status="running"] { color: var(--ao-run); }
.ao-task__state[data-status="failed"] { color: var(--ao-fail); }
.ao-task__main { display: grid; gap: 2px; min-width: 0; }
.ao-task__title { overflow: hidden; color: var(--as-ink); line-height: 20px; text-overflow: ellipsis; white-space: nowrap; }
.ao-task[data-status="queued"] .ao-task__title { color: var(--as-muted); }
.ao-task__meta { display: flex; align-items: center; gap: 4px; overflow: hidden; color: var(--as-muted); font-size: 12px; line-height: 16px; white-space: nowrap; }
.ao-task__nums { display: grid; justify-items: end; gap: 2px; color: var(--as-muted); font-size: 12px; line-height: 20px; }
.ao-task__ms { color: var(--as-faint); line-height: 16px; }

/* Run panel */
.ao-run { position: relative; display: flex; flex: none; flex-direction: column; background: var(--as-main); box-shadow: inset 0 0.5px var(--as-line-strong); transition: height 0.2s cubic-bezier(0.22, 1, 0.36, 1); }
.ao-run__grip { position: absolute; z-index: 3; top: -3px; right: 0; left: 0; height: 6px; cursor: row-resize; touch-action: none; }
.ao-run__grip:hover, .ao-run__grip:focus-visible { background: linear-gradient(transparent 2px, var(--as-line-strong) 2px, var(--as-line-strong) 4px, transparent 4px); outline: none; }
.ao-run__head { display: flex; flex: none; align-items: center; gap: 8px; height: 44px; padding: 0 8px 0 10px; box-shadow: inset 0 -0.5px var(--as-line); }
.ao-tabs { position: relative; display: flex; gap: 2px; }
.ao-tabs__fill { position: absolute; top: 0; left: 0; height: 28px; border-radius: 6px; background: var(--as-chip); transition: transform 0.38s cubic-bezier(0.32, 0.72, 0, 1), width 0.38s cubic-bezier(0.32, 0.72, 0, 1); }
.ao-tabs > button { position: relative; transition: color 0.2s; }
.ao-tabs[data-fill] > [aria-selected="true"] { background: none; }
.ao-tabs > button { padding: 0 8px; }
.ao-tabs__icon { width: 14px; height: 14px; }
.ao-tabs__count { padding: 0 4px; border-radius: 4px; background: var(--ao-fail-bg); color: var(--ao-fail); font-size: 11px; line-height: 16px; }
.ao-sum { display: flex; flex: 1; align-items: center; justify-content: flex-end; gap: 16px; margin: 0 4px 0 0; color: var(--as-muted); font-size: 12px; line-height: 16px; }
.ao-sum dd { display: flex; align-items: center; gap: 6px; margin: 0; }
.ao-sum__icon, .ao-progress { width: 14px; height: 14px; flex: none; }
.ao-sum__time { min-width: 37px; }
.ao-sum__tokens { min-width: 41px; }
.ao-sum__cost { min-width: 40px; color: var(--as-ink); font-size: 13px; font-weight: 500; text-align: right; }
.ao-run__body { position: relative; flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; }
.ao-run__empty { height: 100%; }

.ao-trace { position: relative; min-width: 640px; padding-bottom: 8px; }
.ao-trace__axis, .ao-trace__row { display: grid; grid-template-columns: 260px minmax(0, 1fr) 64px; column-gap: 14px; align-items: center; padding: 0 10px; }
.ao-trace__axis { position: sticky; z-index: 2; top: 0; height: 28px; background: var(--as-main); box-shadow: inset 0 -0.5px var(--as-line); color: var(--as-muted); font-size: 10px; font-weight: 500; line-height: 16px; letter-spacing: 0.5px; text-transform: uppercase; }
.ao-trace__ticks { position: relative; height: 28px; }
.ao-trace__ticks > span { position: absolute; top: 6px; padding-left: 5px; font-size: 11px; letter-spacing: 0; text-transform: none; white-space: nowrap; }
.ao-trace__ticks > span[data-last] { padding: 0 5px 0 0; transform: translateX(-100%); }
.ao-trace__rows { position: relative; padding-top: 4px; }
.ao-trace__grid { position: absolute; top: 0; bottom: 0; left: 284px; right: 88px; pointer-events: none; }
.ao-trace__grid > i { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--ao-grid); }
.ao-trace__now { position: absolute; z-index: 1; top: 0; bottom: 0; width: 1px; background: var(--ao-now); }
.ao-trace__row { position: relative; height: 28px; color: var(--as-ink); cursor: default; transition: background-color 0.12s, opacity 0.2s; scroll-margin-top: 32px; }
.ao-trace__row:hover { background: var(--as-hover); }
.ao-trace__row[data-on], .ao-trace__row[data-on]:hover { background: var(--ao-row-on); }
.ao-bar { transition: box-shadow 0.16s; }
.ao-trace__row[data-on] .ao-bar { box-shadow: inset 0 0 0 1px var(--ao-bar-on); }
.ao-trace__row[data-dim], .ao-cost tr[data-dim], .ao-event[data-dim] { opacity: 0.4; }
.ao-trace__name { display: flex; align-items: center; gap: 6px; min-width: 0; height: 20px; }
.ao-trace__chev { display: grid; flex: none; place-items: center; width: 16px; height: 18px; border-radius: 4px; color: var(--as-faint); transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1); }
.ao-trace__chev > * { width: 12px; height: 12px; }
.ao-trace__chev[data-open] { transform: rotate(90deg); }
.ao-trace__title { min-width: 0; overflow: hidden; color: var(--as-strong); font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.ao-trace__sq { flex: none; width: 8px; height: 8px; border-radius: 2px; background: var(--ao-llm); }
.ao-trace__sq[data-kind="tool"] { background: var(--ao-tool); }
.ao-trace__call { flex: none; max-width: 60%; overflow: hidden; color: var(--as-ink); text-overflow: ellipsis; white-space: nowrap; }
.ao-trace__detail { min-width: 0; overflow: hidden; color: var(--as-muted); font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.ao-trace__track { position: relative; height: 28px; }
.ao-trace__dur { color: var(--as-muted); font-size: 12.5px; text-align: right; white-space: nowrap; }
.ao-bar { position: absolute; top: 9px; height: 10px; overflow: hidden; border-radius: 4px; background: var(--ao-bar); box-shadow: inset 0 0 0 0.5px var(--ao-bar-ring); animation: ao-grow 0.56s cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.ao-bar[data-status="waiting"] { background: repeating-linear-gradient(-45deg, var(--ao-bar) 0 4px, transparent 4px 7px); }
.ao-bar[data-status="failed"] { background: var(--ao-fail-bg); box-shadow: inset 0 0 0 0.5px var(--ao-fail-ring); }
.ao-bar[data-status="running"]::before, .ao-call[data-status="running"]::before { content: ""; position: absolute; inset: 0; opacity: 0.7; background: linear-gradient(90deg, transparent, var(--as-card), transparent) no-repeat -60px 0 / 60px 100%; animation: ao-sweep 1.5s linear infinite; }
.ao-bar[data-status="running"]::after { content: ""; position: absolute; top: 0; right: 0; bottom: 0; width: 28px; background: linear-gradient(90deg, transparent, var(--ao-glow)); animation: ao-glow 1.1s ease-in-out infinite alternate; }
.ao-bar__call { position: absolute; top: 2px; height: 6px; border-radius: 2px; background: var(--ao-llm); opacity: 0.45; }
.ao-bar__call[data-kind="tool"] { background: var(--ao-tool); }
.ao-call { position: absolute; top: 8px; height: 12px; overflow: hidden; border-radius: 4px; background: color-mix(in srgb, var(--ao-llm) 30%, transparent); box-shadow: inset 0 0 0 1px var(--ao-llm); animation: ao-grow 0.56s cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.ao-call[data-kind="tool"] { background: color-mix(in srgb, var(--ao-tool) 30%, transparent); box-shadow: inset 0 0 0 1px var(--ao-tool); }
.ao-call[data-status="failed"] { background: var(--ao-fail-bg); box-shadow: inset 0 0 0 1px var(--ao-fail-ring); }
.ao[data-paused] .ao-bar::before, .ao[data-paused] .ao-bar::after, .ao[data-paused] .ao-call::before { animation-play-state: paused; }
@keyframes ao-grow { from { clip-path: inset(0 100% 0 0 round 4px); } to { clip-path: inset(0 round 4px); } }
@keyframes ao-sweep { to { background-position: calc(100% + 60px) 0; } }
@keyframes ao-glow { from { opacity: 0.45; } to { opacity: 1; } }

.ao-cost { width: 100%; min-width: 760px; border-collapse: collapse; color: var(--as-ink); font-variant-numeric: tabular-nums; }
.ao-cost th, .ao-cost td { height: 30px; padding: 0 10px; font-weight: 400; text-align: left; white-space: nowrap; }
.ao-cost thead th { position: sticky; z-index: 1; top: 0; height: 28px; background: var(--as-main); box-shadow: inset 0 -0.5px var(--as-line); color: var(--as-muted); font-size: 10px; font-weight: 500; letter-spacing: 0.5px; text-transform: uppercase; }
.ao-cost thead th:first-child, .ao-cost tfoot th { padding-left: 16px; }
.ao-cost [data-num] { width: 81px; text-align: right; }
.ao-cost thead th[data-num] { color: var(--as-text); }
.ao-cost td[data-num] { color: var(--as-text); }
.ao-cost td[data-strong] { color: var(--as-ink); font-weight: 500; }
.ao-cost__model { width: 174px; color: var(--as-muted); }
td.ao-cost__model { color: var(--as-muted); }
.ao-cost__share { width: 151px; padding: 0 4px 0 8px !important; }
.ao-cost__bar { display: block; height: 6px; overflow: hidden; border-radius: 3px; background: var(--ao-well); }
.ao-cost__bar > i { display: block; height: 100%; border-radius: 3px; background: var(--as-faint); transition: width 0.3s; }
.ao-cost .ao-cost__branch, .ao-cost thead th.ao-cost__branch { width: 116px; color: var(--as-muted); }
.ao-cost tbody tr { cursor: default; transition: background-color 0.12s, opacity 0.2s; }
.ao-cost tbody tr:hover { background: var(--as-hover); }
.ao-cost tbody tr[data-on] { background: var(--ao-row-on); }
.ao-cost tbody tr:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; }
.ao-cost__agent { display: flex; align-items: center; gap: 8px; min-width: 0; }
.ao-cost__name { overflow: hidden; text-overflow: ellipsis; }
.ao-cost tfoot th, .ao-cost tfoot td { box-shadow: inset 0 0.5px var(--as-line); font-weight: 500; }

.ao-events { margin: 0; padding: 4px 6px 8px; list-style: none; }
.ao-events > li { animation: ao-rise 0.32s cubic-bezier(0.22, 1, 0.36, 1) both; }
.ao-event { display: grid; grid-template-columns: 44px 16px 140px minmax(0, 1fr) auto; column-gap: 10px; align-items: center; width: 100%; height: 32px; padding: 0 10px 0 8px; border-radius: 6px; color: var(--as-ink); text-align: left; transition: background-color 0.12s, opacity 0.2s; }
button.ao-event:hover { background: var(--as-hover); }
.ao-event__at { color: var(--as-muted); font-size: 12px; }
.ao-event__icon { width: 14px; height: 14px; color: var(--as-muted); }
.ao-event[data-type="error"] .ao-event__icon { color: var(--ao-fail); }
.ao-event[data-type="approval"] .ao-event__icon { color: var(--ao-wait); }
.ao-event__who { overflow: hidden; color: var(--as-strong); font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.ao-event__text { overflow: hidden; color: var(--as-text); text-overflow: ellipsis; white-space: nowrap; }
.ao-tag { padding: 0 6px; border-radius: 4px; background: var(--as-chip); color: var(--as-muted); font-size: 11px; line-height: 16px; white-space: nowrap; }
.ao-tag[data-type="error"] { background: var(--ao-fail-bg); color: var(--ao-fail); }
.ao-tag[data-type="approval"] { background: var(--ao-wait-bg); color: var(--ao-wait); }
@keyframes ao-rise { from { opacity: 0; transform: translateY(-4px); } }

/* Toast */
.ao-toast { position: absolute; z-index: 8; bottom: 64px; left: 50%; transform: translateX(-50%); pointer-events: none; }
.ao-toast__box { display: block; padding: 7px 12px; border-radius: 8px; background: var(--ao-card); box-shadow: var(--ao-shadow-float); color: var(--as-ink); white-space: nowrap; }
.ao-toast-enter-active, .ao-toast-leave-active { transition: opacity 0.2s, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1); }
.ao-toast-enter-from, .ao-toast-leave-to { opacity: 0; transform: translateY(6px); }

@media (prefers-reduced-motion: reduce) {
  .ao-bar::before, .ao-bar::after, .ao-call::before { display: none; }
  .ao-tabs__fill, .ao-world[data-glide], .ao-panel-enter-active, .ao-events > li, .ao-bar, .ao-call { transition: none; animation: none; }
}
</style>

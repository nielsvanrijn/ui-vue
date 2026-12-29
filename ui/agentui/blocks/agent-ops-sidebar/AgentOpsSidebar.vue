<script lang="ts">
export interface AgentOpsWorkspace {
  name: string
  /** Iconify name, or use the `logo` slot; the name's first letter without either */
  logo?: string
  /** Makes the workspace a button with an up-down chevron */
  onSwitch?: () => void
}

export interface AgentOpsNavItem {
  id: string
  label: string
  /** Iconify name, or use the `nav-icon` slot */
  icon?: string
  /** The pixel mark in place of an icon */
  agent?: boolean
  /** Quiet number at the end of the row */
  meta?: string | number
  /** A round count at the end of the row */
  badge?: string | number
}

export interface AgentOpsTool {
  id: string
  name: string
  /** Iconify name, or use the `tool` slot; the name's first letter without either */
  icon?: string
  /** Colour of a one-colour icon; without an icon it fills the tile */
  color?: string
}

export interface AgentOpsAgent {
  id: string
  name: string
  on?: boolean
  /** The mark twinkles while the agent works */
  busy?: boolean
  /** Any CSS colour, for the mark and its square in the rail */
  color?: string
  /** Runs today */
  runs?: number
  /** In the order the agent goes through them; more than four show as three and +N */
  tools?: AgentOpsTool[]
}

export interface AgentOpsActivity {
  /** Runs per hour, up to 24; the last is the current hour */
  hours: number[]
  /** Indexes of the hours with retries */
  retries?: number[]
  status?: { label: string, tone?: 'ok' | 'warn' | 'error' | 'idle' }
  /** Hour of the day (0–23) the last bar stands for */
  now?: number
}

export interface AgentOpsUser {
  name: string
  detail?: string
  /** Image URL; initials without it */
  avatar?: string
  onSettings?: () => void
}

export interface AgentOpsLabels {
  nav: string
  search: string
  agents: string
  filter: string
  paused: string
  activity: string
  run: string
  runs: string
  retry: string
  retries: string
  noRetries: string
  hadRetries: string
  retriesAt: string
  worksThrough: string
  settings: string
  collapse: string
  expand: string
}

const LABELS: AgentOpsLabels = {
  nav: 'Main',
  search: 'Search',
  agents: 'Pinned agents',
  filter: 'Filter agents',
  paused: 'Paused',
  activity: 'Last 24 hours',
  run: 'run',
  runs: 'runs',
  retry: 'retry',
  retries: 'retries',
  noRetries: 'No retries',
  hadRetries: 'Had retries',
  retriesAt: 'Retries at',
  worksThrough: 'Works through',
  settings: 'Settings',
  collapse: 'Close sidebar',
  expand: 'Open sidebar',
}

const CARD_W = 128
const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, n) : 0)
const count = (n: number) => new Intl.NumberFormat('en-US').format(n)
const pad = (h: number) => String(((h % 24) + 24) % 24).padStart(2, '0')

function initials(name: string) {
  const words = name.trim().split(/\s+/)
  return [words[0], words.length > 1 ? words.at(-1) : ''].map(w => [...(w ?? '')][0] ?? '').join('').toUpperCase()
}
function unique<T extends { id: string }>(items: T[], seen = new Set<string>()) {
  return items.filter(item => !!item?.id && !seen.has(item.id) && !!seen.add(item.id))
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue'
import AgentMark from '../../agents/agent-board/AgentMark.vue'
import Switch from '../../inputs/switch/Switch.vue'

const props = withDefaults(defineProps<{
  workspace: AgentOpsWorkspace
  /** A search row on top of the list, with its key on the right */
  search?: { label?: string, shortcut?: string, onOpen: () => void }
  nav?: AgentOpsNavItem[]
  /** Pinned agents, a card each */
  agents?: AgentOpsAgent[]
  /** Shows the switch on every card */
  onToggleAgent?: (id: string, on: boolean) => void
  /** Shows the filter button next to the label */
  onFilterAgents?: () => void
  activity?: AgentOpsActivity
  user?: AgentOpsUser
  /** Id of the place or agent you're in */
  current?: string
  /** Folds the sidebar into a rail – v-model:collapsed */
  collapsed?: boolean
  defaultCollapsed?: boolean
  labels?: Partial<AgentOpsLabels>
}>(), {
  search: undefined,
  nav: () => [],
  agents: () => [],
  onToggleAgent: undefined,
  onFilterAgents: undefined,
  activity: undefined,
  user: undefined,
  current: undefined,
  collapsed: undefined,
  defaultCollapsed: false,
  labels: undefined,
})

const emit = defineEmits<{
  /** A place or agent was clicked */
  'select': [id: string]
  'update:current': [id: string]
  /** An agent's card was clicked */
  'selectAgent': [id: string]
  'update:collapsed': [collapsed: boolean]
}>()

defineSlots<{
  /** The glyph on the workspace's tile */
  'logo'?: () => unknown
  'nav-icon'?: (p: { item: AgentOpsNavItem }) => unknown
  /** A tool's logo on its tile */
  'tool'?: (p: { tool: AgentOpsTool, agent: AgentOpsAgent }) => unknown
}>()

const L = computed(() => ({ ...LABELS, ...props.labels }))
const uid = useId()

const inner = ref(props.defaultCollapsed)
const folded = computed(() => props.collapsed ?? inner.value)
function toggle() {
  const next = !folded.value
  inner.value = next
  hour.value = null
  emit('update:collapsed', next)
}

function pick(id: string) {
  emit('select', id)
  emit('update:current', id)
}
function pickAgent(id: string) {
  emit('selectAgent', id)
  pick(id)
}

// Places and agents share `current`, so an id counts once across both
const rows = computed(() => {
  const seen = new Set<string>()
  return { nav: unique(props.nav, seen), agents: unique(props.agents, seen) }
})
function toolsOf(agent: AgentOpsAgent) {
  const all = unique(agent.tools ?? [])
  const shown = all.length > 4 ? all.slice(0, 3) : all
  return { all, shown, rest: all.length - shown.length }
}
const runsText = (n: number) => `${count(n)} ${n === 1 ? L.value.run : L.value.runs}`

// The chart
const bars = computed(() => {
  const hours = (props.activity?.hours ?? []).slice(-24)
  // Indexes count from the first hour passed in, also when older hours are cut off
  const cut = (props.activity?.hours.length ?? 0) - hours.length
  const retries = new Set((props.activity?.retries ?? []).map(i => i - cut))
  const max = Math.max(1, ...hours.map(num))
  const now = Number.isFinite(props.activity?.now) ? Math.round(props.activity!.now!) : 23
  return hours.map((raw, i) => {
    const from = now - (hours.length - 1 - i)
    return { runs: num(raw), retry: retries.has(i), scale: num(raw) ? Math.max(0.06, num(raw) / max) : 0.03, from: pad(from), span: `${pad(from)}:00–${pad(from + 1)}:00` }
  })
})
const total = computed(() => bars.value.reduce((sum, b) => sum + b.runs, 0))
const retried = computed(() => bars.value.filter(b => b.retry))
const retriesText = computed(() => {
  const n = retried.value.length
  return n ? `${n} ${n === 1 ? L.value.retry : L.value.retries}` : L.value.noRetries
})
const chartLabel = computed(() => [
  `${L.value.activity}: ${runsText(total.value)}`,
  retried.value.length ? `${L.value.retriesAt} ${retried.value.map(b => `${b.from}:00`).join(', ')}` : L.value.noRetries,
].join('. '))
// Every quarter of the day and the current hour
const ticks = computed(() => {
  const n = bars.value.length
  if (!n) return []
  const at = n > 6 ? [0, 0.25, 0.5, 0.75].map(k => Math.round(k * n)) : [0]
  return [...new Set([...at, n - 1])].map(i => ({ i, label: bars.value[i]!.from }))
})

const chart = useTemplateRef<HTMLElement>('chart')
const hour = ref<number | null>(null)
const byKey = ref(false)
const shown = computed(() => (hour.value == null ? null : bars.value[hour.value] ?? null))
// The card fades out where it was, with what it said
const last = ref<{ i: number, runs: number, retry: boolean, span: string }>()
function show(i: number | null, key = false) {
  hour.value = i
  byKey.value = key
  const bar = i == null ? undefined : bars.value[i]
  if (i != null && bar) last.value = { i, runs: bar.runs, retry: bar.retry, span: bar.span }
}
const card = computed(() => (shown.value && hour.value != null ? { i: hour.value, ...shown.value } : last.value))
// Centred on its bar, held inside the chart
const cardLeft = computed(() => {
  const mid = ((card.value?.i ?? 0) + 0.5) / Math.max(1, bars.value.length)
  return `clamp(-8px, calc(${mid * 100}% - ${CARD_W / 2}px), calc(100% - ${CARD_W - 8}px))`
})
const isRtl = () => !!chart.value && getComputedStyle(chart.value).direction === 'rtl'
function onMove(e: PointerEvent) {
  const el = chart.value
  if (!el || !bars.value.length) return
  const r = el.getBoundingClientRect()
  const at = (isRtl() ? r.right - e.clientX : e.clientX - r.left) / r.width
  const i = Math.min(bars.value.length - 1, Math.max(0, Math.floor(at * bars.value.length)))
  if (i !== hour.value) show(i)
}
function onLeave() {
  if (!byKey.value) hour.value = null
}
function onKey(e: KeyboardEvent) {
  const n = bars.value.length
  if (!n) return
  if (e.key === 'Escape') {
    if (hour.value == null) return
    e.preventDefault()
    e.stopPropagation()
    hour.value = null
    return
  }
  const dir = isRtl() ? -1 : 1
  const step = e.key === 'ArrowRight' ? dir : e.key === 'ArrowLeft' ? -dir : 0
  let next: number
  if (step) next = hour.value == null ? (step > 0 ? 0 : n - 1) : hour.value + step
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = n - 1
  else return
  e.preventDefault()
  show(Math.min(n - 1, Math.max(0, next)), true)
}

// The list fades out at the bottom while there is more below
const list = useTemplateRef<HTMLElement>('list')
const content = useTemplateRef<HTMLElement>('content')
const more = ref(false)
let observer: ResizeObserver | undefined
function measure() {
  const el = list.value
  if (el) more.value = el.scrollHeight - el.clientHeight - el.scrollTop > 2
}
onMounted(() => {
  measure()
  observer = new ResizeObserver(measure)
  if (list.value) observer.observe(list.value)
  if (content.value) observer.observe(content.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <aside class="ui-aosb" :aria-label="`${workspace.name} menu`" :data-folded="folded || undefined">
    <div class="aosb-top">
      <component
        :is="workspace.onSwitch ? 'button' : 'div'"
        :type="workspace.onSwitch ? 'button' : undefined"
        class="aosb-ws aosb-words"
        :inert="folded"
        @click="workspace.onSwitch?.()"
      >
        <span class="aosb-logo" aria-hidden="true">
          <slot name="logo">
            <UIcon v-if="workspace.logo" :name="workspace.logo" />
            <template v-else>{{ initials(workspace.name)[0] }}</template>
          </slot>
        </span>
        <span class="aosb-ws-name" :title="workspace.name">{{ workspace.name }}</span>
        <UIcon v-if="workspace.onSwitch" name="i-hugeicons-unfold-more" class="aosb-chevron" />
      </component>
      <button type="button" class="aosb-icon-btn aosb-fold" :aria-label="folded ? L.expand : L.collapse" :title="folded ? L.expand : L.collapse" :aria-expanded="!folded" @click="toggle">
        <UIcon name="i-hugeicons-sidebar-left" class="aosb-flip" />
      </button>
    </div>

    <div ref="list" class="aosb-list" :data-more="more || undefined" @scroll.passive="measure">
      <div ref="content">
        <nav v-if="search || rows.nav.length" class="aosb-rows" :aria-label="L.nav">
          <button v-if="search" type="button" class="aosb-row" :title="search.label ?? L.search" :aria-keyshortcuts="search.shortcut" @click="search.onOpen()">
            <span class="aosb-ico" aria-hidden="true"><UIcon name="i-hugeicons-search-01" /></span>
            <span class="aosb-label aosb-words">{{ search.label ?? L.search }}</span>
            <kbd v-if="search.shortcut" class="aosb-key aosb-words" aria-hidden="true">{{ search.shortcut }}</kbd>
          </button>
          <button
            v-for="item in rows.nav"
            :key="item.id"
            type="button"
            class="aosb-row"
            :aria-current="current === item.id ? 'page' : undefined"
            :title="item.label"
            @click="pick(item.id)"
          >
            <span class="aosb-ico" aria-hidden="true">
              <slot name="nav-icon" :item="item">
                <AgentMark v-if="item.agent" :id="item.id" full color="currentColor" :size="12" />
                <UIcon v-else-if="item.icon" :name="item.icon" />
              </slot>
            </span>
            <span class="aosb-label aosb-words">{{ item.label }}</span>
            <span v-if="item.badge != null && item.badge !== ''" class="aosb-badge aosb-words">{{ item.badge }}</span>
            <span v-else-if="item.meta != null && item.meta !== ''" class="aosb-meta aosb-words">{{ item.meta }}</span>
          </button>
        </nav>

        <section v-if="rows.agents.length" class="aosb-agents" :aria-labelledby="`${uid}-agents`">
          <div class="aosb-head">
            <h2 :id="`${uid}-agents`" class="aosb-words">{{ L.agents }}</h2>
            <button v-if="onFilterAgents" type="button" class="aosb-icon-btn aosb-filter aosb-words" :inert="folded" :aria-label="L.filter" :title="L.filter" @click="onFilterAgents()">
              <UIcon name="i-hugeicons-filter-horizontal" />
            </button>
          </div>
          <ul class="aosb-cards">
            <li
              v-for="agent in rows.agents"
              :key="agent.id"
              class="aosb-card"
              :data-off="!agent.on || undefined"
              :data-current="current === agent.id || undefined"
              :style="{ '--aosb-own': agent.color }"
            >
              <button
                type="button"
                class="aosb-open"
                :aria-label="agent.name"
                :aria-describedby="`${uid}-${agent.id}`"
                :aria-current="current === agent.id ? 'page' : undefined"
                :title="agent.name"
                @click="pickAgent(agent.id)"
              />
              <span class="aosb-mark"><AgentMark :id="agent.id" :size="12" color="var(--aosb-own, var(--aosb-blue-mark))" :working="agent.on && agent.busy" /></span>
              <span class="aosb-name aosb-words" aria-hidden="true">{{ agent.name }}</span>
              <Switch
                v-if="onToggleAgent"
                size="sm"
                class="aosb-switch aosb-words"
                :aria-label="agent.name"
                :model-value="!!agent.on"
                :inert="folded"
                @update:model-value="onToggleAgent(agent.id, $event)"
              />
              <span class="aosb-tools aosb-words" aria-hidden="true">
                <span v-for="tool in toolsOf(agent).shown" :key="tool.id" class="aosb-tool" :title="tool.name" :style="!tool.icon && !$slots.tool && tool.color ? { background: tool.color, color: '#fff' } : undefined">
                  <slot name="tool" :tool="tool" :agent="agent">
                    <UIcon v-if="tool.icon" :name="tool.icon" :style="{ color: tool.color }" />
                    <template v-else>{{ initials(tool.name)[0] }}</template>
                  </slot>
                </span>
                <span v-if="toolsOf(agent).rest" class="aosb-tool aosb-tool--rest">+{{ toolsOf(agent).rest }}</span>
              </span>
              <span class="aosb-runs aosb-words" aria-hidden="true">{{ agent.on ? runsText(num(agent.runs)) : L.paused }}</span>
              <span :id="`${uid}-${agent.id}`" class="sr-only">
                {{ agent.on ? runsText(num(agent.runs)) : L.paused }}.
                <template v-if="toolsOf(agent).all.length">{{ L.worksThrough }} {{ toolsOf(agent).all.map(t => t.name).join(', ') }}.</template>
              </span>
            </li>
          </ul>
        </section>
      </div>
    </div>

    <section v-if="activity" class="aosb-activity aosb-words" :inert="folded" :aria-labelledby="`${uid}-activity`">
      <div class="aosb-activity-in">
        <div class="aosb-activity-head">
          <h2 :id="`${uid}-activity`">{{ L.activity }}</h2>
          <span v-if="activity.status" class="aosb-status" :data-tone="activity.status.tone ?? 'ok'"><i aria-hidden="true" />{{ activity.status.label }}</span>
        </div>
        <div class="aosb-plot">
          <div
            ref="chart"
            class="aosb-chart"
            role="img"
            tabindex="0"
            :aria-label="chartLabel"
            :data-hover="shown ? '' : undefined"
            @pointermove="onMove"
            @pointerdown="onMove"
            @pointerleave="onLeave"
            @keydown="onKey"
            @blur="show(null)"
          >
            <span v-for="(bar, i) in bars" :key="i" class="aosb-bar" :data-on="hour === i || undefined" :data-retry="bar.retry || undefined" :data-now="i === bars.length - 1 || undefined">
              <i :style="{ height: `${bar.scale * 100}%` }" />
            </span>
          </div>
          <div class="aosb-hour" :data-open="shown ? '' : undefined" :style="{ insetInlineStart: cardLeft }" aria-hidden="true">
            <template v-if="card">
              <b><bdi dir="ltr">{{ card.span }}</bdi></b>
              <span><i data-dot="runs" />{{ runsText(card.runs) }}</span>
              <span><i :data-dot="card.retry ? 'retry' : 'none'" />{{ card.retry ? L.hadRetries : L.noRetries }}</span>
            </template>
          </div>
          <p class="sr-only" aria-live="polite">{{ byKey && shown ? `${shown.span}, ${runsText(shown.runs)}, ${shown.retry ? L.hadRetries : L.noRetries}` : '' }}</p>
        </div>
        <div class="aosb-ticks" aria-hidden="true">
          <span v-for="(tick, k) in ticks" :key="tick.i" :style="k === ticks.length - 1 && k ? { insetInlineEnd: 0 } : { insetInlineStart: `${k * 25 * 0.945}%` }">{{ tick.label }}</span>
        </div>
        <div class="aosb-sum">
          <span>{{ runsText(total) }}</span>
          <span>{{ retriesText }}</span>
        </div>
      </div>
    </section>

    <div v-if="user" class="aosb-user">
      <span class="aosb-avatar" :title="folded ? user.name : undefined">
        <img v-if="user.avatar" :src="user.avatar" alt="">
        <template v-else>{{ initials(user.name) }}</template>
      </span>
      <span class="aosb-who aosb-words">
        <span class="aosb-user-name" :title="user.name">{{ user.name }}</span>
        <span v-if="user.detail" class="aosb-detail" :title="user.detail">{{ user.detail }}</span>
      </span>
      <button v-if="user.onSettings" type="button" class="aosb-settings aosb-words" :inert="folded" :aria-label="L.settings" :title="L.settings" @click="user.onSettings()">
        <UIcon name="i-hugeicons-settings-01" />
      </button>
    </div>
  </aside>
</template>

<style>
.ui-aosb {
  --aosb-bg: #f8f8f8;
  --aosb-line: rgba(0, 0, 0, 0.06);
  --aosb-ink: rgba(0, 0, 0, 0.88);
  --aosb-text: rgba(0, 0, 0, 0.61);
  --aosb-faint: rgba(0, 0, 0, 0.45);
  --aosb-solid: rgba(0, 0, 0, 0.88);
  --aosb-on-solid: #fcfcfc;
  --aosb-fill: rgba(0, 0, 0, 0.05);
  --aosb-hover: rgba(0, 0, 0, 0.035);
  --aosb-card: #fff;
  --aosb-card-current: #ededed;
  --aosb-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --aosb-lift: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 2px 4px -1px rgba(0, 0, 0, 0.08), 0 4px 10px -2px rgba(0, 0, 0, 0.06);
  --aosb-blue: #0190fe;
  --aosb-pink: #ee3e9e;
  --aosb-badge: color-mix(in srgb, #0190fe 82%, #000);
  --aosb-blue-mark: rgba(0, 96, 226, 0.78);
  --aosb-focus: rgba(0, 96, 226, 0.7);
  --aosb-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --icon-stroke: 1.5;
  position: relative;
  display: flex;
  flex: none;
  flex-direction: column;
  box-sizing: border-box;
  width: var(--ui-aosb-w, 272px);
  height: 100%;
  min-height: 0;
  padding: 14px 12px 12px;
  overflow: hidden;
  border-radius: 12px;
  background: var(--aosb-bg);
  box-shadow: inset 0 0 0 0.5px var(--aosb-line);
  color: var(--aosb-ink);
  font-size: 13px;
  line-height: 20px;
  -webkit-font-smoothing: antialiased;
  transition: width 320ms var(--aosb-ease);
}
.dark .ui-aosb {
  --aosb-bg: #161616;
  --aosb-line: rgba(255, 255, 255, 0.08);
  --aosb-ink: rgba(255, 255, 255, 0.92);
  --aosb-text: rgba(255, 255, 255, 0.64);
  --aosb-faint: rgba(255, 255, 255, 0.46);
  --aosb-solid: #f2f2f2;
  --aosb-on-solid: rgba(0, 0, 0, 0.88);
  --aosb-fill: rgba(255, 255, 255, 0.08);
  --aosb-hover: rgba(255, 255, 255, 0.05);
  --aosb-card: #222;
  --aosb-card-current: #2c2c2c;
  --aosb-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.4);
  --aosb-lift: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 4px 10px -2px rgba(0, 0, 0, 0.5);
  --aosb-blue: #4fb0fe;
  --aosb-pink: #f06db5;
  --aosb-badge: color-mix(in srgb, #4fb0fe 82%, #fff);
  --aosb-blue-mark: rgba(77, 141, 255, 0.85);
  --aosb-focus: rgba(77, 141, 255, 0.8);
}
.ui-aosb[data-folded] { width: 56px; }
.ui-aosb :is(button, h2, ul) { margin: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: start; list-style: none; }
.ui-aosb button { cursor: pointer; -webkit-tap-highlight-color: transparent; }
.ui-aosb :is(button, .aosb-chart):focus-visible { outline: 2px solid var(--aosb-focus); outline-offset: -2px; }

/* Words fade as the sidebar folds; visibility follows so they can't be clicked or found by Tab */
.aosb-words { transition: opacity 160ms ease, visibility 160ms; }
.ui-aosb[data-folded] .aosb-words { opacity: 0; visibility: hidden; }

.aosb-top { position: relative; flex: none; height: 32px; }
.aosb-ws { position: absolute; inset-block: 0; inset-inline-start: 0; display: flex; align-items: center; box-sizing: border-box; max-width: calc(var(--ui-aosb-w, 272px) - 60px); padding-inline: 4px 6px !important; border-radius: 8px; }
button.aosb-ws { transition: opacity 160ms ease, visibility 160ms, background-color 140ms ease; }
button.aosb-ws:hover { background: var(--aosb-hover); }
.aosb-logo { display: grid; flex: none; place-items: center; width: 24px; height: 24px; border-radius: 7px; background: var(--aosb-solid); color: var(--aosb-on-solid); font-size: 12px; font-weight: 600; line-height: 1; }
.aosb-logo :is(svg, .iconify) { width: 13px; height: 13px; }
.aosb-ws-name { min-width: 0; margin-inline-start: 10px; overflow: hidden; font-size: 15px; font-weight: 500; letter-spacing: -0.15px; text-overflow: ellipsis; white-space: nowrap; }
.aosb-chevron { flex: none; width: 14px; height: 14px; margin-inline-start: 6px; color: var(--aosb-faint); }
.ui-aosb .aosb-icon-btn { display: grid; flex: none; place-items: center; width: 28px; height: 28px; border-radius: 6px; color: var(--aosb-faint); transition: opacity 160ms ease, visibility 160ms, background-color 140ms ease, color 140ms ease; }
.ui-aosb .aosb-icon-btn:hover { background: var(--aosb-fill); color: var(--aosb-ink); }
.aosb-icon-btn :is(svg, .iconify) { width: 16px; height: 16px; }
.aosb-fold { position: absolute; top: 2px; inset-inline-end: 0; transition: inset-inline-end 320ms var(--aosb-ease), background-color 140ms ease, color 140ms ease !important; }
.ui-aosb[data-folded] .aosb-fold { inset-inline-end: 2px; }
.aosb-flip:dir(rtl) { transform: scaleX(-1); }

/* Reaches the sidebar's edges, so the cards' shadows aren't cut off */
.aosb-list { flex: 1 1 0; min-height: 0; margin: 0 -12px; padding: 12px; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: none; }
.aosb-list::-webkit-scrollbar { display: none; }
.aosb-list[data-more] { mask-image: linear-gradient(#000 calc(100% - 40px), transparent); }
.aosb-rows { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1px; }
.ui-aosb .aosb-row { display: flex; align-items: center; min-width: 0; height: 32px; padding-inline: 8px 6px; overflow: hidden; border-radius: 6px; white-space: nowrap; transition: background-color 140ms ease; }
.ui-aosb .aosb-row:hover { background: var(--aosb-hover); }
.ui-aosb .aosb-row[aria-current] { background: var(--aosb-fill); }
.aosb-ico { display: grid; flex: none; place-items: center; width: 16px; height: 16px; color: var(--aosb-faint); }
.aosb-row[aria-current] .aosb-ico { color: var(--aosb-ink); }
.aosb-ico :is(svg, .iconify) { width: 16px; height: 16px; }
.aosb-label { flex: 1 1 0; min-width: 0; margin-inline-start: 10px; overflow: hidden; text-overflow: ellipsis; }
.aosb-key, .aosb-meta, .aosb-badge { flex: none; box-sizing: border-box; min-width: 20px; height: 20px; margin-inline-start: 10px; text-align: center; }
.aosb-key { padding: 0 4px; border-radius: 6px; background: var(--aosb-card); box-shadow: var(--aosb-shadow); color: var(--aosb-faint); font: inherit; }
.aosb-meta { color: var(--aosb-faint); font-size: 12px; font-variant-numeric: tabular-nums; }
.aosb-badge { padding: 0 6px; border-radius: 999px; background: color-mix(in srgb, var(--aosb-blue) 14%, transparent); color: var(--aosb-badge); font-size: 12px; font-weight: 500; font-variant-numeric: tabular-nums; }

.aosb-agents { margin-top: 16px; }
.aosb-agents:first-child { margin-top: 0; }
.aosb-head { display: flex; align-items: center; height: 24px; margin-bottom: 6px; padding-inline: 8px 2px; transition: height 320ms var(--aosb-ease), margin 320ms var(--aosb-ease); }
.ui-aosb :is(.aosb-head, .aosb-activity-head) h2 { flex: 1 1 0; min-width: 0; overflow: hidden; color: var(--aosb-faint); font-size: 12px; font-weight: 500; line-height: 16px; text-overflow: ellipsis; white-space: nowrap; }
.ui-aosb .aosb-filter { width: 24px; height: 24px; }
.ui-aosb[data-folded] .aosb-head { height: 0; margin-bottom: 0; }

.aosb-cards { display: grid; gap: 8px; }
.aosb-card {
  position: relative;
  box-sizing: border-box;
  height: 76px;
  overflow: hidden;
  border-radius: 10px;
  background: var(--aosb-card);
  box-shadow: var(--aosb-shadow);
  white-space: nowrap;
  transition: height 320ms var(--aosb-ease), border-radius 320ms var(--aosb-ease), background-color 200ms ease, box-shadow 200ms ease, transform 200ms var(--aosb-ease);
}
.aosb-card:hover { box-shadow: var(--aosb-lift); transform: translateY(-1px); }
.aosb-card[data-current] { background: var(--aosb-card-current); }
/* The whole card is the button; what lies on it lets clicks through, except the switch */
.ui-aosb .aosb-open { position: absolute; inset: 0; border-radius: inherit; }
.aosb-card > :not(.aosb-open, .aosb-switch) { pointer-events: none; }
.aosb-card > :not(.aosb-open, .sr-only) { position: absolute; }
.aosb-mark { top: 14px; inset-inline-start: 14px; display: grid; transition: top 320ms var(--aosb-ease), inset-inline-start 320ms var(--aosb-ease), opacity 200ms ease; }
.aosb-card[data-off] .aosb-mark { opacity: 0.4; }
/* Only the agent's own squares twinkle; the others stay out */
.ui-aosb .abd-mark[data-working] i:not([data-on]) { opacity: 0; animation: none; }
.aosb-name { top: 10px; inset-inline: 38px 50px; overflow: hidden; font-weight: 500; text-overflow: ellipsis; }
.ui-aosb .aosb-switch { --swc-w: 28px; top: 10px; inset-inline-end: 12px; }
.aosb-switch:dir(rtl) .swc-track { transform: scaleX(-1); }
.aosb-tools { bottom: 12px; inset-inline-start: 13px; display: flex; }
.aosb-tool { display: grid; flex: none; place-items: center; width: 24px; height: 24px; border-radius: 7px; background: var(--aosb-card); box-shadow: var(--aosb-shadow); font-size: 11px; font-weight: 500; line-height: 1; transition: filter 240ms ease, opacity 240ms ease; }
.aosb-tool + .aosb-tool { margin-inline-start: -5px; }
.aosb-tool :is(svg, .iconify) { width: 14px; height: 14px; }
.aosb-tool--rest { color: var(--aosb-text); }
.aosb-card[data-off] .aosb-tool { filter: grayscale(1); opacity: 0.5; }
.aosb-runs { bottom: 16px; inset-inline-end: 12px; color: var(--aosb-faint); font-size: 12px; font-variant-numeric: tabular-nums; line-height: 16px; }
/* Folded: the mark on a light square of the agent's own colour */
.ui-aosb[data-folded] .aosb-card { height: 32px; border-radius: 8px; background: color-mix(in srgb, var(--aosb-own, var(--aosb-blue-mark)) 14%, transparent); box-shadow: none; }
.ui-aosb[data-folded] .aosb-card:hover { transform: none; background: color-mix(in srgb, var(--aosb-own, var(--aosb-blue-mark)) 22%, transparent); }
.ui-aosb[data-folded] .aosb-card[data-off] { background: color-mix(in srgb, var(--aosb-own, var(--aosb-blue-mark)) 6%, transparent); }
.ui-aosb[data-folded] .aosb-card[data-current] { background: color-mix(in srgb, var(--aosb-own, var(--aosb-blue-mark)) 24%, transparent); }
.ui-aosb[data-folded] .aosb-mark { top: 10px; inset-inline-start: 10px; }

/* Keeps its width while the sidebar folds, so nothing in it reflows */
.aosb-activity { display: grid; flex: none; grid-template-rows: 1fr; width: calc(var(--ui-aosb-w, 272px) - 24px); transition: opacity 160ms ease, visibility 160ms, grid-template-rows 320ms var(--aosb-ease); }
.ui-aosb[data-folded] .aosb-activity { grid-template-rows: 0fr; }
.aosb-activity-in { min-height: 0; padding-inline: 8px; }
.ui-aosb[data-folded] .aosb-activity-in { overflow: hidden; }
.aosb-activity-head { display: flex; align-items: center; gap: 8px; height: 16px; margin-inline-end: -6px; }
.aosb-status { display: flex; flex: none; align-items: center; gap: 6px; color: var(--aosb-text); font-size: 12px; font-weight: 500; line-height: 16px; }
.aosb-status i { width: 6px; height: 6px; border-radius: 999px; background: #2f9e5f; }
.dark .aosb-status i { background: #5fc88a; }
.aosb-status[data-tone="warn"] i { background: #f2a03a; }
.aosb-status[data-tone="error"] i { background: var(--aosb-pink); }
.aosb-status[data-tone="idle"] i { background: var(--aosb-faint); }
.aosb-plot { position: relative; margin-top: 10px; }
.aosb-chart { display: flex; height: 48px; border-radius: 4px; outline-offset: 3px !important; touch-action: pan-y; }
/* Each column takes the pointer over its full height, gaps included */
.aosb-bar { position: relative; flex: 1 1 0; min-width: 0; }
.aosb-bar i { position: absolute; inset: auto 1px 0; border-radius: 2px; background: var(--aosb-blue); transition: height 500ms var(--aosb-ease), opacity 160ms ease; }
.aosb-bar[data-retry] i { background: var(--aosb-pink); }
.aosb-bar[data-now] i { opacity: 0.55; }
.aosb-bar[data-now]::before { position: absolute; inset: 0 1px; border-radius: 2px; background: linear-gradient(color-mix(in srgb, var(--aosb-blue) 24%, transparent), color-mix(in srgb, var(--aosb-blue) 6%, transparent)); content: ""; animation: aosb-open 2s ease-in-out infinite alternate; }
.aosb-chart[data-hover] .aosb-bar:not([data-on]) i { opacity: 0.35; }
.aosb-chart[data-hover] .aosb-bar[data-on] i { opacity: 1; }
.aosb-hour { position: absolute; bottom: calc(100% + 8px); z-index: 2; display: grid; gap: 2px; box-sizing: border-box; width: 128px; padding: 8px 10px; border-radius: 8px; background: var(--aosb-card); box-shadow: var(--aosb-lift); color: var(--aosb-text); font-size: 12px; line-height: 16px; font-variant-numeric: tabular-nums; pointer-events: none; opacity: 0; transform: translateY(4px) scale(0.98); transition: opacity 140ms ease, transform 200ms var(--aosb-ease), inset-inline-start 200ms var(--aosb-ease); }
.aosb-hour[data-open] { opacity: 1; transform: none; }
.aosb-hour b { margin-bottom: 2px; color: var(--aosb-ink); font-weight: 500; }
.aosb-hour > span { display: flex; align-items: center; gap: 8px; }
.aosb-hour i { width: 5px; height: 7px; border-radius: 2px; background: var(--aosb-fill); }
.aosb-hour i[data-dot="runs"] { background: var(--aosb-blue); }
.aosb-hour i[data-dot="retry"] { background: var(--aosb-pink); }
.aosb-ticks { position: relative; height: 12px; margin-top: 6px; color: var(--aosb-faint); font-size: 10px; font-variant-numeric: tabular-nums; line-height: 12px; }
.aosb-ticks span { position: absolute; top: 0; }
.aosb-sum { display: flex; justify-content: space-between; gap: 8px; margin-top: 6px; font-size: 12px; font-variant-numeric: tabular-nums; line-height: 16px; }
.aosb-sum span + span { color: var(--aosb-faint); }

.aosb-user { display: flex; flex: none; align-items: center; margin-top: 12px; padding: 11px 4px 0; border-top: 0.5px solid var(--aosb-line); transition: padding 320ms var(--aosb-ease), border-color 200ms ease; }
.ui-aosb[data-folded] .aosb-user { padding-inline: 0; border-color: transparent; }
.aosb-avatar { display: grid; flex: none; place-items: center; width: 32px; height: 32px; overflow: hidden; border-radius: 999px; background: var(--aosb-fill); color: var(--aosb-text); font-size: 12px; font-weight: 500; }
.aosb-avatar img { width: 100%; height: 100%; object-fit: cover; }
.aosb-who { display: grid; flex: 1 1 0; min-width: 0; margin-inline: 10px 8px; }
.aosb-user-name, .aosb-detail { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.aosb-user-name { font-weight: 500; }
.aosb-detail { color: var(--aosb-faint); font-size: 12px; line-height: 16px; }
.ui-aosb .aosb-settings { display: grid; flex: none; place-items: center; width: 28px; height: 28px; border-radius: 6px; background: var(--aosb-card); box-shadow: var(--aosb-shadow); transition: opacity 160ms ease, visibility 160ms, box-shadow 160ms ease; }
.ui-aosb .aosb-settings:hover { box-shadow: var(--aosb-lift); }
.aosb-settings :is(svg, .iconify) { width: 16px; height: 16px; }

@keyframes aosb-open { from { opacity: 1; } to { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) {
  .ui-aosb, .ui-aosb *, .ui-aosb *::before { transition-duration: 1ms !important; animation: none !important; }
  .aosb-card:hover { transform: none; }
}
</style>

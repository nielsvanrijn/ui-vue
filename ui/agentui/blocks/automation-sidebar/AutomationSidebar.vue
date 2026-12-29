<script lang="ts">
export type AutomationRun = 'ok' | 'failed' | 'skipped' | 'running'

export interface AutomationWorkspace {
  name: string
  /** Iconify name, or use the `logo` slot; the name's first letter without either */
  logo?: string
  plan?: string
  /** Makes the workspace a button with an up-down chevron */
  onSwitch?: () => void
}

export interface AutomationNavItem {
  id: string
  label: string
  /** Iconify name, or use the `nav-icon` slot */
  icon?: string
  /** Quiet text at the end of the row */
  meta?: string | number
  /** A blue round count at the end of the row */
  badge?: string | number
  /** Something runs here now: a pulsing blue dot on the icon */
  live?: boolean
}

export interface AutomationFlow {
  id: string
  label: string
  /** Iconify names of the apps it connects, trigger first; two are shown */
  apps?: string[]
  /** For a workflow an AI agent runs: its pixel mark in place of the apps */
  agent?: { id: string, busy?: boolean, color?: string }
  /** The last runs, oldest first; up to 8 are shown */
  runs?: AutomationRun[]
  paused?: boolean
}

export interface AutomationFlows {
  label?: string
  items: AutomationFlow[]
  /** Shows a plus next to the label */
  onAdd?: () => void
}

export interface AutomationUsage {
  label: string
  used: number
  limit: number
  detail?: string
  action?: { label: string, onClick: () => void }
}

export interface AutomationUser {
  name: string
  detail?: string
  /** Image URL; initials without it */
  avatar?: string
  onSettings?: () => void
}

export interface AutomationSidebarLabels {
  nav: string
  flows: string
  search: string
  add: string
  collapse: string
  expand: string
  settings: string
  live: string
  lastRuns: string
  ok: string
  failed: string
  skipped: string
  running: string
  paused: string
  agent: string
}

const LABELS: AutomationSidebarLabels = {
  nav: 'Main',
  flows: 'Workflows',
  search: 'Search',
  add: 'Pin a workflow',
  collapse: 'Close sidebar',
  expand: 'Open sidebar',
  settings: 'Settings',
  live: 'running now',
  lastRuns: 'Last runs',
  ok: 'succeeded',
  failed: 'failed',
  skipped: 'skipped',
  running: 'running',
  paused: 'Paused',
  agent: 'Run by an agent',
}
const RUNS: AutomationRun[] = ['ok', 'failed', 'skipped', 'running']
const MAX_RUNS = 8

const full = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const short = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const num = (n: number) => (Number.isFinite(n) ? Math.max(0, n) : 0)
const figure = (n: number) => (n >= 100_000 ? short : full).format(n)

function initials(name: string) {
  const words = name.trim().split(/\s+/)
  return [words[0], words.length > 1 ? words.at(-1) : ''].map(w => [...(w ?? '')][0] ?? '').join('').toUpperCase()
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue'
import AgentMark from '../../agents/agent-board/AgentMark.vue'

const props = withDefaults(defineProps<{
  workspace: AutomationWorkspace
  /** The main button on top */
  create?: { label: string, onClick: () => void }
  /** Shows a search button next to the main button */
  onSearch?: () => void
  nav?: AutomationNavItem[]
  flows?: AutomationFlows
  /** Task runs this month as a bar; pink from 90% */
  usage?: AutomationUsage
  user?: AutomationUser
  /** Id of the place or workflow you're in */
  current?: string
  /** Folds the sidebar into a rail – v-model:collapsed */
  collapsed?: boolean
  defaultCollapsed?: boolean
  labels?: Partial<AutomationSidebarLabels>
}>(), {
  create: undefined,
  onSearch: undefined,
  nav: () => [],
  flows: undefined,
  usage: undefined,
  user: undefined,
  current: undefined,
  collapsed: undefined,
  defaultCollapsed: false,
  labels: undefined,
})

const emit = defineEmits<{
  /** A place or workflow was clicked */
  'select': [id: string]
  'update:current': [id: string]
  'update:collapsed': [collapsed: boolean]
}>()

defineSlots<{
  /** The glyph on the workspace's tile */
  'logo'?: () => unknown
  'nav-icon'?: (p: { item: AutomationNavItem }) => unknown
  /** An app's logo on its tile */
  'app'?: (p: { app: string, flow: AutomationFlow }) => unknown
}>()

const L = computed(() => ({ ...LABELS, ...props.labels }))
const flowsId = useId()

const inner = ref(props.defaultCollapsed)
const folded = computed(() => props.collapsed ?? inner.value)
function toggle() {
  const next = !folded.value
  inner.value = next
  emit('update:collapsed', next)
}

function pick(id: string) {
  emit('select', id)
  emit('update:current', id)
}

// Items without an id and repeated ids are skipped; places and workflows share `current`
const rows = computed(() => {
  const seen = new Set<string>()
  const fresh = (item: { id: string }) => !!item?.id && !seen.has(item.id) && !!seen.add(item.id)
  return { nav: props.nav.filter(fresh), flows: (props.flows?.items ?? []).filter(fresh) }
})

const runsOf = (flow: AutomationFlow) => (flow.runs ?? []).filter(r => RUNS.includes(r)).slice(-MAX_RUNS)
function runsInWords(flow: AutomationFlow) {
  const runs = runsOf(flow)
  if (!runs.length) return ''
  const counts = RUNS.map(kind => [runs.filter(r => r === kind).length, L.value[kind]] as const)
  return `${L.value.lastRuns}: ${counts.filter(([n]) => n).map(([n, word]) => `${n} ${word}`).join(', ')}`
}

const usage = computed(() => {
  if (!props.usage) return null
  const used = num(props.usage.used)
  const limit = num(props.usage.limit)
  const share = limit ? Math.min(1, used / limit) : used ? 1 : 0
  const exact = `${full.format(used)} / ${full.format(limit)}`
  return { used: figure(used), limit: figure(limit), exact, short: used >= 100_000 || limit >= 100_000, pct: Math.round(share * 1000) / 10, high: share >= 0.9 }
})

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
  <aside class="ui-amsb" :aria-label="`${workspace.name} menu`" :data-folded="folded || undefined">
    <div class="amsb-top">
      <component
        :is="workspace.onSwitch ? 'button' : 'div'"
        :type="workspace.onSwitch ? 'button' : undefined"
        class="amsb-ws amsb-words"
        :inert="folded"
        @click="workspace.onSwitch?.()"
      >
        <span class="amsb-logo" aria-hidden="true">
          <slot name="logo">
            <UIcon v-if="workspace.logo" :name="workspace.logo" />
            <template v-else>{{ initials(workspace.name)[0] }}</template>
          </slot>
        </span>
        <span class="amsb-ws-name" :title="workspace.name">{{ workspace.name }}</span>
        <span v-if="workspace.plan" class="amsb-plan" :title="workspace.plan">{{ workspace.plan }}</span>
        <UIcon v-if="workspace.onSwitch" name="i-hugeicons-unfold-more" class="amsb-chevron" />
      </component>
      <button type="button" class="amsb-icon-btn amsb-fold" :aria-label="folded ? L.expand : L.collapse" :title="folded ? L.expand : L.collapse" :aria-expanded="!folded" @click="toggle">
        <UIcon name="i-hugeicons-sidebar-left" class="amsb-flip" />
      </button>
    </div>

    <div v-if="create || onSearch" class="amsb-actions">
      <button v-if="create" type="button" class="amsb-create" :title="folded ? create.label : undefined" @click="create.onClick()">
        <UIcon name="i-hugeicons-add-01" />
        <span class="amsb-words">{{ create.label }}</span>
      </button>
      <button v-if="onSearch" type="button" class="amsb-search" :class="create && 'amsb-words'" :inert="folded && !!create" :aria-label="L.search" :title="L.search" @click="onSearch()">
        <UIcon name="i-hugeicons-search-01" />
      </button>
    </div>

    <div ref="list" class="amsb-list" :data-more="more || undefined" @scroll.passive="measure">
      <div ref="content">
        <nav v-if="rows.nav.length" class="amsb-rows" :aria-label="L.nav">
          <button
            v-for="item in rows.nav"
            :key="item.id"
            type="button"
            class="amsb-row"
            :aria-current="current === item.id ? 'page' : undefined"
            :title="item.label"
            @click="pick(item.id)"
          >
            <span class="amsb-ico" aria-hidden="true">
              <slot name="nav-icon" :item="item"><UIcon v-if="item.icon" :name="item.icon" /></slot>
              <i v-if="item.live" class="amsb-live" />
            </span>
            <span class="amsb-label amsb-words">{{ item.label }}</span>
            <span v-if="item.live" class="sr-only">, {{ L.live }}</span>
            <span v-if="item.badge != null && item.badge !== ''" class="amsb-badge amsb-words">{{ item.badge }}</span>
            <span v-else-if="item.meta != null && item.meta !== ''" class="amsb-meta amsb-words">{{ item.meta }}</span>
          </button>
        </nav>

        <section v-if="flows" class="amsb-flows" :aria-labelledby="flows.label ? flowsId : undefined" :aria-label="flows.label ? undefined : L.flows">
          <div v-if="flows.label || flows.onAdd" class="amsb-head">
            <h2 v-if="flows.label" :id="flowsId" class="amsb-words">{{ flows.label }}</h2>
            <button v-if="flows.onAdd" type="button" class="amsb-icon-btn amsb-add amsb-words" :inert="folded" :aria-label="L.add" :title="L.add" @click="flows.onAdd()">
              <UIcon name="i-hugeicons-add-01" />
            </button>
          </div>
          <div class="amsb-rows">
            <button
              v-for="flow in rows.flows"
              :key="flow.id"
              type="button"
              class="amsb-row"
              :data-paused="flow.paused || undefined"
              :aria-current="current === flow.id ? 'page' : undefined"
              :title="flow.label"
              @click="pick(flow.id)"
            >
              <span class="amsb-apps" aria-hidden="true">
                <span v-if="flow.agent" class="amsb-tile amsb-tile--agent">
                  <AgentMark :id="flow.agent.id" :size="10" :color="flow.agent.color ?? 'var(--amsb-mark)'" :working="flow.agent.busy && !flow.paused" />
                </span>
                <template v-else>
                  <span v-for="(app, i) in (flow.apps ?? []).slice(0, 2)" :key="i" class="amsb-tile">
                    <slot name="app" :app="app" :flow="flow"><UIcon :name="app" /></slot>
                  </span>
                </template>
              </span>
              <span class="amsb-label amsb-words">{{ flow.label }}</span>
              <span v-if="flow.agent" class="sr-only">, {{ L.agent }}</span>
              <template v-if="flow.paused">
                <span class="amsb-meta amsb-words"><span class="sr-only">, </span>{{ L.paused }}</span>
              </template>
              <template v-else-if="runsOf(flow).length">
                <span class="sr-only">, {{ runsInWords(flow) }}</span>
                <span class="amsb-strip amsb-words" aria-hidden="true">
                  <i v-for="(run, i) in runsOf(flow)" :key="i" :data-run="run" />
                </span>
              </template>
            </button>
          </div>
        </section>
      </div>
    </div>

    <div v-if="props.usage && usage" class="amsb-usage amsb-words" :inert="folded">
      <div class="amsb-usage-in">
        <div class="amsb-card">
          <div class="amsb-usage-row">
            <span class="amsb-usage-label" :title="props.usage.label">{{ props.usage.label }}</span>
            <span class="amsb-usage-num" :title="usage.short ? usage.exact : undefined">{{ usage.used }} <span>/ {{ usage.limit }}</span></span>
          </div>
          <div class="amsb-bar" role="progressbar" :aria-label="props.usage.label" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(usage.pct)" :aria-valuetext="usage.exact" :data-high="usage.high || undefined">
            <i :style="{ width: `${usage.pct}%` }" />
          </div>
          <div v-if="props.usage.detail || props.usage.action" class="amsb-usage-foot">
            <span>{{ props.usage.detail }}</span>
            <button v-if="props.usage.action" type="button" @click="props.usage.action.onClick()">{{ props.usage.action.label }}</button>
          </div>
        </div>
      </div>
    </div>

    <div v-if="user" class="amsb-user">
      <span class="amsb-avatar" :title="folded ? user.name : undefined">
        <img v-if="user.avatar" :src="user.avatar" alt="">
        <template v-else>{{ initials(user.name) }}</template>
      </span>
      <span class="amsb-who amsb-words">
        <span class="amsb-name" :title="user.name">{{ user.name }}</span>
        <span v-if="user.detail" class="amsb-detail" :title="user.detail">{{ user.detail }}</span>
      </span>
      <button v-if="user.onSettings" type="button" class="amsb-icon-btn amsb-words" :inert="folded" :aria-label="L.settings" :title="L.settings" @click="user.onSettings()">
        <UIcon name="i-hugeicons-settings-01" />
      </button>
    </div>
  </aside>
</template>

<style>
.ui-amsb {
  --amsb-bg: #f8f8f8;
  --amsb-ink: rgba(0, 0, 0, 0.88);
  --amsb-text: rgba(0, 0, 0, 0.61);
  --amsb-faint: rgba(0, 0, 0, 0.45);
  --amsb-solid: rgba(0, 0, 0, 0.88);
  --amsb-on-solid: #fcfcfc;
  --amsb-fill: rgba(0, 0, 0, 0.05);
  --amsb-hover: rgba(0, 0, 0, 0.035);
  --amsb-card: #fff;
  --amsb-tile: #fff;
  --amsb-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --amsb-track: rgba(0, 0, 0, 0.06);
  --amsb-skipped: rgba(0, 0, 0, 0.16);
  --amsb-blue: #0190fe;
  --amsb-pink: #ee3e9e;
  --amsb-badge: color-mix(in srgb, #0190fe 82%, #000);
  --amsb-mark: rgba(0, 96, 226, 0.78);
  --amsb-focus: rgba(0, 96, 226, 0.7);
  --amsb-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --icon-stroke: 1.5;
  position: relative;
  display: flex;
  flex: none;
  flex-direction: column;
  box-sizing: border-box;
  width: var(--ui-amsb-w, 272px);
  height: 100%;
  min-height: 0;
  padding: 12px 8px 8px;
  overflow: hidden;
  background: var(--amsb-bg);
  color: var(--amsb-ink);
  font-size: 13px;
  line-height: 20px;
  -webkit-font-smoothing: antialiased;
  transition: width 320ms var(--amsb-ease);
}
.dark .ui-amsb {
  --amsb-bg: #141414;
  --amsb-ink: rgba(255, 255, 255, 0.92);
  --amsb-text: rgba(255, 255, 255, 0.64);
  --amsb-faint: rgba(255, 255, 255, 0.46);
  --amsb-solid: #f2f2f2;
  --amsb-on-solid: rgba(0, 0, 0, 0.88);
  --amsb-fill: rgba(255, 255, 255, 0.08);
  --amsb-hover: rgba(255, 255, 255, 0.05);
  --amsb-card: #222;
  --amsb-tile: #262626;
  --amsb-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.4);
  --amsb-track: rgba(255, 255, 255, 0.1);
  --amsb-skipped: rgba(255, 255, 255, 0.2);
  --amsb-blue: #4fb0fe;
  --amsb-pink: #f06db5;
  --amsb-badge: color-mix(in srgb, #4fb0fe 82%, #fff);
  --amsb-mark: rgba(77, 141, 255, 0.85);
  --amsb-focus: rgba(77, 141, 255, 0.8);
}
.ui-amsb[data-folded] { width: 48px; }
.ui-amsb :is(button, h2) { margin: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: start; }
.ui-amsb button { cursor: pointer; -webkit-tap-highlight-color: transparent; }
.ui-amsb button:focus-visible { outline: 2px solid var(--amsb-focus); outline-offset: -2px; }

/* Words fade as the sidebar folds; visibility follows so they can't be clicked or found by Tab */
.amsb-words { transition: opacity 160ms ease, visibility 160ms; }
.ui-amsb[data-folded] .amsb-words { opacity: 0; visibility: hidden; }

.amsb-top { position: relative; flex: none; height: 32px; }
.amsb-ws {
  position: absolute;
  inset-block: 0;
  inset-inline-start: 0;
  display: flex;
  align-items: center;
  box-sizing: border-box;
  width: calc(var(--ui-amsb-w, 272px) - 48px);
  padding-inline: 4px 6px !important;
  border-radius: 8px;
}
button.amsb-ws { transition: opacity 160ms ease, visibility 160ms, background-color 140ms ease; }
button.amsb-ws:hover { background: var(--amsb-hover); }
.amsb-logo { display: grid; flex: none; place-items: center; width: 24px; height: 24px; border-radius: 7px; background: var(--amsb-solid); color: var(--amsb-on-solid); font-size: 12px; font-weight: 600; line-height: 1; }
.amsb-logo :is(svg, .iconify) { width: 13px; height: 13px; }
.amsb-ws-name { min-width: 0; margin-inline-start: 8px; overflow: hidden; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.amsb-plan { flex: 0 1000 auto; min-width: 20px; margin-inline-start: 8px; padding: 0 6px; overflow: hidden; border-radius: 999px; background: var(--amsb-fill); color: var(--amsb-text); font-size: 11px; font-weight: 500; line-height: 18px; text-overflow: ellipsis; white-space: nowrap; }
.amsb-chevron { flex: none; width: 14px; height: 14px; margin-inline-start: auto; color: var(--amsb-faint); }

.ui-amsb .amsb-icon-btn { display: grid; flex: none; place-items: center; width: 28px; height: 28px; border-radius: 7px; color: var(--amsb-faint); transition: opacity 160ms ease, visibility 160ms, background-color 140ms ease, color 140ms ease; }
.ui-amsb .amsb-icon-btn:hover { background: var(--amsb-fill); color: var(--amsb-ink); }
.amsb-icon-btn :is(svg, .iconify) { width: 16px; height: 16px; }
.amsb-fold { position: absolute; top: 2px; inset-inline-end: 0; transition: inset-inline-end 320ms var(--amsb-ease), background-color 140ms ease, color 140ms ease !important; }
.ui-amsb[data-folded] .amsb-fold { inset-inline-end: 2px; }
.amsb-flip:dir(rtl) { transform: scaleX(-1); }

.amsb-actions { position: relative; display: flex; flex: none; height: 32px; margin-top: 12px; }
.ui-amsb .amsb-create {
  display: flex;
  flex: 1 1 0;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 32px;
  padding-inline: 8px;
  overflow: hidden;
  border-radius: 8px;
  background: var(--amsb-solid);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
  color: var(--amsb-on-solid);
  font-weight: 500;
  white-space: nowrap;
  transition: opacity 140ms ease;
}
.dark .ui-amsb .amsb-create { box-shadow: none; }
.amsb-create:hover { opacity: 0.88; }
.amsb-create > span:last-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.amsb-create :is(svg, .iconify) { flex: none; width: 15px; height: 15px; }
/* Folded: only the plus, in the middle of its square */
.ui-amsb[data-folded] .amsb-create { gap: 0; }
.ui-amsb[data-folded] .amsb-create > span:last-child { width: 0; }
.ui-amsb .amsb-search { display: grid; flex: none; place-items: center; width: 32px; margin-inline-start: 6px; border-radius: 7px; background: var(--amsb-card); box-shadow: var(--amsb-shadow); color: var(--amsb-faint); transition: opacity 160ms ease, visibility 160ms, color 140ms ease; }
.amsb-search:first-child { margin-inline-start: 0 !important; }
.amsb-search:hover { color: var(--amsb-ink) !important; }
.amsb-search :is(svg, .iconify) { width: 16px; height: 16px; }
.ui-amsb[data-folded] .amsb-search.amsb-words { position: absolute; inset-block: 0; inset-inline-start: 38px; }

.amsb-list { flex: 1 1 0; min-height: 0; margin: 0 -8px; padding: 12px 8px; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: none; }
.amsb-list::-webkit-scrollbar { display: none; }
.amsb-list[data-more] { mask-image: linear-gradient(#000 calc(100% - 40px), transparent); }
.amsb-rows { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1px; }
.ui-amsb .amsb-row { position: relative; display: flex; align-items: center; min-width: 0; height: 32px; padding-inline: 8px 10px; overflow: hidden; border-radius: 8px; color: var(--amsb-text); white-space: nowrap; transition: background-color 140ms ease, color 140ms ease; }
.ui-amsb .amsb-row:hover { background: var(--amsb-hover); color: var(--amsb-ink); }
.ui-amsb .amsb-row[aria-current] { background: var(--amsb-fill); color: var(--amsb-ink); }
.amsb-ico { position: relative; display: grid; flex: none; place-items: center; width: 16px; height: 16px; color: var(--amsb-faint); transition: color 140ms ease; }
.amsb-row[aria-current] .amsb-ico { color: var(--amsb-ink); }
.amsb-ico :is(svg, .iconify) { width: 16px; height: 16px; }
.amsb-live { position: absolute; top: -2px; inset-inline-end: -3px; width: 7px; height: 7px; border-radius: 999px; background: var(--amsb-blue); box-shadow: 0 0 0 2px var(--amsb-bg); }
.amsb-live::after { position: absolute; inset: 0; border-radius: inherit; background: inherit; content: ""; animation: amsb-ping 2s cubic-bezier(0, 0, 0.2, 1) infinite; }
.amsb-label { flex: 1 1 0; min-width: 0; margin-inline-start: 10px; overflow: hidden; text-overflow: ellipsis; }
.amsb-meta { flex: none; min-width: 8px; margin-inline-start: 10px; padding-inline-end: 2px; color: var(--amsb-faint); font-size: 12px; font-variant-numeric: tabular-nums; text-align: end; }
.amsb-badge { flex: none; box-sizing: border-box; min-width: 20px; height: 20px; margin-inline: 10px -4px; padding: 0 6px; border-radius: 999px; background: color-mix(in srgb, var(--amsb-blue) 14%, transparent); color: var(--amsb-badge); font-size: 12px; font-weight: 500; font-variant-numeric: tabular-nums; text-align: center; }

.amsb-flows { margin-top: 16px; }
.amsb-flows:first-child { margin-top: 0; }
.amsb-head { display: flex; align-items: center; height: 24px; margin-bottom: 2px; padding-inline: 8px 2px; transition: height 320ms var(--amsb-ease), margin 320ms var(--amsb-ease); }
.ui-amsb .amsb-head h2 { flex: 1 1 0; min-width: 0; overflow: hidden; color: var(--amsb-faint); font-size: 12px; font-weight: 500; line-height: 16px; text-overflow: ellipsis; white-space: nowrap; }
.ui-amsb .amsb-add { width: 24px; height: 24px; margin-inline-start: auto; border-radius: 6px; }
.amsb-add :is(svg, .iconify) { width: 14px; height: 14px; }
/* Folded, the heading gives its room to a small gap between places and workflows */
.ui-amsb[data-folded] .amsb-head { height: 0; margin-bottom: -2px; }

.amsb-apps { position: relative; display: flex; flex: none; width: 32px; margin-inline-start: -2px; transition: opacity 140ms ease; }
.amsb-tile { position: relative; display: grid; flex: none; place-items: center; width: 20px; height: 20px; border-radius: 6px; background: var(--amsb-tile); box-shadow: 0 0 0 1.5px var(--amsb-bg), var(--amsb-shadow); color: var(--amsb-ink); }
.amsb-tile--agent { background: var(--amsb-card); }
.amsb-tile :is(svg, .iconify) { width: 12px; height: 12px; }
.amsb-tile:first-child { z-index: 1; }
.amsb-tile + .amsb-tile { margin-inline-start: -8px; padding-inline-start: 0; transition: transform 320ms var(--amsb-ease), opacity 200ms ease; }
.ui-amsb[data-folded] .amsb-tile + .amsb-tile { transform: translateX(-10px); opacity: 0; }
.ui-amsb[data-folded] .amsb-tile + .amsb-tile:dir(rtl) { transform: translateX(10px); }
/* Only the agent's own squares twinkle; the others stay out */
.ui-amsb .abd-mark[data-working] i:not([data-on]) { opacity: 0; animation: none; }
.amsb-row[data-paused] :is(.amsb-tile :is(svg, .iconify), .amsb-label) { opacity: 0.5; }
.amsb-strip { display: flex; flex: none; align-items: center; gap: 2px; margin-inline-start: 10px; }
.amsb-strip i { width: 3px; height: 12px; border-radius: 1.5px; background: var(--amsb-blue); transition: background-color 200ms ease; }
.amsb-strip i[data-run="failed"] { background: var(--amsb-pink); }
.amsb-strip i[data-run="skipped"] { height: 6px; background: var(--amsb-skipped); }
.amsb-strip i[data-run="running"] { animation: amsb-breathe 1.2s ease-in-out infinite alternate; }

/* Keeps its width while the sidebar folds, so nothing in it reflows */
.amsb-usage { display: grid; flex: none; grid-template-rows: 1fr; width: calc(var(--ui-amsb-w, 272px) - 16px); transition: opacity 160ms ease, visibility 160ms, grid-template-rows 320ms var(--amsb-ease); }
.ui-amsb[data-folded] .amsb-usage { grid-template-rows: 0fr; }
.amsb-usage-in { min-height: 0; margin: 0 -8px; padding: 0 8px; overflow: hidden; }
.amsb-card { margin: 2px 0 10px; padding: 10px 12px 12px; border-radius: 10px; background: var(--amsb-card); box-shadow: var(--amsb-shadow); }
.amsb-usage-row, .amsb-usage-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.amsb-usage-label { min-width: 0; overflow: hidden; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.amsb-usage-num { flex: none; font-variant-numeric: tabular-nums; }
.amsb-usage-num > span { color: var(--amsb-faint); }
.amsb-bar { height: 4px; margin-top: 8px; overflow: hidden; border-radius: 999px; background: var(--amsb-track); }
.amsb-bar i { display: block; height: 100%; border-radius: inherit; background: var(--amsb-blue); transition: width 500ms var(--amsb-ease), background-color 200ms ease; }
.amsb-bar[data-high] i { background: var(--amsb-pink); }
.amsb-usage-foot { min-height: 16px; margin-top: 8px; color: var(--amsb-faint); font-size: 12px; line-height: 16px; }
.amsb-usage-foot > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ui-amsb .amsb-usage-foot button { flex: none; margin-block: -2px; margin-inline: auto -4px; padding: 2px 4px; border-radius: 5px; color: var(--amsb-ink); font-weight: 500; transition: background-color 140ms ease; }
.ui-amsb .amsb-usage-foot button:hover { background: var(--amsb-fill); }

.amsb-user { display: flex; flex: none; align-items: center; height: 36px; padding-inline: 2px 0; }
.amsb-avatar { display: grid; flex: none; place-items: center; width: 28px; height: 28px; overflow: hidden; border-radius: 999px; background: var(--amsb-fill); color: var(--amsb-text); font-size: 11px; font-weight: 500; }
.amsb-avatar img { width: 100%; height: 100%; object-fit: cover; }
.amsb-who { display: grid; flex: 1 1 0; min-width: 0; margin-inline: 10px 8px; }
.amsb-name, .amsb-detail { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.amsb-name { font-weight: 500; }
.amsb-detail { color: var(--amsb-faint); font-size: 12px; line-height: 16px; }

@keyframes amsb-ping { 0% { opacity: 0.55; transform: scale(1); } 70%, 100% { opacity: 0; transform: scale(2.4); } }
@keyframes amsb-breathe { from { opacity: 1; } to { opacity: 0.35; } }
@media (prefers-reduced-motion: reduce) {
  .ui-amsb, .ui-amsb *, .ui-amsb *::after { transition-duration: 1ms !important; animation: none !important; }
}
</style>

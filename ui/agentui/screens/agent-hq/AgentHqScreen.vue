<script lang="ts">
import type { ShellGroup, ShellNavItem } from '../app-shell/shell'

const NAV: ShellNavItem[] = [
  { label: 'Dashboard', icon: 'i-hugeicons-dashboard-square-01' },
  { label: 'Inbox', icon: 'i-hugeicons-inbox', count: 4 },
  { label: 'Notifications', icon: 'i-hugeicons-notification-01' },
  { label: 'Agents', icon: 'i-hugeicons-ai-user' },
  { label: 'Customers', icon: 'i-hugeicons-user-multiple' },
]
const GROUPS: ShellGroup[] = [{
  label: 'Spaces',
  items: [
    { label: 'Product design', icon: 'i-hugeicons-folder-01' },
    { label: 'Hiring', icon: 'i-hugeicons-briefcase-01' },
    { label: 'Sales workflow', icon: 'i-hugeicons-task-daily-01' },
  ],
}]
const HOURS = 12
const whole = (n: number) => Math.round(n).toLocaleString('en-US')
const STEP_MS = 2600
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import AppShell from '../app-shell/AppShell.vue'
import AgentBoard from '../../agents/agent-board/AgentBoard.vue'
import AgentMark from '../../agents/agent-board/AgentMark.vue'
import { TONE_ORDER, TONES, type BoardAgent, type BoardCardKind, type BoardDestination, type BoardLead, type BoardOutput } from '../../agents/agent-board/board'
import StatCard from '../../data-display/stat-card/StatCard.vue'
import TrendChart from '../../data-display/trend-chart/TrendChart.vue'
import Dialog from '../../feedback/dialog/Dialog.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Button from '../../buttons/button/Button.vue'
import {
  SAMPLE_AGENTS, SAMPLE_DESTINATIONS, SAMPLE_LEADS, SAMPLE_OUTPUTS, SAMPLE_PROJECTS, SAMPLE_STEPS, ago, sampleUpdates,
  type HqAgent, type HqDecision, type HqProject, type HqUpdate,
} from './hq'

const props = withDefaults(defineProps<{
  agents?: HqAgent[]
  projects?: HqProject[]
  /** The row above the agents – who hands them work */
  leads?: BoardLead[]
  /** The row below the outputs – where they end up */
  destinations?: BoardDestination[]
  outputs?: BoardOutput[]
  /** Every update today, oldest first; left out, the sample keeps arriving */
  updates?: HqUpdate[]
  /** The sample's updates keep coming; false holds the board still */
  live?: boolean
  loading?: boolean
  /** No agents yet */
  empty?: boolean
  /** Open item of the sidebar */
  active?: string
}>(), { live: true, active: 'Agents' })

const emit = defineEmits<{
  decide: [decision: HqDecision]
  newAgent: []
  navigate: [label: string]
}>()

const agentList = computed(() => props.agents ?? SAMPLE_AGENTS)
const leadList = computed(() => props.leads ?? (props.agents ? [] : SAMPLE_LEADS))
const outputList = computed(() => props.outputs ?? (props.agents ? [] : SAMPLE_OUTPUTS))
const destList = computed(() => props.destinations ?? (props.agents ? [] : SAMPLE_DESTINATIONS))
const current = ref(props.active)
watch(() => props.active, v => (current.value = v))

/* ---------- The sample clock and its updates ---------- */

// Fixed at setup so server and client render the same times
const now = ref(Date.now())
const own = shallowRef<HqUpdate[]>(sampleUpdates(now.value))
const needs = ref<Record<string, HqProject['needs']>>({})
const decided = ref<Record<string, boolean>>({})
const list = computed(() => props.updates ?? own.value)
const projectList = computed(() => (props.projects ?? SAMPLE_PROJECTS).map(p => (p.id in needs.value ? { ...p, needs: needs.value[p.id] } : p)))

let step = 0
let n = 0
let timer: ReturnType<typeof setInterval> | undefined
let clock: ReturnType<typeof setInterval> | undefined
const announce = ref('')

function tick() {
  now.value = Date.now()
  if (props.updates) return
  if (step >= SAMPLE_STEPS.length) {
    step = 0
    own.value = sampleUpdates(now.value)
    needs.value = {}
    return
  }
  const { asks, signed, ...s } = SAMPLE_STEPS[step++]!
  if (signed) needs.value = { ...needs.value, [s.project]: undefined }
  own.value = [...own.value, { ...s, id: `live${n++}`, at: now.value }]
  if (asks) setTimeout(() => (needs.value = { ...needs.value, [s.project]: { agent: s.agent, text: asks } }), 1000)
  const a = agentList.value.find(x => x.id === s.agent)
  const p = projectList.value.find(x => x.id === s.project)
  announce.value = `${a?.name ?? s.agent}: ${s.text} in ${p?.name ?? s.project}`
}
const onScreen = useOnScreen(() => root.value)
function startLive() {
  clearInterval(timer)
  if (props.live && !props.updates && !matchMedia('(prefers-reduced-motion: reduce)').matches) timer = setInterval(() => onScreen.value && tick(), STEP_MS)
}
onMounted(() => {
  startLive()
  clock = setInterval(() => (now.value = Date.now()), 30_000)
})
watch(() => props.live, startLive)
onBeforeUnmount(() => {
  clearInterval(timer)
  clearInterval(clock)
})

/* ---------- Filters ---------- */

const query = ref('')
const hidden = ref<string[]>([])
const visibleAgents = computed(() => agentList.value.filter(a => !hidden.value.includes(a.id)))
const visibleUpdates = computed(() => list.value.filter(u => !hidden.value.includes(u.agent)))
const agentMenu = computed(() => [[
  ...agentList.value.map(a => ({
    label: a.name,
    type: 'checkbox' as const,
    checked: !hidden.value.includes(a.id),
    onUpdateChecked: (on: boolean) => (hidden.value = on ? hidden.value.filter(id => id !== a.id) : [...hidden.value, a.id]),
    onSelect: (e: Event) => e.preventDefault(),
  })),
]])

/* ---------- Board ---------- */

const toneOf = (id: string) => {
  const i = agentList.value.findIndex(a => a.id === id)
  const a = agentList.value[i]
  return TONES[a?.tone ?? TONE_ORDER[Math.max(i, 0) % TONE_ORDER.length]!]
}
const working = computed(() => new Set(list.value.filter(u => now.value - u.at < 15 * 60_000).map(u => u.agent)))
const boardAgents = computed<BoardAgent[]>(() => visibleAgents.value.map(a => ({ id: a.id, name: a.name, logo: a.logo, tone: a.tone, status: working.value.has(a.id) ? 'working' : 'idle' })))
const boardUpdates = computed(() => visibleUpdates.value.map(({ at: _at, ...u }) => u))
const highlight = ref<string | null>(null)

/* ---------- Numbers ---------- */

function perHour(filter: (u: HqUpdate) => boolean) {
  const out = Array.from({ length: HOURS }, () => 0)
  for (const u of list.value) {
    const h = Math.floor((now.value - u.at) / 3_600_000)
    if (h >= 0 && h < HOURS && filter(u)) out[HOURS - 1 - h]!++
  }
  return out
}
const hourLabels = computed(() => Array.from({ length: HOURS }, (_, i) => (i === HOURS - 1 ? 'This hour' : `${HOURS - 1 - i} h ago`)))
const waiting = computed(() => projectList.value.filter(p => p.needs))
// The same series object while its numbers stay the same, so a chart only moves when there is something to show
const charts = new Map<string, { label: string, values: number[] }[]>()
function chartOf(label: string, values: number[]) {
  const old = charts.get(label)
  if (old && old[0]!.values.join() === values.join()) return old
  const next = [{ label, values }]
  charts.set(label, next)
  return next
}
const stats = computed(() => [
  { label: 'Updates today', value: list.value.length, chip: '↗ 18.2%', series: perHour(() => true) },
  { label: 'Working now', value: `${working.value.size}/${agentList.value.length}`, chip: 'Live', series: perHour(u => working.value.has(u.agent)) },
  { label: 'Shipped', value: list.value.filter(u => u.output).length, chip: '↗ 12.4%', series: perHour(u => !!u.output) },
  { label: 'Waiting for you', value: waiting.value.length, chip: waiting.value.length ? 'Review' : 'All clear', quiet: !waiting.value.length, series: [1, 0, 2, 1, 3, 1, 2, 4, 2, 1, 3, 2].slice(-HOURS) },
].map(s => ({ ...s, chart: chartOf(s.label, s.series) })))

/* ---------- Latest updates ---------- */

const feed = computed(() => {
  const q = query.value.trim().toLowerCase()
  const rows = [...visibleUpdates.value].reverse()
  const hits = q
    ? rows.filter((u) => {
        const a = agentList.value.find(x => x.id === u.agent)?.name ?? ''
        const p = projectList.value.find(x => x.id === u.project)?.name ?? ''
        return `${a} ${u.text} ${p} ${u.ref ?? ''}`.toLowerCase().includes(q)
      })
    : rows
  return hits.slice(0, 12)
})
const agentOf = (id: string) => agentList.value.find(a => a.id === id)
const projectOf = (id: string) => projectList.value.find(p => p.id === id)

/* ---------- Details window ---------- */

type Open = { kind: BoardCardKind | 'update', id: string }
const opened = ref<Open | null>(null)
const dialogOpen = computed({ get: () => !!opened.value, set: (v) => { if (!v) opened.value = null } })
function openCard(card: Open) {
  opened.value = card
}
const detail = computed(() => {
  const o = opened.value
  if (!o) return null
  if (o.kind === 'agent') {
    const a = agentOf(o.id)!
    const mine = list.value.filter(u => u.agent === o.id)
    return { title: a.name, sub: [a.model, a.role].filter(Boolean).join(' · '), rows: [['Status', working.value.has(a.id) ? 'Working' : 'Idle'], ['Updates today', String(mine.length)], ['Projects', String(new Set(mine.map(u => u.project)).size)]], recent: mine.slice(-5).reverse() }
  }
  if (o.kind === 'project') {
    const p = projectOf(o.id)!
    const mine = list.value.filter(u => u.project === o.id)
    return { title: p.name, sub: p.source?.name ?? '', rows: [['Updates today', String(mine.length)], ['Agents', [...new Set(mine.map(u => agentOf(u.agent)?.name))].join(', ')]], recent: mine.slice(-5).reverse(), project: p }
  }
  if (o.kind === 'output') {
    const out = outputList.value.find(x => x.id === o.id)!
    const mine = list.value.filter(u => u.output === o.id)
    return { title: out.name, sub: `${mine.length} today`, rows: [['Latest', mine.at(-1)?.ref ?? '–']], recent: mine.slice(-5).reverse() }
  }
  const u = list.value.find(x => x.id === o.id)
  if (!u) return null
  return { title: u.text, sub: `${agentOf(u.agent)?.name} · ${projectOf(u.project)?.name}`, rows: [['When', ago(u.at, now.value) === 'now' ? 'Just now' : `${ago(u.at, now.value)} ago`], ['Output', outputList.value.find(x => x.id === u.output)?.name ?? '–'], ['Ref', u.ref ?? '–']], recent: [] as HqUpdate[] }
})
function decide(p: HqProject, approved: boolean) {
  const agent = p.needs?.agent ? agentOf(p.needs.agent) : undefined
  needs.value = { ...needs.value, [p.id]: undefined }
  decided.value = { ...decided.value, [p.id]: approved }
  emit('decide', { project: p, agent, approved })
  opened.value = null
}

// The original's phone layout follows the shell's width (600px and below)
const root = useTemplateRef<HTMLElement>('root')
const phone = ref(false)
let shellRo: ResizeObserver | undefined
onMounted(() => {
  const shell = root.value?.closest('.as-root')
  if (!shell) return
  shellRo = new ResizeObserver(([e]) => (phone.value = !!e && e.contentRect.width <= 600))
  shellRo.observe(shell)
})
onBeforeUnmount(() => shellRo?.disconnect())
</script>

<template>
  <AppShell
    :active="current"
    :nav="NAV"
    :groups="GROUPS"
    :side-cards="false"
    @navigate="current = $event; emit('navigate', $event)"
  >
    <div ref="root" class="ahq @container relative flex h-full min-h-0 flex-col" :data-phone="phone || undefined">
      <header class="ahq-head relative z-[3] flex h-12 shrink-0 items-center justify-between gap-3 pr-3 pl-5">
        <h1 class="m-0 truncate text-[13px]/5 font-medium text-(--as-ink)">
          Agent HQ
        </h1>
        <Button class="ahq-new" icon="i-hugeicons-plus-sign" :aria-label="phone ? 'New agent' : undefined" @click="emit('newAgent')">
          <span class="ahq-new-label">New agent</span>
        </Button>
      </header>
      <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

      <div class="ahq-scroll min-h-0 flex-1 overflow-auto">
        <div v-if="empty && !loading" class="grid h-full place-items-center px-6 pb-12">
          <EmptyState title="No agents yet" text="Add an agent and its work shows up here – where it works and what comes out of it." icon="i-hugeicons-ai-user" class="max-w-[420px]">
            <template #action>
              <Button size="sm" icon="i-hugeicons-plus-sign" @click="emit('newAgent')">
                New agent
              </Button>
            </template>
          </EmptyState>
        </div>

        <div v-else class="ahq-body grid gap-7 px-6 pt-2 pb-12">
          <!-- Numbers -->
          <div class="ahq-stats grid grid-cols-2 gap-3 @3xl:grid-cols-4">
            <StatCard
              v-for="s in stats"
              :key="s.label"
              class="ahq-stat"
              :label="s.label"
              :value="s.value"
              :layout="phone ? 'stacked' : 'inline'"
              :format="whole"
              :loading="loading"
            >
              <template #action>
                <span v-if="!loading" class="ahq-chip" :data-quiet="s.quiet || undefined">{{ s.chip }}</span>
              </template>
              <template #chart>
                <TrendChart :labels="hourLabels" :series="s.chart" variant="sparkline" :height="24" :label="`${s.label} per hour`" />
              </template>
            </StatCard>
          </div>

          <!-- Board -->
          <section class="grid gap-2.5" aria-label="Board">
            <div class="ahq-tools flex items-center gap-2">
              <label class="ahq-search as-field flex h-7 w-[220px] items-center gap-1.5 rounded-md px-2">
                <UIcon name="i-hugeicons-search-01" class="size-4 shrink-0 text-(--as-muted)" />
                <input v-model="query" type="search" placeholder="Search updates" aria-label="Search updates" class="h-full min-w-0 flex-1 bg-transparent text-[13px] text-(--as-ink) outline-none placeholder:text-(--as-muted)">
              </label>
              <UDropdownMenu :items="agentMenu" :content="{ align: 'end' }">
                <button type="button" class="as-card ml-auto flex h-7 items-center gap-1.5 rounded-md px-2.5 text-(--as-text) hover:text-(--as-ink)">
                  <UIcon name="i-hugeicons-filter" class="size-[15px] text-(--as-muted)" />
                  Agents
                  <span v-if="hidden.length" class="text-xs text-(--as-muted) tabular-nums">{{ agentList.length - hidden.length }}</span>
                  <UIcon name="i-hugeicons-arrow-down-01" class="size-[13px] text-(--as-muted)" />
                </button>
              </UDropdownMenu>
            </div>

            <div class="ahq-board relative overflow-hidden rounded-[14px] px-6 py-7">
              <div v-if="loading" class="grid gap-[84px]" aria-busy="true">
                <div v-for="r in [6, 5, 5]" :key="r" class="grid gap-2" :style="{ gridTemplateColumns: `repeat(${r}, 1fr)` }">
                  <Skeleton v-for="i in r" :key="i" :height="r === 6 ? 36 : 147" :radius="10" />
                </div>
              </div>
              <AgentBoard
                v-else
                v-model:highlight="highlight"
                size="compact"
                title="Leads, agents, projects, outputs and where they go"
                :agents="boardAgents"
                :projects="projectList"
                :leads="leadList"
                :outputs="outputList"
                :destinations="destList"
                :updates="boardUpdates"
                :on-open="openCard"
                @review="p => openCard({ kind: 'project', id: p.id })"
              />
            </div>
          </section>

          <!-- Latest updates -->
          <section class="grid gap-2.5" aria-labelledby="ahq-feed">
            <h2 id="ahq-feed" class="m-0 flex items-center gap-1.5 text-xs/4 font-medium text-(--as-muted)">
              Latest updates <span class="font-normal text-(--as-faint) tabular-nums">{{ loading ? '' : feed.length }}</span>
            </h2>
            <ul class="ahq-feed m-0 grid list-none overflow-hidden rounded-xl p-0">
              <template v-if="loading">
                <li v-for="i in 6" :key="i" class="ahq-row flex h-10 items-center gap-2.5 px-3.5">
                  <Skeleton :width="20" :height="20" :radius="5" />
                  <Skeleton :width="`${30 + (i * 13) % 35}%`" :height="10" />
                  <Skeleton class="ml-auto" :width="90" :height="10" />
                </li>
              </template>
              <li v-else-if="!feed.length" class="px-3.5 py-3 text-(--as-muted)">
                No updates match “{{ query }}”
              </li>
              <template v-else>
                <li v-for="u in feed" :key="u.id" class="ahq-row ahq-in relative flex h-10 items-center gap-2.5 px-3.5">
                  <button type="button" class="ahq-open absolute inset-0" aria-haspopup="dialog" :aria-label="`${agentOf(u.agent)?.name}: ${u.text}, in ${projectOf(u.project)?.name}, ${ago(u.at, now) === 'now' ? 'just now' : `${ago(u.at, now)} ago`}`" @click="openCard({ kind: 'update', id: u.id })" />
                  <span class="pointer-events-none grid size-5 shrink-0 place-items-center" aria-hidden="true">
                    <UIcon v-if="agentOf(u.agent)?.logo" :name="agentOf(u.agent)!.logo!" class="size-5 text-(--as-strong)" />
                    <AgentMark v-else :id="u.agent" :size="14" :color="toneOf(u.agent)" />
                  </span>
                  <span class="pointer-events-none min-w-0 flex-1 truncate text-(--as-muted)">
                    <span class="font-medium text-(--as-ink)">{{ agentOf(u.agent)?.name }}</span> {{ u.text }}
                  </span>
                  <span class="pointer-events-none flex shrink-0 items-center gap-1.5 text-[12.5px] text-(--as-muted)">
                    <UIcon v-if="projectOf(u.project)?.source?.logo" :name="projectOf(u.project)!.source!.logo!" class="size-3.5" :style="{ color: projectOf(u.project)?.source?.color }" />
                    {{ projectOf(u.project)?.name }}
                  </span>
                  <span v-if="u.ref" class="pointer-events-none max-w-24 shrink-0 truncate rounded-[5px] bg-(--as-chip) px-1.5 text-[11.5px]/5 font-medium text-(--as-muted)">{{ u.ref }}</span>
                  <span class="pointer-events-none w-11 shrink-0 text-right text-xs text-(--as-faint) tabular-nums">{{ ago(u.at, now) }}</span>
                </li>
              </template>
            </ul>
          </section>
        </div>
      </div>
    </div>

    <Dialog v-model:open="dialogOpen" :title="detail?.title" :description="detail?.sub" size="md">
      <div v-if="detail" class="grid gap-4 text-[13px]">
        <div v-if="detail.project?.needs" class="ahq-needs rounded-lg px-3 py-2.5">
          <p class="m-0 text-xs font-medium">
            Needs you
          </p>
          <p class="m-0">
            {{ agentOf(detail.project.needs.agent ?? '')?.name }}: {{ detail.project.needs.text }}
          </p>
        </div>
        <dl class="m-0 grid grid-cols-[120px_1fr] gap-y-1.5">
          <template v-for="[k, v] in detail.rows" :key="k">
            <dt class="text-muted">
              {{ k }}
            </dt>
            <dd class="m-0 text-highlighted">
              {{ v }}
            </dd>
          </template>
        </dl>
        <ul v-if="detail.recent.length" class="m-0 grid list-none gap-1 p-0">
          <li v-for="u in detail.recent" :key="u.id" class="flex items-center gap-2">
            <span class="min-w-0 flex-1 truncate text-toned">{{ u.text }}</span>
            <span class="shrink-0 text-xs text-dimmed tabular-nums">{{ ago(u.at, now) }}</span>
          </li>
        </ul>
      </div>
      <template v-if="detail?.project?.needs" #footer>
        <Button variant="secondary" @click="decide(detail.project, false)">
          Decline
        </Button>
        <Button @click="decide(detail.project, true)">
          Approve
        </Button>
      </template>
    </Dialog>
  </AppShell>
</template>

<style>
.ahq-stat .stc-body { padding: 12px 14px 12px 16px; }
.ahq-stat .stc-body p:first-child { font-size: 12px; line-height: 18px; }
.ahq-stat .stc-body .text-2xl { margin-top: 16px; font-size: 19px; line-height: 26px; }
.ahq-chip {
  display: inline-flex;
  height: 20px;
  align-items: center;
  padding: 0 7px;
  border-radius: 6px;
  background: var(--as-accent-soft);
  color: var(--as-accent);
  font-size: 11px;
  font-weight: 500;
}
.ahq-chip[data-quiet] { background: var(--as-chip); color: var(--as-muted); }
.ahq-board {
  background-color: color-mix(in srgb, var(--as-strong) 2.5%, var(--as-main));
  background-image: radial-gradient(circle at 1px 1px, color-mix(in srgb, var(--as-strong) 9%, transparent) 1px, transparent 0);
  background-size: 14px 14px;
}
.ahq-feed { box-shadow: inset 0 0 0 1px var(--as-line); }
.ahq-row + .ahq-row { border-top: 1px solid var(--as-line); }
.ahq-row:hover { background: var(--as-hover); }
.ahq-open:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; border-radius: 8px; }
.ahq-needs { background: color-mix(in srgb, var(--ui-error) 10%, transparent); color: var(--ui-error); }
.ahq-in { animation: ahq-in 0.42s cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
@keyframes ahq-in { from { opacity: 0; filter: blur(4px); transform: translateY(-6px); } }
/* The header fades the content out under it once the page scrolls */
.ahq { timeline-scope: --ahq-scroll; }
.ahq-scroll { scroll-timeline: --ahq-scroll y; }
.ahq-head::after {
  content: "";
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  height: 20px;
  pointer-events: none;
  background: linear-gradient(var(--as-main), transparent);
  opacity: 0;
}
@supports (animation-timeline: scroll()) {
  .ahq-head::after { animation: ahq-head-fade linear both; animation-timeline: --ahq-scroll; animation-range: 0 24px; }
}
@keyframes ahq-head-fade { from { opacity: 0; } to { opacity: 1; } }
.as-root[data-narrow] .ahq-head { padding-left: calc(20px + var(--as-lead, 0px)); }
.ahq[data-phone] .ahq-new-label, .ahq[data-phone] .ahq-chip { display: none; }
.ahq[data-phone] .ahq-body { gap: 24px; padding: 8px 16px 40px; }
.ahq[data-phone] .ahq-stats { gap: 8px; }
.ahq[data-phone] .ahq-stat .stc-body { gap: 8px; padding: 12px 14px 15px 12px; }
.ahq[data-phone] .ahq-stat .stc-body .text-2xl { margin-top: 6px; }
.ahq[data-phone] .ahq-tools { flex-wrap: wrap; }
.ahq[data-phone] .ahq-search { width: 100%; }
.ahq[data-phone] .ahq-board { margin-inline: -4px; padding: 16px 12px; }
@media (prefers-reduced-motion: reduce) {
  .ahq-in { animation: none; }
}
</style>

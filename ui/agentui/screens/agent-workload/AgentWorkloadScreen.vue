<script lang="ts">
import type { ShellNavItem } from '../app-shell/shell'

const NAV: ShellNavItem[] = [
  { label: 'Overview', icon: 'i-hugeicons-dashboard-square-01' },
  { label: 'Agents', icon: 'i-hugeicons-user-multiple' },
  { label: 'Executions', icon: 'i-hugeicons-play-circle' },
  { label: 'Workload', icon: 'i-hugeicons-chart-line-data-01' },
  { label: 'Guardrails', icon: 'i-hugeicons-shield-01' },
]
// Where now stands before the client knows its clock, so server and client render alike
const FIRST_HOUR = 18.75
const TICKS = [0, 6, 12, 18]
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { useOnScreen } from '../../../motion'
import AppShell from '../app-shell/AppShell.vue'
import { useWorkArea } from '../app-shell/shell'
import AgentMark from '../../agents/agent-board/AgentMark.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import { SLOTS, level, sampleAgents, slotTime, wait, type AwlAgent } from './workload'

const props = withDefaults(defineProps<{
  /** The page's title in the bar */
  title?: string
  /** Left out, a sample that follows the clock */
  agents?: AwlAgent[]
  /** Runs yesterday up to the same time; left out, today's runs scaled as in the sample */
  runsYesterday?: number
  /** Where now stands, epoch ms – the clock by default */
  now?: number
  loading?: boolean
  /** No agent ran today */
  empty?: boolean
}>(), { title: 'Workload', runsYesterday: undefined })

const emit = defineEmits<{ navigate: [label: string] }>()

/* ---------- Now ---------- */

const mounted = ref(false)
const clock = ref(0)
const hourNow = computed(() => {
  if (!mounted.value) return FIRST_HOUR
  const d = new Date(props.now ?? clock.value)
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600
})
const nowSlot = computed(() => Math.min(SLOTS - 1, Math.floor(hourNow.value * 2)))
const nowLabel = computed(() => {
  const h = Math.floor(hourNow.value)
  return `${String(h).padStart(2, '0')}:${String(Math.floor((hourNow.value - h) * 60)).padStart(2, '0')}`
})

const list = computed(() => (props.empty ? [] : props.agents ?? sampleAgents(nowSlot.value)))

/* ---------- Numbers ---------- */

const sum = (a: number[] = []) => a.reduce((n, v) => n + v, 0)
const runsToday = computed(() => sum(list.value.map(a => sum(a.runs))))
// Yesterday up to the same time follows the time of day: 2684 runs at the first render's hour
const YESTERDAY_RATIO = 2684 / sum(sampleAgents(Math.floor(FIRST_HOUR * 2)).map(a => sum(a.runs)))
const runsYesterday = computed(() => props.runsYesterday ?? runsToday.value * YESTERDAY_RATIO)
const change = computed(() => (runsYesterday.value ? Math.round(((runsToday.value - runsYesterday.value) / runsYesterday.value) * 100) : 0))
const busiest = computed(() => {
  const perHour = Array.from({ length: 24 }, (_, h) => sum(list.value.map(a => (a.runs?.[h * 2] ?? 0) + (a.runs?.[h * 2 + 1] ?? 0))))
  const max = Math.max(0, ...perHour)
  return { hour: perHour.indexOf(max), runs: max }
})
const longest = computed(() => {
  let best = { sec: 0, agent: '', slot: 0 }
  for (const a of list.value) (a.waits ?? []).forEach((w, i) => { if (w > best.sec) best = { sec: w, agent: a.name, slot: i } })
  return best
})

// Before mounting the load stays put; after that it drifts a little every second
function drift(i: number) {
  if (!mounted.value || props.now != null) return 0
  const t = clock.value / 1000
  return 0.03 * Math.sin(t / 2.3 + i * 1.7) + 0.015 * Math.sin(t / 0.9 + i)
}
function stats(a: AwlAgent, i: number) {
  const base = a.load[nowSlot.value] ?? a.load.at(-1) ?? 0
  const now = base > 0.02 && base < 0.98 ? Math.min(0.97, Math.max(0.03, base + drift(i))) : base
  const atLimit = a.load.filter(v => v >= 0.98).length / 2
  // Ties at the top (at its limit) count from the middle of the stretch
  const top = Math.max(...a.load, 0)
  const ties = a.load.flatMap((v, i) => (v === top ? [i] : []))
  const peakAt = ties[Math.floor(ties.length / 2)] ?? 0
  const stretches: { from: number, to: number }[] = []
  a.load.forEach((v, i) => {
    if (v < 0.98) return
    const last = stretches.at(-1)
    if (last && last.to === i) last.to = i + 1
    else stretches.push({ from: i, to: i + 1 })
  })
  return { now, atLimit, peak: slotTime(Math.floor(peakAt / 2) * 2), runs: sum(a.runs), stretches }
}
const rows = computed(() => list.value.map((a, i) => ({ agent: a, ...stats(a, i) })))
const hours = (h: number) => (h % 1 ? `${Math.floor(h)}h 30m` : `${h}h`)

/* ---------- Map ---------- */

function cell(a: AwlAgent, i: number) {
  const ahead = i > nowSlot.value
  const v = ahead ? a.forecast?.[i - nowSlot.value - 1] ?? 0 : a.load[i] ?? 0
  return { v, ahead, lvl: level(v), now: i === nowSlot.value }
}
const tip = ref<{ row: number, col: number, x: number, y: number } | null>(null)
const focusCell = ref({ row: 0, col: 0 })
const mapEl = useTemplateRef<HTMLElement>('map')
const announce = ref('')
function tipText(row: number, col: number) {
  const a = list.value[row]
  if (!a) return ''
  const c = cell(a, col)
  const runs = a.runs?.[col]
  return `${a.name} · ${slotTime(col)}–${slotTime(col + 1).replace('24:00', '00:00')} · ${c.ahead ? 'expected ' : ''}${Math.round(c.v * 100)} % of its limit${runs != null && !c.ahead ? ` · ${runs} runs` : ''}`
}
function showTip(row: number, col: number, el?: HTMLElement | null) {
  const host = mapEl.value
  const target = el ?? host?.querySelector<HTMLElement>(`[data-cell="${row}-${col}"]`)
  if (!host || !target) return
  const r = target.getBoundingClientRect()
  const h = host.getBoundingClientRect()
  const k = host.offsetWidth ? h.width / host.offsetWidth : 1
  tip.value = { row, col, x: (r.left + r.width / 2 - h.left) / k, y: (r.top - h.top) / k }
}
function onMapKey(e: KeyboardEvent) {
  const { row, col } = focusCell.value
  const moves: Record<string, [number, number]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }
  let next = { row, col }
  if (moves[e.key]) next = { row: Math.max(0, Math.min(list.value.length - 1, row + moves[e.key]![0])), col: Math.max(0, Math.min(SLOTS - 1, col + moves[e.key]![1])) }
  else if (e.key === 'Home') next = { row, col: 0 }
  else if (e.key === 'End') next = { row, col: SLOTS - 1 }
  else if (e.key === 'Escape') {
    tip.value = null
    return
  }
  else return
  e.preventDefault()
  focusCell.value = next
  showTip(next.row, next.col)
  announce.value = tipText(next.row, next.col)
}
function onMapFocus() {
  if (!tip.value) {
    focusCell.value = { row: 0, col: nowSlot.value }
    nextTick(() => showTip(0, nowSlot.value))
  }
}
const mapLabel = computed(() => `How busy each of ${list.value.length} agents was, half hour by half hour today – use the arrow keys to read it`)

/* ---------- Agents and the work area ---------- */

const openId = ref<string | null>(null)
const activeRow = ref(0)
const current = computed(() => rows.value.find(r => r.agent.id === openId.value))
const agentTab = { id: 'agent', title: 'Agent', icon: 'i-hugeicons-ai-user' }
const wa = useWorkArea({ tabs: [agentTab], newTab: false }, false)
function toggle(id: string) {
  activeRow.value = list.value.findIndex(a => a.id === id)
  if (openId.value === id && wa.panelOpen.value) {
    wa.panelOpen.value = false
    return
  }
  openId.value = id
  agentTab.title = list.value.find(a => a.id === id)?.name ?? 'Agent'
  wa.tabs.value = wa.tabs.value.map(t => (t.id === 'agent' ? { ...t, title: agentTab.title } : t))
  wa.show('agent')
}
const agentsEl = useTemplateRef<HTMLElement>('agentsList')
function onAgentsKey(e: KeyboardEvent) {
  const n = list.value.length
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
  e.preventDefault()
  activeRow.value = Math.max(0, Math.min(n - 1, activeRow.value + (e.key === 'ArrowDown' ? 1 : -1)))
  agentsEl.value?.querySelector<HTMLElement>(`[data-row="${activeRow.value}"]`)?.focus()
}
function rowLabel(r: (typeof rows.value)[number]) {
  return `${r.agent.name} – ${Math.round(r.now * 100)} % of its limit now, at its limit for ${hours(r.atLimit)} today, peak at ${r.peak}, ${r.runs.toLocaleString('en-US')} runs${openId.value === r.agent.id && wa.panelOpen.value ? ', open' : ''}`
}

const onScreen = useOnScreen(mapEl)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  clock.value = Date.now()
  mounted.value = true
  timer = setInterval(() => {
    if (onScreen.value) clock.value = Date.now()
  }, 1000)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <AppShell
    active="Workload"
    :nav="NAV"
    :side-cards="false"
    :work-area="wa"
    panel-title="Agent"
    @navigate="emit('navigate', $event)"
  >
    <div class="awl @container flex h-full min-h-0 flex-col">
      <header class="awl-head relative z-[3] flex h-12 shrink-0 items-center gap-3 pr-12 pl-[calc(20px+var(--as-lead,0px))]">
        <h1 class="m-0 truncate text-[13px]/5 font-medium text-(--as-ink)">
          {{ title }}
        </h1>
      </header>

      <div class="awl-scroll min-h-0 flex-1 overflow-auto">
        <div v-if="empty && !loading" class="grid h-full place-items-center px-6 pb-12">
          <EmptyState title="No runs today" text="Once an agent runs, its load shows up here hour by hour – with its limit, the busiest hour and the longest wait." icon="i-hugeicons-chart-line-data-01" class="max-w-[420px]" />
        </div>

        <div v-else class="awl-page mx-auto flex max-w-[920px] flex-col gap-7 px-6 pt-4 pb-12">
          <!-- Today -->
          <section class="flex flex-col gap-2" aria-labelledby="awl-today">
            <h2 id="awl-today" class="m-0 text-xs/4 font-medium text-(--as-muted)">
              Today
            </h2>
            <div class="awl-kpis grid grid-cols-3 gap-2">
              <div v-for="k in ['runs', 'busiest', 'wait'] as const" :key="k" class="awl-card flex flex-col gap-2.5 rounded-xl px-3.5 py-3">
                <h3 class="m-0 flex items-center gap-1.5 text-xs/4 font-medium text-(--as-ink)">
                  <UIcon :name="k === 'runs' ? 'i-hugeicons-play-circle' : k === 'busiest' ? 'i-hugeicons-clock-01' : 'i-hugeicons-hourglass'" class="awl-kpi-icon size-3.5 text-(--as-muted)" />
                  {{ k === 'runs' ? 'Runs' : k === 'busiest' ? 'Busiest hour' : 'Longest wait' }}
                </h3>
                <Skeleton v-if="loading" :width="110" :height="16" />
                <p v-else class="awl-big m-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-lg/6 font-medium tracking-[-0.01em] text-(--as-ink)">
                  <template v-if="k === 'runs'">
                    <span class="tabular-nums">{{ runsToday.toLocaleString('en-US') }}</span>
                    <span class="truncate text-[11.5px]/4 font-normal tracking-normal tabular-nums" :class="change >= 0 ? 'text-[#3aa46a] dark:text-[#5fc88a]' : 'text-(--as-muted)'">{{ change >= 0 ? '+' : '−' }}{{ Math.abs(change) }} % on yesterday</span>
                  </template>
                  <template v-else-if="k === 'busiest'">
                    <span class="tabular-nums">{{ slotTime(busiest.hour * 2) }}</span>
                    <span class="truncate text-[11.5px]/4 font-normal tracking-normal text-(--as-muted) tabular-nums">{{ busiest.runs }} runs</span>
                  </template>
                  <template v-else>
                    <span class="tabular-nums">{{ longest.sec ? wait(longest.sec) : '–' }}</span>
                    <span v-if="longest.sec" class="truncate text-[11.5px]/4 font-normal tracking-normal text-(--as-muted)">{{ longest.agent }} · <span class="tabular-nums">{{ slotTime(Math.floor(longest.slot / 2) * 2) }}</span></span>
                  </template>
                </p>
              </div>
            </div>
          </section>

          <!-- Activity map -->
          <section class="flex flex-col gap-2" aria-labelledby="awl-activity">
            <div class="flex items-center justify-between gap-2">
              <h2 id="awl-activity" class="m-0 text-xs/4 font-medium text-(--as-muted)">
                Activity
              </h2>
              <span class="flex items-center gap-[3px] text-[11px]/4 text-(--as-muted)" aria-hidden="true">
                Less<i v-for="l in 5" :key="l" class="awl-sq ml-px size-2.5 rounded-[2px]" :data-l="l - 1" />
                <span class="ml-1">At limit</span>
              </span>
            </div>
            <div class="awl-card awl-act relative flex flex-col gap-2.5 rounded-xl px-3.5 py-3">
              <div v-if="loading" class="grid gap-1 pt-0.5">
                <div v-for="r in 6" :key="r" class="grid grid-cols-[16px_1fr] items-center gap-2.5">
                  <Skeleton :width="12" :height="12" :radius="3" />
                  <Skeleton width="100%" :height="15" :radius="3" />
                </div>
              </div>
              <div
                v-else
                ref="map"
                class="awl-map relative mt-0.5 grid gap-1 outline-none"
                role="img"
                tabindex="0"
                :aria-label="mapLabel"
                @keydown="onMapKey"
                @focus="onMapFocus"
                @blur="tip = null"
                @pointerleave="tip = null"
              >
                <div v-for="(a, r) in list" :key="a.id" class="awl-row grid grid-cols-[16px_1fr] items-center gap-2.5">
                  <span class="flex items-center" :title="a.name"><AgentMark :id="a.id" :size="12" :color="a.color" /></span>
                  <span class="awl-cells grid gap-0.5">
                    <i
                      v-for="(_, i) in SLOTS"
                      :key="i"
                      class="awl-sq aspect-square rounded-[3px]"
                      :data-cell="`${r}-${i}`"
                      :data-l="cell(a, i).lvl"
                      :data-ahead="cell(a, i).ahead || undefined"
                      :data-now="cell(a, i).now || undefined"
                      :data-focus="(tip && tip.row === r && tip.col === i) || undefined"
                      :style="{ animationDelay: `${(r * 2 + i) * 8}ms` }"
                      @pointerenter="showTip(r, i, $event.currentTarget as HTMLElement)"
                    />
                  </span>
                </div>
                <!-- Axis -->
                <div class="awl-row mt-1 grid grid-cols-[16px_1fr] items-center gap-2.5" aria-hidden="true">
                  <span />
                  <span class="relative h-[18px]">
                    <span
                      v-for="h in TICKS"
                      :key="h"
                      class="absolute top-px text-[11px]/4 text-(--as-muted) tabular-nums"
                      :class="Math.abs(h - hourNow) < 1.6 && 'invisible'"
                      :style="{ left: `${(h / 24) * 100}%` }"
                    >{{ slotTime(h * 2) }}</span>
                    <span class="awl-now absolute top-0 -translate-x-1/2 rounded-full px-1.5 py-px text-[11px]/4 font-medium tabular-nums" :style="{ left: `${(hourNow / 24) * 100}%` }">{{ nowLabel }}</span>
                  </span>
                </div>
                <span class="awl-nowline pointer-events-none absolute top-0 bottom-[22px] w-px" :style="{ left: `calc(var(--awl-lead, 26px) + (100% - var(--awl-lead, 26px)) * ${hourNow / 24})` }" aria-hidden="true" />
                <span v-if="tip" class="awl-tip pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md px-2 py-1 text-xs whitespace-nowrap" :style="{ left: `${tip.x}px`, top: `${tip.y - 6}px` }" aria-hidden="true">{{ tipText(tip.row, tip.col) }}</span>
              </div>
              <span class="sr-only" aria-live="polite">{{ announce }}</span>
              <p class="awl-foot m-0 flex justify-between gap-2 text-[11.5px]/4 text-(--as-text)">
                <span class="truncate tabular-nums">{{ loading ? '' : `${runsToday.toLocaleString('en-US')} runs today · ${list.length} agents` }}</span>
                <span class="text-(--as-muted)">Paler squares are expected</span>
              </p>
            </div>
          </section>

          <!-- Agents -->
          <section class="flex flex-col gap-2" aria-labelledby="awl-agents">
            <h2 id="awl-agents" class="m-0 text-xs/4 font-medium text-(--as-muted)">
              Agents
            </h2>
            <div class="awl-card flex flex-col gap-2.5 rounded-xl px-3.5 py-3">
              <div class="awl-cols grid h-4 items-center gap-2 text-right text-[11.5px]/4 text-(--as-muted)" aria-hidden="true">
                <span /><span /><span class="awl-meter-col" /><span>Now</span><span>Peak</span><span class="awl-runs-col">Runs</span>
              </div>
              <ul ref="agentsList" class="-mx-1.5 m-0 grid list-none gap-0.5 p-0" aria-label="Agents" @keydown="onAgentsKey">
                <template v-if="loading">
                  <li v-for="i in 6" :key="i" class="flex h-10 items-center gap-3 px-1.5">
                    <Skeleton :width="12" :height="12" :radius="3" /><Skeleton :width="`${20 + (i * 7) % 15}%`" :height="10" /><Skeleton class="ml-auto" :width="140" :height="4" />
                  </li>
                </template>
                <li v-for="(r, i) in rows" v-else :key="r.agent.id">
                  <button
                    type="button"
                    class="awl-row awl-cols grid h-10 w-full items-center gap-2 rounded-lg px-1.5 text-right"
                    :data-row="i"
                    :tabindex="activeRow === i ? 0 : -1"
                    :aria-expanded="openId === r.agent.id && wa.panelOpen.value"
                    :aria-label="rowLabel(r)"
                    @click="toggle(r.agent.id)"
                  >
                    <AgentMark :id="r.agent.id" :size="12" :color="r.agent.color" />
                    <span class="flex min-w-0 items-center gap-2 text-left">
                      <span class="truncate text-(--as-ink)">{{ r.agent.name }}</span>
                      <span v-if="r.atLimit >= 1" class="awl-badge shrink-0 rounded-[5px] px-1.5 text-[11px]/[18px]" :title="`At its limit for ${hours(r.atLimit)} today`">{{ hours(r.atLimit) }} at limit</span>
                    </span>
                    <span class="awl-meter-col awl-track block h-1 overflow-hidden rounded-full" aria-hidden="true"><span class="awl-bar block h-full rounded-full bg-[#0190fe]" :style="{ width: `${Math.round(r.now * 100)}%` }" /></span>
                    <span class="text-xs text-(--as-ink) tabular-nums">{{ Math.round(r.now * 100) }} %</span>
                    <span class="text-xs text-(--as-muted) tabular-nums">{{ r.peak }}</span>
                    <span class="awl-runs-col text-xs text-(--as-muted) tabular-nums">{{ r.runs.toLocaleString('en-US') }}</span>
                  </button>
                </li>
              </ul>
            </div>
          </section>
        </div>
      </div>
    </div>

    <template #tab-agent>
      <div v-if="current" class="grid gap-5 px-1 pt-1 pb-4 text-[13px]">
        <div class="flex items-center gap-2.5">
          <AgentMark :id="current.agent.id" :size="14" :color="current.agent.color" />
          <span class="grid">
            <h2 class="m-0 text-[15px]/[22px] font-medium text-(--as-ink)">{{ current.agent.name }}</h2>
            <span class="text-xs text-(--as-muted)">Up to {{ current.agent.limit }} runs at once</span>
          </span>
        </div>
        <dl class="awl-tray m-0 grid grid-cols-2 gap-3 rounded-[10px] px-3.5 py-3">
          <div><dt class="text-xs text-(--as-muted)">Now</dt><dd class="m-0 text-[15px] font-medium text-(--as-ink) tabular-nums">{{ Math.round(current.now * 100) }} %</dd></div>
          <div><dt class="text-xs text-(--as-muted)">At its limit</dt><dd class="m-0 text-[15px] font-medium text-(--as-ink) tabular-nums">{{ hours(current.atLimit) }}</dd></div>
          <div><dt class="text-xs text-(--as-muted)">Peak</dt><dd class="m-0 text-[15px] font-medium text-(--as-ink) tabular-nums">{{ current.peak }}</dd></div>
          <div><dt class="text-xs text-(--as-muted)">Runs</dt><dd class="m-0 text-[15px] font-medium text-(--as-ink) tabular-nums">{{ current.runs.toLocaleString('en-US') }}</dd></div>
        </dl>
        <div class="grid gap-2">
          <h3 class="m-0 text-xs font-medium text-(--as-muted)">
            Its day
          </h3>
          <div class="flex h-24 items-end gap-0.5" role="img" :aria-label="`${current.agent.name}'s load hour by hour`">
            <span
              v-for="h in 24"
              :key="h"
              class="flex-1 rounded-t-[2px]"
              :style="{
                height: `${Math.max(3, Math.max(cell(current.agent, (h - 1) * 2).v, cell(current.agent, (h - 1) * 2 + 1).v) * 100)}%`,
                background: cell(current.agent, (h - 1) * 2).ahead ? 'color-mix(in srgb, #0190fe 30%, transparent)' : '#0190fe',
              }"
            />
          </div>
          <div class="flex justify-between text-[11px] text-(--as-faint) tabular-nums">
            <span>00:00</span><span>12:00</span><span>24:00</span>
          </div>
        </div>
        <div class="grid gap-2">
          <h3 class="m-0 text-xs font-medium text-(--as-muted)">
            At its limit
          </h3>
          <p v-if="!current.stretches.length" class="m-0 text-(--as-muted)">
            Never today
          </p>
          <ul v-else class="m-0 grid list-none gap-1 p-0">
            <li v-for="s in current.stretches" :key="s.from" class="flex justify-between gap-3">
              <span class="text-(--as-ink) tabular-nums">{{ slotTime(s.from) }} – {{ slotTime(s.to) }}</span>
              <span class="text-(--as-muted) tabular-nums">{{ hours((s.to - s.from) / 2) }}</span>
            </li>
          </ul>
        </div>
      </div>
      <p v-else class="m-0 py-6 text-center text-(--as-muted)">
        Open an agent to see its day
      </p>
    </template>
  </AppShell>
</template>

<style>
/* The header fades the content out under it once the page scrolls */
.awl { timeline-scope: --awl-scroll; }
.awl-scroll { scroll-timeline: --awl-scroll y; }
.awl-head::after {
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
  .awl-head::after { animation: awl-head-fade linear both; animation-timeline: --awl-scroll; animation-range: 0 24px; }
}
@keyframes awl-head-fade { from { opacity: 0; } to { opacity: 1; } }
.awl-card { background: var(--as-main); box-shadow: inset 0 0 0 1px var(--as-line); }
.awl-cells { grid-template-columns: repeat(48, minmax(0, 1fr)); }
.awl-sq {
  --awl-c: #0190fe;
  display: block;
  background: color-mix(in srgb, var(--as-strong) 6%, transparent);
  position: relative;
  transition: background-color 0.5s;
  animation: awl-in 0.48s cubic-bezier(0.32, 0.72, 0.24, 1) backwards;
}
.awl-sq[data-l="1"] { background: color-mix(in srgb, var(--awl-c) 22%, var(--as-main)); }
.awl-sq[data-l="2"] { background: color-mix(in srgb, var(--awl-c) 40%, var(--as-main)); }
.awl-sq[data-l="3"] { background: color-mix(in srgb, var(--awl-c) 65%, var(--as-main)); }
.awl-sq[data-l="4"] { background: var(--awl-c); }
.awl-sq[data-ahead] { opacity: 0.4; }
/* The cell for now breathes under a veil */
.awl-sq[data-now]::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: color-mix(in srgb, var(--as-main) 55%, transparent);
  animation: awl-breathe 2.4s ease-in-out infinite;
}
.awl-sq[data-focus] { outline: 1.5px solid var(--as-ink); outline-offset: 1px; }
.awl-map:focus-visible { outline: 2px solid var(--as-focus); outline-offset: 4px; border-radius: 6px; }
.awl-now { background: #0190fe; color: #fff; box-shadow: 0 0 0 2px var(--as-main); }
.awl-nowline { background: color-mix(in srgb, var(--as-strong) 22%, transparent); }
.awl-tip { background: var(--as-ink); color: var(--as-main); }
.awl-cols { grid-template-columns: 16px minmax(0, 1fr) 140px 40px 48px 56px; }
.awl-row:hover, .awl-row[aria-expanded="true"] { background: var(--as-chip); }
.awl-row:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; }
.awl-track { background: var(--as-chip-hover); }
.awl-badge { background: rgba(255, 178, 36, 0.14); color: #c77d00; }
:where(.dark) .awl-badge { color: #ffb84d; }
.awl-tray { background: var(--as-tray); }
.awl-bar { transition: width 0.6s cubic-bezier(0.32, 0.72, 0.24, 1); }
@keyframes awl-in { from { opacity: 0; transform: scale(0.5); } }
@keyframes awl-breathe { 50% { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .awl-sq, .awl-sq[data-now]::after { animation: none; }
  .awl-bar { transition: none; }
}
@container (max-width: 640px) {
  .awl-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .awl-kpis > :nth-child(3) { grid-column: span 2; }
  .awl-map { row-gap: 3px; }
  .awl-cells { gap: 1.5px; }
  .awl-cols { grid-template-columns: 16px minmax(0, 1fr) 40px 48px; }
  .awl-meter-col, .awl-runs-col { display: none; }
}
@container (max-width: 480px) {
  .awl-page { gap: 24px; padding: 12px 16px 40px; }
  .awl-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .awl-kpis > :nth-child(3) { grid-column: auto; }
  .awl-kpis > .awl-card { padding: 10px; }
  .awl-kpi-icon { display: none; }
  .awl-big { font-size: 16px; }
  .awl-act { padding: 12px; }
  .awl-map { row-gap: 2px; --awl-lead: 24px; }
  .awl-row { column-gap: 8px; }
  /* Every other half hour, so the squares stay big enough to read */
  .awl-cells { grid-template-columns: repeat(24, minmax(0, 1fr)); }
  .awl-cells > :nth-child(even) { display: none; }
  .awl-foot > :nth-child(2) { display: none; }
}
</style>

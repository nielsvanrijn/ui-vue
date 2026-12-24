<script lang="ts">
import type { ShellGroup, ShellNavItem } from '../app-shell/shell'

const NAV: ShellNavItem[] = [
  { label: 'Thread', icon: 'i-hugeicons-bubble-chat' },
  { label: 'Inbox', icon: 'i-hugeicons-inbox', count: 5 },
  { label: 'Tasks', icon: 'i-hugeicons-check-list' },
  { label: 'Memory', icon: 'i-hugeicons-ai-brain-01' },
]
const GROUPS: ShellGroup[] = [{
  label: 'Workspace',
  items: [
    { label: 'Schedules', icon: 'i-hugeicons-calendar-03' },
    { label: 'Activity', icon: 'i-hugeicons-note-01' },
    { label: 'Usage', icon: 'i-hugeicons-analytics-01' },
    { label: 'Permissions', icon: 'i-hugeicons-shield-01' },
    { label: 'Settings', icon: 'i-hugeicons-settings-01' },
  ],
}]
type View = 'projects' | 'models'
const VIEWS: View[] = ['projects', 'models']
const TONES = ['orange', 'purple', 'teal', 'blue', 'yellow', 'gray']
const CHART_H = 168
const BASE_Y = 146
const NOTE_ICON = { spike: 'i-hugeicons-alert-02', jump: 'i-hugeicons-chart-increase', budget: 'i-hugeicons-pie-chart' }
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import { PROJECT_ICON, useWorkArea } from '../app-shell/shell'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Button from '../../buttons/button/Button.vue'
import RollNumber from './RollNumber.vue'
import {
  DEFAULT_LABELS, SAMPLE_DAYS, SAMPLE_MODELS, SAMPLE_NOTES, SAMPLE_PROJECTS, SAMPLE_RUN, SAMPLE_STATS,
  change, count, money, moneyWhole,
  type UsageGroup, type UsageLabels, type UsageNote, type UsageRun, type UsageStats,
} from './usage'

const props = withDefaults(defineProps<{
  /** What it cost each day so far; the last is today */
  days?: number[]
  daysInMonth?: number
  /** The month's budget; null for none */
  budget?: number | null
  /** ISO 4217 code */
  currency?: string
  projects?: UsageGroup[]
  models?: UsageGroup[]
  notes?: UsageNote[]
  stats?: UsageStats
  /** The run that just finished; a new id plays its moment. Left out, the sample plays one on load */
  latest?: UsageRun | null
  defaultView?: View
  defaultSelected?: string | null
  labels?: Partial<UsageLabels>
  loading?: boolean
  empty?: boolean
}>(), { daysInMonth: 30, budget: 500, currency: 'EUR', defaultView: 'projects', defaultSelected: 'northwind', latest: undefined })

const emit = defineEmits<{
  openNote: [note: UsageNote]
  select: [view: View, id: string]
  navigate: [label: string]
}>()

const L = computed(() => ({ ...DEFAULT_LABELS, ...props.labels }))
const fmt = (n: number, compact = false) => money(n, props.currency, compact)

/* ---------- Data, plus what the latest runs added while the screen lives ---------- */

const played = ref<UsageRun[]>([])
const extra = (key: 'project' | 'model', id: string) => played.value.reduce((n, r) => n + (r[key] === id ? r.cost : 0), 0)
const dayList = computed(() => {
  const d = [...(props.days ?? SAMPLE_DAYS)]
  const add = played.value.reduce((n, r) => n + r.cost, 0)
  if (d.length) d[d.length - 1] = d.at(-1)! + add
  return d
})
const withExtra = (list: UsageGroup[], key: 'project' | 'model') => list.map((g) => {
  const add = extra(key, g.id)
  if (!add) return g
  const days = g.days ? [...g.days] : undefined
  if (days?.length) days[days.length - 1] = days.at(-1)! + add
  return { ...g, amount: g.amount + add, days }
})
const projectList = computed(() => withExtra(props.projects ?? SAMPLE_PROJECTS, 'project'))
const modelList = computed(() => withExtra(props.models ?? SAMPLE_MODELS, 'model'))
const noteList = computed(() => props.notes ?? SAMPLE_NOTES)
const statList = computed(() => {
  const s = props.stats ?? SAMPLE_STATS
  const tokens = played.value.reduce((n, r) => n + (r.tokens ?? 0), 0)
  return { ...s, runs: s.runs != null ? s.runs + played.value.length : undefined, tokens: s.tokens != null ? s.tokens + tokens : undefined }
})

const spent = computed(() => dayList.value.reduce((a, b) => a + b, 0))
const today = computed(() => dayList.value.length)
const pace = computed(() => (today.value ? spent.value / today.value : 0))
const forecast = computed(() => spent.value + pace.value * (props.daysInMonth - today.value))
const share = computed(() => (props.budget ? Math.round((spent.value / props.budget) * 100) : null))
const dayName = (d: number) => `${L.value.monthShort} ${d}`
const sentence = computed(() => {
  const b = props.budget
  if (b && forecast.value > b && pace.value > 0) {
    const day = Math.min(props.daysInMonth, today.value + Math.ceil((b - spent.value) / pace.value))
    return L.value.over.replace('{budget}', moneyWhole(b, props.currency)).replace('{date}', dayName(Math.max(today.value, day)))
  }
  return L.value.onTrack.replace('{amount}', moneyWhole(forecast.value, props.currency)).replace('{date}', dayName(props.daysInMonth))
})
const forecastText = computed(() => moneyWhole(forecast.value, props.currency))
const over = computed(() => !!props.budget && forecast.value > props.budget)
const trackParts = computed(() => L.value.onTrack.replace('{date}', dayName(props.daysInMonth)).split('{amount}'))

/* ---------- The curve ---------- */

const chartEl = useTemplateRef<HTMLElement>('chartEl')
const width = ref(644)
const top = computed(() => Math.max(props.budget ?? 0, forecast.value, 1) * 1.23)
const cx = (i: number) => 1 + (i / (props.daysInMonth - 1)) * (width.value - 2)
const cy = (v: number) => BASE_Y - (v / top.value) * BASE_Y
const sums = computed(() => {
  let s = 0
  return dayList.value.map(v => (s += v))
})
const curve = computed(() => sums.value.map((v, i) => `${i ? 'L' : 'M'}${cx(i).toFixed(1)},${cy(v).toFixed(1)}`).join(''))
const area = computed(() => (sums.value.length ? `${curve.value}L${cx(today.value - 1).toFixed(1)},${BASE_Y}L${cx(0).toFixed(1)},${BASE_Y}Z` : ''))
const todayPt = computed(() => [cx(today.value - 1), cy(spent.value)] as const)
const forecastPath = computed(() => `M${todayPt.value[0].toFixed(1)},${todayPt.value[1].toFixed(1)}L${cx(props.daysInMonth - 1).toFixed(1)},${cy(forecast.value).toFixed(1)}`)
const ticks = computed(() => {
  const n = props.daysInMonth
  // A narrow chart keeps only the first, middle and last day
  const days = width.value < 560 ? [1, 15, n] : [1, 8, 15, Math.round(n * 0.77), n]
  return days.map((d, i, all) => ({ d, x: cx(d - 1), anchor: i === 0 ? 'start' : i === all.length - 1 ? 'end' : 'middle' }))
})
const chartLabel = computed(() => [
  `Spend this month, day by day: ${fmt(spent.value)} by ${dayName(today.value)}`,
  props.budget && `budget ${moneyWhole(props.budget, props.currency)}`,
  sentence.value,
].filter(Boolean).join(', '))

// A day on the curve, by keyboard or pointer
const focusDay = ref<number | null>(null)
function onChartKey(e: KeyboardEvent) {
  const last = today.value - 1
  const at = focusDay.value ?? last
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') focusDay.value = Math.min(last, Math.max(0, at + (e.key === 'ArrowRight' ? 1 : -1)))
  else if (e.key === 'Home') focusDay.value = 0
  else if (e.key === 'End') focusDay.value = last
  else if (e.key === 'Escape' && focusDay.value != null) focusDay.value = null
  else return
  e.preventDefault()
}
function onChartMove(e: PointerEvent) {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const i = Math.round(((e.clientX - r.left) / r.width) * (props.daysInMonth - 1))
  focusDay.value = Math.min(today.value - 1, Math.max(0, i))
}
const dayRead = computed(() => (focusDay.value == null ? '' : `${dayName(focusDay.value + 1)}: ${fmt(dayList.value[focusDay.value] ?? 0)} · ${fmt(sums.value[focusDay.value] ?? 0)} so far`))

/* ---------- Where it went ---------- */

const view = ref<View>(props.defaultView)
const groups = computed(() => (view.value === 'projects' ? projectList.value : modelList.value))
const groupTotal = computed(() => groups.value.reduce((n, g) => n + g.amount, 0) || 1)
const groupMax = computed(() => Math.max(...groups.value.map(g => g.amount), 1))
const pct = (g: UsageGroup) => Math.round((g.amount / groupTotal.value) * 100)
function tone(t?: string) {
  if (!t) return 'var(--agu-c-gray)'
  return TONES.includes(t) ? `var(--agu-c-${t})` : t
}
function onViewKey(e: KeyboardEvent) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  e.preventDefault()
  view.value = VIEWS[(VIEWS.indexOf(view.value) + 1) % 2]!
  ;(e.currentTarget as HTMLElement).querySelector<HTMLElement>('[aria-selected="true"]')?.focus()
}
watch(view, () => (focusGroup.value = null))

// The selected tab's pill slides; until it is measured the tab paints its own
const segEl = useTemplateRef<HTMLElement>('segEl')
const segFill = ref<{ x: number, w: number } | null>(null)
function measureSeg() {
  const b = segEl.value?.querySelector<HTMLElement>('[aria-selected="true"]')
  segFill.value = b ? { x: b.offsetLeft, w: b.offsetWidth } : null
}
watch([segEl, view], measureSeg, { flush: 'post' })
const focusGroup = ref<string | null>(null)

/* ---------- Selection and the work area ---------- */

const selected = ref<{ view: View, id: string } | null>(props.defaultSelected ? { view: props.defaultView, id: props.defaultSelected } : null)
const current = computed(() => {
  if (!selected.value || props.loading || props.empty) return undefined
  return (selected.value.view === 'projects' ? projectList.value : modelList.value).find(g => g.id === selected.value!.id)
})
const currentShare = computed(() => (current.value ? Math.round((current.value.amount / spent.value) * 100) : 0))
const detailTab = { id: 'details', title: L.value.whereItWent, icon: PROJECT_ICON }
const wa = useWorkArea({ tabs: [detailTab], newTab: false }, true)
function syncTab() {
  const title = current.value?.name ?? L.value.whereItWent
  const icon = selected.value?.view === 'models' && current.value ? 'i-hugeicons-ai-brain-01' : 'i-hugeicons-folder-01'
  Object.assign(detailTab, { title, icon })
  wa.tabs.value = wa.tabs.value.map(t => (t.id === 'details' ? { ...t, title, icon } : t))
}
watch(current, syncTab, { immediate: true })
function select(g: UsageGroup) {
  selected.value = { view: view.value, id: g.id }
  syncTab()
  wa.show('details')
  emit('select', view.value, g.id)
}
function groupLabel(g: UsageGroup) {
  const c = change(g.amount, g.last)
  return `${g.name}: ${fmt(g.amount)}, ${pct(g)}%${c ? `, ${c.words} vs last month` : ''}`
}
const barMax = computed(() => Math.max(...(current.value?.days ?? [1]), 0.01))

function openNote(n: UsageNote) {
  emit('openNote', n)
  emit('navigate', 'Runs')
}

/* ---------- The run that just finished ---------- */

const chip = ref<UsageRun | null>(null)
const chipN = ref(0)
const announce = ref('')
let chipTimer: ReturnType<typeof setTimeout> | undefined
let playTimer: ReturnType<typeof setTimeout> | undefined
function play(run: UsageRun) {
  if (played.value.some(r => r.id === run.id)) return
  played.value = [...played.value, run]
  chip.value = run
  chipN.value++
  announce.value = `+${fmt(run.cost)} · ${run.task}`
  clearTimeout(chipTimer)
  // Matches the length of the agu-flash animation
  chipTimer = setTimeout(() => (chip.value = null), 2600)
}
watch(() => props.latest, (r) => {
  if (r) play(r)
})

let ro: ResizeObserver | undefined
onMounted(() => {
  if (props.latest === undefined && !props.days) playTimer = setTimeout(() => play(SAMPLE_RUN), 900)
  else if (props.latest) play(props.latest)
  ro = new ResizeObserver(([e]) => { if (e) width.value = Math.max(240, e.contentRect.width) })
  watch(chartEl, (el, old) => {
    if (old) ro?.unobserve(old)
    if (el) ro?.observe(el)
  }, { immediate: true })
})
onBeforeUnmount(() => {
  clearTimeout(chipTimer)
  clearTimeout(playTimer)
  ro?.disconnect()
})
</script>

<template>
  <AppShell
    active="Usage"
    :nav="NAV"
    :groups="GROUPS"
    :side-cards="false"
    :work-area="wa"
    panel-title="Details"
    :panel-width="{ default: 380, min: 300, max: 520 }"
    @navigate="emit('navigate', $event)"
  >
    <div class="agu @container flex h-full min-h-0 flex-col">
      <header class="agu-head flex h-12 shrink-0 items-center gap-2.5 pr-[calc(12px+var(--as-trail,0px))] pl-5">
        <h1 class="m-0 text-[13px]/5 font-medium text-(--as-ink)">
          {{ L.usage }}
        </h1>
        <span class="text-(--as-faint)">{{ L.month }}</span>
      </header>
      <p class="sr-only" role="status" aria-live="polite">
        {{ announce }}
      </p>

      <div class="min-h-0 flex-1 overflow-auto">
        <div class="agu-body mx-auto grid max-w-[720px] grid-cols-[minmax(0,1fr)] gap-7 px-6 pt-6 pb-12">
          <EmptyState v-if="empty && !loading" title="Nothing spent yet" text="What your agent spends shows up here as soon as it runs." icon="i-hugeicons-analytics-01" class="agu-empty">
            <template #action>
              <Button size="sm" variant="secondary" icon="i-hugeicons-add-01" @click="emit('navigate', 'Tasks')">
                Start a task
              </Button>
            </template>
          </EmptyState>

          <template v-else>
            <!-- Spend and the curve -->
            <section class="agu-card grid gap-3.5 px-4 pt-4" aria-labelledby="agu-spent">
              <div class="grid gap-1">
                <h2 id="agu-spent" class="agu-label">
                  {{ L.spent }} {{ L.month }}
                </h2>
                <template v-if="loading">
                  <span class="mt-1.5 flex h-7 items-center gap-2.5"><Skeleton :width="136" :height="16" /><Skeleton :width="88" :height="9" /></span>
                  <Skeleton :width="196" :height="9" class="mt-2" />
                </template>
                <template v-else>
                  <p class="m-0 mt-0.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                    <RollNumber class="text-[28px]/[34px] font-medium tracking-[-0.4px] text-(--as-ink)" :value="fmt(spent)" />
                    <span v-if="budget" class="text-(--as-muted)">of {{ moneyWhole(budget, currency) }} <span class="text-(--as-faint)">· <RollNumber :value="`${share}%`" /></span></span>
                    <span v-if="chip" :key="chipN" class="agu-chip" aria-hidden="true"><b class="font-medium">+{{ fmt(chip.cost) }}</b> · {{ chip.task }}</span>
                  </p>
                  <p class="m-0 text-[13px]/5 text-(--as-muted)">
                    <template v-if="!over">
                      {{ trackParts[0] }}<RollNumber :value="forecastText" />{{ trackParts[1] }}
                    </template>
                    <template v-else>
                      {{ sentence }}
                    </template>
                  </p>
                </template>
              </div>

              <div v-if="loading" class="-mx-0.5 grid h-[168px] content-start gap-2.5 pt-0.5">
                <span class="flex justify-between"><Skeleton v-for="i in 5" :key="i" :width="34" :height="6" /></span>
                <Skeleton width="100%" :height="128" :radius="6" />
              </div>
              <div
                v-else
                ref="chartEl"
                class="agu-chart relative -mx-0.5 rounded-md"
                role="img"
                tabindex="0"
                :aria-label="chartLabel"
                :style="{ height: `${CHART_H}px` }"
                @keydown="onChartKey"
                @pointermove="onChartMove"
                @pointerleave="focusDay = null"
                @blur="focusDay = null"
              >
                <svg :width="width" :height="CHART_H" :viewBox="`0 0 ${width} ${CHART_H}`" aria-hidden="true" class="absolute top-0 left-0 block overflow-visible">
                  <defs>
                    <linearGradient id="agu-fill" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0" stop-color="var(--agu-line)" stop-opacity="0.16" />
                      <stop offset="1" stop-color="var(--agu-line)" stop-opacity="0" />
                    </linearGradient>
                  </defs>
                  <line class="agu-base" x1="0" :x2="width" :y1="BASE_Y" :y2="BASE_Y" />
                  <g v-if="budget" class="agu-budget">
                    <line x1="0" :x2="width" :y1="cy(budget)" :y2="cy(budget)" />
                    <text :x="width - 2" :y="cy(budget) - 6" text-anchor="end">{{ L.budget }} {{ moneyWhole(budget, currency) }}</text>
                  </g>
                  <path class="agu-area" :d="area" />
                  <path class="agu-forecast" :d="forecastPath" />
                  <path class="agu-curve" :d="curve" pathLength="1" />
                  <line v-if="focusDay != null" class="agu-cursor" :x1="cx(focusDay)" :x2="cx(focusDay)" y1="0" :y2="BASE_Y" />
                  <circle v-if="focusDay != null" class="agu-today" :cx="cx(focusDay)" :cy="cy(sums[focusDay] ?? 0)" r="3" />
                  <circle class="agu-pulse agu-now" :cx="todayPt[0]" :cy="todayPt[1]" r="4" />
                  <circle class="agu-today agu-now" :cx="todayPt[0]" :cy="todayPt[1]" r="3.5" />
                  <text v-for="t in ticks" :key="t.d" class="agu-tick" :x="t.x" y="164" :text-anchor="t.anchor">{{ dayName(t.d) }}</text>
                </svg>
                <span v-if="focusDay != null" class="agu-read" :style="{ left: `${Math.min(width - 200, Math.max(0, cx(focusDay) - 100))}px` }" role="status">{{ dayRead }}</span>
              </div>

              <dl class="agu-stats -mx-4 m-0 grid grid-cols-4">
                <div v-for="s in [
                  { k: L.tasks, v: statList.tasks != null ? count(statList.tasks) : null },
                  { k: L.runs, v: statList.runs != null ? count(statList.runs) : null },
                  { k: L.perTask, v: statList.tasks ? fmt(spent / statList.tasks) : null },
                  { k: L.tokens, v: statList.tokens != null ? count(statList.tokens) : null },
                ]" :key="s.k" class="grid gap-0.5 px-4 pt-3 pb-3.5"
                >
                  <dt class="text-xs/4 text-(--as-muted)">
                    {{ s.k }}
                  </dt>
                  <dd class="m-0 h-[22px] text-[15px]/[22px] font-medium text-(--as-ink)">
                    <Skeleton v-if="loading" :width="32" :height="9" :radius="5" class="mt-1.5" />
                    <RollNumber v-else-if="s.v" :value="s.v" />
                  </dd>
                </div>
              </dl>
            </section>

            <!-- Where it went -->
            <section class="grid gap-2" aria-labelledby="agu-where">
              <div class="flex items-center justify-between gap-3">
                <h2 id="agu-where" class="agu-label">
                  {{ L.whereItWent }}
                </h2>
                <div ref="segEl" class="agu-seg relative flex gap-0.5 rounded-lg p-0.5" role="tablist" :aria-label="L.whereItWent" @keydown="onViewKey">
                  <span v-if="segFill" class="agu-seg__fill" :style="{ width: `${segFill.w}px`, transform: `translateX(${segFill.x}px)` }" aria-hidden="true" />
                  <button
                    v-for="v in VIEWS"
                    :key="v"
                    type="button"
                    role="tab"
                    class="relative h-6 rounded-md px-2.5 text-xs font-medium"
                    :class="view === v ? ['text-(--as-ink)', !segFill && 'agu-seg__on'] : 'text-(--as-muted) hover:text-(--as-ink)'"
                    :aria-selected="view === v"
                    :tabindex="view === v ? 0 : -1"
                    @click="view = v"
                  >
                    {{ v === 'projects' ? L.projects : L.models }}
                  </button>
                </div>
              </div>
              <ul class="agu-card m-0 grid list-none p-1" role="tabpanel">
                <li v-for="(g, i) in (loading ? [] : groups)" :key="g.id" :class="i ? 'agu-sep' : ''">
                  <button
                    type="button"
                    class="agu-group flex h-11 w-full items-center gap-3 rounded-[7px] px-2.5 text-left text-[13px]"
                    :aria-current="current && selected?.view === view && selected.id === g.id || undefined"
                    :aria-label="groupLabel(g)"
                    @click="select(g)"
                  >
                    <span class="agu-mark" :style="{ background: tone(g.tone) }" aria-hidden="true" />
                    <span class="w-[150px] shrink-0 truncate text-(--as-ink)" dir="auto" :title="g.name">{{ g.name }}</span>
                    <span class="agu-bar min-w-0 flex-1" aria-hidden="true">
                      <span :style="{ width: `${(g.amount / groupMax) * 100}%`, background: tone(g.tone) }" />
                    </span>
                    <span class="w-[84px] shrink-0 text-right text-(--as-ink) tabular-nums" :title="fmt(g.amount)"><RollNumber :value="fmt(g.amount, true)" /></span>
                    <span class="w-[34px] shrink-0 text-right text-xs text-(--as-faint) tabular-nums">{{ pct(g) }}%</span>
                    <span class="agu-change w-[52px] shrink-0 text-right text-xs tabular-nums" :data-up="change(g.amount, g.last)?.up || undefined">{{ change(g.amount, g.last)?.text ?? '' }}</span>
                    <UIcon name="i-hugeicons-arrow-right-01" class="size-3 shrink-0 text-(--as-faint)" />
                  </button>
                </li>
                <template v-if="loading">
                  <li v-for="i in 4" :key="i" class="flex h-11 items-center gap-3 px-2.5" :class="i > 1 && 'agu-sep'">
                    <Skeleton :width="8" :height="8" :radius="2" />
                    <span class="w-[150px]"><Skeleton :width="96 - (i * 11) % 36" :height="9" /></span>
                    <span class="flex-1"><Skeleton width="100%" :height="6" /></span>
                    <Skeleton :width="56" :height="9" class="ml-6" />
                    <Skeleton :width="24" :height="8" />
                    <Skeleton :width="32" :height="8" class="ml-1.5" />
                    <UIcon name="i-hugeicons-arrow-right-01" class="size-3 text-(--as-faint)" />
                  </li>
                </template>
              </ul>
            </section>

            <!-- Worth a look -->
            <section v-if="loading || noteList.length" class="grid gap-2" aria-labelledby="agu-look">
              <h2 id="agu-look" class="agu-label">
                {{ L.worthALook }}
              </h2>
              <ul class="agu-card m-0 list-none px-3 py-0.5">
                <template v-if="loading">
                  <li v-for="i in 3" :key="i" class="agu-note flex items-center gap-3 py-2.5">
                    <Skeleton :width="28" :height="28" :radius="7" />
                    <span class="grid flex-1 gap-2"><Skeleton :width="216" :height="9" /><Skeleton :width="280" :height="8" /></span>
                    <Skeleton :width="32" :height="18" :radius="4" /><Skeleton :width="53" :height="28" :radius="6" />
                  </li>
                </template>
                <li v-for="n in (loading ? [] : noteList)" :key="n.id" class="agu-note flex items-center gap-3 py-2.5">
                  <span class="agu-note__icon" :data-kind="n.kind" aria-hidden="true"><UIcon :name="NOTE_ICON[n.kind]" class="size-3.5" /></span>
                  <span class="grid min-w-0 flex-1">
                    <span class="truncate text-[13px]/5 text-(--as-ink)" dir="auto" :title="n.text">{{ n.text }}</span>
                    <span v-if="n.detail" class="truncate text-xs/4 text-(--as-muted)" dir="auto" :title="n.detail">{{ n.detail }}</span>
                  </span>
                  <span v-if="n.badge" class="agu-badge tabular-nums" :data-kind="n.kind">
                    {{ n.badge }}
                  </span>
                  <button type="button" class="agu-btn" :aria-label="`${L.open}: ${n.text}`" @click="openNote(n)">
                    {{ L.open }}
                  </button>
                </li>
              </ul>
            </section>
          </template>
        </div>
      </div>
    </div>

    <template #tab-details>
      <div class="agu-vars contents">
        <div v-if="loading" class="flex flex-col gap-[22px] px-1 pt-1" aria-busy="true">
          <span class="flex items-center gap-2.5"><Skeleton :width="8" :height="8" :radius="2" /><Skeleton :width="112" :height="11" /></span>
          <span class="-mt-2.5 flex items-center gap-2.5"><Skeleton :width="88" :height="14" /><Skeleton :width="96" :height="8" /></span>
          <section class="grid gap-2">
            <h3 class="agu-label">
              {{ L.dayByDay }}
            </h3>
            <span class="flex h-[72px] items-end gap-0.5">
              <span v-for="(d, i) in [24, 32, 18, 34, 27, 13, 9, 23, 34, 28, 13, 30, 16, 11, 25, 34, 20, 48, 31]" :key="i" class="agu-skelbar flex-1" :style="{ height: `${d * 1.4}px` }" />
              <span v-for="i in 11" :key="`f${i}`" class="agu-skelbar flex-1" style="height: 3px" />
            </span>
            <Skeleton :width="144" :height="8" />
          </section>
          <section class="grid gap-2">
            <h3 class="agu-label">
              {{ L.costMost }}
            </h3>
            <div class="agu-card -mx-2 px-3 py-0.5">
              <div v-for="i in 4" :key="i" class="agu-li flex h-[52px] items-center gap-2.5">
                <span class="grid flex-1 gap-2"><Skeleton :width="124 - (i * 13) % 40" :height="9" /><Skeleton :width="36" :height="7" /></span>
                <Skeleton :width="48" :height="9" />
              </div>
            </div>
          </section>
        </div>
        <EmptyState v-else-if="!current" bare tall class="flex-1" title="Nothing open" text="Pick a project or a model to see its month day by day." />
        <div v-else class="flex flex-col gap-[22px] px-1 pt-1 pb-4 text-[13px]" :aria-label="current.name">
          <div class="flex items-center gap-2.5">
            <span class="agu-mark" :style="{ background: tone(current.tone) }" aria-hidden="true" />
            <h2 class="m-0 truncate text-[15px]/[22px] font-medium text-(--as-ink)" dir="auto" :title="current.name">{{ current.name }}</h2>
          </div>
          <div class="-mt-3.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <RollNumber class="text-[22px]/7 font-medium text-(--as-ink)" :value="fmt(current.amount)" />
            <span class="text-(--as-faint)">{{ currentShare }}% of {{ L.month }}</span>
            <span v-if="change(current.amount, current.last)" class="agu-change w-full text-xs" :data-up="change(current.amount, current.last)!.up || undefined">
              {{ change(current.amount, current.last)!.text }} {{ L.vsLast }}
            </span>
          </div>

          <section v-if="current.days?.length" class="grid gap-2" :aria-label="L.dayByDay">
            <h3 class="agu-label">
              {{ L.dayByDay }}
            </h3>
            <div class="flex h-[72px] items-end gap-0.5" aria-hidden="true">
              <span v-for="i in daysInMonth" :key="i" class="flex h-full flex-1 items-end">
                <span
                  v-if="i <= current.days.length"
                  class="agu-dbar w-full"
                  :style="{ height: `max(2px, ${((current.days[i - 1] ?? 0) / barMax) * 100}%)`, background: tone(current.tone) }"
                  :title="`${dayName(i)} · ${fmt(current.days[i - 1] ?? 0)}`"
                />
                <span v-else class="agu-fbar w-full" />
              </span>
            </div>
            <p class="m-0 text-xs text-(--as-muted) tabular-nums">
              {{ dayName(1) }} – {{ dayName(current.days.length) }} · {{ fmt(current.amount) }}
            </p>
          </section>

          <section v-if="current.tasks?.length" class="grid gap-2" :aria-label="L.costMost">
            <h3 class="agu-label">
              {{ L.costMost }}
            </h3>
            <ul class="agu-card -mx-2 m-0 list-none px-3 py-0.5">
              <li v-for="t in current.tasks" :key="t.title" class="agu-li flex items-center gap-2.5 py-2">
                <span class="grid min-w-0 flex-1">
                  <span class="truncate text-[13px]/5 text-(--as-ink)" dir="auto" :title="t.title">{{ t.title }}</span>
                  <span class="text-xs/4 text-(--as-muted)">{{ t.runs }} {{ t.runs === 1 ? 'run' : 'runs' }}</span>
                </span>
                <span class="text-(--as-ink) tabular-nums">{{ fmt(t.cost) }}</span>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </template>
  </AppShell>
</template>

<style>
.agu, .agu-vars {
  --agu-ease: cubic-bezier(0.23, 1, 0.32, 1);
  --agu-line: #0190fe;
  --agu-flash: #0176d0;
  --agu-c-orange: #f28a2e;
  --agu-c-purple: #a651f0;
  --agu-c-teal: #13b3a0;
  --agu-c-blue: #0190fe;
  --agu-c-yellow: #e8b000;
  --agu-c-gray: rgba(0, 0, 0, 0.28);
  --agu-warn: #b25e00;
  --agu-warn-bg: rgba(255, 156, 0, 0.14);
}
:where(.dark, [data-theme="dark"]) :is(.agu, .agu-vars) {
  --agu-line: #4fb0fe;
  --agu-flash: #6fbefe;
  --agu-c-orange: #f2a15c;
  --agu-c-purple: #b98af0;
  --agu-c-teal: #4fc3b4;
  --agu-c-blue: #4fb0fe;
  --agu-c-yellow: #e6c24d;
  --agu-c-gray: rgba(255, 255, 255, 0.32);
  --agu-warn: #ffb35c;
  --agu-warn-bg: rgba(251, 106, 0, 0.15);
}
.agu-head { box-shadow: inset 0 -0.5px 0 0 var(--as-line); }
.agu-label { margin: 0; font-size: 12px; line-height: 16px; font-weight: 500; color: var(--as-muted); }
.agu-card { border-radius: 10px; background: var(--as-card); box-shadow: var(--as-shadow-card); }
.agu-empty { border-radius: 10px; }
.agu-chip {
  display: inline-flex;
  gap: 5px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 12px;
  line-height: 20px;
  color: var(--agu-flash);
  background: color-mix(in srgb, var(--agu-line) 12%, var(--as-card));
  animation: agu-flash 2600ms var(--agu-ease) both;
}
.agu-chart { outline: none; }
.agu-chart:focus-visible { outline: 2px solid var(--as-focus); outline-offset: 2px; }
.agu-base { stroke: var(--as-line); }
.agu-budget line { stroke: var(--as-faint); stroke-dasharray: 3 3; }
.agu-budget text, .agu-tick { fill: var(--as-faint); font-size: 11px; }
.agu-area { fill: url(#agu-fill); animation: agu-fade 900ms var(--agu-ease) 300ms both; }
.agu-curve { fill: none; stroke: var(--agu-line); stroke-width: 2; stroke-linejoin: round; stroke-dasharray: 1; animation: agu-draw 1100ms var(--agu-ease) both; }
.agu-forecast { fill: none; stroke: var(--agu-line); stroke-width: 1.5; stroke-dasharray: 4 4; opacity: 0.4; animation: agu-fade 600ms ease 900ms both; }
.agu-today { fill: var(--agu-line); stroke: var(--as-card); stroke-width: 2; }
.agu-now { transition: cy 420ms var(--agu-ease); }
.agu-pulse { fill: var(--agu-line); opacity: 0; transform-box: fill-box; transform-origin: center; animation: agu-pulse 2.2s ease-out 1.1s infinite; }
.agu-cursor { stroke: var(--as-line-strong); }
.agu-read {
  position: absolute;
  top: -4px;
  width: 200px;
  text-align: center;
  font-size: 12px;
  color: var(--as-ink);
  pointer-events: none;
}
.agu-stats { box-shadow: inset 0 0.5px 0 0 var(--as-line); }
.agu-stats > div + div { box-shadow: inset 0.5px 0 0 0 var(--as-line); }
.agu-seg { background: var(--as-chip); }
.agu-seg__on, .agu-seg__fill { background: var(--as-card); box-shadow: var(--as-shadow-card); }
.agu-seg__fill {
  position: absolute;
  top: 2px;
  left: 0;
  height: 24px;
  border-radius: 6px;
  transition: transform 380ms cubic-bezier(0.32, 0.72, 0, 1), width 380ms cubic-bezier(0.32, 0.72, 0, 1);
}
.agu-seg button:focus-visible, .agu-group:focus-visible, .agu-btn:focus-visible {
  outline: 2px solid var(--as-focus);
  outline-offset: -2px;
}
.agu-sep { box-shadow: 0 -0.5px 0 0 var(--as-line); }
.agu-group:hover { background: var(--as-hover); }
.agu-group[aria-current] { background: var(--as-select); }
.agu-mark { width: 8px; height: 8px; flex-shrink: 0; border-radius: 2px; }
.agu-bar { height: 6px; border-radius: 3px; overflow: hidden; background: var(--as-chip-hover); }
.agu-bar > span { display: block; height: 100%; border-radius: 3px; transform-origin: left; animation: agu-grow 700ms var(--agu-ease) both; transition: width 640ms var(--agu-ease); }
.agu-change { color: var(--as-muted); }
.agu-change[data-up] { color: var(--agu-warn); }
.agu-note + .agu-note { box-shadow: inset 0 0.5px 0 0 var(--as-line); }
.agu-note__icon {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  border-radius: 7px;
  color: var(--as-muted);
  background: var(--as-select);
}
.agu-note__icon[data-kind="spike"] { color: var(--agu-warn); background: var(--agu-warn-bg); }
.agu-badge {
  border-radius: 4px;
  padding: 0 6px;
  font-size: 11px;
  line-height: 18px;
  font-weight: 500;
  color: var(--as-muted);
  background: var(--as-chip);
}
.agu-badge:is([data-kind="spike"], [data-kind="jump"]) { color: var(--agu-warn); background: var(--agu-warn-bg); }
.agu-btn {
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  color: var(--as-ink);
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.agu-btn:hover { background: var(--as-chip-hover); }
.agu-dbar { border-radius: 2px; opacity: 0.75; transition: opacity 140ms, height 420ms var(--agu-ease); }
.agu-fbar { height: 3px; border-radius: 2px; background: var(--as-chip-hover); }
.agu-skelbar { border-radius: 2px; background: var(--as-chip-hover); }
.agu-li + .agu-li { box-shadow: inset 0 0.5px 0 0 var(--as-line); }

@keyframes agu-draw { from { stroke-dashoffset: 1; } }
@keyframes agu-fade { from { opacity: 0; } }
@keyframes agu-grow { from { transform: scaleX(0); } }
@keyframes agu-pulse { from { transform: none; opacity: 0.4; } 70%, to { transform: scale(3.2); opacity: 0; } }
@keyframes agu-flash { from { transform: translateY(4px); opacity: 0; } 12%, 82% { transform: none; opacity: 1; } to { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .agu-area, .agu-curve, .agu-forecast, .agu-pulse, .agu-bar > span, .agu-chip { animation: none; }
  .agu-now, .agu-dbar, .agu-bar > span, .agu-seg__fill { transition: none; }
}
.as-root[data-narrow] .agu-head { padding-left: 46px; }
@container (max-width: 620px) {
  .agu-body { gap: 24px; padding: 16px 16px 40px; }
  .agu-stats { grid-template-columns: repeat(2, 1fr); }
  .agu-stats > div:nth-child(3) { box-shadow: inset 0 0.5px 0 0 var(--as-line); }
  .agu-stats > div:nth-child(4) { box-shadow: inset 0.5px 0.5px 0 0 var(--as-line); }
  .agu-group > span:nth-child(2) { width: auto; flex: 1; }
  .agu-group > .agu-bar, .agu-group > span:nth-child(5) { display: none; }
  .agu-note { flex-wrap: wrap; }
}
@media (pointer: coarse) {
  .agu-btn { height: 36px; }
}
</style>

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
const TONES = ['orange', 'purple', 'teal', 'blue', 'gray']
const CHART_H = 136
const BASE_Y = 114
const TOP_Y = 32
const BEFORE = 4 * 3_600_000
const AFTER = 8 * 3_600_000
const PROMPT_LINES = 6
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import { useWorkArea } from '../app-shell/shell'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Button from '../../buttons/button/Button.vue'
import {
  DEFAULT_LABELS, HOUR, MIN, clock, dateTime, euro, sampleSchedules, until, when,
  type AgentSchedule, type RunOutcome, type ScheduleLabels,
} from './schedules'

const props = withDefaults(defineProps<{
  /** Every schedule; pass a stable array. Left out, a sample timed against now is used */
  schedules?: AgentSchedule[]
  /** The schedule open on the right at the start */
  defaultSelected?: string | null
  labels?: Partial<ScheduleLabels>
  loading?: boolean
  empty?: boolean
}>(), { defaultSelected: 'scan' })

const emit = defineEmits<{
  pause: [id: string, paused: boolean]
  runNow: [id: string]
  skip: [id: string, at: number, skipped: boolean]
  select: [id: string]
  navigate: [label: string]
}>()

const L = computed(() => ({ ...DEFAULT_LABELS, ...props.labels }))

// Times depend on the client's clock and time zone, so the sample is made once mounted
const now = ref(Date.now())
const mounted = ref(false)
const sample = ref<AgentSchedule[]>([])
const pausedHere = ref<Record<string, boolean>>({})
const extraRuns = ref<Record<string, number[]>>({})
const skipped = ref(new Set<string>())

const list = computed<AgentSchedule[]>(() => (props.empty ? [] : (props.schedules ?? sample.value)).map(s => ({
  ...s,
  paused: pausedHere.value[s.id] ?? s.paused,
  runs: extraRuns.value[s.id] ? [...s.runs, ...extraRuns.value[s.id]!].sort((a, b) => a - b) : s.runs,
})))
const waiting = computed(() => props.loading || (!mounted.value && !props.schedules && !props.empty))

const durOf = (s: AgentSchedule) => s.duration ?? 3 * MIN
const isSkipped = (id: string, at: number) => skipped.value.has(`${id}:${at}`)
const runningOf = (s: AgentSchedule) => s.runs.find(r => r <= now.value && now.value < r + durOf(s) && !isSkipped(s.id, r))
const upcoming = (s: AgentSchedule) => (s.paused ? [] : s.runs.filter(r => r > now.value))
const nextOf = (s: AgentSchedule) => upcoming(s).find(r => !isSkipped(s.id, r))
const progress = (s: AgentSchedule, r: number) => Math.min(1, Math.max(0, (now.value - r) / durOf(s)))
// Rows follow the next run; paused and finished schedules go last
const sorted = computed(() => [...list.value].sort((a, b) => (nextOf(a) ?? Infinity) - (nextOf(b) ?? Infinity)))
const activeCount = computed(() => list.value.filter(s => !s.paused).length)

function tone(t?: string) {
  if (!t) return 'var(--ags-c-gray)'
  return TONES.includes(t) ? `var(--ags-c-${t})` : t
}
const outcomeName = (o: RunOutcome) => ({ done: L.value.done, needs: L.value.needs, failed: L.value.failed })[o]

/* ---------- Selection and the work area ---------- */

const selected = ref<string | null>(props.defaultSelected)
const current = computed(() => (waiting.value ? undefined : list.value.find(s => s.id === selected.value)))
const scheduleTab = { id: 'schedule', title: L.value.schedules, icon: 'i-hugeicons-repeat' }
const wa = useWorkArea({ tabs: [scheduleTab], newTab: false }, true)
function syncTab() {
  const title = current.value?.name ?? L.value.schedules
  scheduleTab.title = title
  wa.tabs.value = wa.tabs.value.map(t => (t.id === 'schedule' ? { ...t, title } : t))
}
watch(current, syncTab, { immediate: true })
function select(id: string) {
  selected.value = id
  syncTab()
  wa.show('schedule')
  emit('select', id)
}

/* ---------- Actions ---------- */

const announce = ref('')
function setPaused(s: AgentSchedule, paused: boolean) {
  pausedHere.value = { ...pausedHere.value, [s.id]: paused }
  announce.value = `${s.name}: ${paused ? L.value.paused : L.value.resume}`
  emit('pause', s.id, paused)
}
function runNow(s: AgentSchedule) {
  if (runningOf(s)) return
  now.value = Date.now()
  extraRuns.value = { ...extraRuns.value, [s.id]: [...(extraRuns.value[s.id] ?? []), now.value] }
  announce.value = `${L.value.runningNow}: ${s.name}`
  emit('runNow', s.id)
}
function toggleSkip(s: AgentSchedule, at: number) {
  const key = `${s.id}:${at}`
  const next = new Set(skipped.value)
  const skip = !next.has(key)
  if (skip) next.add(key)
  else next.delete(key)
  skipped.value = next
  emit('skip', s.id, at, skip)
}

/* ---------- The line around now ---------- */

const chartEl = useTemplateRef<HTMLElement>('chartEl')
const width = ref(680)
const start = computed(() => now.value - BEFORE)
const x = (t: number) => ((t - start.value) / (BEFORE + AFTER)) * width.value

// Deterministic: the line only depends on time, so it doesn't jitter as the clock ticks
function activity(t: number) {
  const m = t / MIN
  let v = 0.1 + 0.035 * Math.sin(m / 23) + 0.025 * Math.sin(m / 7.3)
  for (const s of list.value) {
    if (s.paused && !runningOf(s)) continue
    const d = durOf(s)
    for (const r of s.runs) {
      if (r > t || isSkipped(s.id, r)) continue
      if (d < MIN) {
        // A short run only lifts the live head while it runs, and leaves no trace after
        if (t === now.value && t < r + d) {
          const k = (t - r) / d
          v += 0.8 * smooth(Math.min(1, k / 0.15)) * smooth(Math.min(1, (1 - k) / 0.12))
        }
        continue
      }
      const peak = r + d + 12 * MIN
      const amp = 0.42 + (r / MIN % 7) * 0.03
      if (t <= peak) {
        const k = (t - r) / (peak - r)
        v += amp * k * k * (3 - 2 * k)
      }
      else {
        v += amp * Math.exp(-(((t - peak) / (20 * MIN)) ** 2))
      }
    }
  }
  return v
}
const smooth = (k: number) => k * k * (3 - 2 * k)
const yOf = (v: number) => Math.max(TOP_Y + 8, Math.min(BASE_Y - 2, BASE_Y - 8 - v * 44))

const linePts = computed(() => {
  const pts: [number, number][] = []
  const step = 2 * MIN
  for (let t = Math.ceil(start.value / step) * step; t < now.value; t += step) pts.push([x(t), yOf(activity(t))])
  pts.push([x(now.value), yOf(activity(now.value))])
  return pts
})
const linePath = computed(() => linePts.value.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join(''))
const areaPath = computed(() => {
  const p = linePts.value
  if (!p.length) return ''
  return `${linePath.value}L${p.at(-1)![0].toFixed(1)},${BASE_Y}L${p[0]![0].toFixed(1)},${BASE_Y}Z`
})
const head = computed<[number, number]>(() => linePts.value.at(-1) ?? [0, BASE_Y])
const actions = computed(() => Math.max(1, Math.round(1 + activity(now.value) * 6)))

const ticks = computed(() => {
  const out: { x: number, label: string }[] = []
  const first = new Date(start.value)
  first.setMinutes(0, 0, 0)
  for (let t = first.getTime(); t <= start.value + BEFORE + AFTER; t += HOUR) {
    if (new Date(t).getHours() % (width.value < 440 ? 4 : 2) || t < start.value) continue
    const px = x(t)
    if (px >= 0 && px <= width.value) out.push({ x: px, label: clock(t) })
  }
  return out
})

interface Marker { key: string, s: AgentSchedule, at: number, x: number, state: 'ran' | 'running' | 'next', p: number }
const markers = computed<Marker[]>(() => {
  const out: Marker[] = []
  for (const s of list.value) {
    for (const r of s.runs) {
      if (r < start.value || r > start.value + BEFORE + AFTER || isSkipped(s.id, r)) continue
      const running = r <= now.value && now.value < r + durOf(s)
      if (s.paused && r > now.value) continue
      out.push({ key: `${s.id}:${r}`, s, at: r, x: x(r), state: running ? 'running' : r <= now.value ? 'ran' : 'next', p: progress(s, r) })
    }
  }
  return out.sort((a, b) => a.at - b.at)
})
const running = computed(() => markers.value.find(m => m.state === 'running'))
const nextStart = computed(() => Math.min(...list.value.flatMap(s => s.runs.filter(r => r > now.value))))
const nextUp = computed(() => {
  let best: { s: AgentSchedule, at: number } | undefined
  for (const s of list.value) {
    const n = nextOf(s)
    if (n && (!best || n < best.at)) best = { s, at: n }
  }
  return best
})
function markLabel(m: Marker) {
  const state = m.state === 'running' ? `${L.value.runningNow}, ${Math.round(m.p * 100)}%` : m.state === 'next' ? until(m.at - now.value) : outcomeName(m.s.history?.find(h => Math.abs(h.at - m.at) < 60 * MIN)?.outcome ?? 'done')
  return `${m.s.name}, ${clock(m.at)}, ${state}`
}

/* ---------- Keyboard ---------- */

const root = useTemplateRef<HTMLElement>('root')
function onRootKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement
  if (['INPUT', 'TEXTAREA'].includes(t.tagName) || t.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return
  const k = e.key.toLowerCase()
  const down = k === 'j' || e.key === 'ArrowDown'
  const up = k === 'k' || e.key === 'ArrowUp'
  if (!down && !up) return
  const all = [...(root.value?.querySelectorAll<HTMLElement>('.ags-main') ?? [])]
  if (!all.length) return
  e.preventDefault()
  const at = all.indexOf(document.activeElement as HTMLElement)
  const i = at < 0 ? Math.max(0, all.findIndex(el => el.dataset.id === selected.value)) : Math.min(all.length - 1, Math.max(0, at + (down ? 1 : -1)))
  all[i]?.focus()
}
function openFromMark(m: Marker) {
  select(m.s.id)
  nextTick(() => root.value?.querySelector<HTMLElement>(`.ags-main[data-id="${m.s.id}"]`)?.scrollIntoView({ block: 'nearest' }))
}

function rowLabel(s: AgentSchedule) {
  const n = nextOf(s)
  const last = s.history?.[0]
  return [s.name, s.cadence, s.paused ? L.value.paused : n ? `next ${when(n, now.value)}` : '', last && `last run ${outcomeName(last.outcome)}`].filter(Boolean).join(', ')
}

const promptOpen = ref(false)
watch(selected, () => (promptOpen.value = false))
const longPrompt = computed(() => (current.value?.prompt?.length ?? 0) > PROMPT_LINES * 44)

let clockTimer: ReturnType<typeof setInterval> | undefined
let ro: ResizeObserver | undefined
onMounted(() => {
  now.value = Date.now()
  sample.value = sampleSchedules(now.value)
  mounted.value = true
  clockTimer = setInterval(() => {
    const t = Date.now()
    if (running.value || t - now.value >= 1000 || t >= nextStart.value) now.value = t
  }, 100)
  ro = new ResizeObserver(([e]) => { if (e) width.value = Math.max(240, e.contentRect.width) })
  watch(chartEl, (el, old) => {
    if (old) ro?.unobserve(old)
    if (el) ro?.observe(el)
  }, { immediate: true })
})
onBeforeUnmount(() => {
  clearInterval(clockTimer)
  ro?.disconnect()
})
</script>

<template>
  <AppShell
    active="Schedules"
    :nav="NAV"
    :groups="GROUPS"
    :side-cards="false"
    :work-area="wa"
    panel-title="Schedule"
    :panel-width="{ default: 380, min: 300, max: 520 }"
    @navigate="emit('navigate', $event)"
  >
    <div ref="root" class="ags @container flex h-full min-h-0 flex-col" @keydown="onRootKey">
      <header class="ags-head flex h-12 shrink-0 items-center gap-2.5 pr-3 pl-5">
        <h1 class="m-0 text-[13px]/5 font-medium text-(--as-ink)">
          {{ L.schedules }}
        </h1>
        <span v-if="!waiting" class="text-(--as-faint) tabular-nums">{{ activeCount }} / {{ list.length }}</span>
      </header>
      <p class="sr-only" role="status" aria-live="polite">
        {{ announce }}
      </p>

      <div class="min-h-0 flex-1 overflow-auto">
        <div class="ags-page mx-auto grid max-w-[760px] grid-cols-[minmax(0,1fr)] gap-7 px-6 pt-6 pb-12">
          <!-- Loading -->
          <template v-if="waiting">
            <section class="grid gap-2" aria-busy="true">
              <h2 class="ags-label">
                {{ L.aroundNow }}
              </h2>
              <div class="ags-card grid grid-cols-[minmax(0,1fr)] gap-2.5 px-4 py-3.5">
                <div class="flex h-[19px] items-center justify-between text-xs text-(--as-muted)">
                  {{ L.activity }}<Skeleton :width="88" :height="8" />
                </div>
                <Skeleton width="100%" :height="104" :radius="6" class="mt-2.5" />
                <Skeleton :width="220" :height="10" class="mt-[26px] mb-1.5" />
              </div>
            </section>
            <section class="grid gap-2">
              <h2 class="ags-label">
                {{ L.schedules }}
              </h2>
              <div v-for="i in 7" :key="i" class="flex h-[42px] items-center gap-3 pr-0 pl-0.5">
                <Skeleton :width="8" :height="8" :radius="2" />
                <Skeleton :width="90 + (i * 23) % 50" :height="10" />
                <Skeleton :width="110 + (i * 37) % 60" :height="10" />
                <span class="flex-1" />
                <Skeleton :width="100 + (i * 13) % 30" :height="10" />
                <Skeleton :width="40" :height="18" :radius="4" class="ml-12" />
                <Skeleton :width="32" :height="8" class="ml-8" />
                <Skeleton :width="30" :height="18" :radius="9" />
              </div>
            </section>
          </template>

          <!-- Nothing at all -->
          <EmptyState v-else-if="!list.length" :title="'No schedules yet'" text="Ask your agent in the Thread to do something every day, week or month – it shows up here." icon="i-hugeicons-calendar-03" class="ags-empty">
            <template #action>
              <Button size="sm" variant="secondary" icon="i-hugeicons-bubble-chat" @click="emit('navigate', 'Thread')">
                Ask in Thread
              </Button>
            </template>
          </EmptyState>

          <template v-else>
            <section class="grid gap-2" aria-labelledby="ags-now-h">
              <h2 id="ags-now-h" class="ags-label">
                {{ L.aroundNow }}
              </h2>
              <div class="ags-card grid grid-cols-[minmax(0,1fr)] gap-2.5 px-4 py-3.5">
                <div class="flex items-baseline justify-between gap-3 text-xs/[19px] text-(--as-muted)">
                  <span>{{ L.activity }}</span>
                  <span class="tabular-nums"><b class="font-medium text-(--as-ink)">{{ actions }}</b> {{ L.actions }}</span>
                </div>
                <div ref="chartEl" class="relative" :style="{ height: `${CHART_H}px` }">
                  <svg :width="width" :height="CHART_H" :viewBox="`0 0 ${width} ${CHART_H}`" aria-hidden="true" class="block overflow-visible">
                    <defs>
                      <linearGradient id="ags-fade" x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0" stop-color="var(--ags-blue)" stop-opacity="0.16" />
                        <stop offset="1" stop-color="var(--ags-blue)" stop-opacity="0" />
                      </linearGradient>
                    </defs>
                    <line v-for="gy in [88, 62, 36]" :key="gy" class="ags-grid" x1="0" :x2="width" :y1="gy" :y2="gy" />
                    <line class="ags-base" x1="0" :x2="width" :y1="BASE_Y" :y2="BASE_Y" />
                    <g v-for="m in markers" :key="m.key" class="ags-marker" :data-state="m.state" :style="{ '--ags-tone': tone(m.s.tone) }">
                      <line :x1="m.x" :x2="m.x" :y1="TOP_Y" :y2="BASE_Y" />
                      <rect v-if="m.state !== 'next'" :x="m.x - 2.5" :y="TOP_Y - 2.5" width="5" height="5" rx="1" />
                      <circle v-else :cx="m.x" :cy="TOP_Y" r="3" />
                    </g>
                    <path class="ags-area" :d="areaPath" />
                    <path class="ags-line" :d="linePath" :data-running="running ? '' : undefined" />
                    <circle class="ags-glow" :cx="head[0]" :cy="head[1]" r="9" />
                    <circle class="ags-headdot" :cx="head[0]" :cy="head[1]" r="3.5" />
                    <text v-for="t in ticks" :key="t.label" class="ags-tick" :x="t.x" y="132" text-anchor="middle">{{ t.label }}</text>
                  </svg>
                  <button
                    v-for="m in markers"
                    :key="m.key"
                    type="button"
                    class="ags-mark"
                    :style="{ left: `${m.x}px`, top: `${TOP_Y}px` }"
                    :aria-label="markLabel(m)"
                    :title="`${m.s.name} · ${clock(m.at)}`"
                    @click="openFromMark(m)"
                  />
                  <span v-if="running" class="ags-chip" :data-flip="head[0] > width - 240 || undefined" :style="{ left: `${head[0]}px`, top: `${head[1] - 46}px` }" aria-hidden="true">
                    <span class="ags-live" /><span class="truncate font-medium">{{ running.s.name }}</span><span class="text-(--as-faint) tabular-nums">{{ Math.round(running.p * 100) }}%</span>
                  </span>
                </div>
                <p class="m-0 flex min-w-0 items-center gap-1.5 text-[13px]/5" role="status">
                  <template v-if="running">
                    <span class="ags-live" aria-hidden="true" />
                    <b class="shrink-0 font-medium text-(--as-ink)">{{ L.runningNow }}:</b>
                    <span class="truncate">{{ running.s.name }}</span>
                    <span class="shrink-0 text-(--as-faint) tabular-nums">· {{ Math.round(running.p * 100) }}%</span>
                  </template>
                  <template v-else-if="nextUp">
                    <b class="shrink-0 font-medium text-(--as-ink)">{{ L.next }}:</b>
                    <span class="truncate">{{ nextUp.s.name }}</span>
                    <span class="shrink-0 text-(--as-faint) tabular-nums">· {{ clock(nextUp.at) }}, {{ until(nextUp.at - now) }}</span>
                  </template>
                </p>
              </div>
            </section>

            <section class="grid gap-2" aria-labelledby="ags-list-h">
              <h2 id="ags-list-h" class="ags-label">
                {{ L.schedules }}
              </h2>
              <ul class="-mx-2.5 m-0 grid list-none gap-0.5 p-0">
                <li
                  v-for="s in sorted"
                  :key="s.id"
                  class="ags-row flex h-[42px] items-center gap-2 rounded-[10px] pr-2.5"
                  :data-selected="selected === s.id || undefined"
                  :data-paused="s.paused || undefined"
                >
                  <button
                    type="button"
                    class="ags-main flex h-[42px] min-w-0 flex-1 items-center gap-3 rounded-[10px] pl-3 text-left"
                    :data-id="s.id"
                    :aria-current="selected === s.id || undefined"
                    :aria-label="rowLabel(s)"
                    aria-keyshortcuts="J K"
                    @click="select(s.id)"
                  >
                    <span class="ags-dot" :data-paused="s.paused || undefined" :style="{ '--ags-tone': tone(s.tone) }" aria-hidden="true" />
                    <span class="flex min-w-0 flex-1 items-baseline gap-2.5 text-[13px]/5">
                      <span class="ags-name truncate font-medium" dir="auto" :title="s.name">{{ s.name }}</span>
                      <span class="ags-cadence truncate text-(--as-muted)" dir="auto" :title="s.cadence">{{ s.cadence }}</span>
                    </span>
                    <span class="ags-next flex w-[190px] shrink-0 items-baseline justify-end gap-1.5 text-[13px]/5 text-(--as-ink) tabular-nums">
                      <span v-if="s.paused" class="text-(--as-faint)">{{ L.paused }}</span>
                      <template v-else-if="nextOf(s)">
                        <span>{{ when(nextOf(s)!, now) }}</span><span class="ags-until text-xs text-(--as-faint)">{{ until(nextOf(s)! - now) }}</span>
                      </template>
                    </span>
                    <span class="ags-last flex w-[78px] shrink-0 justify-end">
                      <span v-if="s.history?.[0]" class="ags-badge" :data-outcome="s.history[0].outcome">{{ outcomeName(s.history[0].outcome) }}</span>
                    </span>
                    <span class="ags-cost w-[60px] shrink-0 text-right text-xs text-(--as-muted) tabular-nums" :title="s.cost != null ? `€${s.cost.toFixed(2)}` : undefined">{{ s.cost != null ? euro(s.cost) : '' }}</span>
                  </button>
                  <button
                    type="button"
                    role="switch"
                    class="ags-switch"
                    :aria-checked="!s.paused"
                    :aria-label="`${s.name}: ${s.paused ? L.resume : L.pause}`"
                    @click="setPaused(s, !s.paused)"
                  >
                    <span class="ags-switch__knob" />
                  </button>
                </li>
              </ul>
            </section>
          </template>
        </div>
      </div>
    </div>

    <template #tab-schedule>
      <div class="ags-vars contents">
        <div v-if="waiting" class="grid gap-[22px] p-1" aria-busy="true">
          <div class="flex gap-2.5">
            <Skeleton :width="8" :height="8" :radius="2" class="mt-[7px]" />
            <span class="grid gap-2"><Skeleton :width="136" :height="12" /><Skeleton :width="184" :height="8" /></span>
          </div>
          <span class="-mt-2 flex gap-2"><Skeleton :width="92" :height="28" :radius="6" /><Skeleton :width="72" :height="28" :radius="6" /></span>
          <section class="grid gap-2">
            <h3 class="ags-label">
              {{ L.whatItDoes }}
            </h3>
            <div class="ags-prompt grid gap-2 py-1 pl-2.5">
              <Skeleton width="100%" :height="9" /><Skeleton width="76%" :height="9" />
            </div>
          </section>
          <section class="grid gap-2">
            <h3 class="ags-label">
              {{ L.nextRuns }}
            </h3>
            <div class="ags-card -mx-2 grid px-3 py-0.5">
              <div v-for="i in 2" :key="i" class="ags-li flex h-10 items-center gap-2.5">
                <Skeleton :width="120 - i * 10" :height="9" /><Skeleton :width="56" :height="8" />
              </div>
            </div>
          </section>
          <section class="grid gap-2">
            <h3 class="ags-label">
              {{ L.lastRuns }}
            </h3>
            <div class="ags-card -mx-2 grid px-3 py-0.5">
              <div v-for="i in 3" :key="i" class="ags-li flex h-[52px] items-center gap-2.5">
                <span class="grid flex-1 gap-2"><Skeleton :width="`${70 - i * 6}%`" :height="9" /><Skeleton :width="112" :height="8" /></span>
                <Skeleton :width="40" :height="18" :radius="4" />
              </div>
            </div>
          </section>
        </div>
        <EmptyState v-else-if="!current" bare tall class="flex-1" title="Nothing open" text="Pick a schedule to see its next runs and how the last ones went." />
        <div v-else class="flex flex-col gap-[22px] px-1 pt-1 pb-4 text-[13px]" :aria-label="current.name">
          <div class="flex items-start gap-2.5">
            <span class="ags-dot mt-[7px]" :data-paused="current.paused || undefined" :style="{ '--ags-tone': tone(current.tone) }" aria-hidden="true" />
            <span class="grid min-w-0 gap-0.5">
              <h2 class="m-0 text-[15px]/[22px] font-medium text-(--as-ink)" dir="auto">{{ current.name }}</h2>
              <span class="flex min-w-0 items-center gap-[5px] text-xs/4 text-(--as-muted)" dir="auto">
                <UIcon name="i-hugeicons-repeat" class="size-3 shrink-0" />
                <span class="truncate">{{ [current.cadence, current.project].filter(Boolean).join(' · ') }}</span>
              </span>
            </span>
          </div>
          <div class="-mt-2 flex items-center gap-2">
            <button type="button" class="ags-btn ags-btn--dark" :disabled="!!runningOf(current)" @click="runNow(current)">
              <UIcon name="i-hugeicons-play" class="size-3.5" />{{ runningOf(current) ? L.runningNow : L.runNow }}
            </button>
            <button type="button" class="ags-btn" @click="setPaused(current, !current.paused)">
              <UIcon :name="current.paused ? 'i-hugeicons-play-circle' : 'i-hugeicons-pause'" class="size-3.5 text-(--as-muted)" />{{ current.paused ? L.resume : L.pause }}
            </button>
            <span v-if="current.cost != null" class="ml-auto text-xs text-(--as-faint) tabular-nums">{{ euro(current.cost) }} {{ L.perRun }}</span>
          </div>

          <section v-if="current.prompt" class="grid gap-2" :aria-label="L.whatItDoes">
            <h3 class="ags-label">
              {{ L.whatItDoes }}
            </h3>
            <blockquote class="ags-prompt m-0 pl-2.5 text-[13px]/5 text-(--as-text)" :class="!promptOpen && 'line-clamp-6'" dir="auto">
              {{ current.prompt }}
            </blockquote>
            <button v-if="longPrompt" type="button" class="justify-self-start text-xs text-(--as-muted) hover:text-(--as-ink)" @click="promptOpen = !promptOpen">
              {{ promptOpen ? 'Show less' : 'Show all' }}
            </button>
          </section>

          <section class="grid gap-2" :aria-label="L.nextRuns">
            <h3 class="ags-label">
              {{ L.nextRuns }}
            </h3>
            <p v-if="current.paused" class="m-0 text-(--as-muted)">
              {{ L.paused }} – nothing runs until you resume it.
            </p>
            <ul v-else-if="upcoming(current).length" class="ags-card -mx-2 m-0 list-none px-3 py-0.5">
              <li v-for="r in upcoming(current).slice(0, 5)" :key="r" class="ags-li flex h-10 items-center gap-2.5" :data-skipped="isSkipped(current.id, r) || undefined">
                <span class="ags-when text-(--as-ink) tabular-nums">{{ when(r, now) }}</span>
                <span class="min-w-0 flex-1 truncate text-xs text-(--as-faint) tabular-nums">{{ isSkipped(current.id, r) ? 'Skipped' : until(r - now) }}</span>
                <button type="button" class="ags-link" :aria-label="`${isSkipped(current.id, r) ? L.restore : L.skip}: ${when(r, now)}`" @click="toggleSkip(current, r)">
                  {{ isSkipped(current.id, r) ? L.restore : L.skip }}
                </button>
              </li>
            </ul>
            <p v-else class="m-0 text-(--as-muted)">
              Nothing planned.
            </p>
          </section>

          <section v-if="current.history?.length" class="grid gap-2" :aria-label="L.lastRuns">
            <h3 class="ags-label">
              {{ L.lastRuns }}
            </h3>
            <ul class="ags-card -mx-2 m-0 list-none px-3 py-0.5">
              <li v-for="h in current.history" :key="h.at" class="ags-li flex items-center gap-2.5 py-2">
                <span class="grid min-w-0 flex-1">
                  <span class="truncate text-[13px]/5 text-(--as-ink)" dir="auto" :title="h.summary">{{ h.summary }}</span>
                  <span class="text-xs/4 text-(--as-faint) tabular-nums">{{ dateTime(h.at) }}{{ h.cost != null ? ` · ${euro(h.cost)}` : '' }}</span>
                </span>
                <span class="ags-badge" :data-outcome="h.outcome">{{ outcomeName(h.outcome) }}</span>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </template>
  </AppShell>
</template>

<style>
.ags, .ags-vars {
  --ags-out: cubic-bezier(0.23, 1, 0.32, 1);
  --ags-blue: #0190fe;
  --ags-c-orange: #f28a2e;
  --ags-c-purple: #a651f0;
  --ags-c-teal: #13b3a0;
  --ags-c-blue: #0190fe;
  --ags-c-gray: rgba(0, 0, 0, 0.3);
  --ags-needs: #b25e00;
  --ags-needs-bg: rgba(255, 156, 0, 0.14);
  --ags-failed: #c4320a;
  --ags-failed-bg: #fde7e5;
  --ags-switch-off: #dadada;
}
:where(.dark, [data-theme="dark"]) :is(.ags, .ags-vars) {
  --ags-blue: #4fb0fe;
  --ags-c-orange: #f2a15c;
  --ags-c-purple: #b98af0;
  --ags-c-teal: #4fc3b4;
  --ags-c-blue: #4fb0fe;
  --ags-c-gray: rgba(255, 255, 255, 0.32);
  --ags-needs: #ffb35c;
  --ags-failed: #ff8a7a;
  --ags-failed-bg: #372021;
  --ags-switch-off: #3c3c3f;
}
.ags-head { box-shadow: inset 0 -0.5px 0 0 var(--as-line); }
.ags-label { margin: 0; font-size: 12px; line-height: 16px; font-weight: 500; color: var(--as-muted); }
.ags-card { border-radius: 10px; background: var(--as-card); box-shadow: var(--as-shadow-card); }
.ags-empty { border-radius: 10px; }
.ags-row { transition: background-color 140ms; }
.ags-row:hover { background: var(--as-hover); }
.ags-row[data-selected] { background: var(--as-select); }
.ags-row[data-paused] .ags-name { color: var(--as-text); }
.ags-row:not([data-paused]) .ags-name { color: var(--as-ink); }
.ags-main:focus-visible, .ags-switch:focus-visible, .ags-btn:focus-visible, .ags-link:focus-visible, .ags-mark:focus-visible {
  outline: 2px solid var(--as-focus);
  outline-offset: -2px;
}
.ags-dot { width: 8px; height: 8px; flex-shrink: 0; border-radius: 2px; background: var(--ags-tone); }
.ags-dot[data-paused] { background: transparent; box-shadow: inset 0 0 0 1.5px var(--ags-tone); }
.ags-badge {
  border-radius: 4px;
  padding: 0 6px;
  font-size: 11px;
  line-height: 18px;
  font-weight: 500;
  white-space: nowrap;
  color: var(--as-muted);
  background: var(--as-chip);
}
.ags-badge[data-outcome="needs"] { color: var(--ags-needs); background: var(--ags-needs-bg); }
.ags-badge[data-outcome="failed"] { color: var(--ags-failed); background: var(--ags-failed-bg); }
.ags-switch {
  position: relative;
  width: 30px;
  height: 18px;
  flex-shrink: 0;
  border-radius: 9px;
  background: var(--ags-switch-off);
  transition: background-color 200ms;
}
.ags-switch[aria-checked="true"] { background: var(--ags-blue); }
.ags-switch__knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
  transition: transform 240ms var(--ags-out);
}
.ags-switch[aria-checked="true"] .ags-switch__knob { transform: translateX(12px); }

/* The line */
.ags-grid { stroke: var(--as-line-soft); stroke-width: 1; }
.ags-base { stroke: var(--as-line); stroke-width: 1; }
.ags-tick { fill: var(--as-faint); font-size: 11px; }
.ags-area { fill: url(#ags-fade); }
.ags-line { fill: none; stroke: var(--ags-blue); stroke-width: 1.75; stroke-linejoin: round; stroke-linecap: round; }
.ags-headdot { fill: var(--ags-blue); stroke: var(--as-card); stroke-width: 1.5; }
.ags-glow { fill: var(--ags-blue); opacity: 0.18; transform-box: fill-box; transform-origin: center; animation: ags-breathe 2.2s ease-in-out infinite; }
.ags-marker line { stroke: var(--ags-tone); stroke-width: 1; opacity: 0.55; }
.ags-marker rect { fill: var(--ags-tone); }
.ags-marker[data-state="next"] line { stroke-dasharray: 2 3; opacity: 0.45; }
.ags-marker circle { fill: var(--as-card); stroke: var(--ags-tone); stroke-width: 1.5; }
.ags-marker[data-state="running"] line { opacity: 0.9; }
.ags-mark {
  position: absolute;
  width: 20px;
  height: 20px;
  margin: -10px 0 0 -10px;
  border-radius: 6px;
}
.ags-mark:hover { background: color-mix(in srgb, var(--as-ink) 6%, transparent); }
.ags-chip {
  position: absolute;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 220px;
  padding: 3px 9px 3px 8px;
  border-radius: 7px;
  white-space: nowrap;
  font-size: 12px;
  line-height: 18px;
  color: var(--as-ink);
  background: var(--as-card);
  box-shadow: 0 0 0 0.5px var(--as-line), 0 6px 16px -6px rgba(0, 0, 0, 0.2);
  transform: translateX(10px);
  pointer-events: none;
  animation: ags-chip-in 320ms var(--ags-out) both;
}
.ags-chip[data-flip] { transform: translateX(calc(-100% - 10px)); }
.ags-live { width: 7px; height: 7px; flex-shrink: 0; border-radius: 50%; background: var(--ags-blue); animation: ags-blink 1.2s ease-in-out infinite; }

/* Panel */
.ags-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px 0 8px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  color: var(--as-ink);
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.ags-btn { transition: box-shadow 140ms, background-color 140ms, filter 140ms, opacity 140ms; }
.ags-btn:hover { box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 2px 4px rgba(0, 0, 0, 0.06); }
.ags-btn:active:not(:disabled) { transform: scale(0.97); }
.ags-btn:disabled { opacity: 0.55; }
.ags-btn--dark, .ags-btn--dark:hover { color: var(--as-card); background: var(--as-ink); box-shadow: none; }
.ags-btn--dark:hover:not(:disabled) { filter: brightness(1.15); }
.ags-btn:disabled { cursor: default; }
.ags-prompt { box-shadow: inset 2px 0 0 0 var(--as-line); }
.ags-li + .ags-li { box-shadow: inset 0 0.5px 0 0 var(--as-line); }
.ags-li[data-skipped] .ags-when { color: var(--as-faint); text-decoration: line-through; }
.ags-link {
  display: flex;
  align-items: center;
  height: 26px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 12px;
  color: var(--as-muted);
  transition: background-color 140ms, color 140ms;
}
.ags-link:hover { background: var(--as-chip); color: var(--as-ink); }

@keyframes ags-breathe {
  0%, 100% { transform: scale(0.7); opacity: 0.25; }
  50% { transform: scale(1.25); opacity: 0.08; }
}
@keyframes ags-blink { 50% { opacity: 0.35; } }
@keyframes ags-chip-in { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .ags-glow, .ags-chip, .ags-live { animation: none; }
}
.as-root[data-narrow] .ags-head { padding-left: calc(14px + var(--as-lead, 0px)); padding-right: calc(12px + var(--as-trail, 0px)); }
@container (max-width: 640px) {
  .ags-page { padding: 16px 16px 40px; }
  .ags-last, .ags-cost { display: none; }
  .ags-next { width: auto; }
}
@container (max-width: 440px) {
  .ags-main { flex-wrap: wrap; height: auto; padding-block: 6px; row-gap: 0; }
  .ags-row { height: auto; }
  .ags-main > span:nth-child(2) { flex-direction: column; gap: 0; }
  .ags-main { padding-block: 8px; }
  .ags-cadence { font-size: 12px; line-height: 16px; }
  .ags-next { width: 100%; justify-content: flex-start; gap: 0; padding-left: 20px; font-size: 12px; line-height: 16px; }
  .ags-until { color: inherit; }
  .ags-until::before { content: "\00a0·\00a0"; }
  [aria-labelledby="ags-list-h"] { row-gap: 4px; }
}
@media (pointer: coarse) {
  .ags-switch { width: 40px; height: 24px; border-radius: 12px; }
  .ags-switch__knob { width: 20px; height: 20px; }
  .ags-switch[aria-checked="true"] .ags-switch__knob { transform: translateX(16px); }
  .ags-link, .ags-btn { height: 36px; }
}
</style>

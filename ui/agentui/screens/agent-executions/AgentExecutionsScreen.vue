<script lang="ts">
import type { ShellNavItem } from '../app-shell/shell'

const NAV: ShellNavItem[] = [
  { label: 'Overview', icon: 'i-hugeicons-dashboard-square-01' },
  { label: 'Agents', icon: 'i-hugeicons-user-multiple' },
  { label: 'Executions', icon: 'i-hugeicons-play-circle' },
  { label: 'Workflows', icon: 'i-hugeicons-flow-connection' },
  { label: 'Tools', icon: 'i-hugeicons-wrench-01' },
]
// The waterfall shows a minute, with now two thirds along
const SPAN = 60_000
const NOW_AT = 2 / 3
const TICK = 10_000
const ROW = 32
// Past this many runs only the rows in view are rendered
const VIRTUAL_FROM = 120
const SKELETON_ROWS = [[90, 0, 39], [140, 39, 92], [110, 78, 64], [100, 117, 43], [130, 155, 97], [80, 194, 73], [120, 233, 48], [96, 271, 102]] as const
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import AppShell from '../app-shell/AppShell.vue'
import { useWorkArea, type ShellUser, type WorkAreaTab } from '../app-shell/shell'
import AgentMark from '../../agents/handoff-swimlanes/AgentMark.vue'
import Button from '../../buttons/button/Button.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import { SAMPLE_AGENTS, SAMPLE_OFFSET, SAMPLE_SPEED, STATUS_LABEL, ago, clock, createSample, duration, tokens, usd, type AexAgent, type AexRun, type AexStepState } from './executions'

const props = withDefaults(defineProps<{
  /** The team of agents in the head */
  title?: string
  agents?: AexAgent[]
  /** Left out, a sample of five agents plays on while Live is on */
  runs?: AexRun[]
  /** Where the now line stands, epoch ms; the clock when left out */
  now?: number
  /** The run open in the work area at the start */
  defaultOpen?: string | null
  loading?: boolean
  empty?: boolean
  workspace?: string
  user?: ShellUser
  /** Label of the open sidebar item */
  active?: string
}>(), { title: 'Support Ops', defaultOpen: 'b1', active: 'Executions' })

const emit = defineEmits<{
  approve: [run: AexRun]
  reject: [run: AexRun]
  retry: [run: AexRun]
  runNow: []
  navigate: [label: string]
}>()

// --- Clock and sample
const ready = ref(false)
const live = ref(true)
const clockNow = ref(0)
let sample: ReturnType<typeof createSample> | undefined
const sampleRuns = ref<AexRun[]>([])
const isSample = computed(() => !props.runs)

// The clock steps this often; positions glide between steps over the same time
const TICK_MS = 250
let mountedAt = 0
// Only the sample runs on a sped-up clock; your own runs follow real time
const clockTime = () => (isSample.value ? mountedAt + (Date.now() - mountedAt) * SAMPLE_SPEED : Date.now())
function tick() {
  clockNow.value = clockTime()
  if (sample) sampleRuns.value = sample.runs(clockNow.value)
}
onMounted(() => {
  mountedAt = Date.now()
  sample = createSample(mountedAt - SAMPLE_OFFSET * 1000)
  tick()
  ready.value = true
})
const scroller = useTemplateRef<HTMLElement>('scroller')
useTicker(scroller, tick, { fps: 1000 / TICK_MS, active: () => ready.value && live.value })

const now = computed(() => props.now ?? clockNow.value)
const agents = computed(() => props.agents ?? SAMPLE_AGENTS)
const agentOf = (id: string) => agents.value.find(a => a.id === id)
const list = computed<AexRun[]>(() => {
  if (props.empty || props.loading) return []
  const src = props.runs ?? sampleRuns.value
  return src.map((r, i) => ({ r, i })).sort((a, b) => a.r.start - b.r.start || a.i - b.i).map(x => x.r)
})
const byId = computed(() => new Map(list.value.map(r => [r.id, r])))

// --- Open run in the work area
const openId = ref<string | null>(props.defaultOpen)
// Until the default run has started, the newest running run stands in for it
const current = computed(() => {
  if (!openId.value) return null
  const hit = byId.value.get(openId.value)
  if (openId.value !== props.defaultOpen) return hit ?? null
  if (hit && hit.status !== 'queued' && hit.status !== 'blocked') return hit
  return [...list.value].reverse().find(r => r.status === 'running' || r.status === 'waiting') ?? hit ?? null
})
const tab: WorkAreaTab = { id: 'run', title: 'Run', icon: 'i-hugeicons-play-circle' }
const wa = useWorkArea({ tabs: [tab], newTab: false })
const tabTitle = computed(() => (props.loading ? 'Loading' : current.value?.title ?? 'Run'))
watch(tabTitle, (t) => {
  tab.title = t
  for (const x of wa.tabs.value) if (x.id === 'run') x.title = t
}, { immediate: true })

function open(id: string) {
  openId.value = id
  wa.show('run')
}
function toggle(r: AexRun) {
  if (current.value?.id === r.id && wa.panelOpen.value) {
    openId.value = null
    wa.panelOpen.value = false
    return
  }
  open(r.id)
}

// --- Geometry: a minute of time on the track
const track = useTemplateRef<HTMLElement>('track')
const trackW = ref(484)
let ro: ResizeObserver | undefined
watch(track, (el) => {
  ro?.disconnect()
  if (!el) return
  ro = new ResizeObserver(() => (trackW.value = el.clientWidth || trackW.value))
  ro.observe(el)
}, { flush: 'post' })
onBeforeUnmount(() => ro?.disconnect())

const winStart = computed(() => now.value - SPAN * NOW_AT)
const px = (t: number) => ((t - winStart.value) / SPAN) * trackW.value
// Labels at least 64px apart: 10s steps on a wide track, 20s or more on a narrow one
const tickStep = computed(() => [1, 2, 3, 6].map(k => k * TICK).find(s => (s / SPAN) * trackW.value >= 64) ?? 6 * TICK)
const round = (v: number) => Math.round(v * 100) / 100
const origin = ref(0)
// After a jump (back in view, another `now`) the plane starts afresh instead of sliding there
watch(winStart, (v, was) => {
  if (!origin.value || Math.abs(v - was!) > TICK) origin.value = v
}, { immediate: true, flush: 'sync' })
const ticks = computed(() => {
  const out: { t: number, x: number }[] = []
  const step = tickStep.value
  for (let t = Math.ceil(winStart.value / step) * step; t <= winStart.value + SPAN; t += step) out.push({ t, x: round(((t - origin.value) / SPAN) * trackW.value) })
  return out
})
/** Ticks and grid lines keep their place on a plane; only the plane moves */
const plane = computed(() => ({ transform: `translateX(${round(-((winStart.value - origin.value) / SPAN) * trackW.value)}px)` }))

/**
 * Both ends of a bar move by transform only: the bar follows its start, and a slider around it, clipped to its
 * own right edge, follows its end. The window around those cuts off at the edges of the track.
 */
type Bar = {
  hidden: boolean
  /** Right edge of the slider; it is as wide as a bar that can still grow */
  edge: number
  /** The bar inside the slider */
  x: number
  width: number
  /** How far the fill is pulled back from the bar's end */
  fill?: number
  cutL: boolean
  /** The slider draws the right outline, as the bar runs on under it */
  cutR: boolean
  /** Where the sheen starts and how far it runs, in coarse steps so that it plays on */
  sheen: { x: number, w: number }
  label: string
  labelX: number
  pinned: boolean
}
const GONE = { hidden: true, edge: 0, x: 0, width: 0, cutL: false, cutR: false, sheen: { x: 0, w: 0 }, pinned: true }
const pct = (r: AexRun) => `${Math.min(99, Math.round(r.progress * 100))}%`
const textW = (s: string) => s.length * 6.6 + 8
function estEnd(r: AexRun) {
  if (r.end != null) return r.end
  // A run that waits on you stands still at now
  if (r.status === 'waiting') return Math.max(now.value, r.start + 400)
  const el = Math.max(0, now.value - r.start)
  return r.start + Math.max(el + 400, r.progress > 0.02 ? el / r.progress : el + 2000)
}
function bar(r: AexRun): Bar {
  const s = r.start
  const e = r.status === 'queued' || r.status === 'blocked' ? (r.end ?? s + 4000) : estEnd(r)
  const W = trackW.value
  let label: string
  switch (r.status) {
    case 'running': label = pct(r); break
    case 'waiting': label = 'needs you'; break
    case 'failed': label = 'failed'; break
    case 'canceled': label = 'canceled'; break
    case 'blocked': label = 'blocked'; break
    case 'queued': label = `in ${duration(Math.max(1000, s - now.value))}`; break
    default: label = duration(e - s)
  }
  const x0 = px(s)
  const x1 = px(e)
  // Wholly past the left edge: no bar, its time pinned there
  if (x1 < 0) {
    const t = r.status === 'done' ? `${ago(now.value - s)} · ${duration(e - s)}` : label
    return { ...GONE, label: t, labelX: 0 }
  }
  if (x0 > W) return { ...GONE, label, labelX: round(W - textW(label)) }
  const left = Math.max(0, x0)
  const right = Math.min(W, x1)
  const width = Math.max(4, right - left)
  const share = r.status === 'waiting' ? 1 : r.status === 'running' ? Math.min(1, Math.max(0, (Math.min(now.value, e) - s) / Math.max(1, e - s))) : undefined
  const after = left + width + 4
  const before = after + textW(label) > W && left - 4 - textW(label) >= 0
  const open = share != null
  const long = W * 2
  const full = open ? long : Math.max(4, x1 - x0)
  const x = open ? Math.max(-W, x0) : Math.max(x0, 4 - full)
  return {
    hidden: false,
    edge: round(left + width),
    x: round(x - left - width + long),
    width: round(full),
    fill: open ? round(x + full - left - share * width) : undefined,
    cutL: x0 < 0,
    cutR: open || x1 > W,
    sheen: { x: Math.round((left - x) / 8) * 8, w: Math.ceil(width / 8) * 8 },
    label,
    labelX: round(before ? left - 4 - textW(label) : after),
    pinned: false,
  }
}
const nowX = computed(() => NOW_AT * trackW.value)

// --- Rows, virtualised past VIRTUAL_FROM
const listEl = useTemplateRef<HTMLElement>('listEl')
const scrollTop = ref(0)
const viewH = ref(900)
function onScroll() {
  scrollTop.value = scroller.value?.scrollTop ?? 0
  viewH.value = scroller.value?.clientHeight ?? viewH.value
}
const range = computed(() => {
  const n = list.value.length
  if (n <= VIRTUAL_FROM) return { from: 0, to: n }
  const top = listEl.value?.offsetTop ?? 0
  const from = Math.max(0, Math.floor((scrollTop.value - top) / ROW) - 6)
  return { from, to: Math.min(n, from + Math.ceil(viewH.value / ROW) + 12) }
})
const rows = computed(() => list.value.slice(range.value.from, range.value.to).map((r, k) => ({ r, i: range.value.from + k, b: bar(r) })))

// --- Keyboard: one tab stop for the list
const focusId = ref<string | null>(null)
const tabStop = computed(() => (byId.value.has(focusId.value ?? '') ? focusId.value : (current.value?.id ?? list.value[0]?.id)))
const rowEls = new Map<string, HTMLElement>()
function setRowEl(id: string, el: unknown) {
  if (el instanceof HTMLElement) rowEls.set(id, el)
  else rowEls.delete(id)
}
async function focusRow(i: number) {
  const r = list.value[Math.max(0, Math.min(list.value.length - 1, i))]
  if (!r) return
  focusId.value = r.id
  const el = scroller.value
  const top = (listEl.value?.offsetTop ?? 0) + list.value.indexOf(r) * ROW
  if (el && (top < el.scrollTop + 64 || top + ROW > el.scrollTop + el.clientHeight)) el.scrollTop = top - el.clientHeight / 2
  onScroll()
  await nextTick()
  rowEls.get(r.id)?.focus()
}
function onRowKey(e: KeyboardEvent, i: number, r: AexRun) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const map: Record<string, number> = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: list.value.length - 1 }
  if (e.key in map) {
    e.preventDefault()
    focusRow(map[e.key]!)
  }
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    toggle(r)
  }
}

// --- Names and labels
const statusText = (r: AexRun) => (r.status === 'running' ? `Running ${pct(r)}` : STATUS_LABEL[r.status])
function rowLabel(r: AexRun) {
  const a = agentOf(r.agent)?.name ?? 'Unknown agent'
  const when = r.start > now.value || r.status === 'queued' || r.status === 'blocked' ? `starts ${clock(r.start)}` : `started ${clock(r.start)}`
  return `${r.title} – ${a}, ${statusText(r)}, ${when}${r.blockedBy ? `, ${r.blockedBy}` : ''}`
}
const waitingNote = computed(() => list.value.filter(r => r.status === 'waiting').map(r => `${r.title} needs you`).join('. '))

function stepsOf(r: AexRun) {
  const raw = (r.steps ?? []).map(s => (typeof s === 'string' ? { label: s } : s))
  const n = raw.length
  const cur = Math.min(n - 1, Math.floor(r.progress * n))
  return raw.map((s, i): { label: string, state: AexStepState } => {
    if (s.state) return { label: s.label, state: s.state }
    switch (r.status) {
      case 'done': return { label: s.label, state: 'done' }
      case 'running': return { label: s.label, state: i < cur ? 'done' : i === cur ? 'running' : 'queued' }
      case 'waiting': return { label: s.label, state: i < cur ? 'done' : i === cur ? 'waiting' : 'queued' }
      case 'failed': return { label: s.label, state: i < cur ? 'done' : i === cur ? 'failed' : 'queued' }
      case 'canceled': return { label: s.label, state: i < cur ? 'done' : 'queued' }
      default: return { label: s.label, state: 'queued' }
    }
  })
}
const STEP_NOTE: Partial<Record<AexStepState, string>> = { running: 'Running', waiting: 'Needs you', failed: 'Failed' }
const handoffs = computed(() => {
  const r = current.value
  if (!r) return []
  const ins = (r.dependsOn ?? []).map(id => byId.value.get(id)).filter((x): x is AexRun => !!x).map(x => ({ dir: 'in' as const, r: x }))
  const outs = list.value.filter(x => x.dependsOn?.includes(r.id)).map(x => ({ dir: 'out' as const, r: x }))
  return [...ins, ...outs]
})
const HANDOFF_ICON: Record<string, string> = {
  done: 'i-hugeicons-tick-02',
  running: 'i-hugeicons-loading-03',
  waiting: 'i-hugeicons-alert-02',
  failed: 'i-hugeicons-alert-02',
  blocked: 'i-hugeicons-dashed-line-circle',
  queued: 'i-hugeicons-dashed-line-circle',
  canceled: 'i-hugeicons-cancel-01',
}

// --- Actions
function approve(r: AexRun) {
  emit('approve', r)
  if (isSample.value && sample) {
    sample.decide(r.id, 'approved', now.value)
    tick()
  }
}
function reject(r: AexRun) {
  emit('reject', r)
  if (isSample.value && sample) {
    sample.decide(r.id, 'rejected', now.value)
    tick()
  }
}
function retry(r: AexRun) {
  emit('retry', r)
  if (isSample.value && sample) {
    sample.retry(r.id, now.value)
    tick()
  }
}
function runNow() {
  emit('runNow')
  if (isSample.value && sample) {
    sample.runNow(clockTime())
    tick()
  }
}
</script>

<template>
  <AppShell
    :active="active"
    :workspace="workspace"
    :user="user"
    :nav="NAV"
    :side-cards="false"
    :work-area="wa"
    panel-title="Run"
    :panel-width="{ default: 360, min: 300, max: 520 }"
    @navigate="emit('navigate', $event)"
  >
    <div ref="scroller" class="aex h-full min-h-0 overflow-y-auto" :data-paused="!live || undefined" @scroll.passive="onScroll">
      <header class="aex-head sticky top-0 z-[4] flex h-12 items-center justify-between gap-3 pr-[calc(12px+var(--as-trail,0px))] pl-[calc(20px+var(--as-lead,0px))]" :data-scrolled="scrollTop > 0 || undefined">
        <h1 class="truncate leading-5 font-medium text-(--as-ink)" dir="auto" :title="title">
          {{ title }}
        </h1>
        <span class="flex shrink-0 items-center gap-2" :class="loading && 'pointer-events-none opacity-50'">
          <button type="button" class="aex-ring flex h-7 items-center gap-[7px] rounded-lg px-[9px] text-[12.5px] text-(--as-muted) hover:text-(--as-ink)" :aria-pressed="live" @click="live = !live">
            <i class="aex-live size-1.5 rounded-full" aria-hidden="true" />Live
          </button>
          <Button variant="secondary" icon="i-hugeicons-play" @click="runNow">
            Run now
          </Button>
        </span>
      </header>

      <div class="aex-body px-5 pt-2 pb-10">
        <div v-if="loading" class="grid pt-6" aria-busy="true">
          <span v-for="(s, i) in SKELETON_ROWS" :key="i" class="aex-cols grid h-8 items-center px-2.5">
            <span class="flex items-center gap-2"><Skeleton :width="18" :height="18" :radius="5" /><Skeleton :width="s[0]" :height="8" /></span>
            <span class="relative h-3.5"><Skeleton :width="s[2]" :height="14" :radius="4" class="absolute" :style="{ left: `${s[1]}px` }" /></span>
          </span>
        </div>

        <section v-else aria-label="Runs" class="grid">
          <div class="aex-cols grid h-6 px-2.5" aria-hidden="true">
            <span />
            <span ref="track" class="relative">
              <template v-if="ready">
                <span :key="origin" class="aex-plane absolute inset-0" :style="plane">
                  <span v-for="t in ticks" :key="t.t" class="aex-tick absolute top-1 -translate-x-1/2 text-[11px] text-(--as-faint) tabular-nums" :style="{ left: `${t.x}px` }">{{ clock(t.t) }}</span>
                </span>
              </template>
            </span>
          </div>

          <div v-if="empty" class="grid justify-items-center pt-5">
            <EmptyState bare icon="i-hugeicons-play-circle" title="Nothing has run yet" text="Once your agents run – by a trigger, a handoff or Run now – each run shows up here in the order it started." class="max-w-[360px]" />
          </div>

          <ul v-else-if="ready" ref="listEl" class="relative" :style="{ height: `${list.length * ROW}px` }">
            <li class="aex-cols pointer-events-none absolute inset-0 grid px-2.5" aria-hidden="true">
              <span />
              <span class="relative">
                <span :key="origin" class="aex-plane absolute inset-0" :style="plane">
                  <i v-for="t in ticks" :key="t.t" class="aex-grid absolute -top-1 bottom-0" :style="{ left: `${t.x}px` }" />
                </span>
                <b v-if="list.length" class="aex-now absolute -top-0.5 bottom-0" :style="{ left: `${nowX}px` }" />
              </span>
            </li>
            <li
              v-for="{ r, i, b } in rows"
              :key="r.id"
              class="aex-li absolute inset-x-0 h-8 rounded-lg"
              :style="{ top: `${i * ROW}px` }"
              :data-open="current?.id === r.id || undefined"
            >
              <button
                :ref="el => setRowEl(r.id, el)"
                type="button"
                class="aex-row aex-cols grid h-8 w-full items-center rounded-lg px-2.5 text-left"
                :tabindex="tabStop === r.id ? 0 : -1"
                :aria-expanded="current?.id === r.id"
                :aria-current="current?.id === r.id || undefined"
                :aria-label="rowLabel(r)"
                @click="toggle(r)"
                @focus="focusId = r.id"
                @keydown="onRowKey($event, i, r)"
              >
                <span class="flex min-w-0 items-center gap-2">
                  <span class="aex-tile grid size-[18px] shrink-0 place-items-center rounded-[5px]" :title="agentOf(r.agent)?.name">
                    <AgentMark :id="r.agent" class="scale-[0.82]" :color="agentOf(r.agent)?.color ?? 'var(--as-faint)'" :pattern="agentOf(r.agent)?.mark" :working="r.status === 'running'" />
                  </span>
                  <span class="truncate leading-5 text-(--as-ink)" dir="auto" :title="r.title">{{ r.title }}</span>
                </span>
                <span class="aex-track relative h-8" :style="{ '--c': agentOf(r.agent)?.color ?? 'var(--as-faint)' }">
                  <span v-if="!b.hidden" class="aex-window absolute inset-x-0 top-[9px] h-3.5 overflow-hidden rounded" :data-state="r.status">
                    <span class="aex-slider absolute inset-y-0 left-0 overflow-hidden rounded" :style="{ 'width': `${trackW * 2}px`, 'transform': `translateX(${round(b.edge - trackW * 2)}px)`, '--w': `${b.sheen.w}px` }">
                      <span class="aex-still absolute inset-0">
                        <span class="aex-bar absolute inset-y-0 left-0 overflow-hidden rounded" :style="{ width: `${b.width}px`, transform: `translateX(${b.x}px)` }">
                          <i v-if="r.status === 'running'" class="aex-sheen absolute inset-y-0" :style="{ left: `${b.sheen.x - 60}px`, width: `${b.sheen.w + 60}px` }" />
                          <i v-if="b.fill != null" class="aex-fill absolute inset-0" :style="{ transform: `translateX(${-b.fill}px)` }" />
                        </span>
                        <i v-if="b.cutR" class="aex-cut absolute inset-0 rounded" data-r />
                        <i v-if="r.status === 'running'" class="aex-glow absolute inset-y-0 right-0" />
                        <i v-else-if="r.status === 'waiting'" class="aex-edge absolute inset-y-0 right-0" />
                      </span>
                    </span>
                    <i v-if="b.cutL" class="aex-cut absolute inset-0 rounded" />
                  </span>
                  <span
                    class="aex-label absolute top-[7px] left-0 h-[18px] rounded px-1 text-xs/[18px] whitespace-nowrap tabular-nums"
                    :data-state="r.status"
                    :data-pinned="b.pinned || undefined"
                    :style="{ transform: `translateX(${b.labelX}px)` }"
                  >{{ b.label }}</span>
                </span>
              </button>
            </li>
          </ul>
        </section>
      </div>
      <span class="sr-only" aria-live="polite">{{ waitingNote }}</span>
    </div>

    <template #tab-run>
      <div v-if="loading" class="grid gap-6 px-2 pt-2 pb-7" aria-busy="true">
        <span class="flex items-center gap-2.5"><Skeleton :width="22" :height="22" :radius="6" /><span class="grid gap-1.5"><Skeleton :width="140" :height="9" /><Skeleton :width="90" :height="7" /></span></span>
        <span class="grid grid-cols-[76px_1fr] gap-x-0 gap-y-2"><template v-for="i in 4" :key="i"><Skeleton :width="44" :height="7" /><Skeleton :width="[56, 64, 72, 80][i - 1]" :height="7" /></template></span>
        <span class="grid gap-3"><Skeleton :width="40" :height="7" /><Skeleton width="80%" :height="7" /><Skeleton width="60%" :height="7" /></span>
      </div>
      <div v-else-if="!current" class="grid flex-1 place-items-center pb-10">
        <EmptyState bare title="Nothing open" text="Pick a run to see its steps, handoffs and what it cost." class="max-w-[240px]" />
      </div>
      <div v-else :key="current.id" class="aex flex flex-col gap-6 px-2 pt-2 pb-7" :aria-label="current.title">
        <div class="flex items-center gap-2.5">
          <span class="aex-tile grid size-[22px] shrink-0 place-items-center rounded-md">
            <AgentMark :id="current.agent" :color="agentOf(current.agent)?.color ?? 'var(--as-faint)'" :pattern="agentOf(current.agent)?.mark" :working="current.status === 'running'" />
          </span>
          <span class="grid min-w-0 flex-1">
            <h2 class="truncate leading-5 font-medium text-(--as-ink)" dir="auto" :title="current.title">{{ current.title }}</h2>
            <span class="truncate text-xs/4 text-(--as-muted)">{{ [agentOf(current.agent)?.name ?? 'Unknown agent', agentOf(current.agent)?.model].filter(Boolean).join(' · ') }}</span>
          </span>
          <span class="aex-badge flex h-5 shrink-0 items-center rounded-md px-[7px] text-[11.5px] font-medium whitespace-nowrap" :data-state="current.status">{{ STATUS_LABEL[current.status] }}</span>
        </div>

        <dl class="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-y-1">
          <dt class="text-(--as-muted)">{{ current.start > now ? 'Starts' : 'Started' }}</dt>
          <dd class="flex h-6 items-center gap-1.5 text-(--as-ink) tabular-nums">
            {{ clock(current.start) }}<small class="text-xs text-(--as-muted)">{{ current.start > now ? `in ${duration(current.start - now)}` : ago(now - current.start) }}</small>
          </dd>
          <dt class="text-(--as-muted)">Took</dt>
          <dd class="flex h-6 items-center text-(--as-ink) tabular-nums">
            {{ current.status === 'queued' || current.status === 'blocked' ? '–' : current.end != null ? duration(current.end - current.start) : `${duration(now - current.start)} so far` }}
          </dd>
          <dt class="text-(--as-muted)">Trigger</dt>
          <dd class="flex h-6 items-center text-(--as-ink)">{{ current.trigger }}</dd>
          <template v-if="current.cost != null || current.tokens != null">
            <dt class="text-(--as-muted)">Cost</dt>
            <dd class="flex h-6 items-center gap-1.5 text-(--as-ink) tabular-nums">
              {{ current.cost != null ? usd(current.cost) : '–' }}<small v-if="current.tokens" class="text-xs text-(--as-muted)">{{ tokens(current.tokens) }}</small>
            </dd>
          </template>
          <template v-if="current.activity">
            <dt class="text-(--as-muted)">Now</dt>
            <dd class="flex min-h-6 items-center text-(--as-ink)" dir="auto">{{ current.activity }}</dd>
          </template>
        </dl>

        <section v-if="current.status === 'waiting'" data-tone="warn" aria-label="Needs you" class="aex-note grid gap-2.5 rounded-[10px] py-2.5 pr-2.5 pl-3">
          <p class="text-[13px]/[19px]" dir="auto">{{ current.ask ?? 'This run waits on your decision.' }}</p>
          <span class="flex justify-end gap-1.5">
            <button type="button" class="aex-ring as-card flex h-[26px] items-center rounded-md px-2.5 text-[12.5px] font-medium text-(--as-ink)" @click="reject(current)">Reject</button>
            <button type="button" class="aex-ring aex-primary flex h-[26px] items-center gap-1.5 rounded-md pr-2.5 pl-2 text-[12.5px] font-medium" @click="approve(current)">
              <UIcon name="i-hugeicons-tick-02" class="size-3.5" />Approve
            </button>
          </span>
        </section>
        <section v-else-if="current.status === 'failed'" data-tone="bad" aria-label="Error" class="aex-note grid gap-2.5 rounded-[10px] py-2.5 pr-2.5 pl-3">
          <p class="text-[13px]/[19px]" dir="auto">{{ current.error ?? 'The run failed.' }}</p>
          <span class="flex justify-end">
            <button type="button" class="aex-ring as-card flex h-[26px] items-center gap-1.5 rounded-md pr-2.5 pl-2 text-[12.5px] font-medium text-(--as-ink)" @click="retry(current)">
              <UIcon name="i-hugeicons-reload" class="size-3.5 text-(--as-muted)" />Retry
            </button>
          </span>
        </section>
        <section v-else-if="current.status === 'blocked' && current.blockedBy" aria-label="Blocked" class="aex-note grid rounded-[10px] py-2.5 pr-2.5 pl-3">
          <p class="text-[13px]/[19px]" dir="auto">{{ current.blockedBy }}</p>
        </section>

        <section v-if="current.steps?.length" aria-label="Steps" class="grid gap-2.5">
          <h3 class="flex items-center gap-1.5 text-xs/4 font-medium text-(--as-muted)">
            Steps<span class="font-normal tabular-nums">{{ stepsOf(current).filter(s => s.state === 'done').length }}/{{ current.steps.length }}</span>
          </h3>
          <ol class="grid">
            <li v-for="(s, k) in stepsOf(current)" :key="k" class="aex-step relative flex items-start gap-2.5 py-[3px] leading-5" :data-state="s.state">
              <i class="aex-dot mx-1 mt-1.5 size-2 shrink-0 rounded-full" aria-hidden="true" />
              <span class="min-w-0 flex-1 truncate" dir="auto">{{ s.label }}</span>
              <small v-if="STEP_NOTE[s.state]" class="aex-step-note text-xs/5">{{ STEP_NOTE[s.state] }}</small>
            </li>
          </ol>
        </section>

        <section v-if="handoffs.length" aria-label="Handoffs" class="grid gap-2.5">
          <h3 class="text-xs/4 font-medium text-(--as-muted)">
            Handoffs
          </h3>
          <div class="-mx-1.5 grid">
            <button
              v-for="h in handoffs"
              :key="`${h.dir}-${h.r.id}`"
              type="button"
              class="aex-ring aex-handoff flex h-[30px] items-center gap-2 rounded-md px-1.5 text-left text-(--as-ink)"
              :aria-label="`${h.dir === 'in' ? 'From' : 'To'} ${h.r.title}, ${statusText(h.r)}`"
              @click="open(h.r.id)"
            >
              <UIcon :name="h.dir === 'in' ? 'i-hugeicons-arrow-left-01' : 'i-hugeicons-arrow-right-01'" class="size-[13px] shrink-0 text-(--as-muted)" />
              <AgentMark :id="h.r.agent" :color="agentOf(h.r.agent)?.color ?? 'var(--as-faint)'" :pattern="agentOf(h.r.agent)?.mark" :working="h.r.status === 'running'" />
              <span class="min-w-0 flex-1 truncate" dir="auto">{{ h.r.title }}</span>
              <UIcon :name="HANDOFF_ICON[h.r.status]!" class="aex-hstate size-[13px] shrink-0" :data-state="h.r.status" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>
    </template>
  </AppShell>
</template>

<style>
.aex { container-type: inline-size; }
.aex-head { background: var(--as-main); }
.aex-head::after { content: ""; position: absolute; inset: 100% 0 auto; height: 16px; background: linear-gradient(var(--as-main), transparent); opacity: 0; transition: opacity 0.2s; pointer-events: none; }
.aex-head[data-scrolled]::after { opacity: 1; }
.aex-live { position: relative; background: #12a150; }
.aex-live::after { content: ""; position: absolute; inset: -3px; border-radius: 50%; background: inherit; animation: aex-ping 1.8s ease-out infinite; }
button[aria-pressed="false"] > .aex-live::after { content: none; }
button[aria-pressed="false"] > .aex-live { background: var(--as-faint); }
.aex-cols { grid-template-columns: 250px minmax(0, 1fr); column-gap: 12px; }
.aex-tile { background: var(--as-card); box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 1px 1.5px rgba(0, 0, 0, 0.06); }
.aex-grid { border-left: 1px dashed color-mix(in srgb, var(--as-ink) 7%, transparent); }
.aex-now { width: 1.5px; margin-left: -0.75px; border-radius: 1px; background: #0190fe; }
.aex-now::before { content: ""; position: absolute; top: -2px; left: -2.25px; width: 6px; height: 6px; border-radius: 50%; background: inherit; }
:where(.dark, [data-theme="dark"]) .aex-now { background: #4fb0fe; }
.aex-li { animation: aex-in 0.22s cubic-bezier(0.32, 0.72, 0.24, 1) backwards; transition: background-color 0.12s; }
.aex-li[data-open] { background: color-mix(in srgb, var(--as-ink) 3%, transparent); }
.aex-row { transition: background-color 0.12s; }
.aex-row:hover { background: var(--as-hover); }
.aex-row:focus { outline: none; }
.aex-row:focus-visible { box-shadow: inset 0 0 0 2px var(--as-focus); }
.aex-label, .aex-plane, .aex-fill, .aex-slider { transition: transform 0.25s linear; }
.aex-window { --ring-w: 0.5px; --ring: color-mix(in srgb, var(--c) 34%, transparent); --tint: color-mix(in srgb, var(--c) 10%, var(--as-card)); }
.aex-window[data-state="waiting"] { --c: #e8a200; --ring-w: 1px; --ring: color-mix(in srgb, var(--c) 70%, transparent); }
.aex-window[data-state="failed"], .aex-window[data-state="canceled"] { --c: #ff6b5f; }
.aex-window[data-state="queued"], .aex-window[data-state="blocked"] { --ring-w: 1px; --ring: var(--as-line-strong); --tint: var(--as-card); }
.aex-li[data-open] .aex-window { --ring-w: 1px; --ring: color-mix(in srgb, var(--c) 70%, transparent); }
.aex-bar { background: var(--tint); box-shadow: inset 0 0 0 var(--ring-w) var(--ring); transition: transform 0.25s linear, box-shadow 0.16s; }
.aex-window[data-state="blocked"] .aex-bar { background-image: repeating-linear-gradient(-45deg, transparent 0 4px, color-mix(in srgb, var(--as-ink) 7%, transparent) 4px 6px); }
/* A new bar opens from its start: the slider moves in while its content stays in place */
.aex-slider { animation: aex-grow 0.36s cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.aex-still { animation: aex-stay 0.36s cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
/* The outline where the bar is cut off */
.aex-cut { box-shadow: inset var(--ring-w) 0 var(--ring); }
.aex-cut[data-r] { box-shadow: inset calc(var(--ring-w) * -1) 0 var(--ring); }
.aex-fill { background: color-mix(in srgb, var(--c) 16%, transparent); }
.aex-window[data-state="waiting"] .aex-fill { background: color-mix(in srgb, var(--c) 14%, transparent); }
.aex-sheen { background: linear-gradient(90deg, transparent, var(--as-card), transparent) no-repeat 0 0 / 60px 100%; opacity: 0.7; animation: aex-sweep 1.5s linear infinite; }
.aex-glow { width: 28px; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--c) 34%, transparent)); animation: aex-glow 1.1s ease-in-out infinite alternate; }
.aex-edge { width: 2px; background: #e8a200; animation: aex-glow 0.9s ease-in-out infinite alternate; }
.aex-label { color: var(--as-muted); background: var(--as-card); }
.aex-label[data-state="running"] { color: #0a6fc2; }
.aex-label[data-state="failed"] { color: rgba(215, 36, 0, 0.855); }
.aex-label[data-state="waiting"] { color: #b25e00; background: none; }
.aex-label[data-state="blocked"] { background: none; }
:where(.dark, [data-theme="dark"]) .aex-label[data-state="running"] { color: #7cc3fe; }
:where(.dark, [data-theme="dark"]) .aex-label[data-state="failed"] { color: #ff8a7a; }
:where(.dark, [data-theme="dark"]) .aex-label[data-state="waiting"] { color: #ffb84d; }
.aex-badge { color: var(--as-muted); background: var(--as-chip); }
.aex-badge[data-state="running"] { color: #0a6fc2; background: #e0f2ff; }
.aex-badge[data-state="done"] { color: #1e7a47; background: #e4f1ea; }
.aex-badge[data-state="failed"] { color: rgba(215, 36, 0, 0.855); background: rgba(245, 43, 0, 0.094); }
.aex-badge[data-state="waiting"] { color: #b25e00; background: rgba(232, 162, 0, 0.14); }
:where(.dark, [data-theme="dark"]) .aex-badge[data-state="running"] { color: #7cc3fe; background: #212d39; }
:where(.dark, [data-theme="dark"]) .aex-badge[data-state="done"] { color: #7dcf9f; background: #24332d; }
:where(.dark, [data-theme="dark"]) .aex-badge[data-state="failed"] { color: #ff8a7a; background: rgba(255, 53, 35, 0.17); }
:where(.dark, [data-theme="dark"]) .aex-badge[data-state="waiting"] { color: #ffb84d; background: rgba(255, 178, 36, 0.14); }
.aex-note { color: var(--as-text); background: var(--as-chip); box-shadow: inset 0 0 0 0.5px var(--as-line); }
.aex-note[data-tone="warn"] { color: #b25e00; background: rgba(232, 162, 0, 0.12); box-shadow: inset 0 0 0 0.5px rgba(232, 162, 0, 0.3); }
.aex-note[data-tone="bad"] { color: rgba(215, 36, 0, 0.855); background: rgba(245, 43, 0, 0.094); box-shadow: inset 0 0 0 0.5px rgba(240, 68, 56, 0.28); }
:where(.dark, [data-theme="dark"]) .aex-note[data-tone="warn"] { color: #ffb84d; background: rgba(255, 178, 36, 0.14); box-shadow: inset 0 0 0 0.5px rgba(255, 178, 36, 0.28); }
:where(.dark, [data-theme="dark"]) .aex-note[data-tone="bad"] { color: #ff8a7a; background: rgba(255, 53, 35, 0.17); box-shadow: inset 0 0 0 0.5px rgba(255, 107, 95, 0.28); }
.aex-primary { color: var(--as-card); background: var(--as-strong); }
.aex-primary:hover { opacity: 0.9; }
.aex-step { color: var(--as-ink); }
.aex-step:not(:last-child)::before { content: ""; position: absolute; left: 7.25px; top: 17px; width: 1.5px; height: 18px; background: var(--as-line); }
.aex-step[data-state="queued"] { color: var(--as-muted); }
.aex-dot { background: var(--as-muted); }
.aex-step[data-state="running"] .aex-dot { background: none; box-shadow: inset 0 0 0 1.5px #0190fe; animation: aex-glow 0.9s ease-in-out infinite alternate; }
.aex-step[data-state="waiting"] .aex-dot { background: #e8a200; }
.aex-step[data-state="failed"] .aex-dot { background: #ff6b5f; }
.aex-step[data-state="queued"] .aex-dot { background: none; box-shadow: inset 0 0 0 1.25px var(--as-line-strong); }
.aex-step[data-state="running"] .aex-step-note { color: #0a6fc2; }
.aex-step[data-state="waiting"] .aex-step-note { color: #b25e00; }
.aex-step[data-state="failed"] .aex-step-note { color: rgba(215, 36, 0, 0.855); }
:where(.dark, [data-theme="dark"]) .aex-step[data-state="running"] .aex-dot { box-shadow: inset 0 0 0 1.5px #4fb0fe; }
:where(.dark, [data-theme="dark"]) .aex-step[data-state="running"] .aex-step-note { color: #7cc3fe; }
:where(.dark, [data-theme="dark"]) .aex-step[data-state="waiting"] .aex-step-note { color: #ffb84d; }
:where(.dark, [data-theme="dark"]) .aex-step[data-state="failed"] .aex-step-note { color: #ff8a7a; }
.aex-handoff:hover { background: var(--as-hover); }
.aex-hstate { color: var(--as-faint); }
.aex-hstate[data-state="blocked"], .aex-hstate[data-state="queued"] { color: var(--as-muted); }
.aex-hstate[data-state="running"] { color: var(--as-accent); animation: aex-spin 1.4s linear infinite; }
.aex-hstate[data-state="waiting"] { color: #e8a200; }
.aex-hstate[data-state="failed"] { color: #ff6b5f; }
.aex-ring:focus { outline: none; }
.aex-ring:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; }
.aex[data-paused] *, .aex[data-paused] *::before, .aex[data-paused] *::after { animation-play-state: paused !important; transition: none !important; }
@keyframes aex-in { from { opacity: 0; transform: translateY(-4px); } }
@keyframes aex-ping { from { transform: scale(0.6); opacity: 0.5; } 80%, to { transform: scale(1.6); opacity: 0; } }
@keyframes aex-grow { from { translate: calc(var(--w) * -1) 0; } }
@keyframes aex-stay { from { translate: var(--w) 0; } }
@keyframes aex-sweep { to { transform: translateX(100%); } }
@keyframes aex-glow { from { opacity: 0.45; } }
@keyframes aex-spin { to { transform: rotate(360deg); } }
@container (max-width: 640px) { .aex-cols { grid-template-columns: 150px minmax(0, 1fr); } }
@container (max-width: 480px) {
  .aex-body { padding: 8px 12px 32px; }
  .aex-cols { grid-template-columns: 120px minmax(0, 1fr); column-gap: 8px; padding-inline: 6px; }
  .aex-label:not([data-state="waiting"], [data-state="failed"]) { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .aex *, .aex *::before, .aex *::after { animation: none !important; transition: none !important; }
}
</style>

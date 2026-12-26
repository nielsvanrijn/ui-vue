<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { formatDuration, KIND_ICON, KIND_LABEL, queueOrder, type QueueJob, type QueueRateLimit, type QueueWorker } from './queue'

export interface AgentQueueProps {
  jobs: QueueJob[]
  /** The slots – their number is the concurrency */
  workers: QueueWorker[]
  /** The clock, on the same scale as the job times – without it the component ticks Date.now while there is work */
  now?: number
  rateLimits?: QueueRateLimit[]
  /** Bind with v-model:paused to show a Pause/Resume toggle */
  paused?: boolean
  /** Presence shows a – N + stepper for the number of workers */
  onConcurrencyChange?: (workers: number) => void
  minConcurrency?: number
  maxConcurrency?: number
  /** A depth that means trouble – a dashed line on the chart; above it Waiting turns amber */
  backpressure?: number
  /** How far back the depth chart looks, in ms */
  window?: number
  /** Counts since the start, when jobs only holds the recent ones */
  totals?: { done?: number, failed?: number }
  /** Pinned job, for v-model:openId */
  openId?: string | null
  defaultOpenId?: string | null
  /** Presence shows "Move to front" in a pinned card */
  onPromote?: (job: QueueJob) => void
  /** Presence shows "Cancel" in a pinned card */
  onCancel?: (job: QueueJob) => void
  title?: string
  name?: string
}

const props = withDefaults(defineProps<AgentQueueProps>(), {
  paused: undefined,
  openId: undefined,
  defaultOpenId: null,
  minConcurrency: 1,
  maxConcurrency: 8,
  window: 120_000,
  title: 'Queue',
})
const emit = defineEmits<{
  'update:paused': [paused: boolean]
  'update:openId': [id: string | null]
  'openChange': [id: string | null, job?: QueueJob]
}>()

const uid = useId()
const root = ref<HTMLElement>()
const jobEls = new Map<string, HTMLElement>()

// Own clock only when none is passed; it starts on mount so server and client agree on the first render
const ownNow = ref(0)
const clock = computed(() => props.now ?? ownNow.value)
let tick: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  if (props.now !== undefined) return
  ownNow.value = Date.now()
  tick = setInterval(() => {
    if (props.jobs.some(j => j.status === 'running' || j.status === 'queued')) ownNow.value = Date.now()
  }, 250)
})
onBeforeUnmount(() => clearInterval(tick))

const queued = computed(() => props.jobs.filter(j => j.status === 'queued').sort(queueOrder))
const runningByWorker = computed(() => {
  const map = new Map<string, QueueJob>()
  for (const j of props.jobs) if (j.status === 'running' && j.worker) map.set(j.worker, j)
  return map
})
const runningCount = computed(() => props.workers.filter(w => runningByWorker.value.has(w.id)).length)
const doneCount = computed(() => props.totals?.done ?? props.jobs.filter(j => j.status === 'done').length)
const failedCount = computed(() => props.totals?.failed ?? props.jobs.filter(j => j.status === 'failed').length)

const activeLimit = computed(() => (props.rateLimits ?? []).find(r => clock.value >= r.from && clock.value < r.until))
const limitLeft = computed(() => (activeLimit.value ? Math.ceil((activeLimit.value.until - clock.value) / 1000) : 0))
const halted = computed(() => !!activeLimit.value || props.paused === true)
const overPressure = computed(() => props.backpressure != null && queued.value.length > props.backpressure)

const throughput = computed(() => {
  const span = Math.min(60_000, props.window)
  const n = props.jobs.filter(j => j.status === 'done' && j.endedAt != null && j.endedAt > clock.value - span).length
  return Math.round(n * (60_000 / span))
})
const waitP95 = computed(() => {
  const waits = props.jobs
    .filter(j => j.startedAt != null && j.startedAt > clock.value - props.window)
    .map(j => j.startedAt! - j.enqueuedAt)
    .sort((a, b) => a - b)
  if (!waits.length) return null
  return waits[Math.min(waits.length - 1, Math.floor(waits.length * 0.95))]!
})

function progressOf(j: QueueJob) {
  if (j.progress != null) return Math.min(1, Math.max(0, j.progress))
  if (j.estimate && j.startedAt != null) return Math.min(0.95, (clock.value - j.startedAt) / j.estimate)
  return 0.5
}

// --- Numbers ease to their new value; one rAF loop that sleeps when nothing moves
const reduced = ref(false)
const delayTimers: ReturnType<typeof setTimeout>[] = []
onBeforeUnmount(() => delayTimers.forEach(clearTimeout))
const tweens = new Set<{ step: (t: number) => boolean }>()
let frame = 0
function loop(t: number) {
  for (const tw of tweens) if (tw.step(t)) tweens.delete(tw)
  frame = tweens.size ? requestAnimationFrame(loop) : 0
}
function eased(source: () => number, ms = 450, delay = 0) {
  const out = ref(source())
  let from = out.value
  let to = out.value
  let t0 = -1
  const tw = {
    step(t: number) {
      if (t0 < 0) t0 = t
      const k = Math.min(1, (t - t0) / ms)
      out.value = from + (to - from) * (1 - (1 - k) ** 3)
      return k >= 1
    },
  }
  watch(source, (v) => {
    if (reduced.value || typeof requestAnimationFrame === 'undefined') {
      out.value = v
      return
    }
    const start = () => {
      from = out.value
      to = v
      t0 = -1
      tweens.add(tw)
      if (!frame) frame = requestAnimationFrame(loop)
    }
    if (delay) delayTimers.push(setTimeout(start, delay))
    else start()
  })
  return out
}
onBeforeUnmount(() => cancelAnimationFrame(frame))

// --- Depth chart: how many waited at each moment, computed from the jobs
const depthSeries = computed(() => {
  const end = clock.value
  const first = props.jobs.reduce((m, j) => Math.min(m, j.enqueuedAt), end)
  const span = Math.max(10_000, Math.min(props.window, end - first))
  const start = end - span
  // About one sample a second, so a single job reads as a soft step
  const samples = Math.max(24, Math.min(160, Math.round(span / 1000)))
  const depth: number[] = []
  for (let i = 0; i <= samples; i++) {
    const t = start + (span * i) / samples
    let n = 0
    for (const j of props.jobs) if (j.enqueuedAt <= t && (j.startedAt == null || j.startedAt > t) && (j.status !== 'failed' || j.startedAt != null || (j.endedAt ?? Infinity) > t)) n++
    depth.push(n)
  }
  const peak = Math.max(...depth)
  const top = Math.max(niceTop(Math.max(peak, 4)), (props.backpressure ?? 0) * 2)
  return { depth, peak, span, start, end, top }
})
const easedTop = eased(() => depthSeries.value.top, 600)
const chart = computed(() => {
  const { depth, peak, span, start, end } = depthSeries.value
  const top = easedTop.value
  const n = depth.length - 1
  const pts = depth.map((v, i) => [(i / n) * 1000, 100 - (v / top) * 100] as const)
  const line = monotonePath(pts)
  const limits = (props.rateLimits ?? [])
    .filter(r => r.until > start && r.from < end)
    .map(r => ({ x: ((Math.max(r.from, start) - start) / span) * 1000, w: ((Math.min(r.until, end) - Math.max(r.from, start)) / span) * 1000 }))
  const avg = depth.reduce((a, b) => a + b, 0) / depth.length
  return { line, area: `${line}L1000,100L0,100Z`, top: depthSeries.value.top, peak, avg, span, limits, last: depth[n] ?? 0, y: (v: number) => 100 - (v / top) * 100 }
})
function niceTop(v: number) {
  const steps = [4, 6, 8, 10, 12, 16, 20, 24, 30, 40, 50, 60, 80, 100, 120, 160, 200, 300, 400, 500, 1000]
  return steps.find(s => s >= v) ?? Math.ceil(v / 1000) * 1000
}
// Monotone cubic through the samples: smooth, but never overshoots a flat stretch
function monotonePath(p: readonly (readonly [number, number])[]) {
  const n = p.length
  if (n < 2) return ''
  const d: number[] = []
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1]![1] - p[i]![1]) / (p[i + 1]![0] - p[i]![0]))
  const m = p.map((_, i) => {
    if (i === 0) return d[0]!
    if (i === n - 1) return d[n - 2]!
    const a = d[i - 1]!
    const b = d[i]!
    return a * b <= 0 ? 0 : (3 * a * b) / (Math.max(a, b) + 2 * Math.min(a, b))
  })
  let out = `M${p[0]![0].toFixed(1)},${p[0]![1].toFixed(2)}`
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = p[i]!
    const [x1, y1] = p[i + 1]!
    const h = (x1 - x0) / 3
    out += `C${(x0 + h).toFixed(1)},${(y0 + m[i]! * h).toFixed(2)} ${(x1 - h).toFixed(1)},${(y1 - m[i + 1]! * h).toFixed(2)} ${x1.toFixed(1)},${y1.toFixed(2)}`
  }
  return out
}
const chartSummary = computed(() => {
  const c = chart.value
  const limited = c.limits.length ? `, ${c.limits.length} rate-limited ${c.limits.length === 1 ? 'stretch' : 'stretches'}` : ''
  return `Queue depth over the last ${Math.round(c.span / 1000)} seconds: ${c.last} waiting now, peak ${c.peak}, average ${c.avg.toFixed(1)}${limited}`
})

// --- Jobs move between columns: before the DOM updates we note where every job sits,
// after it a moved job glides from there (FLIP), and a finished one flies into Done or Failed
interface Box { top: number, left: number, width: number, height: number }
interface Flight { key: number, job: QueueJob, ok: boolean, from: Box, to: Box }
const FLIGHT = 900
const flights = ref<Flight[]>([])
const lastStatus = new Map<string, QueueJob>()
const announce = ref('')
const doneIcon = ref<HTMLElement>()
const failedIcon = ref<HTMLElement>()
const chipEls = new Map<string, HTMLElement>()
let flightKey = 0
let flightTimers: ReturnType<typeof setTimeout>[] = []
function boxOf(el: Element | undefined): Box | undefined {
  if (!el || !root.value) return
  const r = el.getBoundingClientRect()
  const o = root.value.getBoundingClientRect()
  return { top: r.top - o.top, left: r.left - o.left, width: r.width, height: r.height }
}
watch(() => props.jobs, (jobs) => {
  const animate = !reduced.value && !!root.value
  const before = new Map<string, Box>()
  if (animate) {
    for (const map of [jobEls, chipEls]) {
      for (const [id, el] of map) {
        if (!el.isConnected) map.delete(id)
        else if (!before.has(id)) before.set(id, boxOf(el)!)
      }
    }
  }
  const moved: string[] = []
  for (const j of jobs) {
    const prev = lastStatus.get(j.id)
    if (prev && prev.status !== j.status) {
      if (j.status === 'failed') announce.value = `Failed: ${j.name}${j.error ? ` – ${j.error}` : ''}`
      if (j.status === 'queued' && prev.status === 'running' && (j.attempt ?? 1) > (prev.attempt ?? 1)) announce.value = `Retrying ${j.name}, attempt ${j.attempt}`
      if (animate && before.has(j.id)) {
        if (j.status === 'done' || j.status === 'failed') {
          const to = boxOf(j.status === 'done' ? doneIcon.value : failedIcon.value)
          if (prev.status === 'running' && to) {
            const key = ++flightKey
            flights.value = [...flights.value, { key, job: prev, ok: j.status === 'done', from: before.get(j.id)!, to }]
            flightTimers.push(setTimeout(() => (flights.value = flights.value.filter(f => f.key !== key)), FLIGHT + 50))
          }
        }
        else moved.push(j.id)
      }
    }
    lastStatus.set(j.id, j)
  }
  if (moved.length) {
    nextTick(() => {
      for (const id of moved) {
        const el = elOf(id)
        const from = before.get(id)
        const to = boxOf(el)
        if (!el || !from || !to) continue
        el.animate(
          [
            { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`, transformOrigin: '0 0', zIndex: 10 },
            { transform: 'none', transformOrigin: '0 0', zIndex: 10 },
          ],
          { duration: 520, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        )
      }
    })
  }
}, { immediate: true, flush: 'pre' })
// A finished bar shows its result in place, nudges right, then shrinks into a chip on the Done or Failed icon
function fly(el: unknown, f: Flight) {
  if (!(el instanceof HTMLElement) || el.dataset.flown) return
  el.dataset.flown = '1'
  const chip = 10
  const dx = f.to.left + f.to.width / 2 - chip / 2 - f.from.left
  const dy = f.to.top + f.to.height / 2 - chip / 2 - f.from.top
  const end = `translate(${dx}px, ${dy}px) scale(${chip / f.from.width}, ${chip / f.from.height})`
  el.animate(
    [
      { transform: 'none', opacity: 1, offset: 0 },
      { transform: 'none', opacity: 1, offset: 0.4, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
      { transform: 'translateX(36px)', opacity: 1, offset: 0.55, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' },
      { transform: end, opacity: 1, offset: 0.94 },
      { transform: end, opacity: 0 },
    ],
    { duration: FLIGHT, fill: 'forwards' },
  )
  el.firstElementChild?.nextElementSibling?.animate(
    [{ opacity: 1, offset: 0 }, { opacity: 1, offset: 0.45 }, { opacity: 0, filter: 'blur(2px)', offset: 0.65 }, { opacity: 0, filter: 'blur(2px)' }],
    { duration: FLIGHT, fill: 'forwards' },
  )
}
onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
})
onBeforeUnmount(() => flightTimers.forEach(clearTimeout))
watch(activeLimit, (now, before) => {
  if (now && !before) announce.value = `Rate limited${now.label ? ` by ${now.label}` : ''} – running jobs pause for ${limitLeft.value} seconds`
  else if (!now && before) announce.value = 'Rate limit over – jobs resume'
})
watch(overPressure, (over) => {
  if (over) announce.value = `Backlog above ${props.backpressure} – ${queued.value.length} waiting`
})

const doneBump = ref(0)
const failedBump = ref(0)
// Counts land with the flying job
const LAND = 820
watch(doneCount, (n, o) => n > o && delayTimers.push(setTimeout(() => doneBump.value++, LAND)))
watch(failedCount, (n, o) => n > o && delayTimers.push(setTimeout(() => failedBump.value++, LAND)))

// --- Roving focus over running jobs (slot by slot), then the queue from the front
const order = computed(() => [
  ...props.workers.map(w => runningByWorker.value.get(w.id)).filter((j): j is QueueJob => !!j),
  ...queued.value,
])
const focusId = ref<string | null>(null)
const tabStop = computed(() => (order.value.some(j => j.id === focusId.value) ? focusId.value : order.value[0]?.id ?? null))
// A job's element can be swapped (queue row → worker bar) before the old one's ref is unset,
// so unset refs are ignored and stale elements dropped on read
function setEl(id: string, el: unknown) {
  if (el instanceof HTMLElement) jobEls.set(id, el)
}
function elOf(id: string) {
  const el = jobEls.get(id)
  if (el && !el.isConnected) jobEls.delete(id)
  return el?.isConnected ? el : undefined
}
function onKey(e: KeyboardEvent) {
  const list = order.value
  const at = list.findIndex(j => j.id === tabStop.value)
  let next = at
  if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = Math.min(list.length - 1, at + 1)
  else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = Math.max(0, at - 1)
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = list.length - 1
  else return
  e.preventDefault()
  const id = list[next]?.id
  if (!id) return
  focusId.value = id
  elOf(id)?.focus()
}

// --- Pinned card
const openState = ref<string | null>(props.defaultOpenId)
const pinned = computed(() => (props.openId !== undefined ? props.openId : openState.value))
const pinnedJob = computed(() => props.jobs.find(j => j.id === pinned.value))
const cardPos = ref({ top: 0, left: 0, width: 280 })
function setOpen(id: string | null) {
  if (props.openId === undefined) openState.value = id
  emit('update:openId', id)
  emit('openChange', id, props.jobs.find(j => j.id === id))
}
function toggle(job: QueueJob) {
  focusId.value = job.id
  setOpen(pinned.value === job.id ? null : job.id)
}
function close() {
  const id = pinned.value
  setOpen(null)
  if (id) nextTick(() => elOf(id)?.focus())
}
function place() {
  const el = pinned.value ? elOf(pinned.value) : undefined
  if (!el || !root.value) return
  const r = el.getBoundingClientRect()
  const box = root.value.getBoundingClientRect()
  const width = Math.min(300, box.width - 24)
  cardPos.value = { top: r.bottom - box.top + 6, left: Math.max(12, Math.min(r.left - box.left, box.width - width - 12)), width }
}
watch([pinned, () => props.jobs], () => nextTick(place))
const cardRef = ref<HTMLElement>()
watch(pinnedJob, (job, before) => {
  if (job && !before) nextTick(() => cardRef.value?.focus())
})

function jobLabel(j: QueueJob) {
  const parts = [j.name, KIND_LABEL[j.kind]]
  if (j.status === 'running' && j.startedAt != null) parts.push(`running ${formatDuration(clock.value - j.startedAt)}`)
  if (j.status === 'queued') {
    parts.push(`waiting ${formatDuration(clock.value - j.enqueuedAt)}`, `number ${queued.value.indexOf(j) + 1} in line`)
  }
  if (j.priority && j.priority !== 'normal') parts.push(`${j.priority} priority`)
  if ((j.attempt ?? 1) > 1) parts.push(`attempt ${j.attempt}${j.maxAttempts ? ` of ${j.maxAttempts}` : ''}`)
  return parts.join(', ')
}

const concurrency = computed(() => props.workers.length)
function step(by: number) {
  const n = Math.min(props.maxConcurrency, Math.max(props.minConcurrency, concurrency.value + by))
  if (n !== concurrency.value) props.onConcurrencyChange?.(n)
}

const MAX_QUEUE = 3
const shownWaiting = eased(() => queued.value.length)
const shownThroughput = eased(() => throughput.value)
const shownDone = eased(() => doneCount.value, 450, LAND)
const shownFailed = eased(() => failedCount.value, 450, LAND)
function setChip(id: string, el: unknown) {
  if (el instanceof HTMLElement) chipEls.set(id, el)
}
</script>

<template>
  <section
    ref="root"
    class="agq @container relative min-w-0 rounded-xl text-[13px] leading-5"
    :aria-labelledby="`${uid}-title`"
  >
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <!-- Header -->
    <header class="agq-head agq-rule flex flex-wrap items-center gap-2 py-3 pr-3 pl-4">
      <div class="flex min-w-0 flex-1 basis-[200px] items-center gap-2">
        <UIcon name="i-hugeicons-queue-02" class="size-4 shrink-0 text-(--agq-accent-icon)" />
        <h3 :id="`${uid}-title`" class="m-0 max-w-full shrink-0 truncate text-[13px] font-medium text-highlighted">
          {{ title }}
        </h3>
        <span v-if="name" class="truncate text-(--agq-muted)">{{ name }}</span>
        <span v-if="activeLimit" class="agq-badge bg-(--agq-amber-bg) text-(--agq-amber)">
          <span class="agq-pulse size-1.5 rounded-full bg-current" />
          Rate limited · <span class="tabular-nums">{{ limitLeft }}s</span>
        </span>
        <span v-else-if="paused" class="agq-badge bg-(--agq-well) text-(--agq-muted)">
          <span class="size-1.5 rounded-full bg-current" />
          Paused
        </span>
        <span v-else class="agq-badge bg-(--agq-accent-bg) text-(--agq-accent)">
          <span class="size-1.5 rounded-full bg-current" />
          Live
        </span>
      </div>
      <div class="flex items-center gap-2">
        <button
          v-if="paused !== undefined"
          type="button"
          class="agq-raised flex h-7 items-center gap-1.5 rounded-md pr-2.5 pl-1.5 font-medium text-highlighted focus-visible:outline-2 focus-visible:outline-primary"
          :aria-pressed="paused"
          @click="emit('update:paused', !paused)"
        >
          <UIcon :name="paused ? 'i-hugeicons-play' : 'i-hugeicons-pause'" class="size-4 text-(--agq-icon)" />
          {{ paused ? 'Resume' : 'Pause' }}
        </button>
        <div v-if="onConcurrencyChange" class="agq-raised flex h-7 items-center rounded-md pr-0.5 pl-2.5">
          <button
            type="button"
            class="agq-step"
            aria-label="Remove a worker"
            :disabled="concurrency <= minConcurrency"
            @click="step(-1)"
          >
            <UIcon name="i-hugeicons-minus-sign" class="size-3.5" />
          </button>
          <output class="w-[18px] text-center font-medium text-highlighted tabular-nums" aria-live="polite" :aria-label="`${concurrency} workers`">{{ concurrency }}</output>
          <button
            type="button"
            class="agq-step"
            aria-label="Add a worker"
            :disabled="concurrency >= maxConcurrency"
            @click="step(1)"
          >
            <UIcon name="i-hugeicons-add-01" class="size-3.5" />
          </button>
        </div>
      </div>
    </header>

    <!-- Stats -->
    <dl class="agq-rule m-0 grid grid-cols-2 gap-y-3 py-3 @min-[600px]:grid-cols-4">
      <div class="agq-stat">
        <dt>Waiting</dt>
        <dd :class="overPressure && 'text-(--agq-amber)!'">
          {{ Math.round(shownWaiting) }}
        </dd>
      </div>
      <div class="agq-stat">
        <dt>Running</dt>
        <dd>{{ runningCount }}<span class="agq-unit">/{{ workers.length }}</span></dd>
      </div>
      <div class="agq-stat">
        <dt>Throughput</dt>
        <dd>{{ Math.round(shownThroughput) }}<span class="agq-unit">/min</span></dd>
      </div>
      <div class="agq-stat">
        <dt>Wait p95</dt>
        <dd>{{ waitP95 == null ? '–' : formatDuration(waitP95) }}</dd>
      </div>
    </dl>

    <!-- Flow -->
    <div
      class="agq-rule grid gap-4 px-4 pt-3.5 pb-[17px] @min-[600px]:grid-cols-[minmax(0,197fr)_minmax(0,387fr)_92px] @min-[600px]:gap-6"
      role="group"
      aria-label="Jobs"
      @keydown="onKey"
    >
      <div class="flex min-w-0 flex-col">
        <p class="agq-label">
          Queue <b>{{ queued.length }}</b>
        </p>
        <TransitionGroup tag="ul" name="agq-q" class="relative m-0 grid list-none gap-1 p-0">
          <li v-for="job in queued.slice(0, MAX_QUEUE)" :key="job.id" class="min-w-0">
            <button
              :ref="el => setEl(job.id, el)"
              type="button"
              class="agq-job agq-lift flex h-7 w-full items-center gap-1.5 rounded-md pr-2 pl-1.5 text-left focus-visible:outline-2 focus-visible:outline-primary"
              :class="`agq-k-${job.kind}`"
              :tabindex="tabStop === job.id ? 0 : -1"
              :aria-label="jobLabel(job)"
              :aria-expanded="pinned === job.id"
              aria-haspopup="dialog"
              @click="toggle(job)"
              @focus="focusId = job.id"
            >
              <span class="agq-tile" :class="job.icon && 'agq-tile-raised'">
                <UIcon :name="job.icon ?? KIND_ICON[job.kind]" class="size-[11px]" :class="job.icon ? job.iconClass : 'text-(--agq-k-fg)'" />
              </span>
              <span class="min-w-0 flex-1 truncate text-xs leading-4 text-(--agq-fg)" dir="auto">{{ job.name }}</span>
              <span v-if="(job.attempt ?? 1) > 1" class="shrink-0 rounded bg-(--agq-amber-bg) px-1 text-[10px] leading-4 font-medium text-(--agq-amber)">retry {{ job.attempt }}</span>
              <span v-else-if="job.priority === 'high'" class="agq-prio" aria-hidden="true"><UIcon name="i-hugeicons-arrow-up-02" class="size-2.5" /></span>
              <span class="shrink-0 text-xs leading-4 text-(--agq-muted) tabular-nums">{{ formatDuration(clock - job.enqueuedAt) }}</span>
            </button>
          </li>
        </TransitionGroup>
        <div
          v-if="queued.length > MAX_QUEUE"
          class="agq-well mt-1.5 min-h-12 flex-1 rounded-md p-2.5"
          :aria-label="`${queued.length - MAX_QUEUE} more waiting`"
          role="img"
        >
          <TransitionGroup tag="div" name="agq-chip" class="grid grid-cols-[repeat(10,12px)] content-start gap-[4.5px]">
            <span
              v-for="job in queued.slice(MAX_QUEUE)"
              :key="job.id"
              :ref="el => setChip(job.id, el)"
              class="agq-chip"
              :class="`agq-k-${job.kind}`"
              :title="job.name"
            />
          </TransitionGroup>
        </div>
        <p v-if="!queued.length" class="m-0 grid min-h-20 flex-1 place-items-center text-[13px] text-(--agq-faint)">
          Nothing waiting
        </p>
      </div>

      <div class="min-w-0">
        <p class="agq-label">
          Workers <b>{{ runningCount }}/{{ workers.length }}</b>
        </p>
        <ul class="m-0 grid list-none gap-1.5 p-0">
          <li
            v-for="w in workers"
            :key="w.id"
            class="agq-well flex h-10 min-w-0 items-center gap-2 rounded-lg pr-1.5 pl-2"
          >
            <span class="flex min-w-0 shrink-0 items-center gap-2 @min-[600px]:w-[139px]">
              <span class="agq-raised grid size-6 shrink-0 place-items-center rounded-[5px]" :title="w.name">
                <UIcon :name="w.icon ?? 'i-lucide-cpu'" class="size-3.5" :class="w.iconClass ?? 'text-highlighted'" />
              </span>
              <span class="hidden truncate leading-4 font-medium text-highlighted @min-[600px]:block" :title="w.detail ?? w.name">{{ w.name }}</span>
            </span>
            <div class="relative h-7 min-w-0 flex-1">
              <template v-for="job in [runningByWorker.get(w.id)]" :key="job?.id ?? 'idle'">
                <button
                  v-if="job"
                  :ref="el => setEl(job.id, el)"
                  type="button"
                  class="agq-bar agq-raised absolute inset-0 flex items-center gap-1.5 overflow-hidden rounded-md pr-2 pl-1.5 text-left focus-visible:outline-2 focus-visible:outline-primary"
                  :class="`agq-k-${job.kind}`"
                  :style="{ '--agq-p': progressOf(job) }"
                  :tabindex="tabStop === job.id ? 0 : -1"
                  :aria-label="jobLabel(job)"
                  :aria-expanded="pinned === job.id"
                  aria-haspopup="dialog"
                  @click="toggle(job)"
                  @focus="focusId = job.id"
                >
                  <span class="agq-fill" aria-hidden="true" />
                  <span class="agq-tile relative" :class="job.icon && 'agq-tile-raised'">
                    <UIcon :name="job.icon ?? KIND_ICON[job.kind]" class="size-[11px]" :class="job.icon ? job.iconClass : 'text-(--agq-k-fg)'" />
                  </span>
                  <span class="relative min-w-0 flex-1 truncate text-xs leading-4 text-(--agq-fg)" dir="auto">{{ job.name }}</span>
                  <span v-if="job.priority === 'high'" class="agq-prio relative" aria-hidden="true"><UIcon name="i-hugeicons-arrow-up-02" class="size-2.5" /></span>
                  <span class="relative shrink-0 text-xs leading-4 tabular-nums" :class="halted ? 'text-(--agq-muted)' : 'text-(--agq-k-fg)'">
                    {{ halted ? 'Paused' : job.startedAt != null ? formatDuration(clock - job.startedAt) : `${Math.round(progressOf(job) * 100)}%` }}
                  </span>
                </button>
                <span v-else class="agq-idle absolute inset-0 flex items-center rounded-md pl-2.5 text-xs text-(--agq-faint)">Idle</span>
              </template>
            </div>
          </li>
        </ul>
      </div>

      <div class="grid grid-cols-2 gap-2 @min-[600px]:grid-cols-1 @min-[600px]:grid-rows-[repeat(2,85px)] @min-[600px]:pt-[26px]">
        <div class="agq-well flex flex-col gap-[15px] rounded-lg p-3">
          <p class="agq-label m-0! gap-2!">
            <span ref="doneIcon" class="relative grid size-5 place-items-center rounded-[5px] bg-(--agq-ok-bg) text-(--agq-ok)">
              <UIcon name="i-hugeicons-tick-02" class="size-3" />
              <span v-if="doneBump" :key="doneBump" class="agq-ring" />
            </span>
            Done
          </p>
          <p :key="doneBump" class="agq-bump agq-count m-0 text-highlighted">
            {{ Math.round(shownDone).toLocaleString('en') }}
          </p>
        </div>
        <div class="agq-well flex flex-col gap-[15px] rounded-lg p-3">
          <p class="agq-label m-0! gap-2!">
            <span ref="failedIcon" class="relative grid size-5 place-items-center rounded-[5px] bg-(--agq-err-bg) text-(--agq-err)">
              <UIcon name="i-hugeicons-multiplication-sign" class="size-3" />
              <span v-if="failedBump" :key="failedBump" class="agq-ring" />
            </span>
            Failed
          </p>
          <p :key="failedBump" class="agq-bump agq-count m-0" :class="failedCount ? 'text-(--agq-err)' : 'text-highlighted'">
            {{ Math.round(shownFailed).toLocaleString('en') }}
          </p>
        </div>
      </div>
    </div>

    <!-- Depth chart -->
    <figure class="m-0 px-4 py-3">
      <figcaption class="agq-label">
        Queue depth
      </figcaption>
      <div class="pl-[26px]">
        <div class="relative h-28" role="img" :aria-label="chartSummary">
          <span class="agq-grid top-0 bg-(--agq-grid-top)" aria-hidden="true"><span>{{ Math.round(easedTop) }}</span></span>
          <span class="agq-grid top-full bg-(--agq-grid-bottom)" aria-hidden="true"><span>0</span></span>
          <span class="agq-grid top-1/2 bg-transparent" aria-hidden="true"><span>{{ Math.round(easedTop / 2) }}</span></span>
          <svg class="absolute inset-0 size-full overflow-visible" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient :id="`${uid}-area`" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="var(--agq-line)" stop-opacity="0" />
                <stop offset="1" stop-color="var(--agq-line)" stop-opacity="var(--agq-area)" />
              </linearGradient>
            </defs>
            <rect v-for="(r, i) in chart.limits" :key="i" :x="r.x" y="0" :width="r.w" height="100" fill="var(--agq-band)" opacity="0.07" />
            <path :d="chart.area" :fill="`url(#${uid}-area)`" />
            <path :d="chart.line" fill="none" stroke="var(--agq-line)" stroke-opacity="0.95" stroke-width="1.25" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
            <line
              v-if="backpressure != null && backpressure < chart.top"
              x1="0"
              x2="1000"
              :y1="chart.y(backpressure)"
              :y2="chart.y(backpressure)"
              stroke="var(--agq-dash)"
              stroke-dasharray="3 3"
              vector-effect="non-scaling-stroke"
            />
          </svg>
          <span
            class="absolute right-0 size-1.5 translate-x-1/2 -translate-y-1/2 rounded-full bg-(--agq-line) shadow-[0_0_0_3px_var(--agq-card)]"
            :style="{ top: `${chart.y(chart.last)}%` }"
            aria-hidden="true"
          />
        </div>
        <div class="mt-1.5 flex justify-between text-xs leading-4 text-(--agq-muted)" aria-hidden="true">
          <span>{{ Math.round(chart.span / 1000) }}s ago</span>
          <span>now</span>
        </div>
      </div>
    </figure>

    <!-- Finished jobs on their way to Done or Failed -->
    <div
      v-for="f in flights"
      :key="f.key"
      :ref="el => fly(el, f)"
      class="agq-raised pointer-events-none absolute z-10 flex origin-top-left items-center gap-1.5 overflow-hidden rounded-md pr-2 pl-1.5 text-xs leading-4"
      :class="f.ok ? 'agq-k-ok' : 'agq-k-err'"
      :style="{ top: `${f.from.top}px`, left: `${f.from.left}px`, width: `${f.from.width}px`, height: `${f.from.height}px`, '--agq-p': 1 }"
      aria-hidden="true"
    >
      <span class="agq-fill" />
      <span class="relative flex min-w-0 flex-1 items-center gap-1.5">
        <span class="agq-tile" :class="f.job.icon && 'agq-tile-raised'">
          <UIcon :name="f.job.icon ?? KIND_ICON[f.job.kind]" class="size-[11px]" :class="f.job.icon ? f.job.iconClass : 'text-(--agq-k-fg)'" />
        </span>
        <span class="min-w-0 flex-1 truncate text-(--agq-fg)">{{ f.job.name }}</span>
        <span v-if="f.job.priority === 'high'" class="agq-prio" aria-hidden="true"><UIcon name="i-hugeicons-arrow-up-02" class="size-2.5" /></span>
        <span class="shrink-0 text-(--agq-muted)">{{ f.ok ? 'Done' : 'Failed' }}</span>
      </span>
    </div>

    <!-- Pinned card -->
    <div
      v-if="pinnedJob"
      ref="cardRef"
      role="dialog"
      :aria-label="pinnedJob.name"
      tabindex="-1"
      class="agq-card agq-raised absolute z-20 rounded-xl p-3 text-[13px] shadow-lg outline-none"
      :style="{ top: `${cardPos.top}px`, left: `${cardPos.left}px`, width: `${cardPos.width}px` }"
      @keydown.esc.stop="close"
    >
      <div class="flex items-start gap-2">
        <span class="agq-tile size-6! rounded-md!" :class="[`agq-k-${pinnedJob.kind}`, pinnedJob.icon && 'agq-tile-raised']">
          <UIcon :name="pinnedJob.icon ?? KIND_ICON[pinnedJob.kind]" class="size-3.5" :class="pinnedJob.icon ? pinnedJob.iconClass : 'text-(--agq-k-fg)'" />
        </span>
        <div class="min-w-0 flex-1">
          <p class="m-0 font-medium text-highlighted" dir="auto">
            {{ pinnedJob.name }}
          </p>
          <p class="m-0 text-xs text-(--agq-muted)">
            {{ KIND_LABEL[pinnedJob.kind] }} · {{ pinnedJob.status }}
          </p>
        </div>
        <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="xs" aria-label="Close" @click="close" />
      </div>
      <dl class="mt-2.5 mb-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <template v-if="pinnedJob.status === 'queued'">
          <dt class="text-(--agq-muted)">
            Place
          </dt><dd class="m-0 text-(--agq-fg) tabular-nums">
            {{ queued.indexOf(pinnedJob) + 1 }} of {{ queued.length }}
          </dd>
        </template>
        <dt class="text-(--agq-muted)">
          Waited
        </dt><dd class="m-0 text-(--agq-fg) tabular-nums">
          {{ formatDuration((pinnedJob.startedAt ?? clock) - pinnedJob.enqueuedAt) }}
        </dd>
        <template v-if="pinnedJob.startedAt != null">
          <dt class="text-(--agq-muted)">
            Ran
          </dt><dd class="m-0 text-(--agq-fg) tabular-nums">
            {{ formatDuration((pinnedJob.endedAt ?? clock) - pinnedJob.startedAt) }}
          </dd>
        </template>
        <template v-if="pinnedJob.worker">
          <dt class="text-(--agq-muted)">
            Worker
          </dt><dd class="m-0 text-(--agq-fg)">
            {{ workers.find(w => w.id === pinnedJob!.worker)?.name ?? pinnedJob.worker }}
          </dd>
        </template>
        <dt class="text-(--agq-muted)">
          Priority
        </dt><dd class="m-0 text-(--agq-fg) capitalize">
          {{ pinnedJob.priority ?? 'normal' }}
        </dd>
        <template v-if="(pinnedJob.attempt ?? 1) > 1 || pinnedJob.maxAttempts">
          <dt class="text-(--agq-muted)">
            Attempt
          </dt><dd class="m-0 text-(--agq-fg) tabular-nums">
            {{ pinnedJob.attempt ?? 1 }}{{ pinnedJob.maxAttempts ? ` of ${pinnedJob.maxAttempts}` : '' }}
          </dd>
        </template>
      </dl>
      <p v-if="pinnedJob.detail" class="mt-2 mb-0 text-xs text-(--agq-muted)" dir="auto">
        {{ pinnedJob.detail }}
      </p>
      <p v-if="pinnedJob.error" class="mt-2 mb-0 text-xs text-(--agq-err)" dir="auto">
        {{ pinnedJob.error }}
      </p>
      <div v-if="(onPromote && pinnedJob.status === 'queued') || (onCancel && (pinnedJob.status === 'queued' || pinnedJob.status === 'running'))" class="mt-3 flex gap-2">
        <UButton
          v-if="onPromote && pinnedJob.status === 'queued'"
          label="Move to front"
          icon="i-lucide-arrow-up-to-line"
          color="neutral"
          variant="outline"
          size="xs"
          @click="onPromote(pinnedJob)"
        />
        <UButton
          v-if="onCancel"
          label="Cancel"
          color="error"
          variant="soft"
          size="xs"
          @click="onCancel(pinnedJob); close()"
        />
      </div>
    </div>
  </section>
</template>

<style>
.agq {
  --agq-card: var(--ui-bg);
  --agq-fg: rgb(0 0 0 / 0.88);
  --agq-muted: rgb(0 0 0 / 0.45);
  --agq-faint: rgb(0 0 0 / 0.27);
  --agq-icon: rgb(0 0 0 / 0.45);
  --agq-divider: rgb(0 0 0 / 0.06);
  --agq-well: rgb(0 0 0 / 0.02);
  --agq-well-ring: rgb(0 0 0 / 0.06);
  --agq-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --agq-lift: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.06), 0 2px 6px -3px rgb(0 0 0 / 0.08);
  --agq-accent: rgb(0 96 226 / 0.77);
  --agq-accent-icon: rgb(0 96 226 / 0.77);
  --agq-accent-bg: rgb(0 119 255 / 0.1);
  --agq-amber: #b25e00;
  --agq-amber-bg: rgb(255 156 0 / 0.16);
  --agq-band: #e6c24d;
  --agq-ok: rgb(0 125 46 / 0.88);
  --agq-ok-bg: rgb(0 164 51 / 0.1);
  --agq-err: rgb(215 36 0 / 0.86);
  --agq-err-bg: rgb(245 43 0 / 0.094);
  --agq-line: #a651f0;
  --agq-area: 0.14;
  --agq-dash: rgb(0 0 0 / 0.27);
  --agq-hatch: rgb(0 0 0 / 0.035);
  --agq-grid-top: rgb(0 0 0 / 0.06);
  --agq-grid-bottom: rgb(0 0 0 / 0.1);
  /* Per kind: tint, its fill and ring strength, and the text color on it */
  --agq-llm: #a651f0; --agq-llm-fg: #8a35d6;
  --agq-tool: #14b3f0; --agq-tool-fg: #08658c;
  --agq-agent: #000; --agq-agent-fg: rgb(0 0 0 / 0.6);
  --agq-human: #0077ff; --agq-human-fg: rgb(0 96 226 / 0.77);
  --agq-okk: #00a433; --agq-errk: #f52b00;
  --agq-bg-a: 10%; --agq-ring-a: 30%; --agq-chip-a: 22%;
  background: var(--agq-card);
  color: var(--agq-fg);
  box-shadow: var(--agq-raise);
}
.dark .agq, [data-theme="dark"] .agq {
  --agq-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --agq-fg: rgb(255 255 255 / 0.9);
  --agq-muted: rgb(255 255 255 / 0.45);
  --agq-faint: rgb(255 255 255 / 0.28);
  --agq-icon: rgb(255 255 255 / 0.55);
  --agq-divider: rgb(255 255 255 / 0.08);
  --agq-well: rgb(255 255 255 / 0.024);
  --agq-well-ring: rgb(255 255 255 / 0.08);
  --agq-raise: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --agq-lift: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 1px 2px rgb(0 0 0 / 0.4), 0 2px 6px -3px rgb(0 0 0 / 0.5);
  --agq-accent: #70b8ff;
  --agq-accent-icon: #4fb0fe;
  --agq-accent-bg: rgb(0 119 255 / 0.227);
  --agq-amber: #ffb35c;
  --agq-amber-bg: rgb(251 106 0 / 0.145);
  --agq-band: #ffb35c;
  --agq-ok: #5fc88a;
  --agq-ok-bg: rgb(0 240 74 / 0.12);
  --agq-err: #ff8a7a;
  --agq-err-bg: rgb(255 53 35 / 0.17);
  --agq-line: #b98af0;
  --agq-area: 0.22;
  --agq-dash: rgb(255 255 255 / 0.28);
  --agq-hatch: rgb(255 255 255 / 0.035);
  --agq-grid-top: rgb(255 255 255 / 0.08);
  --agq-grid-bottom: rgb(255 255 255 / 0.12);
  --agq-llm: #b98af0; --agq-llm-fg: #d1b3f5;
  --agq-tool: #5cc6ee; --agq-tool-fg: #5cc6ee;
  --agq-agent: #fff; --agq-agent-fg: rgb(255 255 255 / 0.7);
  --agq-human: #4fb0fe; --agq-human-fg: #70b8ff;
  --agq-okk: #7dcf9f; --agq-errk: #ff8a7a;
  --agq-bg-a: 16%; --agq-ring-a: 38%; --agq-chip-a: 34%;
}
.agq-k-llm { --agq-k: var(--agq-llm); --agq-k-fg: var(--agq-llm-fg); }
.agq-k-tool { --agq-k: var(--agq-tool); --agq-k-fg: var(--agq-tool-fg); --agq-bg-a: 13%; --agq-ring-a: 34%; }
.agq-k-agent { --agq-k: var(--agq-agent); --agq-k-fg: var(--agq-agent-fg); --agq-bg-a: 7%; --agq-ring-a: 14%; --agq-chip-a: 12%; }
.agq-k-human { --agq-k: var(--agq-human); --agq-k-fg: var(--agq-human-fg); }
.agq-k-ok { --agq-k: var(--agq-okk); --agq-k-fg: var(--agq-ok); --agq-bg-a: 12%; --agq-ring-a: 36%; }
.agq-k-err { --agq-k: var(--agq-errk); --agq-k-fg: var(--agq-err); --agq-bg-a: 14%; --agq-ring-a: 36%; }
.agq-rule { border-bottom: 1px solid var(--agq-divider); }
.agq-raised { background: var(--agq-card); box-shadow: var(--agq-raise); }
.agq-lift { background: var(--agq-card); box-shadow: var(--agq-lift); }
.agq-well { background: var(--agq-well); box-shadow: inset 0 0 0 0.5px var(--agq-well-ring); }
.agq-badge {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 5px;
  height: 20px;
  padding: 0 7px;
  border-radius: 5px;
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
}
.agq-step {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 4px;
  color: var(--agq-icon);
}
.agq-step:hover:not(:disabled) { color: var(--ui-text-highlighted); background: var(--agq-well); }
.agq-step:disabled { opacity: 0.4; }
.agq-step:focus-visible { outline: 2px solid var(--ui-primary); }
.agq-stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0 16px;
  min-width: 0;
}
.agq-stat:first-child { padding-left: 22px; }
.agq-stat:last-child { padding-right: 10px; }
.agq-stat + .agq-stat { border-left: 1px solid var(--agq-divider); }
.agq-stat:nth-child(3) { border-left: 0; }
@container (min-width: 600px) { .agq-stat:nth-child(3) { border-left: 1px solid var(--agq-divider); } }
.agq-stat dt, .agq-label {
  font-size: 10px;
  line-height: 16px;
  font-weight: 500;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  color: var(--agq-muted);
}
.agq-stat dd {
  margin: 0;
  font-size: 15px;
  line-height: 24px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--agq-fg);
}
.agq-unit { margin-left: 1px; font-size: 13px; color: var(--agq-muted); }
.agq-label { margin: 0 0 10px; --icon-stroke: 2.4; }
.agq-head { --icon-stroke: 1.8; }
p.agq-label { display: flex; align-items: center; gap: 6px; }
.agq-label b { font-size: 12px; font-weight: 500; letter-spacing: 0; color: var(--agq-fg); }
.agq-count { font-size: 20px; line-height: 28px; font-weight: 500; letter-spacing: -0.2px; font-variant-numeric: tabular-nums; }
.agq-tile {
  --icon-stroke: 2;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  border-radius: 4px;
  background: color-mix(in oklab, var(--agq-k) var(--agq-bg-a), transparent);
}
.agq-tile-raised { background: var(--agq-card); box-shadow: var(--agq-raise); }
.agq-fill {
  position: absolute;
  inset: 0 auto 0 0;
  width: calc(var(--agq-p) * 100%);
  border-radius: 6px;
  background: color-mix(in oklab, var(--agq-k) var(--agq-bg-a), transparent);
  box-shadow: inset 0 0 0 0.5px color-mix(in oklab, var(--agq-k) var(--agq-ring-a), transparent);
  transition: width 400ms cubic-bezier(0.22, 1, 0.36, 1);
}
.agq-idle {
  box-shadow: inset 0 0 0 0.5px var(--agq-well-ring);
  background: repeating-linear-gradient(-45deg, transparent 0 9px, var(--agq-hatch) 9px 10px);
}
.agq-prio {
  --icon-stroke: 2.8;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  border-radius: 4px;
  background: var(--agq-amber-bg);
  color: var(--agq-amber);
}
.agq-chip {
  width: 12px;
  height: 12px;
  border-radius: 3px;
  background: color-mix(in oklab, var(--agq-k) var(--agq-chip-a), transparent);
  box-shadow: inset 0 0 0 0.5px color-mix(in oklab, var(--agq-k) var(--agq-ring-a), transparent);
}
.agq-grid {
  position: absolute;
  left: -6px;
  right: 0;
  height: 1px;
}
.agq-grid > span {
  position: absolute;
  right: calc(100% + 8px);
  top: -8px;
  font-size: 12px;
  line-height: 16px;
  color: var(--agq-muted);
  font-variant-numeric: tabular-nums;
}
.agq-ring {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: 0 0 0 1px currentColor;
  opacity: 0;
  animation: agq-ring 600ms ease-out;
}
.agq-bump { animation: agq-bump 420ms cubic-bezier(0.22, 1, 0.36, 1); }
.agq-pulse { animation: agq-pulse 1.4s ease-in-out infinite; }
.agq-card { animation: agq-pop 220ms cubic-bezier(0.22, 1, 0.36, 1); }
.agq-q-enter-from { opacity: 0; transform: translateY(6px); }
.agq-q-enter-active, .agq-q-move { transition: all 420ms cubic-bezier(0.22, 1, 0.36, 1); }
.agq-q-leave-active { display: none; }
.agq-chip-enter-from { opacity: 0; transform: scale(0.4); }
.agq-chip-enter-active { transition: all 300ms cubic-bezier(0.22, 1, 0.36, 1); }
.agq-chip-leave-active { display: none; }
@keyframes agq-bump { from { transform: translateY(3px); opacity: 0.4; } }
@keyframes agq-pulse { 50% { opacity: 0.35; } }
@keyframes agq-pop { from { opacity: 0; transform: translateY(-4px) scale(0.98); } }
@keyframes agq-ring { from { opacity: 0.9; transform: scale(1); } to { opacity: 0; transform: scale(1.6); } }
@media (prefers-reduced-motion: reduce) {
  .agq *, .agq *::before, .agq *::after { animation: none !important; transition: none !important; }
}
</style>

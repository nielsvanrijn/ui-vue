<script lang="ts">
import type { PipeLogo } from './decision-pipeline'

export type { PipeAction, PipeKind, PipeLogo, PipePerson, PipeResult, PipeRun, PipeStep } from './decision-pipeline'

type NodeState = 'waiting' | 'working' | 'done' | 'skipped'
interface Seg { d: string, from: [number, number], to: [number, number], label: { x: number, y: number, mode: 'above' | 'on' | 'beside' } }

const TRAVEL = 520
const WORK = 760
const ACT = 620
const HOLD = 3400
/** Where the line meets a card, from its top – level with the card's body */
const LINE_Y = 74
const GAP_X = 80
const GAP_Y = 72
const GAP_STACK = 56

function logoStyle(logo?: PipeLogo) {
  return logo?.color ? { background: logo.color } : undefined
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { formatCost, formatMs, KINDS, type PipeResult, type PipeRun, type PipeStep } from './decision-pipeline'

const props = withDefaults(defineProps<{
  steps: PipeStep[]
  runs: PipeRun[]
  /** Plays the runs one after another; reduced motion shows each one finished */
  autoPlay?: boolean
}>(), { autoPlay: true })

const emit = defineEmits<{ done: [run: PipeRun] }>()

const runIndex = ref(0)
const run = computed<PipeRun | undefined>(() => props.runs[runIndex.value % Math.max(1, props.runs.length)])
/** Index of the node being worked on; equal to the node count once the run is through */
const cursor = ref(0)
const phase = ref<'travel' | 'work'>('travel')
const paused = ref(!props.autoPlay)
const openTray = ref<number | null>(null)
const announce = ref('')
const reduced = ref(false)

const count = computed(() => props.steps.length + 2)
const resultOf = (i: number): PipeResult | undefined => {
  const step = props.steps[i - 1]
  return step ? run.value?.results[step.id] : undefined
}

function stateOf(i: number): NodeState {
  if (i === 0) return 'done'
  const skipped = i <= props.steps.length && !resultOf(i)
  if (i < cursor.value) return skipped ? 'skipped' : 'done'
  if (i === cursor.value && phase.value === 'work') return skipped ? 'skipped' : 'working'
  return 'waiting'
}

/** What leaves node i: the wire on the line after it */
function wireOf(i: number): string | undefined {
  if (i === 0) return 'text'
  const r = resultOf(i)
  return r ? (r.wire ?? r.value) : undefined
}
/** The last value handed into node i */
function incoming(i: number): string | undefined {
  for (let k = i - 1; k >= 0; k--) {
    const w = wireOf(k)
    if (w) return w
  }
}

const totals = computed(() => {
  const list = props.steps.map(s => run.value?.results[s.id]).filter((r): r is PipeResult => !!r)
  return { calls: list.length, ms: list.reduce((a, r) => a + r.ms, 0), cost: list.reduce((a, r) => a + r.cost, 0) }
})

// Playback – one timer at a time, held while paused or while a tray is open
let timer: ReturnType<typeof setTimeout> | undefined
let pending: (() => void) | undefined
let pendingMs = 0
function later(fn: () => void, ms: number) {
  clearTimeout(timer)
  pending = fn
  pendingMs = ms
  if (!paused.value && openTray.value === null) timer = setTimeout(() => {
    pending = undefined
    fn()
  }, ms)
}
function resume() {
  clearTimeout(timer)
  if (pending && !paused.value && openTray.value === null) later(pending, pendingMs)
}

function startRun() {
  announce.value = ''
  if (reduced.value) {
    finish()
    return
  }
  cursor.value = 1
  phase.value = 'travel'
  later(work, TRAVEL)
}
function work() {
  phase.value = 'work'
  const i = cursor.value
  const isAction = i === count.value - 1
  const skipped = !isAction && !resultOf(i)
  later(next, skipped ? 260 : isAction ? ACT : WORK)
}
function next() {
  cursor.value += 1
  if (cursor.value >= count.value) {
    finish()
    return
  }
  phase.value = 'travel'
  later(work, TRAVEL)
}
function finish() {
  cursor.value = count.value
  phase.value = 'travel'
  const r = run.value
  if (!r) return
  const t = totals.value
  announce.value = `${r.title}: ${r.action.label}, ${r.action.status} – ${t.calls} call${t.calls === 1 ? '' : 's'} in ${formatMs(t.ms)} for ${formatCost(t.cost)}`
  emit('done', r)
  if (props.runs.length) later(() => go(1), reduced.value ? HOLD + 1600 : HOLD)
}

function go(delta: number) {
  const n = props.runs.length
  if (!n) return
  runIndex.value = (runIndex.value + delta + n) % n
  openTray.value = null
  if (paused.value) {
    // Stepping while paused shows each run finished
    clearTimeout(timer)
    pending = undefined
    finish()
  }
  else {
    startRun()
  }
}

function togglePause() {
  paused.value = !paused.value
  if (paused.value) clearTimeout(timer)
  else resume()
}

watch(openTray, (v) => {
  if (v === null) resume()
  else clearTimeout(timer)
})
watch(() => props.runs, () => {
  runIndex.value = 0
  if (paused.value) finish()
  else startRun()
})
watch(() => props.autoPlay, (on) => {
  paused.value = !on
  if (on) resume()
  else clearTimeout(timer)
})

// Layout – three cards a row, stacked under 720px; the lines are measured from the cards
const root = ref<HTMLElement>()
const grid = ref<HTMLElement>()
const cards = ref<HTMLElement[]>([])
const stacked = ref(false)
const segs = ref<Seg[]>([])
const box = ref({ w: 0, h: 0 })

function setCard(el: unknown, i: number) {
  if (el) cards.value[i] = el as HTMLElement
}

function measure() {
  const g = grid.value
  if (!g) return
  stacked.value = (root.value?.clientWidth ?? 0) < 720
  const base = g.getBoundingClientRect()
  box.value = { w: base.width, h: base.height }
  const rects = cards.value.slice(0, count.value).map((el) => {
    const r = el.getBoundingClientRect()
    return { l: r.left - base.left, r: r.right - base.left, t: r.top - base.top, b: r.bottom - base.top }
  })
  const out: Seg[] = []
  for (let i = 0; i < rects.length - 1; i++) {
    const a = rects[i]!
    const b = rects[i + 1]!
    const acx = (a.l + a.r) / 2
    const bcx = (b.l + b.r) / 2
    if (stacked.value) {
      const x = a.l + 36
      out.push({ d: `M${x} ${a.b}V${b.t}`, from: [x, a.b], to: [x, b.t], label: { x: x + 12, y: (a.b + b.t) / 2, mode: 'beside' } })
    }
    else if (Math.abs(a.t - b.t) < 4) {
      const y = a.t + LINE_Y
      out.push({ d: `M${a.r} ${y}H${b.l}`, from: [a.r, y], to: [b.l, y], label: { x: (a.r + b.l) / 2, y: y - 15, mode: 'above' } })
    }
    else {
      const my = (a.b + b.t) / 2
      const r = Math.min(12, Math.abs(acx - bcx) / 2, (b.t - a.b) / 2)
      const s = bcx < acx ? -1 : 1
      const d = `M${acx} ${a.b}V${my - r}Q${acx} ${my} ${acx + s * r} ${my}H${bcx - s * r}Q${bcx} ${my} ${bcx} ${my + r}V${b.t}`
      out.push({ d, from: [acx, a.b], to: [bcx, b.t], label: { x: (acx + bcx) / 2, y: my, mode: 'on' } })
    }
  }
  segs.value = out
}

let ro: ResizeObserver | undefined
let mq: MediaQueryList | undefined
const onMq = () => (reduced.value = !!mq?.matches)
onMounted(() => {
  mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  reduced.value = mq.matches
  mq.addEventListener('change', onMq)
  ro = new ResizeObserver(() => measure())
  if (root.value) ro.observe(root.value)
  if (grid.value) ro.observe(grid.value)
  nextTick(measure)
  if (paused.value) finish()
  else startRun()
  document.addEventListener('pointerdown', onOutside)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  ro?.disconnect()
  mq?.removeEventListener('change', onMq)
  document.removeEventListener('pointerdown', onOutside)
})

/** Row of each card, to grow its tray above (top row) or below */
const rowOf = (i: number) => (stacked.value ? 99 : Math.floor(i / 3))

// Connector k joins node k and k + 1
const lineOn = (k: number) => stateOf(k) === 'done' || stateOf(k) === 'skipped'
const traveling = (k: number) => cursor.value === k + 1 && phase.value === 'travel' && !reduced.value
const labelShown = (k: number) => lineOn(k) && !traveling(k) && !!wireOf(k)
const endLit = (k: number) => cursor.value === k + 1 && !reduced.value

function toggleTray(i: number) {
  openTray.value = openTray.value === i ? null : i
}
function onOutside(e: PointerEvent) {
  if (openTray.value === null) return
  const el = cards.value[openTray.value]
  if (el && !el.contains(e.target as Node)) openTray.value = null
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && openTray.value !== null) {
    const el = cards.value[openTray.value]
    openTray.value = null
    el?.querySelector<HTMLElement>('[data-dpl-trigger]')?.focus()
  }
}

const STATUS: Record<NodeState, string> = { waiting: 'waiting', working: 'working', done: 'done', skipped: 'skipped' }
function nodeLabel(i: number) {
  if (i === count.value - 1) return `${run.value?.action.label ?? 'Action'}: ${STATUS[stateOf(i)]}${stateOf(i) === 'done' ? `, ${run.value?.action.status}` : ''}`
  const step = props.steps[i - 1]!
  const r = resultOf(i)
  return `${step.label}: ${STATUS[stateOf(i)]}${stateOf(i) === 'done' && r ? `, ${r.value}` : ''}`
}

/** Where the blue fill of a working card comes in from */
const fillFrom = (i: number) => (stacked.value ? 'top' : i % 3 === 0 ? 'top' : 'left')
</script>

<template>
  <div ref="root" class="dpl relative w-full min-w-0 text-[13px] text-default" role="group" :aria-label="run ? `Decision pipeline: ${run.title}` : 'Decision pipeline'" @keydown="onKey">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <div
      ref="grid"
      class="relative grid"
      :style="stacked
        ? { gridTemplateColumns: 'minmax(0,1fr)', rowGap: `${GAP_STACK}px` }
        : { gridTemplateColumns: 'repeat(3,minmax(0,1fr))', columnGap: `${GAP_X}px`, rowGap: `${GAP_Y}px` }"
    >
      <!-- Lines -->
      <svg class="pointer-events-none absolute inset-0 z-[1] overflow-visible" :width="box.w" :height="box.h" aria-hidden="true">
        <g v-for="(s, k) in segs" :key="`${k}-${stacked}`">
          <path :d="s.d" fill="none" class="dpl-line" stroke-width="1.5" />
          <path v-if="traveling(k)" :key="`t-${runIndex}-${k}`" :d="s.d" fill="none" class="dpl-light" stroke-width="2" pathLength="1" stroke-linecap="round" />
          <circle :cx="s.from[0]" :cy="s.from[1]" r="4" class="dpl-dot" :data-on="lineOn(k) || undefined" />
          <circle :cx="s.to[0]" :cy="s.to[1]" r="4" class="dpl-dot" :data-on="endLit(k) || undefined" />
        </g>
      </svg>
      <template v-for="(s, k) in segs" :key="`l-${k}`">
        <span
          v-if="labelShown(k)"
          :key="`l-${runIndex}-${k}`"
          class="dpl-wire"
          :class="`dpl-wire-${s.label.mode}`"
          :style="{ left: `${s.label.x}px`, top: `${s.label.y}px` }"
          aria-hidden="true"
        >{{ wireOf(k) }}</span>
      </template>

      <!-- Input -->
      <div :ref="el => setCard(el, 0)" class="dpl-card">
        <span class="dpl-face" aria-hidden="true" />
        <div class="flex items-center gap-3 px-3 pt-3 pb-2.5">
          <span class="dpl-tile" :style="logoStyle(run?.source?.logo)" :data-brand="run?.source?.logo?.color ? '' : undefined">
            <slot name="source-logo" :run="run">
              <UIcon :name="run?.source?.logo?.icon ?? 'i-lucide-inbox'" class="size-4" />
            </slot>
          </span>
          <span class="min-w-0 flex-1 leading-tight">
            <span class="block truncate font-medium text-highlighted">{{ run?.source?.name ?? 'Request' }}</span>
            <span class="block truncate text-[12px] text-muted">Input</span>
          </span>
          <button
            type="button"
            class="dpl-icon-btn"
            :aria-label="paused ? 'Play the runs' : 'Pause the runs'"
            :aria-pressed="paused"
            @click="togglePause"
          >
            <svg viewBox="0 0 16 16" class="size-3.5" fill="currentColor" aria-hidden="true">
              <path v-if="paused" d="M5 3.2v9.6c0 .5.6.8 1 .5l7-4.8a.6.6 0 0 0 0-1L6 2.7c-.4-.3-1 0-1 .5Z" />
              <template v-else><rect x="4" y="3" width="2.6" height="10" rx=".8" /><rect x="9.4" y="3" width="2.6" height="10" rx=".8" /></template>
            </svg>
          </button>
        </div>
        <Transition name="dpl-tray">
          <div v-if="paused && runs.length > 1" class="dpl-tray" :data-side="stacked ? 'below' : 'above'">
            <div class="flex items-center justify-center gap-2 text-[12px] text-muted tabular-nums">
              <button type="button" class="dpl-icon-btn size-6" aria-label="Previous run" @click="go(-1)">
                <UIcon name="i-lucide-chevron-left" class="size-4" />
              </button>
              <span aria-live="polite">{{ (runIndex % runs.length) + 1 }} / {{ runs.length }}</span>
              <button type="button" class="dpl-icon-btn size-6" aria-label="Next run" @click="go(1)">
                <UIcon name="i-lucide-chevron-right" class="size-4" />
              </button>
            </div>
          </div>
        </Transition>
        <div class="dpl-body mx-1.5 mb-1.5 flex-1">
          <Transition name="dpl-blur" mode="out-in">
            <div :key="run?.id" class="min-w-0">
              <p class="m-0 truncate font-medium text-highlighted">
                {{ run?.title }}
              </p>
              <p v-if="run?.text" class="m-0 mt-1 line-clamp-2 text-default/90">
                {{ run.text }}
              </p>
            </div>
          </Transition>
        </div>
      </div>

      <!-- Steps -->
      <div
        v-for="(step, si) in steps"
        :key="step.id"
        :ref="el => setCard(el, si + 1)"
        class="dpl-card"
        :data-state="stateOf(si + 1)"
        :data-from="fillFrom(si + 1)"
        :data-open="openTray === si + 1 || undefined"
      >
        <span class="dpl-face" aria-hidden="true" />
        <div class="flex items-center gap-3 px-3 pt-3 pb-2.5">
          <span class="dpl-tile dpl-dim">
            <UIcon :name="step.icon ?? KINDS[step.kind]?.icon ?? 'i-lucide-sparkles'" class="size-4" />
          </span>
          <span class="min-w-0 flex-1 leading-tight">
            <button
              type="button"
              data-dpl-trigger
              class="dpl-trigger block w-full truncate text-left font-medium text-highlighted"
              :aria-expanded="openTray === si + 1"
              :aria-label="nodeLabel(si + 1)"
              @click="toggleTray(si + 1)"
            >{{ step.label }}</button>
            <span class="dpl-dim block truncate text-[12px] text-muted">{{ KINDS[step.kind]?.sub ?? 'Step' }}</span>
          </span>
          <span class="dpl-status" aria-hidden="true">
            <UIcon v-if="stateOf(si + 1) === 'done'" name="i-lucide-check" class="dpl-pop size-4 text-success" />
            <UIcon v-else-if="stateOf(si + 1) === 'working'" name="i-lucide-loader-circle" class="dpl-spin size-4 text-(--ui-dpl-on)" />
            <span v-else-if="stateOf(si + 1) === 'skipped'" class="text-xs text-dimmed">Skipped</span>
            <span v-else class="size-1.5 rounded-full bg-accented" />
          </span>
        </div>

        <div class="dpl-body dpl-grid mx-1.5 flex-1">
          <span class="dpl-dim text-[11px] text-muted">Asks</span>
          <span class="dpl-dim truncate text-highlighted">{{ resultOf(si + 1)?.ask ?? step.ask ?? '—' }}</span>
          <span class="dpl-dim text-[11px] text-muted">Answer</span>
          <span class="flex min-w-0 items-center gap-2">
            <template v-if="stateOf(si + 1) === 'done'">
              <span :key="`${runIndex}-v`" class="dpl-in min-w-0 flex-1 truncate font-medium text-highlighted">
                {{ resultOf(si + 1)!.value }}
                <span v-if="resultOf(si + 1)!.missing?.length" class="text-[12px] font-normal text-warning"> · no {{ resultOf(si + 1)!.missing!.join(', ') }}</span>
              </span>
              <span v-if="resultOf(si + 1)!.score != null" :key="`${runIndex}-s`" class="dpl-in dpl-score">{{ resultOf(si + 1)!.score!.toFixed(2) }}</span>
            </template>
            <span v-else-if="stateOf(si + 1) === 'skipped'" class="text-dimmed">Not needed</span>
            <span v-else class="dpl-skel" />
          </span>
        </div>
        <div class="flex items-center justify-between px-3 py-2.5 text-[11px] text-muted tabular-nums">
          <template v-if="stateOf(si + 1) === 'done'">
            <span :key="`${runIndex}-ms`" class="dpl-in">{{ formatMs(resultOf(si + 1)!.ms) }}</span>
            <span :key="`${runIndex}-c`" class="dpl-in">{{ formatCost(resultOf(si + 1)!.cost) }}</span>
          </template>
          <span v-else class="text-dimmed">–</span>
        </div>

        <Transition name="dpl-tray">
          <div v-if="openTray === si + 1" class="dpl-tray" :data-side="rowOf(si + 1) === 0 ? 'above' : 'below'" role="region" :aria-label="`${step.label} values`">
            <dl class="dpl-io m-0">
              <dt>Got</dt>
              <dd>{{ incoming(si + 1) ?? '—' }}</dd>
              <dt>Hands on</dt>
              <dd>{{ stateOf(si + 1) === 'done' ? wireOf(si + 1) : stateOf(si + 1) === 'skipped' ? 'nothing – skipped' : '…' }}</dd>
            </dl>
          </div>
        </Transition>
      </div>

      <!-- Action -->
      <div
        v-if="run"
        :ref="el => setCard(el, count - 1)"
        class="dpl-card"
        :data-state="stateOf(count - 1)"
        :data-from="fillFrom(count - 1)"
        :data-open="openTray === count - 1 || undefined"
      >
        <span class="dpl-face" aria-hidden="true" />
        <div class="flex items-center gap-3 px-3 pt-3 pb-2.5">
          <span v-if="run.action.person" class="dpl-tile rounded-full! text-xs font-medium text-white" :style="{ background: run.action.person.color ?? '#737373' }">
            {{ run.action.person.initials ?? run.action.person.name.slice(0, 1) }}
          </span>
          <span v-else class="dpl-tile" :style="logoStyle(run.action.logo)" :data-brand="run.action.logo?.color ? '' : undefined">
            <slot name="action-logo" :run="run">
              <UIcon :name="run.action.logo?.icon ?? 'i-lucide-zap'" class="size-4" />
            </slot>
          </span>
          <span class="min-w-0 flex-1 leading-tight">
            <button
              type="button"
              data-dpl-trigger
              class="dpl-trigger block w-full truncate text-left font-medium text-highlighted"
              :aria-expanded="openTray === count - 1"
              :aria-label="nodeLabel(count - 1)"
              @click="toggleTray(count - 1)"
            >{{ run.action.label }}</button>
            <span class="dpl-dim block truncate text-[12px] text-muted">{{ run.action.via ?? run.action.person?.name ?? 'Action' }}</span>
          </span>
          <span class="dpl-status" aria-hidden="true">
            <UIcon v-if="stateOf(count - 1) === 'done'" name="i-lucide-check" class="dpl-pop size-4 text-success" />
            <UIcon v-else-if="stateOf(count - 1) === 'working'" name="i-lucide-loader-circle" class="dpl-spin size-4 text-(--ui-dpl-on)" />
            <span v-else class="size-1.5 rounded-full bg-accented" />
          </span>
        </div>
        <div class="dpl-body dpl-grid mx-1.5 flex-1">
          <span class="dpl-dim text-[11px] text-muted">Result</span>
          <span class="min-w-0">
            <span v-if="stateOf(count - 1) === 'done'" :key="`${runIndex}-r`" class="dpl-in block truncate font-medium text-highlighted">{{ run.action.status }}</span>
            <span v-else class="dpl-skel" />
          </span>
          <span class="dpl-dim text-[11px] text-muted">Calls</span>
          <span class="min-w-0">
            <span v-if="stateOf(count - 1) !== 'waiting'" :key="`${runIndex}-n`" class="dpl-in block truncate text-highlighted">{{ totals.calls }} model call{{ totals.calls === 1 ? '' : 's' }}</span>
            <span v-else class="dpl-skel" />
          </span>
        </div>
        <div class="flex items-center justify-between px-3 py-2.5 text-[11px] text-muted tabular-nums">
          <template v-if="stateOf(count - 1) !== 'waiting'">
            <span :key="`${runIndex}-tm`" class="dpl-in">{{ formatMs(totals.ms) }} total</span>
            <span :key="`${runIndex}-tc`" class="dpl-in">{{ formatCost(totals.cost) }}</span>
          </template>
          <span v-else class="text-dimmed">–</span>
        </div>
        <Transition name="dpl-tray">
          <div v-if="openTray === count - 1" class="dpl-tray" :data-side="rowOf(count - 1) === 0 ? 'above' : 'below'" role="region" :aria-label="`${run.action.label} values`">
            <dl class="dpl-io m-0">
              <dt>Got</dt>
              <dd>{{ incoming(count - 1) ?? '—' }}</dd>
              <dt>Did</dt>
              <dd>{{ stateOf(count - 1) === 'done' ? run.action.status : '…' }}</dd>
            </dl>
          </div>
        </Transition>
      </div>
    </div>
  </div>
</template>

<style>
.dpl {
  --ui-dpl-line: #b9ddf9;
  --ui-dpl-on: #0b84f3;
  --ui-dpl-soft: #e7f2fd;
  --ui-dpl-text: #0a6fd1;
  --ui-dpl-fill: rgb(11 132 243 / 0.13);
}
.dark .dpl,
[data-theme='dark'] .dpl {
  --ui-dpl-line: #1f4567;
  --ui-dpl-on: #3d9ff5;
  --ui-dpl-soft: #142f4a;
  --ui-dpl-text: #55acf6;
  --ui-dpl-fill: rgb(61 159 245 / 0.16);
}
.dpl-card {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  border-radius: 0.875rem;
  isolation: isolate;
}
.dpl-face {
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border), 0 1px 2px rgb(0 0 0 / 0.03);
  transition: box-shadow 150ms;
}
.dpl-card[data-open] { z-index: 2; }
.dpl-card::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  opacity: 0;
  pointer-events: none;
  background: radial-gradient(120% 90% at 0% 50%, var(--ui-dpl-fill), transparent 70%);
  transition: opacity 500ms ease;
}
.dpl-card[data-from='top']::after { background: radial-gradient(110% 110% at 50% 0%, var(--ui-dpl-fill), transparent 70%); }
.dpl-card[data-state='working']::after { opacity: 1; animation: dpl-fill 700ms cubic-bezier(0.22, 1, 0.36, 1); }
.dpl-tile {
  display: grid;
  place-items: center;
  width: 1.875rem;
  height: 1.875rem;
  flex-shrink: 0;
  border-radius: 0.5rem;
  background: var(--ui-bg);
  color: var(--ui-text-highlighted);
  box-shadow: 0 0 0 1px var(--ui-border);
  transition: opacity 300ms;
}
.dpl-tile[data-brand] { color: #fff; box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.06), 0 0 0 3px var(--ui-bg), 0 0 0 4px var(--ui-border); }
.dpl-body {
  position: relative;
  border-radius: 0.625rem;
  background: var(--ui-bg-muted);
  box-shadow: inset 0 0 0 1px var(--ui-border);
  padding: 0.75rem;
  font-size: 12px;
  line-height: 1.5;
}
.dpl-card[data-state='working'] .dpl-body { background: color-mix(in oklab, var(--ui-bg-muted) 70%, transparent); }
.dpl-grid { display: grid; grid-template-columns: 2.75rem minmax(0, 1fr); align-content: center; row-gap: 0.375rem; column-gap: 0.75rem; }
.dpl-card[data-state='waiting'] .dpl-dim { opacity: 0.55; }
.dpl-card[data-state='waiting'] .dpl-tile { opacity: 0.6; }
.dpl-status { display: grid; place-items: center; min-width: 1rem; height: 1rem; }
.dpl-score {
  flex-shrink: 0;
  border-radius: 0.375rem;
  padding: 0 0.375rem;
  background: var(--ui-dpl-soft);
  color: var(--ui-dpl-text);
  font-size: 11px;
  font-weight: 500;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
}
.dpl-skel {
  display: block;
  width: 4.5rem;
  height: 0.5rem;
  border-radius: 999px;
  background: color-mix(in oklab, var(--ui-border-accented) 55%, transparent);
  opacity: 0.6;
}
.dpl-icon-btn {
  display: grid;
  place-items: center;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 0.5rem;
  color: var(--ui-text-muted);
  cursor: pointer;
  transition: background-color 150ms, color 150ms;
}
.dpl-icon-btn:hover { background: var(--ui-bg-elevated); color: var(--ui-text-highlighted); }
.dpl-icon-btn:focus-visible,
.dpl-trigger:focus-visible { outline: 2px solid var(--ui-dpl-on); outline-offset: 2px; border-radius: 0.375rem; }
.dpl-trigger { cursor: pointer; }
.dpl-trigger::before { content: ''; position: absolute; inset: 0; }
.dpl-card:has(.dpl-trigger:hover) .dpl-face { box-shadow: 0 0 0 1px var(--ui-border-accented), 0 1px 2px rgb(0 0 0 / 0.04); }
.dpl-fill { fill: currentColor; }
.dpl-tray {
  position: absolute;
  left: 0;
  right: 0;
  z-index: -2;
  border-radius: 0.875rem;
  background: var(--ui-bg-muted);
  box-shadow: 0 0 0 1px var(--ui-border);
  padding: 0.5rem 0.75rem;
}
.dpl-tray[data-side='above'] { bottom: calc(100% - 0.875rem); padding-bottom: 1.25rem; }
.dpl-tray[data-side='below'] { top: calc(100% - 0.875rem); padding-top: 1.375rem; }
.dpl-io { display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: 1.5rem; row-gap: 0.125rem; font-size: 13px; }
.dpl-io dt { color: var(--ui-text-muted); }
.dpl-io dd { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ui-dpl-text); font-family: var(--font-mono, ui-monospace, monospace); }
.dpl-line { stroke: var(--ui-dpl-line); }
.dpl-light {
  stroke: var(--ui-dpl-on);
  stroke-dasharray: 0.28 1.4;
  stroke-dashoffset: 0.28;
  animation: dpl-run 520ms cubic-bezier(0.45, 0, 0.25, 1) forwards;
}
.dpl-dot { fill: var(--ui-bg); stroke: var(--ui-dpl-line); stroke-width: 1.5; transition: stroke 300ms; }
.dpl-dot[data-on] { stroke: var(--ui-dpl-on); }
.dpl-wire {
  position: absolute;
  z-index: 1;
  max-width: 8.5rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  border-radius: 0.375rem;
  padding: 0.0625rem 0.375rem;
  background: var(--ui-dpl-soft);
  color: var(--ui-dpl-text);
  font: 500 10.5px/18px var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  animation: dpl-wire 360ms cubic-bezier(0.22, 1.4, 0.36, 1) both;
}
.dpl-wire-above,
.dpl-wire-on { transform: translate(-50%, -50%); }
.dpl-wire-beside { transform: translateY(-50%); }
.dpl-in { animation: dpl-in 420ms cubic-bezier(0.22, 1, 0.36, 1) both; }
.dpl-pop { animation: dpl-pop 300ms cubic-bezier(0.22, 1.4, 0.36, 1) both; }
.dpl-spin { animation: dpl-spin 0.8s linear infinite; }
.dpl-tray-enter-active,
.dpl-tray-leave-active { transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms; }
.dpl-tray-enter-from[data-side='above'],
.dpl-tray-leave-to[data-side='above'] { transform: translateY(1.5rem); opacity: 0; }
.dpl-tray-enter-from[data-side='below'],
.dpl-tray-leave-to[data-side='below'] { transform: translateY(-1.5rem); opacity: 0; }
.dpl-blur-enter-active,
.dpl-blur-leave-active { transition: opacity 220ms, filter 220ms; }
.dpl-blur-enter-from,
.dpl-blur-leave-to { opacity: 0; filter: blur(4px); }
@keyframes dpl-run { to { stroke-dashoffset: -1.2; } }
@keyframes dpl-fill { from { opacity: 0; transform: scale(0.98); } }
@keyframes dpl-wire { from { opacity: 0; scale: 0.6; } }
@keyframes dpl-in { from { opacity: 0; filter: blur(4px); } }
@keyframes dpl-pop { from { opacity: 0; scale: 0.4; } }
@keyframes dpl-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .dpl *, .dpl *::after { animation: none !important; transition: none !important; }
}
</style>

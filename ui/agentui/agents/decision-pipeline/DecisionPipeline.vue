<script lang="ts">
import type { PipeLogo } from './decision-pipeline'

export type { PipeAction, PipeKind, PipeLogo, PipePerson, PipeResult, PipeRun, PipeStep } from './decision-pipeline'

type NodeState = 'waiting' | 'working' | 'done' | 'skipped'
interface Seg { d: string, len: number, from: [number, number], to: [number, number], label: { x: number, y: number, mode: 'above' | 'on' | 'beside' } }

/** Wait before the first value leaves the input, also after switching runs */
const LEAD = 605
const TRAVEL = 560
const WORK = 760
const HOLD = 2800
const GAP_X = 80
const GAP_Y = 72
const GAP_STACK = 56

function logoStyle(logo?: PipeLogo) {
  return logo?.color ? { color: logo.color } : undefined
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
/** Index of the node being reached or worked on; equal to the node count once the run is through */
const cursor = ref(0)
const phase = ref<'lead' | 'travel' | 'work'>('lead')
const paused = ref(!props.autoPlay)
const openTray = ref<number | null>(null)
const announce = ref('')
const reduced = ref(false)
/** Whether a run has been played, so the input card shows the light of its start */
const started = ref(false)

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

/** What leaves node i: the value on the line after it */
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
const totalLine = computed(() => `${totals.value.calls} call${totals.value.calls === 1 ? '' : 's'} · ${formatMs(totals.value.ms)} · ${formatCost(totals.value.cost)}`)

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
  phase.value = 'lead'
  started.value = true
  later(travel, LEAD)
}
function travel() {
  phase.value = 'travel'
  later(work, TRAVEL)
}
function work() {
  phase.value = 'work'
  const i = cursor.value
  const skipped = i < count.value - 1 && !resultOf(i)
  later(next, skipped ? 260 : WORK)
}
function next() {
  cursor.value += 1
  if (cursor.value >= count.value) {
    finish()
    return
  }
  travel()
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
      const x = a.l + 34
      out.push({ d: `M${x} ${a.b}V${b.t}`, len: b.t - a.b, from: [x, a.b], to: [x, b.t], label: { x: x + 12, y: (a.b + b.t) / 2, mode: 'beside' } })
    }
    else if (Math.abs(a.t - b.t) < 4) {
      const y = a.t + (a.b - a.t) / 2
      out.push({ d: `M${a.r} ${y}H${b.l}`, len: b.l - a.r, from: [a.r, y], to: [b.l, y], label: { x: (a.r + b.l) / 2, y: y - 15, mode: 'above' } })
    }
    else {
      const my = (a.b + b.t) / 2
      const r = Math.min(12, Math.abs(acx - bcx) / 2, (b.t - a.b) / 2)
      const s = bcx < acx ? -1 : 1
      const d = `M${acx} ${a.b}V${my - r}Q${acx} ${my} ${acx + s * r} ${my}H${bcx - s * r}Q${bcx} ${my} ${bcx} ${my + r}V${b.t}`
      const len = (b.t - a.b) - 2 * r + Math.abs(acx - bcx) - 2 * r + Math.PI * r
      out.push({ d, len, from: [acx, a.b], to: [bcx, b.t], label: { x: (acx + bcx) / 2, y: my, mode: 'on' } })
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
const segLive = (k: number) => k + 1 < cursor.value || (k + 1 === cursor.value && phase.value !== 'lead')
const traveling = (k: number) => cursor.value === k + 1 && phase.value === 'travel' && !reduced.value
const labelShown = (k: number) => segLive(k) && !!wireOf(k)
/** Comet on the line: four stacked dashes, the shortest in front */
function trailStyle(s: Seg, n: number) {
  const u = s.len > 200 ? 18 : 14
  return { 'strokeDasharray': `${u * n} ${s.len + 8 * u}`, '--dpl-from': `${u * n}px`, '--dpl-to': `${u * n - s.len - 4 * u}px` }
}

function bandStyle(s: Seg) {
  return { 'left': `${s.from[0]}px`, 'top': `${s.from[1]}px`, '--dpl-len': `${s.len}px`, '--dpl-u': `${s.len > 200 ? 18 : 14}px`, 'rotate': s.label.mode === 'beside' ? '90deg' : undefined }
}

function toggleTray(i: number) {
  openTray.value = openTray.value === i ? null : i
}
function onOutside(e: PointerEvent) {
  if (openTray.value === null) return
  const el = cards.value[openTray.value]?.parentElement
  if (el && !el.contains(e.target as Node)) openTray.value = null
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && openTray.value !== null) {
    const el = cards.value[openTray.value]
    openTray.value = null
    el?.querySelector<HTMLElement>('[data-dpl-trigger]')?.focus()
  }
}

function nodeLabel(i: number) {
  const st = stateOf(i)
  if (i === count.value - 1) return `${run.value?.action.label ?? 'Action'}: ${st}${st === 'done' ? `, ${run.value?.action.status}` : ''}`
  const step = props.steps[i - 1]!
  const r = resultOf(i)
  return `${step.label}: ${st}${st === 'done' && r ? `, ${r.value}` : ''}`
}

/** Where the light passing through a working card comes in from */
const fillFrom = (i: number) => (stacked.value || i % 3 === 0 ? 'top' : 'left')
</script>

<template>
  <div ref="root" class="dpl relative w-full min-w-0" role="group" :aria-label="run ? `Decision pipeline: ${run.title}` : 'Decision pipeline'" @keydown="onKey">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <div
      ref="grid"
      class="relative grid"
      :style="stacked
        ? { gridTemplateColumns: 'minmax(0,1fr)', rowGap: `${GAP_STACK}px` }
        : { gridTemplateColumns: 'repeat(3,minmax(0,1fr))', columnGap: `${GAP_X}px`, rowGap: `${GAP_Y}px` }"
    >
      <!-- Lines -->
      <svg class="pointer-events-none absolute inset-0 z-[3] overflow-visible" :width="box.w" :height="box.h" aria-hidden="true">
        <path v-for="(s, k) in segs" :key="`w-${k}-${stacked}`" :d="s.d" fill="none" class="dpl-wire" :data-live="segLive(k) || undefined" stroke-width="1.25" />
        <template v-for="(s, k) in segs" :key="`t-${k}`">
          <g v-if="traveling(k) && s.label.mode === 'on'" :key="`t-${runIndex}-${k}`" class="dpl-comet">
            <path v-for="n in 4" :key="n" :d="s.d" fill="none" stroke-width="2" :style="trailStyle(s, n)" />
          </g>
        </template>
      </svg>
      <!-- On a straight line the comet is a moving band, off the main thread -->
      <template v-for="(s, k) in segs" :key="`b-${k}`">
        <span v-if="traveling(k) && s.label.mode !== 'on'" :key="`b-${runIndex}-${k}`" class="dpl-comet dpl-band" :style="bandStyle(s)" aria-hidden="true"><span><i /></span></span>
      </template>
      <svg class="pointer-events-none absolute inset-0 z-[3] overflow-visible" :width="box.w" :height="box.h" aria-hidden="true">
        <template v-for="(s, k) in segs" :key="`p-${k}`">
          <circle :cx="s.from[0]" :cy="s.from[1]" r="3.25" class="dpl-port" :data-on="segLive(k) || undefined" />
          <circle :cx="s.to[0]" :cy="s.to[1]" r="3.25" class="dpl-port" :data-on="traveling(k) || undefined" />
        </template>
      </svg>
      <span
        v-for="(s, k) in segs"
        :key="`l-${k}`"
        class="dpl-value"
        :class="`dpl-value-${s.label.mode}`"
        :data-shown="labelShown(k) || undefined"
        :style="{ left: `${s.label.x}px`, top: `${s.label.y}px` }"
        aria-hidden="true"
      >{{ wireOf(k) }}</span>

      <!-- Input -->
      <div class="dpl-node">
        <Transition name="dpl-tray">
          <div v-if="paused && runs.length > 1" class="dpl-tray dpl-runs" :data-side="stacked ? 'below' : 'above'">
            <button type="button" class="dpl-btn size-5" aria-label="Previous run" @click="go(-1)">
              <UIcon name="i-lucide-chevron-left" class="size-3.5" />
            </button>
            <span class="w-[34px] text-center tabular-nums" aria-live="polite">{{ (runIndex % runs.length) + 1 }}/{{ runs.length }}</span>
            <button type="button" class="dpl-btn size-5" aria-label="Next run" @click="go(1)">
              <UIcon name="i-lucide-chevron-right" class="size-3.5" />
            </button>
          </div>
        </Transition>
        <div :ref="el => setCard(el, 0)" class="dpl-card">
          <span v-if="started && !reduced" class="dpl-clip" aria-hidden="true">
            <span :key="runIndex" class="dpl-flood" data-from="left"><i /><i /><i /></span>
          </span>
          <div class="dpl-head">
            <div class="dpl-swap min-w-0 flex-1">
              <Transition name="dpl-swap">
                <div :key="run?.id" class="flex min-w-0 items-center gap-2.5">
                  <span class="dpl-logo">
                    <slot name="source-logo" :run="run">
                      <span v-if="run?.source?.logo?.plate" class="dpl-badge" :style="{ background: run.source.logo.color }">
                        <span :style="{ background: run.source.logo.plate }" />
                        <UIcon :name="run.source.logo.icon" class="dpl-mark" :style="logoStyle(run.source.logo)" />
                      </span>
                      <UIcon v-else :name="run?.source?.logo?.icon ?? 'i-lucide-inbox'" class="size-4" :style="logoStyle(run?.source?.logo)" />
                    </slot>
                  </span>
                  <span class="dpl-names">
                    <b>{{ run?.source?.name ?? 'Request' }}</b>
                    <span>Input</span>
                  </span>
                </div>
              </Transition>
            </div>
            <button
              type="button"
              class="dpl-btn size-6"
              :aria-label="paused ? 'Play the runs' : 'Pause the runs'"
              :aria-pressed="paused"
              @click="togglePause"
            >
              <svg viewBox="0 0 24 24" class="size-3" fill="currentColor" aria-hidden="true">
                <path v-if="paused" d="M7 4.6v14.8c0 .8.9 1.3 1.6.8l11-7.4a1 1 0 0 0 0-1.6l-11-7.4C7.9 3.3 7 3.8 7 4.6Z" />
                <template v-else><rect x="6" y="5" width="4" height="14" rx="1.2" /><rect x="14" y="5" width="4" height="14" rx="1.2" /></template>
              </svg>
            </button>
          </div>
          <div class="dpl-well dpl-swap mb-2 flex-1 px-3 py-2.5">
            <Transition name="dpl-swap">
              <div :key="run?.id" class="min-w-0">
                <p class="dpl-title">
                  {{ run?.title }}
                </p>
                <p v-if="run?.text" class="dpl-text">
                  {{ run.text }}
                </p>
              </div>
            </Transition>
          </div>
        </div>
      </div>

      <!-- Steps -->
      <div v-for="(step, si) in steps" :key="step.id" class="dpl-node" :data-state="stateOf(si + 1)" :data-open="openTray === si + 1 || undefined">
        <Transition name="dpl-tray">
          <div v-if="openTray === si + 1" class="dpl-tray dpl-info" :data-side="rowOf(si + 1) === 0 ? 'above' : 'below'" role="region" :aria-label="`${step.label} values`">
            <span class="dpl-line"><span class="dpl-key">Got</span><code>{{ incoming(si + 1) ?? '—' }}</code></span>
            <span class="dpl-line"><span class="dpl-key">Hands on</span><code v-if="stateOf(si + 1) === 'done'">{{ wireOf(si + 1) }}</code><span v-else class="dpl-plain">{{ stateOf(si + 1) === 'skipped' ? 'nothing – skipped' : '–' }}</span></span>
          </div>
        </Transition>
        <div :ref="el => setCard(el, si + 1)" class="dpl-card">
          <span v-if="stateOf(si + 1) !== 'waiting' && !reduced" class="dpl-clip" aria-hidden="true">
            <span :key="runIndex" class="dpl-flood" :data-from="fillFrom(si + 1)"><i /><i /><i /></span>
          </span>
          <button
            type="button"
            data-dpl-trigger
            class="dpl-trigger"
            :aria-expanded="openTray === si + 1"
            :aria-label="nodeLabel(si + 1)"
            @click="toggleTray(si + 1)"
          />
          <div class="dpl-head dpl-dim">
            <span class="dpl-logo">
              <UIcon :name="step.icon ?? KINDS[step.kind]?.icon ?? 'i-lucide-sparkles'" class="size-4" :class="step.icon ? undefined : KINDS[step.kind]?.iconClass" />
            </span>
            <span class="dpl-names ml-2.5">
              <b>{{ step.label }}</b>
              <span>{{ KINDS[step.kind]?.sub ?? 'Step' }}</span>
            </span>
            <span class="dpl-state" aria-hidden="true">
              <UIcon v-if="stateOf(si + 1) === 'done'" name="i-lucide-check" class="dpl-ok size-3" />
              <span v-else-if="stateOf(si + 1) === 'working'" class="dpl-spin" />
              <span v-else-if="stateOf(si + 1) === 'skipped'" class="dpl-key">Skipped</span>
              <span v-else class="dpl-dot" />
            </span>
          </div>
          <div class="dpl-well dpl-dim dpl-swap px-3 py-2">
            <Transition name="dpl-swap">
              <div :key="run?.id" class="dpl-rows">
                <span class="dpl-key">Asks</span>
                <span class="truncate">{{ resultOf(si + 1)?.ask ?? step.ask ?? '—' }}</span>
                <span class="dpl-key">Answer</span>
                <span class="flex min-w-0 items-center gap-2.5">
                  <template v-if="stateOf(si + 1) === 'done'">
                    <span v-if="resultOf(si + 1)!.missing?.length" class="dpl-in dpl-empty">{{ resultOf(si + 1)!.value }}</span>
                    <span v-else class="dpl-in dpl-val min-w-0 flex-1 truncate">{{ resultOf(si + 1)!.value }}</span>
                    <span v-if="resultOf(si + 1)!.score != null" class="dpl-in dpl-score">{{ resultOf(si + 1)!.score!.toFixed(2) }}</span>
                  </template>
                  <span v-else-if="stateOf(si + 1) === 'skipped'" class="dpl-key">Not needed</span>
                  <i v-else class="dpl-skel" />
                </span>
              </div>
            </Transition>
          </div>
          <div class="dpl-foot">
            <template v-if="stateOf(si + 1) === 'done'">
              <span class="dpl-in">{{ formatMs(resultOf(si + 1)!.ms) }}</span>
              <span class="dpl-in">{{ formatCost(resultOf(si + 1)!.cost) }}</span>
            </template>
            <span v-else>–</span>
          </div>
        </div>
      </div>

      <!-- Action -->
      <div v-if="run" class="dpl-node" :data-state="stateOf(count - 1)" :data-open="openTray === count - 1 || undefined">
        <Transition name="dpl-tray">
          <div v-if="openTray === count - 1" class="dpl-tray dpl-info" :data-side="rowOf(count - 1) === 0 ? 'above' : 'below'" role="region" :aria-label="`${run.action.label} values`">
            <span class="dpl-line"><span class="dpl-key">Got</span><code>{{ incoming(count - 1) ?? '—' }}</code></span>
            <span class="dpl-line"><span class="dpl-key">Run</span><span class="dpl-plain">{{ stateOf(count - 1) === 'waiting' ? '–' : totalLine }}</span></span>
          </div>
        </Transition>
        <div :ref="el => setCard(el, count - 1)" class="dpl-card">
          <span v-if="stateOf(count - 1) !== 'waiting' && !reduced" class="dpl-clip" aria-hidden="true">
            <span :key="runIndex" class="dpl-flood" :data-from="fillFrom(count - 1)"><i /><i /><i /></span>
          </span>
          <button
            type="button"
            data-dpl-trigger
            class="dpl-trigger"
            :aria-expanded="openTray === count - 1"
            :aria-label="nodeLabel(count - 1)"
            @click="toggleTray(count - 1)"
          />
          <div class="dpl-head dpl-dim">
            <div class="dpl-swap min-w-0 flex-1">
              <Transition name="dpl-swap">
                <div :key="run.id" class="flex min-w-0 items-center gap-2.5">
                  <span v-if="run.action.person" class="dpl-logo rounded-full! text-[11px] font-medium text-white" :style="{ background: run.action.person.color ?? '#737373' }">
                    {{ run.action.person.initials ?? run.action.person.name.slice(0, 1) }}
                  </span>
                  <span v-else class="dpl-logo">
                    <slot name="action-logo" :run="run">
                      <span v-if="run.action.logo?.plate" class="dpl-badge" :style="{ background: run.action.logo.color }">
                        <span :style="{ background: run.action.logo.plate }" />
                        <UIcon :name="run.action.logo.icon" class="dpl-mark" :style="logoStyle(run.action.logo)" />
                      </span>
                      <UIcon v-else :name="run.action.logo?.icon ?? 'i-lucide-zap'" class="size-4" :style="logoStyle(run.action.logo)" />
                    </slot>
                  </span>
                  <span class="dpl-names">
                    <b>{{ run.action.label }}</b>
                    <span>{{ run.action.via ?? run.action.person?.name ?? 'Action' }}</span>
                  </span>
                </div>
              </Transition>
            </div>
            <span class="dpl-state" aria-hidden="true">
              <UIcon v-if="stateOf(count - 1) === 'done'" name="i-lucide-check" class="dpl-ok size-3" />
              <span v-else-if="stateOf(count - 1) === 'working'" class="dpl-spin" />
              <span v-else class="dpl-dot" />
            </span>
          </div>
          <div class="dpl-well dpl-dim dpl-swap px-3 py-2">
            <Transition name="dpl-swap">
              <div :key="run.id" class="dpl-rows">
                <span class="dpl-key">Result</span>
                <span class="flex min-w-0">
                  <span v-if="stateOf(count - 1) === 'done'" class="dpl-in dpl-status" :data-tone="run.action.tone ?? 'success'">{{ run.action.status }}</span>
                  <i v-else class="dpl-skel" />
                </span>
                <span class="dpl-key">Calls</span>
                <span class="flex min-w-0">
                  <span v-if="stateOf(count - 1) !== 'waiting'" class="dpl-in dpl-val truncate">{{ totals.calls }} model call{{ totals.calls === 1 ? '' : 's' }}</span>
                  <i v-else class="dpl-skel" />
                </span>
              </div>
            </Transition>
          </div>
          <div class="dpl-foot">
            <template v-if="stateOf(count - 1) !== 'waiting'">
              <span class="dpl-in">{{ formatMs(totals.ms) }} total</span>
              <span class="dpl-in">{{ formatCost(totals.cost) }}</span>
            </template>
            <span v-else>–</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.dpl {
  --dpl-card: #fff;
  --dpl-card-sh: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --dpl-well: rgb(0 0 0 / 0.03);
  --dpl-ring: rgb(0 0 0 / 0.08);
  --dpl-tx: rgb(0 0 0 / 0.61);
  --dpl-hi: #000;
  --dpl-mute: rgb(0 0 0 / 0.45);
  --dpl-val: rgb(0 0 0 / 0.88);
  --dpl-blue: 1 144 254;
  --dpl-ink: #0070d6;
  --dpl-chip: #e6f4ff;
  --dpl-wire: rgb(var(--dpl-blue) / 0.26);
  --dpl-score: rgb(var(--dpl-blue) / 0.1);
  --dpl-ok: #1e8a4f;
  --dpl-ok-bg: rgb(95 200 138 / 0.14);
  --dpl-warn: #b25e00;
  --dpl-warn-bg: rgb(242 138 46 / 0.12);
  --dpl-dot: rgb(0 0 0 / 0.3);
  --dpl-skel: rgb(0 0 0 / 0.05);
  --dpl-skel-hi: rgb(0 0 0 / 0.02);
  --dpl-tray: rgb(244 244 244 / 0.994);
  --dpl-flood: rgb(var(--dpl-blue) / 0.12);
  --dpl-flood-2: rgb(var(--dpl-blue) / 0.09);
  --dpl-flood-3: rgb(77 141 255 / 0.1);
  font-size: 13px;
  line-height: 20px;
  color: var(--dpl-tx);
}
.dark .dpl,
[data-theme='dark'] .dpl {
  --dpl-card: #1c1c1e;
  --dpl-card-sh: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --dpl-well: rgb(255 255 255 / 0.04);
  --dpl-ring: rgb(255 255 255 / 0.14);
  --dpl-tx: rgb(255 255 255 / 0.62);
  --dpl-hi: #fff;
  --dpl-mute: rgb(255 255 255 / 0.46);
  --dpl-val: rgb(255 255 255 / 0.9);
  --dpl-blue: 79 176 254;
  --dpl-ink: #4fb0fe;
  --dpl-chip: #212b34;
  --dpl-wire: rgb(var(--dpl-blue) / 0.32);
  --dpl-score: rgb(var(--dpl-blue) / 0.14);
  --dpl-ok: #7dcf9f;
  --dpl-ok-bg: rgb(125 207 159 / 0.14);
  --dpl-warn: #ffb35c;
  --dpl-warn-bg: rgb(242 161 92 / 0.14);
  --dpl-dot: rgb(255 255 255 / 0.3);
  --dpl-skel: rgb(255 255 255 / 0.07);
  --dpl-skel-hi: rgb(255 255 255 / 0.028);
  --dpl-tray: rgb(38 38 40 / 0.995);
  --dpl-flood: rgb(var(--dpl-blue) / 0.16);
  --dpl-flood-2: rgb(var(--dpl-blue) / 0.12);
  --dpl-flood-3: rgb(77 141 255 / 0.14);
}
.dpl-node { position: relative; min-width: 0; }
.dpl-node[data-open] { z-index: 2; }
.dpl-card {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  height: 150px;
  padding: 6px;
  border-radius: 12px;
  background: var(--dpl-card);
  box-shadow: var(--dpl-card-sh);
}
.dpl-card > :not(.dpl-clip, .dpl-trigger) { position: relative; }
.dpl-head { display: flex; align-items: center; height: 40px; padding: 6px 6px 2px; transition: opacity 0.3s ease; }
.dpl-logo {
  position: relative;
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--dpl-card);
  box-shadow: var(--dpl-card-sh);
  color: var(--dpl-tx);
}
.dpl-badge { position: relative; display: grid; place-items: center; width: 16px; height: 16px; border-radius: 4px; }
.dpl-badge > * { grid-area: 1 / 1; }
.dpl-badge > span { width: 10.7px; height: 10.7px; border-radius: 1.3px; }
.dpl-badge > .dpl-mark { position: relative; width: 11.3px; height: 11.3px; }
.dpl-names { display: flex; min-width: 0; flex: 1; flex-direction: column; line-height: 16px; }
.dpl-names > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dpl-names b { font-weight: 500; color: var(--dpl-hi); }
.dpl-names span { font-size: 12px; color: var(--dpl-mute); }
.dpl-state { display: grid; flex-shrink: 0; place-items: center; min-width: 12px; height: 12px; margin-left: 8px; }
.dpl-dot { width: 5px; height: 5px; border-radius: 50%; background: var(--dpl-dot); }
.dpl-ok { color: var(--dpl-ok); animation: dpl-tick 0.26s cubic-bezier(0.33, 1, 0.68, 1) backwards; }
.dpl-spin {
  width: 12px;
  height: 12px;
  border: 1px solid rgb(var(--dpl-blue) / 0.22);
  border-top-color: rgb(var(--dpl-blue));
  border-radius: 50%;
  animation: dpl-spin 0.8s linear infinite;
}
.dpl-well {
  align-content: center;
  margin-top: 8px;
  border-radius: 8px;
  background: var(--dpl-well);
  box-shadow: inset 0 0 0 0.5px var(--dpl-ring);
  font-size: 12px;
  transition: opacity 0.3s ease;
}
.dpl-node[data-state='waiting'] .dpl-dim { opacity: 0.55; }
.dpl-title { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; line-height: 18px; color: var(--dpl-val); }
.dpl-text { display: -webkit-box; margin: 6px 0 0; overflow: hidden; line-height: 18px; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.dpl-rows { display: grid; grid-template-columns: 46px minmax(0, 1fr); grid-auto-rows: 24px; align-items: center; column-gap: 10px; }
.dpl-key { font-size: 11px; color: var(--dpl-mute); }
.dpl-val { font-weight: 500; color: var(--dpl-val); }
.dpl-score {
  flex-shrink: 0;
  margin-left: auto;
  padding: 0 5px;
  border-radius: 5px;
  background: var(--dpl-score);
  color: var(--dpl-ink);
  font-size: 11px;
  font-weight: 500;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
}
.dpl-empty { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 6px; border-radius: 5px; box-shadow: inset 0 0 0 1px var(--dpl-ring); color: var(--dpl-mute); font-size: 11px; line-height: 18px; }
.dpl-status { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 7px; border-radius: 5px; background: var(--dpl-ok-bg); color: var(--dpl-ok); font-size: 11px; font-weight: 500; }
.dpl-status[data-tone='warning'] { background: var(--dpl-warn-bg); color: var(--dpl-warn); }
.dpl-skel {
  position: relative;
  display: block;
  overflow: hidden;
  width: 72px;
  height: 8px;
  border-radius: 4px;
}
.dpl-skel::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 -216px;
  width: 288px;
  background: linear-gradient(90deg, var(--dpl-skel) 30%, var(--dpl-skel-hi) 50%, var(--dpl-skel) 70%) 0 0 / 144px 100%;
  animation: dpl-sheen 1.4s linear infinite;
}
.dpl-foot { display: flex; justify-content: space-between; height: 18px; margin-top: 8px; padding: 0 6px 2px; font-size: 11px; line-height: 16px; color: var(--dpl-mute); font-variant-numeric: tabular-nums; }
.dpl-btn {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  border-radius: 6px;
  color: var(--dpl-mute);
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}
.dpl-btn:hover { background: var(--dpl-well); color: var(--dpl-hi); }
.dpl-trigger { position: absolute; inset: 0; z-index: 2; border-radius: inherit; cursor: pointer; }
.dpl-btn:focus-visible,
.dpl-trigger:focus-visible { outline: 2px solid rgb(var(--dpl-blue)); outline-offset: 2px; }

/* Light passing through a working card */
.dpl-clip { position: absolute; inset: 0; overflow: hidden; border-radius: inherit; pointer-events: none; }
.dpl-flood { position: absolute; inset: 0 -20%; opacity: 0; animation: dpl-pass-x 1.05s cubic-bezier(0.35, 0.05, 0.45, 0.95) both; }
.dpl-flood[data-from='top'] { inset: -20% 0; animation-name: dpl-pass-y; }
.dpl-flood i {
  position: absolute;
  border-radius: 46% 54% 52% 48% / 50% 46% 54% 50%;
  background: radial-gradient(closest-side, var(--dpl-flood), transparent);
  filter: blur(8px);
  animation: dpl-drift 1.5s -0.3s linear infinite alternate;
}
.dpl-flood i:nth-child(1) { inset: -40% 10% 20% -30%; }
.dpl-flood i:nth-child(2) { inset: 10% -25% -5% 30%; background: radial-gradient(closest-side, var(--dpl-flood-2), transparent); animation-duration: 1.1s; animation-delay: -0.6s; }
.dpl-flood i:nth-child(3) { inset: 35% 30% -15% -10%; background: radial-gradient(closest-side, var(--dpl-flood-3), transparent); animation-duration: 1.8s; animation-delay: -0.9s; }

/* Lines */
.dpl-wire { stroke: var(--dpl-wire); transition: stroke 0.3s ease; }
.dpl-wire[data-live] { stroke: rgb(var(--dpl-blue) / 0.4); }
.dpl-port { fill: var(--dpl-card); stroke: rgb(var(--dpl-blue) / 0.4); stroke-width: 1.5; transition: stroke 0.3s ease; }
.dpl-port[data-on] { stroke: rgb(var(--dpl-blue)); }
.dpl-comet { filter: drop-shadow(0 0 3px rgb(var(--dpl-blue) / 0.6)); }
.dpl-comet path { stroke: rgb(var(--dpl-blue)); stroke-opacity: 0.3; animation: dpl-trail 0.56s cubic-bezier(0.45, 0, 0.25, 1) both; }
/* Four steps of light, brightest at the head */
.dpl-band { position: absolute; z-index: 3; width: 0; height: 0; pointer-events: none; }
.dpl-band > span { position: absolute; top: -1px; left: 0; overflow: hidden; width: var(--dpl-len); height: 2px; }
.dpl-band i {
  position: absolute;
  inset: 0 auto 0 0;
  width: calc(4 * var(--dpl-u));
  background: linear-gradient(90deg, rgb(var(--dpl-blue) / 0.3) 25%, rgb(var(--dpl-blue) / 0.51) 25% 50%, rgb(var(--dpl-blue) / 0.657) 50% 75%, rgb(var(--dpl-blue) / 0.76) 75%);
  animation: dpl-band 0.56s cubic-bezier(0.45, 0, 0.25, 1) both;
}
.dpl-value {
  position: absolute;
  z-index: 4;
  max-width: 8.5rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--dpl-chip);
  color: var(--dpl-ink);
  font: 500 10.5px/18px ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace;
  opacity: 0;
  translate: -50% -50%;
  scale: 0.85;
  pointer-events: none;
}
.dpl-value-beside { translate: 0 -50%; }
.dpl-value[data-shown] {
  opacity: 1;
  scale: 1;
  transition: opacity 0.24s ease 0.215s, scale 0.36s cubic-bezier(0.32, 0.72, 0.24, 1) 0.215s;
}

/* Trays behind the cards */
.dpl-tray {
  position: absolute;
  left: 0;
  right: 0;
  border-radius: 12px;
  background: var(--dpl-tray);
  box-shadow: inset 0 0 0 0.5px var(--dpl-ring);
  font-size: 11px;
  color: var(--dpl-mute);
  clip-path: inset(0 round 12px);
}
.dpl-tray[data-side='above'] { bottom: calc(100% - 14px); border-bottom-left-radius: 0; border-bottom-right-radius: 0; }
.dpl-tray[data-side='below'] { top: calc(100% - 14px); border-top-left-radius: 0; border-top-right-radius: 0; }
.dpl-runs { display: flex; align-items: center; justify-content: center; gap: 2px; line-height: 20px; }
.dpl-runs[data-side='above'] { padding: 2px 12px 16px; }
.dpl-runs[data-side='below'] { padding: 16px 12px 2px; }
.dpl-info { display: flex; flex-direction: column; line-height: 13px; }
.dpl-info[data-side='above'] { padding: 7px 12px 21px; }
.dpl-info[data-side='below'] { padding: 21px 12px 7px; }
.dpl-line { display: flex; gap: 10px; min-width: 0; }
.dpl-line .dpl-key { width: 52px; flex-shrink: 0; }
.dpl-line code { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dpl-ink); font: 10.5px/13px ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace; }
.dpl-plain { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dpl-val); }
.dpl-tray-enter-active,
.dpl-tray-leave-active { transition: clip-path 0.34s cubic-bezier(0.32, 0.72, 0.24, 1); }
.dpl-tray-enter-from[data-side='above'],
.dpl-tray-leave-to[data-side='above'] { clip-path: inset(100% 0 0 0 round 12px); }
.dpl-tray-enter-from[data-side='below'],
.dpl-tray-leave-to[data-side='below'] { clip-path: inset(0 0 100% 0 round 12px); }

/* Switching runs: the old face lifts away blurred while the new one settles */
.dpl-swap { display: grid; }
.dpl-swap > * { grid-area: 1 / 1; }
.dpl-swap-leave-active { transition: opacity 0.27s cubic-bezier(0.4, 0, 0.2, 1), filter 0.27s cubic-bezier(0.4, 0, 0.2, 1), translate 0.27s cubic-bezier(0.4, 0, 0.2, 1); }
.dpl-swap-enter-active { transition: opacity 0.44s cubic-bezier(0.33, 1, 0.68, 1) 0.13s, filter 0.44s cubic-bezier(0.33, 1, 0.68, 1) 0.13s, translate 0.44s cubic-bezier(0.33, 1, 0.68, 1) 0.13s; }
.dpl-swap-leave-to { opacity: 0; filter: blur(6px); translate: 0 -6px; }
.dpl-swap-enter-from { opacity: 0; filter: blur(6px); translate: 0 6px; }
.dpl-in { animation: dpl-in 0.42s cubic-bezier(0.33, 1, 0.68, 1) backwards; }

@keyframes dpl-trail { from { stroke-dashoffset: var(--dpl-from); } to { stroke-dashoffset: var(--dpl-to); } }
@keyframes dpl-band { from { transform: translateX(calc(-4 * var(--dpl-u))); } to { transform: translateX(var(--dpl-len)); } }
@keyframes dpl-pass-x {
  0% { transform: translateX(-110%); opacity: 0; }
  18%, 76% { opacity: 1; }
  100% { transform: translateX(110%); opacity: 0; }
}
@keyframes dpl-pass-y {
  0% { transform: translateY(-110%); opacity: 0; }
  18%, 76% { opacity: 1; }
  100% { transform: translateY(110%); opacity: 0; }
}
@keyframes dpl-drift {
  0% { transform: translate(0, 0) rotate(0) scale(1); animation-timing-function: ease-in-out; }
  33% { transform: translate(28%, 18%) rotate(60deg) scale(1.12); animation-timing-function: ease-in-out; }
  66% { transform: translate(-12%, 32%) rotate(-40deg) scale(0.9); animation-timing-function: ease-in-out; }
  100% { transform: translate(34%, -16%) rotate(110deg) scale(1.08); }
}
@keyframes dpl-in { from { opacity: 0; filter: blur(6px); translate: 0 6px; } }
@keyframes dpl-tick { from { transform: scale(0.4); } }
@keyframes dpl-spin { to { rotate: 360deg; } }
@keyframes dpl-sheen { to { transform: translateX(144px); } }
@media (prefers-reduced-motion: reduce) {
  .dpl *, .dpl *::before, .dpl *::after { animation: none !important; transition: none !important; }
}
</style>

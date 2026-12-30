<script lang="ts">
export type LoopStepStatus = 'queued' | 'running' | 'done' | 'failed'

export interface LoopTool {
  name: string
  /** Iconify name */
  logo?: string
  /** Tint of the logo */
  color?: string
}

export interface LoopStep {
  id: string
  /** One word – Plan, Build, QA */
  label: string
  status: LoopStepStatus
  /** The agent doing the step – its pixel mark comes from its id (the step's id by default) */
  agent?: { id?: string, name?: string, color?: string }
  model?: string
  /** Iconify name of the model maker's logo */
  logo?: string
  /** Tint of the logo */
  logoColor?: string
  summary?: string
  /** ms */
  time?: number
  tokens?: number
  /** 0–1 on the running step; left out, its bar sweeps */
  progress?: number
  tools?: LoopTool[]
}

export interface LoopBack {
  id?: string
  /** The later step the run went back from */
  from: string
  /** The earlier step (or the same one) it went back to */
  to: string
  count: number
  label?: string
  reasons?: string[]
}

export interface LoopArtifact {
  id: string
  title: string
  kind: 'screenshot' | 'log'
  step?: string
  status?: 'pass' | 'fail' | 'pending'
  /** Image URL for a screenshot */
  src?: string
  /** Layout of the drawn placeholder when there is no src */
  preview?: 'mobile' | 'desktop' | 'form'
  lines?: string[]
  meta?: string
  /** Iconify name of the source's logo */
  logo?: string
}

export type LoopSelection = { step: LoopStep } | { loop: LoopBack } | { artifact: LoopArtifact } | null

const PALETTE = ['#a651f0', '#3fb873', '#f28a2e', '#0190fe', '#ee3e9e', '#14a3b8']

// A spark is a short comet: its length, speed in px/s and the length over which it fades in and out
const SPARK = { len: 46, speed: 280, fadeIn: 22, fadeOut: 29 }

function tokensShort(n?: number) {
  if (n == null || !Number.isFinite(n)) return ''
  if (n < 1000) return `${Math.round(n)}`
  if (n < 1_000_000) return `${+(n / 1000).toFixed(n < 10_000 ? 1 : 0)}K`
  return `${+(n / 1_000_000).toFixed(1)}M`
}
function defaultTime(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { useKeepInside } from '../_shared/keep-inside'
import PixelMark from '../_shared/PixelMark.vue'
import { sparsePattern } from '../_shared/pixel-patterns'

export interface AgentLoopProps {
  steps: LoopStep[]
  loops?: LoopBack[]
  artifacts?: LoopArtifact[]
  title?: string
  subtitle?: string
  /** Iconify name of a logo before the subtitle, e.g. GitHub for the repo */
  logo?: string
  /** Shown in the header – by default 1 + every time the run went back */
  iteration?: number
  formatTime?: (ms: number) => string
}

const props = withDefaults(defineProps<AgentLoopProps>(), {
  loops: () => [],
  artifacts: () => [],
  title: 'Agent loop',
})
const emit = defineEmits<{ select: [selection: LoopSelection] }>()
defineSlots<{ default?: () => unknown }>()

const fmt = (ms?: number) => (ms == null || !Number.isFinite(ms) ? '' : (props.formatTime ?? defaultTime)(ms))

const stepIndex = computed(() => new Map(props.steps.map((s, i) => [s.id, i])))
// Loops to unknown steps, forward loops and repeated ids are left out
const validLoops = computed(() => {
  const seen = new Set<string>()
  return props.loops.filter((l) => {
    const a = stepIndex.value.get(l.from)
    const b = stepIndex.value.get(l.to)
    const id = l.id ?? `${l.from}>${l.to}`
    if (a == null || b == null || b > a || seen.has(id)) return false
    seen.add(id)
    return true
  }).map(l => ({ ...l, key: l.id ?? `${l.from}>${l.to}` }))
})

const iterationShown = computed(() => props.iteration ?? 1 + validLoops.value.reduce((n, l) => n + Math.max(0, l.count || 0), 0))
const totalTime = computed(() => props.steps.reduce((t, s) => t + (Number.isFinite(s.time) ? s.time! : 0), 0))
const totalTokens = computed(() => props.steps.reduce((t, s) => t + (Number.isFinite(s.tokens) ? s.tokens! : 0), 0))
const runState = computed(() => {
  const running = props.steps.find(s => s.status === 'running')
  if (running) return { tone: 'running', text: `Running · ${running.label}` }
  const failed = props.steps.find(s => s.status === 'failed')
  if (failed) return { tone: 'failed', text: `Failed · ${failed.label}` }
  if (props.steps.length && props.steps.every(s => s.status === 'done')) return { tone: 'done', text: 'Done' }
  return { tone: 'queued', text: 'Queued' }
})
function runsOf(id: string) {
  return 1 + validLoops.value.filter(l => l.to === id).reduce((n, l) => n + l.count, 0)
}
function agentColor(s: LoopStep, i: number) {
  return s.agent?.color ?? PALETTE[i % PALETTE.length]
}

// Layout: measured from the cards, so arcs and cards share one geometry
const root = ref<HTMLElement>()
const row = ref<HTMLElement>()
const stacked = ref(false)
const boxes = ref<{ left: number, right: number, top: number, bottom: number }[]>([])
function measure() {
  const r = row.value
  if (!r) return
  const base = r.getBoundingClientRect()
  boxes.value = [...r.querySelectorAll<HTMLElement>('[data-step]')].map((el) => {
    const b = el.getBoundingClientRect()
    return { left: b.left - base.left, right: b.right - base.left, top: b.top - base.top, bottom: b.bottom - base.top }
  })
}

const GAP = 6
const FIRST = 24
const LEVEL = 26
const R = 5
const arcs = computed(() => {
  const bx = boxes.value
  if (bx.length !== props.steps.length || !bx.length) return []
  const span = (l: { from: string, to: string }) => stepIndex.value.get(l.from)! - stepIndex.value.get(l.to)!
  const sorted = [...validLoops.value].sort((a, b) => span(a) - span(b))
  const perTarget = new Map<string, number>()
  return sorted.map((l, k) => {
    const a = bx[stepIndex.value.get(l.from)!]!
    const b = bx[stepIndex.value.get(l.to)!]!
    const slot = perTarget.get(l.to) ?? 0
    perTarget.set(l.to, slot + 1)
    if (stacked.value) {
      const right = Math.max(...bx.map(x => x.right))
      const x = right + 18 + k * 22
      const y1 = (a.top + a.bottom) / 2 + 6
      const y2 = (b.top + b.bottom) / 2 - 8 + slot * 6
      const d = `M${a.right + 4} ${y1} H${x - R} Q${x} ${y1} ${x} ${y1 - R} V${y2 + R} Q${x} ${y2} ${x - R} ${y2} H${b.right + 6}`
      const head = `M${b.right + 6} ${y2 - 3.5} L${b.right} ${y2} L${b.right + 6} ${y2 + 3.5} Z`
      return { ...l, d, head, pos: { x, y: (y1 + y2) / 2 } }
    }
    const fx = (a.left + a.right) / 2 + 14
    const tx = (b.left + b.right) / 2 - 14 - slot * 10
    const top = Math.max(a.bottom, b.bottom) + GAP
    const y = top + FIRST + k * LEVEL
    const d = `M${fx} ${top} V${y - R} Q${fx} ${y} ${fx - R} ${y} H${tx + R} Q${tx} ${y} ${tx} ${y - R} V${top + 6}`
    const head = `M${tx - 3.5} ${top + 6} L${tx} ${top} L${tx + 3.5} ${top + 6} Z`
    return { ...l, d, head, pos: { x: (fx + tx) / 2, y } }
  })
})
// The small arrows between two cards
const joints = computed(() => {
  const bx = boxes.value
  if (stacked.value || bx.length !== props.steps.length) return []
  return bx.slice(0, -1).map((a, i) => {
    const x = a.right + (bx[i + 1]!.left - a.right - 5.5) / 2
    const y = (a.top + a.bottom) / 2
    return { key: props.steps[i]!.id, d: `M${x} ${y - 4} L${x + 5.5} ${y} L${x} ${y + 4} Z`, lit: props.steps[i]!.status === 'done' }
  })
})
const rowHeight = computed(() => {
  const bx = boxes.value
  if (!bx.length) return undefined
  const bottom = Math.max(...bx.map(b => b.bottom))
  if (stacked.value) return bottom + 4
  return bottom + (arcs.value.length ? GAP + FIRST + (arcs.value.length - 1) * LEVEL + 14 : 4)
})

// Pointing at a step brings its loops and artifacts forward; at a count, its two steps
const hover = ref<{ step?: string, loop?: string } | null>(null)
function stepLit(id: string) {
  if (!hover.value) return true
  if (hover.value.step) return hover.value.step === id
  const l = validLoops.value.find(x => x.key === hover.value!.loop)
  return !!l && (l.from === id || l.to === id)
}
function loopLit(key: string) {
  if (!hover.value) return true
  const l = validLoops.value.find(x => x.key === key)!
  if (hover.value.loop) return hover.value.loop === key
  return l.from === hover.value.step || l.to === hover.value.step
}
function artifactLit(a: LoopArtifact) {
  if (!hover.value?.step) return true
  return a.step === hover.value.step
}

// One card open at a time: a step's, a count's or an artifact's
const open = ref<{ kind: 'step' | 'loop' | 'artifact', id: string, anchor: HTMLElement } | null>(null)
function select(kind: 'step' | 'loop' | 'artifact', id: string, e: Event) {
  const anchor = e.currentTarget as HTMLElement
  if (open.value?.kind === kind && open.value.id === id) return close()
  open.value = { kind, id, anchor }
  const sel = kind === 'step'
    ? { step: props.steps.find(s => s.id === id)! }
    : kind === 'loop' ? { loop: validLoops.value.find(l => l.key === id)! } : { artifact: props.artifacts.find(a => a.id === id)! }
  emit('select', sel)
  if ((e as PointerEvent).detail === 0) nextTick(() => root.value?.querySelector<HTMLElement>('[data-loop-card]')?.focus())
}
function close() {
  if (!open.value) return
  const anchor = open.value.anchor
  open.value = null
  emit('select', null)
  anchor.focus({ preventScroll: true })
}
const cardPos = ref({ left: 0, top: 0 })
const cardEl = ref<HTMLElement>()
useKeepInside(cardEl, cardPos, { anchor: () => open.value?.anchor, gap: 8 })
watch(open, async (o) => {
  if (!o || !root.value) return
  await nextTick()
  const base = root.value.getBoundingClientRect()
  const r = o.anchor.getBoundingClientRect()
  const w = 260
  cardPos.value = {
    left: Math.max(8, Math.min(r.left - base.left + r.width / 2 - w / 2, base.width - w - 8)),
    top: r.bottom - base.top + 8,
  }
})
const openStep = computed(() => (open.value?.kind === 'step' ? props.steps.find(s => s.id === open.value!.id) : undefined))
const openLoop = computed(() => (open.value?.kind === 'loop' ? validLoops.value.find(l => l.key === open.value!.id) : undefined))
const openArtifact = computed(() => (open.value?.kind === 'artifact' ? props.artifacts.find(a => a.id === open.value!.id) : undefined))
const labelOf = (id: string) => props.steps.find(s => s.id === id)?.label ?? id

function onStepKey(e: KeyboardEvent, i: number) {
  const prevKeys = stacked.value ? ['ArrowUp'] : ['ArrowLeft']
  const nextKeys = stacked.value ? ['ArrowDown'] : ['ArrowRight']
  let to = -1
  if (prevKeys.includes(e.key)) to = Math.max(0, i - 1)
  else if (nextKeys.includes(e.key)) to = Math.min(props.steps.length - 1, i + 1)
  else if (e.key === 'Home') to = 0
  else if (e.key === 'End') to = props.steps.length - 1
  if (to < 0) return
  e.preventDefault()
  row.value?.querySelectorAll<HTMLElement>('[data-step]')[to]?.focus()
}
function onDocDown(e: PointerEvent) {
  if (open.value && !(e.target as HTMLElement).closest?.('[data-loop-card],[data-loop-trigger]')) {
    open.value = null
    emit('select', null)
  }
}
function onDocKey(e: KeyboardEvent) {
  if (e.key === 'Escape') close()
}

// Sparks run back along every arc the run has taken: a burst when it goes back, then now and then
const pathEls = new Map<string, SVGPathElement>()
function setPath(key: string, el: unknown) {
  if (el) pathEls.set(key, el as SVGPathElement)
  else pathEls.delete(key)
}
interface Spark { id: number, key: string, start: number }
interface SparkView { id: number, d: string, x1: number, y1: number, x2: number, y2: number, o: number }
let sparkList: Spark[] = []
let sparkId = 0
const sparkViews = ref<SparkView[]>([])
const nextAmbient = new Map<string, number>()
const sparking = ref(false)
let rest: ReturnType<typeof setTimeout> | undefined
let reduced = false
const onScreen = useTicker(root, (_, now) => frame(now), { active: sparking })
function spawn(key: string, delays: number[]) {
  if (reduced || !onScreen.value) return
  const now = performance.now()
  for (const d of delays) sparkList.push({ id: ++sparkId, key, start: now + d })
  sparking.value = true
}
/** Sends the sparks that are due, then sleeps until the next one */
function ambient() {
  clearTimeout(rest)
  if (reduced || !onScreen.value) return
  const now = performance.now()
  let next = Infinity
  for (const l of validLoops.value) {
    if (l.count <= 0) continue
    let due = nextAmbient.get(l.key)
    if (due == null || now >= due) {
      if (due != null) spawn(l.key, [0, 25 + Math.random() * 50])
      due = now + 1400 + Math.random() * 1200
      nextAmbient.set(l.key, due)
    }
    next = Math.min(next, due)
  }
  if (next < Infinity) rest = setTimeout(ambient, next - now)
}
watch(onScreen, () => {
  nextAmbient.clear()
  ambient()
})
function frame(now: number) {
  const views: SparkView[] = []
  sparkList = sparkList.filter((s) => {
    const p = pathEls.get(s.key)
    if (!p) return false
    if (now < s.start) return true
    const total = p.getTotalLength()
    const head = (now - s.start) / 1000 * SPARK.speed
    if (head - SPARK.len >= total) return false
    const h = Math.min(head, total)
    const t = Math.max(0, head - SPARK.len)
    const len = h - t
    const pts: string[] = []
    for (let i = 0; i <= 9; i++) {
      const pt = p.getPointAtLength(h - len * i / 9)
      pts.push(`${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    }
    const hp = p.getPointAtLength(h)
    const tp = p.getPointAtLength(t)
    views.push({ id: s.id, d: `M${pts.join(' L')}`, x1: tp.x, y1: tp.y, x2: hp.x, y2: hp.y, o: Math.min(1, len / (head < total ? SPARK.fadeIn : SPARK.fadeOut)) })
    return true
  })
  sparkViews.value = views
  sparking.value = sparkList.length > 0
}
watch(() => validLoops.value.map(l => [l.key, l.count] as const), (now, before) => {
  const prev = new Map(before ?? [])
  for (const [key, count] of now) {
    const was = prev.get(key) ?? count
    if (was < count) {
      spawn(key, [30, 105, 130, 530, 555])
      nextAmbient.set(key, performance.now() + 2200 + Math.random() * 800)
    }
    else if (count <= 0) {
      nextAmbient.delete(key)
      sparkList = sparkList.filter(s => s.key !== key)
    }
  }
  ambient()
})

const seen = ref(false)
let ro: ResizeObserver | undefined
let io: IntersectionObserver | undefined
onMounted(() => {
  const el = root.value
  if (!el) return
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const layout = () => {
    stacked.value = el.clientWidth < 800
    nextTick(measure)
  }
  layout()
  ro = new ResizeObserver(layout)
  ro.observe(el)
  if (row.value) ro.observe(row.value)
  io = new IntersectionObserver(([entry]) => {
    if (entry?.isIntersecting) {
      seen.value = true
      io?.disconnect()
    }
  })
  io.observe(el)
  document.addEventListener('pointerdown', onDocDown)
  document.addEventListener('keydown', onDocKey)
  ambient()
})
watch(() => props.steps.map(s => `${s.id}${s.status}${s.summary}`).join(), () => nextTick(measure))
onBeforeUnmount(() => {
  ro?.disconnect()
  io?.disconnect()
  clearTimeout(rest)
  document.removeEventListener('pointerdown', onDocDown)
  document.removeEventListener('keydown', onDocKey)
})

// What the steps are called follows time and tokens once a second
const spoken = shallowRef(props.steps)
let spokenAt = 0
let speak: ReturnType<typeof setTimeout> | undefined
watch(() => props.steps, (now) => {
  clearTimeout(speak)
  const set = () => {
    spoken.value = props.steps
    spokenAt = performance.now()
  }
  const same = now.length === spoken.value.length && now.every((s, i) => s.id === spoken.value[i]!.id && s.status === spoken.value[i]!.status)
  const wait = same ? 1000 - (performance.now() - spokenAt) : 0
  if (wait <= 0) set()
  else speak = setTimeout(set, wait)
}, { deep: true })
onBeforeUnmount(() => clearTimeout(speak))

const statusWord: Record<LoopStepStatus, string> = { queued: 'queued', running: 'running', done: 'done', failed: 'failed' }
function stepAria(s: LoopStep, i: number) {
  const parts = [s.label, `step ${i + 1} of ${props.steps.length}`, statusWord[s.status]]
  if (s.model) parts.push(s.model)
  if (s.summary) parts.push(s.summary)
  if (fmt(s.time)) parts.push(fmt(s.time))
  if (tokensShort(s.tokens)) parts.push(`${tokensShort(s.tokens)} tokens`)
  const runs = runsOf(s.id)
  if (runs > 1) parts.push(`ran ${runs} times`)
  return parts.join(', ')
}
</script>

<template>
  <section
    ref="root"
    class="alp relative w-full min-w-0 rounded-[14px] px-6 pt-[22px] pb-6 text-xs tracking-[-0.15px]"
    :data-seen="seen || undefined"
    :data-stacked="stacked || undefined"
  >
    <span class="sr-only" role="status" aria-live="polite">{{ runState.text }}</span>

    <header class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <span class="flex min-w-0 items-center gap-2">
        <h3 class="alp-strong m-0 text-[13px] leading-5 font-medium">{{ title }}</h3>
        <span v-if="subtitle || logo" class="alp-muted flex min-w-0 items-center gap-1.5">
          <span v-if="logo" class="alp-tile"><UIcon :name="logo" class="size-2.5" /></span>
          <span class="truncate leading-5">{{ subtitle }}</span>
        </span>
      </span>
      <span class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span class="alp-muted flex items-center gap-2.5 leading-4 whitespace-nowrap tabular-nums">
          <span>Iteration {{ iterationShown }}</span>
          <span v-if="totalTime">{{ fmt(totalTime) }}</span>
          <span v-if="totalTokens">{{ tokensShort(totalTokens) }} tokens</span>
        </span>
        <span class="alp-pill inline-flex h-5 items-center gap-[5px] rounded-[5px] px-[7px] leading-4 font-medium whitespace-nowrap" :data-tone="runState.tone">
          <span v-if="runState.tone !== 'done'" class="alp-dot size-1.5 shrink-0 rounded-full bg-current" />{{ runState.text }}
        </span>
      </span>
    </header>

    <!-- Steps and the arcs underneath -->
    <div ref="row" class="relative mt-6" :style="{ height: rowHeight ? `${rowHeight}px` : undefined }">
      <svg class="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true">
        <path v-for="j in joints" :key="j.key" :d="j.d" :class="j.lit ? 'alp-edge-fill alp-fade' : 'alp-never-fill'" />
        <g v-for="a in arcs" :key="a.key" class="alp-arc transition-opacity duration-300" :class="!loopLit(a.key) && 'opacity-20'">
          <path
            :key="a.count > 0 ? 'taken' : 'never'"
            :ref="el => setPath(a.key, el)"
            :d="a.d"
            fill="none"
            stroke-width="1.5"
            pathLength="1"
            :class="a.count > 0 ? 'alp-taken' : 'alp-never'"
          />
          <path :d="a.head" :class="a.count > 0 ? 'alp-edge-fill alp-fade' : 'alp-never-fill'" />
        </g>
        <defs>
          <linearGradient v-for="s in sparkViews" :id="`alp-sp-${s.id}`" :key="s.id" gradientUnits="userSpaceOnUse" :x1="s.x1" :y1="s.y1" :x2="s.x2" :y2="s.y2">
            <stop offset="0" stop-color="var(--alp-spark)" stop-opacity="0" />
            <stop offset="1" stop-color="var(--alp-spark)" />
          </linearGradient>
        </defs>
        <path v-for="s in sparkViews" :key="s.id" :d="s.d" fill="none" :stroke="`url(#alp-sp-${s.id})`" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" :opacity="s.o" />
      </svg>

      <ol class="relative m-0 flex list-none p-0" :class="stacked ? 'flex-col gap-3 pe-20' : 'gap-[18px]'" aria-label="Steps">
        <li v-for="(s, i) in steps" :key="s.id" class="alp-li min-w-0" :class="!stacked && 'flex-1 basis-0'" :style="{ '--alp-i': i }">
          <button
            type="button"
            data-step
            data-loop-trigger
            class="alp-step relative grid h-[92px] w-full cursor-pointer grid-rows-[20px_18px_18px] content-start gap-1 rounded-[10px] px-3 pt-[11px] text-left focus-visible:outline-2 focus-visible:outline-offset-2"
            :class="!stepLit(s.id) && 'opacity-40'"
            :data-status="s.status"
            :aria-label="stepAria(spoken[i] ?? s, i)"
            :aria-expanded="open?.kind === 'step' && open.id === s.id"
            @click="select('step', s.id, $event)"
            @keydown="onStepKey($event, i)"
            @mouseenter="hover = { step: s.id }"
            @mouseleave="hover = null"
            @focus="hover = { step: s.id }"
            @blur="hover = null"
          >
            <span class="flex min-w-0 items-center">
              <PixelMark :cells="sparsePattern(s.agent?.id ?? s.id)" class="alp-dim me-[7px]" :color="agentColor(s, i)" :size="14" :cell="3" :gap="1" :twinkle="s.status === 'running'" twinkle-all />
              <span class="alp-label truncate text-[13px] leading-[18px] font-medium">{{ s.label }}</span>
              <span v-if="s.logo" class="alp-tile alp-dim ms-[7px]" :title="s.model">
                <UIcon :name="s.logo" class="size-2.5" :style="s.logoColor ? { color: s.logoColor } : undefined" />
              </span>
              <svg v-if="s.status !== 'running'" class="ms-auto shrink-0" width="14" height="12" viewBox="-2 0 24 24" aria-hidden="true">
                <template v-if="s.status === 'done'">
                  <circle cx="12" cy="12" r="10" class="alp-check-bg" />
                  <path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="alp-check" />
                </template>
                <template v-else-if="s.status === 'failed'">
                  <circle cx="12" cy="12" r="10" class="alp-x-bg" />
                  <path d="M9 9l6 6m0-6-6 6" fill="none" stroke-width="2.4" stroke-linecap="round" class="alp-check" />
                </template>
                <circle v-else cx="12" cy="12" r="9" fill="none" stroke-width="2" stroke-dasharray="3.5 3.2" class="alp-queued" />
              </svg>
            </span>
            <span class="alp-muted truncate leading-[18px]">{{ s.summary ?? (s.status === 'queued' ? 'Waiting for its turn' : '') }}</span>
            <span class="flex min-w-0 items-center">
              <span class="alp-muted shrink-0 text-[11px] leading-4 tabular-nums">{{ tokensShort(s.tokens) ? `${tokensShort(s.tokens)} tokens` : '–' }}</span>
              <span v-if="s.tools?.length" class="alp-dim -my-[3px] ms-auto -me-[3px] flex min-w-0 pt-1 pe-[3px] pb-1 ps-1">
                <span
                  v-for="(t, ti) in s.tools.slice(0, 3)"
                  :key="t.name"
                  class="alp-tile"
                  :class="ti % 2 === 1 && 'alp-tilt'"
                  :style="ti > 0 ? { marginInlineStart: '-4px' } : undefined"
                  :title="t.name"
                >
                  <UIcon :name="t.logo ?? 'i-lucide-wrench'" class="size-2.5" :style="t.color ? { color: t.color } : undefined" />
                </span>
              </span>
            </span>
            <span v-if="s.status === 'running'" class="alp-track absolute inset-x-[11px] bottom-2 h-1 rounded-sm" aria-hidden="true">
              <i class="alp-fill absolute inset-0" :class="s.progress == null && 'alp-sweep'" :style="`--alp-p:${s.progress == null ? 1 : Math.max(0.04, Math.min(s.progress, 1)).toFixed(3)}`">
                <i class="alp-fill-clip absolute inset-0 overflow-hidden rounded-sm"><i class="alp-fill-body absolute inset-0 overflow-hidden" /></i>
                <i class="alp-fill-head absolute inset-0" />
              </i>
            </span>
          </button>
        </li>
      </ol>

      <button
        v-for="a in arcs"
        :key="`c-${a.key}`"
        type="button"
        data-loop-trigger
        class="alp-chip absolute z-[1] inline-flex h-5 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center gap-[5px] rounded-[10px] px-[7px] text-[11px] leading-4 whitespace-nowrap transition-opacity duration-300 focus-visible:outline-2"
        :class="!loopLit(a.key) && 'opacity-30'"
        :data-taken="a.count > 0 || undefined"
        :style="{ left: `${a.pos.x}px`, top: `${a.pos.y}px` }"
        :aria-label="`${a.label ?? 'went back'}: ${labelOf(a.from)} back to ${labelOf(a.to)}, ${a.count} ${a.count === 1 ? 'time' : 'times'}`"
        :aria-expanded="open?.kind === 'loop' && open.id === a.key"
        @click="select('loop', a.key, $event)"
        @mouseenter="hover = { loop: a.key }"
        @mouseleave="hover = null"
      >
        <span v-if="a.label && !stacked" class="alp-chip-label">{{ a.label }}</span>
        <span :key="a.count" class="alp-roll alp-chip-count font-medium tabular-nums">{{ a.count }}×</span>
      </button>
    </div>

    <!-- Artifacts -->
    <div v-if="artifacts.length" class="alp-rule mt-6 pt-[22px]">
      <h4 class="alp-ink m-0 mb-3 text-xs leading-4 font-medium">
        Artifacts<span class="alp-muted ms-1.5 font-normal tabular-nums">{{ artifacts.length }}</span>
      </h4>
      <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-2.5 p-0">
        <li v-for="a in artifacts" :key="a.id" class="min-w-0 transition-opacity duration-300" :class="!artifactLit(a) && 'opacity-30'">
          <button
            type="button"
            data-loop-trigger
            class="alp-art grid w-full cursor-pointer rounded-[10px] px-1 pt-1 pb-[7.1px] text-left focus-visible:outline-2"
            :aria-expanded="open?.kind === 'artifact' && open.id === a.id"
            :aria-label="`${a.title}, ${a.kind}${a.status ? `, ${a.status}` : ''}`"
            @click="select('artifact', a.id, $event)"
          >
            <span class="alp-well relative block aspect-[16/10] overflow-hidden rounded-lg" :class="(a.status === 'pending' || !a.status) && !a.src && 'alp-pending'">
              <img v-if="a.src" :src="a.src" alt="" class="size-full object-cover object-top">
              <span
                v-else-if="a.status !== 'pending' && a.status && a.kind === 'screenshot'"
                class="alp-frame absolute top-3 bottom-0"
                :class="a.preview === 'mobile' ? 'left-1/2 w-[31.5%] -translate-x-1/2 rounded-t-lg' : 'inset-x-3 rounded-t-md'"
              >
                <span class="alp-frame-bar flex h-[11px] items-center gap-[3px] ps-1.5">
                  <i v-for="d in 3" :key="d" class="alp-ghost-2 block size-[3.5px] rounded-full" />
                </span>
                <span class="grid gap-x-2 gap-y-1" :class="a.preview === 'mobile' ? 'p-[7px]' : 'grid-cols-[1.4fr_1fr] px-[9px] py-2'">
                  <span class="grid content-start gap-1">
                    <i class="alp-ghost block h-1 w-[46%] rounded-sm" />
                    <i class="alp-ghost block rounded-[3px]" :class="a.preview === 'mobile' ? 'h-3.5' : 'h-6'" />
                    <i class="alp-ghost block h-1 w-[80%] rounded-sm" />
                    <i class="alp-ghost block h-1 w-[62%] rounded-sm" />
                  </span>
                  <span class="grid content-start gap-1">
                    <i class="alp-ghost block h-1 w-[40%] rounded-sm" />
                    <i class="alp-input block h-2 rounded-[3px]" />
                    <i class="alp-ghost-2 block h-[9px] rounded-[3px]" :class="a.status === 'fail' ? 'alp-bad-btn mt-2' : 'mt-1'" />
                  </span>
                </span>
              </span>
              <span v-else-if="a.status !== 'pending' && a.status && a.lines?.length" class="alp-frame absolute inset-x-3 top-3 bottom-0 overflow-hidden rounded-t-md px-2 pt-[6.75px]">
                <span v-for="(l, li) in a.lines.slice(0, 4)" :key="li" class="alp-mono alp-muted mt-px block truncate leading-3 whitespace-pre first:mt-3">{{ l }}</span>
              </span>
              <span
                v-if="a.status === 'pass' || a.status === 'fail'"
                class="alp-badge absolute end-1.5 top-1.5 rounded-[5px] px-1.5 text-[11px] leading-[18px] font-medium"
                :data-tone="a.status"
              >{{ a.status === 'pass' ? 'Pass' : 'Fail' }}</span>
            </span>
            <span class="mt-2.5 flex min-w-0 items-center gap-1.5 ps-0.5">
              <span v-if="a.logo" class="alp-tile"><UIcon :name="a.logo" class="size-2.5" /></span>
              <span class="alp-ink truncate leading-[18px] font-medium">{{ a.title }}</span>
            </span>
            <span class="alp-muted mt-0.5 truncate px-0.5 text-[11px] leading-4">
              {{ a.status === 'pending' || !a.status ? 'Pending' : (a.kind === 'log' ? 'Log' : 'Screenshot') }}<template v-if="a.step"> · {{ labelOf(a.step) }}</template>
            </span>
          </button>
        </li>
      </ul>
    </div>
    <slot />

    <!-- The card of whatever is open -->
    <div
      v-if="open"
      ref="cardEl"
      data-loop-card
      tabindex="-1"
      role="dialog"
      :aria-label="openStep?.label ?? openArtifact?.title ?? openLoop?.label ?? 'Loop'"
      class="alp-card absolute z-10 w-[260px] rounded-xl p-3.5 text-[12.5px] outline-none"
      :style="{ left: `${cardPos.left}px`, top: `${cardPos.top}px` }"
    >
      <template v-if="openStep">
        <p class="alp-strong m-0 flex items-center gap-2 text-[13.5px] font-medium">
          {{ openStep.label }}<span class="alp-muted font-normal">· {{ statusWord[openStep.status] }}</span>
        </p>
        <dl class="m-0 mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <template v-if="openStep.model">
            <dt class="alp-muted">Model</dt><dd class="alp-text m-0 truncate">{{ openStep.model }}</dd>
          </template>
          <template v-if="openStep.summary">
            <dt class="alp-muted">Did</dt><dd class="alp-text m-0">{{ openStep.summary }}</dd>
          </template>
          <template v-if="fmt(openStep.time)">
            <dt class="alp-muted">Time</dt><dd class="alp-text m-0">{{ fmt(openStep.time) }}</dd>
          </template>
          <template v-if="tokensShort(openStep.tokens)">
            <dt class="alp-muted">Tokens</dt><dd class="alp-text m-0">{{ tokensShort(openStep.tokens) }}</dd>
          </template>
          <dt class="alp-muted">Runs</dt><dd class="alp-text m-0">{{ runsOf(openStep.id) }}</dd>
          <template v-if="openStep.tools?.length">
            <dt class="alp-muted">Tools</dt><dd class="alp-text m-0">{{ openStep.tools.map(t => t.name).join(', ') }}</dd>
          </template>
        </dl>
      </template>
      <template v-else-if="openLoop">
        <p class="alp-strong m-0 text-[13.5px] font-medium">
          {{ openLoop.label ?? 'Went back' }} · {{ openLoop.count }}×
        </p>
        <p class="alp-muted m-0 mt-1">
          {{ labelOf(openLoop.from) }} back to {{ labelOf(openLoop.to) }}
        </p>
        <ul v-if="openLoop.reasons?.length" class="alp-text m-0 mt-2 grid list-disc gap-0.5 ps-4">
          <li v-for="(r, ri) in openLoop.reasons" :key="ri">
            {{ r }}
          </li>
        </ul>
        <p v-else-if="!openLoop.count" class="alp-text m-0 mt-2">
          Hasn't happened in this run.
        </p>
      </template>
      <template v-else-if="openArtifact">
        <p class="alp-strong m-0 text-[13.5px] font-medium">
          {{ openArtifact.title }}
        </p>
        <p class="alp-muted m-0 mt-1">
          {{ openArtifact.meta ?? (openArtifact.kind === 'log' ? 'Log' : 'Screenshot') }}<template v-if="openArtifact.step">
            · {{ labelOf(openArtifact.step) }}
          </template>
        </p>
        <pre v-if="openArtifact.lines?.length" class="alp-mono alp-text alp-well m-0 mt-2 max-h-40 overflow-auto rounded-md p-2 text-[11px] leading-relaxed">{{ openArtifact.lines.join('\n') }}</pre>
      </template>
    </div>
  </section>
</template>

<style>
.alp {
  --alp-fg: var(--ui-text-highlighted);
  --alp-card: var(--ui-bg);
  --alp-box: var(--ui-bg);
  --alp-well: color-mix(in srgb, var(--alp-fg) 2.7%, var(--ui-bg));
  --alp-line: color-mix(in srgb, var(--alp-fg) 6%, transparent);
  --alp-muted-c: color-mix(in srgb, var(--alp-fg) 45%, transparent);
  --alp-text-c: color-mix(in srgb, var(--alp-fg) 61%, transparent);
  --alp-faint: color-mix(in srgb, var(--alp-fg) 27%, transparent);
  --alp-ink-c: color-mix(in srgb, var(--alp-fg) 88%, transparent);
  --alp-edge: color-mix(in srgb, var(--alp-fg) 30%, var(--alp-card));
  --alp-never: color-mix(in srgb, var(--alp-fg) 16%, var(--alp-card));
  --alp-ghost: color-mix(in srgb, var(--alp-fg) 6%, transparent);
  --alp-ghost-2: color-mix(in srgb, var(--alp-fg) 10%, transparent);
  --alp-spark: #0090fe;
  --alp-run: rgb(0 96 226);
  --alp-head: rgb(0 96 226 / 0.78);
  --alp-run-bg: rgb(0 96 226 / 0.08);
  --alp-run-fg: rgb(0 109 203 / 0.95);
  --alp-ok-bg: rgb(0 164 51 / 0.1);
  --alp-ok-fg: rgb(0 125 46 / 0.88);
  --alp-bad: #e5484d;
  --alp-bad-bg: rgb(245 43 0 / 0.094);
  --alp-bad-fg: rgb(215 36 0 / 0.85);
  --alp-tag: color-mix(in srgb, var(--alp-fg) 4%, transparent);
  --alp-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --alp-shadow-on: 0 0 0 0.5px rgb(0 0 0 / 0.14), 0 1px 1px -1px rgb(0 0 0 / 0.12), 0 2px 4px 0 rgb(0 0 0 / 0.06);
  --alp-tile-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.06);
  --alp-pop: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.18), 0 1px 2px rgb(0 0 0 / 0.05);
  background: var(--alp-card);
  box-shadow: var(--alp-shadow);
  color: var(--alp-text-c);
}
.dark .alp {
  --alp-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --alp-box: color-mix(in srgb, var(--alp-fg) 7%, var(--alp-card));
  --alp-well: color-mix(in srgb, var(--alp-fg) 3.5%, var(--alp-card));
  --alp-line: color-mix(in srgb, var(--alp-fg) 8%, transparent);
  --alp-muted-c: color-mix(in srgb, var(--alp-fg) 46%, transparent);
  --alp-text-c: color-mix(in srgb, var(--alp-fg) 62%, transparent);
  --alp-faint: color-mix(in srgb, var(--alp-fg) 28%, transparent);
  --alp-ink-c: color-mix(in srgb, var(--alp-fg) 90%, transparent);
  --alp-edge: color-mix(in srgb, var(--alp-fg) 32%, var(--alp-card));
  --alp-never: color-mix(in srgb, var(--alp-fg) 18%, var(--alp-card));
  --alp-spark: #4d8dff;
  --alp-run: #4d8dff;
  --alp-head: rgb(77 141 255 / 0.85);
  --alp-run-bg: rgb(77 141 255 / 0.14);
  --alp-run-fg: #7fb0ff;
  --alp-ok-bg: rgb(70 200 120 / 0.14);
  --alp-ok-fg: #6fd398;
  --alp-bad: #ff6369;
  --alp-bad-bg: rgb(255 90 80 / 0.16);
  --alp-bad-fg: #ff8f8a;
  --alp-tag: color-mix(in srgb, var(--alp-fg) 7%, transparent);
  --alp-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --alp-shadow-on: 0 0 0 0.5px rgb(255 255 255 / 0.2), 0 1px 3px rgb(0 0 0 / 0.5);
  --alp-tile-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.14), 0 1px 2px rgb(0 0 0 / 0.4);
  --alp-pop: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 12px 28px -10px rgb(0 0 0 / 0.6);
}
.alp-strong { color: var(--alp-fg); }
.alp-ink { color: var(--alp-ink-c); }
.alp-text { color: var(--alp-text-c); }
.alp-muted { color: var(--alp-muted-c); }
.alp-mono { font-family: ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, monospace; font-size: 8.5px; letter-spacing: 0; }
.alp-rule { border-top: 1px solid var(--alp-line); }
.alp-well { background-color: var(--alp-well); box-shadow: 0 0 0 0.5px var(--alp-line); }

.alp-tile {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  border-radius: 4px;
  background: var(--alp-box);
  box-shadow: var(--alp-tile-shadow);
  color: var(--alp-fg);
}
.alp-tilt { transform: rotate(4deg) translateY(-0.5px); }

/* Header pill */
.alp-pill { background: var(--alp-tag); color: var(--alp-muted-c); }
.alp-pill[data-tone="running"] { background: var(--alp-run-bg); color: var(--alp-run-fg); }
.alp-pill[data-tone="done"] { background: var(--alp-ok-bg); color: var(--alp-ok-fg); }
.alp-pill[data-tone="failed"] { background: var(--alp-bad-bg); color: var(--alp-bad-fg); }
.alp-pill[data-tone="running"] .alp-dot { animation: alp-pulse 1.6s ease-in-out infinite; }

/* Step cards */
.alp-step {
  background: var(--alp-well);
  box-shadow: 0 0 0 0.5px var(--alp-line);
  outline-color: var(--alp-spark);
  transition: box-shadow 0.2s, opacity 0.28s, background-color 0.3s;
}
.alp-step .alp-label { color: var(--alp-fg); }
.alp-step[data-status="done"] { background-color: var(--alp-box); box-shadow: var(--alp-shadow); }
.alp-step[data-status="queued"] .alp-label { color: var(--alp-muted-c); }
.alp-step[data-status="queued"] .alp-dim { opacity: 0.45; }
.alp-step[data-status="failed"] { box-shadow: 0 0 0 0.5px var(--alp-bad), var(--alp-shadow); }
.alp-step[data-status="running"] {
  background:
    radial-gradient(90% 130% at 0% 0%, color-mix(in srgb, var(--alp-run) 12%, transparent), transparent 70%),
    radial-gradient(70% 120% at 100% 100%, color-mix(in srgb, var(--alp-run) 7%, transparent), transparent 70%),
    var(--alp-box);
  box-shadow: var(--alp-shadow-on), 0 4px 10px -4px rgb(0 0 0 / 0.1);
  overflow: clip;
}
.alp-step[data-status="running"]::after {
  content: "";
  position: absolute;
  inset: 0 auto 0 0;
  width: 250%;
  background: linear-gradient(100deg, transparent 30%, color-mix(in srgb, var(--alp-run) 9.4%, transparent) 50%, transparent 70%);
  animation: alp-sheen 1.8s ease-in-out infinite;
  pointer-events: none;
}
.alp-check-bg { fill: var(--alp-muted-c); }
.alp-x-bg { fill: var(--alp-bad); }
.alp-check { stroke: var(--alp-box); }
.alp-queued { stroke: var(--alp-faint); }

/* Progress of the running step: a sheen inside, a glowing head at its end. Moved by transform, so it never lays out */
.alp-track { background: color-mix(in srgb, var(--alp-run) 8.5%, transparent); }
.alp-fill { --alp-rim: color-mix(in srgb, var(--alp-run) 51%, transparent); }
.alp-fill:dir(rtl):not(.alp-sweep) { scale: -1 1; }
.alp-fill-clip::after {
  content: "";
  position: absolute;
  inset: 0;
  box-shadow: inset 0.5px 0 0 var(--alp-rim);
}
.alp-fill-body {
  background: linear-gradient(90deg, color-mix(in srgb, var(--alp-run) 25.5%, transparent), color-mix(in srgb, var(--alp-run) 64%, transparent));
  box-shadow: inset 0 0.5px 0 var(--alp-rim), inset 0 -0.5px 0 var(--alp-rim);
  transform: scaleX(var(--alp-p));
  transform-origin: 0 50%;
  transition: transform 0.6s ease;
}
.alp-fill-head { transform: translateX(calc((var(--alp-p) - 1) * 100%)); transition: transform 0.6s ease; }
.alp-fill-body::before {
  content: "";
  position: absolute;
  inset: 0 auto 0 0;
  width: 50%;
  background: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.55), transparent);
  animation: alp-shine 1.6s ease-in-out infinite;
}
.alp-fill-head::after {
  content: "";
  position: absolute;
  top: -2px;
  bottom: -2px;
  right: -1px;
  width: 3px;
  border-radius: 2px;
  background: var(--alp-head);
  box-shadow: 0 0 6px 1px color-mix(in srgb, var(--alp-run) 60%, transparent);
}
.alp-sweep {
  right: auto;
  width: 35%;
  animation: alp-sweep 1.6s cubic-bezier(0.45, 0, 0.55, 1) infinite;
}

/* Arcs */
.alp-never { stroke: var(--alp-never); }
.alp-taken { stroke: var(--alp-edge); stroke-dasharray: 1; }
.alp-never-fill { fill: var(--alp-never); }
.alp-edge-fill { fill: var(--alp-edge); }
.alp-fade { animation: alp-fade 0.24s ease backwards; }
.alp[data-seen] .alp-taken { animation: alp-draw 0.56s cubic-bezier(0.32, 0.72, 0.24, 1) both; }
.alp-chip {
  background: var(--alp-box);
  box-shadow: var(--alp-shadow);
  color: var(--alp-faint);
  outline-color: var(--alp-spark);
  transition: box-shadow 0.2s, opacity 0.28s, color 0.2s;
}
.alp-chip-label, .alp-chip-count { transition: color 0.2s; }
.alp-chip[data-taken] .alp-chip-label { color: var(--alp-text-c); }
.alp-chip[data-taken] .alp-chip-count { color: var(--alp-ink-c); }

/* Artifacts */
.alp-art { outline-color: var(--alp-spark); }
.alp-frame { background: var(--alp-box); box-shadow: 0 0 0 0.5px var(--alp-line), 0 1px 2px rgb(0 0 0 / 0.04); }
.alp-frame-bar { box-shadow: inset 0 -0.5px 0 var(--alp-line); }
.alp-ghost { background: var(--alp-ghost); }
.alp-ghost-2 { background: var(--alp-ghost-2); }
.alp-input { box-shadow: inset 0 0 0 0.5px var(--alp-ghost-2); }
.alp-bad-btn { outline: 1px solid color-mix(in srgb, var(--alp-bad) 70%, transparent); outline-offset: 2px; }
.alp-badge { box-shadow: 0 1px 2px rgb(0 0 0 / 0.08); }
.alp-badge[data-tone="pass"] { background: linear-gradient(var(--alp-ok-bg), var(--alp-ok-bg)), var(--alp-box); color: var(--alp-ok-fg); }
.alp-badge[data-tone="fail"] { background: linear-gradient(var(--alp-bad-bg), var(--alp-bad-bg)), var(--alp-box); color: var(--alp-bad-fg); }
.alp-pending::before {
  content: "";
  position: absolute;
  inset: 0 auto 0 0;
  width: 250%;
  background: linear-gradient(100deg, transparent 30%, color-mix(in srgb, var(--alp-fg) 5%, transparent) 50%, transparent 70%);
  animation: alp-sheen 1.6s ease-in-out infinite;
}
.alp-card { background: var(--alp-box); box-shadow: var(--alp-pop); }

/* On first view the steps and counts settle in */
.alp:not([data-seen]) .alp-li,
.alp:not([data-seen]) .alp-chip {
  visibility: hidden;
}
.alp[data-seen] .alp-li {
  animation: alp-in 0.36s cubic-bezier(0.32, 0.72, 0.24, 1) calc(var(--alp-i) * 60ms) backwards;
}
.alp[data-seen] .alp-chip {
  animation: alp-fade 0.3s ease 0.4s backwards;
}
.alp-roll {
  display: inline-block;
  animation: alp-roll 0.42s cubic-bezier(0.32, 0.72, 0.24, 1) backwards;
}
.alp-card {
  animation: alp-pop 200ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}

@keyframes alp-in {
  from { opacity: 0; transform: translateY(4px); }
}
@keyframes alp-draw {
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
}
@keyframes alp-fade {
  from { opacity: 0; }
}
@keyframes alp-roll {
  from { opacity: 0; transform: translateY(60%); filter: blur(2px); }
}
@keyframes alp-pulse {
  0%, 100% { opacity: 0.35; }
  50% { opacity: 1; }
}
@keyframes alp-sheen {
  from { transform: translateX(-90%); }
  to { transform: translateX(30%); }
}
@keyframes alp-shine {
  from { transform: translateX(-100%); }
  to { transform: translateX(300%); }
}
@keyframes alp-sweep {
  from { transform: translateX(-100%); }
  to { transform: translateX(285.714%); }
}
@keyframes alp-pop {
  from { opacity: 0; transform: translateY(-4px); }
}
@media (prefers-reduced-motion: reduce) {
  .alp *,
  .alp *::before,
  .alp *::after {
    animation: none !important;
    transition: none !important;
  }
  .alp .alp-li,
  .alp .alp-chip { visibility: visible; }
}
</style>

<script lang="ts">
export interface DiffLine {
  /** add, del or ctx (unchanged context) */
  type: 'add' | 'del' | 'ctx'
  text: string
}
export interface DiffEdit {
  /** Seconds since the run started */
  at: number
  /** Path, e.g. "components/hero.tsx" – the folder shows quieter */
  file: string
  added: number
  removed: number
  /** A binary file – no line counts, a gray dot instead of a bar */
  binary?: boolean
  diff?: DiffLine[]
}
export interface DiffAgent { id: string, name: string }

const RAMP = 7
const IMAGE = /\.(png|jpe?g|gif|webp|svg|ico|avif)$/i

function clock(s: number) {
  const t = Math.max(0, Math.round(s))
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}
function split(path: string) {
  const i = path.lastIndexOf('/')
  return i < 0 ? { dir: '', name: path } : { dir: path.slice(0, i + 1), name: path.slice(i + 1) }
}
function short(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, '')}k` : String(n)
}
function niceMax(v: number) {
  if (v <= 0) return 4
  const raw = v / 4
  const p = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= raw) ?? 10 * p
  return Math.ceil(v / step) * step
}
// The ramp is a cubic with flat handles: x(s) = 1.5s − 1.5s² + s³, y(s) = smoothstep
function rampAt(f: number) {
  let lo = 0
  let hi = 1
  for (let i = 0; i < 18; i++) {
    const s = (lo + hi) / 2
    if (1.5 * s - 1.5 * s * s + s * s * s < f) lo = s
    else hi = s
  }
  const s = (lo + hi) / 2
  return 3 * s * s - 2 * s * s * s
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import AgentMark from './AgentMark.vue'

export interface DiffTimelineProps {
  /** The agent – its id gives it its own pixel mark */
  agent: DiffAgent
  /** Quiet text after the name, e.g. the pull request */
  context?: string
  /** Every edit; the scales come from all of them, so nothing rescales while the run plays */
  edits: DiffEdit[]
  /** Seconds since the run started – later edits stay hidden. Defaults to the last edit */
  elapsed?: number
  /** Still writing: the mark twinkles, the line ends glow and the status names the file */
  live?: boolean
  /** Length of the time axis in seconds – defaults to the run, rounded up to a minute */
  duration?: number
  /** File rows shown before the list scrolls */
  maxRows?: number
}

const props = withDefaults(defineProps<DiffTimelineProps>(), {
  elapsed: undefined,
  live: false,
  duration: undefined,
  maxRows: 7,
})

const uid = useId()
const ROW = 30
const CHART_H = 184
const TOP = 6
const PLOT_H = 155.5
const PL = 39
const PR = 16

const sorted = computed(() => props.edits.map((e, i) => ({ ...e, i })).sort((a, b) => a.at - b.at))
const lastAt = computed(() => sorted.value.at(-1)?.at ?? 0)
const now = computed(() => props.elapsed ?? lastAt.value)
const span = computed(() => props.duration ?? Math.max(60, Math.ceil(lastAt.value / 60) * 60))
const visible = computed(() => sorted.value.filter(e => e.at <= now.value))

const totalAdded = computed(() => sorted.value.reduce((s, e) => s + e.added, 0))
const yMax = computed(() => niceMax(totalAdded.value))
const ticksY = computed(() => [4, 3, 2, 1, 0].map(k => (yMax.value / 4) * k))
const ticksX = computed(() => {
  const n = Math.max(1, Math.round(span.value / 60))
  const step = n > 8 ? Math.ceil(n / 4) : 1
  const out: number[] = []
  for (let m = 0; m <= n; m += step) out.push(m * 60)
  if (out.at(-1) !== n * 60) out.push(n * 60)
  return out
})

// Measured so the SVG keeps 1px lines crisp at any width
const root = ref<HTMLElement>()
const width = ref(580)
let ro: ResizeObserver | undefined
onMounted(() => {
  if (!root.value) return
  width.value = root.value.clientWidth
  ro = new ResizeObserver(([e]) => {
    if (e) width.value = e.contentRect.width
  })
  ro.observe(root.value)
})
onBeforeUnmount(() => ro?.disconnect())

const plotW = computed(() => Math.max(40, width.value - PL - PR))
const base = TOP + PLOT_H
const x = (t: number) => PL + (Math.min(t, span.value) / span.value) * plotW.value
const y = (v: number) => base - (v / yMax.value) * PLOT_H

// Cumulative series – one step per edit, eased over a few seconds
interface Step { t0: number, t1: number, v0: number, v1: number }
function series(pick: (e: DiffEdit) => number) {
  const steps: Step[] = []
  let v = 0
  sorted.value.forEach((e, k) => {
    const next = sorted.value[k + 1]?.at ?? Infinity
    const d = pick(e)
    if (!d) return
    steps.push({ t0: e.at, t1: e.at + Math.max(0.5, Math.min(RAMP, (next - e.at) * 0.9)), v0: v, v1: v + d })
    v += d
  })
  return steps
}
const sAdd = computed(() => series(e => e.added))
const sDel = computed(() => series(e => e.removed))
const sNet = computed(() => series(e => e.added - e.removed))

function path(steps: Step[]) {
  let d = `M${x(0)},${y(0)}`
  for (const s of steps) {
    const mid = (x(s.t0) + x(s.t1)) / 2
    d += ` L${x(s.t0)},${y(s.v0)} C${mid},${y(s.v0)} ${mid},${y(s.v1)} ${x(s.t1)},${y(s.v1)}`
  }
  const end = steps.at(-1)?.v1 ?? 0
  return `${d} L${x(span.value)},${y(end)}`
}
const pAdd = computed(() => path(sAdd.value))
const pDel = computed(() => path(sDel.value))
const pNet = computed(() => path(sNet.value))
const area = (p: string) => `${p} L${x(span.value)},${base} L${x(0)},${base} Z`

function valueAt(steps: Step[], t: number) {
  let v = 0
  for (const s of steps) {
    if (t < s.t0) break
    v = t >= s.t1 ? s.v1 : s.v0 + (s.v1 - s.v0) * rampAt((t - s.t0) / (s.t1 - s.t0))
  }
  return v
}
const head = computed(() => ({
  x: x(now.value),
  add: y(valueAt(sAdd.value, now.value)),
  del: y(valueAt(sDel.value, now.value)),
  net: y(valueAt(sNet.value, now.value)),
}))

// Totals and files
const added = computed(() => visible.value.reduce((s, e) => s + e.added, 0))
const removed = computed(() => visible.value.reduce((s, e) => s + e.removed, 0))
const current = computed(() => visible.value.at(-1))

interface FileRow { path: string, dir: string, name: string, binary: boolean, image: boolean, added: number, removed: number, pieces: { added: number, removed: number, key: number }[], ats: number[] }
const maxLines = computed(() => {
  const m = new Map<string, number>()
  for (const e of sorted.value) m.set(e.file, (m.get(e.file) ?? 0) + e.added + e.removed)
  return Math.max(1, ...m.values())
})
const files = computed(() => {
  const m = new Map<string, FileRow>()
  for (const e of visible.value) {
    let f = m.get(e.file)
    if (!f) {
      f = { path: e.file, ...split(e.file), binary: false, image: IMAGE.test(e.file), added: 0, removed: 0, pieces: [], ats: [] }
      m.set(e.file, f)
    }
    f.ats.push(e.at)
    if (e.binary || (!e.added && !e.removed)) {
      f.binary = true
      continue
    }
    f.added += e.added
    f.removed += e.removed
    f.pieces.push({ added: e.added, removed: e.removed, key: e.i })
  }
  return [...m.values()]
})
const currentRow = computed(() => (props.live && current.value ? files.value.findIndex(f => f.path === current.value!.file) : -1))
const pct = (n: number) => `${(n / maxLines.value) * 100}%`

const status = computed(() => {
  if (props.live && current.value) return null
  const n = visible.value.length
  return `Done · ${n} edit${n === 1 ? '' : 's'} in ${clock(now.value)}`
})

// Hover a file row: its edits marked on the baseline
const hoverFile = ref<string | null>(null)
const marks = computed(() => (hoverFile.value ? visible.value.filter(e => e.file === hoverFile.value) : []))

// The open edit – pointer or arrow keys
const active = ref<number | null>(null)
const openEdit = computed(() => (active.value == null ? null : visible.value[active.value] ?? null))
const chart = ref<HTMLElement>()

function onMove(ev: PointerEvent) {
  if (!chart.value || !visible.value.length) return
  const px = ev.clientX - chart.value.getBoundingClientRect().left
  let best = 0
  let dist = Infinity
  visible.value.forEach((e, k) => {
    const d = Math.abs(x(e.at) - px)
    if (d < dist) {
      dist = d
      best = k
    }
  })
  active.value = best
}
function onKey(ev: KeyboardEvent) {
  const n = visible.value.length
  if (!n) return
  const k = active.value
  let next: number | null = k
  if (ev.key === 'ArrowRight') next = k == null ? 0 : Math.min(n - 1, k + 1)
  else if (ev.key === 'ArrowLeft') next = k == null ? n - 1 : Math.max(0, k - 1)
  else if (ev.key === 'Home') next = 0
  else if (ev.key === 'End') next = n - 1
  else if (ev.key === 'Escape' && k != null) next = null
  else return
  ev.preventDefault()
  active.value = next
}

const popLeft = computed(() => {
  if (!openEdit.value) return 0
  return Math.min(Math.max(x(openEdit.value.at) - 120, 8), width.value - 248)
})
const editText = computed(() => {
  const e = openEdit.value
  if (!e) return ''
  const counts = e.binary || (!e.added && !e.removed) ? 'binary' : `${e.added} added, ${e.removed} removed`
  const lines = (e.diff ?? []).filter(l => l.type !== 'ctx').map(l => `${l.type === 'add' ? 'added' : 'removed'}: ${l.text}`).join('. ')
  return `${e.file} at ${clock(e.at)}: ${counts}.${lines ? ` ${lines}` : ''}`
})
</script>

<template>
  <section
    ref="root"
    class="dtl @container relative w-full min-w-0 overflow-hidden rounded-[14px] bg-default text-[13px] text-default ring ring-default"
    :aria-labelledby="`${uid}-t`"
  >
    <!-- Header -->
    <header class="dtl-head flex items-start gap-3 px-4 pt-3.5 ps-[18px]">
      <AgentMark :id="agent.id" class="mt-[9px]" :size="12" :full="live" :working="live" />
      <div class="min-w-0 flex-1">
        <h3 :id="`${uid}-t`" class="m-0 truncate text-[13px] leading-[18px] font-medium text-highlighted">
          {{ agent.name }}<span v-if="context" class="font-normal text-muted"> · {{ context }}</span>
        </h3>
        <p class="m-0 mt-px truncate text-[12px] leading-4 text-muted" aria-live="polite">
          <template v-if="!status && current">
            Editing <span class="dtl-dir text-dimmed">{{ split(current.file).dir }}</span><span class="text-highlighted">{{ split(current.file).name }}</span>
          </template>
          <template v-else>
            {{ status }}
          </template>
        </p>
        <p class="dtl-totals-sm m-0 mt-1.5 hidden items-center gap-1.5 text-[12px] leading-4 tabular-nums">
          <span class="dtl-badge dtl-add">+{{ short(added) }}</span>
          <span class="dtl-badge dtl-del">−{{ short(removed) }}</span>
          <span class="ms-1 text-muted">across {{ files.length }} file{{ files.length === 1 ? '' : 's' }}</span>
        </p>
      </div>
      <p class="dtl-totals m-0 mt-1.5 flex shrink-0 items-center gap-1.5 text-[12px] leading-4 tabular-nums">
        <span class="dtl-badge dtl-add">+{{ added }}</span>
        <span class="dtl-badge dtl-del">−{{ removed }}</span>
        <span class="ms-1 text-muted">across {{ files.length }} file{{ files.length === 1 ? '' : 's' }}</span>
      </p>
    </header>

    <!-- Chart -->
    <div
      ref="chart"
      class="dtl-chart relative mt-[15px] outline-none"
      tabindex="0"
      role="group"
      :aria-label="`Lines changed over time, ${visible.length} edits – use the arrow keys to read them`"
      @pointermove="onMove"
      @pointerleave="active = null"
      @keydown="onKey"
      @blur="active = null"
    >
      <svg :width="width" :height="CHART_H" class="block overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient :id="`${uid}-ga`" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="var(--dtl-add)" stop-opacity="0.16" />
            <stop offset="1" stop-color="var(--dtl-add)" stop-opacity="0.02" />
          </linearGradient>
          <linearGradient :id="`${uid}-gd`" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="var(--dtl-del)" stop-opacity="0.14" />
            <stop offset="1" stop-color="var(--dtl-del)" stop-opacity="0.01" />
          </linearGradient>
          <clipPath :id="`${uid}-c`">
            <rect :x="0" :y="0" :width="head.x" :height="CHART_H" />
          </clipPath>
        </defs>

        <g class="dtl-axis">
          <template v-for="t in ticksY" :key="t">
            <line v-if="t" :x1="PL" :x2="width - PR" :y1="Math.round(y(t)) + 0.5" :y2="Math.round(y(t)) + 0.5" class="dtl-grid" />
            <text :x="30" :y="y(t)" text-anchor="end" dominant-baseline="central">{{ t }}</text>
          </template>
          <line :x1="PL" :x2="width - PR" :y1="Math.round(base) + 0.5" :y2="Math.round(base) + 0.5" class="dtl-base" />
          <text
            v-for="(t, k) in ticksX"
            :key="t"
            :x="k === 0 ? PL : k === ticksX.length - 1 ? width - PR : x(t)"
            :y="base + 15"
            :text-anchor="k === 0 ? 'start' : k === ticksX.length - 1 ? 'end' : 'middle'"
            dominant-baseline="central"
          >{{ clock(t) }}</text>
        </g>

        <g :clip-path="`url(#${uid}-c)`">
          <path :d="area(pAdd)" :fill="`url(#${uid}-ga)`" />
          <path :d="area(pDel)" :fill="`url(#${uid}-gd)`" />
          <path :d="pNet" class="dtl-net" />
          <path :d="pDel" class="dtl-line" stroke="var(--dtl-del)" />
          <path :d="pAdd" class="dtl-line" stroke="var(--dtl-add)" />
        </g>

        <line v-if="live" :x1="Math.round(head.x) + 0.5" :x2="Math.round(head.x) + 0.5" :y1="TOP" :y2="base" class="dtl-now" />
        <circle v-for="e in marks" :key="e.i" :cx="x(e.at)" :cy="base" r="3" class="dtl-mark" />
        <line v-if="openEdit" :x1="Math.round(x(openEdit.at)) + 0.5" :x2="Math.round(x(openEdit.at)) + 0.5" :y1="TOP" :y2="base" class="dtl-cursor" />

        <circle :cx="head.x" :cy="head.net" r="2.5" class="dtl-dot" fill="var(--dtl-net)" />
        <g :data-live="live || undefined" class="dtl-end">
          <circle :cx="head.x" :cy="head.del" r="5" class="dtl-halo" fill="var(--dtl-del)" />
          <circle :cx="head.x" :cy="head.del" r="3.5" class="dtl-dot" fill="var(--dtl-del)" />
          <circle :cx="head.x" :cy="head.add" r="5" class="dtl-halo" fill="var(--dtl-add)" />
          <circle :cx="head.x" :cy="head.add" r="3.5" class="dtl-dot" fill="var(--dtl-add)" />
        </g>
      </svg>

      <Transition name="dtl-pop">
        <div
          v-if="openEdit"
          class="dtl-pop pointer-events-none absolute top-0 z-10 w-60 rounded-lg bg-default p-2.5 text-[13px] ring ring-default"
          :style="{ left: `${popLeft}px` }"
        >
          <div class="flex items-center gap-2">
            <span class="min-w-0 flex-1 truncate"><span class="text-dimmed">{{ split(openEdit.file).dir }}</span><span class="text-highlighted">{{ split(openEdit.file).name }}</span></span>
            <span class="shrink-0 text-muted tabular-nums">{{ clock(openEdit.at) }}</span>
          </div>
          <div class="mt-0.5 flex gap-1.5 tabular-nums">
            <template v-if="openEdit.binary || (!openEdit.added && !openEdit.removed)">
              <span class="text-muted">binary</span>
            </template>
            <template v-else>
              <span class="dtl-t-add">+{{ openEdit.added }}</span>
              <span class="dtl-t-del">−{{ openEdit.removed }}</span>
            </template>
          </div>
          <div v-if="openEdit.diff?.length" class="dtl-code mt-2 overflow-hidden rounded-md">
            <div v-for="(l, k) in openEdit.diff.slice(0, 8)" :key="k" class="dtl-code-line" :data-type="l.type">
              <span class="dtl-sign">{{ l.type === 'add' ? '+' : l.type === 'del' ? '−' : ' ' }}</span>{{ l.text }}
            </div>
          </div>
        </div>
      </Transition>
      <p class="sr-only" aria-live="polite">{{ editText }}</p>
    </div>

    <!-- Files -->
    <div class="dtl-files mx-2 mt-3 overflow-y-auto" :style="{ height: `${maxRows * ROW}px` }">
      <ul class="relative m-0 list-none p-0" :aria-label="`Files changed: ${files.length}`">
        <span v-if="currentRow >= 0" class="dtl-wash absolute inset-x-0 rounded-lg bg-elevated" :style="{ top: `${currentRow * ROW}px`, height: `${ROW}px` }" aria-hidden="true" />
        <li
          v-for="f in files"
          :key="f.path"
          class="dtl-row relative grid items-center gap-3 px-2.5"
          :style="{ height: `${ROW}px` }"
          :data-dim="hoverFile && hoverFile !== f.path ? '' : undefined"
          @pointerenter="hoverFile = f.path"
          @pointerleave="hoverFile = null"
        >
          <span class="flex min-w-0 items-center gap-2.5">
            <svg viewBox="0 0 12 14" class="dtl-file size-[14px] shrink-0" :data-image="f.image || undefined" aria-hidden="true">
              <path d="M2 0h5.2L11 3.8V12a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2Z" fill="currentColor" opacity="0.35" />
              <path d="M2 0h5v3a1 1 0 0 0 1 1h3v8a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2Z" fill="currentColor" />
              <path d="M3 8h5M3 10.5h3.5" stroke="#fff" stroke-width="1.1" stroke-linecap="round" opacity="0.9" />
            </svg>
            <span class="truncate text-[12.5px] leading-[18px]"><span class="dtl-dir text-dimmed">{{ f.dir }}</span><span class="text-highlighted">{{ f.name }}</span></span>
          </span>
          <span class="flex min-w-0 items-center" aria-hidden="true">
            <span v-if="f.binary && !f.pieces.length" class="dtl-bin" />
            <span
              v-for="p in f.pieces"
              :key="p.key"
              class="dtl-piece"
              :style="{ width: `calc(${pct(p.added + p.removed)} - 2px)` }"
            >
              <span v-if="p.added" class="dtl-seg-add" :style="{ flexGrow: p.added }" />
              <span v-if="p.removed" class="dtl-seg-del" :style="{ flexGrow: p.removed }" />
            </span>
          </span>
          <span class="flex shrink-0 justify-end gap-1.5 text-[12px] leading-4 font-medium tabular-nums">
            <template v-if="f.binary && !f.pieces.length">
              <span class="text-muted">binary</span>
            </template>
            <template v-else>
              <span :class="f.added ? 'dtl-t-add' : 'dtl-zero'">+<span class="dtl-long">{{ f.added }}</span><span class="dtl-short">{{ short(f.added) }}</span></span>
              <span :class="f.removed ? 'dtl-t-del' : 'dtl-zero'">−<span class="dtl-long">{{ f.removed }}</span><span class="dtl-short">{{ short(f.removed) }}</span></span>
            </template>
          </span>
        </li>
      </ul>
    </div>

    <!-- Legend -->
    <footer class="flex items-center gap-4 px-4 pt-3 pb-3.5 text-[12px] leading-4 text-muted">
      <span class="flex items-center gap-2"><i class="dtl-key" style="background: var(--dtl-add)" />Added</span>
      <span class="flex items-center gap-2"><i class="dtl-key" style="background: var(--dtl-del)" />Removed</span>
      <span class="flex items-center gap-2"><i class="dtl-key dtl-key-net" />Net <span class="font-medium text-highlighted tabular-nums">{{ added - removed >= 0 ? '+' : '−' }}{{ Math.abs(added - removed) }}</span></span>
    </footer>
  </section>
</template>

<style>
.dtl {
  --dtl-add: #5fc88a;
  --dtl-del: #f04438;
  --dtl-net: #9a9a9a;
  --dtl-add-bar: #87d6a8;
  --dtl-del-bar: #f4736a;
  --dtl-add-text: #1e8a4f;
  --dtl-del-text: #c4320a;
  --dtl-add-soft: #e8f7ee;
  --dtl-del-soft: #fdeceb;
  --dtl-doc: #0190fe;
  --dtl-doc-image: #ee3e9e;
}
.dark .dtl {
  --dtl-add: #5fc88a;
  --dtl-del: #f0564a;
  --dtl-net: #7a7a7c;
  --dtl-add-bar: #65a27f;
  --dtl-del-bar: #c0574e;
  --dtl-add-text: #7dcf9f;
  --dtl-del-text: #ff8a7a;
  --dtl-add-soft: #2a3530;
  --dtl-del-soft: #3c2727;
  --dtl-doc: #4fb0fe;
  --dtl-doc-image: #f06db5;
}
.dtl-badge {
  display: inline-flex;
  align-items: center;
  height: 19px;
  padding: 0 6px;
  border-radius: 5px;
  font-weight: 500;
}
.dtl-add.dtl-badge { background: var(--dtl-add-soft); color: var(--dtl-add-text); }
.dtl-del.dtl-badge { background: var(--dtl-del-soft); color: var(--dtl-del-text); }
.dtl-t-add { color: var(--dtl-add-text); }
.dtl-t-del { color: var(--dtl-del-text); }
.dtl-zero { color: var(--ui-text-dimmed); }
.dtl-short { display: none; }

.dtl-chart:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: -2px; border-radius: 8px; }
.dtl-axis text { font-size: 11px; fill: var(--ui-text-dimmed); font-variant-numeric: tabular-nums; }
.dtl-grid { stroke: var(--ui-border); stroke-dasharray: 2 4; }
.dtl-base { stroke: var(--ui-border-accented); }
.dtl-line { fill: none; stroke-width: 1.6; stroke-linejoin: round; stroke-linecap: round; }
.dtl-net { fill: none; stroke: var(--dtl-net); stroke-width: 1; stroke-dasharray: 3 3; }
.dtl-now { stroke: var(--ui-border-accented); stroke-dasharray: 2 3; }
.dtl-cursor { stroke: var(--ui-text-dimmed); }
.dtl-mark { fill: var(--dtl-add); opacity: 0.35; }
.dtl-dot { stroke: var(--ui-bg); stroke-width: 1.5; }
.dtl-halo { opacity: 0; transform-box: fill-box; transform-origin: center; }
.dtl-end[data-live] .dtl-halo { animation: dtl-breathe 1.8s ease-out infinite; }

.dtl-pop { box-shadow: 0 8px 24px -8px rgb(0 0 0 / 0.16); }
.dtl-pop-enter-active, .dtl-pop-leave-active { transition: opacity 140ms ease, transform 140ms ease; }
.dtl-pop-enter-from, .dtl-pop-leave-to { opacity: 0; transform: translateY(2px); }
.dtl-code { font: 11.5px/1.6 ui-monospace, SFMono-Regular, Menlo, monospace; }
.dtl-code-line { white-space: pre; overflow: hidden; text-overflow: ellipsis; padding: 0 6px; color: var(--ui-text-muted); }
.dtl-code-line[data-type='add'] { background: var(--dtl-add-soft); color: var(--dtl-add-text); }
.dtl-code-line[data-type='del'] { background: var(--dtl-del-soft); color: var(--dtl-del-text); }
.dtl-sign { display: inline-block; width: 1.1em; }

.dtl-row { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; transition: opacity 160ms ease; animation: dtl-rise 520ms cubic-bezier(0.22, 1, 0.36, 1) both; }
.dtl-row[data-dim] { opacity: 0.35; }
.dtl-file { color: var(--dtl-doc); }
.dtl-file[data-image] { color: var(--dtl-doc-image); }
.dtl-wash { transition: top 360ms cubic-bezier(0.22, 1, 0.36, 1); }
.dtl-piece {
  display: flex;
  flex: none;
  height: 5px;
  margin-right: 2px;
  border-radius: 2px;
  overflow: hidden;
  animation: dtl-grow 600ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.dtl-seg-add { background: var(--dtl-add-bar); }
.dtl-seg-del { background: var(--dtl-del-bar); }
.dtl-bin { width: 5px; height: 5px; border-radius: 1.5px; background: var(--ui-text-dimmed); }
.dtl-key { display: block; width: 12px; height: 2px; border-radius: 1px; }
.dtl-key-net { background: repeating-linear-gradient(90deg, var(--dtl-net) 0 3px, transparent 3px 5px); height: 1px; }

@container (max-width: 440px) {
  .dtl-totals { display: none; }
  .dtl-totals-sm { display: flex; }
  .dtl-dir { display: none; }
  .dtl-long { display: none; }
  .dtl-short { display: inline; }
}

@keyframes dtl-breathe {
  0% { opacity: 0.45; transform: scale(1); }
  100% { opacity: 0; transform: scale(2.2); }
}
@keyframes dtl-rise {
  from { opacity: 0; transform: translateY(6px); filter: blur(4px); }
}
@keyframes dtl-grow {
  from { width: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .dtl-row, .dtl-piece, .dtl-end[data-live] .dtl-halo { animation: none; }
  .dtl-wash, .dtl-row { transition: none; }
}
</style>

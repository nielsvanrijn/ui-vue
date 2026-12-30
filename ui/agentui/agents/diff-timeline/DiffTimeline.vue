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

const RAMP = 7.2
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
function smooth(f: number) {
  return f * f * (3 - 2 * f)
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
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
  /** Still writing: the mark twinkles, a cursor follows the run and the status names the file */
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
const TOP = 22
const PLOT_H = 156
const CHART_H = 208
const PL = 40
const PR = 16

const sorted = computed(() => props.edits.map((e, i) => ({ ...e, i })).sort((a, b) => a.at - b.at))
const lastAt = computed(() => sorted.value.at(-1)?.at ?? 0)
const now = computed(() => props.elapsed ?? lastAt.value)
const span = computed(() => props.duration ?? Math.max(60, Math.ceil(lastAt.value / 60) * 60))
const count = computed(() => sorted.value.filter(e => e.at <= now.value).length)
const visible = computed(() => sorted.value.slice(0, count.value))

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

// Cumulative series – one eased step per edit
interface Step { t0: number, t1: number, v0: number, v1: number }
function series(pick: (e: DiffEdit) => number) {
  const steps: Step[] = []
  let v = 0
  sorted.value.forEach((e, k) => {
    const next = sorted.value[k + 1]?.at ?? Infinity
    const d = pick(e)
    if (!d) return
    steps.push({ t0: e.at, t1: e.at + Math.max(0.5, Math.min(RAMP, next - e.at)), v0: v, v1: v + d })
    v += d
  })
  return steps
}
const sAdd = computed(() => series(e => e.added))
const sDel = computed(() => series(e => e.removed))
const sNet = computed(() => series(e => e.added - e.removed))

function valueAt(steps: Step[], t: number) {
  let v = 0
  for (const s of steps) {
    if (t < s.t0) break
    v = t >= s.t1 ? s.v1 : s.v0 + (s.v1 - s.v0) * smooth((t - s.t0) / (s.t1 - s.t0))
  }
  return v
}

// Drawn once at full length; the head only moves what covers them
function path(steps: Step[]) {
  let d = ''
  for (let px = 0; ; px += 2) {
    const p = Math.min(px, plotW.value)
    d += `${d ? 'L' : 'M'}${(PL + p).toFixed(1)} ${y(valueAt(steps, (p / plotW.value) * span.value)).toFixed(1)}`
    if (p >= plotW.value) break
  }
  return d
}
const pAdd = computed(() => path(sAdd.value))
const pDel = computed(() => path(sDel.value))
const pNet = computed(() => path(sNet.value))
const shape = (p: string) => ({ clipPath: `path("${p}L${(PL + plotW.value).toFixed(1)} ${base}L${PL} ${base}Z")` })
const fillBox = computed(() => ({ left: `${PL}px`, top: `${TOP}px`, width: `${plotW.value}px`, height: `${PLOT_H}px` }))

// Everything that moves with the head, as transforms for one moment of the run
type Part = 'window' | 'still' | 'now' | 'add' | 'del' | 'net' | 'fillAdd' | 'fillDel'
function pose(t: number): Record<Part, string> {
  const hx = x(t)
  const to = (dx: number, dy = 0) => `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px)`
  const grow = (top: number) => `scale(${((hx - PL) / plotW.value).toFixed(5)}, ${((base - top) / PLOT_H).toFixed(5)})`
  const [add, del, net] = [sAdd, sDel, sNet].map(v => y(valueAt(v.value, t))) as [number, number, number]
  return { window: to(hx - width.value), still: to(width.value - hx), now: to(hx), add: to(hx, add), del: to(hx, del), net: to(hx, net), fillAdd: grow(add), fillDel: grow(del) }
}
// Where the run last stood still
const rest = ref(now.value)
const head = computed(() => pose(rest.value))

// One animation per part covers the whole run, a millisecond per millisecond of it. While `elapsed` runs on, they play
// at its speed off the main thread; otherwise they stand still at its place.
const parts = new Map<Part, Element>()
const runs = new Map<Part, Animation>()
function drop(name: Part) {
  runs.get(name)?.cancel()
  runs.delete(name)
}
const part = (name: Part) => (el: unknown) => {
  if (el === parts.get(name)) return
  drop(name)
  if (el instanceof Element) parts.set(name, el)
  else parts.delete(name)
}
const partRefs = { window: part('window'), still: part('still'), now: part('now'), add: part('add'), del: part('del'), net: part('net'), fillAdd: part('fillAdd'), fillDel: part('fillDel') }
const frames = computed(() => {
  const n = Math.ceil(plotW.value / 2)
  const times = [...new Set([...Array.from({ length: n + 1 }, (_, i) => (i / n) * span.value), ...sorted.value.map(e => e.at)])]
  return times.filter(t => t <= span.value).sort((a, b) => a - b).map(t => ({ offset: t / span.value, pose: pose(t) }))
})

let speed = 0
let movedAt = 0
let stopTimer: ReturnType<typeof setTimeout> | undefined
function halt() {
  clearTimeout(stopTimer)
  speed = 0
  rest.value = now.value
  for (const run of runs.values()) {
    run.pause()
    run.currentTime = Math.min(now.value, span.value) * 1000
  }
}
function follow(t: number, was: number) {
  const time = performance.now()
  const gap = time - movedAt
  movedAt = time
  // A jump or a slow clock lands at once
  if (!props.live || t <= was || t >= span.value || gap < 8 || gap > 250) return halt()
  const next = (t - was) * 1000 / gap
  const off = Number(runs.get('window')?.currentTime ?? 0) - t * 1000
  if (!speed || Math.abs(next / speed - 1) > 0.3 || Math.abs(off) > next * 80) {
    speed = next
    for (const run of runs.values()) {
      run.currentTime = t * 1000
      run.playbackRate = speed
      run.play()
    }
  }
  clearTimeout(stopTimer)
  stopTimer = setTimeout(halt, gap * 3)
}
function join() {
  const at = runs.get('window')?.currentTime ?? Math.min(now.value, span.value) * 1000
  for (const [name, el] of parts) {
    if (runs.has(name)) continue
    const run = el.animate(frames.value.map(f => ({ offset: f.offset, transform: f.pose[name] })), { duration: span.value * 1000, fill: 'both' })
    run.pause()
    run.currentTime = at
    if (speed) {
      run.playbackRate = speed
      run.play()
    }
    runs.set(name, run)
  }
}
onMounted(() => {
  join()
  watch(frames, () => {
    for (const name of [...runs.keys()]) drop(name)
    join()
  }, { flush: 'post' })
  watch([now, () => props.live, count], ([t], [was]) => {
    join()
    follow(t, was)
  }, { flush: 'post' })
})
onBeforeUnmount(() => clearTimeout(stopTimer))

// Totals and files
const added = computed(() => visible.value.reduce((s, e) => s + e.added, 0))
const removed = computed(() => visible.value.reduce((s, e) => s + e.removed, 0))
const current = computed(() => visible.value.at(-1))

interface FileRow { path: string, dir: string, name: string, binary: boolean, image: boolean, added: number, removed: number, pieces: { added: number, removed: number, key: number }[] }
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
      f = { path: e.file, ...split(e.file), binary: false, image: IMAGE.test(e.file), added: 0, removed: 0, pieces: [] }
      m.set(e.file, f)
    }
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

const net = computed(() => added.value - removed.value)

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
// Running totals up to the open edit
const openTotals = computed(() => {
  const k = active.value ?? -1
  const upTo = visible.value.slice(0, k + 1)
  return { added: upTo.reduce((s, e) => s + e.added, 0), removed: upTo.reduce((s, e) => s + e.removed, 0) }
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
    class="dtl @container relative w-full min-w-0 overflow-hidden rounded-[10px] text-[13px] leading-5 tabular-nums"
    :aria-labelledby="`${uid}-t`"
  >
    <!-- Header -->
    <header class="flex items-start gap-2.5 px-4 pt-3.5">
      <span class="mt-px flex h-8 w-4 shrink-0 items-center justify-center">
        <AgentMark :id="agent.id" color="var(--dtl-agent)" :size="12" :full="live" :working="live" />
      </span>
      <div class="min-w-0 flex-1">
        <h3 :id="`${uid}-t`" class="m-0 truncate text-[13px] leading-[18px] font-medium">
          {{ agent.name }}<span v-if="context" class="dtl-muted font-normal"> · {{ context }}</span>
        </h3>
        <p class="dtl-muted m-0 truncate text-[12px] leading-4" aria-live="polite">
          <template v-if="live && current">
            Editing <span class="dtl-dir dtl-faint">{{ split(current.file).dir }}</span><span class="dtl-fg">{{ split(current.file).name }}</span>
          </template>
          <template v-else-if="live">
            Waiting for the first edit…
          </template>
          <template v-else>
            Done · {{ visible.length }} edit{{ visible.length === 1 ? '' : 's' }} in {{ clock(now) }}
          </template>
        </p>
        <p class="dtl-totals-sm dtl-muted m-0 mt-1.5 hidden items-center gap-1.5 text-[12px] leading-4">
          <span class="dtl-badge dtl-badge-add">+{{ short(added) }}</span>
          <span class="dtl-badge dtl-badge-del">−{{ short(removed) }}</span>
          <span class="ms-0.5">across {{ files.length }} file{{ files.length === 1 ? '' : 's' }}</span>
        </p>
      </div>
      <p class="dtl-totals dtl-muted m-0 mt-[7px] flex shrink-0 items-center gap-1.5 text-[12px] leading-4">
        <span class="dtl-badge dtl-badge-add">+{{ added }}</span>
        <span class="dtl-badge dtl-badge-del">−{{ removed }}</span>
        <span class="ms-0.5">across {{ files.length }} file{{ files.length === 1 ? '' : 's' }}</span>
      </p>
    </header>

    <!-- Chart -->
    <div
      ref="chart"
      class="dtl-chart relative outline-none"
      tabindex="0"
      role="group"
      :aria-label="`Lines changed over time, ${visible.length} edits – use the arrow keys to read them`"
      @pointermove="onMove"
      @pointerleave="active = null"
      @keydown="onKey"
      @blur="active = null"
    >
      <svg v-memo="[width, ticksX, ticksY]" :width="width" :height="CHART_H" class="block overflow-visible" aria-hidden="true">
        <g class="dtl-axis">
          <template v-for="(t, k) in ticksY" :key="t">
            <line v-if="t" :x1="PL" :x2="width - PR" :y1="TOP + Math.round(k * PLOT_H / 4) + 0.5" :y2="TOP + Math.round(k * PLOT_H / 4) + 0.5" class="dtl-grid" />
            <text :x="30" :y="y(t)" text-anchor="end" dominant-baseline="central">{{ t }}</text>
          </template>
          <line :x1="PL" :x2="width - PR" :y1="base - 0.5" :y2="base - 0.5" class="dtl-base" />
          <text
            v-for="(t, k) in ticksX"
            :key="t"
            :x="k === 0 ? PL : k === ticksX.length - 1 ? width - PR : x(t)"
            :y="base + 14"
            :text-anchor="k === 0 ? 'start' : k === ticksX.length - 1 ? 'end' : 'middle'"
            dominant-baseline="central"
          >{{ clock(t) }}</text>
        </g>
      </svg>

      <div class="pointer-events-none absolute inset-0" aria-hidden="true">
        <span class="absolute inset-0" :style="shape(pAdd)"><i class="dtl-fill dtl-fill-add" :ref="partRefs.fillAdd" :style="{ ...fillBox, transform: head.fillAdd }" /></span>
        <span class="absolute inset-0" :style="shape(pDel)"><i class="dtl-fill dtl-fill-del" :ref="partRefs.fillDel" :style="{ ...fillBox, transform: head.fillDel }" /></span>
        <!-- A window that slides open over the still lines -->
        <span :ref="partRefs.window" class="dtl-window" :style="{ transform: head.window }"><span :ref="partRefs.still" class="dtl-still" :style="{ transform: head.still }">
          <svg v-memo="[width, pNet, pDel, pAdd]" :width="width" :height="CHART_H" class="block">
            <path :d="pNet" class="dtl-net" />
            <path :d="pDel" class="dtl-line dtl-line-del" />
            <path :d="pAdd" class="dtl-line dtl-line-add" />
          </svg>
        </span></span>
        <svg v-if="live" width="4" :height="CHART_H" :ref="partRefs.now" class="dtl-at -ml-0.5" :style="{ transform: head.now }">
          <line x1="2" x2="2" :y1="TOP" :y2="base" class="dtl-now" />
        </svg>
        <svg :width="width" :height="CHART_H" class="absolute inset-0 overflow-visible">
          <circle v-for="e in marks" :key="e.i" :cx="x(e.at)" :cy="base" r="3" class="dtl-tick" />
          <line v-if="openEdit" :x1="Math.round(x(openEdit.at)) + 0.5" :x2="Math.round(x(openEdit.at)) + 0.5" :y1="TOP" :y2="base" class="dtl-cursor" />
        </svg>
        <span :ref="partRefs.net" class="dtl-at" :style="{ transform: head.net }"><svg viewBox="-7 -7 14 14"><circle r="3.25" class="dtl-dot dtl-dot-net" /></svg></span>
        <template v-if="visible.length">
          <span :ref="partRefs.del" class="dtl-at" :style="{ transform: head.del }"><svg viewBox="-7 -7 14 14"><circle r="3.75" class="dtl-dot dtl-dot-del" /></svg><i v-if="live" class="dtl-glow dtl-glow-del" /></span>
          <span :ref="partRefs.add" class="dtl-at" :style="{ transform: head.add }"><svg viewBox="-7 -7 14 14"><circle r="3.75" class="dtl-dot dtl-dot-add" /></svg><i v-if="live" class="dtl-glow dtl-glow-add" /></span>
        </template>
      </div>

      <Transition name="dtl-pop">
        <div
          v-if="openEdit"
          class="dtl-pop pointer-events-none absolute top-0 z-10 w-60 rounded-[10px] px-2.5 pt-2 pb-2.5 text-[12px] leading-4"
          :style="{ left: `${popLeft}px` }"
        >
          <div class="flex items-center gap-2">
            <span class="min-w-0 flex-1 truncate"><span class="dtl-faint">{{ split(openEdit.file).dir }}</span><span class="dtl-fg">{{ split(openEdit.file).name }}</span></span>
            <span class="dtl-muted shrink-0">{{ clock(openEdit.at) }}</span>
          </div>
          <div class="dtl-muted mt-1 flex gap-3">
            <span>Added <b class="dtl-fg font-medium">{{ openTotals.added }}</b> <span class="dtl-t-add">+{{ openEdit.added }}</span></span>
            <span>Removed <b class="dtl-fg font-medium">{{ openTotals.removed }}</b> <span class="dtl-t-del">−{{ openEdit.removed }}</span></span>
          </div>
          <div v-if="openEdit.binary || (!openEdit.added && !openEdit.removed)" class="dtl-muted mt-2">
            Binary file changed
          </div>
          <div v-else-if="openEdit.diff?.length" class="dtl-code mt-2 overflow-hidden rounded-md">
            <div v-for="(l, k) in openEdit.diff.slice(0, 8)" :key="k" class="dtl-code-line" :data-type="l.type">
              <span class="dtl-sign">{{ l.type === 'add' ? '+' : l.type === 'del' ? '−' : ' ' }}</span>{{ l.text }}
            </div>
          </div>
        </div>
      </Transition>
      <p class="sr-only" aria-live="polite">{{ editText }}</p>
    </div>

    <!-- Files -->
    <div class="dtl-files relative mx-2 mt-0.5 mb-2 overflow-x-hidden overflow-y-auto" :style="{ height: `${maxRows * ROW}px` }">
      <span
        v-if="currentRow >= 0"
        class="dtl-wash absolute inset-x-0 top-0 rounded-[7px]"
        :style="{ height: `${ROW}px`, transform: `translateY(${currentRow * ROW}px)` }"
        aria-hidden="true"
      />
      <ul v-memo="[files, maxLines, hoverFile]" class="relative m-0 list-none p-0" :aria-label="`Files changed: ${files.length}`">
        <li
          v-for="f in files"
          :key="f.path"
          class="dtl-row grid items-center gap-2 rounded-[7px] px-2 text-[12px]"
          :style="{ height: `${ROW}px` }"
          :data-dim="hoverFile && hoverFile !== f.path ? '' : undefined"
          @pointerenter="hoverFile = f.path"
          @pointerleave="hoverFile = null"
        >
          <svg viewBox="0 0 12 12" class="dtl-file m-px size-[14px]" :data-image="f.image || undefined" aria-hidden="true">
            <path d="M3.3 1H7.2L10 3.8V10.2A1.3 1.3 0 0 1 8.7 11.5H3.3A1.3 1.3 0 0 1 2 10.2V2.3A1.3 1.3 0 0 1 3.3 1Z" fill="currentColor" opacity="0.45" />
            <path d="M7.2 1V2.8A1 1 0 0 0 8.2 3.8H10Z" fill="currentColor" />
            <path d="M4 6.6H8M4 8.6H6.6" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" fill="none" />
          </svg>
          <span class="truncate text-[12.5px] leading-[18px]"><span class="dtl-dir dtl-faint">{{ f.dir }}</span>{{ f.name }}</span>
          <span class="flex h-full min-w-0 items-center" aria-hidden="true">
            <i v-if="f.binary && !f.pieces.length" class="dtl-bin" />
            <span v-else class="dtl-bar" :style="{ width: `${((f.added + f.removed) / maxLines) * 100}%` }">
              <span v-for="p in f.pieces" :key="p.key" class="dtl-piece" :style="{ flexGrow: p.added + p.removed }">
                <span class="dtl-grown"><span class="dtl-segs">
                  <i v-if="p.added" class="dtl-seg-add" :style="{ flexGrow: p.added }" />
                  <i v-if="p.removed" class="dtl-seg-del" :style="{ flexGrow: p.removed }" />
                </span></span>
              </span>
            </span>
          </span>
          <span class="flex justify-end gap-1.5 text-[12px] leading-4 font-medium">
            <span v-if="f.binary && !f.pieces.length" class="dtl-muted font-normal">binary</span>
            <template v-else>
              <span :class="f.added ? 'dtl-t-add' : 'dtl-faint'">+<span class="dtl-long">{{ f.added }}</span><span class="dtl-short">{{ short(f.added) }}</span></span>
              <span :class="f.removed ? 'dtl-t-del' : 'dtl-faint'">−<span class="dtl-long">{{ f.removed }}</span><span class="dtl-short">{{ short(f.removed) }}</span></span>
            </template>
          </span>
        </li>
      </ul>
    </div>

    <!-- Legend -->
    <footer class="dtl-muted flex items-center gap-4 px-4 pt-1.5 pb-3.5 text-[12px] leading-4">
      <span class="flex items-center gap-1.5"><i class="dtl-key dtl-key-add" />Added</span>
      <span class="flex items-center gap-1.5"><i class="dtl-key dtl-key-del" />Removed</span>
      <span class="flex items-center gap-1.5"><i class="dtl-key dtl-key-net" />Net <b class="dtl-fg font-medium">{{ net >= 0 ? '+' : '−' }}{{ Math.abs(net) }}</b></span>
    </footer>
  </section>
</template>

<style>
.dtl {
  --dtl-ink: var(--ui-text-highlighted);
  --dtl-card: var(--ui-bg);
  --dtl-fg-a: 88%;
  --dtl-muted-a: 45%;
  --dtl-grid-a: 8%;
  --dtl-base-a: 13%;
  --dtl-add: #5fc88a;
  --dtl-del: #f04438;
  --dtl-add-text: #1e8a4f;
  --dtl-del-text: #c4320a;
  --dtl-add-soft: rgb(95 200 138 / 0.14);
  --dtl-del-soft: rgb(240 68 56 / 0.1);
  --dtl-add-fill: rgb(95 200 138 / 0.2);
  --dtl-del-fill: rgb(240 68 56 / 0.14);
  --dtl-wash-a: 3%;
  --dtl-doc: #0190fe;
  --dtl-doc-image: #ee3e9e;
  --dtl-agent: rgb(0 96 226 / 0.78);
  --dtl-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --dtl-pop-bg: var(--ui-bg);
  --dtl-pop-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 32px -8px rgb(0 0 0 / 0.18);
  --dtl-fg: color-mix(in srgb, var(--dtl-ink) var(--dtl-fg-a), transparent);
  --dtl-mute: color-mix(in srgb, var(--dtl-ink) var(--dtl-muted-a), transparent);
  --dtl-faint: color-mix(in srgb, var(--dtl-ink) 30%, transparent);

  background: var(--dtl-card);
  box-shadow: var(--dtl-shadow);
  color: var(--dtl-fg);
}
.dark .dtl {
  --dtl-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --dtl-fg-a: 90%;
  --dtl-muted-a: 46%;
  --dtl-grid-a: 14%;
  --dtl-base-a: 20%;
  --dtl-add: #7dcf9f;
  --dtl-del: #ff6b5f;
  --dtl-add-text: #7dcf9f;
  --dtl-del-text: #ff8a7a;
  --dtl-add-soft: rgb(125 207 159 / 0.14);
  --dtl-del-soft: rgb(255 107 95 / 0.14);
  --dtl-add-fill: rgb(125 207 159 / 0.22);
  --dtl-del-fill: rgb(255 107 95 / 0.18);
  --dtl-wash-a: 4%;
  --dtl-doc: #4fb0fe;
  --dtl-doc-image: #f06db5;
  --dtl-agent: rgb(77 141 255 / 0.85);
  --dtl-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --dtl-pop-bg: #1f1f22;
  --dtl-pop-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 32px -8px rgb(0 0 0 / 0.6);
}
.dtl-fg { color: var(--dtl-fg); }
.dtl-muted { color: var(--dtl-mute); }
.dtl-faint { color: var(--dtl-faint); }
.dtl-badge {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 6px;
  border-radius: 5px;
  font-weight: 500;
}
.dtl-badge-add { background: var(--dtl-add-soft); color: var(--dtl-add-text); }
.dtl-badge-del { background: var(--dtl-del-soft); color: var(--dtl-del-text); }
.dtl-t-add { color: var(--dtl-add-text); }
.dtl-t-del { color: var(--dtl-del-text); }
.dtl-short { display: none; }

.dtl-chart:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: -2px; border-radius: 8px; }
.dtl-axis text { font-size: 11px; fill: var(--dtl-faint); }
.dtl-grid { stroke: color-mix(in srgb, var(--dtl-ink) var(--dtl-grid-a), transparent); stroke-dasharray: 2 4; }
.dtl-base { stroke: color-mix(in srgb, var(--dtl-ink) var(--dtl-base-a), transparent); }
.dtl-fill { position: absolute; transform-origin: 0 100%; will-change: transform; }
.dtl-fill-add { background: linear-gradient(var(--dtl-add-fill), transparent); }
.dtl-fill-del { background: linear-gradient(var(--dtl-del-fill), transparent); }
.dtl-window { position: absolute; inset: 0; overflow: hidden; will-change: transform; }
.dtl-still { position: absolute; inset: 0; will-change: transform; }
.dtl-at { position: absolute; top: 0; left: 0; will-change: transform; }
.dtl-at > svg { position: absolute; top: -7px; left: -7px; width: 14px; height: 14px; max-width: none; }
.dtl-line { fill: none; stroke-width: 1.5; stroke-linejoin: round; stroke-linecap: round; }
.dtl-line-add { stroke: var(--dtl-add); }
.dtl-line-del { stroke: var(--dtl-del); }
.dtl-net { fill: none; stroke: var(--dtl-faint); stroke-dasharray: 3 3; }
.dtl-now { stroke: color-mix(in srgb, var(--dtl-ink) var(--dtl-base-a), transparent); stroke-dasharray: 2 3; }
.dtl-cursor { stroke: var(--dtl-faint); }
.dtl-tick { fill: var(--dtl-add); opacity: 0.35; }
.dtl-dot { stroke: var(--dtl-card); stroke-width: 1.5; }
.dtl-dot-add { fill: var(--dtl-add); }
.dtl-dot-del { fill: var(--dtl-del); }
.dtl-dot-net { fill: var(--dtl-faint); }
.dtl-glow { position: absolute; top: -7px; left: -7px; width: 14px; height: 14px; border-radius: 50%; opacity: 0; animation: dtl-glow 1.6s ease-out infinite; }
.dtl-glow-add { background: var(--dtl-add); }
.dtl-glow-del { background: var(--dtl-del); }

.dtl-pop { background: var(--dtl-pop-bg); box-shadow: var(--dtl-pop-shadow); }
.dtl-pop-enter-active, .dtl-pop-leave-active { transition: opacity 140ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1); }
.dtl-pop-enter-from, .dtl-pop-leave-to { opacity: 0; transform: scale(0.98); }
.dtl-code { font: 11.5px/1.6 ui-monospace, SFMono-Regular, Menlo, monospace; }
.dtl-code-line { white-space: pre; overflow: hidden; text-overflow: ellipsis; padding: 0 6px; color: var(--dtl-mute); }
.dtl-code-line[data-type='add'] { background: var(--dtl-add-soft); color: var(--dtl-add-text); }
.dtl-code-line[data-type='del'] { background: var(--dtl-del-soft); color: var(--dtl-del-text); }
.dtl-sign { display: inline-block; width: 1.1em; }

.dtl-row {
  grid-template-columns: 16px minmax(0, 0.9fr) minmax(0, 1fr) 57.4px;
  transition: opacity 200ms;
  animation: dtl-rise 520ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
.dtl-row[data-dim] { opacity: 0.35; }
.dtl-file { color: var(--dtl-doc); }
.dtl-file[data-image] { color: var(--dtl-doc-image); }
.dtl-wash {
  background: color-mix(in srgb, var(--dtl-ink) var(--dtl-wash-a), transparent);
  transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1);
  animation: dtl-fade 300ms ease backwards;
}
.dtl-bar {
  display: flex;
  gap: 2px;
  height: 6px;
  transform-origin: left;
  animation: dtl-grow 700ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
.dtl-piece {
  display: flex;
  flex-basis: 0;
  min-width: 0;
  border-radius: 2px;
  overflow: hidden;
  animation: dtl-fade 600ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
.dtl-grown, .dtl-segs { display: flex; flex: 1; min-width: 0; }
.dtl-grown { border-radius: 2px; overflow: hidden; }
.dtl-segs { transform-origin: right; }
/* A later piece grows in: its window slides out while its colours stretch along */
.dtl-piece + .dtl-piece > .dtl-grown { animation: dtl-out 600ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.dtl-piece + .dtl-piece .dtl-segs { animation: dtl-grow 600ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.dtl-segs i { flex-basis: 0; }
.dtl-seg-add { background: color-mix(in srgb, var(--dtl-add) 75%, transparent); }
.dtl-seg-del { background: color-mix(in srgb, var(--dtl-del) 75%, transparent); }
.dtl-bin { width: 6px; height: 6px; border-radius: 2px; background: var(--dtl-faint); animation: dtl-fade 400ms ease backwards; }
.dtl-key { display: block; width: 12px; height: 2px; border-radius: 1px; }
.dtl-key-add { background: var(--dtl-add); }
.dtl-key-del { background: var(--dtl-del); }
.dtl-key-net { height: 1px; border-top: 1px dashed var(--dtl-faint); }

@container (max-width: 440px) {
  .dtl-totals { display: none; }
  .dtl-totals-sm { display: flex; }
  .dtl-dir { display: none; }
  .dtl-long { display: none; }
  .dtl-short { display: inline; }
}

@keyframes dtl-rise {
  from { opacity: 0; transform: translateY(6px); filter: blur(3px); }
}
@keyframes dtl-glow {
  from { opacity: 0.32; transform: scale(0.5); }
  to { opacity: 0; transform: scale(1.3); }
}
@keyframes dtl-grow {
  from { transform: scaleX(0); }
}
@keyframes dtl-out {
  from { transform: translateX(-100%); }
}
@keyframes dtl-fade {
  from { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .dtl-row, .dtl-bar, .dtl .dtl-piece, .dtl .dtl-piece *, .dtl-wash, .dtl-bin, .dtl-glow { animation: none; }
  .dtl-wash { transition: none; }
}
</style>

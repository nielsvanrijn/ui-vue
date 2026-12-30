<script lang="ts">
export interface TimingParticipant {
  id: string
  name: string
  kind?: 'person' | 'agent'
  color?: string
  /** Nine 0/1 cells for the pixel mark, row by row – picked from the id when left out */
  mark?: string
}

export interface TimingSegment {
  who: string
  state: 'thinking' | 'tool' | 'waiting'
  /** Seconds from the start of the run */
  start: number
  /** Leave out while it still runs – it reaches to now */
  end?: number
  label?: string
  id?: string
}

export interface TimingHandoff {
  from: string
  to: string
  at: number
  label?: string
  id?: string
}

const PALETTE_SIZE = 6
const ROW = 64
const BASE = 52
const AXIS = 26
const LEVEL = { thinking: 22, waiting: 22, tool: 39 } as const
const STATE_WORD = { thinking: 'thinking', tool: 'tool call', waiting: 'waiting on you' } as const
const R = 5
const JOIN = 0.05

export function formatClock(sec: number) {
  const s = Math.max(0, Math.round(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor(s / 60) % 60
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

function formatSpan(sec: number) {
  if (sec < 60) return `${Math.round(sec * 10) / 10}s`
  const m = Math.floor(sec / 60)
  return m < 60 ? `${m}m ${Math.round(sec % 60)}s` : `${Math.floor(m / 60)}h ${m % 60}m`
}

const TICK_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400]
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import PixelMark from '../_shared/PixelMark.vue'
import { scatterPattern } from '../_shared/pixel-patterns'

export interface AgentTimingProps {
  participants: TimingParticipant[]
  segments: TimingSegment[]
  handoffs?: TimingHandoff[]
  /** Seconds since the run started – leave out for a finished run */
  now?: number
  /** Seconds the axis shows */
  duration?: number
  title?: string
}

const props = withDefaults(defineProps<AgentTimingProps>(), { handoffs: () => [] })

// A person without a mark gets all nine cells
function markOf(r: TimingParticipant) {
  if (r.kind === 'person' && !r.mark) return undefined
  return r.mark && /^[01]{9}$/.test(r.mark) ? r.mark : scatterPattern(r.id)
}

const uid = useId()
const rows = computed(() => {
  let agent = 0
  return props.participants.map((p, i) => {
    const color = p.color ?? (p.kind === 'person' ? 'var(--ui-atg-person)' : `var(--ui-atg-c${agent++ % PALETTE_SIZE})`)
    return { ...p, index: i, color, tint: `color-mix(in srgb, ${color} 70%, var(--ui-text-highlighted))` }
  })
})
const rowIndex = computed(() => new Map(rows.value.map(r => [r.id, r.index])))

const runEnd = computed(() => {
  const ends = props.segments.map(s => s.end ?? props.now ?? s.start).concat(props.handoffs.map(h => h.at))
  if (props.now !== undefined) ends.push(props.now)
  return Math.max(1, ...ends)
})
const span = computed(() => (props.duration && props.duration > 0 ? props.duration : Math.max(10, runEnd.value * 1.12)))
const nowAt = computed(() => props.now ?? runEnd.value)

// The chart's width is measured; until then a sensible default keeps SSR and the first paint close
const chartEl = ref<HTMLElement>()
const width = ref(566)
const measured = ref(false)
let ro: ResizeObserver | undefined
onMounted(() => {
  measured.value = true
  if (!chartEl.value || typeof ResizeObserver === 'undefined') return
  ro = new ResizeObserver(([e]) => (width.value = Math.max(120, Math.round(e!.contentRect.width))))
  ro.observe(chartEl.value)
})
onBeforeUnmount(() => ro?.disconnect())

const x = (t: number) => (Math.min(Math.max(t, 0), span.value) / span.value) * width.value
const base = (row: number) => row * ROW + BASE
const height = computed(() => rows.value.length * ROW)

const ticks = computed(() => {
  const per = width.value / span.value
  const step = TICK_STEPS.find(s => s * per >= 90) ?? TICK_STEPS[TICK_STEPS.length - 1]!
  const out: number[] = []
  for (let t = 0; t <= span.value + 1e-6; t += step) out.push(t)
  return out
})

// A new step glides to its level from where the line was – the step it follows, or the baseline
const reduced = ref(false)
const born = new Map<string, number>()
const frame = ref(0)
let mounted = false
let raf = 0
const RISE = 320
function keyOf(s: TimingSegment) {
  return s.id ?? `${s.who}@${s.start}`
}
function rise(key: string) {
  const t = born.get(key)
  if (t === undefined || reduced.value) return 1
  void frame.value
  const k = Math.min(1, (performance.now() - t) / RISE)
  return 1 - (1 - k) ** 3
}
function animate() {
  cancelAnimationFrame(raf)
  const step = () => {
    frame.value++
    const t = performance.now()
    if ([...born.values()].some(b => t - b < RISE)) raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
}
watch(() => props.segments.map(keyOf).join('|'), () => {
  if (!mounted) return
  let fresh = false
  for (const s of props.segments) {
    const k = keyOf(s)
    if (!born.has(k)) {
      born.set(k, performance.now())
      fresh = true
    }
  }
  if (fresh) animate()
})
onMounted(() => {
  mounted = true
  reduced.value = matchMedia('(prefers-reduced-motion: reduce)').matches
  props.segments.forEach(s => born.set(keyOf(s), -1e9))
})
onBeforeUnmount(() => cancelAnimationFrame(raf))

// Each step is drawn on its own; a step that touches the one before turns from that level instead of the baseline
const drawn = computed(() => {
  const out: { seg: TimingSegment, key: string, row: number, color: string, tint: string, x0: number, x1: number, top: number, running: boolean, line: string, area: string }[] = []
  for (const r of rows.value) {
    const segs = props.segments.filter(s => s.who === r.id && s.start <= nowAt.value).sort((a, b) => a.start - b.start)
    const b = base(r.index)
    const items: { seg: TimingSegment, key: string, end: number, x0: number, x1: number, top: number, running: boolean }[] = []
    for (const seg of segs) {
      const end = Math.min(seg.end ?? nowAt.value, nowAt.value)
      const key = keyOf(seg)
      const last = items[items.length - 1]
      const from = last && seg.start - last.end <= JOIN ? last.top : b
      const to = b - LEVEL[seg.state]
      items.push({ seg, key, end, x0: x(seg.start), x1: x(end), top: from + (to - from) * rise(key), running: seg.end === undefined || seg.end > nowAt.value })
    }
    items.forEach((it, i) => {
      const prev = items[i - 1] && it.seg.start - items[i - 1]!.end <= JOIN ? items[i - 1] : undefined
      const next = !it.running && items[i + 1] && items[i + 1]!.seg.start - it.end <= JOIN ? items[i + 1] : undefined
      const { x0, x1, top } = it
      const from = prev ? prev.top : b
      const rl = Math.min(R, Math.abs(from - top) / 2)
      const dir = Math.sign(top - from)
      let line = `M${x0 - R} ${from} Q${x0} ${from} ${x0} ${from + dir * rl} L${x0} ${top - dir * rl} Q${x0} ${top} ${x0 + rl} ${top}`
      if (it.running) line += ` L${x1} ${top}`
      else if (next) line += ` L${x1 - R} ${top}`
      else {
        const rr = Math.min(R, (b - top) / 2)
        line += ` L${x1 - rr} ${top} Q${x1} ${top} ${x1} ${top + rr} L${x1} ${b - rr} Q${x1} ${b} ${x1 + R} ${b}`
      }
      const ra = Math.min(R, (b - top) / 2, (x1 - x0) / 2)
      const rr = it.running || (next && next.top < top) ? 0 : ra
      const area = `M${x0} ${b} L${x0} ${top + ra} Q${x0} ${top} ${x0 + ra} ${top} L${x1 - rr} ${top} Q${x1} ${top} ${x1} ${top + rr} L${x1} ${b} Z`
      const waiting = it.seg.state === 'waiting'
      out.push({ ...it, row: r.index, color: waiting ? 'var(--ui-atg-wait)' : r.color, tint: waiting ? 'var(--ui-atg-wait-tint)' : r.tint, line, area })
    })
  }
  return out
})

const flows = computed(() => props.handoffs
  .filter(h => h.at <= nowAt.value && rowIndex.value.has(h.from) && rowIndex.value.has(h.to))
  .map((h) => {
    const y1 = base(rowIndex.value.get(h.from)!)
    const y2 = base(rowIndex.value.get(h.to)!)
    return { h, key: h.id ?? `${h.from}-${h.to}-${h.at}`, x: x(h.at), y1, y2, down: y2 > y1, color: rows.value[rowIndex.value.get(h.from)!]!.color }
  }))

function current(id: string) {
  if (props.now === undefined) return undefined
  return props.segments.find(s => s.who === id && s.start <= nowAt.value && (s.end === undefined || s.end > nowAt.value))
}
const waitingOnYou = computed(() => rows.value.some(r => current(r.id)?.state === 'waiting'))
function busyText(id: string) {
  const sec = props.segments.filter(s => s.who === id && s.state !== 'waiting').reduce((a, s) => a + Math.min(s.end ?? nowAt.value, nowAt.value) - s.start, 0)
  if (!sec) return ''
  const n = sec < 10 ? Math.round(sec * 10) / 10 : Math.round(sec)
  return `${sec < 60 ? `${n}s` : formatSpan(sec)} busy`
}
type Doing = { text: string, tone: 'idle' | 'thinking' | 'tool' | 'waiting' }
const doing = computed<Doing[]>(() => rows.value.map((r) => {
  if (r.kind === 'person') return { text: waitingOnYou.value ? 'Your turn' : '', tone: 'waiting' }
  const cur = current(r.id)
  if (cur?.state === 'waiting') return { text: 'Waiting', tone: 'waiting' }
  if (cur) return { text: cur.label ?? STATE_WORD[cur.state], tone: cur.state }
  return { text: props.now === undefined ? busyText(r.id) || 'Idle' : 'Idle', tone: 'idle' }
}))
const toolCalls = computed(() => rows.value.filter(r => current(r.id)?.state === 'tool').length)

// Keyboard: one stop, arrows walk the steps; the card names the focused one
const steps = computed(() => rows.value.map(r => props.segments.filter(s => s.who === r.id && s.start <= nowAt.value).sort((a, b) => a.start - b.start)))
const sel = ref<{ row: number, i: number } | null>(null)
const keyboard = ref(false)
function onKey(e: KeyboardEvent) {
  const has = steps.value.map(s => s.length)
  const firstRow = has.findIndex(n => n > 0)
  if (firstRow < 0) return
  let cur = sel.value ?? { row: firstRow, i: 0 }
  const nearest = (row: number) => {
    const t = steps.value[cur.row]?.[cur.i]?.start ?? 0
    const list = steps.value[row]!
    let best = 0
    list.forEach((s, i) => Math.abs(s.start - t) < Math.abs(list[best]!.start - t) && (best = i))
    return { row, i: best }
  }
  const move = (dir: number) => {
    for (let r = cur.row + dir; r >= 0 && r < has.length; r += dir) if (has[r]) return nearest(r)
    return cur
  }
  switch (e.key) {
    case 'ArrowRight': cur = sel.value ? { row: cur.row, i: Math.min(cur.i + 1, has[cur.row]! - 1) } : cur; break
    case 'ArrowLeft': cur = sel.value ? { row: cur.row, i: Math.max(cur.i - 1, 0) } : cur; break
    case 'ArrowDown': cur = sel.value ? move(1) : cur; break
    case 'ArrowUp': cur = sel.value ? move(-1) : cur; break
    case 'Home': cur = { row: cur.row, i: 0 }; break
    case 'End': cur = { row: cur.row, i: has[cur.row]! - 1 }; break
    case 'Escape': sel.value = null; return
    default: return
  }
  e.preventDefault()
  keyboard.value = true
  sel.value = cur
}

// The spoken list counts whole seconds
const spokenNow = computed(() => (props.now === undefined ? nowAt.value : Math.floor(nowAt.value)))
function describe(s: TimingSegment, at = nowAt.value) {
  const who = rows.value[rowIndex.value.get(s.who) ?? 0]?.name ?? s.who
  const running = s.end === undefined || s.end > nowAt.value
  const len = running ? Math.max(0, at - s.start) : s.end! - s.start
  return {
    who,
    what: [STATE_WORD[s.state], s.label].filter(Boolean).join(', '),
    when: running ? `from ${formatClock(s.start)}, running for ${formatSpan(len)}` : `from ${formatClock(s.start)} for ${formatSpan(len)}`,
  }
}
const card = computed(() => {
  if (!sel.value) return null
  const s = steps.value[sel.value.row]?.[sel.value.i]
  if (!s) return null
  const end = Math.min(s.end ?? nowAt.value, nowAt.value)
  const cx = (x(s.start) + x(end)) / 2
  return { ...describe(s), left: Math.min(Math.max(cx, 90), width.value - 90), top: base(sel.value.row) - LEVEL[s.state] - 8, key: keyOf(s) }
})
// Axis labels step aside for the now pill; 0:00 is left-aligned, so its middle sits further right
function axisVisible(t: number) {
  if (props.now === undefined) return true
  return Math.abs(x(props.now) - x(t) - (t === 0 ? 12 : 0)) > 30
}
// Whole device pixels, as left and top would be painted
function place(px: number, py: number) {
  const dpr = measured.value ? window.devicePixelRatio : 1
  return { transform: `translate(${Math.round(px * dpr) / dpr}px, ${Math.round(py * dpr) / dpr}px)` }
}
// No label is wider than its characters times the font size, so past that the room it gets stops mattering
const roomFor = (label: string, w: number) => Math.min(label.length * 11 + 4, Math.max(0, w - 14))
// Nobody sees the hover area, so while a step runs it grows in steps
const hoverWidth = (w: number, running: boolean) => Math.max(4, running ? Math.ceil(w / 4) * 4 : w)
const labelOf = (s: TimingSegment) => s.label ?? (s.state === 'waiting' ? 'Waiting on you' : '')
function hover(s: TimingSegment | null) {
  keyboard.value = false
  if (!s) return (sel.value = null)
  const row = rowIndex.value.get(s.who)!
  sel.value = { row, i: steps.value[row]!.indexOf(s) }
}
</script>

<template>
  <section class="atg w-full rounded-[10px] pt-3.5 pr-4.5 pb-2.5 pl-4" :aria-label="title ?? 'Agent timing'">
    <header class="mb-2 flex h-5 items-center gap-2">
      <h3 class="m-0 min-w-0 flex-1 truncate text-[13px] leading-5 font-medium text-highlighted">{{ title }}</h3>
      <span class="flex items-center gap-3 text-[12px] leading-4 whitespace-nowrap tabular-nums" style="color: var(--ui-atg-soft)">
        <span v-if="toolCalls"><b class="font-medium" style="color: var(--ui-atg-ink)">{{ toolCalls }}</b> {{ toolCalls === 1 ? 'tool call' : 'tool calls' }}</span>
        <span v-if="waitingOnYou" class="atg-wait-pill rounded-md px-1.75 text-[11.5px] leading-5 font-medium">Waiting on you</span>
        <span class="font-medium" style="color: var(--ui-atg-ink)">{{ formatClock(nowAt) }}</span>
      </span>
    </header>

    <div class="atg-body grid">
      <ul class="atg-gutter m-0 list-none p-0 pr-4" aria-hidden="true">
        <li v-for="(r, i) in rows" :key="r.id" class="flex h-16 items-start gap-2 pt-3.75">
          <PixelMark :cells="markOf(r)" :size="16" class="mt-px" :color="r.color" :twinkle="doing[i]!.tone === 'thinking' || doing[i]!.tone === 'tool' || (r.kind !== 'person' && doing[i]!.tone === 'waiting' && !!doing[i]!.text)" />
          <span class="atg-names min-w-0 flex-1">
            <span class="block truncate text-[12.5px] leading-4.5 font-medium" style="color: var(--ui-atg-ink)">{{ r.name }}</span>
            <span
              class="block h-4 truncate text-[11.5px] leading-4"
              :style="{ color: doing[i]!.tone === 'waiting' ? 'var(--ui-atg-wait)' : doing[i]!.tone === 'tool' ? r.tint : doing[i]!.tone === 'thinking' ? 'var(--ui-atg-muted)' : 'var(--ui-atg-faint)' }"
            >{{ doing[i]!.text }}</span>
          </span>
        </li>
      </ul>

      <div
        ref="chartEl"
        class="relative min-w-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4 focus-visible:ring-offset-default"
        :style="{ height: `${height + AXIS}px` }"
        tabindex="0"
        role="group"
        :aria-label="`${title ?? 'Run'} timing diagram – use the arrow keys to walk the steps`"
        :aria-describedby="`${uid}-list`"
        @keydown="onKey"
        @blur="keyboard && (sel = null)"
      >
        <span v-for="t in ticks.filter(t => t > 0)" :key="`v${t}`" class="atg-vline absolute top-0 w-px" :style="{ left: `${x(t)}px`, height: `${height + 4}px` }" aria-hidden="true" />
        <span v-for="r in rows" :key="`h${r.id}`" class="atg-hline absolute left-0 h-px w-full" :style="{ top: `${base(r.index)}px` }" aria-hidden="true" />

        <svg :width="width" :height="height" class="absolute top-0 left-0 block overflow-visible" aria-hidden="true">
          <defs>
            <linearGradient v-for="r in rows" :id="`${uid}-g${r.index}`" :key="r.id" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" :style="{ stopColor: r.color, stopOpacity: 0.2 }" />
              <stop offset="1" :style="{ stopColor: r.color, stopOpacity: 0.03 }" />
            </linearGradient>
            <linearGradient :id="`${uid}-gw`" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style="stop-color: var(--ui-atg-wait); stop-opacity: .2" />
              <stop offset="1" style="stop-color: var(--ui-atg-wait); stop-opacity: .03" />
            </linearGradient>
          </defs>

          <g v-for="d in drawn" :key="d.key" v-memo="[d.line, d.area, d.color, d.row]">
            <path :d="d.area" :style="{ fill: d.seg.state === 'waiting' ? `url(#${uid}-gw)` : `url(#${uid}-g${d.row})` }" />
            <path
              :d="d.line"
              fill="none"
              stroke-width="1.5"
              stroke-linecap="round"
              :stroke-dasharray="d.seg.state === 'waiting' ? '3 3' : undefined"
              :style="{ stroke: d.color }"
            />
            <rect
              :x="d.x0"
              :y="d.top"
              :width="hoverWidth(d.x1 - d.x0, d.running)"
              :height="base(d.row) - d.top"
              fill="transparent"
              class="cursor-default"
              style="pointer-events: all"
              @pointerenter="hover(d.seg)"
              @pointerleave="hover(null)"
            />
          </g>
        </svg>

        <template v-if="now !== undefined">
          <span v-for="d in drawn.filter(d => d.running)" :key="`d${d.key}`" class="pointer-events-none absolute top-0 left-0" :style="{ transform: `translate(${d.x1.toFixed(2)}px, ${d.top.toFixed(2)}px)` }" aria-hidden="true">
            <i class="atg-pulse" :style="{ background: d.color }" />
            <i class="atg-dot" :style="{ backgroundColor: d.color }" />
          </span>
        </template>

        <svg :width="width" :height="height" class="pointer-events-none absolute top-0 left-0 block overflow-visible" aria-hidden="true">
          <defs>
            <clipPath v-for="f in flows" :id="`${uid}-f${f.key}`" :key="f.key">
              <rect :x="f.x - 4" :y="Math.min(f.y1, f.y2) - 1" width="8" :height="Math.abs(f.y2 - f.y1) + 2" class="atg-draw" :class="f.down ? 'origin-top' : 'origin-bottom'" />
            </clipPath>
          </defs>
          <g v-for="f in flows" :key="f.key">
            <line :x1="f.x" :x2="f.x" :y1="f.y1" :y2="f.y2" stroke-width="1" stroke-dasharray="3 3" :clip-path="`url(#${uid}-f${f.key})`" :style="{ stroke: f.color, strokeOpacity: 0.7 }" />
            <circle :cx="f.x" :cy="f.y2" r="2.5" stroke-width="1.25" class="atg-land" :style="{ fill: 'var(--ui-atg-bg)', stroke: f.color }" />
          </g>
        </svg>

        <span
          v-for="d in drawn"
          :key="`l${d.key}`"
          class="atg-label pointer-events-none absolute truncate text-[11px] leading-[15px]"
          :class="d.seg.state !== 'thinking' && 'font-medium'"
          :style="{
            left: `${d.x0 + 7}px`,
            top: `${d.top + 3}px`,
            maxWidth: `${d.x1 - d.x0 < 40 ? 0 : roomFor(labelOf(d.seg), d.x1 - d.x0)}px`,
            color: d.seg.state === 'thinking' ? 'var(--ui-atg-muted)' : d.tint,
            opacity: d.x1 - d.x0 >= 40 && base(d.row) - d.top > 12 ? 1 : 0,
          }"
          aria-hidden="true"
        >{{ labelOf(d.seg) }}</span>

        <template v-if="now !== undefined">
          <span class="atg-now pointer-events-none absolute top-0 left-0 w-px" :style="{ ...place(x(now) - 0.5, 0), height: `${height + 6}px` }" aria-hidden="true" />
        </template>

        <span
          v-for="t in ticks"
          :key="`t${t}`"
          class="atg-tick pointer-events-none absolute text-[11px] leading-4 tabular-nums"
          :class="t > 0 && '-translate-x-1/2'"
          :style="{ left: `${x(t)}px`, top: `${height + 6}px`, opacity: axisVisible(t) ? 1 : 0 }"
          aria-hidden="true"
        >{{ formatClock(t) }}</span>

        <span
          v-if="now !== undefined"
          class="atg-now-pill pointer-events-none absolute top-0 left-0 -translate-x-1/2 rounded-[5px] px-1.5 text-[11px] leading-4.5 font-medium tabular-nums"
          :style="place(x(now), height + 5)"
          aria-hidden="true"
        >{{ formatClock(now) }}</span>

        <div
          v-if="card"
          :key="card.key"
          class="atg-card pointer-events-none absolute z-10 w-max max-w-60 -translate-x-1/2 -translate-y-full rounded-lg bg-default px-3 py-2 text-[12.5px] shadow-lg ring ring-default"
          :style="{ left: `${card.left}px`, top: `${card.top}px` }"
          aria-hidden="true"
        >
          <p class="m-0 font-medium text-highlighted">{{ card.who }}</p>
          <p class="m-0 text-muted">{{ card.what }}</p>
          <p class="m-0 text-dimmed tabular-nums">{{ card.when }}</p>
        </div>
      </div>
    </div>

    <ul :id="`${uid}-list`" class="sr-only">
      <li v-for="s in segments.filter(s => s.start <= nowAt)" :key="s.id ?? `${s.who}@${s.start}`">
        {{ describe(s).who }}, {{ describe(s).what }}, {{ describe(s, spokenNow).when }}
      </li>
      <li v-for="f in flows" :key="`f${f.key}`">
        Hand-off from {{ rows[rowIndex.get(f.h.from)!]!.name }} to {{ rows[rowIndex.get(f.h.to)!]!.name }} at {{ formatClock(f.h.at) }}<template v-if="f.h.label">: {{ f.h.label }}</template>
      </li>
    </ul>
    <p class="sr-only" aria-live="polite">{{ waitingOnYou ? 'The run is waiting on you' : '' }}</p>
  </section>
</template>

<style>
.atg {
  container-type: inline-size;
  --ui-atg-gutter: 120px;
  --ui-atg-bg: var(--ui-bg);
  --ui-atg-ink: color-mix(in srgb, var(--ui-text-highlighted) 88%, transparent);
  --ui-atg-muted: color-mix(in srgb, var(--ui-text-highlighted) 61%, transparent);
  --ui-atg-soft: color-mix(in srgb, var(--ui-text-highlighted) 45%, transparent);
  --ui-atg-faint: color-mix(in srgb, var(--ui-text-highlighted) 30%, transparent);
  --ui-atg-person: color-mix(in srgb, var(--ui-text-highlighted) 88%, transparent);
  --ui-atg-hline: color-mix(in srgb, var(--ui-text-highlighted) 10%, transparent);
  --ui-atg-vline: color-mix(in srgb, var(--ui-text-highlighted) 3.5%, transparent);
  --ui-atg-wait: #e08a00;
  --ui-atg-now: #0060e2;
  --ui-atg-now-line: color-mix(in srgb, var(--ui-atg-now) 47%, transparent);
  --ui-atg-now-text: #006dcb;
  --ui-atg-c0: rgb(0 96 226 / .78);
  --ui-atg-c1: rgb(166 81 240 / .85);
  --ui-atg-c2: rgb(20 179 240 / .85);
  --ui-atg-c3: rgb(95 200 138 / .9);
  --ui-atg-c4: rgb(238 62 158 / .8);
  --ui-atg-c5: rgb(245 158 11 / .85);
  --ui-atg-wait-tint: color-mix(in srgb, var(--ui-atg-wait) 70%, var(--ui-text-highlighted));
  background: var(--ui-atg-bg);
  box-shadow: 0 0 0 .5px rgb(0 0 0 / .06), 0 1px 1px -1px rgb(0 0 0 / .1), 0 1px 2px rgb(0 0 0 / .05);
}
.dark .atg {
  --ui-atg-bg: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --ui-atg-ink: color-mix(in srgb, var(--ui-text-highlighted) 90%, transparent);
  --ui-atg-muted: color-mix(in srgb, var(--ui-text-highlighted) 62%, transparent);
  --ui-atg-soft: color-mix(in srgb, var(--ui-text-highlighted) 46%, transparent);
  --ui-atg-faint: color-mix(in srgb, var(--ui-text-highlighted) 32%, transparent);
  --ui-atg-person: color-mix(in srgb, var(--ui-text-highlighted) 90%, transparent);
  --ui-atg-hline: color-mix(in srgb, var(--ui-text-highlighted) 12%, transparent);
  --ui-atg-vline: color-mix(in srgb, var(--ui-text-highlighted) 5%, transparent);
  --ui-atg-wait: #ffb35c;
  --ui-atg-now: #4d8dff;
  --ui-atg-now-line: color-mix(in srgb, var(--ui-atg-now) 51%, transparent);
  --ui-atg-now-text: #6cbcff;
  --ui-atg-c0: rgb(77 141 255 / .85);
  box-shadow: 0 0 0 .5px rgb(255 255 255 / .08), 0 1px 2px rgb(0 0 0 / .4);
}
.atg-wait-pill { color: var(--ui-atg-wait); background: color-mix(in srgb, var(--ui-atg-wait) 14%, transparent); animation: atg-fade .24s ease backwards; }
.atg-body { grid-template-columns: var(--ui-atg-gutter) minmax(0, 1fr); }
@container (max-width: 520px) {
  .atg { --ui-atg-gutter: 32px; }
  .atg-names { display: none; }
}
.atg-hline { background: var(--ui-atg-hline); }
.atg-vline { background: var(--ui-atg-vline); }
.atg-label { transition: opacity .2s; }
.atg-tick { color: var(--ui-atg-faint); transition: opacity .2s; }
.atg-now { background: linear-gradient(transparent, var(--ui-atg-now-line) 24px); }
.atg-now-pill { color: var(--ui-atg-now-text); background: color-mix(in srgb, var(--ui-atg-now) 10%, var(--ui-atg-bg)); }
.atg-dot { position: absolute; top: -3.75px; left: -3.75px; width: 7.5px; height: 7.5px; border: 1.5px solid var(--ui-atg-bg); border-radius: 50%; background-clip: padding-box; }
.atg-pulse { position: absolute; top: -3px; left: -3px; width: 6px; height: 6px; border-radius: 50%; animation: atg-pulse 1.8s cubic-bezier(.32, .72, .24, 1) infinite; }
.atg-draw { transform-box: fill-box; animation: atg-draw .2s ease-out backwards; }
.atg-land { animation: atg-fade .2s ease .2s backwards; }
.atg-card { animation: atg-in 160ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
@keyframes atg-pulse { from { transform: scale(1); opacity: .45; } to { transform: scale(3); opacity: 0; } }
@keyframes atg-draw { from { transform: scaleY(0); } }
@keyframes atg-fade { from { opacity: 0; } }
@keyframes atg-in { from { opacity: 0; margin-top: 4px; } }
@media (prefers-reduced-motion: reduce) {
  .atg-pulse, .atg-draw, .atg-land, .atg-card, .atg-wait-pill { animation: none; }
}
</style>

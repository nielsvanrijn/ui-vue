<script lang="ts">
const PALETTE = ['#3b82f6', '#a855f7', '#14b8a6', '#ec4899', '#f59e0b', '#6366f1', '#22c55e', '#8b5cf6', '#10b981']
const ROW = 36
const BAR = 22

function ease(k: number) {
  return 1 - (1 - k) ** 3
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from 'vue'
import { useKeepInside } from '../_shared/keep-inside'
import LaneMark from './LaneMark.vue'
import {
  type CriticalLane, type CriticalSpan, type WhatIf,
  formatDuration as defaultFormat, realWaits, schedule, tickLabel, tickStep,
} from './critical'

const props = withDefaults(defineProps<{
  /** One per agent, top to bottom */
  lanes: CriticalLane[]
  /** Durations and starts in ms from the start of the run */
  spans: CriticalSpan[]
  title?: string
  /** How much ⇧← / ⇧→ change a span, in ms */
  step?: number
  /** A quiet line under the timeline until the first edit – false hides it */
  hint?: string | false
  formatDuration?: (ms: number) => string
}>(), {
  title: 'Agent run',
  step: 500,
  hint: 'Try it: drag the end of a span, or move it to another agent',
  formatDuration: defaultFormat,
})
const emit = defineEmits<{ change: [whatIf: WhatIf] }>()
defineSlots<{ hint?: () => unknown }>()

const id = useId()
const byId = computed(() => new Map(props.spans.map(s => [s.id, s])))
const laneIndex = computed(() => new Map(props.lanes.map((l, i) => [l.id, i])))
const order = computed(() => [...props.spans].sort((a, b) => (a.start ?? 0) - (b.start ?? 0)).map(s => s.id))
const waits = computed(() => realWaits(props.spans, order.value))

// The what-if
const durations = ref<Record<string, number>>({})
const moved = ref<Record<string, string>>({})
const base = computed(() => schedule(props.spans, {}, {}, waits.value, order.value))
const now = computed(() => schedule(props.spans, durations.value, moved.value, waits.value, order.value))
const edited = computed(() => Object.keys(durations.value).some(k => durations.value[k] !== byId.value.get(k)?.duration)
  || Object.keys(moved.value).some(k => moved.value[k] !== byId.value.get(k)?.lane))
const laneOf = (s: CriticalSpan) => moved.value[s.id] ?? s.lane
const durOf = (s: CriticalSpan) => durations.value[s.id] ?? s.duration
const critical = computed(() => new Set(now.value.critical))
const critTotal = computed(() => now.value.critical.reduce((sum, k) => sum + durOf(byId.value.get(k)!), 0))

// The scale fits the container; it only grows when a what-if runs past it
const axis = computed(() => Math.max(base.value.end * 1.18, now.value.end * 1.06, 1000))
const ticks = computed(() => {
  const s = tickStep(axis.value)
  const out: number[] = []
  for (let t = 0; t <= axis.value - s * 0.4; t += s) out.push(t)
  return out
})

const track = ref<HTMLElement>()
const width = ref(0)
let ro: ResizeObserver | undefined
const px = (ms: number) => (ms / axis.value) * width.value

// Shown positions glide to the schedule – later spans a beat after earlier ones, arrows follow every frame
const shown = reactive(new Map<string, { s: number, e: number, lane: number }>())
const tweens = new Map<string, { from: { s: number, e: number, lane: number }, to: { s: number, e: number, lane: number }, t0: number, dur: number }>()
let raf = 0
let dragging = false
const reduce = ref(false)

function target(spanId: string) {
  const p = now.value.spans.get(spanId)!
  return { s: p.start, e: p.end, lane: laneIndex.value.get(laneOf(byId.value.get(spanId)!)) ?? 0 }
}
function depth(spanId: string, seen = new Set<string>()): number {
  if (seen.has(spanId)) return 0
  seen.add(spanId)
  const after = now.value.spans.get(spanId)?.after
  return after ? depth(after, seen) + 1 : 0
}
function glide(first = false) {
  const t = performance.now()
  props.spans.forEach((s, i) => {
    const to = target(s.id)
    const from = shown.get(s.id) ?? { ...to, e: to.s }
    if (reduce.value) {
      shown.set(s.id, to)
      return
    }
    if (from.s === to.s && from.e === to.e && from.lane === to.lane) return
    const delay = first ? i * 55 : dragging ? depth(s.id) * 18 : depth(s.id) * 60
    tweens.set(s.id, { from: { ...from }, to, t0: t + delay, dur: first ? 520 : dragging ? 140 : 420 })
  })
  cancelAnimationFrame(raf)
  const frame = (now: number) => {
    for (const [k, tw] of tweens) {
      const p = Math.max(0, Math.min(1, (now - tw.t0) / tw.dur))
      const e = ease(p)
      shown.set(k, {
        s: tw.from.s + (tw.to.s - tw.from.s) * e,
        e: tw.from.e + (tw.to.e - tw.from.e) * e,
        lane: tw.from.lane + (tw.to.lane - tw.from.lane) * e,
      })
      if (p >= 1) tweens.delete(k)
    }
    if (tweens.size) raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)
}
props.spans.forEach((s) => {
  const p = base.value.spans.get(s.id)!
  shown.set(s.id, { s: p.start, e: p.start, lane: laneIndex.value.get(s.lane) ?? 0 })
})
watch(now, () => glide())

// The highlight hops along a new critical path span by span
const lit = ref(new Set<string>())
let hops: ReturnType<typeof setTimeout>[] = []
watch(() => now.value.critical.join(), () => {
  hops.forEach(clearTimeout)
  hops = []
  const next = now.value.critical
  if (reduce.value) {
    lit.value = new Set(next)
    return
  }
  lit.value = new Set([...lit.value].filter(k => next.includes(k)))
  next.forEach((k, i) => hops.push(setTimeout(() => (lit.value = new Set(lit.value).add(k)), i * 70)))
})

onMounted(() => {
  reduce.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (track.value) {
    width.value = track.value.clientWidth
    ro = new ResizeObserver(() => (width.value = track.value?.clientWidth ?? 0))
    ro.observe(track.value)
  }
  glide(true)
  lit.value = new Set(now.value.critical)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  cancelAnimationFrame(raf)
  hops.forEach(clearTimeout)
  clearTimeout(sayTimer)
})

// Geometry – bars sit on whole pixels so their edges and the arrows stay crisp
function rowY(lane: number) {
  return lane * ROW + ROW / 2
}
function box(p: { s: number, e: number }) {
  const l = Math.round(px(p.s))
  return { l, r: Math.max(l + 3, Math.round(px(p.e))) }
}
const bars = computed(() => props.spans.map((s) => {
  const p = shown.get(s.id) ?? { s: 0, e: 0, lane: 0 }
  const b = box(p)
  const w = width.value ? b.r - b.l : Infinity
  return {
    span: s,
    left: width.value ? `${b.l}px` : `${(p.s / axis.value) * 100}%`,
    width: width.value ? `${b.r - b.l}px` : `${((p.e - p.s) / axis.value) * 100}%`,
    top: `${p.lane * ROW + (ROW - BAR) / 2}px`,
    crit: lit.value.has(s.id),
    changed: durOf(s) !== s.duration || laneOf(s) !== s.lane,
    content: w >= (s.logo ? 65 : 38) ? 'full' : w >= 16 && s.logo ? 'logo' : 'none',
  }
}))

/** Rounded corners; the first and last legs may be used up whole, the middle ones half each */
function corner(points: [number, number][], r = 6) {
  let d = `M${points[0]![0]} ${points[0]![1]}`
  const n = points.length
  for (let i = 1; i < n - 1; i++) {
    const [x0, y0] = points[i - 1]!
    const [x, y] = points[i]!
    const [x1, y1] = points[i + 1]!
    const a0 = Math.hypot(x - x0, y - y0)
    const a1 = Math.hypot(x1 - x, y1 - y)
    const rin = Math.min(r, i === 1 ? a0 : a0 / 2, i + 1 === n - 1 ? a1 : a1 / 2)
    d += `L${x - Math.sign(x - x0) * rin} ${y - Math.sign(y - y0) * rin}Q${x} ${y} ${x + Math.sign(x1 - x) * rin} ${y + Math.sign(y1 - y) * rin}`
  }
  const last = points.at(-1)!
  return `${d}L${last[0]} ${last[1]}`
}
// Edges between lanes: out of a span's end, then into the next span's start or down onto its top
const edges = computed(() => {
  const paths: { key: string, d: string, tip: string, crit: boolean }[] = []
  const knobs = new Map<string, { x: number, y: number, crit: boolean }>()
  if (!width.value) return { paths, knobs: [...knobs.values()] }
  for (const s of props.spans) {
    const t = shown.get(s.id)
    if (!t) continue
    for (const dep of s.deps ?? []) {
      const f = shown.get(dep)
      if (!f || dep === s.id) continue
      const y1 = rowY(f.lane)
      const y2 = rowY(t.lane)
      if (Math.abs(y2 - y1) < 1) continue
      const crit = lit.value.has(s.id) && lit.value.has(dep) && now.value.spans.get(s.id)?.after === dep
      const x1 = box(f).r + 0.5
      const ts = box(t).l
      const dir = Math.sign(y2 - y1)
      const endH = ts - 6.5
      let d: string
      let tip: string
      if (endH - (x1 + 7) >= 2) {
        const xv = Math.min(x1 + 10, Math.max(x1 + 7, endH - 5))
        d = corner([[x1, y1], [xv, y1], [xv, y2], [endH, y2]])
        tip = `M${ts - 7.5} ${y2 - 4}L${ts - 0.5} ${y2}L${ts - 7.5} ${y2 + 4}Z`
      }
      else {
        const xv = ts + 8.5
        const edgeY = y2 - dir * (BAR / 2 + 0.5)
        const endV = edgeY - dir * 6
        d = corner([[x1, y1], [xv, y1], [xv, endV]])
        tip = `M${xv - 4} ${endV - dir}L${xv} ${edgeY}L${xv + 4} ${endV - dir}Z`
      }
      paths.push({ key: `${dep}-${s.id}`, d, tip, crit })
      knobs.set(dep, { x: x1, y: y1, crit: crit || !!knobs.get(dep)?.crit })
    }
  }
  paths.sort((a, b) => Number(a.crit) - Number(b.crit))
  return { paths, knobs: [...knobs.values()] }
})

// Focus, the card and edits
const focusId = ref<string | null>(null)
const openId = ref<string | null>(null)
const tabId = computed(() => focusId.value ?? now.value.critical[0] ?? props.spans[0]?.id)
const barEls = new Map<string, HTMLElement>()
function setBarEl(spanId: string, el: unknown) {
  if (el instanceof HTMLElement) barEls.set(spanId, el)
  else barEls.delete(spanId)
}
function focusSpan(spanId: string) {
  focusId.value = spanId
  nextTick(() => barEls.get(spanId)?.focus())
}

function lineUp(lane: string) {
  return props.spans.filter(s => laneOf(s) === lane).sort((a, b) => now.value.spans.get(a.id)!.start - now.value.spans.get(b.id)!.start)
}

function report() {
  emit('change', { durations: Object.fromEntries(props.spans.map(s => [s.id, durOf(s)])), lanes: Object.fromEntries(props.spans.map(s => [s.id, laneOf(s)])), end: now.value.end, baseEnd: base.value.end, critical: now.value.critical })
  clearTimeout(sayTimer)
  sayTimer = setTimeout(() => {
    const diff = now.value.end - base.value.end
    const names = now.value.critical.map(k => byId.value.get(k)?.name).filter(Boolean)
    const path = `Critical path: ${names.slice(0, 4).join(', ')}${names.length > 4 ? ', …' : ''}`
    announce.value = `${Math.abs(diff) < 50 ? 'Run ends at the same time' : `Run ends ${props.formatDuration(Math.abs(diff))} ${diff < 0 ? 'earlier' : 'later'}`}. ${path}`
  }, 450)
}
const announce = ref('')
let sayTimer: ReturnType<typeof setTimeout> | undefined

function setDuration(s: CriticalSpan, ms: number) {
  durations.value = { ...durations.value, [s.id]: Math.max(100, Math.round(ms / 100) * 100) }
}
function setLane(s: CriticalSpan, lane: string) {
  if (laneOf(s) === lane) return
  moved.value = { ...moved.value, [s.id]: lane }
}
function reset() {
  const had = edited.value
  durations.value = {}
  moved.value = {}
  report()
  if (had) nextTick(() => focusSpan(tabId.value!))
}

function onKey(e: KeyboardEvent, s: CriticalSpan) {
  const lane = laneOf(s)
  const list = lineUp(lane)
  const i = list.findIndex(x => x.id === s.id)
  const li = laneIndex.value.get(lane) ?? 0
  const near = (dir: number) => {
    const mid = (now.value.spans.get(s.id)!.start + now.value.spans.get(s.id)!.end) / 2
    for (let k = li + dir; k >= 0 && k < props.lanes.length; k += dir) {
      const cands = lineUp(props.lanes[k]!.id)
      if (!cands.length) continue
      return cands.reduce((a, b) => {
        const da = Math.abs((now.value.spans.get(a.id)!.start + now.value.spans.get(a.id)!.end) / 2 - mid)
        const db = Math.abs((now.value.spans.get(b.id)!.start + now.value.spans.get(b.id)!.end) / 2 - mid)
        return db < da ? b : a
      })
    }
    return undefined
  }
  const go = (t?: CriticalSpan) => t && focusSpan(t.id)
  if (e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    setDuration(s, durOf(s) + (e.key === 'ArrowRight' ? props.step : -props.step))
    report()
  }
  else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    const t = props.lanes[li + (e.key === 'ArrowDown' ? 1 : -1)]
    if (!t) return
    setLane(s, t.id)
    report()
  }
  else if (e.key === 'ArrowLeft') go(list[i - 1])
  else if (e.key === 'ArrowRight') go(list[i + 1])
  else if (e.key === 'ArrowUp') go(near(-1))
  else if (e.key === 'ArrowDown') go(near(1))
  else if (e.key === 'Home') go(list[0])
  else if (e.key === 'End') go(list.at(-1))
  else if (e.key === 'Enter' || e.key === ' ') openId.value = openId.value === s.id ? null : s.id
  else if (e.key === 'Escape' && openId.value) openId.value = null
  else if (e.key === 'r' || e.key === 'R') reset()
  else return
  e.preventDefault()
}

// Pointer: the end of a bar changes its length, the body moves it to another lane, a tap opens its card
let drag: { span: CriticalSpan, mode: 'end' | 'move', x0: number, y0: number, left: number, grab: number, moved: boolean, pointer: number } | null = null
function onPointerDown(e: PointerEvent, s: CriticalSpan) {
  if (e.button !== 0 || !track.value) return
  const el = e.currentTarget as HTMLElement
  const r = el.getBoundingClientRect()
  const handle = e.pointerType === 'touch' ? 18 : 8
  const atEnd = e.clientX >= r.right - handle
  // A finger on the body scrolls the page
  if (e.pointerType === 'touch' && !atEnd) return
  e.preventDefault()
  drag = { span: s, mode: atEnd ? 'end' : 'move', x0: e.clientX, y0: e.clientY, left: track.value.getBoundingClientRect().left, grab: r.right - e.clientX, moved: false, pointer: e.pointerId }
  el.setPointerCapture(e.pointerId)
}
function onPointerMove(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.pointer || !track.value) return
  if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 3) return
  drag.moved = true
  dragging = true
  const s = drag.span
  if (drag.mode === 'end') {
    const start = now.value.spans.get(s.id)!.start
    const ms = ((e.clientX + drag.grab - drag.left) / width.value) * axis.value - start
    setDuration(s, ms)
  }
  else {
    const top = track.value.getBoundingClientRect().top
    const k = Math.max(0, Math.min(props.lanes.length - 1, Math.floor((e.clientY - top) / ROW)))
    setLane(s, props.lanes[k]!.id)
  }
}
function onPointerUp(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.pointer) return
  const { span, moved: didMove } = drag
  drag = null
  dragging = false
  if (didMove) report()
  else openId.value = openId.value === span.id ? null : span.id
  focusId.value = span.id
}

function spanLabel(s: CriticalSpan) {
  const p = now.value.spans.get(s.id)!
  const lane = props.lanes.find(l => l.id === laneOf(s))?.name ?? laneOf(s)
  const was = durOf(s) !== s.duration ? `, was ${props.formatDuration(s.duration)}` : ''
  const slack = critical.value.has(s.id) ? 'on the critical path' : `${props.formatDuration(p.slack)} slack`
  return `${s.name}, ${lane}, ${props.formatDuration(durOf(s))}${was}, ${slack}`
}

const open = computed(() => {
  const s = openId.value ? byId.value.get(openId.value) : undefined
  if (!s) return null
  const p = now.value.spans.get(s.id)!
  const sh = shown.get(s.id)!
  const lane = props.lanes.find(l => l.id === laneOf(s))
  const xs = (sh.s / axis.value) * 100
  return {
    span: s, p, lane,
    style: {
      left: xs > 60 ? undefined : `${xs}%`,
      right: xs > 60 ? `${100 - (sh.e / axis.value) * 100}%` : undefined,
      top: sh.lane > props.lanes.length / 2 ? undefined : `${(sh.lane + 1) * ROW - 4}px`,
      bottom: sh.lane > props.lanes.length / 2 ? `${(props.lanes.length - sh.lane) * ROW - 4}px` : undefined,
    },
  }
})
const popEl = ref<HTMLElement>()
useKeepInside(popEl, () => open.value?.style, { anchor: () => (openId.value ? barEls.get(openId.value) : null), gap: 4 })
const delta = computed(() => now.value.end - base.value.end)

defineExpose({ reset, setDuration: (spanId: string, ms: number) => {
  const s = byId.value.get(spanId)
  if (!s) return
  setDuration(s, ms)
  report()
} })
</script>


<template>
  <div
    class="cpt @container w-full min-w-0 overflow-hidden rounded-[14px] text-[13px] leading-5 select-none"
    role="group"
    :aria-labelledby="`${id}-title`"
  >
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <div class="flex items-center gap-3 border-b border-(--cpt-line) py-3 pr-3 pl-4">
      <div class="min-w-0 flex-1">
        <h3 :id="`${id}-title`" class="m-0 truncate text-[13px] leading-5 font-medium text-(--cpt-t1)">
          {{ title }}
        </h3>
        <p class="m-0 truncate text-[12px] leading-4 text-(--cpt-t4) tabular-nums">
          <span class="text-(--cpt-t3)">Critical path</span> · {{ now.critical.length }} span{{ now.critical.length === 1 ? '' : 's' }} · {{ formatDuration(critTotal) }} of {{ formatDuration(now.end) }}
        </p>
      </div>
      <button
        type="button"
        class="cpt-reset cpt-focus inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md pr-2.5 pl-2 text-[13px] leading-5 font-medium text-(--cpt-t2)"
        :class="edited ? 'hover:bg-(--cpt-hover)' : 'cursor-default opacity-45'"
        :aria-disabled="!edited || undefined"
        @click="edited && reset()"
      >
        <UIcon name="i-lucide-rotate-ccw" class="size-3.5 text-(--cpt-t4)" />
        Reset
      </button>
    </div>

    <!-- Heads -->
    <div class="cpt-grid h-7">
      <div class="flex items-center pl-4 text-[10px] leading-4 font-medium tracking-[0.5px] text-(--cpt-t4) uppercase">
        <span class="@max-[520px]:hidden">Agent</span>
      </div>
      <div class="relative" aria-hidden="true">
        <span
          v-for="t in ticks"
          :key="t"
          class="absolute top-1.5 text-[12px] leading-4 whitespace-nowrap text-(--cpt-t4) tabular-nums"
          :style="{ left: `calc(${(t / axis) * 100}% + 5px)` }"
        >{{ tickLabel(t) }}</span>
      </div>
    </div>

    <div class="relative">
      <ul class="m-0 list-none p-0">
        <li v-for="(l, i) in lanes" :key="l.id" class="cpt-grid h-9 border-t border-(--cpt-line)">
          <div class="flex min-w-0 items-center gap-2 pr-2.5 pl-4">
            <span class="grid size-4 shrink-0 place-items-center">
              <LaneMark :id="l.id" :size="12" :color="l.color ?? PALETTE[i % PALETTE.length]" :full="l.person" :pattern="l.pattern" />
            </span>
            <span class="min-w-0 flex-1 truncate text-[13px] leading-5 text-(--cpt-t2) @max-[520px]:sr-only" :title="l.model ? `${l.name} · ${l.model}` : l.name">{{ l.name }}</span>
            <UIcon v-if="l.logo" :name="l.logo" class="size-3.5 shrink-0 @max-[520px]:hidden" :class="l.logoClass" />
          </div>
        </li>
      </ul>

      <!-- Timeline -->
      <div class="cpt-grid pointer-events-none absolute inset-0">
        <span />
        <div ref="track" class="pointer-events-auto relative" :style="{ height: `${lanes.length * ROW}px` }">
          <div class="pointer-events-none absolute inset-0" aria-hidden="true">
            <i v-for="(t, k) in ticks" :key="t" class="absolute inset-y-0 w-[0.5px]" :class="k ? 'bg-(--cpt-tick)' : 'bg-(--cpt-tick-0)'" :style="{ left: `${(t / axis) * 100}%` }" />
            <i v-if="width" class="cpt-ghost absolute -top-1 -bottom-1.5 w-px" :data-on="edited || undefined" :style="{ left: `${px(base.end)}px` }" />
            <i v-if="width" class="cpt-end absolute -top-1 -bottom-1.5 w-px bg-(--cpt-arrow)" :style="{ left: `${px(now.end)}px` }" />
          </div>

          <svg v-if="width" class="pointer-events-none absolute inset-0 overflow-visible" :width="width" :height="lanes.length * ROW" aria-hidden="true">
            <g v-for="a in edges.paths" :key="a.key">
              <path :d="a.d" fill="none" :stroke="a.crit ? 'var(--cpt-arrow)' : 'var(--cpt-arrow-soft)'" stroke-width="1.5" :stroke-dasharray="a.crit ? undefined : '3 4'" />
              <path :d="a.tip" :fill="a.crit ? 'var(--cpt-arrow)' : 'var(--cpt-arrow-soft)'" />
            </g>
          </svg>

          <div
            v-for="b in bars"
            :key="b.span.id"
            :ref="el => setBarEl(b.span.id, el)"
            class="cpt-bar group absolute text-[12px] leading-4"
            :data-kind="b.span.failed ? 'failed' : b.span.kind"
            :data-crit="b.crit || undefined"
            :data-open="openId === b.span.id || undefined"
            :style="{ left: b.left, width: b.width, top: b.top, height: `${BAR}px` }"
            role="button"
            :tabindex="tabId === b.span.id ? 0 : -1"
            :aria-label="spanLabel(b.span)"
            :aria-expanded="openId === b.span.id"
            :title="b.span.name"
            @keydown="onKey($event, b.span)"
            @focus="focusId = b.span.id"
            @pointerdown="onPointerDown($event, b.span)"
            @pointermove="onPointerMove"
            @pointerup="onPointerUp"
            @pointercancel="onPointerUp"
          >
            <span class="cpt-fill" aria-hidden="true" />
            <span
              v-if="b.content !== 'none'"
              class="cpt-label absolute inset-0 flex items-center gap-[5px] overflow-hidden"
              :class="b.content === 'full' ? 'px-1.5' : 'justify-center px-0.5'"
            >
              <span v-if="b.span.logo" class="grid size-3 shrink-0 place-items-center"><span class="grid place-items-center rounded-[2px]" :class="b.span.logoBg && 'h-[9px] w-[10px]'" :style="b.span.logoBg ? { background: b.span.logoBg } : undefined"><UIcon :name="b.span.logo" class="size-3" :class="b.span.logoClass" /></span></span>
              <span v-if="b.content === 'full'" class="min-w-0 truncate">{{ b.span.name }}</span>
            </span>
            <span v-if="b.changed" class="cpt-changed" aria-hidden="true" />
            <span class="cpt-handle" aria-hidden="true" />
          </div>

          <svg v-if="width" class="pointer-events-none absolute inset-0 overflow-visible" :width="width" :height="lanes.length * ROW" aria-hidden="true">
            <circle v-for="k in edges.knobs" :key="`${k.x},${k.y}`" :cx="k.x" :cy="k.y" r="3.25" fill="var(--cpt-card)" :stroke="k.crit ? 'var(--cpt-arrow)' : 'var(--cpt-arrow-soft)'" stroke-width="1.5" />
          </svg>

          <Transition name="cpt-card">
            <div
              v-if="open"
              ref="popEl"
              class="cpt-pop absolute z-10 w-60 rounded-[10px] p-3 text-[12px] leading-4"
              :style="open.style"
              role="dialog"
              :aria-label="open.span.name"
            >
              <p class="m-0 flex items-center gap-1.5 font-medium text-(--cpt-t1)">
                <span v-if="open.span.logo" class="grid size-3 shrink-0 place-items-center"><span class="grid place-items-center rounded-[2px]" :class="open.span.logoBg && 'h-[9px] w-[10px]'" :style="open.span.logoBg ? { background: open.span.logoBg } : undefined"><UIcon :name="open.span.logo" class="size-3" :class="open.span.logoClass" /></span></span>
                <span class="truncate">{{ open.span.name }}</span>
                <span class="ml-auto shrink-0 rounded bg-(--cpt-chip) px-1 text-[11px] font-medium text-(--cpt-t3) uppercase">{{ open.span.kind }}</span>
              </p>
              <p class="m-0 mt-0.5 truncate text-(--cpt-t4)">
                {{ open.lane?.name }}<template v-if="open.lane?.model">
                  · {{ open.lane.model }}
                </template>
              </p>
              <dl class="m-0 mt-2.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                <dt class="text-(--cpt-t4)">
                  Duration
                </dt>
                <dd class="m-0 text-right text-(--cpt-t2) tabular-nums">
                  {{ formatDuration(durOf(open.span)) }}<span v-if="durOf(open.span) !== open.span.duration" class="text-(--cpt-t4)"> · was {{ formatDuration(open.span.duration) }}</span>
                </dd>
                <dt class="text-(--cpt-t4)">
                  Starts
                </dt>
                <dd class="m-0 text-right text-(--cpt-t2) tabular-nums">
                  {{ formatDuration(open.p.start) }}
                </dd>
                <dt class="text-(--cpt-t4)">
                  Slack
                </dt>
                <dd class="m-0 text-right tabular-nums" :class="critical.has(open.span.id) ? 'text-(--cpt-llm-text)' : 'text-(--cpt-t2)'">
                  {{ critical.has(open.span.id) ? 'Critical path' : formatDuration(open.p.slack) }}
                </dd>
              </dl>
              <p v-if="open.span.detail" class="m-0 mt-2.5 border-t border-(--cpt-line) pt-2.5 text-(--cpt-t4)">
                {{ open.span.detail }}
              </p>
            </div>
          </Transition>
        </div>
      </div>
    </div>

    <div class="cpt-grid h-9 border-t border-(--cpt-line)">
      <span />
      <div class="relative flex min-w-0 items-center">
        <p v-if="hint !== false && !edited" class="m-0 truncate text-[12px] leading-4 text-(--cpt-t5) @max-[520px]:hidden">
          <slot name="hint">
            {{ hint }}
          </slot>
        </p>
        <span
          class="cpt-pill absolute top-2 rounded-[5px] px-[7px] py-0.5 text-[12px] leading-4 font-medium whitespace-nowrap tabular-nums"
          :style="{ left: `${px(now.end)}px` }"
          :data-on="edited || undefined"
          :data-tone="!edited || Math.abs(delta) < 50 ? undefined : delta < 0 ? 'earlier' : 'later'"
        >{{ Math.abs(delta) < 50 ? 'Run ends at the same time' : `Run ends ${formatDuration(Math.abs(delta))} ${delta < 0 ? 'earlier' : 'later'}` }}</span>
      </div>
    </div>
  </div>
</template>

<style>
.cpt {
  --cpt-card: #fff;
  --cpt-t1: rgba(0, 0, 0, 0.88);
  --cpt-t2: rgba(0, 0, 0, 0.88);
  --cpt-t3: rgba(0, 0, 0, 0.61);
  --cpt-t4: rgba(0, 0, 0, 0.45);
  --cpt-t5: rgba(0, 0, 0, 0.27);
  --cpt-line: rgba(0, 0, 0, 0.06);
  --cpt-hover: rgba(0, 0, 0, 0.04);
  --cpt-chip: rgba(0, 0, 0, 0.06);
  --cpt-tick-0: rgba(0, 0, 0, 0.1);
  --cpt-tick: rgba(0, 0, 0, 0.043);
  --cpt-arrow: rgba(0, 0, 0, 0.5);
  --cpt-arrow-soft: rgba(0, 0, 0, 0.18);
  --cpt-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --cpt-llm-tint: rgba(91, 91, 214, 0.1);
  --cpt-llm-ring: rgba(91, 91, 214, 0.3);
  --cpt-llm-text: rgb(74, 74, 194);
  --cpt-tool-tint: rgba(0, 123, 172, 0.086);
  --cpt-tool-ring: rgba(0, 123, 172, 0.28);
  --cpt-tool-text: rgb(0, 106, 148);
  --cpt-agent-tint: rgba(0, 0, 0, 0.05);
  --cpt-agent-ring: rgba(0, 0, 0, 0.2);
  --cpt-agent-text: rgba(0, 0, 0, 0.7);
  --cpt-failed-tint: rgba(220, 38, 38, 0.08);
  --cpt-failed-ring: rgba(220, 38, 38, 0.3);
  --cpt-failed-text: rgb(185, 28, 28);
  --cpt-good: rgb(21, 128, 61);
  --cpt-good-bg: rgba(0, 170, 60, 0.1);
  --cpt-bad: rgb(180, 83, 9);
  --cpt-bad-bg: rgba(230, 140, 0, 0.12);
  --cpt-ghost: rgba(0, 0, 0, 0.22);
  --cpt-changed: rgba(0, 96, 226, 0.85);
  background: var(--cpt-card);
  color: var(--cpt-t3);
  box-shadow: var(--cpt-shadow);
}
.dark .cpt {
  --cpt-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --cpt-t1: rgba(255, 255, 255, 0.92);
  --cpt-t2: rgba(255, 255, 255, 0.9);
  --cpt-t3: rgba(255, 255, 255, 0.62);
  --cpt-t4: rgba(255, 255, 255, 0.45);
  --cpt-t5: rgba(255, 255, 255, 0.28);
  --cpt-line: rgba(255, 255, 255, 0.08);
  --cpt-hover: rgba(255, 255, 255, 0.05);
  --cpt-chip: rgba(255, 255, 255, 0.08);
  --cpt-tick-0: rgba(255, 255, 255, 0.12);
  --cpt-tick: rgba(255, 255, 255, 0.05);
  --cpt-arrow: rgba(255, 255, 255, 0.55);
  --cpt-arrow-soft: rgba(255, 255, 255, 0.2);
  --cpt-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --cpt-llm-tint: rgba(132, 132, 255, 0.16);
  --cpt-llm-ring: rgba(132, 132, 255, 0.4);
  --cpt-llm-text: rgb(185, 185, 255);
  --cpt-tool-tint: rgba(40, 170, 225, 0.14);
  --cpt-tool-ring: rgba(40, 170, 225, 0.38);
  --cpt-tool-text: rgb(116, 200, 238);
  --cpt-agent-tint: rgba(255, 255, 255, 0.07);
  --cpt-agent-ring: rgba(255, 255, 255, 0.22);
  --cpt-agent-text: rgba(255, 255, 255, 0.8);
  --cpt-failed-tint: rgba(239, 68, 68, 0.14);
  --cpt-failed-ring: rgba(239, 68, 68, 0.4);
  --cpt-failed-text: rgb(252, 165, 165);
  --cpt-good: rgb(95, 200, 138);
  --cpt-good-bg: rgba(0, 240, 74, 0.12);
  --cpt-bad: rgb(240, 180, 90);
  --cpt-bad-bg: rgba(255, 170, 0, 0.12);
  --cpt-ghost: rgba(255, 255, 255, 0.24);
  --cpt-changed: rgba(77, 141, 255, 0.9);
}
.cpt-grid { display: grid; grid-template-columns: 168px minmax(0, 1fr); column-gap: 12px; padding-right: 18px; }
@container (max-width: 520px) {
  .cpt-grid { grid-template-columns: 40px minmax(0, 1fr); }
}
.cpt-reset { background: var(--cpt-card); box-shadow: var(--cpt-shadow); transition: opacity 0.2s, background-color 0.14s; }
.cpt-end::before { content: ''; position: absolute; top: -2px; left: -2px; width: 5px; height: 5px; border-radius: 50%; background: inherit; }
.cpt-ghost {
  background: repeating-linear-gradient(var(--cpt-ghost) 0 3px, transparent 3px 6px);
  opacity: 0; transition: opacity 0.24s;
}
.cpt-ghost[data-on] { opacity: 1; }
.cpt-bar {
  --tint: var(--cpt-llm-tint); --ring: var(--cpt-llm-ring); --fg: var(--cpt-llm-text);
  border-radius: 4px;
  background: var(--cpt-card);
  color: var(--fg);
  cursor: grab;
  outline: none;
  touch-action: pan-y;
}
.cpt-bar[data-kind='tool'] { --tint: var(--cpt-tool-tint); --ring: var(--cpt-tool-ring); --fg: var(--cpt-tool-text); }
.cpt-bar[data-kind='agent'] { --tint: var(--cpt-agent-tint); --ring: var(--cpt-agent-ring); --fg: var(--cpt-agent-text); }
.cpt-bar[data-kind='failed'] { --tint: var(--cpt-failed-tint); --ring: var(--cpt-failed-ring); --fg: var(--cpt-failed-text); }
.cpt-fill {
  position: absolute; inset: 0; border-radius: inherit;
  background: var(--tint); box-shadow: inset 0 0 0 0.5px var(--ring);
  opacity: 0.5; transition: opacity 0.32s, box-shadow 0.32s;
}
.cpt-label { opacity: 0.6; transition: opacity 0.32s; }
.cpt-bar[data-crit] .cpt-fill { opacity: 1; box-shadow: inset 0 0 0 1px var(--ring); }
.cpt-bar[data-crit] .cpt-label { opacity: 1; }
.cpt-bar:hover .cpt-fill, .cpt-bar[data-open] .cpt-fill { opacity: 1; }
.cpt-bar:focus-visible { box-shadow: 0 0 0 2px var(--cpt-card), 0 0 0 4px var(--ui-primary); }
.cpt-handle { position: absolute; top: -4px; bottom: -4px; right: -6px; width: 12px; cursor: ew-resize; }
.cpt-handle::after {
  content: ''; position: absolute; top: 9px; right: 5px; width: 2px; height: 12px; border-radius: 1px;
  background: var(--fg); opacity: 0; transition: opacity 0.16s;
}
.cpt-bar:hover .cpt-handle::after, .cpt-bar:focus-visible .cpt-handle::after { opacity: 1; }
.cpt-changed {
  position: absolute; top: -3px; right: -3px; width: 7px; height: 7px; border-radius: 50%;
  background: var(--cpt-changed); box-shadow: 0 0 0 1.5px var(--cpt-card); pointer-events: none;
}
@media (pointer: coarse) { .cpt-handle { width: 18px; right: -9px; } }
.cpt-pop { background: var(--cpt-card); box-shadow: var(--cpt-shadow), 0 8px 24px rgba(0, 0, 0, 0.18); }
.cpt-pill {
  background: var(--cpt-chip); color: var(--cpt-t3);
  opacity: 0; transform: translateX(-50%) translateY(-3px) scale(0.96);
  transition: opacity 0.2s, transform 0.2s cubic-bezier(0.32, 0.72, 0.24, 1), background-color 0.2s, color 0.2s;
}
.cpt-pill[data-on] { opacity: 1; transform: translateX(-50%); }
.cpt-pill[data-tone='earlier'] { color: var(--cpt-good); background: var(--cpt-good-bg); }
.cpt-pill[data-tone='later'] { color: var(--cpt-bad); background: var(--cpt-bad-bg); }
.cpt-focus:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.cpt-card-enter-active, .cpt-card-leave-active { transition: opacity 160ms ease, transform 160ms ease; }
.cpt-card-enter-from, .cpt-card-leave-to { opacity: 0; transform: translateY(-3px); }
@media (prefers-reduced-motion: reduce) {
  .cpt *, .cpt-bar { transition: none !important; }
}
</style>

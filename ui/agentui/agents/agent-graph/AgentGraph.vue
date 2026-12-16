<script lang="ts">
const RANK = { lead: 0, inner: 1, outer: 2 } as const
const STATUS_PILL = {
  working: 'bg-info/10 text-info',
  waiting: 'bg-warning/12 text-warning',
  error: 'bg-error/10 text-error',
  done: 'bg-success/10 text-success',
  idle: 'bg-elevated text-muted',
} as const
// Lanes into one side of a node, and the comet's length
const LANE = 8
const COMET = 31.3
const easeInOutSine = (p: number) => (1 - Math.cos(Math.PI * p)) / 2
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue'
import { dollars, initials, place, route, type GraphCall, type GraphNode, type Placed, type Point } from './graph'

export interface AgentGraphProps {
  nodes: GraphNode[]
  /** Recent calls, newest last */
  calls?: GraphCall[]
  /** Links that are always there, even before their first call */
  edges?: [string, string][]
  /** The clock for calls per minute – without it the graph ticks every second */
  now?: number
  /** Fixed height of the graph in px */
  height?: number
  formatCost?: (amount: number) => string
  title?: string
}

const props = withDefaults(defineProps<AgentGraphProps>(), {
  calls: () => [],
  edges: () => [],
  formatCost: dollars,
  title: 'Agent graph',
})
const emit = defineEmits<{ select: [node: GraphNode | null] }>()
defineSlots<{ icon?: (props: { node: GraphNode }) => unknown }>()

// Size: measured, the layout follows
const box = ref<HTMLElement>()
const width = ref(756)
let ro: ResizeObserver | undefined
const narrow = computed(() => width.value < 520)
const graphH = computed(() => props.height ?? (narrow.value ? Math.round(width.value * 1.2) : Math.round(Math.min(540, Math.max(380, width.value * 0.643)))))

// Clock – starts on mount so nothing ticks during SSR
const ownClock = ref<number | null>(null)
let tick: ReturnType<typeof setInterval> | undefined
const clock = computed(() => props.now ?? ownClock.value)
const mounted = ref(false)
let reduced = false
onMounted(() => {
  reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  if (box.value && typeof ResizeObserver !== 'undefined') {
    width.value = box.value.clientWidth || width.value
    ro = new ResizeObserver(() => (width.value = box.value?.clientWidth || width.value))
    ro.observe(box.value)
  }
  watch(() => props.now, (now) => {
    clearInterval(tick)
    if (now == null) {
      ownClock.value = Date.now()
      tick = setInterval(() => (ownClock.value = Date.now()), 1000)
    }
  }, { immediate: true })
  requestAnimationFrame(() => (mounted.value = true))
})
onBeforeUnmount(() => {
  ro?.disconnect()
  clearInterval(tick)
  cancelAnimationFrame(frame)
  cancelAnimationFrame(glideFrame)
})

const ids = computed(() => new Set(props.nodes.map(n => n.id)))
const links = computed<[string, string][]>(() => {
  const seen = new Set<string>()
  const out: [string, string][] = []
  for (const [a, b] of [...props.edges, ...props.calls.map(c => [c.from, c.to] as [string, string])]) {
    if (!ids.value.has(a) || !ids.value.has(b) || a === b) continue
    const key = keyOf(a, b)
    if (seen.has(key)) continue
    seen.add(key)
    out.push([a, b])
  }
  return out
})
const placed = computed(() => place(props.nodes, links.value, width.value, graphH.value, narrow.value))

// Moves: a node glides to a new place, one that appears later out of the first node it is linked to
type Move = { from: Point, start: number }
const moves = new Map<string, Move>()
const glideTick = ref(0)
let glideFrame = 0
const GLIDE_MS = 1200
const glided = (ms: number) => Math.min(1, (1 - Math.exp(-Math.max(0, ms) / 180)) / (1 - Math.exp(-GLIDE_MS / 180)))
function at(id: string, map: Map<string, Placed>, t: number): Point | undefined {
  const p = map.get(id)
  const m = moves.get(id)
  if (!p) return undefined
  if (!m) return p
  const k = glided(t - m.start)
  return { x: m.from.x + (p.x - m.from.x) * k, y: m.from.y + (p.y - m.from.y) * k }
}
watch(placed, (next, before) => {
  if (!mounted.value || reduced) return
  const t = performance.now()
  for (const [id, p] of next) {
    let from = before && at(id, before, t)
    if (!from) {
      const peer = links.value.find(([a, b]) => a === id || b === id)
      const other = peer && (peer[0] === id ? peer[1] : peer[0])
      from = other ? (before && at(other, before, t)) ?? next.get(other) : undefined
    }
    if (from && Math.hypot(from.x - p.x, from.y - p.y) > 0.5) moves.set(id, { from, start: t })
    else moves.delete(id)
  }
  if (moves.size && !glideFrame) glideFrame = requestAnimationFrame(glide)
})
function glide(t: number) {
  glideTick.value = t
  for (const [id, m] of moves) if (t - m.start > GLIDE_MS) moves.delete(id)
  glideFrame = moves.size ? requestAnimationFrame(glide) : 0
}
function pos(id: string) {
  void glideTick.value
  const p = placed.value.get(id)!
  return moves.has(id) ? { ...p, ...at(id, placed.value, performance.now()) } : p
}

function keyOf(a: string, b: string) {
  return [a, b].sort().join('|')
}

type Path = { key: string, a: string, b: string, d: string }
type Box = { x0: number, y0: number, x1: number, y1: number }
// Tile plus caption, where a link must not run through
const boxes = computed(() => {
  const out = new Map<string, Box>()
  for (const p of placed.value.values()) {
    const r = p.size / 2 + 4
    const above = p.ring === 'outer' && p.y < graphH.value * 0.3
    out.set(p.node.id, { x0: p.x - r, y0: p.y - r - (above ? 18 : 0), x1: p.x + r, y1: p.y + r + (p.ring === 'outer' ? (above ? 0 : 18) : 34) })
  }
  return out
})
function hits(x0: number, y0: number, x1: number, y1: number, skip: string[]) {
  const [ax, bx] = [Math.min(x0, x1), Math.max(x0, x1)]
  const [ay, by] = [Math.min(y0, y1), Math.max(y0, y1)]
  let n = 0
  for (const [id, b] of boxes.value) {
    if (!skip.includes(id) && ax < b.x1 && bx > b.x0 && ay < b.y1 && by > b.y0) n++
  }
  return n
}
const paths = computed<Path[]>(() => {
  // Each link leaves the inner node first along x or y; the elbow that runs through nothing wins,
  // on a tie the lead is left from above or below and an agent from the side
  const legs = links.value.map(([x, y]) => {
    const [inner, outer] = RANK[placed.value.get(x)!.ring] <= RANK[placed.value.get(y)!.ring] ? [x, y] : [y, x]
    const i = pos(inner)
    const o = pos(outer)
    const dx = o.x - i.x
    const dy = o.y - i.y
    let vertical: boolean
    if (Math.abs(dx) < 1) vertical = true
    else if (Math.abs(dy) < 1) vertical = false
    else {
      const hx = hits(i.x, i.y, o.x, i.y, [inner, outer]) + hits(o.x, i.y, o.x, o.y, [inner, outer])
      const vy = hits(i.x, i.y, i.x, o.y, [inner, outer]) + hits(i.x, o.y, o.x, o.y, [inner, outer])
      vertical = vy < hx || (vy === hx && placed.value.get(inner)!.ring === 'lead')
    }
    const side = `${inner}:${vertical ? (dy < 0 ? 't' : 'b') : (dx < 0 ? 'l' : 'r')}`
    // Where it turns, so lanes into one side never cross
    const turn = Math.sign(Math.round(vertical ? dx : dy))
    const run = Math.abs(vertical ? dy : dx)
    return { x, y, inner, outer, i, o, vertical, side, order: turn * (1e5 - run) }
  })
  const lanes = new Map<string, typeof legs>()
  for (const l of legs) lanes.set(l.side, [...(lanes.get(l.side) ?? []), l])
  for (const list of lanes.values()) list.sort((p, q) => p.order - q.order)
  return legs.map((l) => {
    const list = lanes.get(l.side)!
    const shift = (list.indexOf(l) - (list.length - 1) / 2) * LANE
    const straight = l.vertical ? Math.abs(l.o.x - l.i.x) < 1 : Math.abs(l.o.y - l.i.y) < 1
    const a = l.vertical ? { x: l.i.x + shift, y: l.i.y } : { x: l.i.x, y: l.i.y + shift }
    const b = straight ? (l.vertical ? { x: l.o.x + shift, y: l.o.y } : { x: l.o.x, y: l.o.y + shift }) : l.o
    return { key: keyOf(l.x, l.y), a: l.inner, b: l.outer, d: route(a, b, 8, l.vertical) }
  })
})
const pathEls = new Map<string, SVGPathElement>()

// Pulses: a comet runs from → to for every call, its answer runs back; a ring where it lands
type Tone = 'call' | 'answer' | 'ask' | 'error'
type Pulse = { id: string, key: string, back: boolean, lands: string, tone: Tone, start: number, dur: number, landed: boolean, d: string, g: [number, number, number, number], op: number }
type Ripple = { id: string, x: number, y: number, size: number, tone: Tone, start: number, r: number, op: number }
const pulses = shallowRef<Pulse[]>([])
const ripples = shallowRef<Ripple[]>([])
let frame = 0
let seq = 0
const asks = new Set<string>()

function send(c: GraphCall, answer: boolean, tone: Tone) {
  const p = paths.value.find(x => x.key === keyOf(c.from, c.to))
  const a = placed.value.get(c.from)
  const b = placed.value.get(c.to)
  if (!p || !a || !b) return
  // From the path's start (the inner node) or back towards it
  const from = answer ? c.to : c.from
  const dur = Math.max(520, Math.hypot(a.x - b.x, a.y - b.y) * 3.85)
  if (reduced) return land(answer ? c.from : c.to, tone)
  pulses.value = [...pulses.value, { id: `p${++seq}`, key: p.key, back: from !== p.a, lands: answer ? c.from : c.to, tone, start: performance.now(), dur, landed: false, d: '', g: [0, 0, 0, 0], op: 0 }]
  if (!frame) frame = requestAnimationFrame(step)
}
function land(id: string, tone: Tone) {
  const p = placed.value.get(id)
  if (!p) return
  ripples.value = [...ripples.value, { id: `r${++seq}`, x: p.x, y: p.y, size: p.size, tone, start: performance.now(), r: p.size / 2, op: 0 }]
  if (!frame) frame = requestAnimationFrame(step)
}
function step(t: number) {
  const live: Pulse[] = []
  for (const p of pulses.value) {
    const el = pathEls.get(p.key)
    const age = t - p.start
    if (!el || age >= p.dur) continue
    const L = el.getTotalLength()
    const s = (L + COMET) * easeInOutSine(Math.max(0, age) / p.dur)
    const head = Math.min(s, L)
    const tail = Math.max(0, s - COMET)
    const at = (u: number) => el.getPointAtLength(p.back ? L - u : u)
    const pts = Array.from({ length: 17 }, (_, k) => at(tail + ((head - tail) * k) / 16))
    const r = (n: number) => Math.round(n * 10) / 10
    if (!p.landed && s >= L) {
      p.landed = true
      land(p.lands, p.tone)
    }
    live.push({ ...p, d: `M${pts.map(q => `${r(q.x)} ${r(q.y)}`).join('L')}`, g: [r(pts[0]!.x), r(pts[0]!.y), r(pts[16]!.x), r(pts[16]!.y)], op: Math.min(1, age / 80, (p.dur - age) / 165) })
  }
  pulses.value = live
  ripples.value = ripples.value.filter(x => t - x.start < 550).map((x) => {
    const f = 1 - (1 - Math.max(0, t - x.start) / 550) ** 2
    return { ...x, r: x.size / 2 + 14 * f, op: 0.6 * (1 - f) }
  })
  frame = pulses.value.length || ripples.value.length ? requestAnimationFrame(step) : 0
}

const lastStatus = new Map<string, GraphCall['status']>()
onMounted(() => {
  // Calls already there on mount count as history – no pulse for them
  for (const c of props.calls) lastStatus.set(c.id, c.status)
  watch(() => props.calls.map(c => `${c.id}:${c.status ?? ''}`).join(','), () => {
    const now = Date.now()
    for (const c of props.calls) {
      const prev = lastStatus.get(c.id)
      const isNew = !lastStatus.has(c.id)
      lastStatus.set(c.id, c.status)
      const to = props.nodes.find(n => n.id === c.to)
      const from = props.nodes.find(n => n.id === c.from)
      // A question for a person: an agent that waits on them
      if (isNew && to?.kind === 'user' && from?.status === 'waiting') asks.add(c.id)
      const ask = asks.has(c.id)
      if (isNew && now - c.at < 4000) send(c, false, ask ? 'ask' : 'call')
      if (c.status && c.status !== 'pending' && prev !== c.status && (!isNew || now - c.at < 4000)) {
        send(c, true, c.status === 'error' ? 'error' : ask ? 'ask' : 'answer')
      }
    }
  })
})

// Totals
const agentCount = computed(() => props.nodes.filter(n => n.kind === 'agent').length)
const toolCount = computed(() => props.nodes.filter(n => n.kind === 'tool').length)
const perMinute = computed(() => (clock.value == null ? 0 : props.calls.filter(c => clock.value! - c.at <= 60_000).length))
const total = computed(() => props.nodes.reduce((t, n) => t + (Number.isFinite(n.cost) && (n.cost ?? 0) > 0 ? n.cost! : 0), 0))
const waiting = computed(() => props.nodes.filter(n => n.status === 'waiting'))
const failed = computed(() => props.nodes.filter(n => n.status === 'error'))

function callsOf(id: string) {
  return props.calls.filter(c => c.from === id || c.to === id)
}
function perMinuteOf(id: string) {
  return clock.value == null ? 0 : callsOf(id).filter(c => clock.value! - c.at <= 60_000).length
}

// Focus lights up the neighbourhood; a click opens the card
const hoverId = ref<string | null>(null)
const openId = ref<string | null>(null)
const openNode = computed(() => props.nodes.find(n => n.id === openId.value) ?? null)
const lit = computed(() => {
  const id = hoverId.value ?? openId.value
  if (!id) return null
  const set = new Set([id])
  for (const [a, b] of links.value) {
    if (a === id) set.add(b)
    if (b === id) set.add(a)
  }
  return set
})
const nodeEls = new Map<string, HTMLElement>()
const closeBtn = ref<HTMLButtonElement>()
function toggle(n: GraphNode) {
  openId.value = openId.value === n.id ? null : n.id
  emit('select', openId.value ? n : null)
  if (openId.value) nextTick(() => closeBtn.value?.focus())
}
function close() {
  const id = openId.value
  openId.value = null
  emit('select', null)
  if (id) nextTick(() => nodeEls.get(id)?.focus())
}
function focusNode(n: GraphNode) {
  nodeEls.get(n.id)?.focus()
}
const cardPos = computed(() => {
  if (!openNode.value) return null
  const p = placed.value.get(openNode.value.id)
  if (!p) return null
  const w = 280
  if (narrow.value) return { left: 8, right: 8, bottom: 8 }
  const right = p.x + p.size / 2 + 12 + w < width.value
  return {
    left: right ? p.x + p.size / 2 + 12 : Math.max(8, p.x - p.size / 2 - 12 - w),
    top: Math.max(8, Math.min(graphH.value - 230, p.y - 40)),
  }
})

function label(n: GraphNode) {
  return narrow.value && n.short ? n.short : n.name
}
function above(id: string) {
  const p = placed.value.get(id)!
  return p.ring === 'outer' && pos(id).y < graphH.value * 0.3
}
function statusText(n: GraphNode) {
  return n.status === 'waiting' ? 'Needs you' : n.status === 'error' ? 'Failed' : n.status === 'working' ? 'Working' : n.status === 'done' ? 'Done' : 'Idle'
}
function aria(n: GraphNode) {
  const kind = n.lead || placed.value.get(n.id)?.ring === 'lead' ? 'lead agent' : n.kind
  return [n.name, kind, n.status ? statusText(n) : null, n.doing, `${perMinuteOf(n.id)} calls in the last minute`].filter(Boolean).join(', ')
}
const firstIds = new Set(props.nodes.map(n => n.id))
function delay(n: GraphNode, i: number) {
  if (!firstIds.has(n.id)) return 0
  const ring = placed.value.get(n.id)!.ring
  return ring === 'lead' ? 0 : ring === 'inner' ? 100 + i * 70 : 420 + i * 70
}
const uid = useId()
const LEGEND: [Tone, string][] = [['call', 'Call'], ['answer', 'Answer'], ['ask', 'Needs you'], ['error', 'Failed']]
</script>

<template>
  <section class="ui-agg min-w-0 text-[13px] leading-5">
    <header class="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1.5">
      <svg class="size-4 shrink-0 text-(--agg-call)" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 8.4 3.2 4M8 8.4l5-4.2M8 8.4l4.4 4" stroke="currentColor" stroke-width="1.2" fill="none" opacity="0.5" />
        <circle cx="8" cy="8.4" r="2.4" fill="currentColor" /><circle cx="3.2" cy="4" r="1.6" fill="currentColor" /><circle cx="13" cy="4.2" r="1.6" fill="currentColor" /><circle cx="12.4" cy="12.4" r="1.6" fill="currentColor" />
      </svg>
      <h3 class="m-0 text-[13px] leading-5 font-medium text-(--agg-fg)">{{ title }}</h3>
      <span class="flex h-4.5 items-center gap-1.5" role="status" aria-live="polite">
        <button
          v-for="n in waiting"
          :key="n.id"
          type="button"
          class="agg-chip inline-flex h-5.5 shrink-0 cursor-pointer items-center gap-1 rounded-[5px] bg-(--agg-wait-bg) pr-1.75 pl-1.25 text-xs font-medium text-(--agg-wait)"
          @click="focusNode(n); toggle(n)"
        >
          <svg class="size-3.25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 6.5V12l3 2.5" /></svg>{{ label(n) }} needs you
        </button>
        <button
          v-for="n in failed"
          :key="n.id"
          type="button"
          class="agg-chip inline-flex h-5.5 shrink-0 cursor-pointer items-center gap-1 rounded-[5px] bg-(--agg-err-bg) pr-1.75 pl-1.25 text-xs font-medium text-(--agg-err)"
          @click="focusNode(n); toggle(n)"
        >
          <svg class="size-3.25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M12 7v6M12 17.5v.1" /></svg>{{ label(n) }} failed
        </button>
      </span>
      <span class="ml-auto flex items-center gap-3 text-xs leading-4 text-(--agg-dim) tabular-nums">
        <span><b class="font-medium text-(--agg-num)">{{ agentCount }}</b> agents</span>
        <span><b class="font-medium text-(--agg-num)">{{ toolCount }}</b> tools</span>
        <span><b class="font-medium text-(--agg-num)">{{ perMinute }}</b> calls/min</span>
        <span class="font-medium text-(--agg-num)">{{ formatCost(total) }}</span>
      </span>
    </header>

    <div class="agg-card relative mt-4 overflow-hidden rounded-[10px]">
      <div ref="box" class="relative" :style="{ height: `${graphH}px` }" :data-ready="mounted || undefined">
        <svg class="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true">
          <defs>
            <radialGradient :id="`${uid}-glow`">
              <stop offset="0" style="stop-color: var(--agg-glow)" />
              <stop offset="1" style="stop-color: var(--agg-glow); stop-opacity: 0" />
            </radialGradient>
            <filter :id="`${uid}-blur`" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.5" /></filter>
            <linearGradient v-for="p in pulses" :id="`${uid}-${p.id}`" :key="p.id" gradientUnits="userSpaceOnUse" :x1="p.g[0]" :y1="p.g[1]" :x2="p.g[2]" :y2="p.g[3]" :data-tone="p.tone">
              <stop class="agg-stop" offset="0" stop-opacity="0" />
              <stop class="agg-stop" offset="1" stop-opacity="1" />
            </linearGradient>
          </defs>
          <!-- Soft light around the lead -->
          <ellipse v-for="p in [...placed.values()].filter(p => p.ring === 'lead')" :key="`glow-${p.node.id}`" :cx="p.x" :cy="p.y" :rx="width * 0.1865" :ry="graphH * 0.1667" :fill="`url(#${uid}-glow)`" />
          <g fill="none" stroke-linecap="round" stroke-linejoin="round">
            <path
              v-for="(p, i) in paths"
              :key="p.key"
              :ref="el => { if (el) pathEls.set(p.key, el as SVGPathElement); else pathEls.delete(p.key) }"
              class="agg-link"
              :d="p.d"
              :data-dim="(lit && !(lit.has(p.a) && lit.has(p.b))) || undefined"
              :style="{ animationDelay: `${120 + i * 40}ms` }"
            />
          </g>
          <g fill="none" stroke-linecap="round" stroke-linejoin="round">
            <template v-for="r in ripples" :key="r.id">
              <rect class="agg-ripple" :data-tone="r.tone" :x="r.x - r.r" :y="r.y - r.r" :width="r.r * 2" :height="r.r * 2" :rx="r.size * 0.27 + (r.r - r.size / 2) * 0.29" :stroke-width="r.tone === 'error' ? 1.5 : 1" :style="{ opacity: r.op }" />
            </template>
            <g v-for="p in pulses" :key="p.id" :style="{ opacity: p.op }">
              <path :d="p.d" :stroke="`url(#${uid}-${p.id})`" stroke-width="4" opacity="0.2" :filter="`url(#${uid}-blur)`" />
              <path :d="p.d" :stroke="`url(#${uid}-${p.id})`" stroke-width="2" />
            </g>
          </g>
        </svg>

        <!-- Nodes -->
        <TransitionGroup name="agg-node">
          <div
            v-for="(n, i) in nodes"
            :key="n.id"
            class="agg-node absolute"
            :style="{ left: `${pos(n.id).x}px`, top: `${pos(n.id).y}px`, '--s': `${placed.get(n.id)!.size}px`, animationDelay: `${delay(n, i)}ms` }"
            :data-ring="placed.get(n.id)!.ring"
            :data-kind="n.kind"
            :data-status="n.status"
            :data-dim="(lit && !lit.has(n.id)) || undefined"
          >
            <Transition name="agg-halo">
              <span v-if="n.kind === 'agent' && n.status === 'working'" class="agg-halo pointer-events-none absolute" aria-hidden="true" />
            </Transition>
            <button
              :ref="el => { if (el) nodeEls.set(n.id, el as HTMLElement); else nodeEls.delete(n.id) }"
              type="button"
              class="agg-tile absolute grid cursor-pointer place-items-center outline-none focus-visible:ring-2 focus-visible:ring-primary"
              :aria-label="aria(n)"
              :aria-expanded="openId === n.id"
              @click="toggle(n)"
              @mouseenter="hoverId = n.id"
              @mouseleave="hoverId = null"
              @focus="hoverId = n.id"
              @blur="hoverId = null"
            >
              <slot name="icon" :node="n">
                <UIcon v-if="n.icon" :name="n.icon" class="agg-icon" />
                <UIcon v-else-if="n.kind === 'user'" name="i-lucide-user" class="size-4" />
                <span v-else class="text-[12px] font-semibold">{{ initials(n.name) }}</span>
              </slot>
            </button>
            <span v-if="n.status === 'waiting' || n.status === 'error'" class="agg-sweep pointer-events-none absolute" aria-hidden="true" />
            <span v-if="n.status === 'waiting'" class="agg-badge absolute grid place-items-center rounded-full bg-(--agg-ask) text-white" aria-hidden="true">
              <svg class="size-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6.5V12l3 2.5" /></svg>
            </span>
            <span v-else-if="n.status === 'error'" class="agg-badge absolute grid place-items-center rounded-full bg-(--agg-error) text-white" aria-hidden="true">
              <svg class="size-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 7v6M12 17.5v.1" /></svg>
            </span>
            <span v-else-if="n.status === 'done' && n.kind === 'agent'" class="agg-badge absolute grid place-items-center rounded-full bg-(--agg-done-bg) text-(--agg-answer)" aria-hidden="true">
              <svg class="size-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 14l3.5 3.5L19 6.5" /></svg>
            </span>
            <span v-if="placed.get(n.id)!.ring !== 'outer'" class="agg-caption agg-label absolute grid justify-items-center whitespace-nowrap">
              <span class="text-xs leading-4 font-medium text-(--agg-fg)">{{ label(n) }}</span>
              <span v-if="n.status === 'waiting'" class="text-[11px] leading-3.5 font-medium text-(--agg-wait)">Needs you</span>
              <span v-else-if="n.status === 'error'" class="text-[11px] leading-3.5 font-medium text-(--agg-err)">Error</span>
              <span v-else-if="n.detail && !narrow" class="text-[11px] leading-3.5 text-(--agg-dim)">{{ n.detail }}</span>
            </span>
            <span v-else class="agg-label absolute text-xs leading-4 whitespace-nowrap" :data-above="above(n.id) || undefined">{{ label(n) }}</span>
          </div>
        </TransitionGroup>

        <!-- Card -->
        <div
          v-if="openNode && cardPos"
          role="dialog"
          :aria-label="openNode.name"
          class="agg-pop absolute z-20 grid w-70 gap-2.5 rounded-xl bg-default p-3 text-[12.5px] text-muted shadow-lg ring ring-default"
          :style="{ left: `${cardPos.left}px`, top: cardPos.top != null ? `${cardPos.top}px` : undefined, right: cardPos.right != null ? `${cardPos.right}px` : undefined, bottom: cardPos.bottom != null ? `${cardPos.bottom}px` : undefined, width: narrow ? 'auto' : undefined }"
          @keydown.esc.stop="close"
        >
          <div class="flex items-center gap-2.5">
            <span class="grid size-7 shrink-0 place-items-center rounded-lg bg-default text-highlighted ring ring-default [&>*]:size-3.5!">
              <slot name="icon" :node="openNode">
                <UIcon :name="openNode.icon ?? (openNode.kind === 'user' ? 'i-lucide-user' : 'i-lucide-bot')" class="size-3.5" />
              </slot>
            </span>
            <span class="grid min-w-0 flex-1 leading-snug">
              <span class="truncate text-[13.5px] font-medium text-highlighted">{{ openNode.name }}</span>
              <span class="truncate text-dimmed">{{ openNode.detail ?? (openNode.kind === 'agent' ? 'Agent' : openNode.kind === 'tool' ? 'Tool' : 'You') }}</span>
            </span>
            <span v-if="openNode.status" class="shrink-0 rounded-md px-1.5 py-0.5 text-[12px] font-medium" :class="STATUS_PILL[openNode.status]">{{ statusText(openNode) }}</span>
            <button ref="closeBtn" type="button" class="grid size-6 shrink-0 cursor-pointer place-items-center rounded-md text-muted hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary" aria-label="Close" @click="close">
              <UIcon name="i-lucide-x" class="size-3.5" />
            </button>
          </div>
          <p v-if="openNode.doing" class="m-0 text-default">{{ openNode.doing }}</p>
          <ul v-if="callsOf(openNode.id).length" class="m-0 grid list-none border-t border-default p-0">
            <li v-for="c in callsOf(openNode.id).slice(-4).reverse()" :key="c.id" class="flex min-w-0 items-center gap-1.5 border-b border-default py-1.5">
              <UIcon :name="c.from === openNode.id ? 'i-lucide-arrow-right' : 'i-lucide-arrow-left'" class="size-3 shrink-0 text-dimmed" />
              <template v-for="peer in [nodes.find(x => x.id === (c.from === openNode!.id ? c.to : c.from))]" :key="peer?.id">
                <span v-if="peer" class="grid size-4 shrink-0 place-items-center [&>*]:size-3.5!">
                  <slot name="icon" :node="peer">
                    <UIcon :name="peer.icon ?? (peer.kind === 'user' ? 'i-lucide-user' : 'i-lucide-bot')" class="size-3.5" />
                  </slot>
                </span>
                <span class="min-w-0 flex-1 truncate"><b class="font-medium text-highlighted">{{ peer?.name ?? (c.from === openNode!.id ? c.to : c.from) }}</b><span v-if="c.label" class="text-muted"> · {{ c.label }}</span></span>
              </template>
              <span v-if="c.status === 'pending'" class="size-3 shrink-0 animate-spin rounded-full border-[1.5px] border-info/25 border-t-info" aria-label="Running" />
              <span v-else-if="c.status === 'error'" class="shrink-0 text-error">Failed</span>
              <span v-else-if="c.ms" class="shrink-0 text-dimmed tabular-nums">{{ c.ms < 1000 ? `${c.ms}ms` : `${(c.ms / 1000).toFixed(1)}s` }}</span>
            </li>
          </ul>
          <p class="m-0 flex gap-2 tabular-nums">
            <span v-if="openNode.cost != null" class="font-medium text-highlighted">{{ formatCost(openNode.cost) }}</span>
            <span class="text-dimmed">{{ perMinuteOf(openNode.id) }} {{ perMinuteOf(openNode.id) === 1 ? 'call' : 'calls' }} in the last minute</span>
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 px-2.5 pb-2.5 text-[11px] leading-4 text-(--agg-dim)" aria-hidden="true">
        <span v-for="[tone, text] in LEGEND" :key="tone" class="inline-flex items-center gap-1.5">
          <svg class="h-2 w-5" viewBox="0 0 20 8">
            <defs>
              <linearGradient :id="`${uid}-key-${tone}`" gradientUnits="userSpaceOnUse" x1="2" y1="4" x2="18" y2="4" :data-tone="tone">
                <stop class="agg-stop" offset="0" stop-opacity="0" />
                <stop class="agg-stop" offset="1" />
              </linearGradient>
            </defs>
            <path d="M2 4H18" :stroke="`url(#${uid}-key-${tone})`" stroke-width="2" stroke-linecap="round" />
          </svg>{{ text }}
        </span>
      </div>
    </div>

    <!-- The same picture as text -->
    <ul class="sr-only">
      <li v-for="n in nodes" :key="n.id">
        {{ n.name }}, {{ statusText(n) }}<template v-if="n.cost != null">, {{ formatCost(n.cost) }}</template>.
        <template v-for="[a, b] in links.filter(([a]) => a === n.id)" :key="b">
          Called {{ nodes.find(x => x.id === b)?.name }} {{ callsOf(a).filter(c => c.to === b && clock != null && clock - c.at <= 60000).length }} times in the last minute.
        </template>
      </li>
    </ul>
  </section>
</template>

<style>
.ui-agg {
  --agg-fg: #000;
  --agg-text: rgb(0 0 0 / 0.61);
  --agg-dim: rgb(0 0 0 / 0.45);
  --agg-num: rgb(0 0 0 / 0.88);
  --agg-bg: #fff;
  --agg-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --agg-tile: #fff;
  --agg-agent-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.06), 0 4px 12px -4px rgb(0 0 0 / 0.12);
  --agg-user: rgb(0 0 0 / 0.88);
  --agg-user-fg: #fcfcfc;
  --agg-link: rgb(0 0 0 / 0.07);
  --agg-call: rgb(0 96 226 / 0.8);
  --agg-answer: rgb(48 164 101);
  --agg-ask: rgb(230 194 77);
  --agg-error: rgb(240 68 56);
  --agg-glow: rgb(1 144 254 / 0.16);
  --agg-halo: 0 96 226;
  --agg-halo-from: 0.12;
  --agg-halo-to: 0.02;
  --agg-wait: rgb(178 94 0);
  --agg-wait-bg: rgb(255 156 0 / 0.16);
  --agg-err: #c4320a;
  --agg-err-bg: rgb(240 68 56 / 0.1);
  --agg-done-bg: rgb(218 239 227);
  --agg-ease: cubic-bezier(0.22, 1, 0.36, 1);
  color: var(--agg-text);
}
.dark .ui-agg {
  --agg-fg: #fff;
  --agg-text: rgb(255 255 255 / 0.62);
  --agg-dim: rgb(255 255 255 / 0.45);
  --agg-num: rgb(255 255 255 / 0.9);
  --agg-bg: #1c1c1f;
  --agg-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --agg-tile: #232326;
  --agg-agent-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.14), 0 1px 2px rgb(0 0 0 / 0.4), 0 4px 12px -4px rgb(0 0 0 / 0.5);
  --agg-user: rgb(255 255 255 / 0.92);
  --agg-user-fg: #141416;
  --agg-link: rgb(255 255 255 / 0.08);
  --agg-call: #4fb0fe;
  --agg-answer: rgb(95 200 138);
  --agg-ask: rgb(255 179 92);
  --agg-error: rgb(255 107 95);
  --agg-glow: rgb(79 176 254 / 0.14);
  --agg-halo: 79 176 254;
  --agg-halo-from: 0.16;
  --agg-halo-to: 0.03;
  --agg-wait: rgb(255 179 92);
  --agg-wait-bg: rgb(251 106 0 / 0.145);
  --agg-err: rgb(255 138 122);
  --agg-err-bg: rgb(255 53 35 / 0.17);
  --agg-done-bg: rgb(40 59 50);
}
.ui-agg .agg-card { background: var(--agg-bg); box-shadow: var(--agg-shadow); }
.ui-agg .agg-node {
  width: 0;
  height: 0;
  transition: opacity 250ms ease;
  animation: agg-pop 420ms var(--agg-ease) backwards;
}
.ui-agg .agg-node[data-dim] { opacity: 0.4; }
.ui-agg .agg-node-leave-active { transition: opacity 250ms ease, scale 250ms ease; }
.ui-agg .agg-node-leave-to { opacity: 0; scale: 0.6; }
.ui-agg .agg-tile,
.ui-agg .agg-halo,
.ui-agg .agg-sweep {
  left: calc(var(--s) / -2);
  top: calc(var(--s) / -2);
  width: var(--s);
  height: var(--s);
  border-radius: calc(var(--s) * 0.27);
}
.ui-agg .agg-tile {
  background: var(--agg-tile);
  color: var(--agg-fg);
  box-shadow: inset 0 0 0 999px var(--agg-tint, transparent), var(--agg-shadow);
  transition: box-shadow 300ms ease;
}
.ui-agg [data-kind="agent"] .agg-tile { box-shadow: inset 0 0 0 999px var(--agg-tint, transparent), var(--agg-agent-shadow); }
.ui-agg [data-kind="user"] .agg-tile { background: var(--agg-user); color: var(--agg-user-fg); box-shadow: 0 1px 2px rgb(0 0 0 / 0.16); }
.ui-agg [data-status="waiting"] .agg-tile { --agg-tint: var(--agg-wait-bg); }
.ui-agg [data-status="error"] .agg-tile { --agg-tint: var(--agg-err-bg); }
/* One sheen across a tile that starts to wait or fails */
.ui-agg :is([data-status="waiting"], [data-status="error"]) .agg-tile::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(115deg, transparent 35%, rgb(255 255 255 / 0.16) 50%, transparent 65%) 120% 0 / 250% 100% no-repeat;
  animation: agg-sheen 700ms ease-in-out 350ms both;
  pointer-events: none;
}
.ui-agg .agg-icon { width: 16px; height: 16px; }
.ui-agg [data-kind="agent"] .agg-icon { width: calc(var(--s) * 0.44); height: calc(var(--s) * 0.44); }
.ui-agg .agg-halo { animation: agg-breathe 1.3s ease-in-out infinite alternate; }
.ui-agg .agg-halo-enter-active,
.ui-agg .agg-halo-leave-active { transition: opacity 260ms ease; }
.ui-agg .agg-halo-enter-from,
.ui-agg .agg-halo-leave-to { opacity: 0; }
/* A light that runs round the border of a tile that waits or failed */
.ui-agg .agg-sweep {
  padding: 1px;
  background: conic-gradient(from var(--agg-turn), transparent 0deg, transparent 40deg, var(--agg-c) 360deg);
  mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
  animation: agg-turn 1.2s linear infinite;
}
.ui-agg [data-status="waiting"] .agg-sweep { --agg-c: var(--agg-ask); }
.ui-agg [data-status="error"] .agg-sweep { --agg-c: var(--agg-error); }
.ui-agg .agg-badge {
  top: calc(var(--s) / -2 - 6px);
  left: calc(var(--s) / 2 - 9px);
  width: 14px;
  height: 14px;
  box-shadow: 0 0 0 2px var(--agg-bg);
  animation: agg-pop 360ms var(--agg-ease) backwards;
}
.ui-agg .agg-label {
  left: 0;
  top: calc(var(--s) / 2 + 5px);
  translate: -50% 0;
  padding: 0 5px;
  border-radius: 5px;
  background: var(--agg-bg);
  box-shadow: 0 0 6px 2px var(--agg-bg);
}
.ui-agg .agg-label[data-above] { top: auto; bottom: calc(var(--s) / 2 + 5px); }
.ui-agg .agg-caption { top: calc(var(--s) / 2 + 6px); }
.ui-agg .agg-link {
  stroke: var(--agg-link);
  stroke-width: 1.5;
  transition: opacity 250ms ease;
  animation: agg-draw 620ms var(--agg-ease) backwards;
}
.ui-agg .agg-link[data-dim] { opacity: 0.35; }
.ui-agg [data-tone="call"] { --agg-c: var(--agg-call); }
.ui-agg [data-tone="answer"] { --agg-c: var(--agg-answer); }
.ui-agg [data-tone="ask"] { --agg-c: var(--agg-ask); }
.ui-agg [data-tone="error"] { --agg-c: var(--agg-error); }
.ui-agg .agg-stop { stop-color: var(--agg-c); }
.ui-agg .agg-ripple { stroke: var(--agg-c); }
.ui-agg .agg-pop { animation: agg-card 220ms var(--agg-ease) both; }
.ui-agg .agg-chip { animation: agg-card 260ms var(--agg-ease) both; }

@property --agg-turn { syntax: '<angle>'; inherits: false; initial-value: 0deg; }
@keyframes agg-pop { from { opacity: 0; scale: 0.6; } }
@keyframes agg-draw { from { opacity: 0; } }
@keyframes agg-turn { to { --agg-turn: 360deg; } }
@keyframes agg-sheen { from { background-position: 120% 0; } to { background-position: -20% 0; } }
@keyframes agg-breathe {
  from { box-shadow: 0 0 0 5px rgb(var(--agg-halo) / var(--agg-halo-from)); }
  to { box-shadow: 0 0 0 11px rgb(var(--agg-halo) / var(--agg-halo-to)); }
}
@keyframes agg-card { from { opacity: 0; transform: translateY(4px) scale(0.98); } }

@media (prefers-reduced-motion: reduce) {
  .ui-agg .agg-node,
  .ui-agg .agg-link,
  .ui-agg .agg-halo,
  .ui-agg .agg-sweep { animation: none; transition: none; }
}
</style>

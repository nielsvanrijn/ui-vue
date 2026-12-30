<script lang="ts">
import type { Component } from 'vue'

/** An Iconify name or a component that renders a logo */
export type MetroGlyph = string | Component

export type MetroLabelSide = 'below' | 'above' | 'left' | 'right' | 'aboveLeft' | 'aboveRight' | 'belowLeft' | 'belowRight'

export interface MetroStation {
  id: string
  label: string
  /** Column on the map's grid */
  col: number
  /** Row on the map's grid */
  row: number
  /** Where its name goes; left out, it goes to the first spot no line or name takes */
  labelSide?: MetroLabelSide
  /** Waiting turns amber and can be approved, failed turns red */
  status?: 'waiting' | 'failed'
  detail?: string
  tools?: { name: string, logo?: MetroGlyph }[]
  /** e.g. "2m 10s" */
  duration?: string
}

export interface MetroLine {
  id: string
  /** The agent */
  name: string
  /** Station ids, in order */
  stations: string[]
  /** Station its train is at */
  at?: string
  status?: 'running' | 'done' | 'idle'
  color?: string
  model?: string
  logo?: MetroGlyph
}

export type MetroSelection = { station: MetroStation } | { line: MetroLine } | null

const PALETTE = ['var(--amm-blue)', '#a651f0', '#14b3a0', '#f28a2e', '#ee3e9e', '#5e6ad2', '#0ea5e9', '#84cc16']
const ROW_H = 88
const PAD_X = 34
const PAD_Y = 52
const CORNER = 10
const GLIDE = 1100
const TRAIL = 8

type Pt = [number, number]

// A glyph per line, so trains tell apart at a glance; past these, one from the line's id
const GLYPHS = ['000111111', '101101010', '111000111', '111010101', '010010111', '111111000', '101010101', '110011011']

function pattern(seed: string, index: number) {
  const glyph = GLYPHS[index]
  if (glyph) return [...glyph].map(Number)
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0
  for (let k = 0; k < 64; k++) {
    const bits = (h >> (k % 26)) & 63
    const cells = [0, 1, 2].flatMap((r) => {
      const a = (bits >> (r * 2)) & 1
      const b = (bits >> (r * 2 + 1)) & 1
      return [a, b, a]
    })
    if (cells.filter(Boolean).length >= 5) return cells
    h = (h * 1103515245 + 12345) >>> 0
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1]
}

// Straight, or a 45° leg plus a straight one
function route(a: Pt, b: Pt, dc: number, dr: number): Pt[] {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  if (!dc || !dr || Math.abs(dc) === Math.abs(dr)) return [a, b]
  if (Math.abs(dx) > Math.abs(dy)) return [a, [a[0] + Math.sign(dx) * Math.abs(dy), b[1]], b]
  return [a, [a[0], b[1] - Math.sign(dy) * Math.abs(dx)], b]
}

// Shift a polyline sideways by d px, mitred at the bends
function offset(pts: Pt[], d: number): Pt[] {
  if (!d) return pts
  const normals = pts.slice(1).map((p, i) => {
    const q = pts[i]!
    const len = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1
    return [-(p[1] - q[1]) / len, (p[0] - q[0]) / len] as Pt
  })
  return pts.map((p, i) => {
    const n1 = normals[Math.max(0, i - 1)]!
    const n2 = normals[Math.min(normals.length - 1, i)]!
    const nx = n1[0] + n2[0]
    const ny = n1[1] + n2[1]
    const len = Math.hypot(nx, ny) || 1
    const cos = (nx / len) * n1[0] + (ny / len) * n1[1] || 1
    return [p[0] + (nx / len) * (d / cos), p[1] + (ny / len) * (d / cos)] as Pt
  })
}

// Rounded bends as a path, plus the same shape sampled densely for gliding along it
function shape(pts: Pt[]) {
  let d = `M${pts[0]![0]} ${pts[0]![1]}`
  const dense: Pt[] = [pts[0]!]
  const lineTo = (p: Pt) => {
    const q = dense[dense.length - 1]!
    const n = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 2))
    for (let k = 1; k <= n; k++) dense.push([q[0] + ((p[0] - q[0]) * k) / n, q[1] + ((p[1] - q[1]) * k) / n])
  }
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i]!
    if (i < pts.length - 1) {
      const prev = pts[i - 1]!
      const next = pts[i + 1]!
      const l1 = Math.hypot(p[0] - prev[0], p[1] - prev[1])
      const l2 = Math.hypot(next[0] - p[0], next[1] - p[1])
      const r = Math.min(CORNER, l1 / 2, l2 / 2)
      const a: Pt = [p[0] - ((p[0] - prev[0]) / l1) * r, p[1] - ((p[1] - prev[1]) / l1) * r]
      const b: Pt = [p[0] + ((next[0] - p[0]) / l2) * r, p[1] + ((next[1] - p[1]) / l2) * r]
      d += `L${a[0]} ${a[1]}Q${p[0]} ${p[1]} ${b[0]} ${b[1]}`
      lineTo(a)
      for (let k = 1; k <= 6; k++) {
        const t = k / 6
        dense.push([(1 - t) ** 2 * a[0] + 2 * (1 - t) * t * p[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * p[1] + t * t * b[1]])
      }
    }
    else {
      d += `L${p[0]} ${p[1]}`
      lineTo(p)
    }
  }
  return { d, dense }
}

function lengths(pts: Pt[]) {
  const out = [0]
  for (let i = 1; i < pts.length; i++) out.push(out[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]))
  return out
}

/** The way as keyframes: a point at every bend, placed by the distance covered */
function glide(pts: Pt[], cum: number[]): Keyframe[] {
  const total = cum[cum.length - 1]! || 1
  const turns = (i: number) => {
    const [a, b, c] = [pts[i - 1]!, pts[i]!, pts[i + 1]!]
    return Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 1e-6
  }
  return pts.flatMap((p, i) => (i && i < pts.length - 1 && !turns(i)
    ? []
    : [{ transform: `translate(${p[0] - 10}px, ${p[1] - 10}px)`, offset: Math.min(1, cum[i]! / total) }]))
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import { useKeepInside } from '../_shared/keep-inside'

export interface AgentMetroMapProps {
  stations: MetroStation[]
  lines: MetroLine[]
  /** Heading and the section's accessible name */
  title?: string
  /** Shows Approve in the card of a waiting station */
  onApprove?: (station: MetroStation) => void
  /** Shows Reject in the card of a waiting station */
  onReject?: (station: MetroStation) => void
}

const props = defineProps<AgentMetroMapProps>()
const emit = defineEmits<{ select: [selection: MetroSelection] }>()
const uid = useId()

/* ---------- Data ---------- */
const stationMap = computed(() => {
  const map = new Map<string, MetroStation>()
  for (const s of props.stations) {
    if (!s || map.has(s.id) || !Number.isFinite(s.col) || !Number.isFinite(s.row)) continue
    map.set(s.id, s)
  }
  return map
})
const stationList = computed(() => [...stationMap.value.values()])
const lineList = computed(() => {
  const seen = new Set<string>()
  return props.lines
    .filter(l => l && !seen.has(l.id) && seen.add(l.id))
    .map((l, i) => {
      const stops = l.stations.filter((id, k, all) => stationMap.value.has(id) && all.indexOf(id) === k)
      const status = l.status ?? 'running'
      const atIndex = status === 'idle' ? -1 : status === 'done' ? stops.length - 1 : Math.max(0, l.at ? stops.indexOf(l.at) : 0)
      return { ...l, stops, status, atIndex, index: i, color: l.color ?? PALETTE[i % PALETTE.length]! }
    })
    .filter(l => l.stops.length)
})
type Line = (typeof lineList.value)[number]
const linesAt = computed(() => {
  const map = new Map<string, Line[]>()
  for (const l of lineList.value) for (const id of l.stops) map.set(id, [...(map.get(id) ?? []), l])
  return map
})

/* ---------- Geometry ---------- */
const wrap = ref<HTMLElement>()
const wrapW = ref(0)
const maxCol = computed(() => Math.max(1, ...stationList.value.map(s => s.col)))
const maxRow = computed(() => Math.max(0, ...stationList.value.map(s => s.row)))
const minCol = computed(() => Math.min(0, ...stationList.value.map(s => s.col)))
const minRow = computed(() => Math.min(0, ...stationList.value.map(s => s.row)))
// Columns share the width; short of room, the whole map scales down
const colW = computed(() => {
  const span = maxCol.value - minCol.value
  if (!wrapW.value || !span) return 77
  return Math.max(56, (wrapW.value - PAD_X * 2) / span)
})
const W = computed(() => (maxCol.value - minCol.value) * colW.value + PAD_X * 2)
const H = computed(() => (maxRow.value - minRow.value) * ROW_H + PAD_Y * 2)
const scale = computed(() => (wrapW.value ? Math.min(1, wrapW.value / W.value) : 1))

function pos(s: MetroStation): Pt {
  return [Math.round(PAD_X + (s.col - minCol.value) * colW.value), Math.round(PAD_Y + (s.row - minRow.value) * ROW_H)]
}

interface Seg { line: string, from: string, to: string, index: number, d: string, dense: Pt[] }
const segments = computed<Seg[]>(() => {
  // Lines sharing a stretch run side by side
  const shared = new Map<string, string[]>()
  for (const l of lineList.value) {
    for (let i = 1; i < l.stops.length; i++) {
      const key = [l.stops[i - 1], l.stops[i]].sort().join('|')
      shared.set(key, [...(shared.get(key) ?? []), l.id])
    }
  }
  const out: Seg[] = []
  for (const l of lineList.value) {
    for (let i = 1; i < l.stops.length; i++) {
      const a = stationMap.value.get(l.stops[i - 1]!)!
      const b = stationMap.value.get(l.stops[i]!)!
      const sorted = [a.id, b.id].sort()
      const group = shared.get(sorted.join('|'))!
      const k = group.indexOf(l.id)
      // Same side for both directions of travel
      const flip = sorted[0] === a.id ? 1 : -1
      const pts = offset(route(pos(a), pos(b), b.col - a.col, b.row - a.row), (k - (group.length - 1) / 2) * 4.5 * flip)
      out.push({ line: l.id, from: a.id, to: b.id, index: i - 1, ...shape(pts) })
    }
  }
  return out
})
function join(segs: Seg[]) {
  return segs.map((s, i) => (i ? s.d.replace(/^M/, 'L') : s.d)).join('')
}
const lineSegs = computed(() => {
  const map = new Map<string, Seg[]>()
  for (const s of segments.value) map.set(s.line, [...(map.get(s.line) ?? []), s])
  return map
})

// Names go where asked, or else where no line leaves and no other name sits
const LABEL_SPOTS: Record<MetroLabelSide, [number, number, number]> = {
  above: [0, -28, -0.5],
  below: [0, 12, -0.5],
  right: [14, -8, 0],
  left: [-14, -8, -1],
  aboveLeft: [-6, -24, -1],
  aboveRight: [6, -24, 0],
  belowLeft: [-6, 8, -1],
  belowRight: [6, 8, 0],
}
const labels = computed(() => {
  const obstacles = segments.value.flatMap(s => s.dense.filter((_, i) => i % 2 === 0))
  const placed: { x: number, y: number, w: number, h: number }[] = []
  const out = new Map<string, { x: number, y: number, shift: number }>()
  const stationPts = stationList.value.map(pos)
  for (const s of stationList.value) {
    const [x, y] = pos(s)
    const w = labelText(s).length * 6.6 + 6
    const order: MetroLabelSide[] = s.labelSide ? [s.labelSide] : ['below', 'above', 'right', 'left', 'belowRight', 'aboveRight', 'belowLeft', 'aboveLeft']
    let chosen = order[0]!
    for (const key of order) {
      if (s.labelSide) break
      const [dx, dy, shift] = LABEL_SPOTS[key]
      const box = { x: x + dx + shift * w, y: y + dy, w, h: 16 }
      const hits = obstacles.some(([px, py]) => px > box.x - 2 && px < box.x + box.w + 2 && py > box.y - 2 && py < box.y + box.h + 2)
      const overlaps = placed.some(o => box.x < o.x + o.w && box.x + box.w > o.x && box.y < o.y + o.h && box.y + box.h > o.y)
      const covers = stationPts.some(([px, py]) => px > box.x - 8 && px < box.x + box.w + 8 && py > box.y - 8 && py < box.y + box.h + 8)
      if (!hits && !overlaps && !covers) {
        chosen = key
        break
      }
    }
    const [dx, dy, shift] = LABEL_SPOTS[chosen]
    placed.push({ x: x + dx + shift * w, y: y + dy, w, h: 16 })
    out.set(s.id, { x: x + dx, y: y + dy, shift })
  }
  return out
})
function labelText(s: MetroStation) {
  return s.label.length > 18 ? `${s.label.slice(0, 17)}…` : s.label
}

/* ---------- State ---------- */
function stationState(s: MetroStation) {
  if (s.status) return s.status
  const lines = linesAt.value.get(s.id) ?? []
  if (lines.some(l => l.status === 'running' && l.stops[l.atIndex] === s.id)) return 'current'
  if (lines.some(l => l.status === 'done' || (l.atIndex >= 0 && l.stops.indexOf(s.id) <= l.atIndex))) return 'done'
  return 'ahead'
}
function segDone(seg: Seg) {
  const l = lineList.value.find(x => x.id === seg.line)!
  return l.status === 'done' || seg.index < l.atIndex
}
function stationRing(s: MetroStation) {
  const lines = linesAt.value.get(s.id) ?? []
  const hub = lines.length !== 1
  const ring = hub ? 'var(--amm-hub)' : lines[0]!.color
  return stationState(s) === 'ahead' ? `color-mix(in srgb, ${ring} ${hub ? 40 : 30}%, var(--amm-card))` : ring
}

/* ---------- Trains ---------- */
interface Train { x: number, y: number, busy: boolean }
const trains = reactive<Record<string, Train>>({})
// Segments a train is gliding over: they draw in, with a trail behind it
const drawing = ref<Record<string, [number, number]>>({})
const trails = reactive<Record<string, { d: string, len: number }>>({})
let gliding: Animation[] = []
let arrival: ReturnType<typeof setTimeout> | undefined
function reduced() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
const prevAt: Record<string, number> = {}
function stopGlide() {
  clearTimeout(arrival)
  for (const a of gliding) a.cancel()
  gliding = []
}
const onScreen = useOnScreen(wrap)
function syncTrains(animate: boolean) {
  stopGlide()
  for (const id of Object.keys(trails)) delete trails[id]
  const runs: { id: string, dense: Pt[], cum: number[], done: boolean }[] = []
  const draws: Record<string, [number, number]> = {}
  for (const l of lineList.value) {
    const to = l.atIndex
    const from = prevAt[l.id] ?? to
    prevAt[l.id] = to
    if (to < 0) {
      delete trains[l.id]
      continue
    }
    const wasDone = from === to && l.status === 'done'
    if (animate && from < to && !reduced()) {
      const start = Math.max(0, from)
      const segs = (lineSegs.value.get(l.id) ?? []).filter(s => s.index >= start && s.index < to)
      const dense = segs.flatMap(s => s.dense)
      if (dense.length) {
        runs.push({ id: l.id, dense, cum: lengths(dense), done: l.status === 'done' })
        draws[l.id] = [start, to]
        trails[l.id] = { d: join(segs), len: 0 }
        const [x, y] = dense[dense.length - 1]!
        trains[l.id] = { x, y, busy: l.status === 'running' }
        continue
      }
    }
    if (l.status === 'done' || wasDone) delete trains[l.id]
    else {
      const [x, y] = pos(stationMap.value.get(l.stops[to]!)!)
      trains[l.id] = { x, y, busy: true }
    }
  }
  drawing.value = draws
  if (!runs.length) return
  for (const r of runs) trails[r.id]!.len = r.cum[r.cum.length - 1]!
  void nextTick(() => {
    if (!wrap.value || !runs.every(r => trails[r.id])) return
    const timing = { duration: GLIDE, easing: 'ease-in-out', fill: 'both' } as const
    for (const r of runs) {
      const find = (kind: string) => wrap.value!.querySelectorAll(`[data-${kind}="${CSS.escape(r.id)}"]`)
      find('train').forEach(el => gliding.push(el.animate(glide(r.dense, r.cum), timing)))
      // The trail runs a little ahead and leaves the segment as the train arrives
      const way = trails[r.id]!.len + 64
      find('trail').forEach((el, i) => gliding.push(el.animate([{ strokeDashoffset: (i + 1) * 8 }, { strokeDashoffset: (i + 1) * 8 - way }], timing)))
    }
    arrival = setTimeout(() => {
      stopGlide()
      for (const r of runs) {
        delete trails[r.id]
        if (r.done) delete trains[r.id]
      }
    }, GLIDE)
  })
}
// Train positions are known on the server too, so the first paint has them
syncTrains(false)

let ro: ResizeObserver | undefined
onMounted(() => {
  wrapW.value = wrap.value?.clientWidth ?? 0
  if (typeof ResizeObserver !== 'undefined' && wrap.value) {
    ro = new ResizeObserver(() => (wrapW.value = wrap.value?.clientWidth ?? 0))
    ro.observe(wrap.value)
  }
  watch(() => lineList.value.map(l => `${l.id}:${l.atIndex}:${l.status}`).join('|'), () => syncTrains(onScreen.value))
  watch(colW, () => syncTrains(false), { immediate: true })
  document.addEventListener('pointerdown', onDocDown)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  stopGlide()
  document.removeEventListener('pointerdown', onDocDown)
})

/* ---------- Pointing and cards ---------- */
const hoverLine = ref<string | null>(null)
const hoverStation = ref<string | null>(null)
const lit = computed(() => {
  if (hoverLine.value) return new Set([hoverLine.value])
  if (hoverStation.value) return new Set((linesAt.value.get(hoverStation.value) ?? []).map(l => l.id))
  if (openCard.value?.kind === 'line') return new Set([openCard.value.id])
  return null
})
function lineDim(id: string) {
  return !!lit.value && !lit.value.has(id)
}
function stationDim(id: string) {
  if (hoverStation.value) return hoverStation.value !== id && !(linesAt.value.get(id) ?? []).some(l => lit.value?.has(l.id))
  return !!lit.value && !(linesAt.value.get(id) ?? []).some(l => lit.value!.has(l.id))
}

const openCard = ref<{ kind: 'station' | 'line', id: string } | null>(null)
const cardEl = ref<HTMLElement>()
const legendEls = ref<Record<string, HTMLElement>>({})
let returnTo: HTMLElement | null = null

function select(kind: 'station' | 'line', id: string, e: MouseEvent) {
  const same = openCard.value?.kind === kind && openCard.value.id === id
  returnTo = e.currentTarget as HTMLElement
  openCard.value = same ? null : { kind, id }
  if (!openCard.value) emit('select', null)
  else if (kind === 'station') emit('select', { station: stationMap.value.get(id)! })
  else {
    const l = props.lines.find(x => x.id === id)
    if (l) emit('select', { line: l })
  }
  // Opened from the keyboard: focus goes into the card, straight to Approve when there is one
  if (openCard.value && e.detail === 0) {
    void nextTick(() => {
      const el = cardEl.value
      ;(el?.querySelector<HTMLElement>('[data-primary]') ?? el?.querySelector<HTMLElement>('button'))?.focus()
    })
  }
}
function closeCard(restore = true) {
  if (!openCard.value) return
  openCard.value = null
  emit('select', null)
  if (restore) void nextTick(() => returnTo?.focus())
}
function onDocDown(e: PointerEvent) {
  if (!openCard.value) return
  const t = e.target as Node
  if (cardEl.value?.contains(t) || returnTo?.contains(t)) return
  closeCard(false)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && openCard.value) {
    e.preventDefault()
    closeCard()
  }
}

useKeepInside(cardEl, [openCard, () => wrapW.value], { anchor: () => returnTo, gap: 2 })

const cardStation = computed(() => (openCard.value?.kind === 'station' ? stationMap.value.get(openCard.value.id) : undefined))
const cardLine = computed(() => (openCard.value?.kind === 'line' ? lineList.value.find(l => l.id === openCard.value!.id) : undefined))

const CARD_W = 272
const mapEl = ref<HTMLElement>()
const mapTop = computed(() => (wrapW.value ? mapEl.value?.offsetTop ?? 0 : 0))
const cardStyle = computed(() => {
  const o = openCard.value
  if (!o || !wrapW.value) return {}
  if (o.kind === 'line') {
    const el = legendEls.value[o.id]
    const left = Math.max(0, Math.min((el?.offsetLeft ?? 0), wrapW.value - CARD_W))
    return { left: `${left}px`, top: `${(el?.offsetTop ?? 0) + (el?.offsetHeight ?? 0) + 6}px` }
  }
  const s = stationMap.value.get(o.id)
  if (!s) return {}
  const [x, y] = pos(s)
  const sx = x * scale.value
  const sy = y * scale.value + mapTop.value
  const left = Math.max(0, Math.min(sx - CARD_W / 2, wrapW.value - CARD_W))
  // Above the station near the bottom of the map
  const below = y < H.value * 0.62
  return below ? { left: `${left}px`, top: `${sy + 16}px` } : { left: `${left}px`, bottom: `calc(100% - ${sy - 16}px)` }
})

function stationName(s: MetroStation) {
  const lines = linesAt.value.get(s.id) ?? []
  const names = lines.map(l => l.name)
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? ''
  const st = stationState(s)
  const state = st === 'current' ? 'a train is here' : st === 'done' ? 'passed' : st === 'waiting' ? 'waiting for approval' : st === 'failed' ? 'failed' : 'not reached'
  return `${s.label} – ${lines.length > 1 ? 'interchange, ' : ''}${list} ${lines.length > 1 ? 'lines' : 'line'}, ${state}`
}
function lineName(l: Line) {
  const where = l.status === 'idle' ? 'not started' : l.status === 'done' ? 'arrived' : `at ${stationMap.value.get(l.stops[l.atIndex]!)?.label}, ${l.atIndex + 1} of ${l.stops.length} stations`
  return `${l.name} line${l.model ? `, ${l.model}` : ''} – ${where}`
}
const STATE_TAG: Record<string, string> = { current: 'Train here', done: 'Passed', ahead: 'Not reached', waiting: 'Waiting', failed: 'Failed' }
</script>

<template>
  <section
    class="amm relative w-full rounded-[14px] px-[22px] pt-5 pb-[18px] text-[13px] leading-5 tracking-[-0.15px]"
    :aria-label="title ?? 'Metro map'"
    @keydown="onKey"
  >
    <div ref="wrap" class="relative">
      <h3 v-if="title" class="m-0 text-[13px] leading-5 font-medium text-highlighted">
        {{ title }}
      </h3>

      <!-- Legend -->
      <ul class="m-0 flex list-none flex-wrap gap-1.5 p-0" :class="title && 'mt-2'">
        <li v-for="l in lineList" :key="l.id" :ref="el => { if (el) legendEls[l.id] = el as HTMLElement }">
          <button
            type="button"
            class="amm-chip inline-flex h-7 cursor-pointer items-center gap-[7px] rounded-[7px] pr-2 pl-[9px] text-xs font-medium transition-opacity focus-visible:outline-2 focus-visible:outline-primary"
            :class="lineDim(l.id) && 'opacity-45'"
            :aria-expanded="openCard?.kind === 'line' && openCard.id === l.id"
            :aria-label="lineName(l)"
            @click="select('line', l.id, $event)"
            @pointerenter="hoverLine = l.id"
            @pointerleave="hoverLine = null"
            @focus="hoverLine = l.id"
            @blur="hoverLine = null"
          >
            <span class="h-[3px] w-3 rounded-[2px]" :style="{ background: l.color }" aria-hidden="true" />
            <span>{{ l.name }}</span>
            <span v-if="l.logo" class="amm-logo grid size-[18px] place-items-center rounded-[5px]" aria-hidden="true">
              <UIcon v-if="typeof l.logo === 'string'" :name="l.logo" class="size-[11px]" />
              <component :is="l.logo" v-else />
            </span>
          </button>
        </li>
      </ul>

      <!-- The map -->
      <div ref="mapEl" class="relative mt-4" :style="{ height: `${H * scale}px` }">
        <div class="absolute top-0 left-0 origin-top-left" :style="{ width: `${W}px`, height: `${H}px`, transform: scale < 1 ? `scale(${scale})` : undefined }">
          <svg class="absolute inset-0 block overflow-visible" :width="W" :height="H" :viewBox="`0 0 ${W} ${H}`" aria-hidden="true">
            <g
              v-for="l in lineList"
              :key="l.id"
              class="amm-line"
              fill="none"
              stroke-width="2.25"
              stroke-linecap="round"
              stroke-linejoin="round"
              :style="{ opacity: lineDim(l.id) ? 0.12 : 1 }"
            >
              <path :d="join(lineSegs.get(l.id) ?? [])" :stroke="l.color" stroke-opacity="0.24" />
              <path
                v-if="(lineSegs.get(l.id) ?? []).some(s => segDone(s) && !(drawing[l.id] && s.index >= drawing[l.id]![0]))"
                :d="join((lineSegs.get(l.id) ?? []).filter(s => segDone(s) && !(drawing[l.id] && s.index >= drawing[l.id]![0])))"
                :stroke="l.color"
              />
              <path
                v-if="drawing[l.id]"
                :key="`draw-${drawing[l.id]!.join('-')}`"
                :d="join((lineSegs.get(l.id) ?? []).filter(s => s.index >= drawing[l.id]![0] && s.index < drawing[l.id]![1]))"
                :stroke="l.color"
                pathLength="1"
                class="amm-fill"
              />
              <template v-if="trails[l.id]">
                <path
                  v-for="k in TRAIL"
                  :key="k"
                  :d="trails[l.id]!.d"
                  stroke="#fff"
                  stroke-opacity="0.28"
                  :stroke-dasharray="`${k * 8} ${trails[l.id]!.len + 64}`"
                  :stroke-dashoffset="k * 8"
                  :data-trail="l.id"
                />
              </template>
            </g>

            <!-- Stations -->
            <circle
              v-for="s in stationList"
              :key="s.id"
              class="amm-stop"
              :data-state="stationState(s)"
              :cx="pos(s)[0]"
              :cy="pos(s)[1]"
              r="5"
              :stroke="stationRing(s)"
              stroke-width="2"
              :style="{ opacity: stationDim(s.id) ? 0.2 : 1 }"
            />
          </svg>

          <!-- Names -->
          <span
            v-for="s in stationList"
            :key="`label-${s.id}`"
            class="amm-label pointer-events-none absolute rounded-[4px] px-[3px] text-xs leading-4 font-medium whitespace-nowrap"
            :data-state="stationState(s)"
            :style="{ left: `${labels.get(s.id)?.x}px`, top: `${labels.get(s.id)?.y}px`, transform: `translateX(${(labels.get(s.id)?.shift ?? 0) * 100}%)`, opacity: stationDim(s.id) ? 0.2 : undefined }"
            aria-hidden="true"
          >{{ labelText(s) }}</span>

          <!-- Trains -->
          <span
            v-for="l in lineList.filter(x => trains[x.id])"
            :key="`train-${l.id}`"
            :data-train="l.id"
            class="amm-train pointer-events-none absolute top-0 left-0 grid size-5 place-items-center rounded-[6px]"
            :style="{
              'transform': `translate(${trains[l.id]!.x - 10}px, ${trains[l.id]!.y - 10}px)`,
              'opacity': lineDim(l.id) ? 0.15 : 1,
              '--c': l.color,
            }"
            aria-hidden="true"
          >
            <span class="grid grid-cols-3 gap-px" :data-busy="trains[l.id]!.busy || undefined">
              <i
                v-for="(on, i) in pattern(l.id, l.index)"
                :key="i"
                class="amm-px block size-[3px] rounded-[0.75px]"
                :data-on="on || undefined"
                :style="{ animationDelay: `${(Math.floor(i / 3) + (i % 3)) * 120}ms` }"
              />
            </span>
          </span>

          <!-- Station buttons over the drawing -->
          <button
            v-for="s in stationList"
            :key="s.id"
            type="button"
            class="amm-hit absolute size-7 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full"
            :style="{ left: `${pos(s)[0]}px`, top: `${pos(s)[1]}px` }"
            :aria-label="stationName(s)"
            :aria-expanded="openCard?.kind === 'station' && openCard.id === s.id"
            :aria-controls="openCard?.id === s.id ? `${uid}-card` : undefined"
            @click="select('station', s.id, $event)"
            @pointerenter="hoverStation = s.id"
            @pointerleave="hoverStation = null"
            @focus="hoverStation = s.id"
            @blur="hoverStation = null"
          />
        </div>
      </div>

      <!-- Card -->
      <div
        v-if="cardStation || cardLine"
        :id="`${uid}-card`"
        ref="cardEl"
        class="amm-card absolute z-20 rounded-xl bg-default p-3.5 shadow-lg ring ring-default"
        :style="{ ...cardStyle, width: `${CARD_W}px` }"
        role="dialog"
        :aria-label="cardStation?.label ?? cardLine?.name"
      >
        <template v-if="cardStation">
          <div class="flex items-center gap-1.5">
            <span class="rounded-md bg-elevated px-1.5 py-0.5 text-[12px] text-muted">{{ (linesAt.get(cardStation.id)?.length ?? 0) > 1 ? 'Interchange' : 'Station' }}</span>
            <span
              class="rounded-md px-1.5 py-0.5 text-[12px]"
              :class="{
                'bg-warning/12 text-warning': stationState(cardStation) === 'waiting',
                'bg-error/10 text-error': stationState(cardStation) === 'failed',
                'bg-primary/10 text-primary': stationState(cardStation) === 'current',
                'bg-elevated text-muted': ['done', 'ahead'].includes(stationState(cardStation)),
              }"
            >{{ STATE_TAG[stationState(cardStation)] }}</span>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="xs" class="ml-auto -mr-1" aria-label="Close" @click="closeCard()" />
          </div>
          <p class="m-0 mt-2 text-[14px] font-medium text-highlighted">
            {{ cardStation.label }}
          </p>
          <p v-if="cardStation.detail" class="m-0 mt-1 leading-relaxed text-muted">
            {{ cardStation.detail }}
          </p>
          <ul class="m-0 mt-2.5 list-none border-t border-default p-0 pt-2">
            <li v-for="l in linesAt.get(cardStation.id) ?? []" :key="l.id" class="flex h-6 items-center gap-2">
              <span class="h-[3px] w-3 rounded-full" :style="{ background: l.color }" aria-hidden="true" />
              <span class="flex-1 text-highlighted">{{ l.name }}</span>
              <span class="text-dimmed tabular-nums">stop {{ l.stops.indexOf(cardStation.id) + 1 }} of {{ l.stops.length }}</span>
            </li>
          </ul>
          <ul v-if="cardStation.tools?.length" class="m-0 mt-2 list-none border-t border-default p-0 pt-2">
            <li v-for="t in cardStation.tools" :key="t.name" class="flex h-7 items-center gap-2">
              <span class="grid size-5 place-items-center rounded-md bg-elevated text-[12px]" aria-hidden="true">
                <UIcon v-if="!t.logo || typeof t.logo === 'string'" :name="(t.logo as string) ?? 'i-lucide-wrench'" class="size-3" />
                <component :is="t.logo" v-else />
              </span>
              <span class="text-default">{{ t.name }}</span>
            </li>
          </ul>
          <p v-if="cardStation.duration" class="m-0 mt-2 text-dimmed">
            Took {{ cardStation.duration }}
          </p>
          <div v-if="stationState(cardStation) === 'waiting' && (onApprove || onReject)" class="mt-3 flex gap-2">
            <UButton
              v-if="onApprove"
              label="Approve"
              color="neutral"
              size="sm"
              data-primary
              @click="onApprove(cardStation); closeCard()"
            />
            <UButton
              v-if="onReject"
              label="Reject"
              color="neutral"
              variant="outline"
              size="sm"
              @click="onReject(cardStation); closeCard()"
            />
          </div>
        </template>

        <template v-else-if="cardLine">
          <div class="flex items-center gap-2">
            <span class="h-[3px] w-3 rounded-full" :style="{ background: cardLine.color }" aria-hidden="true" />
            <span class="text-[14px] font-medium text-highlighted">{{ cardLine.name }}</span>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="xs" class="ml-auto -mr-1" aria-label="Close" @click="closeCard()" />
          </div>
          <p v-if="cardLine.model" class="m-0 mt-1 flex items-center gap-1.5 text-muted">
            <span v-if="cardLine.logo" class="text-[12px]" aria-hidden="true">
              <UIcon v-if="typeof cardLine.logo === 'string'" :name="cardLine.logo" class="size-3" />
              <component :is="cardLine.logo" v-else />
            </span>
            {{ cardLine.model }}
          </p>
          <p class="m-0 mt-1 text-dimmed">
            {{ cardLine.status === 'idle' ? 'Not started' : cardLine.status === 'done' ? 'Arrived' : `At ${stationMap.get(cardLine.stops[cardLine.atIndex]!)?.label} · ${cardLine.atIndex + 1} of ${cardLine.stops.length}` }}
          </p>
          <ol class="m-0 mt-2.5 list-none border-t border-default p-0 pt-2">
            <li v-for="(id, i) in cardLine.stops" :key="id" class="flex h-6 items-center gap-2">
              <span
                class="size-2.5 rounded-full border-2"
                :style="{ borderColor: cardLine.color, background: i <= cardLine.atIndex ? cardLine.color : 'transparent', opacity: i <= cardLine.atIndex ? 1 : 0.45 }"
                aria-hidden="true"
              />
              <span :class="i <= cardLine.atIndex ? 'text-highlighted' : 'text-muted'">{{ stationMap.get(id)?.label }}</span>
              <span v-if="cardLine.status === 'running' && i === cardLine.atIndex" class="ml-auto text-[12px] text-primary">train here</span>
            </li>
          </ol>
        </template>
      </div>
    </div>
  </section>
</template>

<style>
.amm {
  --amm-fg: var(--ui-text-highlighted);
  --amm-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --amm-raised: var(--amm-card);
  --amm-blue: rgb(0 96 226 / 0.85);
  --amm-hub: rgb(0 0 0 / 0.55);
  --amm-wait: #e8a200;
  --amm-wait-text: #b25e00;
  --amm-done: 88%;
  --amm-ahead: 45%;
  --amm-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --amm-logo-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.08);
  background: var(--amm-card);
  box-shadow: var(--amm-shadow);
  color: color-mix(in srgb, var(--amm-fg) 61%, transparent);
}
.dark .amm {
  --amm-raised: color-mix(in srgb, var(--amm-fg) 7%, var(--amm-card));
  --amm-blue: rgb(77 141 255 / 0.9);
  --amm-hub: rgb(255 255 255 / 0.62);
  --amm-wait: #e6c24d;
  --amm-wait-text: #ffb35c;
  --amm-done: 90%;
  --amm-ahead: 46%;
  --amm-shadow: 0 0 0 0.5px color-mix(in srgb, var(--amm-fg) 8%, transparent), 0 1px 2px rgb(0 0 0 / 0.4);
  --amm-logo-shadow: 0 0 0 0.5px color-mix(in srgb, var(--amm-fg) 14%, transparent), 0 1px 2px rgb(0 0 0 / 0.4);
}
.amm-chip {
  background: var(--amm-raised);
  box-shadow: var(--amm-shadow);
  color: color-mix(in srgb, var(--amm-fg) var(--amm-done), transparent);
}
.amm-logo {
  background: var(--amm-raised);
  box-shadow: var(--amm-logo-shadow);
}
.amm-line {
  animation: amm-fade 500ms ease backwards;
  transition: opacity 260ms ease;
}
.amm-stop {
  fill: var(--amm-raised);
  animation: amm-fade 400ms ease backwards;
  transition: stroke 200ms, opacity 260ms;
}
.amm-stop[data-state="waiting"] {
  stroke: var(--amm-wait);
  fill: color-mix(in srgb, var(--amm-wait) 18%, var(--amm-raised));
  animation: amm-ask 2s ease-in-out infinite;
}
.amm-stop[data-state="failed"] { stroke: var(--ui-error); }
.amm-label {
  background: var(--amm-card);
  color: color-mix(in srgb, var(--amm-fg) var(--amm-done), transparent);
  transition: color 200ms, opacity 260ms;
}
.amm-label[data-state="current"] { color: var(--amm-fg); }
.amm-label[data-state="ahead"] { color: color-mix(in srgb, var(--amm-fg) var(--amm-ahead), transparent); }
.amm-label[data-state="waiting"] { color: var(--amm-wait-text); }
.amm-label[data-state="failed"] { color: var(--ui-error); }
.amm-train {
  background: linear-gradient(color-mix(in srgb, var(--c) 14%, transparent), color-mix(in srgb, var(--c) 14%, transparent)), var(--amm-raised);
  box-shadow: 0 0 0 0.5px color-mix(in srgb, var(--c) 45%, transparent), 0 1px 3px rgb(0 0 0 / 0.08);
  transition: opacity 260ms ease;
}
.amm-px {
  background: var(--c);
  opacity: 0;
}
.amm-px[data-on] { opacity: 1; }
[data-busy] > .amm-px {
  animation: amm-pixel 1.2s ease-in-out infinite both;
}
.amm-fill {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: amm-draw 1.1s ease-in-out forwards;
}
.amm-hit:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 1px;
}
.amm-card {
  animation: amm-drop 240ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
@keyframes amm-fade {
  from { opacity: 0; }
}
@keyframes amm-draw {
  to { stroke-dashoffset: 0; }
}
@keyframes amm-pixel {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}
@keyframes amm-ask {
  0%, 100% { stroke-width: 2px; }
  50% { stroke-width: 4px; }
}
@keyframes amm-drop {
  from { opacity: 0; transform: translateY(-4px); }
  to { opacity: 1; transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  .amm *, .amm { animation: none !important; transition-duration: 1ms !important; }
  .amm-fill { stroke-dashoffset: 0; }
}
</style>

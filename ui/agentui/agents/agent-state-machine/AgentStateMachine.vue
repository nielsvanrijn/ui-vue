<script lang="ts">
type Pt = [number, number]

const BEND = 4

// A polyline with rounded bends
function rounded(pts: Pt[], r = BEND) {
  let d = `M${pts[0]![0]},${pts[0]![1]}`
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1]!
    const [x, y] = pts[i]!
    const [nx, ny] = pts[i + 1]!
    const l1 = Math.hypot(x - px, y - py)
    const l2 = Math.hypot(nx - x, ny - y)
    const k = Math.min(r, l1 / 2, l2 / 2)
    if (k < 0.5) {
      d += `L${x},${y}`
      continue
    }
    d += `L${x - ((x - px) / l1) * k},${y - ((y - py) / l1) * k}Q${x},${y} ${x + ((nx - x) / l2) * k},${y + ((ny - y) / l2) * k}`
  }
  const last = pts[pts.length - 1]!
  return `${d}L${last[0]},${last[1]}`
}

function lengthOf(pts: Pt[]) {
  let l = 0
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1])
  // Each rounded bend cuts a little off the corner
  return l - Math.max(0, pts.length - 2) * BEND * (2 - Math.PI / 2)
}

// The line stops short of the tip so the arrowhead closes it
function withHead(pts: Pt[]) {
  const [x, y] = pts[pts.length - 1]!
  const [px, py] = pts[pts.length - 2]!
  const l = Math.hypot(x - px, y - py)
  const ux = (x - px) / l
  const uy = (y - py) / l
  const line = [...pts.slice(0, -1), [x - ux * 6, y - uy * 6]] as Pt[]
  const bx = x - ux * 7
  const by = y - uy * 7
  return { line, head: `${x},${y} ${bx - uy * 4},${by + ux * 4} ${bx + uy * 4},${by - ux * 4}` }
}

const CARD_W = 150
const CARD_H = 58
const ROW_GAP = 58
const START_W = 44
const END_PAD = 4
const MIN_GAP = 34
const MAX_GAP = 84
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import PixelMark from '../_shared/PixelMark.vue'
import { useKeepInside } from '../_shared/keep-inside'
import { defaultFormatTime, formatCount, type MachineAgent, type MachineSelection, type MachineState, type MachineTransition } from './machine'

export interface AgentStateMachineProps {
  /** Every state – the first one is where the run starts */
  states: MachineState[]
  transitions: MachineTransition[]
  /** The state the agent is in now */
  current?: string
  agent?: MachineAgent
  /** Presence shows Approve in the card of a waiting state the agent is in */
  onApprove?: (state: MachineState) => void
  /** Presence shows Reject next to it */
  onReject?: (state: MachineState) => void
  formatTime?: (ms: number) => string
  /** The heading instead of the agent's name */
  title?: string
}

const props = withDefaults(defineProps<AgentStateMachineProps>(), { formatTime: defaultFormatTime })
const emit = defineEmits<{ select: [selection: MachineSelection] }>()

const uid = useId()

const states = computed(() => props.states.filter((s, i, all) => all.findIndex(t => t.id === s.id) === i))
const byId = computed(() => new Map(states.value.map(s => [s.id, s])))
const edges = computed(() => props.transitions
  .filter(t => byId.value.has(t.from) && byId.value.has(t.to))
  .filter((t, i, all) => all.findIndex(u => (u.id ?? `${u.from}>${u.to}`) === (t.id ?? `${t.from}>${t.to}`)) === i)
  .map(t => ({ ...t, key: t.id ?? `${t.from}>${t.to}` })))

// --- Grid: pinned states keep their place, the rest go by distance from the start
const grid = computed(() => {
  const depth = new Map<string, number>()
  const first = states.value[0]
  if (first) {
    depth.set(first.id, 0)
    const queue = [first.id]
    while (queue.length) {
      const id = queue.shift()!
      for (const e of edges.value) if (e.from === id && !depth.has(e.to)) {
        depth.set(e.to, depth.get(id)! + 1)
        queue.push(e.to)
      }
    }
  }
  const maxDepth = Math.max(0, ...depth.values())
  const pos = new Map<string, { col: number, row: number }>()
  const taken = new Set<string>()
  for (const s of states.value) if (s.col != null && s.row != null) {
    pos.set(s.id, { col: s.col, row: s.row })
    taken.add(`${s.col},${s.row}`)
  }
  for (const s of states.value) {
    if (pos.has(s.id)) continue
    const col = s.col ?? depth.get(s.id) ?? maxDepth + 1
    let row = s.row ?? 0
    while (taken.has(`${col},${row}`)) row++
    pos.set(s.id, { col, row })
    taken.add(`${col},${row}`)
  }
  const cols = Math.max(1, ...[...pos.values()].map(p => p.col + 1))
  const rows = Math.max(1, ...[...pos.values()].map(p => p.row + 1))
  return { pos, cols, rows }
})

const viewW = ref(0)
// The gaps between the columns take the spare room, within limits
const colGap = computed(() => {
  const { cols } = grid.value
  if (cols < 2 || !viewW.value) return 48
  return Math.min(MAX_GAP, Math.max(MIN_GAP, (viewW.value - START_W - END_PAD - cols * CARD_W) / (cols - 1)))
})

const geo = computed(() => {
  const { pos, cols, rows } = grid.value
  const gap = colGap.value
  type Kind = 'adj' | 'vert' | 'chan' | 'self' | 'top' | 'bottom'
  const kinds = new Map<string, Kind>()
  for (const e of edges.value) {
    const a = pos.get(e.from)!
    const b = pos.get(e.to)!
    let k: Kind
    if (e.from === e.to) k = 'self'
    else if (a.col === b.col) k = 'vert'
    else if (a.row === b.row && b.col === a.col + 1) k = 'adj'
    else if (b.col > a.col && a.row !== b.row) k = 'chan'
    else k = a.row === 0 && b.row === 0 ? 'top' : 'bottom'
    kinds.set(e.key, k)
  }
  const tops = edges.value.filter(e => kinds.get(e.key) === 'top').sort((p, q) => Math.abs(pos.get(p.from)!.col - pos.get(p.to)!.col) - Math.abs(pos.get(q.from)!.col - pos.get(q.to)!.col))
  const bottoms = edges.value.filter(e => kinds.get(e.key) === 'bottom')
  const selfTop = edges.value.some(e => kinds.get(e.key) === 'self' && pos.get(e.from)!.row === 0)
  const lane0 = 16
  const topPad = tops.length ? lane0 + tops.length * 28 + (selfTop ? 20 : 0) : selfTop ? 36 : 12
  const left = (c: number) => START_W + c * (CARD_W + gap)
  const topY = (r: number) => topPad + r * (CARD_H + ROW_GAP)
  const gridBottom = topY(rows - 1) + CARD_H
  const height = gridBottom + (bottoms.length ? 26 + bottoms.length * 22 : 22)
  const width = left(cols - 1) + CARD_W + END_PAD

  const box = (id: string) => {
    const p = pos.get(id)!
    const l = left(p.col)
    const t = topY(p.row)
    return { l, t, r: l + CARD_W, b: t + CARD_H, cx: l + CARD_W / 2, cy: t + CARD_H / 2 }
  }
  // Edges leaving the same state through one gap share a trunk
  const chanByGap = new Map<number, string[]>()
  for (const e of edges.value) if (kinds.get(e.key) === 'chan') {
    const g = pos.get(e.from)!.col
    chanByGap.set(g, [...(chanByGap.get(g) ?? []), e.from])
  }

  const out = edges.value.map((e) => {
    const k = kinds.get(e.key)!
    const A = box(e.from)
    const B = box(e.to)
    let pts: Pt[]
    let chip: Pt
    if (k === 'self') {
      const y = A.t - 20
      pts = [[A.cx + 27, A.t], [A.cx + 27, y], [A.cx - 27, y], [A.cx - 27, A.t - 0.5]]
      chip = [A.cx, y]
    }
    else if (k === 'adj') {
      pts = [[A.r, A.cy], [B.l - 1, B.cy]]
      chip = [(A.r + B.l) / 2, A.cy]
    }
    else if (k === 'vert') {
      // Down on the right of the middle, up on the left, so a pair never overlaps
      const down = B.t > A.t
      const x = A.cx + (down ? 18 : -18)
      pts = down ? [[x, A.b], [x, B.t - 1]] : [[x, A.t], [x, B.b + 1]]
      chip = [x, (pts[0]![1] + pts[1]![1]) / 2]
    }
    else if (k === 'chan') {
      const g = pos.get(e.from)!.col
      const trunks = [...new Set(chanByGap.get(g)!)]
      const x = A.r + gap / 2 + (trunks.indexOf(e.from) - (trunks.length - 1) / 2) * 12
      pts = [[A.r, A.cy], [x, A.cy], [x, B.cy], [B.l - 1, B.cy]]
      chip = [x, (A.cy + B.cy) / 2]
    }
    else {
      const leftward = B.cx < A.cx
      const sx = A.cx + (leftward ? -14 : 14)
      const tx = B.cx + (leftward ? 14 : -14)
      if (k === 'top') {
        const lane = lane0 + tops.indexOf(e) * 28
        pts = [[sx, A.t], [sx, lane], [tx, lane], [tx, B.t - 1]]
        chip = [(sx + tx) / 2, lane]
      }
      else {
        const lane = gridBottom + 26 + bottoms.indexOf(e) * 22
        pts = [[sx, A.b], [sx, lane], [tx, lane], [tx, B.b + 1]]
        chip = [(sx + tx) / 2, lane]
      }
    }
    const { line, head } = withHead(pts)
    return { e, d: rounded(line), full: rounded(pts), len: lengthOf(pts), head, start: pts[0]!, chip }
  })
  const first = states.value[0] ? box(states.value[0].id) : null
  return { edges: out, box, width, height, first }
})

// Short of room the gaps narrow first, then the whole diagram scales down
const scale = computed(() => (viewW.value && geo.value.width > viewW.value ? viewW.value / geo.value.width : 1))

const root = ref<HTMLElement>()
const stage = ref<HTMLElement>()
let ro: ResizeObserver | undefined
const entered = ref(false)
onMounted(() => {
  ro = new ResizeObserver(() => (viewW.value = stage.value?.clientWidth ?? 0))
  if (stage.value) ro.observe(stage.value)
  viewW.value = stage.value?.clientWidth ?? 0
  requestAnimationFrame(() => (entered.value = true))
})
onBeforeUnmount(() => ro?.disconnect())

// --- Current state and the light along the transition it took
const cur = computed(() => (props.current ? byId.value.get(props.current) : undefined))
const light = ref<{ key: string, n: number } | null>(null)
const announce = ref('')
watch(() => props.current, (now, before) => {
  if (!now || now === before) return
  const s = byId.value.get(now)
  if (s) announce.value = `${props.agent?.name ?? 'The agent'} is now ${s.label}`
  const e = edges.value.find(x => x.from === before && x.to === now)
  light.value = e ? { key: e.key, n: (light.value?.n ?? 0) + 1 } : null
})
// A self-loop keeps the state, so its count is the only sign it was taken
watch(() => edges.value.map(e => `${e.key}:${e.count ?? 0}`).join(), (now, before) => {
  if (!before) return
  const was = new Map(before.split(',').map(x => [x.slice(0, x.lastIndexOf(':')), x.slice(x.lastIndexOf(':') + 1)]))
  const e = edges.value.find(x => x.from === x.to && x.from === props.current && String(x.count ?? 0) !== was.get(x.key))
  if (e) light.value = { key: e.key, n: (light.value?.n ?? 0) + 1 }
})
const lastEdge = computed(() => light.value?.key)
const reached = (s: MachineState) => (s.visits ?? 0) > 0 || s.id === props.current

const totalTransitions = computed(() => edges.value.reduce((n, e) => n + (e.count ?? 0), 0))
type Tone = 'run' | 'ask' | 'err' | 'fin'
const toneOf = (s: MachineState): Tone => (s.kind === 'waiting' ? 'ask' : s.kind === 'error' ? 'err' : s.kind === 'final' ? 'fin' : 'run')
const status = computed(() => {
  const s = cur.value
  if (!s) return null
  const tone = toneOf(s)
  if (tone === 'fin') return { label: 'Done', tone }
  if (tone === 'err') return { label: 'Failed', tone }
  if (tone === 'ask') return { label: s.label, tone }
  return { label: `Running · ${s.label}`, tone }
})

// The tool tiles lie as a loose stack
const FAN = [undefined, 'translateY(-1px) rotate(4deg)', 'rotate(-3deg)']

const KIND_ICON: Record<string, string> = { waiting: 'i-lucide-clock', error: 'i-lucide-circle-x' }
const KIND_COLOR: Record<string, string> = { waiting: 'var(--sm-amber)', error: 'var(--sm-red)', final: 'var(--sm-green)' }
const iconColor = (s: MachineState) => (s.id === props.current && s.kind && s.kind !== 'normal' ? `var(--sm-${toneOf(s)}-text)` : KIND_COLOR[s.kind ?? ''] ?? s.color ?? 'var(--sm-fg-4)')

// --- Pointing at a state brings its transitions forward
const hover = ref<string | null>(null)
const related = (e: { from: string, to: string }) => !hover.value || e.from === hover.value || e.to === hover.value

// --- Cards for a state or a count
const open = ref<{ type: 'state' | 'edge', id: string } | null>(null)
let opener: HTMLElement | null = null
const cardPos = ref({ left: 0, top: 0, above: false })
const openState = computed(() => (open.value?.type === 'state' ? byId.value.get(open.value.id) : undefined))
const openEdge = computed(() => (open.value?.type === 'edge' ? edges.value.find(e => e.key === open.value!.id) : undefined))
const cardEl = ref<HTMLElement>()
useKeepInside(cardEl, [open, cardPos], { anchor: () => opener, gap: 8 })
function toggle(type: 'state' | 'edge', id: string, ev: MouseEvent) {
  const el = ev.currentTarget as HTMLElement
  if (open.value?.type === type && open.value.id === id) return close()
  open.value = { type, id }
  opener = el
  const rb = root.value!.getBoundingClientRect()
  const r = el.getBoundingClientRect()
  const w = Math.min(272, rb.width - 16)
  const above = r.bottom + 220 > window.innerHeight && r.top > 240
  cardPos.value = { left: Math.max(8, Math.min(r.left - rb.left + r.width / 2 - w / 2, rb.width - w - 8)), top: above ? r.top - rb.top - 8 : r.bottom - rb.top + 8, above }
  emit('select', type === 'state' ? { state: byId.value.get(id)! } : { transition: edges.value.find(e => e.key === id)! })
  // Opened with the keyboard: focus moves into the card – straight to Approve on a waiting state
  if (ev.detail === 0) nextTick(() => (document.getElementById(`${uid}-approve`) ?? document.getElementById(`${uid}-card`))?.focus())
}
function close() {
  if (!open.value) return
  open.value = null
  emit('select', null)
  opener?.focus()
  opener = null
}
function approve(s: MachineState) {
  props.onApprove?.(s)
  close()
}
function reject(s: MachineState) {
  props.onReject?.(s)
  close()
}

function stateLabel(s: MachineState) {
  const parts = [s.label]
  if (s.id === props.current) parts.push('current state')
  parts.push(reached(s) ? `entered ${s.visits ?? 1} ${(s.visits ?? 1) === 1 ? 'time' : 'times'}` : 'not reached')
  if (typeof s.time === 'number' && Number.isFinite(s.time)) parts.push(`${props.formatTime(s.time)} spent`)
  return parts.join(', ')
}
const edgeLabel = (e: MachineTransition) => `${e.label}: ${byId.value.get(e.from)?.label} to ${byId.value.get(e.to)?.label}, ${e.count ?? 0} ${(e.count ?? 0) === 1 ? 'time' : 'times'}`
const leadsTo = (s: MachineState) => edges.value.filter(e => e.from === s.id)
</script>

<template>
  <section
    ref="root"
    class="sm relative grid min-w-0 grid-cols-[minmax(0,1fr)] gap-[18px] rounded-[14px] px-[22px] pt-5 pb-[18px] text-[13px] leading-5 tracking-[-0.15px] text-[var(--sm-fg-3)]"
    :aria-labelledby="`${uid}-title`"
    @keydown.esc="close"
  >
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>
    <header class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <div class="flex min-w-0 items-center gap-2">
        <PixelMark color="var(--sm-blue)" :size="16" :twinkle="!!cur && cur.kind !== 'final' && cur.kind !== 'error'" />
        <h3 :id="`${uid}-title`" class="m-0 truncate text-[13px] leading-5 font-medium text-[var(--sm-fg)]">
          {{ title ?? agent?.name ?? 'Agent' }}
        </h3>
        <span v-if="agent?.model" class="flex min-w-0 items-center gap-[5px] text-xs leading-5 text-[var(--sm-fg-4)]">
          <span v-if="agent.logo" class="sm-tile grid size-[18px] shrink-0 place-items-center rounded-[5px]">
            <UIcon :name="agent.logo" class="size-[11px]" :class="agent.logoClass" />
          </span>
          <span class="truncate">{{ agent.model }}</span>
        </span>
      </div>
      <div class="flex items-center gap-2.5 text-xs leading-4 text-[var(--sm-fg-4)]">
        <span class="tabular-nums">{{ totalTransitions.toLocaleString('en') }} {{ totalTransitions === 1 ? 'transition' : 'transitions' }}</span>
        <span
          v-if="status"
          class="inline-flex h-5 items-center gap-[5px] rounded-[5px] px-[7px] font-medium whitespace-nowrap"
          :style="{ color: `var(--sm-${status.tone}-text)`, background: `var(--sm-${status.tone}-bg)` }"
        >
          <span v-if="status.tone === 'run'" class="sm-pulse size-1.5 rounded-full bg-current" />{{ status.label }}
        </span>
      </div>
    </header>

    <div ref="stage" class="w-full" :style="{ height: `${geo.height * scale}px` }">
      <div class="relative origin-top-left" :class="entered && 'sm-in'" :style="{ width: `${geo.width}px`, height: `${geo.height}px`, transform: scale < 1 ? `scale(${scale})` : undefined }">
        <!-- Lines -->
        <svg class="pointer-events-none absolute inset-0 overflow-visible" :width="geo.width" :height="geo.height" aria-hidden="true">
          <template v-if="geo.first">
            <circle cx="8" :cy="geo.first.cy" r="6" fill="var(--sm-start)" />
            <path :d="`M14,${geo.first.cy}H${geo.first.l - 7}`" stroke="var(--sm-line-on)" stroke-width="1.5" pathLength="1" class="sm-draw" />
            <polygon :points="`${geo.first.l - 1},${geo.first.cy} ${geo.first.l - 8},${geo.first.cy - 4} ${geo.first.l - 8},${geo.first.cy + 4}`" fill="var(--sm-line-on)" class="sm-fade" />
          </template>
          <g
            v-for="g in geo.edges"
            :key="g.e.key"
            class="transition-[opacity,color] duration-300"
            :class="!related(g.e) && 'opacity-20'"
            :style="{ color: lastEdge === g.e.key ? 'var(--sm-blue-line)' : (g.e.count ?? 0) > 0 ? 'var(--sm-line-on)' : 'var(--sm-line)' }"
          >
            <path v-if="(g.e.count ?? 0) > 0" :key="`on-${g.e.key}`" :d="g.d" fill="none" stroke="currentColor" stroke-width="1.5" pathLength="1" class="sm-draw" />
            <path v-else :d="g.d" fill="none" stroke="currentColor" stroke-width="1.5" />
            <polygon :points="g.head" fill="currentColor" />
            <!-- A comet: eight stacked dashes, brightest at the head -->
            <g v-if="light && light.key === g.e.key" :key="`light-${light.n}`" class="sm-comet" :style="{ '--sm-len': g.len }">
              <path
                v-for="k in 8"
                :key="k"
                :d="g.full"
                fill="none"
                stroke="var(--sm-blue)"
                stroke-width="1.5"
                stroke-opacity="0.24"
                :stroke-dasharray="`${k * 7} ${g.len + 112}`"
                :style="{ '--sm-k': k * 7 }"
              />
            </g>
          </g>
        </svg>

        <!-- States -->
        <button
          v-for="(s, i) in states"
          :key="s.id"
          type="button"
          class="sm-state absolute grid cursor-pointer grid-rows-[18px_18px] content-center gap-1 rounded-[9px] pr-2.5 pl-[11px] text-left transition-[box-shadow,background-color] duration-300 outline-none"
          :class="s.id === current ? `sm-cur-${toneOf(s)}` : ''"
          :style="{ left: `${geo.box(s.id).l}px`, top: `${geo.box(s.id).t}px`, width: `${CARD_W}px`, height: `${CARD_H}px`, animationDelay: `${i * 40}ms` }"
          :aria-label="stateLabel(s)"
          :aria-expanded="open?.type === 'state' && open.id === s.id"
          @click="toggle('state', s.id, $event)"
          @pointerenter="hover = s.id"
          @pointerleave="hover = null"
          @focus="hover = s.id"
          @blur="hover = null"
        >
          <span class="flex min-w-0 items-center gap-1.5">
            <PixelMark v-if="s.id === current && toneOf(s) === 'run'" color="var(--sm-blue)" :cell="2.5" :gap="1" :radius="0.75" :size="12" twinkle />
            <span v-else class="grid size-3 shrink-0 place-items-center" :style="{ color: iconColor(s) }">
              <UIcon v-if="s.kind === 'waiting' || s.kind === 'error'" :name="KIND_ICON[s.kind]!" class="size-[10.2px]" />
              <svg v-else viewBox="0 0 24 24" class="size-3" fill="none" stroke="currentColor">
                <template v-if="s.kind === 'final'">
                  <circle cx="12" cy="12" r="9" stroke-width="2" />
                  <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />
                </template>
                <circle v-else cx="12" cy="12" r="6" stroke-width="2.2" />
              </svg>
            </span>
            <span
              class="min-w-0 flex-1 truncate leading-[18px] font-medium"
              :class="s.id === current ? 'text-[var(--sm-fg)]' : reached(s) ? 'text-[var(--sm-fg-2)]' : 'text-[var(--sm-fg-3)]'"
              dir="auto"
            >{{ s.label }}</span>
          </span>
          <span class="flex min-w-0 items-center gap-1.5 pl-[18px]">
            <span
              class="shrink-0 truncate text-[11px] leading-[14px] whitespace-nowrap tabular-nums"
              :style="{ color: s.id === current ? `var(--sm-${toneOf(s)}-text)` : 'var(--sm-fg-4)' }"
            >
              <template v-if="reached(s)">
                <template v-if="typeof s.time === 'number' && Number.isFinite(s.time)">{{ formatTime(s.time) }} · </template>{{ formatCount(Math.max(1, s.visits ?? 1)) }}
              </template>
              <template v-else>Not reached</template>
            </span>
            <!-- Short of room the tiles give way, never the time or the count -->
            <span v-if="s.tools?.length" class="ml-auto flex min-w-0 justify-end overflow-hidden pt-0.5 pr-px pb-0.5 pl-0.5">
              <span
                v-for="(t, j) in (s.tools.length > 3 ? s.tools.slice(0, 2) : s.tools)"
                :key="t.name"
                class="sm-tile grid size-[18px] shrink-0 place-items-center rounded-[5px] text-[var(--sm-fg)]"
                :class="j > 0 && '-ml-[5px]'"
                :style="{ transform: FAN[j] }"
                :title="t.name"
              >
                <UIcon :name="t.logo ?? 'i-lucide-wrench'" class="size-[11px]" :style="t.color ? { color: t.color } : undefined" />
              </span>
              <span v-if="s.tools.length > 3" class="sm-tile -ml-[5px] grid h-[18px] shrink-0 place-items-center rounded-[5px] px-1 text-[10.5px] text-[var(--sm-fg-4)]">+{{ s.tools.length - 2 }}</span>
            </span>
          </span>
        </button>

        <!-- Where each transition leaves its state -->
        <svg class="pointer-events-none absolute inset-0 z-[1] overflow-visible" :width="geo.width" :height="geo.height" aria-hidden="true">
          <circle
            v-for="g in geo.edges"
            :key="`s-${g.e.key}`"
            :cx="g.start[0]"
            :cy="g.start[1]"
            r="2.5"
            fill="var(--sm-card)"
            stroke-width="1.5"
            class="transition-opacity duration-200"
            :class="!related(g.e) && 'opacity-20'"
            :stroke="lastEdge === g.e.key ? 'var(--sm-blue-line)' : (g.e.count ?? 0) > 0 ? 'var(--sm-line-on)' : 'var(--sm-line)'"
          />
        </svg>

        <!-- Counts -->
        <button
          v-for="g in geo.edges"
          :key="`c-${g.e.key}`"
          type="button"
          class="sm-chip absolute z-[2] flex h-[18px] min-w-6 -translate-1/2 cursor-pointer items-center justify-center rounded-[9px] px-[5px] text-[11px] leading-4 font-medium tabular-nums transition-opacity duration-200 outline-none"
          :class="[(g.e.count ?? 0) > 0 ? 'text-[var(--sm-fg-3)]' : 'text-[var(--sm-fg-5)]', !related(g.e) && 'opacity-30']"
          :style="{ left: `${g.chip[0]}px`, top: `${g.chip[1]}px` }"
          :aria-label="edgeLabel(g.e)"
          :aria-expanded="open?.type === 'edge' && open.id === g.e.key"
          @click="toggle('edge', g.e.key, $event)"
        >
          <span :key="g.e.count ?? 0" class="sm-roll inline-block">{{ formatCount(g.e.count ?? 0) }}</span>
        </button>
      </div>
    </div>

    <!-- Card -->
    <div
      v-if="openState || openEdge"
      :id="`${uid}-card`"
      ref="cardEl"
      role="dialog"
      :aria-label="openState ? openState.label : openEdge!.label"
      tabindex="-1"
      class="sm-pop absolute z-20 w-[min(272px,calc(100%-1rem))] rounded-xl bg-default p-3 shadow-lg ring ring-default outline-none"
      :class="cardPos.above && '-translate-y-full'"
      :style="{ left: `${cardPos.left}px`, top: `${cardPos.top}px` }"
    >
      <div class="flex items-start gap-2">
        <div class="min-w-0 flex-1">
          <p class="m-0 font-medium text-highlighted" dir="auto">
            {{ openState ? openState.label : openEdge!.label }}
          </p>
          <p class="m-0 text-xs text-muted">
            <template v-if="openState">
              {{ openState.id === current ? 'Current state' : reached(openState) ? `Entered ${formatCount(Math.max(1, openState.visits ?? 1))}` : 'Not reached' }}<template v-if="reached(openState) && typeof openState.time === 'number' && Number.isFinite(openState.time)">
                · {{ formatTime(openState.time) }}
              </template>
            </template>
            <template v-else-if="openEdge">
              {{ byId.get(openEdge.from)?.label }} → {{ byId.get(openEdge.to)?.label }} · {{ formatCount(openEdge.count ?? 0) }}
            </template>
          </p>
        </div>
        <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="xs" aria-label="Close" @click="close" />
      </div>
      <template v-if="openState">
        <p v-if="openState.description" class="mt-2 mb-0 text-xs text-default" dir="auto">
          {{ openState.description }}
        </p>
        <ul v-if="openState.tools?.length" class="m-0 mt-2 flex list-none flex-wrap gap-1 p-0">
          <li v-for="t in openState.tools" :key="t.name" class="inline-flex items-center gap-1 rounded-md bg-elevated px-1.5 py-0.5 text-xs text-default">
            <UIcon :name="t.logo ?? 'i-lucide-wrench'" class="size-3" />{{ t.name }}
          </li>
        </ul>
        <div v-if="leadsTo(openState).length" class="mt-2.5">
          <p class="m-0 text-[11px] font-medium text-dimmed uppercase">
            Leads to
          </p>
          <ul class="m-0 mt-1 grid list-none gap-0.5 p-0 text-xs">
            <li v-for="e in leadsTo(openState)" :key="e.key" class="flex gap-2">
              <span class="min-w-0 flex-1 truncate text-default">{{ byId.get(e.to)?.label }}</span>
              <span class="text-muted">{{ e.label }} · {{ formatCount(e.count ?? 0) }}</span>
            </li>
          </ul>
        </div>
        <div v-if="openState.kind === 'waiting' && openState.id === current && (onApprove || onReject)" class="mt-3 flex gap-2">
          <UButton v-if="onApprove" :id="`${uid}-approve`" label="Approve" color="neutral" size="xs" @click="approve(openState)" />
          <UButton v-if="onReject" label="Reject" color="neutral" variant="outline" size="xs" @click="reject(openState)" />
        </div>
      </template>
      <p v-else-if="openEdge?.detail" class="mt-2 mb-0 text-xs text-default" dir="auto">
        {{ openEdge.detail }}
      </p>
    </div>
  </section>
</template>

<style>
.sm {
  --sm-bg: #fff;
  --sm-card: #fff;
  --sm-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --sm-tile-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.08);
  --sm-fg: #000;
  --sm-fg-2: rgb(0 0 0 / 0.88);
  --sm-fg-3: rgb(0 0 0 / 0.61);
  --sm-fg-4: rgb(0 0 0 / 0.45);
  --sm-fg-5: rgb(0 0 0 / 0.27);
  --sm-line: rgb(0 0 0 / 0.16);
  --sm-line-on: rgb(0 0 0 / 0.3);
  --sm-start: rgb(0 0 0 / 0.5);
  --sm-blue-rgb: 0 96 226;
  --sm-blue: rgb(0 96 226 / 0.78);
  --sm-blue-line: rgb(0 96 226 / 0.55);
  --sm-cur-ring: 0.43;
  --sm-cur-glow: 0.31;
  --sm-cur-a: 0.125;
  --sm-cur-b: 0.07;
  --sm-run-text: rgb(0 109 203 / 0.95);
  --sm-run-bg: rgb(0 96 226 / 0.08);
  --sm-amber: #e8a200;
  --sm-ask-text: #b25e00;
  --sm-ask-bg: rgb(255 156 0 / 0.16);
  --sm-ask-ring: rgb(214 140 30 / 0.56);
  --sm-red: #e5484d;
  --sm-err-text: rgb(215 36 0 / 0.855);
  --sm-err-bg: rgb(245 43 0 / 0.094);
  --sm-err-ring: rgb(229 72 77 / 0.55);
  --sm-green: #1fa855;
  --sm-fin-text: rgb(0 125 46 / 0.88);
  --sm-fin-bg: rgb(0 164 51 / 0.098);
  --sm-fin-ring: rgb(31 168 85 / 0.45);
  background: var(--sm-bg);
  box-shadow: var(--sm-shadow);
}
.dark .sm, [data-theme="dark"] .sm {
  --sm-bg: #1c1c1e;
  --sm-card: #2c2c2f;
  --sm-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --sm-tile-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.14), 0 1px 2px rgb(0 0 0 / 0.4);
  --sm-fg: #fff;
  --sm-fg-2: rgb(255 255 255 / 0.9);
  --sm-fg-3: rgb(255 255 255 / 0.62);
  --sm-fg-4: rgb(255 255 255 / 0.46);
  --sm-fg-5: rgb(255 255 255 / 0.28);
  --sm-line: rgb(255 255 255 / 0.16);
  --sm-line-on: rgb(255 255 255 / 0.32);
  --sm-start: rgb(255 255 255 / 0.56);
  --sm-blue-rgb: 77 141 255;
  --sm-blue: rgb(77 141 255 / 0.85);
  --sm-blue-line: rgb(77 141 255 / 0.6);
  --sm-cur-ring: 0.47;
  --sm-cur-glow: 0.34;
  --sm-cur-a: 0.136;
  --sm-cur-b: 0.077;
  --sm-run-text: #7fb0ff;
  --sm-run-bg: rgb(77 141 255 / 0.14);
  --sm-ask-text: #ffb35c;
  --sm-ask-bg: rgb(255 170 60 / 0.16);
  --sm-ask-ring: rgb(255 196 90 / 0.57);
  --sm-err-text: #ff8f8a;
  --sm-err-bg: rgb(255 90 80 / 0.16);
  --sm-err-ring: rgb(255 99 105 / 0.55);
  --sm-fin-text: #6fd398;
  --sm-fin-bg: rgb(70 200 120 / 0.14);
  --sm-fin-ring: rgb(70 200 120 / 0.45);
}
.sm-state, .sm-chip { background-color: var(--sm-card); box-shadow: var(--sm-shadow); }
.sm-tile { background-color: var(--sm-card); box-shadow: var(--sm-tile-shadow); }
.sm-state:focus-visible, .sm-chip:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.sm .sm-cur-run {
  background-image:
    radial-gradient(90% 130% at 0% 0%, rgb(var(--sm-blue-rgb) / var(--sm-cur-a)), transparent 70%),
    radial-gradient(70% 120% at 100% 100%, rgb(var(--sm-blue-rgb) / var(--sm-cur-b)), transparent 70%);
  box-shadow: 0 0 0 1px rgb(var(--sm-blue-rgb) / var(--sm-cur-ring)), 0 4px 14px -4px rgb(var(--sm-blue-rgb) / var(--sm-cur-glow));
  overflow: hidden;
}
.sm-cur-run::after {
  content: "";
  position: absolute;
  inset: 0 -150% 0 -250%;
  background: linear-gradient(100deg, transparent 30%, rgb(var(--sm-blue-rgb) / 0.11) 50%, transparent 70%) 0 0 / 50% 100%;
  animation: sm-sheen 1.8s ease-in-out infinite;
  pointer-events: none;
}
.sm .sm-cur-ask { background-image: linear-gradient(var(--sm-ask-bg), var(--sm-ask-bg)); box-shadow: 0 0 0 1.15px var(--sm-ask-ring); }
.sm .sm-cur-err { background-image: linear-gradient(var(--sm-err-bg), var(--sm-err-bg)); box-shadow: 0 0 0 1px var(--sm-err-ring); }
.sm .sm-cur-fin { background-image: linear-gradient(var(--sm-fin-bg), var(--sm-fin-bg)); box-shadow: 0 0 0 1px var(--sm-fin-ring); }
.sm-pulse { animation: sm-pulse 1.6s ease-in-out infinite; }
.sm-state, .sm-chip { opacity: 0; }
.sm-in .sm-state { animation: sm-settle 360ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; opacity: 1; }
.sm-in .sm-state.sm-cur-ask { animation: sm-settle 360ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards, sm-ask 1.8s ease-in-out 360ms infinite; }
.sm-draw { stroke-dasharray: 1; animation: sm-draw 560ms cubic-bezier(0.32, 0.72, 0.24, 1) 140ms both; }
.sm-in .sm-chip { animation: sm-fade 240ms ease 560ms backwards; opacity: 1; }
.sm-fade { animation: sm-fade 240ms ease 560ms backwards; }
.sm-comet path {
  filter: drop-shadow(0 0 1.5px rgb(var(--sm-blue-rgb) / 0.3));
  animation: sm-comet 530ms cubic-bezier(0.45, 0, 0.2, 1) forwards;
}
.sm-roll { animation: sm-roll 350ms cubic-bezier(0.22, 1, 0.36, 1); }
.sm-pop { animation: sm-fade 200ms cubic-bezier(0.22, 1, 0.36, 1); }
@keyframes sm-settle { from { opacity: 0; transform: translateY(4px) scale(0.98); } }
@keyframes sm-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes sm-fade { from { opacity: 0; } }
@keyframes sm-comet {
  from { stroke-dashoffset: calc(var(--sm-k) * 1px); }
  to { stroke-dashoffset: calc((var(--sm-k) - var(--sm-len) - 56) * 1px); }
}
@keyframes sm-roll { from { transform: translateY(60%); opacity: 0; } }
/* Two tiles of two and a half cards wide each */
@keyframes sm-sheen { from { transform: translateX(-30%); } to { transform: translateX(15%); } }
@keyframes sm-pulse { 50% { opacity: 0.35; } }
@keyframes sm-ask { 50% { box-shadow: 0 0 0 1.15px var(--sm-ask-ring), 0 0 0 4px rgb(255 170 60 / 0.08); } }
@media (prefers-reduced-motion: reduce) {
  .sm *, .sm *::before, .sm *::after { animation: none !important; transition: none !important; }
  .sm-state, .sm-chip { opacity: 1; }
  .sm-comet { display: none; }
}
</style>

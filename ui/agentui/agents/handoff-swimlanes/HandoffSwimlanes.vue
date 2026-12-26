<script lang="ts">
const BOX_H = 40
const BOX_W = 95
const GATE = 26
const EVENT = 18
const GAP = 29
// A start circle carries no dot, so it sits a little closer
const EVENT_GAP = 26.5
// The end circle keeps at least this much room after the last column
const END_GAP = 58.5
// Columns get this much room on average before the diagram may shrink
const MIN_COL = 94
const LEAD = 8
const END_PAD = 6
const R = 4
// Length of one rounded corner (a quadratic curve with legs of R)
const CORNER = R * 1.6232

type EdgeState = 'next' | 'live' | 'done'

/** Width of a gate's label pill, measured once the font is known */
function pillWidth(text: string, measure?: (t: string) => number) {
  const w = measure ? measure(text) : text.length * 5.9
  return Math.min(120, w + 12)
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import AgentMark from './AgentMark.vue'
import { place, STATUS_LABEL } from './handoff-swimlanes'
import type { Placed, SwimLane, SwimTask } from './handoff-swimlanes'

const props = withDefaults(defineProps<{
  /** One row per participant, top to bottom */
  lanes: SwimLane[]
  /** Everything that happens, placed in the lane named by `lane` */
  tasks: SwimTask[]
  /** The heading and the section's accessible name */
  title?: string
  /** Height of a lane in px, 48 at least */
  laneHeight?: number
  /** Room in px the diagram may fill in height before it scales down – it scrolls sideways instead */
  fitHeight?: number
  /** Shows Approve and Reject in the card of a waiting gate */
  onApprove?: (task: SwimTask) => void
  onReject?: (task: SwimTask) => void
  /** Just the lanes: no heading row, card or padding, on the colour of `--hs-surface` */
  bare?: boolean
}>(), { title: 'Handoffs', laneHeight: 60 })

const emit = defineEmits<{
  /** A box's card opened or closed */
  select: [task: SwimTask | null]
}>()

const uid = useId()
const LH = computed(() => Math.max(48, props.laneHeight))
const placed = computed(() => place(props.lanes, props.tasks))
const byId = computed(() => new Map(placed.value.map(p => [p.task.id, p])))
const laneColor = (i: number) => {
  const l = props.lanes[i]
  if (!l) return 'currentColor'
  if (l.color) return l.color
  if (l.kind === 'person') return 'var(--ui-hs-person)'
  if (l.kind === 'tool') return 'var(--ui-hs-tool)'
  const agents = props.lanes.slice(0, i).filter(x => (x.kind ?? 'agent') === 'agent').length
  return `var(--ui-hs-c${agents % 8})`
}

// Width: measured once mounted; 768 is the demo's
const root = ref<HTMLElement>()
const width = ref(804)
let ro: ResizeObserver | undefined
const measure = ref<(t: string) => number>()

const narrow = computed(() => width.value < 520)
const laneW = computed(() => (narrow.value ? 44 : 112))
const cols = computed(() => Math.max(1, ...placed.value.map(p => p.col + 1)))

function nodeW(p: Placed) {
  return p.kind === 'task' ? BOX_W : p.kind === 'gate' ? GATE : EVENT
}
const half = (v: number) => Math.ceil(v * 2) / 2

const layout = computed(() => {
  const inner = width.value - (props.bare ? 0 : 36)
  const C = cols.value
  const inCol = (c: number) => placed.value.filter(p => p.col === c)
  const ws = Array.from({ length: C }, (_, c) => Math.max(EVENT, ...inCol(c).map(nodeW)))
  // How far a gate's label pill reaches past its column on each side
  const reach = (c: number) => Math.max(0, ...inCol(c).filter(p => p.kind === 'gate').map(p => half((pillWidth(p.task.title, measure.value) - GATE) / 2) - (ws[c]! - GATE) / 2))
  const lefts: number[] = [laneW.value + LEAD]
  for (let c = 1; c < C; c++) {
    const events = inCol(c - 1).every(p => p.kind === 'start' || p.kind === 'end')
    const gap = Math.max(events ? EVENT_GAP : GAP, reach(c - 1), reach(c))
    lefts.push(lefts[c - 1]! + ws[c - 1]! + gap)
  }
  const last = inCol(C - 1)
  const endOnly = C > 1 && last.length > 0 && last.every(p => p.kind === 'end')
  if (endOnly) lefts[C - 1] = Math.max(lefts[C - 1]!, lefts[C - 2]! + ws[C - 2]! + END_GAP)
  const content = lefts[C - 1]! + ws[C - 1]! + END_PAD
  const natural = Math.max(content, laneW.value + LEAD + C * MIN_COL, inner)
  // The end circle sits at the far right
  if (endOnly) lefts[C - 1] = natural - END_PAD - ws[C - 1]!
  const height = props.lanes.length * LH.value
  let zoom = Math.min(1, inner / natural)
  let scroll = false
  if (zoom < 1 && props.fitHeight) {
    const grow = Math.min(1, props.fitHeight / height)
    if (grow > zoom) {
      zoom = grow
      scroll = true
    }
  }
  return { lefts, ws, natural, height, zoom, scroll }
})

const nodes = computed(() => placed.value.map((p) => {
  const L = layout.value
  const w = nodeW(p)
  const left = L.lefts[p.col]! + (L.ws[p.col]! - w) / 2
  const cy = p.lane * LH.value + LH.value / 2
  return { ...p, w, left, right: left + w, cy, color: laneColor(p.lane) }
}).sort((a, b) => a.col - b.col || a.lane - b.lane))

const nodeById = computed(() => new Map(nodes.value.map(n => [n.task.id, n])))

function edgeState(target: Placed): EdgeState {
  if (target.status === 'queued' || target.status === 'skipped') return 'next'
  if (target.status === 'active' || target.status === 'waiting') return 'live'
  return 'done'
}

// The channel a handoff turns down in: 25px before the target, or halfway in a wide gap
const channel = (right: number, left: number) => Math.max(right + 5, Math.min(left - 25, (right + left - 1) / 2))

const edges = computed(() => {
  const L = layout.value
  const out: { key: string, d: string, tx: number, ty: number, len: number, state: EdgeState, color: string, col: number, source: string }[] = []
  for (const t of nodes.value) {
    const far = t.after.filter(a => (nodeById.value.get(a)?.col ?? 0) < t.col - 1)
    t.after.forEach((a) => {
      const s = nodeById.value.get(a)
      if (!s) return
      const sx = s.right
      const sy = s.cy
      const tx = t.left
      const ty = t.cy
      const end = tx - 7
      let d: string
      let len: number
      if (Math.abs(sy - ty) < 0.5) {
        d = `M${sx} ${sy}H${end}`
        len = end - sx
      }
      else {
        const k = far.indexOf(a)
        const prev = t.col - 1
        let vx = k < 0 ? channel(sx, tx) : channel(L.lefts[prev]! + L.ws[prev]!, tx) - 15.125 * (k + 1)
        vx = Math.max(sx + 5, Math.min(end - R, vx))
        const dy = ty > sy ? 1 : -1
        const r = Math.min(R, Math.abs(ty - sy) / 2)
        d = `M${sx} ${sy}H${vx - r}Q${vx} ${sy} ${vx} ${sy + dy * r}V${ty - dy * r}Q${vx} ${ty} ${vx + r} ${ty}H${end}`
        len = vx - r - sx + Math.abs(ty - sy) - 2 * r + end - vx - r + 2 * r * (CORNER / R)
      }
      out.push({
        key: `${a}>${t.task.id}`,
        d,
        tx,
        ty,
        len,
        state: edgeState(t),
        color: t.kind === 'gate' ? 'var(--ui-hs-amber)' : t.color,
        col: s.col,
        source: a,
      })
    })
  }
  return out
})

// A light runs along each live handoff, 6ms per px within 0.7–1.6s; the ones after the first start a beat later
const comets = computed(() => {
  let i = 0
  return new Map(edges.value.filter(e => e.state === 'live').map(e => [e.key, {
    dur: `${Math.round(Math.min(1600, Math.max(700, 6 * e.len)))}ms`,
    delay: `${300 * i++}ms`,
  }]))
})

// A dot on each box that hands over, in the color of its first handoff
const dots = computed(() => {
  const seenIds = new Set<string>()
  return edges.value.filter((e) => {
    const s = nodeById.value.get(e.source)
    if (!s || s.kind !== 'task' || seenIds.has(e.source)) return false
    seenIds.add(e.source)
    return true
  }).map((e) => {
    const s = nodeById.value.get(e.source)!
    return { key: e.source, x: s.right, y: s.cy, state: e.state, color: e.color, col: s.col }
  })
})

// Run state
const counted = computed(() => placed.value.filter(p => p.kind === 'task' || p.kind === 'gate'))
const doneCount = computed(() => counted.value.filter(p => p.status === 'done' || p.status === 'skipped').length)
const handedOn = (p: Placed) => placed.value.some(x => x.after.includes(p.task.id) && x.status !== 'queued' && x.status !== 'skipped')
const runState = computed<'running' | 'waiting' | 'done' | 'failed' | 'idle'>(() => {
  const all = placed.value
  if (!all.length) return 'idle'
  if (all.some(p => p.status === 'failed' && !handedOn(p))) return 'failed'
  if (all.some(p => p.status === 'waiting')) return 'waiting'
  const end = all.find(p => p.kind === 'end')
  if ((end && end.status === 'done') || all.every(p => p.status === 'done' || p.status === 'skipped')) return 'done'
  if (all.some(p => p.status !== 'queued')) return 'running'
  return 'idle'
})
const runLabel = computed(() => ({ running: 'Running', waiting: 'Waiting for you', done: 'Done', failed: 'Failed', idle: 'Queued' })[runState.value])

const laneTasks = (i: number) => placed.value.filter(p => p.lane === i).length

// Cards
const openId = ref<string | null>(null)
const openLane = ref<number | null>(null)
const cardEl = ref<HTMLElement>()
const cardPos = ref({ left: 0, top: 0 })
let opener: HTMLElement | null = null

function position(el: HTMLElement) {
  nextTick(() => {
    const card = cardEl.value
    if (!root.value || !card) return
    const r = el.getBoundingClientRect()
    const c = root.value.getBoundingClientRect()
    const w = card.offsetWidth
    const h = card.offsetHeight
    const below = r.bottom + h + 12 < window.innerHeight
    cardPos.value = {
      left: Math.max(8, Math.min(c.width - w - 8, r.left - c.left + r.width / 2 - w / 2)),
      top: below ? r.bottom - c.top + 6 : r.top - c.top - h - 6,
    }
  })
}

function openTask(id: string, e: Event) {
  if (openId.value === id) return close()
  opener = e.currentTarget as HTMLElement
  openLane.value = null
  openId.value = id
  emit('select', byId.value.get(id)!.task)
  position(opener)
  if ((e as PointerEvent).detail === 0) nextTick(() => (cardEl.value?.querySelector<HTMLElement>('[data-autofocus]') ?? cardEl.value)?.focus())
}
function openLaneCard(i: number, e: Event) {
  if (openLane.value === i) return close()
  if (openId.value) emit('select', null)
  opener = e.currentTarget as HTMLElement
  openId.value = null
  openLane.value = i
  position(opener)
  if ((e as PointerEvent).detail === 0) nextTick(() => cardEl.value?.focus())
}
function close(refocus = true) {
  if (openId.value) emit('select', null)
  openId.value = null
  openLane.value = null
  if (refocus) opener?.focus()
}
const openTaskP = computed(() => (openId.value ? byId.value.get(openId.value) ?? null : null))
const from = computed(() => openTaskP.value?.after.map(a => byId.value.get(a)!).filter(Boolean) ?? [])
const to = computed(() => (openTaskP.value ? placed.value.filter(p => p.after.includes(openTaskP.value!.task.id)) : []))
const nameOf = (p: Placed) => `${p.task.title} (${props.lanes[p.lane]?.name})`

function approve(ok: boolean) {
  const t = openTaskP.value?.task
  if (!t) return
  if (ok) props.onApprove?.(t)
  else props.onReject?.(t)
  close()
}

function aria(n: Placed) {
  const lane = props.lanes[n.lane]?.name ?? ''
  const prefix = n.kind === 'start' ? 'Start – ' : n.kind === 'end' ? 'End – ' : ''
  return `${prefix}${n.task.title} – ${lane}, ${STATUS_LABEL[n.status]}`
}

function onDoc(e: PointerEvent) {
  if (!openId.value && openLane.value === null) return
  const t = e.target as Node
  if (cardEl.value?.contains(t) || opener?.contains(t)) return
  close(false)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && (openId.value || openLane.value !== null)) {
    e.stopPropagation()
    close()
  }
}

// Lines draw in once, column by column
const seen = ref(false)
onMounted(() => {
  if (root.value) {
    width.value = root.value.clientWidth || width.value
    ro = new ResizeObserver(() => {
      if (root.value?.clientWidth) width.value = root.value.clientWidth
    })
    ro.observe(root.value)
    const ctx = document.createElement('canvas').getContext('2d')
    if (ctx) {
      ctx.font = `500 11px ${getComputedStyle(root.value).fontFamily}`
      measure.value = t => ctx.measureText(t).width - 0.15 * t.length
    }
  }
  document.addEventListener('pointerdown', onDoc)
  document.addEventListener('keydown', onKey)
  requestAnimationFrame(() => (seen.value = true))
})
onBeforeUnmount(() => {
  ro?.disconnect()
  document.removeEventListener('pointerdown', onDoc)
  document.removeEventListener('keydown', onKey)
})
watch(() => props.tasks, () => {
  if (openId.value && !byId.value.has(openId.value)) close(false)
})
</script>


<template>
  <section
    ref="root"
    class="hs @container relative min-w-0 text-[13px] leading-5 tracking-[-0.15px] text-muted"
    :class="!bare && 'rounded-[14px] px-[18px] pt-4 pb-3.5'"
    :aria-label="title"
    :data-bare="bare || undefined"
  >
    <div v-if="!bare" class="flex h-5 items-center gap-3">
      <b class="min-w-0 flex-1 truncate font-medium text-highlighted">{{ title }}</b>
      <span class="flex shrink-0 items-center gap-2.5">
        <span v-if="counted.length" class="text-xs leading-4 text-dimmed tabular-nums">{{ doneCount }} of {{ counted.length }}</span>
        <span class="hs-run flex h-5 items-center gap-[5px] rounded-[5px] px-[7px] text-xs leading-4 font-medium" :data-state="runState" role="status">
          <span v-if="runState === 'running'" class="hs-run-dot size-1.5 rounded-full" aria-hidden="true" />
          {{ runLabel }}
        </span>
      </span>
    </div>

    <div
      class="hs-scroll relative"
      :class="[!bare && 'mt-3 -mx-[18px] px-[18px]', layout.scroll ? 'overflow-x-auto' : 'overflow-hidden']"
      :style="{ height: `${layout.height * layout.zoom}px` }"
    >
      <div
        class="relative"
        :style="{ 'width': `${layout.natural}px`, 'height': `${layout.height}px`, 'zoom': layout.zoom < 1 ? layout.zoom : undefined, '--hs-z': layout.zoom }"
      >
        <!-- Lanes, stacked; their names stay put while the diagram scrolls -->
        <div
          v-for="(l, i) in lanes"
          :key="l.id"
          class="hs-lane relative"
          :style="{ height: `${LH}px` }"
        >
          <button
            type="button"
            class="hs-name hs-focus sticky left-0 z-[4] flex h-full items-center gap-2 rounded-md pr-2 pl-0.5 text-left"
            :style="{ width: `${laneW}px` }"
            :aria-label="`${l.name}${l.role ? `, ${l.role}` : ''} – ${laneTasks(i)} ${laneTasks(i) === 1 ? 'task' : 'tasks'}`"
            :aria-expanded="openLane === i"
            @click="openLaneCard(i, $event)"
          >
            <span v-if="l.kind === 'tool' && l.logo" class="flex size-4 shrink-0 items-center justify-center">
              <UIcon :name="l.logo" class="size-[11.5px] text-highlighted" />
            </span>
            <AgentMark v-else :id="l.id" :color="laneColor(i)" :full="l.kind === 'person'" :pattern="l.mark" :working="nodes.some(n => n.lane === i && n.status === 'active')" />
            <span v-if="!narrow" class="flex min-w-0 flex-col">
              <span class="truncate font-medium text-default" dir="auto">{{ l.name }}</span>
              <span v-if="l.role" class="truncate text-xs leading-4 text-dimmed" dir="auto">{{ l.role }}</span>
            </span>
          </button>
          <span v-if="!laneTasks(i)" class="absolute top-1/2 -translate-y-1/2 text-xs text-dimmed" :style="{ left: `${laneW + LEAD}px` }">Nothing to hand over yet</span>
        </div>
        <span v-if="!lanes.length" class="block py-4 text-xs text-dimmed">Nothing to hand over yet</span>

        <svg class="hs-edges pointer-events-none absolute top-0 left-0 z-[1] overflow-visible" :width="layout.natural" :height="layout.height" aria-hidden="true">
          <g
            v-for="e in edges"
            :key="e.key"
            class="hs-edge"
            :data-state="e.state"
            :style="{ '--hs-ec': e.color }"
          >
            <path class="hs-path" :d="e.d" pathLength="1" :style="{ animationDelay: `${e.col * 70 + 120}ms` }" />
            <g v-if="e.state === 'live'" class="hs-comet" :style="{ '--hs-cd': comets.get(e.key)?.dur, '--hs-cl': comets.get(e.key)?.delay }">
              <path
                v-for="k in 8"
                :key="k"
                :d="e.d"
                :style="{ 'strokeDasharray': `${7 * k} ${e.len + 112}`, '--hs-a': `${7 * k}px`, '--hs-b': `${7 * k - e.len - 56}px` }"
              />
            </g>
          </g>
          <g v-for="e in edges" :key="`h${e.key}`" class="hs-edge hs-heads" :data-state="e.state" :data-seen="seen || undefined" :style="{ '--hs-ec': e.color, '--hs-hd': `${e.col * 70 + 520}ms` }">
            <path class="hs-knock" :d="`M${e.tx - 8} ${e.ty - 4}L${e.tx - 1} ${e.ty}L${e.tx - 8} ${e.ty + 4}Z`" />
            <path class="hs-head" :d="`M${e.tx - 8} ${e.ty - 4}L${e.tx - 1} ${e.ty}L${e.tx - 8} ${e.ty + 4}Z`" />
          </g>
        </svg>

        <svg class="pointer-events-none absolute top-0 left-0 z-[3] overflow-visible" :width="layout.natural" :height="layout.height" aria-hidden="true">
          <circle
            v-for="d in dots"
            :key="`d${d.key}`"
            class="hs-dot"
            :data-state="d.state"
            :data-seen="seen || undefined"
            :style="{ '--hs-ec': d.color, 'animationDelay': `${d.col * 70 + 80}ms` }"
            :cx="d.x"
            :cy="d.y"
            r="3.25"
          />
        </svg>

        <!-- Boxes, diamonds and circles, column by column -->
        <template v-for="n in nodes" :key="n.task.id">
          <button
            v-if="n.kind === 'task'"
            type="button"
            class="hs-box hs-focus absolute z-[2] flex items-center rounded-lg px-2.5 text-left text-xs leading-[15px]"
            :data-status="n.status"
            :data-seen="seen || undefined"
            :style="{ 'left': `${n.left}px`, 'top': `${n.cy}px`, 'transform': 'translateY(-50%)', 'width': `${n.w}px`, 'height': `${BOX_H}px`, '--hs-c': n.color, 'animationDelay': `${n.col * 70 + 80}ms` }"
            :aria-label="aria(n)"
            :aria-expanded="openId === n.task.id"
            @click="openTask(n.task.id, $event)"
          >
            <span class="hs-title min-w-0" dir="auto">
              <template v-if="n.status === 'active'">
                <span v-if="lanes[n.lane]?.kind === 'tool' && lanes[n.lane]?.logo" class="hs-glyph place-items-center text-highlighted"><UIcon :name="lanes[n.lane]!.logo!" class="size-[10px]" /></span>
                <AgentMark v-else :id="lanes[n.lane]!.id" :color="n.color" :size="12" :cell="2.5" :gap="1" working class="hs-glyph" />
              </template>
              <span v-else-if="n.status !== 'queued' && n.status !== 'skipped'" class="hs-glyph hs-ico place-items-center">
                <UIcon :name="n.status === 'done' ? 'i-lucide-check' : n.status === 'failed' ? 'i-lucide-x' : 'i-lucide-clock'" class="size-[10.5px]" />
              </span>
              <span>{{ n.task.title }}</span>
            </span>
          </button>
          <button
            v-else-if="n.kind === 'gate'"
            type="button"
            class="hs-gate hs-focus absolute z-[2] rounded"
            :data-status="n.status"
            :data-seen="seen || undefined"
            :style="{ left: `${n.left}px`, top: `${n.cy}px`, transform: 'translateY(-50%)', width: `${GATE}px`, height: `${GATE}px`, animationDelay: `${n.col * 70 + 80}ms` }"
            :aria-label="aria(n)"
            :aria-expanded="openId === n.task.id"
            @click="openTask(n.task.id, $event)"
          >
            <span class="hs-diamond absolute inset-0 grid place-items-center">
              <UIcon v-if="n.status === 'waiting'" name="i-lucide-clock" class="hs-gate-ico relative size-[10.5px]" />
              <UIcon v-else-if="n.status === 'done'" name="i-lucide-check" class="hs-gate-ico relative size-[10.5px]" />
              <UIcon v-else-if="n.status === 'failed'" name="i-lucide-x" class="hs-gate-ico relative size-3" />
            </span>
            <span class="hs-pill absolute top-[30px] left-1/2 max-w-[120px] -translate-x-1/2 truncate rounded-[5px] px-1.5 py-px text-[11px] leading-4 font-medium whitespace-nowrap" dir="auto">{{ n.task.title }}</span>
          </button>
          <button
            v-else
            type="button"
            class="hs-circle hs-focus absolute z-[2] rounded-full"
            :data-kind="n.kind"
            :data-status="n.status"
            :data-seen="seen || undefined"
            :style="{ left: `${n.left}px`, top: `${n.cy}px`, transform: 'translateY(-50%)', width: `${EVENT}px`, height: `${EVENT}px`, animationDelay: `${n.col * 70 + 80}ms` }"
            :aria-label="aria(n)"
            :aria-expanded="openId === n.task.id"
            @click="openTask(n.task.id, $event)"
          />
        </template>
      </div>
    </div>

    <div
      v-if="openTaskP || openLane !== null"
      ref="cardEl"
      role="dialog"
      tabindex="-1"
      :aria-labelledby="`${uid}-card`"
      class="hs-card absolute z-10 w-[260px] rounded-[10px] p-3 outline-none"
      :style="{ left: `${cardPos.left}px`, top: `${cardPos.top}px` }"
    >
      <template v-if="openTaskP">
        <div class="flex items-start gap-2">
          <span :id="`${uid}-card`" class="min-w-0 flex-1 font-medium text-highlighted" dir="auto">{{ openTaskP.task.title }}</span>
          <span class="hs-tag shrink-0 rounded-[5px] px-1.5 text-[11px] leading-[18px] font-medium" :data-status="openTaskP.status">{{ STATUS_LABEL[openTaskP.status] }}</span>
        </div>
        <p class="m-0 text-xs leading-4 text-dimmed">{{ lanes[openTaskP.lane]?.name }}<template v-if="openTaskP.task.duration"> · {{ openTaskP.task.duration }}</template></p>
        <p v-if="openTaskP.task.detail" class="m-0 mt-2 text-xs leading-[18px]" dir="auto">{{ openTaskP.task.detail }}</p>
        <dl class="m-0 mt-2 grid grid-cols-[auto_1fr] gap-x-2 text-xs leading-[18px]">
          <template v-if="from.length"><dt class="text-dimmed">From</dt><dd class="m-0 truncate text-default">{{ from.map(nameOf).join(', ') }}</dd></template>
          <template v-if="to.length"><dt class="text-dimmed">To</dt><dd class="m-0 truncate text-default">{{ to.map(nameOf).join(', ') }}</dd></template>
        </dl>
        <div v-if="openTaskP.kind === 'gate' && openTaskP.status === 'waiting' && (onApprove || onReject)" class="mt-3 flex justify-end gap-1.5">
          <button v-if="onReject" type="button" class="hs-btn hs-focus h-7 rounded-md px-2.5 text-xs font-medium text-highlighted" @click="approve(false)">Reject</button>
          <button v-if="onApprove" type="button" data-autofocus class="hs-primary hs-focus h-7 rounded-md px-2.5 text-xs font-medium" @click="approve(true)">Approve</button>
        </div>
      </template>
      <template v-else-if="openLane !== null && lanes[openLane]">
        <span :id="`${uid}-card`" class="block font-medium text-highlighted" dir="auto">{{ lanes[openLane]!.name }}</span>
        <p class="m-0 text-xs leading-4 text-dimmed">{{ [lanes[openLane]!.role, lanes[openLane]!.kind ?? 'agent'].filter(Boolean).join(' · ') }}</p>
        <p v-if="lanes[openLane]!.description" class="m-0 mt-2 text-xs leading-[18px]" dir="auto">{{ lanes[openLane]!.description }}</p>
        <p class="m-0 mt-2 text-xs leading-[18px]">{{ laneTasks(openLane) }} {{ laneTasks(openLane) === 1 ? 'task' : 'tasks' }}</p>
      </template>
    </div>
  </section>
</template>

<style>
.hs {
  --ui-hs-c0: rgb(0 96 226 / 0.78);
  --ui-hs-c1: rgb(166 81 240 / 0.85);
  --ui-hs-c2: rgb(20 179 240 / 0.85);
  --ui-hs-c3: rgb(95 200 138 / 0.9);
  --ui-hs-c4: rgb(242 138 46 / 0.85);
  --ui-hs-c5: rgb(238 62 158 / 0.85);
  --ui-hs-c6: rgb(232 176 0 / 0.85);
  --ui-hs-c7: rgb(142 142 147 / 0.85);
  --ui-hs-person: rgb(0 0 0 / 0.88);
  --ui-hs-tool: rgb(0 0 0 / 0.45);
  --ui-hs-amber: rgb(232 162 0);
  --ui-hs-amber-ink: rgb(178 94 0);
  --ui-hs-amber-bg: rgb(255 156 0 / 0.16);
  --ui-hs-red: #e5484d;
  --ui-hs-blue-ink: rgb(0 109 203 / 0.95);
  --ui-hs-blue-bg: rgb(0 96 226 / 0.08);
  --ui-hs-green-ink: rgb(0 125 46 / 0.88);
  --ui-hs-green-bg: rgb(0 164 51 / 0.1);
  --ui-text-highlighted: #000;
  --ui-text: rgb(0 0 0 / 0.88);
  --ui-text-muted: rgb(0 0 0 / 0.61);
  --ui-text-dimmed: rgb(0 0 0 / 0.45);
  --ui-bg: #fff;
  --hs-box: #fff;
  --hs-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --hs-ink: rgb(0 0 0 / 0.3);
  --hs-faint: rgb(0 0 0 / 0.16);
  --hs-line: rgb(0 0 0 / 0.06);
  --hs-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  background: var(--ui-bg);
  box-shadow: var(--hs-ring);
}
.dark .hs {
  --ui-hs-c0: rgb(77 141 255 / 0.85);
  --ui-hs-person: rgb(255 255 255 / 0.9);
  --ui-hs-tool: rgb(255 255 255 / 0.5);
  --ui-hs-amber: rgb(230 194 77);
  --ui-hs-amber-ink: rgb(255 179 92);
  --ui-hs-amber-bg: rgb(255 170 60 / 0.16);
  --ui-hs-red: #ff6a5f;
  --ui-hs-blue-ink: rgb(127 176 255);
  --ui-hs-blue-bg: rgb(77 141 255 / 0.14);
  --ui-hs-green-ink: rgb(111 211 152);
  --ui-hs-green-bg: rgb(70 200 120 / 0.14);
  --ui-text-highlighted: #fff;
  --ui-text: rgb(255 255 255 / 0.9);
  --ui-text-muted: rgb(255 255 255 / 0.62);
  --ui-text-dimmed: rgb(255 255 255 / 0.46);
  --ui-bg: #1c1c1e;
  --hs-box: #2c2c2f;
  --hs-ring: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --hs-ink: rgb(255 255 255 / 0.32);
  --hs-faint: rgb(255 255 255 / 0.16);
  --hs-line: rgb(255 255 255 / 0.08);
  -webkit-font-smoothing: antialiased;
}
.hs-focus:focus { outline: none; }
.hs-focus:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.hs-scroll { scrollbar-width: thin; }
/* A whole pixel on screen, whatever the zoom */
.hs-lane { border-top: calc(1px / var(--hs-z, 1)) solid var(--hs-line); }
.hs[data-bare] { --ui-bg: var(--hs-surface, #fff); background: transparent; box-shadow: none; }
.dark .hs[data-bare] { --ui-bg: var(--hs-surface, #1c1c1e); }
.hs[data-bare] .hs-lane:first-child { border-top-color: transparent; }
.hs-name { background: linear-gradient(to right, var(--ui-bg) 88%, transparent); }

.hs-run { background: rgb(0 0 0 / 0.04); color: var(--ui-text-muted); }
.hs-run[data-state="running"] { background: var(--ui-hs-blue-bg); color: var(--ui-hs-blue-ink); }
.hs-run[data-state="waiting"] { background: var(--ui-hs-amber-bg); color: var(--ui-hs-amber-ink); }
.hs-run[data-state="done"] { background: var(--ui-hs-green-bg); color: var(--ui-hs-green-ink); }
.hs-run[data-state="failed"] { background: color-mix(in srgb, var(--ui-hs-red) 12%, transparent); color: var(--ui-hs-red); }
.hs-run-dot { background: currentColor; animation: hs-breathe 1.6s ease-in-out infinite; }

/* Handoffs */
/* Its own layer: under zoom, Chrome otherwise misses repaints when a line finishes drawing */
.hs-edges { will-change: transform; }
.hs-edge { color: var(--hs-faint); transition: color 300ms ease; }
.hs-edge[data-state="done"] { color: var(--hs-ink); }
.hs-edge[data-state="live"] { color: color-mix(in oklab, var(--hs-ec) 70%, transparent); }
.hs-path { fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
/* Dashes scale with the line: the path is one unit long */
.hs-edge[data-state="next"] .hs-path { stroke-dasharray: 0.012 0.018; }
.hs-edge:not([data-state="next"]) .hs-path { stroke-dasharray: 1; animation: hs-draw 520ms var(--hs-ease) backwards; }
.hs-head { fill: currentColor; }
.hs-knock { fill: var(--ui-bg); stroke: var(--ui-bg); stroke-width: 3; stroke-linejoin: round; }
.hs-heads[data-seen] path { animation: hs-fade 240ms ease var(--hs-hd) backwards; }
/* A short light with a fading tail: eight stacked dashes that end at the same point */
.hs-comet path {
  fill: none;
  stroke: var(--hs-ec);
  stroke-width: 1.5;
  stroke-opacity: 0.24;
  stroke-dashoffset: var(--hs-a);
  filter: drop-shadow(0 0 1.5px color-mix(in srgb, var(--hs-ec) 35%, transparent));
  animation: hs-comet var(--hs-cd) cubic-bezier(0.45, 0, 0.3, 1) var(--hs-cl) infinite backwards;
}
.hs-dot { fill: var(--hs-box); stroke-width: 1.5; stroke: var(--hs-faint); transition: stroke 300ms ease; }
.hs-dot[data-state="done"] { stroke: var(--hs-ink); }
.hs-dot[data-state="live"] { stroke: color-mix(in oklab, var(--hs-ec) 70%, transparent); }
.hs-dot[data-seen] { animation: hs-fade 240ms ease backwards; }

/* Boxes */
.hs-box {
  background: var(--hs-box);
  box-shadow: var(--hs-ring);
  color: var(--ui-text-dimmed);
  overflow: hidden;
  transition: box-shadow 200ms, background-color 300ms, color 300ms;
}
.hs-title {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.hs-glyph { display: inline-grid; width: 12px; height: 12px; margin: 1.5px 5px 0 0; vertical-align: top; }
.hs-box[data-seen] { animation: hs-in 360ms var(--hs-ease) backwards; }
.hs-box[data-status="done"] {
  color: var(--ui-text-muted);
  background:
    radial-gradient(90% 130% at 0% 0%, color-mix(in srgb, var(--hs-c) 13%, transparent), transparent 70%),
    radial-gradient(70% 120% at 100% 100%, color-mix(in srgb, var(--hs-c) 7.8%, transparent), transparent 70%),
    var(--hs-box);
}
.hs-box[data-status="active"] {
  color: var(--ui-text-highlighted);
  background:
    radial-gradient(90% 130% at 0% 0%, color-mix(in srgb, var(--hs-c) 18%, transparent), transparent 70%),
    radial-gradient(70% 120% at 100% 100%, color-mix(in srgb, var(--hs-c) 10.8%, transparent), transparent 70%),
    var(--hs-box);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--hs-c) 55%, transparent), 0 2px 8px -2px color-mix(in srgb, var(--hs-c) 35%, transparent);
}
.hs-box[data-status="active"]::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(100deg, transparent 30%, color-mix(in srgb, var(--hs-c) 14%, transparent) 50%, transparent 70%) no-repeat;
  background-size: 250% 100%;
  animation: hs-sheen 1.8s ease-in-out infinite;
  pointer-events: none;
}
.hs-box[data-status="waiting"] { color: var(--ui-text); box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-hs-amber) 55%, transparent); }
.hs-box[data-status="failed"] {
  color: var(--ui-text);
  background: radial-gradient(90% 130% at 0% 0%, color-mix(in srgb, var(--ui-hs-red) 12%, transparent), transparent 70%), var(--hs-box);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-hs-red) 50%, transparent);
}
.hs-box[data-status="skipped"] { color: var(--hs-ink); box-shadow: none; outline: 1px dashed var(--hs-faint); outline-offset: -1px; }
.hs-box[data-status="done"] .hs-ico { color: var(--hs-c); }
.hs-box[data-status="failed"] .hs-ico { color: var(--ui-hs-red); }
.hs-box[data-status="waiting"] .hs-ico { color: var(--ui-hs-amber-ink); }

/* Approval diamonds */
.hs-diamond::before {
  content: "";
  position: absolute;
  inset: 4px;
  border-radius: 3px;
  transform: rotate(45deg);
  background: var(--hs-box);
  box-shadow: var(--hs-ring);
  transition: background-color 300ms, box-shadow 200ms;
}
.hs-gate[data-status="waiting"] .hs-diamond::before {
  background: linear-gradient(var(--ui-hs-amber-bg), var(--ui-hs-amber-bg)), var(--hs-box);
  animation: hs-ask 2s ease-in-out infinite;
}
.hs-gate[data-status="failed"] .hs-diamond::before { box-shadow: 0 0 0 1px var(--ui-hs-red); }
.hs-gate-ico { color: var(--ui-text); }
.hs-gate[data-status="waiting"] .hs-gate-ico { color: var(--ui-hs-amber-ink); }
.hs-gate[data-status="failed"] .hs-gate-ico { color: var(--ui-hs-red); }
.hs-gate[data-seen], .hs-circle[data-seen] { animation: hs-in 360ms var(--hs-ease) backwards; }
.hs-pill { background: var(--hs-box); box-shadow: var(--hs-ring); color: var(--ui-text-dimmed); }
.hs-gate[data-status="waiting"] .hs-pill { background: linear-gradient(var(--ui-hs-amber-bg), var(--ui-hs-amber-bg)), var(--hs-box); box-shadow: none; color: var(--ui-hs-amber-ink); }
.hs-gate[data-status="done"] .hs-pill { color: var(--ui-text-muted); }

.hs-circle { background: var(--hs-box); box-shadow: inset 0 0 0 1.5px var(--hs-ink); transition: box-shadow 300ms; }
.hs-circle[data-kind="end"] { box-shadow: inset 0 0 0 3px var(--hs-faint); }
.hs-circle[data-kind="end"][data-status="done"] { box-shadow: inset 0 0 0 3px var(--ui-text); }

/* Cards */
.hs-card {
  background: var(--ui-bg);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.18), 0 2px 6px rgb(0 0 0 / 0.05);
  color: var(--ui-text-muted);
  animation: hs-lift 180ms var(--hs-ease);
}
.dark .hs-card { background: #232326; box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6); }
.hs-tag { background: rgb(0 0 0 / 0.05); color: var(--ui-text-muted); }
.dark .hs-tag { background: rgb(255 255 255 / 0.07); }
.hs-tag[data-status="active"] { color: var(--ui-hs-blue-ink); }
.hs-tag[data-status="waiting"] { color: var(--ui-hs-amber-ink); background: var(--ui-hs-amber-bg); }
.hs-tag[data-status="done"] { color: var(--ui-hs-green-ink); }
.hs-tag[data-status="failed"] { color: var(--ui-hs-red); }
.hs-btn { background: var(--hs-box); box-shadow: var(--hs-ring); }
.hs-primary { background: rgb(0 0 0 / 0.88); color: #fcfcfc; }
.dark .hs-primary { background: rgb(255 255 255 / 0.9); color: #1c1c1e; }

@keyframes hs-fade { from { opacity: 0; } }
/* Nodes sit centred on their lane with translateY(-50%) inline */
@keyframes hs-in { from { opacity: 0; transform: translateY(-50%) scale(0.94); } to { opacity: 1; transform: translateY(-50%); } }
@keyframes hs-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes hs-comet { from { stroke-dashoffset: var(--hs-a); } to { stroke-dashoffset: var(--hs-b); } }
@keyframes hs-sheen { from { background-position: 150% 0; } to { background-position: -50% 0; } }
@keyframes hs-breathe { 50% { opacity: 0.35; } }
@keyframes hs-ask {
  0%, 100% { box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-hs-amber) 55%, transparent), 0 0 0 0 transparent; }
  50% { box-shadow: 0 0 0 4px transparent, 0 0 0 1px color-mix(in srgb, var(--ui-hs-amber) 55%, transparent); }
}
@keyframes hs-lift { from { opacity: 0; transform: translateY(4px); } }
@media (prefers-reduced-motion: reduce) {
  .hs-path, .hs-dot, .hs-heads path, .hs-box, .hs-gate, .hs-circle, .hs-box::after, .hs-diamond::before, .hs-run-dot, .hs-card { animation: none !important; }
  .hs-comet { display: none; }
}
</style>

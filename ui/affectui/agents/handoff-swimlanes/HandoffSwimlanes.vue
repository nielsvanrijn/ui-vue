<script lang="ts">
const BOX_H = 39
const BOX_W = 94
const BOX_MIN = 72
const GATE = 26
const CIRCLE = 18
const GAP_MIN = 24
const LEAD = 8
const R = 4

type EdgeState = 'queued' | 'live' | 'done'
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
  if (l.kind === 'person') return 'var(--ui-text-highlighted)'
  if (l.kind === 'tool') return 'var(--ui-hs-tool)'
  const agents = props.lanes.slice(0, i).filter(x => (x.kind ?? 'agent') === 'agent').length
  return `var(--ui-hs-c${agents % 8})`
}

// Width: measured once mounted; 804 is the demo's
const root = ref<HTMLElement>()
const width = ref(804)
let ro: ResizeObserver | undefined

const narrow = computed(() => width.value < 520)
const laneW = computed(() => (narrow.value ? 30 : 111))
const cols = computed(() => Math.max(1, ...placed.value.map(p => p.col + 1)))

function nodeW(p: Placed, box: number) {
  return p.kind === 'task' ? box : p.kind === 'gate' ? GATE : CIRCLE
}

const layout = computed(() => {
  const inner = width.value - 36
  const C = cols.value
  const colW = (box: number) => Array.from({ length: C }, (_, c) => Math.max(CIRCLE, ...placed.value.filter(p => p.col === c).map(p => nodeW(p, box))))
  const avail = inner - laneW.value - LEAD
  const fit = (box: number) => (avail - colW(box).reduce((s, w) => s + w, 0)) / Math.max(1, C - 1)
  let box = BOX_W
  let gap = fit(box)
  if (gap < GAP_MIN) {
    // Gaps narrow first, then the boxes
    const boxes = placed.value.length ? Math.max(1, colW(BOX_W).filter(w => w === BOX_W).length) : 1
    box = Math.max(BOX_MIN, BOX_W - ((GAP_MIN - gap) * Math.max(1, C - 1)) / boxes)
    gap = Math.max(GAP_MIN, fit(box))
  }
  const ws = colW(box)
  const natural = laneW.value + LEAD + ws.reduce((s, w) => s + w, 0) + gap * Math.max(0, C - 1)
  const lefts: number[] = []
  let x = laneW.value + LEAD
  for (let c = 0; c < C; c++) {
    lefts.push(x)
    x += ws[c]! + gap
  }
  const height = props.lanes.length * LH.value
  let scale = Math.min(1, inner / natural)
  let scroll = false
  if (scale < 1 && props.fitHeight) {
    const grow = Math.min(1, props.fitHeight / height)
    if (grow > scale) {
      scale = grow
      scroll = true
    }
  }
  return { box, gap, lefts, ws, natural: Math.max(inner, natural), height, scale, scroll, inner }
})

const nodes = computed(() => placed.value.map((p) => {
  const L = layout.value
  const w = nodeW(p, L.box)
  const left = L.lefts[p.col]! + (L.ws[p.col]! - w) / 2
  const cy = p.lane * LH.value + LH.value / 2
  return { ...p, w, left, right: left + w, cy, color: laneColor(p.lane) }
}).sort((a, b) => a.col - b.col || a.lane - b.lane))

const nodeById = computed(() => new Map(nodes.value.map(n => [n.task.id, n])))

function edgeState(target: Placed): EdgeState {
  if (target.status === 'queued' || target.status === 'skipped') return 'queued'
  if (target.status === 'active' || target.status === 'waiting') return 'live'
  return 'done'
}

const edges = computed(() => {
  const out: { key: string, d: string, tx: number, ty: number, state: EdgeState, color: string, dot: { x: number, y: number } | null, col: number }[] = []
  for (const t of nodes.value) {
    const far = t.after.filter(a => (nodeById.value.get(a)?.col ?? 0) < t.col - 1)
    t.after.forEach((a) => {
      const s = nodeById.value.get(a)
      if (!s) return
      const sx = s.right + (s.kind === 'task' ? 0 : 1)
      const sy = s.cy
      const tx = t.left - 1
      const ty = t.cy
      let d: string
      if (Math.abs(sy - ty) < 0.5) d = `M${sx} ${sy}H${tx - 6}`
      else {
        const k = far.indexOf(a)
        let vx = t.col - s.col === 1 ? s.right + 7 : t.left - 24 - 12 * Math.max(0, k)
        vx = Math.max(s.right + 6, Math.min(t.left - 10, vx))
        const dy = ty > sy ? 1 : -1
        const r = Math.min(R, Math.abs(ty - sy) / 2)
        d = `M${sx} ${sy}H${vx - r}Q${vx} ${sy} ${vx} ${sy + dy * r}V${ty - dy * r}Q${vx} ${ty} ${vx + r} ${ty}H${tx - 6}`
      }
      const state = edgeState(t)
      out.push({
        key: `${a}>${t.task.id}`,
        d,
        tx,
        ty,
        state,
        color: t.kind === 'gate' ? 'var(--ui-hs-amber)' : t.color,
        dot: s.kind === 'task' || s.kind === 'gate' ? { x: s.right, y: sy } : null,
        col: s.col,
      })
    })
  }
  return out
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
    class="hs @container relative min-w-0 rounded-[14px] bg-default px-[18px] pt-4 pb-3.5 text-[13px] leading-5 tracking-[-0.15px] text-muted"
    :aria-label="title"
  >
    <div class="flex h-5 items-center gap-2.5">
      <b class="min-w-0 flex-1 truncate font-medium text-highlighted">{{ title }}</b>
      <span v-if="counted.length" class="shrink-0 text-xs leading-4 text-dimmed tabular-nums">{{ doneCount }} of {{ counted.length }}</span>
      <span class="hs-run flex h-5 shrink-0 items-center gap-1.5 rounded-[5px] px-[7px] text-xs leading-4 font-medium" :data-state="runState" role="status">
        <span v-if="runState === 'running'" class="hs-run-dot size-1.5 rounded-full" aria-hidden="true" />
        {{ runLabel }}
      </span>
    </div>

    <div
      class="hs-scroll relative mt-3 -mr-[18px] pr-[18px]"
      :class="layout.scroll ? 'overflow-x-auto' : 'overflow-hidden'"
      :style="{ height: `${layout.height * layout.scale}px` }"
    >
      <div
        class="relative origin-top-left"
        :style="{ width: `${layout.scroll ? layout.natural : layout.inner}px`, height: `${layout.height}px`, transform: layout.scale < 1 ? `scale(${layout.scale})` : undefined }"
      >
        <!-- Lanes -->
        <div
          v-for="(l, i) in lanes"
          :key="l.id"
          class="hs-lane absolute inset-x-0"
          :style="{ top: `${i * LH}px`, height: `${LH}px` }"
        >
          <span v-if="!laneTasks(i)" class="absolute top-1/2 -translate-y-1/2 text-xs text-dimmed" :style="{ left: `${laneW + LEAD}px` }">Nothing to hand over yet</span>
        </div>
        <span v-if="!lanes.length" class="block py-4 text-xs text-dimmed">Nothing to hand over yet</span>

        <svg class="pointer-events-none absolute inset-0 overflow-visible" :width="layout.natural" :height="layout.height" aria-hidden="true">
          <g
            v-for="e in edges"
            :key="e.key"
            class="hs-edge"
            :data-state="e.state"
            :data-seen="seen || undefined"
            :style="{ '--hs-ec': e.color, 'animationDelay': `${e.col * 70 + 120}ms` }"
          >
            <path class="hs-path" :d="e.d" />
            <path class="hs-arrow" :d="`M${e.tx - 7} ${e.ty - 4}L${e.tx} ${e.ty}L${e.tx - 7} ${e.ty + 4}Z`" />
            <template v-if="e.state === 'live'">
              <path class="hs-light" :d="e.d" pathLength="1" style="--hs-l: 0.18; opacity: 0.25" />
              <path class="hs-light" :d="e.d" pathLength="1" style="--hs-l: 0.1; opacity: 0.55" />
              <path class="hs-light" :d="e.d" pathLength="1" style="--hs-l: 0.04" />
            </template>
          </g>
        </svg>

        <svg class="pointer-events-none absolute inset-0 z-[2] overflow-visible" :width="layout.natural" :height="layout.height" aria-hidden="true">
            <circle
            v-for="e in edges.filter(x => x.dot)"
            :key="`d${e.key}`"
            class="hs-dot"
            :data-state="e.state"
            :style="{ '--hs-ec': e.color }"
            :cx="e.dot!.x"
            :cy="e.dot!.y"
            r="3"
          />
        </svg>

        <!-- Lane names: sticky, so they stay put while the diagram scrolls -->
        <button
          v-for="(l, i) in lanes"
          :key="`n${l.id}`"
          type="button"
          class="hs-name hs-focus absolute left-0 z-[2] flex items-center gap-2 rounded-md pr-3 text-left"
          :class="layout.scroll && 'sticky'"
          :style="{ top: `${i * LH + 1}px`, height: `${LH - 2}px`, width: `${laneW}px` }"
          :aria-label="`${l.name}${l.role ? `, ${l.role}` : ''} – ${laneTasks(i)} ${laneTasks(i) === 1 ? 'task' : 'tasks'}`"
          :aria-expanded="openLane === i"
          @click="openLaneCard(i, $event)"
        >
          <span class="ml-0.5 flex size-4 shrink-0 items-center justify-center" :style="{ color: laneColor(i) }">
            <UIcon v-if="l.kind === 'tool' && l.logo" :name="l.logo" class="size-3.5 text-highlighted" />
            <AgentMark v-else :id="l.id" color="currentColor" :size="14" :full="l.kind === 'person'" :working="nodes.some(n => n.lane === i && n.status === 'active')" />
          </span>
          <span v-if="!narrow" class="flex min-w-0 flex-col">
            <span class="truncate font-medium text-default" dir="auto">{{ l.name }}</span>
            <span v-if="l.role" class="truncate text-xs leading-4 text-dimmed" dir="auto">{{ l.role }}</span>
          </span>
        </button>

        <!-- Boxes, diamonds and circles, column by column -->
        <template v-for="n in nodes" :key="n.task.id">
          <button
            v-if="n.kind === 'task'"
            type="button"
            class="hs-box hs-focus absolute z-[1] flex items-center rounded-lg px-2.5 text-left text-xs leading-[15px]"
            :data-status="n.status"
            :data-seen="seen || undefined"
            :style="{ left: `${n.left}px`, top: `${n.cy - BOX_H / 2}px`, width: `${n.w}px`, height: `${BOX_H}px`, '--hs-c': n.color, 'animationDelay': `${n.col * 70}ms` }"
            :aria-label="aria(n)"
            :aria-expanded="openId === n.task.id"
            @click="openTask(n.task.id, $event)"
          >
            <span class="hs-title line-clamp-2 min-w-0" dir="auto">
              <AgentMark v-if="n.status === 'active'" :id="lanes[n.lane]!.id" color="var(--hs-c)" :size="12" working class="hs-inline mr-[5px]" />
              <UIcon v-else-if="n.status === 'done'" name="i-lucide-check" class="hs-ico mr-1 size-3 align-[-1px]" />
              <UIcon v-else-if="n.status === 'failed'" name="i-lucide-x" class="hs-ico mr-1 size-3 align-[-1px]" />
              <UIcon v-else-if="n.status === 'waiting'" name="i-lucide-clock-3" class="hs-ico mr-1 size-3 align-[-1px]" />
              {{ n.task.title }}
            </span>
          </button>
          <button
            v-else-if="n.kind === 'gate'"
            type="button"
            class="hs-gate hs-focus absolute z-[1] rounded"
            :data-status="n.status"
            :data-seen="seen || undefined"
            :style="{ left: `${n.left}px`, top: `${n.cy - GATE / 2}px`, width: `${GATE}px`, height: `${GATE}px`, 'animationDelay': `${n.col * 70}ms` }"
            :aria-label="aria(n)"
            :aria-expanded="openId === n.task.id"
            @click="openTask(n.task.id, $event)"
          >
            <span class="hs-diamond absolute inset-[4px] rounded-[3px]" />
            <UIcon v-if="n.status === 'waiting'" name="i-lucide-clock-3" class="hs-gate-ico absolute top-1/2 left-1/2 size-3 -translate-1/2" />
            <UIcon v-else-if="n.status === 'done'" name="i-lucide-check" class="hs-gate-ico absolute top-1/2 left-1/2 size-3 -translate-1/2" />
            <UIcon v-else-if="n.status === 'failed'" name="i-lucide-x" class="hs-gate-ico absolute top-1/2 left-1/2 size-3 -translate-1/2" />
            <span class="hs-pill absolute top-[30px] left-1/2 max-w-[120px] -translate-x-1/2 truncate rounded-[5px] px-1.5 py-px text-[11px] leading-4 font-medium whitespace-nowrap" dir="auto">{{ n.task.title }}</span>
          </button>
          <button
            v-else
            type="button"
            class="hs-circle hs-focus absolute z-[1] rounded-full"
            :data-kind="n.kind"
            :data-status="n.status"
            :data-seen="seen || undefined"
            :style="{ left: `${n.left}px`, top: `${n.cy - CIRCLE / 2}px`, width: `${CIRCLE}px`, height: `${CIRCLE}px`, 'animationDelay': `${n.col * 70}ms` }"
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
  --ui-hs-c1: #a651f0;
  --ui-hs-c2: #14b3f0;
  --ui-hs-c3: #3fb872;
  --ui-hs-c4: #f28a2e;
  --ui-hs-c5: #ee3e9e;
  --ui-hs-c6: #e8b000;
  --ui-hs-c7: #8e8e93;
  --ui-hs-tool: rgb(0 0 0 / 0.35);
  --ui-hs-amber: #e8a400;
  --ui-hs-amber-ink: #b27300;
  --ui-hs-red: #e5484d;
  --ui-hs-blue-ink: rgb(0 109 203 / 0.95);
  --ui-hs-green-ink: #1e8a4f;
  --ui-text-highlighted: #000;
  --ui-text: rgb(0 0 0 / 0.88);
  --ui-text-muted: rgb(0 0 0 / 0.61);
  --ui-text-dimmed: rgb(0 0 0 / 0.45);
  --ui-bg: #fff;
  --hs-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 2px 4px rgb(0 0 0 / 0.05);
  --hs-ink: rgb(0 0 0 / 0.3);
  --hs-faint: rgb(0 0 0 / 0.16);
  --hs-ease: cubic-bezier(0.22, 1, 0.36, 1);
  box-shadow: var(--hs-ring);
}
.dark .hs {
  --ui-hs-c0: #4fb0fe;
  --ui-hs-c1: #b98af0;
  --ui-hs-c2: #4cc6f5;
  --ui-hs-c3: #5fd08f;
  --ui-hs-tool: rgb(255 255 255 / 0.4);
  --ui-hs-amber: #f0b429;
  --ui-hs-amber-ink: #f5c454;
  --ui-hs-red: #ff6a5f;
  --ui-hs-blue-ink: #6cbcff;
  --ui-hs-green-ink: #5fd08f;
  --ui-text-highlighted: #fff;
  --ui-text: rgb(255 255 255 / 0.9);
  --ui-text-muted: rgb(255 255 255 / 0.62);
  --ui-text-dimmed: rgb(255 255 255 / 0.46);
  --ui-bg: #1c1c1e;
  --hs-ring: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --hs-ink: rgb(255 255 255 / 0.32);
  --hs-faint: rgb(255 255 255 / 0.16);
  -webkit-font-smoothing: antialiased;
}
.hs-focus:focus { outline: none; }
.hs-focus:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.hs-scroll { scrollbar-width: thin; }
.hs-lane { border-top: 1px solid rgb(0 0 0 / 0.06); }
.dark .hs-lane { border-top-color: rgb(255 255 255 / 0.07); }
.hs-name { background: linear-gradient(to right, var(--ui-bg) 88%, transparent); }

.hs-run { background: rgb(0 0 0 / 0.04); color: var(--ui-text-muted); }
.hs-run[data-state="running"] { background: rgb(0 96 226 / 0.08); color: var(--ui-hs-blue-ink); }
.hs-run[data-state="waiting"] { background: color-mix(in srgb, var(--ui-hs-amber) 14%, transparent); color: var(--ui-hs-amber-ink); }
.hs-run[data-state="done"] { background: color-mix(in srgb, #5fc88a 16%, transparent); color: var(--ui-hs-green-ink); }
.hs-run[data-state="failed"] { background: color-mix(in srgb, var(--ui-hs-red) 12%, transparent); color: var(--ui-hs-red); }
.dark .hs-run[data-state="running"] { background: rgb(79 176 254 / 0.12); }
.hs-run-dot { background: currentColor; animation: hs-breathe 1.6s ease-in-out infinite; }

/* Lines */
.hs-path { fill: none; stroke-width: 1.25; stroke-linejoin: round; transition: stroke 300ms ease; }
.hs-arrow { stroke: none; transition: fill 300ms ease; }
.hs-edge[data-state="queued"] .hs-path { stroke: var(--hs-faint); stroke-dasharray: 3 3; }
.hs-edge[data-state="queued"] .hs-arrow { fill: var(--hs-faint); }
.hs-edge[data-state="done"] .hs-path { stroke: var(--hs-ink); }
.hs-edge[data-state="done"] .hs-arrow { fill: var(--hs-ink); }
.hs-edge[data-state="live"] .hs-path { stroke: color-mix(in srgb, var(--hs-ec) 60%, transparent); stroke-width: 1.5; }
.hs-edge[data-state="live"] .hs-arrow { fill: color-mix(in srgb, var(--hs-ec) 60%, transparent); }
.hs-edge { opacity: 0; }
.hs-edge[data-seen] { opacity: 1; animation: hs-fade 420ms ease backwards; }
/* A short light running along a handoff that's happening now */
.hs-light {
  fill: none;
  stroke: var(--hs-ec);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-dasharray: var(--hs-l) 2;
  stroke-dashoffset: var(--hs-l);
  animation: hs-light 1.6s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}
.hs-inline { vertical-align: middle; position: relative; top: -1px; }
.hs-dot { fill: var(--ui-bg); stroke-width: 1.5; stroke: var(--hs-faint); }
.hs-dot[data-state="done"] { stroke: var(--hs-ink); }
.hs-dot[data-state="live"] { stroke: color-mix(in srgb, var(--hs-ec) 60%, transparent); }

/* Boxes */
.hs-box {
  background: var(--ui-bg);
  box-shadow: var(--hs-ring);
  color: var(--ui-text-dimmed);
  overflow: hidden;
  transition: color 300ms ease, box-shadow 300ms ease;
}
.dark .hs-box, .dark .hs-pill { --ui-bg: #29292c; }
.hs-box[data-seen] { animation: hs-settle 360ms var(--hs-ease) backwards; }
.hs-box[data-status="done"] {
  color: rgb(0 0 0 / 0.69);
  background: radial-gradient(90% 130% at 0% 0%, color-mix(in srgb, var(--hs-c) 11%, transparent), transparent 70%), var(--ui-bg);
}
.dark .hs-box[data-status="done"] { color: rgb(255 255 255 / 0.7); }
.hs-box[data-status="active"] {
  color: var(--ui-text-highlighted);
  background: radial-gradient(90% 130% at 0% 0%, color-mix(in srgb, var(--hs-c) 16%, transparent), transparent 75%), var(--ui-bg);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--hs-c) 55%, transparent), 0 2px 6px color-mix(in srgb, var(--hs-c) 14%, transparent);
}
.hs-box[data-status="active"]::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg, transparent 30%, color-mix(in srgb, var(--hs-c) 12%, transparent) 50%, transparent 70%) no-repeat;
  background-size: 200% 100%;
  animation: hs-shimmer 2s linear infinite;
  pointer-events: none;
}
.hs-box[data-status="waiting"] { color: var(--ui-text); box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-hs-amber) 55%, transparent); }
.hs-box[data-status="failed"] {
  color: var(--ui-text);
  background: radial-gradient(90% 130% at 0% 0%, color-mix(in srgb, var(--ui-hs-red) 12%, transparent), transparent 70%), var(--ui-bg);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-hs-red) 50%, transparent);
}
.hs-box[data-status="skipped"] { color: var(--hs-ink); box-shadow: none; outline: 1px dashed var(--hs-faint); outline-offset: -1px; }
.hs-box[data-status="done"] .hs-ico { color: var(--hs-c); }
.hs-box[data-status="failed"] .hs-ico { color: var(--ui-hs-red); }
.hs-box[data-status="waiting"] .hs-ico { color: var(--ui-hs-amber); }

/* Approval diamonds */
.hs-diamond { transform: rotate(45deg); background: var(--ui-bg); box-shadow: inset 0 0 0 1.25px var(--hs-faint); transition: box-shadow 300ms ease, background 300ms ease; }
.hs-gate[data-status="waiting"] .hs-diamond {
  background: color-mix(in srgb, var(--ui-hs-amber) 14%, var(--ui-bg));
  box-shadow: inset 0 0 0 1.5px var(--ui-hs-amber);
  animation: hs-breathe-box 2s ease-in-out infinite;
}
.hs-gate[data-status="done"] .hs-diamond { box-shadow: inset 0 0 0 1.25px var(--hs-ink); }
.hs-gate[data-status="failed"] .hs-diamond { box-shadow: inset 0 0 0 1.5px var(--ui-hs-red); }
.hs-gate-ico { color: var(--ui-text-highlighted); }
.hs-gate[data-status="waiting"] .hs-gate-ico { color: var(--ui-hs-amber-ink); }
.hs-gate[data-status="failed"] .hs-gate-ico { color: var(--ui-hs-red); }
.hs-gate[data-seen], .hs-circle[data-seen] { animation: hs-settle 360ms var(--hs-ease) backwards; }
.hs-pill { background: var(--ui-bg); box-shadow: var(--hs-ring); color: var(--ui-text-dimmed); }
.hs-gate[data-status="waiting"] .hs-pill { background: color-mix(in srgb, var(--ui-hs-amber) 16%, var(--ui-bg)); color: var(--ui-hs-amber-ink); }
.hs-gate[data-status="done"] .hs-pill { color: var(--ui-text-muted); }

.hs-circle { background: var(--ui-bg); box-shadow: inset 0 0 0 1.5px var(--hs-ink); }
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
.hs-tag[data-status="waiting"] { color: var(--ui-hs-amber-ink); background: color-mix(in srgb, var(--ui-hs-amber) 14%, transparent); }
.hs-tag[data-status="done"] { color: var(--ui-hs-green-ink); }
.hs-tag[data-status="failed"] { color: var(--ui-hs-red); }
.hs-btn { background: var(--ui-bg); box-shadow: var(--hs-ring); }
.hs-primary { background: rgb(0 0 0 / 0.88); color: #fcfcfc; }
.dark .hs-primary { background: rgb(255 255 255 / 0.9); color: #1c1c1e; }

@keyframes hs-fade { from { opacity: 0; } }
@keyframes hs-settle { from { opacity: 0; transform: translateY(3px) scale(0.97); } }
@keyframes hs-light { from { stroke-dashoffset: var(--hs-l); } to { stroke-dashoffset: calc(var(--hs-l) - 1); } }
@keyframes hs-shimmer { from { background-position: 150% 0; } to { background-position: -50% 0; } }
@keyframes hs-breathe { 50% { opacity: 0.35; } }
@keyframes hs-breathe-box { 50% { box-shadow: inset 0 0 0 1.5px var(--ui-hs-amber), 0 0 0 4px color-mix(in srgb, var(--ui-hs-amber) 18%, transparent); } }
@keyframes hs-lift { from { opacity: 0; transform: translateY(4px); } }
@media (prefers-reduced-motion: reduce) {
  .hs-edge[data-seen], .hs-box, .hs-gate, .hs-circle, .hs-light, .hs-box::after, .hs-diamond, .hs-run-dot, .hs-card { animation: none !important; }
  .hs-light { display: none; }
}
</style>

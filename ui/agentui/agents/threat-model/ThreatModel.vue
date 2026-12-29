<script lang="ts">
import { boundRect, cardRect, frame, route, stackedGrid, WIDE, type Grid, type Rect, type Route } from './geometry'

export type ThreatKind = 'person' | 'agent' | 'service' | 'store'
export type ThreatData = 'pii' | 'secret' | 'internal' | 'public'

export interface ThreatNode {
  id: string
  name: string
  /** The line under the name */
  detail?: string
  kind: ThreatKind
  /** Grid column and row – halves are fine */
  col: number
  row: number
  /** For a person */
  photo?: string
  /** Iconify name of a service's or store's logo */
  logo?: string
  /** The agent's pixel mark, or a one-color logo */
  color?: string
  /** Up to three short facts, e.g. "eu-west-1" */
  tags?: string[]
}

export interface ThreatBoundary {
  id: string
  label: string
  nodes: string[]
}

export interface ThreatRisk {
  level: 'high' | 'medium'
  title: string
  fix?: string
}

export interface ThreatFlow {
  id: string
  from: string
  to: string
  label: string
  data?: ThreatData
  encrypted?: boolean
  redacted?: boolean
  risk?: ThreatRisk
}

const KIND_LABEL: Record<ThreatKind, string> = { person: 'Person', agent: 'Agent', service: 'Service', store: 'Data store' }
const DATA_LABEL: Record<ThreatData, string> = { pii: 'Personal data', secret: 'Secrets', internal: 'Internal', public: 'Public' }
// The pixel mark at rest; while the agent sends, its dots pulse corner to corner
const MARK = [1, 1, 1, 1, 0, 1, 0, 0, 0]
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
/** Below this zoom the diagram is stacked, and a stacked one scrolls sideways */
const MIN_ZOOM = 0.62
const DIALOG_W = 300
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useTicker } from '../../../motion'
import { useKeepInside } from '../_shared/keep-inside'

export interface ThreatModelProps {
  /** What's modelled – names the diagram for screen readers */
  name: string
  nodes: ThreatNode[]
  boundaries?: ThreatBoundary[]
  flows: ThreatFlow[]
  /** Flow ids in the order a request takes them; default every flow in order */
  trace?: string[]
  /** ms per flow while tracing (500–4000) */
  pace?: number
}

const props = withDefaults(defineProps<ThreatModelProps>(), {
  boundaries: () => [],
  trace: undefined,
  pace: 1300,
})
const emit = defineEmits<{ resolve: [flowId: string] }>()
defineSlots<{ logo?: (p: { node: ThreatNode }) => unknown }>()

const uid = useId()

// ---- Layout -------------------------------------------------------------
function layout(g: Grid) {
  const cards = new Map(props.nodes.map(n => [n.id, cardRect(n.col, n.row, g)]))
  const bounds = props.boundaries
    .map(b => ({ b, cards: b.nodes.map(id => cards.get(id)).filter((r): r is Rect => !!r) }))
    .filter(x => x.cards.length)
    .map(x => ({ ...x.b, rect: boundRect(x.cards, g) }))
  return { cards, bounds, box: frame([...cards.values()], bounds.map(b => b.rect), g) }
}
const wide = computed(() => layout(WIDE))
/** The container's width, once measured */
const room = ref(0)
const grid = computed(() => {
  if (!room.value || room.value / wide.value.box.w >= MIN_ZOOM) return WIDE
  const rows = props.nodes.map(n => n.row)
  return stackedGrid(room.value, Math.max(...rows) - Math.min(...rows) + 1)
})
const raw = computed(() => (grid.value === WIDE ? wide.value : layout(grid.value)))
const box = computed(() => raw.value.box)
const shift = (r: Rect): Rect => ({ x: r.x + box.value.ox, y: r.y + box.value.oy, w: r.w, h: r.h })
const cards = computed(() => new Map([...raw.value.cards].map(([id, r]) => [id, shift(r)])))
const bounds = computed(() => raw.value.bounds.map(b => ({ ...b, rect: shift(b.rect) })))
const nodeById = computed(() => new Map(props.nodes.map(n => [n.id, n])))
const boundOf = (id: string) => props.boundaries.find(b => b.nodes.includes(id))

const resolved = ref<string[]>([])
const riskOf = (f: ThreatFlow) => (f.risk && !resolved.value.includes(f.id) ? f.risk : undefined)

interface DrawnFlow { f: ThreatFlow, r: Route, from: ThreatNode, to: ThreatNode }
const drawn = computed<DrawnFlow[]>(() => props.flows.flatMap((f) => {
  const a = cards.value.get(f.from)
  const b = cards.value.get(f.to)
  const from = nodeById.value.get(f.from)
  const to = nodeById.value.get(f.to)
  return a && b && from && to ? [{ f, r: route(a, b, grid.value), from, to }] : []
}))

// What each card's lower row and label say
const facts = computed(() => new Map(props.nodes.map((n) => {
  const touching = props.flows.filter(f => f.from === n.id || f.to === n.id)
  const inbound = props.flows.filter(f => f.to === n.id)
  const risks = inbound.filter(f => riskOf(f))
  return [n.id, {
    flows: touching,
    pii: inbound.some(f => f.data === 'pii'),
    sendsPii: props.flows.some(f => f.from === n.id && f.data === 'pii'),
    risks: risks.length,
    riskLevel: risks.some(f => riskOf(f)!.level === 'high') ? 'high' : 'medium',
  }]
})))
const cardLabel = (n: ThreatNode) => {
  const x = facts.value.get(n.id)!
  return `${n.name}, ${KIND_LABEL[n.kind]}, ${plural(x.flows.length, 'flow')}${x.risks ? `, ${plural(x.risks, 'open risk')}` : ''}`
}
const flowLabel = (d: DrawnFlow) => {
  const risk = riskOf(d.f)
  return `${d.f.label} from ${d.from.name} to ${d.to.name}${risk ? `, ${risk.level} risk` : ''}`
}
const crossing = (f: ThreatFlow) => {
  const a = boundOf(f.from)
  const b = boundOf(f.to)
  if (a?.id === b?.id) return a ? `Inside ${a.label}` : 'Outside'
  return [a?.label ?? 'Outside', b?.label ?? 'Outside']
}

// ---- Tracing ------------------------------------------------------------
const order = computed(() => {
  const ids = props.trace ?? props.flows.map(f => f.id)
  return ids.map(id => drawn.value.find(d => d.f.id === id)).filter((d): d is DrawnFlow => !!d)
})
const step = ref(-1)
const progress = ref(0)
const current = computed(() => (step.value >= 0 ? order.value[step.value % Math.max(1, order.value.length)] : undefined))
const fill = ref<{ id: string, side: string, key: number, risk?: string } | null>(null)
const announce = ref('')
const paceMs = computed(() => Math.min(4000, Math.max(500, props.pace)))
const lightMs = computed(() => Math.min(700, paceMs.value * 0.54))
/** Extra hold after the last flow before the trace starts over */
const ROUND_REST = 1200

function entrySide(d: DrawnFlow) {
  const c = cards.value.get(d.to.id)!
  if (Math.abs(d.r.to.y - c.y) < 1) return 'down'
  if (Math.abs(d.r.to.y - (c.y + c.h)) < 1) return 'up'
  return Math.abs(d.r.to.x - c.x) < 1 ? 'right' : 'left'
}

let elapsed = 0
let filled = false
function tick(dt: number) {
  elapsed += Math.min(200, dt)
  const slot = paceMs.value + (step.value === order.value.length - 1 ? ROUND_REST : 0)
  if (step.value < 0 || elapsed >= slot) {
    elapsed = step.value < 0 ? 0 : elapsed - slot
    step.value = (step.value + 1) % order.value.length
    filled = false
    const d = current.value!
    const risk = riskOf(d.f)
    announce.value = `${d.f.label}: ${d.from.name} to ${d.to.name}${risk ? ` – ${risk.level} risk: ${risk.title}` : ''}`
  }
  progress.value = Math.min(1, elapsed / lightMs.value)
  if (!filled && elapsed >= lightMs.value * 0.8) {
    filled = true
    const d = current.value!
    fill.value = { id: d.to.id, side: entrySide(d), key: (fill.value?.key ?? 0) + 1, risk: riskOf(d.f)?.level }
  }
}
// cubic-bezier(0.4, 0, 0.2, 1), solved for x by bisection
function ease(t: number) {
  const bx = (u: number) => 3 * u * (1 - u) ** 2 * 0.4 + 3 * u * u * (1 - u) * 0.2 + u ** 3
  let lo = 0
  let hi = 1
  for (let i = 0; i < 20; i++) {
    const m = (lo + hi) / 2
    if (bx(m) < t) lo = m
    else hi = m
  }
  const u = (lo + hi) / 2
  return 3 * u * u * (1 - u) + u ** 3
}
// The light is four stacked dashes ending at its head: brightest in front, fading back
const light = computed(() => {
  const d = current.value
  if (!d) return null
  const L = d.r.length
  const seg = Math.min(18, L * 0.175)
  const head = ease(progress.value) * (L + 4 * seg)
  return { d, seg, gap: L + 8 * seg, head, risk: riskOf(d.f)?.level }
})
const twinkling = computed(() => {
  const d = current.value
  return d && d.from.kind === 'agent' ? d.from.id : undefined
})

// ---- Info cards ---------------------------------------------------------
const open = ref<{ kind: 'node' | 'flow', id: string } | null>(null)
let opener: HTMLElement | null = null
const dialogEl = ref<HTMLElement | null>(null)
function openCard(kind: 'node' | 'flow', id: string, e: MouseEvent) {
  if (open.value?.kind === kind && open.value.id === id) { closeCard(); return }
  const fromInside = dialogEl.value?.contains(e.currentTarget as Node)
  if (!fromInside) opener = e.currentTarget as HTMLElement
  open.value = { kind, id }
  // Opened by keyboard (detail 0): the focus moves into the card
  if (e.detail === 0 || fromInside) nextTick(() => dialogEl.value?.querySelector<HTMLElement>('button, [tabindex]')?.focus({ preventScroll: true }))
}
function closeCard(restore = true) {
  if (!open.value) return
  open.value = null
  if (restore) opener?.focus({ preventScroll: true })
  opener = null
}
function markFixed(id: string) {
  if (!resolved.value.includes(id)) resolved.value = [...resolved.value, id]
  emit('resolve', id)
}
const openNode = computed(() => (open.value?.kind === 'node' ? nodeById.value.get(open.value.id) : undefined))
const openFlow = computed(() => (open.value?.kind === 'flow' ? drawn.value.find(d => d.f.id === open.value!.id) : undefined))
const dialogPos = computed(() => {
  let cx = 0
  let top = 0
  if (openNode.value) {
    const c = cards.value.get(openNode.value.id)!
    cx = c.x + c.w / 2
    top = c.y + c.h + 10
  }
  else if (openFlow.value) {
    cx = openFlow.value.r.mid.x
    top = openFlow.value.r.mid.y + grid.value.square / 2 + 10
  }
  const width = Math.min(DIALOG_W, box.value.w)
  const left = Math.max(0, Math.min(box.value.w - width, cx - width / 2))
  return { left: `${left}px`, top: `${top}px`, width: `${width}px` }
})
useKeepInside(dialogEl, [open, dialogPos], { anchor: () => opener, gap: 10 })
const nodeFlows = computed(() => {
  const n = openNode.value
  return n ? drawn.value.filter(d => d.from.id === n.id || d.to.id === n.id) : []
})

function onDocPointer(e: PointerEvent) {
  const t = e.target as Element
  if (open.value && !dialogEl.value?.contains(t) && !t.closest?.('.tmc-card, .tmc-sq')) closeCard(false)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) { e.preventDefault(); closeCard() }
}

// ---- Zoom to the width --------------------------------------------------
const wrap = ref<HTMLElement | null>(null)
const reduced = ref(false)
// Only the light needs every frame; the rest of a step just waits
useTicker(wrap, tick, {
  active: () => !open.value && order.value.length > 0,
  fps: () => (progress.value < 1 && !reduced.value ? 60 : 10),
})
const zoom = ref(1)
const scrolls = ref(false)
const fadeL = ref(false)
const fadeR = ref(false)
let ro: ResizeObserver | undefined
function fit() {
  const w = wrap.value?.clientWidth ?? 0
  if (!w) return
  room.value = w
  const z = Math.min(1, w / box.value.w)
  zoom.value = Math.max(MIN_ZOOM, z)
  scrolls.value = z < MIN_ZOOM
  onScroll(false)
}
function onScroll(close = true) {
  const el = wrap.value
  if (!el) return
  fadeL.value = scrolls.value && el.scrollLeft > 2
  fadeR.value = scrolls.value && el.scrollLeft < el.scrollWidth - el.clientWidth - 2
  if (close && open.value) closeCard(false)
}
watch(box, () => fit())

onMounted(() => {
  ro = new ResizeObserver(() => fit())
  if (wrap.value) ro.observe(wrap.value)
  fit()
  document.addEventListener('pointerdown', onDocPointer)
  // Reduced motion still steps the highlight; only the light, glow and twinkle stop (CSS)
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
})
onBeforeUnmount(() => {
  ro?.disconnect()
  document.removeEventListener('pointerdown', onDocPointer)
})

const hoverFlow = ref<string | null>(null)
const markStyle = (n: ThreatNode) => (n.color ? { '--tmc-mark': n.color } : undefined)
</script>

<template>
  <div
    ref="wrap"
    class="tmc w-full"
    :data-stacked="grid.stacked || undefined"
    :data-scrolls="scrolls || undefined"
    :data-fade-l="fadeL || undefined"
    :data-fade-r="fadeR || undefined"
    @scroll="onScroll()"
    @keydown="onKey"
  >
    <!-- Whole-pixel height, so a centred diagram doesn't land on half pixels -->
    <div class="relative mx-auto" :style="{ width: `${box.w * zoom}px`, height: `${Math.round(box.h * zoom)}px` }">
      <div
        class="tmc-layer absolute start-0 top-0"
        role="group"
        :aria-label="`${name}: data flows`"
        :style="{ width: `${box.w}px`, height: `${box.h}px`, zoom }"
      >
        <!-- Trust boundaries -->
        <div v-for="b in bounds" :key="b.id" class="tmc-bound absolute" :style="{ left: `${b.rect.x}px`, top: `${b.rect.y}px`, width: `${b.rect.w}px`, height: `${b.rect.h}px` }">
          <span class="tmc-tag absolute start-3 top-2.5">{{ b.label }}</span>
        </div>

        <!-- Connectors, then the light on the one being traced -->
        <svg class="tmc-wires pointer-events-none absolute inset-0" :width="box.w" :height="box.h" aria-hidden="true">
          <path v-for="d in drawn" :key="d.f.id" :d="d.r.d" class="tmc-wire" :data-on="current?.f.id === d.f.id || undefined" :data-risk="current?.f.id === d.f.id ? riskOf(d.f)?.level : undefined" />
          <g v-if="light" class="tmc-glow" :data-risk="light.risk">
            <path v-for="k in 4" :key="k" :d="light.d.r.d" class="tmc-light" :stroke-dasharray="`${k * light.seg} ${light.gap}`" :stroke-dashoffset="k * light.seg - light.head" />
          </g>
        </svg>

        <!-- Cards -->
        <div
          v-for="n in nodes"
          :key="n.id"
          class="tmc-card-wrap absolute"
          :style="{ left: `${cards.get(n.id)!.x}px`, top: `${cards.get(n.id)!.y}px`, width: `${grid.cardW}px`, height: `${grid.cardH}px` }"
        >
          <span class="tmc-clip" aria-hidden="true">
            <span v-if="fill?.id === n.id" :key="fill.key" class="tmc-fill" :data-side="fill.side" :data-risk="fill.risk"><i /><i /><i /></span>
          </span>
          <button
            type="button"
            class="tmc-card absolute inset-0 text-start"
            :aria-label="cardLabel(n)"
            :aria-expanded="open?.kind === 'node' && open.id === n.id"
            :aria-controls="open?.kind === 'node' && open.id === n.id ? `${uid}-dlg` : undefined"
            @click="openCard('node', n.id, $event)"
          >
            <span class="tmc-tile absolute start-3 top-3">
              <img v-if="n.kind === 'person' && n.photo" :src="n.photo" alt="" class="size-full rounded-lg object-cover">
              <span v-else-if="n.kind === 'person'" class="text-[12px] font-medium">{{ n.name.charAt(0) }}</span>
              <span v-else-if="n.kind === 'agent'" class="tmc-mark" :data-twinkle="twinkling === n.id || undefined" :style="markStyle(n)">
                <i v-for="(o, i) in MARK" :key="i" :style="{ '--o': o, '--i': (i % 3) + Math.floor(i / 3) }" />
              </span>
              <slot v-else-if="n.logo || $slots.logo" name="logo" :node="n">
                <UIcon v-if="n.logo" :name="n.logo" class="size-3.5" :style="n.color ? { color: n.color } : undefined" />
              </slot>
              <UIcon v-else name="i-lucide-database" class="tmc-glyph size-3.5" />
            </span>
            <span class="tmc-head absolute start-[50px] end-3 top-2.5 flex flex-col">
              <b class="tmc-name truncate text-[13px] leading-4 font-medium"><bdi>{{ n.name }}</bdi></b>
              <span v-if="n.detail" class="tmc-dim tmc-detail truncate text-[12px] leading-4"><bdi>{{ n.detail }}</bdi></span>
            </span>
            <span class="tmc-tray absolute inset-x-1.5 bottom-1.5 flex h-[30px] items-center gap-2 ps-1.5 pe-1">
              <span class="flex min-w-0 flex-1 gap-1">
                <span v-if="facts.get(n.id)!.pii" class="tmc-pill tmc-pii">PII</span>
                <span v-for="t in (n.tags ?? []).slice(0, 3)" :key="t" class="tmc-pill tmc-fact truncate">{{ t }}</span>
              </span>
              <span v-if="facts.get(n.id)!.risks" class="tmc-count" :data-risk="facts.get(n.id)!.riskLevel">
                <UIcon name="i-lucide-triangle-alert" class="size-3" />{{ facts.get(n.id)!.risks }}
              </span>
              <span v-else class="tmc-count">
                <UIcon name="i-lucide-arrow-right-left" class="size-3" />{{ facts.get(n.id)!.flows.length }}
              </span>
            </span>
          </button>
        </div>

        <!-- Ports sit on the card edges -->
        <svg class="pointer-events-none absolute inset-0 z-[1]" :width="box.w" :height="box.h" aria-hidden="true">
          <template v-for="d in drawn" :key="`p${d.f.id}`">
            <circle v-for="(p, i) in [d.r.from, d.r.to]" :key="i" :cx="p.x" :cy="p.y" r="3.25" class="tmc-port" :data-on="current?.f.id === d.f.id || undefined" :data-risk="current?.f.id === d.f.id ? riskOf(d.f)?.level : undefined" />
          </template>
        </svg>

        <!-- Each flow's square -->
        <div
          v-for="d in drawn"
          :key="`s${d.f.id}`"
          class="absolute"
          :style="{ left: `${d.r.mid.x - grid.square / 2}px`, top: `${d.r.mid.y - grid.square / 2}px` }"
          @mouseenter="hoverFlow = d.f.id"
          @mouseleave="hoverFlow = null"
        >
          <button
            type="button"
            class="tmc-sq"
            :data-risk="riskOf(d.f)?.level"
            :data-on="current?.f.id === d.f.id || undefined"
            :aria-label="flowLabel(d)"
            :aria-expanded="open?.kind === 'flow' && open.id === d.f.id"
            @click="openCard('flow', d.f.id, $event)"
            @focus="hoverFlow = d.f.id"
            @blur="hoverFlow = null"
          >
            <UIcon :name="riskOf(d.f) ? 'i-lucide-triangle-alert' : d.f.encrypted ? 'i-lucide-lock' : 'i-lucide-lock-open'" class="size-4" />
          </button>
          <span v-if="hoverFlow === d.f.id && !open" class="tmc-tip" role="tooltip">{{ d.f.label }}</span>
        </div>

        <!-- Info card -->
        <div
          v-if="openNode || openFlow"
          :id="`${uid}-dlg`"
          ref="dialogEl"
          class="tmc-dialog absolute z-20"
          role="dialog"
          :aria-label="openNode ? openNode.name : openFlow!.f.label"
          :style="dialogPos"
        >
          <template v-if="openNode">
            <div class="flex items-center gap-3 p-3 pb-2.5">
              <span class="tmc-tile tmc-tile-lg">
                <img v-if="openNode.kind === 'person' && openNode.photo" :src="openNode.photo" alt="" class="size-full rounded-lg object-cover">
                <span v-else-if="openNode.kind === 'person'" class="text-[13px] font-medium">{{ openNode.name.charAt(0) }}</span>
                <span v-else-if="openNode.kind === 'agent'" class="tmc-mark" :style="markStyle(openNode)"><i v-for="(o, i) in MARK" :key="i" :style="{ '--o': o }" /></span>
                <slot v-else-if="openNode.logo || $slots.logo" name="logo" :node="openNode"><UIcon v-if="openNode.logo" :name="openNode.logo" class="size-[18px]" /></slot>
                <UIcon v-else name="i-lucide-database" class="tmc-glyph size-[17px]" />
              </span>
              <span class="flex min-w-0 flex-1 flex-col">
                <b class="tmc-name truncate text-[13px] leading-4 font-medium">{{ openNode.name }}</b>
                <span v-if="openNode.detail" class="tmc-dim truncate text-[12px] leading-4">{{ openNode.detail }}</span>
              </span>
              <span class="tmc-pill tmc-kind">{{ KIND_LABEL[openNode.kind] }}</span>
            </div>
            <dl class="tmc-facts">
              <div><dt><UIcon name="i-lucide-square-dashed" />Boundary</dt><dd>{{ boundOf(openNode.id)?.label ?? 'Outside' }}</dd></div>
              <div><dt><UIcon name="i-lucide-eye" />Personal data</dt><dd>{{ facts.get(openNode.id)!.pii ? 'Receives it' : facts.get(openNode.id)!.sendsPii ? 'Sends it' : 'None' }}</dd></div>
              <div v-if="openNode.tags?.length"><dt><UIcon name="i-lucide-text" />Facts</dt><dd>{{ openNode.tags.join(', ') }}</dd></div>
            </dl>
            <ul class="m-0 list-none p-1.5 pt-1">
              <li v-for="d in nodeFlows" :key="d.f.id">
                <button type="button" class="tmc-row" @click="openCard('flow', d.f.id, $event)">
                  <span class="tmc-mini" :data-risk="riskOf(d.f)?.level">
                    <UIcon :name="riskOf(d.f) ? 'i-lucide-triangle-alert' : d.f.encrypted ? 'i-lucide-lock' : 'i-lucide-lock-open'" class="size-3" />
                  </span>
                  <span class="tmc-sub min-w-0 flex-1 truncate">{{ d.f.label }}</span>
                  <span class="tmc-dim shrink-0">{{ d.from.id === openNode.id ? 'to' : 'from' }} <bdi>{{ d.from.id === openNode.id ? d.to.name : d.from.name }}</bdi></span>
                </button>
              </li>
            </ul>
          </template>

          <template v-else-if="openFlow">
            <div class="flex items-center gap-3 p-3 pb-2.5">
              <span class="tmc-tile tmc-tile-lg" :data-risk="riskOf(openFlow.f)?.level">
                <UIcon :name="riskOf(openFlow.f) ? 'i-lucide-triangle-alert' : openFlow.f.encrypted ? 'i-lucide-lock' : 'i-lucide-lock-open'" class="size-4" />
              </span>
              <span class="flex min-w-0 flex-1 flex-col">
                <b class="tmc-name truncate text-[13px] leading-4 font-medium">{{ openFlow.f.label }}</b>
                <span class="tmc-dim truncate text-[12px] leading-4"><bdi>{{ openFlow.from.name }}</bdi> → <bdi>{{ openFlow.to.name }}</bdi></span>
              </span>
              <span v-if="openFlow.f.data && openFlow.f.data !== 'internal'" class="tmc-pill" :class="openFlow.f.data === 'pii' ? 'tmc-pii' : 'tmc-kind'">{{ DATA_LABEL[openFlow.f.data] }}</span>
            </div>
            <dl class="tmc-facts">
              <div>
                <dt><UIcon name="i-lucide-square-dashed" />Boundary</dt>
                <dd v-if="typeof crossing(openFlow.f) === 'string'">{{ crossing(openFlow.f) }}</dd>
                <dd v-else><bdi>{{ crossing(openFlow.f)[0] }}</bdi> → <bdi>{{ crossing(openFlow.f)[1] }}</bdi></dd>
              </div>
              <div><dt><UIcon name="i-lucide-lock" />In transit</dt><dd>{{ openFlow.f.encrypted ? 'Encrypted' : 'Not encrypted' }}</dd></div>
              <div v-if="openFlow.f.data === 'pii'">
                <dt><UIcon name="i-lucide-eye" />Personal data</dt>
                <dd :class="!openFlow.f.redacted && riskOf(openFlow.f) ? 'tmc-bad' : ''">{{ openFlow.f.redacted ? 'Redacted' : 'Sent as is' }}</dd>
              </div>
              <div v-else><dt><UIcon name="i-lucide-eye" />Data</dt><dd>{{ DATA_LABEL[openFlow.f.data ?? 'internal'] }}</dd></div>
            </dl>
            <div v-if="riskOf(openFlow.f)" class="tmc-risk" :data-risk="riskOf(openFlow.f)!.level">
              <UIcon name="i-lucide-triangle-alert" class="tmc-risk-ic size-3.5 shrink-0" />
              <span class="min-w-0">
                <b class="tmc-name block text-[12px] leading-4 font-medium">{{ riskOf(openFlow.f)!.title }}</b>
                <span v-if="riskOf(openFlow.f)!.fix" class="tmc-sub mt-1 block text-[11px] leading-4">{{ riskOf(openFlow.f)!.fix }}</span>
              </span>
            </div>
            <div v-if="riskOf(openFlow.f)" class="p-1.5 pt-0">
              <button type="button" class="tmc-fix" @click="markFixed(openFlow.f.id)">
                <UIcon name="i-lucide-circle-check" class="tmc-ok size-3.5" />Mark fixed
              </button>
            </div>
            <p v-else-if="openFlow.f.risk" class="tmc-ok m-0 flex items-center gap-1.5 px-3.5 pt-0.5 pb-3 text-[12px]">
              <UIcon name="i-lucide-circle-check" class="size-3.5" />Risk marked fixed
            </p>
            <div v-else class="h-1.5" />
          </template>
        </div>
      </div>
    </div>
    <span class="sr-only" aria-live="polite">{{ announce }}</span>
  </div>
</template>

<style>
.tmc {
  --tmc-focus: rgb(0 96 226 / 0.7);
  --ui-tmc-blue: rgb(1 144 254);
  --ui-tmc-bad: rgb(240 68 56);
  --ui-tmc-warn: rgb(242 138 46);
  --ui-tmc-bad-ink: rgb(196 50 10);
  --ui-tmc-warn-ink: rgb(178 94 0);
  --ui-tmc-pii-ink: rgb(0 112 214);
  --ui-tmc-ok: rgb(30 138 79);
  --ui-tmc-mark: rgb(0 96 226);
  --tmc-surface: #fff;
  --tmc-ink: #000;
  --tmc-sub: rgb(0 0 0 / 0.61);
  --tmc-dim: rgb(0 0 0 / 0.45);
  --tmc-zone: rgb(0 0 0 / 0.02);
  --tmc-zone-line: rgb(0 0 0 / 0.08);
  --tmc-tray: rgb(0 0 0 / 0.024);
  --tmc-sq: rgb(240 240 240);
  --tmc-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --tmc-wire: color-mix(in srgb, var(--ui-tmc-blue) 26%, transparent);
  --tmc-port: color-mix(in srgb, var(--ui-tmc-blue) 40%, transparent);
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  font-variant-numeric: tabular-nums;
  line-height: 20px;
  color: var(--tmc-ink);
}
.dark .tmc, [data-theme="dark"] .tmc {
  --tmc-focus: rgb(77 141 255 / 0.8);
  --ui-tmc-blue: rgb(79 176 254);
  --ui-tmc-bad: rgb(255 107 95);
  --ui-tmc-warn: rgb(242 161 92);
  --ui-tmc-bad-ink: rgb(255 138 122);
  --ui-tmc-warn-ink: rgb(255 179 92);
  --ui-tmc-pii-ink: rgb(79 176 254);
  --ui-tmc-ok: rgb(77 201 128);
  --ui-tmc-mark: rgb(77 141 255);
  --tmc-surface: rgb(28 28 30);
  --tmc-ink: #fff;
  --tmc-sub: rgb(255 255 255 / 0.62);
  --tmc-dim: rgb(255 255 255 / 0.46);
  --tmc-zone: rgb(255 255 255 / 0.024);
  --tmc-zone-line: rgb(255 255 255 / 0.08);
  --tmc-tray: rgb(255 255 255 / 0.03);
  --tmc-sq: rgb(42 42 44);
  --tmc-raise: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --tmc-wire: color-mix(in srgb, var(--ui-tmc-blue) 32%, transparent);
}
.tmc[data-scrolls] { overflow-x: auto; overscroll-behavior-x: contain; }
.tmc[data-scrolls] > div { margin-inline: 0; }
.tmc[data-fade-l] { -webkit-mask-image: linear-gradient(to right, transparent, #000 32px); mask-image: linear-gradient(to right, transparent, #000 32px); }
.tmc[data-fade-r] { -webkit-mask-image: linear-gradient(to left, transparent, #000 32px); mask-image: linear-gradient(to left, transparent, #000 32px); }
.tmc[data-fade-l][data-fade-r] { -webkit-mask-image: linear-gradient(to right, transparent, #000 32px, #000 calc(100% - 32px), transparent); mask-image: linear-gradient(to right, transparent, #000 32px, #000 calc(100% - 32px), transparent); }
.tmc-dim { color: var(--tmc-dim); }
.tmc-detail { translate: 0 -1px; }
.tmc-sub { color: var(--tmc-sub); }
.tmc-name { color: var(--tmc-ink); }
.tmc-bad { color: var(--ui-tmc-bad-ink); }
.tmc-ok { color: var(--ui-tmc-ok); }
.tmc-bound { border-radius: 16px; background: var(--tmc-zone); box-shadow: inset 0 0 0 0.5px var(--tmc-zone-line); }
.dark .tmc-bound { box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.14); }
.tmc-tag, .tmc-fact {
  height: 18px;
  padding: 0 6px;
  border-radius: 5px;
  font-size: 11px;
  line-height: 18px;
  font-weight: 500;
  color: var(--tmc-sub);
  background: var(--tmc-surface);
  box-shadow: 0 0 0 0.5px var(--tmc-zone-line);
}
.dark .tmc-tag, .dark .tmc-fact { box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.14); }
.tmc-wire { fill: none; stroke: var(--tmc-wire); stroke-width: 1.25; transition: stroke 300ms ease; }
.tmc-wire[data-on] { stroke: color-mix(in srgb, var(--ui-tmc-blue) 55%, transparent); }
.tmc-wire[data-on][data-risk="high"] { stroke: color-mix(in srgb, var(--ui-tmc-bad) 55%, transparent); }
.tmc-wire[data-on][data-risk="medium"] { stroke: color-mix(in srgb, var(--ui-tmc-warn) 60%, transparent); }
.tmc-wire { stroke-linecap: round; }
.tmc-glow { --tmc-lc: var(--ui-tmc-blue); filter: drop-shadow(0 0 3px color-mix(in srgb, var(--tmc-lc) 60%, transparent)); }
.tmc-glow[data-risk="high"] { --tmc-lc: var(--ui-tmc-bad); }
.tmc-glow[data-risk="medium"] { --tmc-lc: var(--ui-tmc-warn); }
.tmc-light { fill: none; stroke: var(--tmc-lc); stroke-width: 2; stroke-opacity: 0.3; }
.tmc-port { fill: var(--tmc-surface); stroke: var(--tmc-port); stroke-width: 1.5; transition: stroke 300ms ease; }
.tmc-port[data-on] { stroke: var(--ui-tmc-blue); }
.tmc-port[data-on][data-risk="high"] { stroke: var(--ui-tmc-bad); }
.tmc-port[data-on][data-risk="medium"] { stroke: var(--ui-tmc-warn); }
.tmc-card-wrap { overflow: hidden; border-radius: 12px; background: var(--tmc-surface); box-shadow: var(--tmc-raise); }
.tmc-card { border-radius: 12px; cursor: pointer; outline: none; }
.tmc-card:focus-visible { outline: 2px solid var(--tmc-focus); outline-offset: 2px; }
.tmc-card-wrap:has(.tmc-card:focus-visible) { overflow: visible; }
.tmc-tile {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  overflow: hidden;
  border-radius: 8px;
  color: var(--tmc-sub);
  background: var(--tmc-surface);
  box-shadow: var(--tmc-raise);
}
.tmc-tile-lg { width: 34px; height: 34px; flex-shrink: 0; border-radius: 9px; }
.tmc-tile[data-risk="high"] { color: var(--ui-tmc-bad-ink); }
.tmc-tile[data-risk="medium"] { color: var(--ui-tmc-warn-ink); }
.tmc-glyph { color: var(--tmc-sub); }
.tmc-mark { display: grid; grid-template-columns: repeat(3, 3px); gap: 1.5px; }
.tmc-mark i { width: 3px; height: 3px; border-radius: 0.75px; background: color-mix(in srgb, var(--ui-tmc-mark) 85%, transparent); opacity: var(--o); }
.tmc-mark[data-twinkle] i { animation: tmc-pixel 1.2s ease-in-out both infinite; animation-delay: calc(var(--i) * 120ms); }
@keyframes tmc-pixel { 0%, 100% { opacity: 1; } 50% { opacity: 0.2; } }
/* Lifted 1px: lands on the same device pixels as the original's in-flow row */
.tmc-tray { translate: 0 -1px; border-radius: 8px; background: var(--tmc-tray); box-shadow: inset 0 0 0 0.5px var(--tmc-zone-line); }
.dark .tmc-tray { box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.14); }
.tmc-pill { display: inline-flex; flex-shrink: 0; align-items: center; height: 18px; padding: 0 6px; border-radius: 5px; font-size: 11px; line-height: 18px; font-weight: 500; white-space: nowrap; }
.tmc-fact { flex-shrink: 1; min-width: 0; }
.tmc-pii { color: var(--ui-tmc-pii-ink); background: color-mix(in srgb, var(--ui-tmc-blue) 10%, transparent); }
.dark .tmc-pii { background: color-mix(in srgb, var(--ui-tmc-blue) 14%, transparent); }
.tmc-kind { color: var(--tmc-sub); background: color-mix(in srgb, var(--tmc-ink) 5%, transparent); }
.tmc-count { display: inline-flex; flex-shrink: 0; align-items: center; gap: 4px; height: 18px; padding: 0 5px; border-radius: 5px; font-size: 11px; line-height: 20px; font-weight: 500; color: var(--tmc-dim); }
.tmc-count[data-risk="high"] { color: var(--ui-tmc-bad-ink); background: color-mix(in srgb, var(--ui-tmc-bad) 14%, transparent); }
.tmc-count[data-risk="medium"] { color: var(--ui-tmc-warn-ink); background: color-mix(in srgb, var(--ui-tmc-warn) 14%, transparent); }
/* A soft glow of three drifting blobs passes once through the card a flow reaches */
.tmc-clip { position: absolute; inset: 0; z-index: 0; overflow: hidden; border-radius: 12px; pointer-events: none; }
.tmc-fill {
  position: absolute;
  inset: 0 -20%;
  --tmc-fa: var(--ui-tmc-blue);
  --tmc-fb: var(--ui-tmc-blue);
  --tmc-fc: var(--ui-tmc-mark);
  --tmc-a: 16%;
  --tmc-b: 12%;
  --tmc-c: 14%;
  animation: tmc-pass 1.15s cubic-bezier(0.35, 0.05, 0.45, 0.95) both;
}
.tmc-fill[data-risk] { --tmc-a: 12%; --tmc-b: 9%; --tmc-c: 8%; --tmc-fa: var(--ui-tmc-bad); --tmc-fb: var(--ui-tmc-bad); --tmc-fc: var(--ui-tmc-bad); }
.tmc-fill[data-risk="medium"] { --tmc-fa: var(--ui-tmc-warn); --tmc-fb: var(--ui-tmc-warn); --tmc-fc: var(--ui-tmc-warn); }
.tmc-fill[data-side="up"] { inset: 20% 0; }
.tmc-fill[data-side="down"] { inset: -20% 0; }
.tmc-fill[data-side="right"] { --tmc-from: translateX(-110%); --tmc-to: translateX(110%); }
.tmc-fill[data-side="left"] { --tmc-from: translateX(110%); --tmc-to: translateX(-110%); }
.tmc-fill[data-side="down"] { --tmc-from: translateY(-110%); --tmc-to: translateY(110%); }
.tmc-fill[data-side="up"] { --tmc-from: translateY(110%); --tmc-to: translateY(-110%); }
.tmc-fill i { position: absolute; filter: blur(8px); animation: tmc-drift 1.5s ease-in-out -0.3s infinite alternate, tmc-morph 1.05s ease-in-out infinite alternate, tmc-breathe 0.9s ease-in-out -0.3s infinite alternate; }
.tmc-fill i:nth-child(1) { left: -30%; top: -40%; width: 120%; height: 120%; background: radial-gradient(closest-side, color-mix(in srgb, var(--tmc-fa) var(--tmc-a), transparent), transparent); }
.tmc-fill i:nth-child(2) { left: 30%; top: 10%; width: 95%; height: 95%; background: radial-gradient(closest-side, color-mix(in srgb, var(--tmc-fb) var(--tmc-b), transparent), transparent); animation-duration: 1.1s, 0.77s, 0.66s; animation-delay: -0.6s, 0s, -0.6s; }
.tmc-fill i:nth-child(3) { left: -10%; top: 35%; width: 80%; height: 80%; background: radial-gradient(closest-side, color-mix(in srgb, var(--tmc-fc) var(--tmc-c), transparent), transparent); animation-duration: 1.8s, 1.26s, 1.08s; animation-delay: -0.9s, 0s, -0.9s; }
@keyframes tmc-pass {
  0% { opacity: 0; transform: var(--tmc-from); }
  15%, 85% { opacity: 1; }
  100% { opacity: 0; transform: var(--tmc-to); }
}
@keyframes tmc-drift { from { transform: translate(-4%, 6%) rotate(-12deg) scale(0.92); } to { transform: translate(4%, -6%) rotate(110deg) scale(1.08); } }
@keyframes tmc-morph { from { border-radius: 58% 42% 40% 60% / 42% 58% 44% 56%; } to { border-radius: 46% 54% 52% 48% / 50% 46% 54% 50%; } }
@keyframes tmc-breathe { from { opacity: 0.6; } to { opacity: 1; } }
.tmc-sq {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  color: var(--tmc-sub);
  background: var(--tmc-sq);
  cursor: pointer;
  outline: none;
  transition: background-color 300ms ease, color 300ms ease;
}
.tmc-sq[data-on] { color: var(--ui-tmc-pii-ink); background: color-mix(in srgb, var(--ui-tmc-blue) 13%, var(--tmc-surface)); }
.tmc-sq[data-risk="high"] { color: var(--ui-tmc-bad-ink); background: color-mix(in srgb, var(--ui-tmc-bad) 13%, var(--tmc-surface)); }
.tmc-sq[data-risk="medium"] { color: var(--ui-tmc-warn-ink); background: color-mix(in srgb, var(--ui-tmc-warn) 17%, var(--tmc-surface)); }
.tmc-sq[data-risk="high"][data-on] { background: color-mix(in srgb, var(--ui-tmc-bad) 22.5%, var(--tmc-surface)); }
.tmc-sq[data-risk="medium"][data-on] { background: color-mix(in srgb, var(--ui-tmc-warn) 27%, var(--tmc-surface)); }
.tmc-sq:focus-visible, .tmc-row:focus-visible, .tmc-fix:focus-visible { outline: 2px solid var(--tmc-focus); outline-offset: 2px; }
.tmc-tip {
  position: absolute;
  bottom: calc(100% + 6px);
  left: 50%;
  translate: -50% 0;
  z-index: 10;
  padding: 0 9px;
  border-radius: 8px;
  font-size: 13px;
  line-height: 30px;
  font-weight: 500;
  white-space: nowrap;
  color: #fff;
  background: rgb(24 24 27 / 0.94);
  pointer-events: none;
  animation: tmc-pop 150ms ease backwards;
}
.dark .tmc-tip { color: rgb(24 24 27); background: rgb(250 250 250 / 0.96); }
.tmc-dialog {
  overflow: hidden;
  border-radius: 14px;
  background: var(--tmc-surface);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 2px 6px -1px rgb(0 0 0 / 0.06), 0 14px 32px -8px rgb(0 0 0 / 0.18);
  animation: tmc-pop 180ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
.dark .tmc-dialog { background: rgb(36 36 38); box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 14px 32px -8px rgb(0 0 0 / 0.6); }
@keyframes tmc-pop { from { opacity: 0; transform: translateY(4px); } }
.tmc-facts { margin: 0 6px; padding: 4px 10px; border-radius: 10px; background: var(--tmc-tray); box-shadow: inset 0 0 0 0.5px var(--tmc-zone-line); }
.tmc-facts > div { display: flex; align-items: center; justify-content: space-between; gap: 12px; height: 22px; font-size: 11px; }
.tmc-facts dt { display: inline-flex; align-items: center; gap: 7px; color: var(--tmc-dim); }
.tmc-facts dt .iconify { width: 13px; height: 13px; }
.tmc-facts dd { margin: 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: color-mix(in srgb, var(--tmc-ink) 88%, transparent); }
.tmc-facts dd.tmc-bad { color: var(--ui-tmc-bad-ink); }
.tmc-row { display: flex; width: 100%; align-items: center; gap: 8px; height: 26px; padding: 0 6px; border-radius: 7px; font-size: 11.5px; text-align: start; cursor: pointer; }
.tmc-row:hover { background: color-mix(in srgb, var(--tmc-ink) 4%, transparent); }
.tmc-mini { display: grid; place-items: center; width: 18px; height: 18px; flex-shrink: 0; border-radius: 5px; color: var(--tmc-dim); background: var(--tmc-sq); }
.tmc-mini[data-risk="high"] { color: var(--ui-tmc-bad-ink); background: color-mix(in srgb, var(--ui-tmc-bad) 13%, var(--tmc-surface)); }
.tmc-mini[data-risk="medium"] { color: var(--ui-tmc-warn-ink); background: color-mix(in srgb, var(--ui-tmc-warn) 16%, var(--tmc-surface)); }
.tmc-risk { display: flex; gap: 8px; margin: 8px 6px 6px; padding: 10px; border-radius: 10px; background: color-mix(in srgb, var(--ui-tmc-bad) 10%, var(--tmc-surface)); }
.tmc-risk[data-risk="medium"] { background: color-mix(in srgb, var(--ui-tmc-warn) 12%, var(--tmc-surface)); }
.tmc-risk-ic { margin-top: 1px; color: var(--ui-tmc-bad-ink); }
.tmc-risk[data-risk="medium"] .tmc-risk-ic { color: var(--ui-tmc-warn-ink); }
.tmc-fix {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 30px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 500;
  color: color-mix(in srgb, var(--tmc-ink) 88%, transparent);
  background: color-mix(in srgb, var(--tmc-ink) 3%, transparent);
  box-shadow: inset 0 0 0 0.5px var(--tmc-zone-line);
  cursor: pointer;
}
.tmc-fix:hover { background: color-mix(in srgb, var(--tmc-ink) 6%, transparent); }
/* Stacked: the tile above the name, which may wrap, and only the personal-data tag */
.tmc[data-stacked] .tmc-card > .tmc-tile { inset-inline-start: 7px; top: 7px; width: 26px; height: 26px; }
/* Three lines for the name and the detail together */
.tmc[data-stacked] .tmc-head { inset-inline: 7px; top: 37px; height: 45px; overflow: hidden; }
.tmc[data-stacked] .tmc-head > * { flex-shrink: 0; }
.tmc[data-stacked] .tmc-head .tmc-name { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; font-size: 12px; line-height: 15px; white-space: normal; }
.tmc[data-stacked] .tmc-head .tmc-detail { translate: none; font-size: 11px; line-height: 15px; white-space: normal; }
.tmc[data-stacked] .tmc-tray { inset-inline: 5px; bottom: 5px; height: 26px; padding-inline: 4px; }
.tmc[data-stacked] .tmc-fact { display: none; }
.tmc[data-stacked] .tmc-sq { width: 24px; height: 24px; }
/* At the bottom, and above a connector that crosses it */
.tmc[data-stacked] .tmc-tag { inset-inline-start: 6px; top: auto; bottom: 5px; z-index: 1; }
@media (prefers-reduced-motion: reduce) {
  .tmc *, .tmc *::before { animation: none !important; transition: none !important; }
  .tmc-clip, .tmc-glow { display: none; }
}
</style>

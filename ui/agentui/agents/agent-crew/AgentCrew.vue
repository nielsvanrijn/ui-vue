<script lang="ts">
// Card geometry in px – rows are fixed, so changing text never moves a card or a connector
const CARD_W = 208
const COL_GAP = 8
const ROW_GAP = 40
const STACK_GAP = 10
const INDENT = 28
const PORT_X = 21
// A light is eight centred dashes of falling length, so it is brightest in the middle
const SPARK_LEN = 44
const SPARK = Array.from({ length: 8 }, (_, i) => SPARK_LEN * (1 - i / 8))
const SPARK_OVERLAP = 84
const FLOOR_LEAD = 133

const defaultFormatCost = (n: number) => (n > 0 && n < 0.01 ? '<$0.01' : `$${n.toFixed(2)}`)

// Gradient Floor outline for light entering by the top: [share along the edge, depth in px], deeper at the left
const FLOOR_EDGE: [number, number][] = [[-0.15, -40], [1.15, -40], [1.15, 20], [0.92, 26], [0.75, 33], [0.6, 42], [0.45, 54], [0.3, 64], [0.1, 70], [-0.15, 72]]
type Edge = 'top' | 'bottom' | 'left'
function floorShape(edge: Edge, w: number, h: number) {
  const at = ([f, d]: [number, number]) => (edge === 'bottom' ? [w - f * w, h - d] : edge === 'left' ? [d, h - f * h] : [f * w, d])
  const d = `M${FLOOR_EDGE.map(p => at(p).join(' ')).join('L')}Z`
  const axis = edge === 'bottom' ? [0, h + 40, 0, h - 72] : edge === 'left' ? [-40, 0, 72, 0] : [0, -40, 0, 72]
  return { d, axis, box: `0 0 ${w} ${h}` }
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import GlintText from '../_shared/GlintText.vue'
import AgentMark from './AgentMark.vue'
import { clamp01, elapsed, flatten, STATUS, tokens, type CrewAgent, type CrewHandoff, type CrewProject, type CrewSteerAction, type Node } from './crew'

export interface AgentCrewProps {
  /** The lead – its children sit side by side below it, theirs hang under them */
  root: CrewAgent
  /** Each new id runs a light along the connectors; the ones there on mount don't run */
  handoffs?: CrewHandoff[]
  title?: string
  /** A project switcher takes the title's place */
  projects?: CrewProject[]
  /** The chosen project, for v-model:project */
  project?: string
  /** Adds steering to the details – update the agent from your data */
  onSteer?: (agent: CrewAgent, action: CrewSteerAction, message?: string) => void
  formatCost?: (amount: number) => string
}

const props = withDefaults(defineProps<AgentCrewProps>(), {
  handoffs: () => [],
  formatCost: defaultFormatCost,
})
const emit = defineEmits<{
  'update:project': [id: string]
  'select': [agent: CrewAgent]
}>()

const uid = useId()

const nodes = computed(() => flatten(props.root))
const byId = computed(() => new Map(nodes.value.map(n => [n.agent.id, n])))
const counts = computed(() => {
  const all = nodes.value.map(n => n.agent.status)
  return { working: all.filter(s => s === 'active').length, needs: all.filter(s => s === 'waiting').length, total: all.length }
})

/* ---------- Layout ---------- */

const host = ref<HTMLElement>()
const onScreen = useOnScreen(host)
const width = ref(760)
let ro: ResizeObserver | undefined

const hasFooter = (a: CrewAgent) => !!(a.tools?.length || a.last)
const heightOf = (n: Node) => (n.depth <= 1 ? 91 : 83) + (hasFooter(n.agent) ? 24 : 0)

type Box = { x: number, y: number, w: number, h: number }

const layout = computed(() => {
  const W = width.value
  const kids = props.root.children ?? []
  const n = kids.length
  const wide = n > 0 && n <= 4 && W >= n * (170 + INDENT) + (n - 1) * COL_GAP
  const box = new Map<string, Box>()
  let bottom = 0

  if (wide) {
    const cw = Math.min(CARD_W, (W - (n - 1) * COL_GAP) / n - INDENT)
    const col = cw + INDENT
    const x0 = (W - n * col - (n - 1) * COL_GAP) / 2
    const lead = nodes.value[0]!
    const lh = heightOf(lead)
    // The lead sits over the middle of its sub-agents' cards
    const mid = x0 + ((n - 1) * (col + COL_GAP)) / 2
    box.set(lead.agent.id, { x: mid, y: 0, w: cw, h: lh })
    const rowY = lh + ROW_GAP
    kids.forEach((child, i) => {
      const x = x0 + i * (col + COL_GAP)
      const cn = byId.value.get(child.id)!
      const h = heightOf(cn)
      box.set(child.id, { x, y: rowY, w: cw, h })
      // Helpers hang under their sub-agent, a step to the right per level
      let y = rowY + h + STACK_GAP
      const walk = (a: CrewAgent) => a.children?.forEach((c) => {
        const node = byId.value.get(c.id)!
        const ch = heightOf(node)
        box.set(c.id, { x: x + INDENT * (node.depth - 1), y, w: cw, h: ch })
        y += ch + STACK_GAP
        walk(c)
      })
      walk(child)
      bottom = Math.max(bottom, y - STACK_GAP)
    })
  }
  else {
    let y = 0
    for (const node of nodes.value) {
      const h = heightOf(node)
      const x = Math.min(node.depth * INDENT, W * 0.3)
      box.set(node.agent.id, { x, y, w: W - x, h })
      y += h + STACK_GAP
    }
    bottom = y - STACK_GAP
  }

  // Connectors, one per child, from its parent's port
  const links = new Map<string, string>()
  const ports: { key: string, x: number, y: number, color: string }[] = []
  for (const node of nodes.value) {
    if (!node.parent) continue
    const p = box.get(node.parent.agent.id)!
    const c = box.get(node.agent.id)!
    let d: string
    if (wide && node.depth === 1) {
      const r = 8
      const x0 = p.x + p.w / 2
      const y0 = p.y + p.h
      const x1 = c.x + c.w / 2
      const mid = y0 + ROW_GAP / 2
      const dir = Math.sign(x1 - x0)
      d = dir === 0
        ? `M${x0} ${y0}V${c.y}`
        : `M${x0} ${y0}V${mid - r}Q${x0} ${mid} ${x0 + dir * r} ${mid}H${x1 - dir * r}Q${x1} ${mid} ${x1} ${mid + r}V${c.y}`
    }
    else {
      const x0 = p.x + PORT_X
      const y0 = p.y + p.h
      const y1 = c.y + 21
      const r = Math.min(3.5, c.x - x0)
      d = `M${x0} ${y0}V${y1 - r}Q${x0} ${y1} ${x0 + r} ${y1}H${c.x}`
    }
    links.set(node.agent.id, d)
  }
  for (const node of nodes.value) {
    if (!node.agent.children?.length) continue
    const b = box.get(node.agent.id)!
    const centered = wide && node.depth === 0
    ports.push({ key: node.agent.id, x: centered ? b.x + b.w / 2 : b.x + PORT_X, y: b.y + b.h, color: node.color })
  }
  return { wide, box, links, ports, height: Math.max(bottom, 0) }
})

onMounted(() => {
  const el = host.value
  if (!el) return
  width.value = el.clientWidth
  if (typeof ResizeObserver === 'undefined') return
  ro = new ResizeObserver(() => (width.value = el.clientWidth))
  ro.observe(el)
})

/* ---------- Handoffs ---------- */

type Spark = { key: string, d: string, color: string, length: number, reverse: boolean, duration: number }
const sparks = ref<Spark[]>([])
const floors = ref<Record<string, { key: string, edge: Edge }>>({})
const announce = ref('')
const seen = new Set<string>()
const timers: ReturnType<typeof setTimeout>[] = []
const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function chain(id: string) {
  const out: Node[] = []
  let n = byId.value.get(id)
  while (n) {
    out.unshift(n)
    n = n.parent ?? undefined
  }
  return out
}

let measure: SVGPathElement | undefined
function lengthOf(d: string) {
  measure ??= document.createElementNS('http://www.w3.org/2000/svg', 'path')
  measure.setAttribute('d', d)
  return measure.getTotalLength()
}

function run(h: CrewHandoff) {
  const a = chain(h.from)
  const b = chain(h.to)
  if (!a.length || !b.length) return
  const fromName = a.at(-1)!.agent.name
  const toName = b.at(-1)!.agent.name
  announce.value = `${fromName} handed to ${toName}${h.label ? `: ${h.label}` : ''}`
  if (reduced() || !onScreen.value) return
  let common = 0
  while (common < a.length && common < b.length && a[common] === b[common]) common++
  // Up from the sender to the shared parent, then down to the receiver
  const hops: { node: Node, reverse: boolean }[] = [
    ...a.slice(common).reverse().map(node => ({ node, reverse: true })),
    ...b.slice(common).map(node => ({ node, reverse: false })),
  ]
  let at = 0
  hops.forEach((hop, i) => {
    const d = layout.value.links.get(hop.node.agent.id)
    if (!d) return
    const length = lengthOf(d)
    const duration = Math.max(400, length * 2)
    const key = `${h.id}-${i}`
    const spark: Spark = { key, d, color: hop.node.parent?.color ?? hop.node.color, length, reverse: hop.reverse, duration }
    later(at, () => (sparks.value = [...sparks.value, spark]))
    later(at + duration, () => (sparks.value = sparks.value.filter(s => s.key !== key)))
    at += i === hops.length - 1 ? duration : duration - SPARK_OVERLAP
  })
  const last = hops.at(-1)
  // Forward into a child: by its top in the wide tree's first row, by its left side everywhere else
  const edge = !last || last.reverse ? 'bottom' : layout.value.wide && last.node.depth === 1 ? 'top' : 'left'
  later(Math.max(0, at - FLOOR_LEAD), () => (floors.value = { ...floors.value, [h.to]: { key: h.id, edge } }))
}

const floorShapes = computed(() => Object.fromEntries(Object.entries(floors.value).map(([id, f]) => {
  const b = layout.value.box.get(id)
  return [id, b ? floorShape(f.edge, b.w, b.h) : undefined]
})))

function sparkStyle(s: Spark, len: number) {
  const start = SPARK_LEN / 2 + len / 2
  const end = start - (s.length - SPARK_LEN)
  return {
    'strokeDasharray': `${len} ${s.length}`,
    '--acr-from': `${s.reverse ? end : start}`,
    '--acr-to': `${s.reverse ? start : end}`,
    'animationDuration': `${s.duration}ms`,
  }
}

onMounted(() => {
  props.handoffs.forEach(h => seen.add(h.id))
  watch(() => props.handoffs, (list) => {
    for (const h of list) {
      if (seen.has(h.id)) continue
      seen.add(h.id)
      run(h)
    }
  }, { deep: true })
})
onBeforeUnmount(() => {
  ro?.disconnect()
  timers.forEach(clearTimeout)
  clearInterval(clock)
})

/* ---------- Focus and details ---------- */

const focusId = ref<string>()
const openId = ref<string | null>(null)
const cards = ref<Record<string, HTMLElement>>({})
const activeId = computed(() => focusId.value ?? props.root.id)

function focusAt(i: number) {
  const list = nodes.value
  const n = list[Math.min(Math.max(i, 0), list.length - 1)]
  if (!n) return
  focusId.value = n.agent.id
  cards.value[n.agent.id]?.focus()
}
function onKey(e: KeyboardEvent, node: Node) {
  const i = node.index
  const map: Record<string, () => void> = {
    ArrowDown: () => focusAt(i + 1),
    ArrowRight: () => focusAt(i + 1),
    ArrowUp: () => focusAt(i - 1),
    ArrowLeft: () => focusAt(i - 1),
    Home: () => focusAt(0),
    End: () => focusAt(nodes.value.length - 1),
    Enter: () => toggle(node.agent),
    ' ': () => toggle(node.agent),
  }
  const fn = map[e.key]
  if (!fn) return
  e.preventDefault()
  fn()
}
function toggle(agent: CrewAgent) {
  const opening = openId.value !== agent.id
  openId.value = opening ? agent.id : null
  if (opening) emit('select', agent)
}
function setOpen(agent: CrewAgent, open: boolean) {
  if (open) toggle(agent)
  else if (openId.value === agent.id) closeDetails()
}
function closeDetails() {
  const id = openId.value
  openId.value = null
  messaging.value = false
  if (id) requestAnimationFrame(() => cards.value[id]?.focus())
}

// Live usage clock, only while a card's details are open
const now = ref(0)
let clock: ReturnType<typeof setInterval> | undefined
watch(openId, (id) => {
  clearInterval(clock)
  if (!id) return
  now.value = Date.now()
  clock = setInterval(() => (now.value = Date.now()), 1000)
})

const messaging = ref(false)
const message = ref('')
function steer(agent: CrewAgent, action: CrewSteerAction) {
  if (action === 'message') {
    if (!messaging.value) {
      messaging.value = true
      return
    }
    const text = message.value.trim()
    if (!text) return
    props.onSteer?.(agent, 'message', text)
    announce.value = `Sent to ${agent.name}: ${text}`
    message.value = ''
    messaging.value = false
    return
  }
  props.onSteer?.(agent, action)
  const verbs: Record<string, string> = { pause: 'Paused', stop: 'Stopped', resume: 'Resumed', approve: 'Approved', decline: 'Declined', retry: 'Retrying' }
  announce.value = `${verbs[action]} ${agent.name}`
}
function steerActions(a: CrewAgent): { action: CrewSteerAction, label: string, icon: string }[] {
  if (a.status === 'active') return [{ action: 'pause', label: 'Pause', icon: 'i-lucide-pause' }, { action: 'stop', label: 'Stop', icon: 'i-lucide-square' }]
  if (a.status === 'paused') return [{ action: 'resume', label: 'Resume', icon: 'i-lucide-play' }]
  if (a.status === 'waiting') return [{ action: 'approve', label: 'Approve', icon: 'i-lucide-check' }, { action: 'decline', label: 'Decline', icon: 'i-lucide-x' }]
  if (a.status === 'failed') return [{ action: 'retry', label: 'Retry', icon: 'i-lucide-rotate-ccw' }]
  return []
}

function contextOf(a: CrewAgent) {
  const share = clamp01(a.context)
  return { share, label: a.contextLimit ? `${tokens(share * a.contextLimit)} / ${tokens(a.contextLimit)}` : `${Math.round(share * 100)}%` }
}
function barColor(n: Node) {
  const s = clamp01(n.agent.context)
  return s >= 0.95 ? 'var(--acr-failed)' : s >= 0.8 ? 'var(--acr-warn)' : n.color
}
function nameFor(a: CrewAgent) {
  const c = contextOf(a)
  return `${a.name}: ${STATUS[a.status].label}${a.activity ? `, ${a.activity}` : ''}, context ${Math.round(c.share * 100)}%`
}
function usage(a: CrewAgent) {
  const out: string[] = []
  if (a.started != null) out.push(elapsed((a.ended ?? (now.value || a.started)) - a.started))
  if (Number.isFinite(a.cost)) out.push(props.formatCost(a.cost!))
  if (a.contextLimit) out.push(`${contextOf(a).label} tokens`)
  return out
}

const current = computed(() => props.projects?.find(p => p.id === (props.project ?? props.projects?.[0]?.id)))
const projectItems = computed(() => (props.projects ?? []).map(p => ({
  label: p.name,
  type: 'checkbox' as const,
  checked: p.id === current.value?.id,
  project: p,
  onSelect: () => emit('update:project', p.id),
})))

// A new crew rises in and draws its connectors – only then: Chrome replays finished SVG animations on repaint
const crewKey = computed(() => props.root.id + (props.project ?? ''))
const drawing = ref(true)
let drawTimer: ReturnType<typeof setTimeout> | undefined
function draw() {
  drawing.value = true
  clearTimeout(drawTimer)
  drawTimer = setTimeout(() => (drawing.value = false), 1000)
}
onMounted(draw)
watch(crewKey, draw)
onBeforeUnmount(() => clearTimeout(drawTimer))
</script>

<template>
  <div class="acr @container min-w-0 text-[13px] leading-5">
    <header class="mb-4 flex h-7 items-center gap-2">
      <UDropdownMenu v-if="projects?.length" :items="projectItems" :content="{ align: 'start' }" :ui="{ content: 'min-w-64' }">
        <button type="button" class="acr-proj -ml-2 inline-flex h-7 min-w-0 max-w-[60%] items-center gap-1.5 rounded-md pr-1.5 pl-2 text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <UIcon name="i-lucide-folder" class="acr-folder acr-dim size-3.5 shrink-0" />
          <span class="truncate">{{ current?.name ?? title }}</span>
          <UIcon name="i-hugeicons-arrow-down-01" class="acr-dim size-3 shrink-0" />
        </button>
        <template #item-trailing="{ item }">
          <span class="flex items-center gap-2 text-xs">
            <span v-if="item.project.needsYou" class="acr-c-waiting">{{ item.project.needsYou }} need you</span>
            <span v-if="item.project.working" class="acr-c-active">{{ item.project.working }} working</span>
          </span>
        </template>
      </UDropdownMenu>
      <h3 v-else-if="title" class="acr-fg m-0 flex min-w-0 items-center gap-1.5 text-[13px] leading-5 font-medium">
        <UIcon name="i-lucide-folder" class="acr-folder acr-dim size-3.5 shrink-0" />
        <span class="truncate">{{ title }}</span>
      </h3>
      <span class="acr-dim ml-auto flex shrink-0 items-center gap-2.5 text-xs leading-4 tabular-nums">
        <span v-if="counts.needs" class="acr-c-waiting">{{ counts.needs }} need{{ counts.needs === 1 ? 's' : '' }} you</span>
        <span v-if="counts.working" class="acr-c-active">{{ counts.working }} working</span>
        <span>{{ counts.total }} agents</span>
      </span>
    </header>

    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <div ref="host">
      <div :key="crewKey" class="acr-crew relative" :style="{ height: `${layout.height}px` }" role="tree" :aria-label="title ?? 'Agent crew'">
        <svg class="pointer-events-none absolute inset-0 overflow-visible" :width="width" :height="layout.height" aria-hidden="true">
          <path
            v-for="n in nodes.slice(1)"
            :key="n.agent.id"
            class="acr-link"
            fill="none"
            stroke-width="1.5"
            :data-draw="drawing || undefined"
            :data-on="n.agent.status === 'active' || undefined"
            :d="layout.links.get(n.agent.id)"
            :style="{ '--acr-c': n.parent!.color }"
            pathLength="1"
          />
          <g v-for="s in sparks" :key="s.key" fill="none" :style="{ '--acr-c': s.color }">
            <path
              v-for="len in SPARK"
              :key="len"
              class="acr-spark"
              :d="s.d"
              stroke-width="1.5"
              :style="sparkStyle(s, len)"
            />
          </g>
        </svg>

        <UPopover
          v-for="n in nodes"
          :key="n.agent.id"
          :open="openId === n.agent.id"
          :content="{ side: 'bottom', align: 'start', sideOffset: 8, collisionPadding: 12 }"
          :ui="{ content: 'w-(--reka-popover-trigger-width) min-w-60 p-0' }"
          @update:open="setOpen(n.agent, $event)"
        >
          <div
            :ref="(el) => { if (el) cards[n.agent.id] = el as HTMLElement }"
            class="acr-card absolute flex cursor-pointer flex-col gap-1.5 overflow-hidden rounded-lg px-2.5 pt-2.5 pb-[9px] text-left outline-none transition-[left,top,width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:ring-2 focus-visible:ring-primary"
            :style="{
              left: `${layout.box.get(n.agent.id)!.x}px`,
              top: `${layout.box.get(n.agent.id)!.y}px`,
              width: `${layout.box.get(n.agent.id)!.w}px`,
              height: `${layout.box.get(n.agent.id)!.h}px`,
              animationDelay: `${n.index * 40}ms`,
              '--acr-c': n.color,
            }"
            role="treeitem"
            :aria-level="n.depth + 1"
            aria-haspopup="dialog"
            :aria-expanded="openId === n.agent.id"
            :aria-label="nameFor(n.agent)"
            :tabindex="activeId === n.agent.id ? 0 : -1"
            :data-status="n.agent.status"
            @focus="focusId = n.agent.id"
            @keydown="onKey($event, n)"
          >
            <span
              v-if="floors[n.agent.id]"
              :key="floors[n.agent.id]!.key"
              class="acr-floor pointer-events-none absolute inset-0"
              :data-edge="floors[n.agent.id]!.edge"
            >
              <svg
                v-if="floorShapes[n.agent.id]"
                class="acr-floor-glow absolute inset-0 size-full overflow-visible"
                :viewBox="floorShapes[n.agent.id]!.box"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient :id="`${uid}-f${n.index}`" gradientUnits="userSpaceOnUse" :x1="floorShapes[n.agent.id]!.axis[0]" :y1="floorShapes[n.agent.id]!.axis[1]" :x2="floorShapes[n.agent.id]!.axis[2]" :y2="floorShapes[n.agent.id]!.axis[3]">
                    <stop offset="0.3" stop-color="var(--acr-floor-1)" />
                    <stop offset="0.6" stop-color="var(--acr-floor-2)" />
                    <stop offset="1" stop-color="var(--acr-floor-3)" />
                  </linearGradient>
                </defs>
                <path :d="floorShapes[n.agent.id]!.d" :fill="`url(#${uid}-f${n.index})`" />
                <path class="acr-floor-light" :d="floorShapes[n.agent.id]!.d" fill="#fff" />
              </svg>
            </span>

            <!-- Name, model, status -->
            <div class="relative flex items-center gap-2" :class="n.depth <= 1 ? 'h-[30px]' : 'h-[22px]'">
              <span class="acr-tile grid size-[22px] shrink-0 place-items-center rounded-md">
                <UIcon v-if="n.agent.icon" :name="n.agent.icon" class="size-3.5" :style="{ color: n.color }" />
                <AgentMark v-else :id="n.agent.id" :size="12" :color="n.color" :working="n.agent.status === 'active'" />
              </span>
              <span class="flex min-w-0 flex-1 flex-col">
                <span class="acr-fg truncate text-[13px] leading-4 font-medium" :title="n.agent.name">{{ n.agent.name }}</span>
                <span v-if="n.depth <= 1" class="acr-dim truncate text-[11px] leading-[14px]">{{ n.agent.model }}</span>
              </span>
              <span
                class="acr-badge inline-flex h-[18px] shrink-0 items-center gap-1 rounded text-[11px] leading-4 font-medium"
                :class="n.depth <= 1 ? 'self-start pr-1.5 pl-1' : 'w-[18px] justify-center'"
                :data-status="n.agent.status"
              >
                <span v-if="n.agent.status === 'active'" class="acr-spin size-3">
                  <svg class="block size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
                    <circle cx="12" cy="12" r="8.5" stroke-opacity="0.25" />
                    <path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" stroke-linecap="round" />
                  </svg>
                </span>
                <UIcon v-else-if="n.agent.status === 'done'" name="i-hugeicons-tick-02" class="size-3" />
                <UIcon v-else-if="n.agent.status === 'failed'" name="i-lucide-x" class="size-3" />
                <UIcon v-else-if="n.agent.status === 'paused'" name="i-lucide-pause" class="size-3" />
                <UIcon v-else-if="n.agent.status === 'waiting'" name="i-hugeicons-clock-01" class="size-3" />
                <svg v-else class="size-3" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.5" fill="currentColor" /></svg>
                <span v-if="n.depth <= 1">{{ STATUS[n.agent.status].label }}</span>
              </span>
            </div>

            <!-- Activity -->
            <p
              class="relative m-0 truncate text-xs leading-4"
              :class="n.agent.status === 'waiting' && 'acr-c-waiting'"
              :title="n.agent.activity"
            >
              <GlintText v-if="n.agent.status === 'active'" class="acr-shine">{{ n.agent.activity }}</GlintText>
              <template v-else>{{ n.agent.activity }}</template>
            </p>

            <!-- Context -->
            <div class="relative flex h-3.5 items-center gap-2">
              <span class="acr-track relative h-[3px] min-w-0 flex-1 overflow-hidden rounded-xs">
                <i
                  class="acr-bar absolute inset-0 rounded-xs"
                  :style="{ translate: `${(contextOf(n.agent).share - 1) * 100}% 0`, background: barColor(n) }"
                />
              </span>
              <span class="acr-dim shrink-0 text-[11px] leading-[14px] tabular-nums" :style="contextOf(n.agent).share >= 0.8 ? { color: barColor(n) } : undefined">{{ contextOf(n.agent).label }}</span>
            </div>

            <!-- Tools and the last handoff -->
            <div v-if="hasFooter(n.agent)" class="relative flex h-[18px] min-w-0 items-center gap-2 pt-0.5">
              <span v-if="n.agent.tools?.length" class="flex shrink-0">
                <span
                  v-for="(t, ti) in (n.agent.tools.length > 4 ? n.agent.tools.slice(0, 3) : n.agent.tools)"
                  :key="t.name"
                  class="acr-tile acr-fg grid size-4 place-items-center rounded"
                  :class="ti > 0 && '-ml-1'"
                  :title="t.name"
                >
                  <UIcon :name="t.icon ?? 'i-lucide-wrench'" class="size-2.5" :style="t.color ? { color: t.color } : undefined" />
                </span>
                <span v-if="n.agent.tools.length > 4" class="acr-tile -ml-1 grid h-4 place-items-center rounded px-1 text-[10px]">+{{ n.agent.tools.length - 3 }}</span>
              </span>
              <span v-if="n.agent.last" class="acr-dim flex min-w-0 flex-1 items-center gap-1 text-[11px] leading-[14px]" :title="`${n.agent.last.from}: ${n.agent.last.text}`">
                <UIcon name="i-lucide-corner-down-right" class="acr-last size-[11px] shrink-0" />
                <b class="acr-text max-w-[60%] shrink-0 truncate font-medium">{{ n.agent.last.from }}</b>
                <span class="min-w-0 truncate">{{ n.agent.last.text }}</span>
              </span>
            </div>
          </div>

          <template #content>
            <div class="grid gap-3 p-3 text-[13px] text-muted" :aria-label="n.agent.name">
              <div class="flex items-center gap-2">
                <AgentMark :id="n.agent.id" :size="12" :color="n.color" />
                <span class="min-w-0 flex-1 truncate text-[13px] font-medium text-highlighted">{{ n.agent.name }}</span>
                <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="xs" aria-label="Close" @click="closeDetails" />
              </div>
              <div v-if="n.agent.task" class="grid gap-0.5">
                <span class="text-xs text-dimmed">Asked</span>
                <span class="text-default">{{ n.agent.task }}</span>
              </div>
              <div v-if="n.agent.model" class="flex items-center gap-1.5">
                <UIcon :name="n.agent.modelIcon ?? 'i-lucide-cpu'" class="size-3.5 text-dimmed" />
                <span class="text-default">{{ n.agent.model }}</span>
              </div>
              <div v-if="usage(n.agent).length" class="flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
                <span v-for="u in usage(n.agent)" :key="u">{{ u }}</span>
              </div>
              <div v-if="n.agent.tools?.length" class="flex flex-wrap gap-1">
                <span v-for="t in n.agent.tools" :key="t.name" class="inline-flex items-center gap-1 rounded-md bg-elevated px-1.5 py-0.5 text-xs text-default">
                  <UIcon :name="t.icon ?? 'i-lucide-wrench'" class="size-3" :style="t.color ? { color: t.color } : undefined" />{{ t.name }}
                </span>
              </div>
              <p v-if="n.agent.last" class="m-0">
                <span class="text-dimmed">From</span> <span class="font-medium text-default">{{ n.agent.last.from }}</span>: {{ n.agent.last.text }}
              </p>
              <template v-if="onSteer">
                <form v-if="messaging" class="flex gap-1.5" @submit.prevent="steer(n.agent, 'message')" @keydown.esc.stop.prevent="messaging = false">
                  <UInput v-model="message" size="sm" placeholder="A short instruction…" class="min-w-0 flex-1" autofocus :aria-label="`Message ${n.agent.name}`" />
                  <UButton type="submit" icon="i-lucide-arrow-up" size="sm" color="neutral" aria-label="Send" />
                </form>
                <div class="flex flex-wrap gap-1.5">
                  <UButton v-if="!messaging" label="Message" icon="i-lucide-message-square" size="xs" color="neutral" variant="outline" @click="steer(n.agent, 'message')" />
                  <UButton
                    v-for="s in steerActions(n.agent)"
                    :key="s.action"
                    :label="s.label"
                    :icon="s.icon"
                    size="xs"
                    color="neutral"
                    variant="outline"
                    @click="steer(n.agent, s.action)"
                  />
                </div>
              </template>
            </div>
          </template>
        </UPopover>

        <!-- Ports sit on top of the cards' edges -->
        <svg class="pointer-events-none absolute inset-0 overflow-visible" :width="width" :height="layout.height" aria-hidden="true">
          <circle
            v-for="p in layout.ports"
            :key="p.key"
            :cx="p.x"
            :cy="p.y"
            r="3"
            class="acr-port"
            :style="{ '--acr-c': p.color }"
          />
        </svg>
      </div>
    </div>
  </div>
</template>

<style>
.acr {
  --acr-fg: #000;
  --acr-card: #fff;
  --acr-lead: rgb(0 96 226 / 0.78);
  --acr-chip: rgb(0 0 0 / 0.06);
  --acr-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --acr-active: rgb(0 109 203 / 0.95);
  --acr-active-bg: rgb(0 143 245 / 0.098);
  --acr-done: rgb(0 125 46 / 0.88);
  --acr-done-bg: rgb(0 164 51 / 0.098);
  --acr-waiting: rgb(178 94 0);
  --acr-waiting-bg: rgb(255 156 0 / 0.16);
  --acr-failed: #c4320a;
  --acr-failed-bg: rgb(240 68 56 / 0.08);
  --acr-warn: rgb(242 138 46);
  --acr-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  --acr-shine: color-mix(in srgb, var(--acr-fg) 61%, transparent);
  color: var(--acr-shine);
}
.dark .acr {
  --acr-fg: #fff;
  --acr-card: rgb(28 28 30);
  --acr-lead: rgb(77 141 255 / 0.85);
  --acr-chip: rgb(255 255 255 / 0.07);
  --acr-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --acr-active: rgb(108 188 255);
  --acr-active-bg: rgb(79 176 254 / 0.14);
  --acr-done: rgb(111 211 152);
  --acr-done-bg: rgb(70 200 120 / 0.14);
  --acr-waiting: rgb(255 179 92);
  --acr-waiting-bg: rgb(255 170 60 / 0.16);
  --acr-failed: #ff8a7a;
  --acr-failed-bg: rgb(255 107 95 / 0.14);
  --acr-warn: rgb(242 161 92);
  --acr-shine: color-mix(in srgb, var(--acr-fg) 62%, transparent);
}
.acr-fg { color: var(--acr-fg); }
.acr-text { color: var(--acr-shine); }
.acr-dim { color: color-mix(in srgb, var(--acr-fg) 46%, transparent); }
.acr-c-active { color: var(--acr-active); }
.acr-c-waiting { color: var(--acr-waiting); }
.acr-proj { color: var(--acr-fg); --icon-stroke: 1.8; }
.acr-folder { --icon-stroke: 1.6; }
.acr-last { --icon-stroke: 1.8; }
.acr-proj:hover { background: var(--acr-chip); }
.acr-card, .acr-tile { background: var(--acr-card); box-shadow: var(--acr-shadow); }
.acr-card { animation: acr-in 380ms var(--acr-ease) backwards; transition: box-shadow 0.2s; }
.acr-card:hover { box-shadow: var(--acr-shadow), 0 0 0 1px color-mix(in srgb, var(--acr-fg) 10%, transparent); }
.acr-track { background: var(--acr-chip); }
.acr-bar { transition: translate 0.7s var(--acr-ease), background-color 0.4s; }

.acr-badge { background: var(--acr-chip); --icon-stroke: 2; }
.acr-badge[data-status="done"] { --icon-stroke: 2.4; }
.acr-badge[data-status="active"] { color: var(--acr-active); background: var(--acr-active-bg); }
.acr-badge[data-status="done"] { color: var(--acr-done); background: var(--acr-done-bg); }
.acr-badge[data-status="waiting"] { color: var(--acr-waiting); background: var(--acr-waiting-bg); }
.acr-badge[data-status="failed"] { color: var(--acr-failed); background: var(--acr-failed-bg); }
.acr-spin { animation: acr-spin 0.9s linear infinite; }

/* Connectors take half the agent's color over the card color; a working child's lights up */
.acr-link {
  stroke: color-mix(in srgb, var(--acr-c) 50%, var(--acr-card));
  opacity: 0.55;
  transition: opacity 0.4s var(--acr-ease);
}
.acr-link[data-on] { opacity: 1; }
.acr-link[data-draw] { animation: acr-draw 700ms var(--acr-ease) 120ms backwards; }
.acr-port { fill: var(--acr-card); stroke: color-mix(in srgb, var(--acr-c) 50%, var(--acr-card)); stroke-width: 1.5; }

.acr-spark {
  stroke: var(--acr-c);
  stroke-opacity: 0.2;
  filter: drop-shadow(0 0 1.5px color-mix(in srgb, var(--acr-c) 30%, transparent));
  animation: acr-run linear both;
  animation-timing-function: cubic-bezier(0.45, 0, 0.3, 1);
}

/* Gradient Floor: the agent's color rises from the edge the light came in by and fades */
.acr-floor {
  --acr-floor-1: color-mix(in srgb, var(--acr-c) 30%, rgb(255 255 255 / 0.35));
  --acr-floor-2: color-mix(in srgb, var(--acr-c) 50%, transparent);
  --acr-floor-3: color-mix(in srgb, var(--acr-c) 38%, rgb(0 0 0 / 0.11));
  border-radius: inherit;
  overflow: hidden;
  opacity: 0;
  animation: acr-floor 950ms both;
}
.acr-floor-glow {
  opacity: 0.65;
  filter: blur(14px);
  transform-origin: 50% 0;
  animation: acr-floor-grow 950ms cubic-bezier(0.55, 0, 0.45, 1) both;
}
.acr-floor[data-edge="bottom"] .acr-floor-glow { transform-origin: 50% 100%; }
.acr-floor[data-edge="left"] .acr-floor-glow { transform-origin: 0 50%; animation-name: acr-floor-grow-x; }
.acr-floor-light { opacity: 0.16; mix-blend-mode: plus-lighter; transform: scale(0.8); transform-origin: 50% 0; }

.acr-shine {
  --glint-base: 0.61;
  --glint-edge: 15%;
  --glint-size: 2.6;
  --glint-from: -1.6;
  --glint-ms: 2s;
  width: 100%;
  color: var(--acr-fg);
}
.dark .acr-shine { --glint-base: 0.62; }

@keyframes acr-spin { to { transform: rotate(360deg); } }
@keyframes acr-draw {
  from { stroke-dasharray: 1; stroke-dashoffset: 1; }
  to { stroke-dasharray: 1; stroke-dashoffset: 0; }
}
@keyframes acr-in {
  from { opacity: 0; transform: translateY(5px); }
  to { opacity: 1; transform: none; }
}
@keyframes acr-run {
  from { stroke-dashoffset: var(--acr-from); }
  to { stroke-dashoffset: var(--acr-to); }
}
@keyframes acr-floor {
  0% { opacity: 1; }
  30% { opacity: 1; animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1); }
  100% { opacity: 0; }
}
@keyframes acr-floor-grow {
  from { transform: none; }
  to { transform: scale(1.08, 2); }
}
@keyframes acr-floor-grow-x {
  from { transform: none; }
  to { transform: scale(2, 1.08); }
}
@media (prefers-reduced-motion: reduce) {
  .acr-link[data-draw], .acr-card, .acr-floor, .acr-spin { animation: none; }
  .acr-floor { display: none; }
  .acr-card, .acr-link, .acr-bar { transition: none; }
}
</style>

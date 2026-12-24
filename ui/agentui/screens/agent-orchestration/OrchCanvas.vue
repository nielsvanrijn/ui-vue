<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import AoChip from './AoChip.vue'
import AoMark from './AoMark.vue'
import { CARD_H, CARD_W, STATUS_LABEL, dotOf, dur, linkPath, money, type AoAgent, type AoFigures, type AoNode, type AoTool, layoutTree } from './orchestration'

const props = defineProps<{
  agents: AoAgent[]
  figures: Map<string, AoFigures>
  tools: Map<string, AoTool>
  selected: string | null
  /** Width the agent panel takes on the right, so the view glides clear of it */
  cover: number
  /** Flows run along the connectors to running agents */
  flowing: boolean
  loading?: boolean
  empty?: boolean
  startLabel: string
}>()
const emit = defineEmits<{ open: [id: string], start: [] }>()

const tree = computed(() => layoutTree(props.agents))
const nodeOf = (id: string | null | undefined) => (id ? tree.value.nodes.get(id) : undefined)

// The selected agent's branch stays bright, the rest fades
const branch = computed(() => {
  const n = nodeOf(props.selected)
  if (!n) return null
  const ids = new Set<string>()
  const walk = (x: AoNode) => {
    ids.add(x.agent.id)
    x.children.forEach(walk)
  }
  walk(n)
  return ids
})

interface Link { id: string, d: string, muted: boolean, flow: boolean, dim: boolean }
const links = computed<Link[]>(() => {
  const out: Link[] = []
  for (const n of tree.value.order) {
    if (!n.parent) continue
    const s = n.agent.status
    out.push({
      id: n.agent.id,
      d: linkPath(n.parent, n),
      muted: !!props.loading || s === 'queued' || (s === 'stopped' && n.agent.start == null),
      flow: !props.loading && s === 'running',
      dim: !!branch.value && !branch.value.has(n.agent.id),
    })
  }
  return out
})
const dots = computed(() => tree.value.order.filter(n => n.children.length).map(n => ({ id: n.agent.id, ...dotOf(n), dim: !!branch.value && !branch.value.has(n.agent.id) })))

// --- View: pan and zoom
const vp = ref<HTMLElement>()
const view = ref({ x: 82, y: 82, k: 0.7 })
const gliding = ref(false)
const size = ref({ w: 1160, h: 574 })
let glideTimer: ReturnType<typeof setTimeout> | undefined
// Until the view is moved by hand, it follows the stage's size (e.g. into full screen)
let auto = true
function glide(next: { x: number, y: number, k: number }, animate = true, fromPlace = false) {
  if (!fromPlace) auto = false
  gliding.value = animate && !reduced
  view.value = next
  clearTimeout(glideTimer)
  if (gliding.value) glideTimer = setTimeout(() => (gliding.value = false), 460)
}
const MIN_K = 0.25
const MAX_K = 2
const clampK = (k: number) => Math.min(MAX_K, Math.max(MIN_K, k))
function zoomAt(k: number, cx = size.value.w / 2, cy = size.value.h / 2, animate = true) {
  const { x, y, k: k0 } = view.value
  const k1 = clampK(k)
  glide({ k: k1, x: cx - ((cx - x) / k0) * k1, y: cy - ((cy - y) / k0) * k1 }, animate)
}
const zoomIn = () => zoomAt(Math.round(view.value.k * 10 + 1) / 10)
const zoomOut = () => zoomAt(Math.round(view.value.k * 10 - 1) / 10)
const zoomReset = () => zoomAt(1)
function place(fit: boolean, animate = false) {
  const { width, height } = tree.value
  if (!width) return
  const { w, h } = size.value
  const usable = w - props.cover
  let k = Math.min(1, (usable - 160) / width)
  if (fit) k = Math.min(k, (h - 140) / (height + 26))
  // Opens at 70% or more, 60% on a narrow stage, with the orchestrator in the middle
  else k = usable <= 640 ? 0.6 : Math.max(0.7, Math.floor(k * 10) / 10)
  k = clampK(k)
  const root = tree.value.root
  const x = !fit && root ? usable / 2 - (root.x + CARD_W / 2) * k : (usable - width * k) / 2
  const tall = height * k + 140 > h
  const y = tall && !fit ? Math.round(82 - (0.7 - k) * 20) : Math.max(48, (h - 40 - height * k) / 2 + 14)
  glide({ x, y, k }, animate, !fit)
}
const fit = () => place(true, true)

/** Moves the view so the card is in sight, clear of the agent panel */
function reveal(id: string, center = false) {
  const n = nodeOf(id)
  if (!n) return
  const { x, y, k } = view.value
  const right = size.value.w - props.cover - 24
  const left = 24
  const top = 64
  const bottom = size.value.h - 64
  const cx = x + n.x * k
  const cy = y + n.y * k
  const w = CARD_W * k
  const h = CARD_H * k
  let nx = x
  let ny = y
  if (center) {
    nx = (left + right) / 2 - (n.x + CARD_W / 2) * k
    ny = (top + bottom) / 2 - (n.y + CARD_H / 2) * k
  }
  else {
    if (cx + w > right) nx = x - (cx + w - right)
    if (cx + (nx - x) < left) nx = x + (left - cx)
    if (cy + h > bottom) ny = y - (cy + h - bottom)
    if (cy + (ny - y) < top) ny = y + (top - cy)
  }
  if (nx !== x || ny !== y) glide({ x: nx, y: ny, k })
}

// Glide when the panel opens
watch(() => [props.selected, props.cover] as const, ([id]) => {
  if (id) nextTick(() => reveal(id))
})

// --- Pointer
let drag: { id: number, sx: number, sy: number, x: number, y: number, moved: boolean } | null = null
let suppressClick = false
const panning = ref(false)
function onPointerDown(e: PointerEvent) {
  if (e.button !== 0 || (e.target as HTMLElement).closest('.ao-tb, .ao-empty-canvas')) return
  drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: view.value.x, y: view.value.y, moved: false }
  activated = true
}
function onPointerMove(e: PointerEvent) {
  if (!drag || drag.id !== e.pointerId) return
  const dx = e.clientX - drag.sx
  const dy = e.clientY - drag.sy
  if (!drag.moved && Math.hypot(dx, dy) < 4) return
  if (!drag.moved) {
    drag.moved = true
    panning.value = true
    vp.value?.setPointerCapture(e.pointerId)
  }
  // The stage may be scaled down: move in its own pixels
  const s = scaleOf()
  glide({ ...view.value, x: drag.x + dx / s, y: drag.y + dy / s }, false)
}
function onPointerUp(e: PointerEvent) {
  if (!drag || drag.id !== e.pointerId) return
  suppressClick = drag.moved
  drag = null
  panning.value = false
}
function scaleOf() {
  const el = vp.value
  if (!el || !el.offsetWidth) return 1
  return el.getBoundingClientRect().width / el.offsetWidth || 1
}

let activated = false
function onWheel(e: WheelEvent) {
  const s = scaleOf()
  if (e.ctrlKey || e.metaKey) {
    e.preventDefault()
    const r = vp.value!.getBoundingClientRect()
    zoomAt(view.value.k * Math.exp(-e.deltaY * 0.01), (e.clientX - r.left) / s, (e.clientY - r.top) / s, false)
    return
  }
  const page = document.scrollingElement
  const scrolls = !!page && page.scrollHeight > window.innerHeight + 1
  if (scrolls && !activated) return
  e.preventDefault()
  glide({ ...view.value, x: view.value.x - e.deltaX / s, y: view.value.y - e.deltaY / s }, false)
}

// --- Focus: one Tab stop, the arrows follow the tree
const focusId = ref<string | null>(null)
const tabStop = computed(() => (nodeOf(focusId.value) ? focusId.value : props.selected && nodeOf(props.selected) ? props.selected : tree.value.root?.agent.id ?? null))
const cardEls = new Map<string, HTMLElement>()
function setCard(id: string, el: unknown) {
  if (el instanceof HTMLElement) cardEls.set(id, el)
  else cardEls.delete(id)
}
function focusCard(id: string) {
  focusId.value = id
  reveal(id)
  nextTick(() => cardEls.get(id)?.focus({ preventScroll: true }))
}
/** The nearest card in a direction, by the centres */
function nearest(from: AoNode, dir: 'left' | 'right' | 'down') {
  let best: AoNode | undefined
  let bestD = Infinity
  const fx = from.x + CARD_W / 2
  const fy = from.y + CARD_H / 2
  for (const n of tree.value.order) {
    if (n === from) continue
    const dx = n.x + CARD_W / 2 - fx
    const dy = n.y + CARD_H / 2 - fy
    const ok = dir === 'left' ? dx < -1 : dir === 'right' ? dx > 1 : dy > 1
    if (!ok) continue
    const d = dir === 'down' ? dy + Math.abs(dx) * 2 : Math.abs(dx) + Math.abs(dy) * 2
    if (d < bestD) {
      bestD = d
      best = n
    }
  }
  return best
}
function onKey(e: KeyboardEvent) {
  const cur = nodeOf(tabStop.value)
  if (!cur) return
  if (e.altKey && e.key.startsWith('Arrow')) {
    e.preventDefault()
    const step = e.shiftKey ? 240 : 60
    const d = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key] ?? [0, 0]
    glide({ ...view.value, x: view.value.x + d[0]!, y: view.value.y + d[1]! })
    return
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return
  let next: AoNode | undefined
  const sibs = cur.parent?.children ?? []
  const i = sibs.indexOf(cur)
  switch (e.key) {
    case 'ArrowUp': next = cur.parent; break
    case 'ArrowDown': next = cur.children[0] ?? nearest(cur, 'down'); break
    case 'ArrowLeft': next = i > 0 ? sibs[i - 1] : nearest(cur, 'left'); break
    case 'ArrowRight': next = i >= 0 && i < sibs.length - 1 ? sibs[i + 1] : nearest(cur, 'right'); break
    case 'Home': next = tree.value.root; break
    case 'End': next = tree.value.order.at(-1); break
    case 'Enter':
    case ' ':
      e.preventDefault()
      emit('open', cur.agent.id)
      return
    default: return
  }
  e.preventDefault()
  if (next) focusCard(next.agent.id)
}
function onCardClick(id: string) {
  if (suppressClick) {
    suppressClick = false
    return
  }
  focusId.value = id
  emit('open', id)
}
function onCardFocus(id: string) {
  focusId.value = id
}

// --- Toolbar: one stop per button, arrows move between them
const tbEls = ref<HTMLButtonElement[]>([])
function onTbKey(e: KeyboardEvent) {
  const list = tbEls.value.filter(Boolean)
  const i = list.indexOf(document.activeElement as HTMLButtonElement)
  if (i < 0) return
  const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: list.length - 1 }[e.key]
  if (to == null) return
  e.preventDefault()
  list[(to + list.length) % list.length]?.focus()
}
let runIdx = -1
function nextRunning() {
  const running = tree.value.order.filter(n => n.agent.status === 'running' || n.agent.status === 'waiting')
  if (!running.length) return
  runIdx = (runIdx + 1) % running.length
  const id = running[runIdx]!.agent.id
  focusId.value = id
  reveal(id, true)
}

/** + / - / ⇧1 anywhere in the screen, except while typing */
function onShortcut(e: KeyboardEvent) {
  const t = e.target as HTMLElement
  if (t.closest('input, textarea, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === '+' || e.key === '=') zoomIn()
  else if (e.key === '-' || e.key === '_') zoomOut()
  else if (e.key === '!' && e.shiftKey) fit()
  else return
  e.preventDefault()
}

// --- Flow along the connectors to running agents
const uid = useId()
const flowEls = shallowRef(new Map<string, { path: SVGPathElement, line: SVGPathElement, grad: SVGLinearGradientElement }>())
function setFlow(id: string, part: 'path' | 'line' | 'grad', el: unknown) {
  const m = flowEls.value
  const cur = m.get(id) ?? ({} as { path: SVGPathElement, line: SVGPathElement, grad: SVGLinearGradientElement })
  if (el) (cur as Record<string, unknown>)[part] = el
  else {
    m.delete(id)
    return
  }
  m.set(id, cur)
}
const SEG = 46
const PERIOD = 1700
let raf = 0
let clockT = 0
let last = 0
let reduced = false
function frame(t: number) {
  raf = requestAnimationFrame(frame)
  if (props.flowing) clockT += Math.min(64, t - (last || t))
  last = t
  let i = 0
  for (const [, f] of flowEls.value) {
    if (!f.path || !f.line || !f.grad) continue
    const L = f.path.getTotalLength()
    if (!L) continue
    const p = ((clockT + i++ * 530) % PERIOD) / PERIOD
    const head = p * (L + SEG)
    const a = Math.max(0, head - SEG)
    const b = Math.min(L, head)
    const pa = f.path.getPointAtLength(a)
    const pb = f.path.getPointAtLength(b)
    f.grad.setAttribute('x1', String(pa.x))
    f.grad.setAttribute('y1', String(pa.y))
    f.grad.setAttribute('x2', String(pb.x + 0.01))
    f.grad.setAttribute('y2', String(pb.y + 0.01))
    f.line.setAttribute('stroke-dasharray', `0 ${a} ${Math.max(0, b - a)} ${L + SEG}`)
  }
}

let ro: ResizeObserver | undefined
let placed = false
onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const el = vp.value!
  el.addEventListener('wheel', onWheel, { passive: false })
  ro = new ResizeObserver(() => {
    const was = size.value.w
    size.value = { w: el.offsetWidth, h: el.offsetHeight }
    if (!el.offsetWidth) return
    if (!placed || (auto && was !== el.offsetWidth)) {
      placed = true
      place(false)
    }
  })
  ro.observe(el)
  if (!reduced) raf = requestAnimationFrame(frame)
})
onBeforeUnmount(() => {
  vp.value?.removeEventListener('wheel', onWheel)
  ro?.disconnect()
  cancelAnimationFrame(raf)
  clearTimeout(glideTimer)
})
// A new tree (another run, loading → data) opens at its start view
watch(() => tree.value.width, () => {
  if (placed) place(false)
})

const nodes = computed(() => tree.value.order)
const label = (n: AoNode) => {
  const a = n.agent
  const by = n.parent ? `, started by ${n.parent.agent.name}` : ''
  return `${a.name}, ${a.role}, ${STATUS_LABEL[a.status]}${by}`
}
const toolTitle = (a: AoAgent) => (a.tools ?? []).map(t => props.tools.get(t)?.label ?? t).join(', ')

defineExpose({ focusCard, reveal })
</script>

<template>
  <div
    ref="vp"
    class="ao-vp"
    :data-panning="panning || undefined"
    :data-flowing="flowing || undefined"
    :style="{ backgroundSize: `${40 * view.k}px ${40 * view.k}px`, backgroundPosition: `${view.x}px ${view.y}px` }"
    role="group"
    aria-label="Agent tree"
    aria-roledescription="canvas"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @keydown="onShortcut"
  >
    <div v-if="!empty" class="ao-world" :data-glide="gliding || undefined" :style="{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }">
      <svg class="ao-links" aria-hidden="true">
        <g v-for="l in links" :key="l.id" :data-muted="l.muted || undefined" :data-dim="l.dim || undefined">
          <path :ref="el => l.flow && setFlow(l.id, 'path', el)" class="ao-link" :d="l.d" />
          <g v-if="l.flow && !reduced" class="ao-flow">
            <defs>
              <linearGradient :id="`${uid}-${l.id}`" :ref="el => setFlow(l.id, 'grad', el)" gradientUnits="userSpaceOnUse">
                <stop offset="0%" class="ao-flow__stop" stop-opacity="0" />
                <stop offset="100%" class="ao-flow__stop" stop-opacity="1" />
              </linearGradient>
            </defs>
            <path :ref="el => setFlow(l.id, 'line', el)" class="ao-flow__line" :d="l.d" :stroke="`url(#${uid}-${l.id})`" stroke-dasharray="0 9999" />
          </g>
        </g>
        <circle v-for="d in dots" :key="d.id" class="ao-dot" :data-muted="loading || undefined" :data-dim="d.dim || undefined" :cx="d.x" :cy="d.y" r="3.5" />
      </svg>

      <div class="ao-cards" role="tree" aria-label="Agents" :aria-busy="loading || undefined" @keydown="onKey">
        <template v-if="loading">
          <div v-for="n in nodes" :key="n.agent.id" class="ao-card ao-card--skeleton" :style="{ left: `${n.x}px`, top: `${n.y}px` }" aria-hidden="true">
            <Skeleton class="ao-card__role-sk" :width="54" :height="20" :radius="5" />
            <span class="ao-card__head"><Skeleton :width="24" :height="24" :radius="7" /><Skeleton class="flex-1" width="auto" :height="10" :radius="5" /><Skeleton :width="58" :height="20" :radius="5" /></span>
            <Skeleton :line="18" :width="190" :height="8" :radius="4" />
            <span class="ao-card__well"><Skeleton :width="20" :height="20" :radius="5" /><Skeleton :width="80" :height="8" :radius="4" /><span class="flex-1" /><Skeleton :width="56" :height="8" :radius="4" /></span>
          </div>
        </template>
        <template v-else>
          <div
            v-for="n in nodes"
            :key="n.agent.id"
            :ref="el => setCard(n.agent.id, el)"
            class="ao-card"
            :data-status="n.agent.status"
            :data-selected="selected === n.agent.id || undefined"
            :data-dim="(branch && !branch.has(n.agent.id)) || undefined"
            :style="{ left: `${n.x}px`, top: `${n.y}px` }"
            role="treeitem"
            :tabindex="tabStop === n.agent.id ? 0 : -1"
            :aria-level="n.parent ? n.depth + 1 : 1"
            :aria-setsize="n.parent ? n.parent.children.length : 1"
            :aria-posinset="n.pos"
            :aria-expanded="n.children.length ? true : undefined"
            :aria-selected="selected === n.agent.id"
            :aria-label="label(n)"
            aria-keyshortcuts="Enter ArrowUp ArrowDown ArrowLeft ArrowRight Home End Alt+ArrowUp Alt+ArrowDown"
            @click="onCardClick(n.agent.id)"
            @focus="onCardFocus(n.agent.id)"
          >
            <span class="ao-card__role" aria-hidden="true" :title="n.agent.role" dir="auto">{{ n.agent.role }}</span>
            <span class="ao-card__head">
              <AoMark :agent="n.agent" />
              <b :title="n.agent.name" dir="auto">{{ n.agent.name }}</b>
              <AoChip :status="n.agent.status" />
            </span>
            <span class="ao-card__task" :title="n.agent.task" dir="auto">{{ n.agent.task }}</span>
            <span class="ao-card__well">
              <span v-if="n.agent.tools?.length" class="ao-tools" :title="toolTitle(n.agent)">
                <span v-for="t in n.agent.tools" :key="t" class="ao-tool"><UIcon :name="tools.get(t)?.icon ?? 'i-hugeicons-wrench-01'" /></span>
              </span>
              <span class="ao-card__model" :title="`Model: ${n.agent.model}`">{{ n.agent.model }}</span>
              <span class="ao-card__cost" :title="n.children.length ? 'This branch, with its sub-agents' : undefined">
                <template v-if="figures.get(n.agent.id)?.ms != null">
                  <span class="ao-num">{{ money(n.children.length ? figures.get(n.agent.id)?.branch : figures.get(n.agent.id)?.cost) }}</span>
                  <span class="ao-card__time ao-num"> · {{ dur(figures.get(n.agent.id)?.ms) }}</span>
                </template>
                <template v-else>–</template>
              </span>
            </span>
          </div>
        </template>
      </div>
    </div>

    <div v-if="empty" class="ao-empty-canvas">
      <EmptyState bare icon="i-hugeicons-play-circle" title="Start the run" text="The orchestrator and every agent it starts show up here as the run goes.">
        <template #action>
          <button type="button" class="ao-btn ao-btn--raised" @click="emit('start')">
            <UIcon name="i-hugeicons-play" class="ao-btn__icon" />{{ startLabel }}
          </button>
        </template>
      </EmptyState>
    </div>

    <div class="ao-tb" role="toolbar" aria-label="Canvas" :style="{ left: `calc((100% - ${cover}px) / 2)` }" @keydown="onTbKey">
      <button :ref="el => (tbEls[0] = el as HTMLButtonElement)" type="button" class="ao-tb__btn" aria-label="Go to the next running agent" title="Go to the next running agent" @click="nextRunning">
        <UIcon name="i-hugeicons-location-01" />
      </button>
      <span class="ao-tb__sep" aria-hidden="true" />
      <button :ref="el => (tbEls[1] = el as HTMLButtonElement)" type="button" class="ao-tb__btn" tabindex="-1" aria-label="Fit to view" aria-keyshortcuts="Shift+1" title="Fit to view  ⇧1" @click="fit">
        <UIcon name="i-hugeicons-arrow-horizontal" />
      </button>
      <button :ref="el => (tbEls[2] = el as HTMLButtonElement)" type="button" class="ao-tb__btn" tabindex="-1" aria-label="Zoom out" aria-keyshortcuts="-" title="Zoom out  -" @click="zoomOut">
        <UIcon name="i-hugeicons-minus-sign" />
      </button>
      <button :ref="el => (tbEls[3] = el as HTMLButtonElement)" type="button" class="ao-tb__zoom ao-num" tabindex="-1" :aria-label="`Zoom ${Math.round(view.k * 100)}%, reset to 100%`" title="Reset to 100%" @click="zoomReset">
        {{ Math.round(view.k * 100) }}%
      </button>
      <button :ref="el => (tbEls[4] = el as HTMLButtonElement)" type="button" class="ao-tb__btn" tabindex="-1" aria-label="Zoom in" aria-keyshortcuts="+" title="Zoom in  +" @click="zoomIn">
        <UIcon name="i-hugeicons-plus-sign" />
      </button>
    </div>
  </div>
</template>

<script lang="ts">
export type { TreeAction, TreeAgent, TreeBrandIcon, TreeStatus } from './tree'

const CARD_H = 112
const CARD_W = 216
const GAP_X = 8
const GAP_Y = 12
const DROP = 40
const INDENT = 32
const R = 8
/** Where sub-agent connectors leave and enter a card – the avatar's centre line */
const STEM_X = 21
const STEM_Y = 20
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { groundOf } from '../_shared/ground'
import { branchCost, climbing, dollars, took, treeKey, type TreeAction, type TreeAgent } from './tree'
import TreeCard from './TreeCard.vue'

export interface AgentTreeProps {
  root: TreeAgent
  /** Ids of folded branches, for v-model:collapsed */
  collapsed?: string[]
  defaultCollapsed?: string[]
  /** A click on a card – makes the cards clickable */
  onSelect?: (agent: TreeAgent) => void
  /** ms since epoch for running times – without it the tree ticks every second */
  now?: number
  formatCost?: (amount: number) => string
  title?: string
}

const props = withDefaults(defineProps<AgentTreeProps>(), {
  collapsed: undefined,
  defaultCollapsed: () => [],
  formatCost: dollars,
  title: 'Agents',
})
const emit = defineEmits<{
  'update:collapsed': [ids: string[]]
  'resolve': [agent: TreeAgent, action: TreeAction]
}>()

const foldState = ref<string[]>([...props.defaultCollapsed])
const folded = computed(() => new Set(props.collapsed ?? foldState.value))
function toggleFold(a: TreeAgent) {
  const next = folded.value.has(a.id) ? [...folded.value].filter(id => id !== a.id) : [...folded.value, a.id]
  if (props.collapsed === undefined) foldState.value = next
  emit('update:collapsed', next)
}

// Clock for running times – client only
const tick = ref<number | null>(null)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  tick.value = Date.now()
  timer = setInterval(() => (tick.value = Date.now()), 1000)
})
onBeforeUnmount(() => clearInterval(timer))
const clock = computed(() => props.now ?? tick.value)

function timeOf(a: TreeAgent) {
  if (a.started === undefined) return ''
  const end = a.ended ?? (a.status === 'running' || a.status === 'waiting' ? clock.value : null)
  return end === null ? '' : took(end - a.started)
}

const all = computed(() => {
  const out: TreeAgent[] = []
  const walk = (a: TreeAgent) => {
    out.push(a)
    a.children?.forEach(walk)
  }
  if (props.root) walk(props.root)
  return out
})
const totals = computed(() => ({
  agents: all.value.length,
  running: all.value.filter(a => a.status === 'running').length,
  waiting: all.value.filter(a => a.status === 'waiting'),
  failed: all.value.filter(a => a.status === 'failed'),
  cost: props.root ? branchCost(props.root) : 0,
}))
const announce = computed(() => `${totals.value.agents} agents, ${totals.value.running} running, ${totals.value.waiting.length} need you, ${totals.value.failed.length} failed, ${props.formatCost(totals.value.cost)}`)

// Layout: every card has the same width; positions come from the measured container width
const box = ref<HTMLElement>()
const width = ref(720)
let ro: ResizeObserver | undefined
onMounted(() => {
  if (!box.value || typeof ResizeObserver === 'undefined') return
  ro = new ResizeObserver(([e]) => (width.value = Math.round(e!.contentRect.width)))
  ro.observe(box.value)
})
onBeforeUnmount(() => ro?.disconnect())

type Placed = { id: string, x: number, y: number, depth: number, parent: string | null, pos: number, size: number }

// The tree comes in anew with every tick; as long as the picture stays the same, so does its object, and nothing renders
function steady<T>(make: () => T) {
  return computed<T>((old) => {
    const next = make()
    return old && JSON.stringify(old) === JSON.stringify(next) ? old : next
  })
}

const layout = steady(() => {
  const root = props.root
  const W = width.value
  const kids = (a: TreeAgent) => (folded.value.has(a.id) ? [] : (a.children ?? []))
  const depthBelow = (a: TreeAgent): number => Math.max(0, ...kids(a).map(c => 1 + depthBelow(c)))
  const first = kids(root)
  // Every column keeps room for at least one level of indent
  const extra = first.map(c => Math.max(1, depthBelow(c)))
  const wideCw = first.length ? Math.min(CARD_W, (W - (first.length - 1) * GAP_X - extra.reduce((s, d) => s + d * INDENT, 0)) / first.length) : CARD_W
  const wide = W >= 560 && wideCw >= 190
  const placed: Placed[] = []
  let cw: number
  let height: number

  const hang = (a: TreeAgent, x0: number, depth: number, y: number, parent: string, pos: number, size: number): number => {
    placed.push({ id: a.id, x: x0 + (depth - 1) * INDENT, y, depth, parent, pos, size })
    let next = y + CARD_H + GAP_Y
    const ch = kids(a)
    ch.forEach((c, i) => (next = hang(c, x0, depth + 1, next, a.id, i + 1, ch.length)))
    return next
  }

  if (wide) {
    cw = wideCw
    const colW = extra.map(d => cw + d * INDENT)
    const total = colW.reduce((s, w) => s + w, 0) + Math.max(0, first.length - 1) * GAP_X
    let x = Math.max(0, (W - total) / 2)
    const rootAt = placed.push({ id: root.id, x: (W - cw) / 2, y: 0, depth: 0, parent: null, pos: 1, size: 1 }) - 1
    height = CARD_H
    const xs: number[] = []
    first.forEach((c, i) => {
      xs.push(x)
      height = Math.max(height, hang(c, x, 1, CARD_H + DROP, root.id, i + 1, first.length) - GAP_Y)
      x += colW[i]! + GAP_X
    })
    // The root sits midway between its outermost children
    if (xs.length) placed[rootAt]!.x = (xs[0]! + xs[xs.length - 1]!) / 2
  }
  else {
    const dmax = depthBelow(root)
    cw = Math.max(160, Math.min(320, W - dmax * INDENT))
    placed.push({ id: root.id, x: 0, y: 0, depth: 0, parent: null, pos: 1, size: 1 })
    let next = CARD_H + GAP_Y
    const fk = kids(root)
    fk.forEach((c, i) => (next = hang(c, INDENT, 1, next, root.id, i + 1, fk.length)))
    height = next - GAP_Y
  }
  return { placed, cw, wide, height }
})

const agents = computed(() => new Map(all.value.map(a => [a.id, a])))
const placedById = computed(() => new Map(layout.value.placed.map(p => [p.id, p])))
/** What the lines and dots need of the agents */
const looks = steady(() => all.value.map(a => ({ id: a.id, muted: a.status === 'queued' || a.status === 'stopped', kids: !!a.children?.length })))
const lookOf = computed(() => new Map(looks.value.map(l => [l.id, l])))
const dots = computed(() => layout.value.placed.filter(p => lookOf.value.get(p.id)?.kids && !folded.value.has(p.id)))

// Connectors: always the same commands, so CSS can morph `d` while cards glide
const links = computed(() => {
  const { cw, wide } = layout.value
  return layout.value.placed.filter(p => p.parent).map((p) => {
    const par = placedById.value.get(p.parent!)!
    let d: string
    if (wide && par.depth === 0) {
      const sx = par.x + cw / 2
      const sy = par.y + CARD_H
      const ex = p.x + cw / 2
      const ey = p.y
      const my = sy + (ey - sy) / 2
      const dir = Math.sign(ex - sx)
      const r = Math.min(R, Math.abs(ex - sx) / 2)
      d = `M${sx} ${sy} V${my - r} Q${sx} ${my} ${sx + dir * r} ${my} H${ex - dir * r} Q${ex} ${my} ${ex} ${my + r} V${ey}`
    }
    else {
      const sx = par.x + STEM_X
      const sy = par.y + CARD_H
      const ey = p.y + STEM_Y
      const ex = p.x
      const r = Math.min(R, (ex - sx) / 2)
      d = `M${sx} ${sy} V${ey - r} Q${sx} ${ey} ${sx + r} ${ey} H${ex}`
    }
    return { id: p.id, d, muted: !!lookOf.value.get(p.id)?.muted }
  })
})

// New agents grow in – one after another; the ones there at mount simply show
const known = new Set<string>()
const fresh = ref(new Map<string, number>())
let ready = false
watch(() => layout.value.placed.map(p => p.id).join('|'), () => {
  if (!ready) return
  const add = new Map<string, number>()
  let n = 0
  for (const p of layout.value.placed) if (!known.has(p.id)) add.set(p.id, n++)
  known.clear()
  layout.value.placed.forEach(p => known.add(p.id))
  if (add.size) fresh.value = add
}, { flush: 'pre' })
onMounted(() => {
  layout.value.placed.forEach(p => known.add(p.id))
  ready = true
})

// The "needs you" / "failed" window – one at a time
const windowId = ref<string | null>(null)
function resolve(a: TreeAgent, action: TreeAction) {
  windowId.value = null
  emit('resolve', a, action)
}
function openWindow(a: TreeAgent) {
  // Reveal a folded branch so the card is on screen
  const path: string[] = []
  const find = (n: TreeAgent, trail: string[]): boolean => (n.id === a.id ? (path.push(...trail), true) : (n.children ?? []).some(c => find(c, [...trail, n.id])))
  find(props.root, [])
  const hidden = path.filter(id => folded.value.has(id))
  if (hidden.length) {
    const next = [...folded.value].filter(id => !hidden.includes(id))
    if (props.collapsed === undefined) foldState.value = next
    emit('update:collapsed', next)
  }
  windowId.value = a.id
}

function select(a: TreeAgent, e?: KeyboardEvent) {
  if (!props.onSelect) return
  if (e && e.target !== e.currentTarget) return
  props.onSelect(a)
}

// The total sits on the page itself; looked up again with every sweep, so a change of theme comes along
const total = ref<HTMLElement>()
const ground = ref<string>()
onMounted(() => (ground.value = groundOf(total.value)))

provide(treeKey, {
  byId: agents,
  folded,
  windowId,
  clickable: computed(() => !!props.onSelect),
  select,
  toggleFold,
  resolve,
  timeOf,
  costOf: a => props.formatCost(branchCost(a)),
})
</script>

<template>
  <section class="agt w-full text-[13px]" :aria-label="title">
    <header class="mb-4 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
      <h3 class="m-0 mr-auto flex items-center gap-2 text-[13px] leading-5 font-medium text-highlighted">
        <span class="grid w-4 place-items-center">
          <svg class="agt-accent size-3.5" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M7 1c.45 2.95 2.05 4.55 5 5-2.95.45-4.55 2.05-5 5-.45-2.95-2.05-4.55-5-5 2.95-.45 4.55-2.05 5-5Z" fill="currentColor" />
            <circle cx="11.7" cy="11.5" r="1.1" fill="currentColor" opacity=".55" />
          </svg>
        </span>
        {{ title }}
      </h3>
      <span class="agt-dim text-[12px] leading-4">{{ totals.agents }} {{ totals.agents === 1 ? 'agent' : 'agents' }}</span>
      <span v-if="totals.running" class="agt-run text-[12px] leading-4">{{ totals.running }} running</span>
      <button
        v-if="totals.waiting.length"
        type="button"
        class="agt-tone-warn -my-px flex h-5.5 cursor-pointer items-center gap-0.5 rounded-[5px] pr-1 pl-[7px] text-[12px] leading-4 font-medium tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-current"
        @click="openWindow(totals.waiting[0]!)"
      >
        {{ totals.waiting.length }} needs you
        <UIcon name="i-hugeicons-arrow-down-01" class="agt-chev size-3" />
      </button>
      <button
        v-if="totals.failed.length"
        type="button"
        class="agt-tone-fail -my-px flex h-5.5 cursor-pointer items-center gap-0.5 rounded-[5px] pr-1 pl-[7px] text-[12px] leading-4 font-medium tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-current"
        @click="openWindow(totals.failed[0]!)"
      >
        {{ totals.failed.length }} failed
        <UIcon name="i-hugeicons-arrow-down-01" class="agt-chev size-3" />
      </button>
      <span class="agt-cost min-w-11 text-right text-[12px] leading-4 font-medium tabular-nums"><span ref="total" :class="root && climbing(root) && 'agt-shine'" :style="{ '--agt-under': ground }" @animationiteration="ground = groundOf(total)">{{ formatCost(totals.cost) }}</span></span>
      <span class="sr-only" aria-live="polite">{{ announce }}</span>
    </header>

    <div ref="box" class="relative w-full" role="tree" :aria-label="title" :style="{ height: `${layout.height}px` }">
      <svg class="pointer-events-none absolute inset-0 overflow-visible" width="100%" height="100%" aria-hidden="true">
        <TransitionGroup name="agt-link" tag="g">
          <g v-for="l in links" :key="l.id" :class="l.muted && 'opacity-40'">
            <path
              class="agt-link"
              :class="fresh.has(l.id) && 'agt-draw'"
              :d="l.d"
              :style="{ d: `path('${l.d}')`, animationDelay: `${(fresh.get(l.id) ?? 0) * 110}ms` }"
              pathLength="1"
            />
          </g>
        </TransitionGroup>
      </svg>

      <TransitionGroup name="agt-card">
        <div
          v-for="p in layout.placed"
          :key="p.id"
          class="agt-place absolute top-0 left-0"
          :style="{ width: `${layout.cw}px`, height: `${CARD_H}px`, transform: `translate(${p.x}px, ${p.y}px)`, '--agt-delay': `${(fresh.get(p.id) ?? 0) * 110 + 160}ms`, '--agt-out': `${Math.max(0, Math.round((layout.height - p.y) / (CARD_H + GAP_Y)) - 1) * 70}ms` }"
          :data-fresh="fresh.has(p.id) || undefined"
        >
          <TreeCard :id="p.id" :depth="p.depth" :pos="p.pos" :size="p.size" />
        </div>
      </TransitionGroup>
      <svg class="pointer-events-none absolute inset-0 z-1 overflow-visible" width="100%" height="100%" aria-hidden="true">
        <TransitionGroup name="agt-dot" tag="g">
          <circle
            v-for="p in dots"
            :key="`dot-${p.id}`"
            class="agt-dot"
            :style="{ cx: `${layout.wide && p.depth === 0 ? p.x + layout.cw / 2 : p.x + STEM_X}px`, cy: `${p.y + CARD_H}px` }"
            r="3.25"
          />
        </TransitionGroup>
      </svg>
    </div>
  </section>
</template>

<style>
.agt-chev { --icon-stroke: 1.8; }
.agt-status { --icon-stroke: 2; }
.agt-status-done { --icon-stroke: 2.4; }
.agt {
  --ui-agt-link: #83c7fe;
  --ui-agt-accent: rgb(0 96 226 / .765);
  --agt-card: var(--ui-bg);
  --agt-shadow: 0 0 0 .5px rgb(0 0 0 / .06), 0 1px 1px -1px rgb(0 0 0 / .1), 0 1px 2px rgb(0 0 0 / .05);
  --agt-muted: color-mix(in srgb, var(--ui-text-highlighted) 61%, transparent);
  --agt-dim: color-mix(in srgb, var(--ui-text-highlighted) 45%, transparent);
  --agt-cost: color-mix(in srgb, var(--ui-text-highlighted) 88%, transparent);
  --agt-veil: 0.75;
  --agt-run: rgb(0 109 203 / .95);
  --agt-run-bg: rgb(0 143 245 / .098);
  --agt-ok: rgb(0 125 46 / .88);
  --agt-ok-bg: rgb(0 164 51 / .098);
  --agt-warn: rgb(178 94 0);
  --agt-warn-bg: rgb(255 156 0 / .16);
  --agt-fail: rgb(215 36 0 / .855);
  --agt-fail-bg: rgb(245 43 0 / .094);
  --agt-ease: cubic-bezier(0.22, 1, 0.36, 1);
}
.dark .agt {
  --ui-agt-link: #4fb0fe;
  --ui-agt-accent: #4fb0fe;
  --agt-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --agt-shadow: 0 0 0 .5px rgb(255 255 255 / .1), 0 1px 2px rgb(0 0 0 / .4);
  --agt-muted: color-mix(in srgb, var(--ui-text-highlighted) 62%, transparent);
  --agt-cost: color-mix(in srgb, var(--ui-text-highlighted) 90%, transparent);
  --agt-veil: 0.611;
  --agt-run: rgb(112 184 255);
  --agt-run-bg: rgb(0 119 255 / .227);
  --agt-ok: rgb(95 200 138);
  --agt-ok-bg: rgb(0 240 74 / .12);
  --agt-warn: rgb(255 179 92);
  --agt-warn-bg: rgb(251 106 0 / .145);
  --agt-fail: rgb(255 138 122);
  --agt-fail-bg: rgb(255 53 35 / .17);
}
.agt-tile { background: var(--agt-card); box-shadow: var(--agt-shadow); }
.agt-accent { color: var(--ui-agt-accent); }
.agt-muted { color: var(--agt-muted); }
.agt-dim { color: var(--agt-dim); }
.agt-cost { color: var(--agt-cost); }
.agt-run { color: var(--agt-run); }
.agt-tone-run { color: var(--agt-run); background: var(--agt-run-bg); }
.agt-tone-ok { color: var(--agt-ok); background: var(--agt-ok-bg); }
.agt-tone-warn { color: var(--agt-warn); background: var(--agt-warn-bg); }
.agt-tone-fail { color: var(--agt-fail); background: var(--agt-fail-bg); }
.agt-tone-idle { color: var(--agt-dim); background: var(--ui-bg-elevated); }
.agt-place { transition: transform 520ms var(--agt-ease), width 520ms var(--agt-ease); }
.agt-place[data-fresh] .agt-card { animation: agt-rise 460ms var(--agt-ease) var(--agt-delay) backwards; }
.agt-link {
  fill: none;
  stroke: var(--ui-agt-link);
  stroke-width: 1.5;
  stroke-linecap: round;
  transition: d 520ms var(--agt-ease);
}
.agt-draw { stroke-dasharray: 1; stroke-dashoffset: 1; animation: agt-draw 320ms var(--agt-ease) both; }
.agt-dot { fill: var(--agt-card); stroke: var(--ui-agt-link); stroke-width: 1.5; transition: cx 520ms var(--agt-ease), cy 520ms var(--agt-ease); }
.agt-card-leave-active { transition: opacity 240ms ease var(--agt-out, 0ms); }
.agt-card-leave-to { opacity: 0; }
.agt-card-leave-active .agt-card { transition: transform 240ms ease var(--agt-out, 0ms); }
.agt-card-leave-to .agt-card { transform: translateY(6px); }
.agt-dot-leave-active { transition: opacity 200ms ease 240ms; }
.agt-dot-leave-to { opacity: 0; }
/* Leaving connectors pull back into their parent */
.agt-link-leave-active .agt-link { stroke-dasharray: 1; animation: none; transition: stroke-dashoffset 320ms var(--agt-ease); }
.agt-link-leave-from .agt-link { stroke-dashoffset: 0; }
.agt-link-leave-active { transition: opacity 320ms ease; }
.agt-link-leave-to .agt-link { stroke-dashoffset: 1; }
.agt-link-leave-to { opacity: 0; }
/* A band sweeps over costs that are still climbing: a strip in the colour behind them, so that only the strip moves */
.agt-shine { position: relative; display: inline-block; clip-path: inset(0); }
.agt-shine::after {
  content: '';
  position: absolute;
  inset: 0 auto 0 -200%;
  width: 300%;
  background: linear-gradient(90deg, transparent 38%, var(--agt-under, var(--agt-card)) 50%, transparent 62%) 0 0 / 33.3333% 100% no-repeat;
  opacity: var(--agt-veil);
  pointer-events: none;
  animation: agt-sweep 1.1s linear infinite;
}
@keyframes agt-rise { from { opacity: 0; transform: translateY(10px); } }
@keyframes agt-draw { to { stroke-dashoffset: 0; } }
@keyframes agt-sweep { to { transform: translateX(66.6667%); } }
@media (prefers-reduced-motion: reduce) {
  .agt-place, .agt-link, .agt-dot { transition: none; }
  .agt *, .agt *::after { animation: none !important; }
  .agt-draw { stroke-dashoffset: 0; }
  .agt-shine::after { display: none; }
}
</style>

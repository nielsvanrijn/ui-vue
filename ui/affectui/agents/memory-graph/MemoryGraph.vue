<script lang="ts">
import { AGENT, CANVAS, CARD, FILL_ORDER, LEFT, RIGHT, ago, artifactKind, artifactLogo, defaultFormatDate, isNum, roundPath } from './memory-graph'
import type { Memory, MemoryAgent, MemoryKind, MemoryTool, Spot } from './memory-graph'

export type { Memory, MemoryAgent, MemoryArtifact, MemoryKind, MemoryTool } from './memory-graph'

interface Placed<T> { item: T, spot: Spot, slot: number }
interface Light { key: number, d: string, reverse: boolean, delay: number }

const SPOTS = 6
const LIGHT_MS = 900
let lightSeq = 0

function place<T>(items: T[], side: Spot[]): { placed: Placed<T>[], rest: T[] } {
  const shown = items.length > SPOTS ? items.slice(0, SPOTS - 1) : items
  return {
    placed: shown.map((item, k) => ({ item, slot: FILL_ORDER[k]!, spot: side[FILL_ORDER[k]!]! })),
    rest: items.length > SPOTS ? items.slice(SPOTS - 1) : [],
  }
}
const short = (t: string, n = 32) => (t.length > n ? `${t.slice(0, n).trimEnd()}…` : t)
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import MemoryGraphCard from './MemoryGraphCard.vue'
import MemoryGraphMark from './MemoryGraphMark.vue'

export interface MemoryGraphProps {
  agent: MemoryAgent
  memories: Memory[]
  tools?: MemoryTool[]
  /** Tool ids the agent uses right now */
  using?: string[]
  /** Memory ids the agent recalls right now */
  recalling?: string[]
  /** Adds a switch to every card's details */
  onToggle?: (kind: MemoryKind, id: string, enabled: boolean) => void
  /** Adds Forget to a memory's details */
  onForget?: (memory: Memory) => void
  /** Tools offered in Add */
  catalog?: MemoryTool[]
  onAddTool?: (tool: MemoryTool) => void
  onAddFiles?: (files: File[]) => void
  title?: string
  /** What "3h ago" counts from */
  now?: number
  formatDate?: (ms: number) => string
}

const props = withDefaults(defineProps<MemoryGraphProps>(), {
  tools: () => [],
  using: () => [],
  recalling: () => [],
  onToggle: undefined,
  onForget: undefined,
  catalog: () => [],
  onAddTool: undefined,
  onAddFiles: undefined,
  title: undefined,
  now: undefined,
  formatDate: defaultFormatDate,
})
const emit = defineEmits<{ select: [memory: Memory | null] }>()
defineSlots<{
  /** Replaces a tool's logo, on its card, in its details and along the agent */
  'tool-logo'?: (props: { tool: MemoryTool }) => unknown
  /** Replaces the agent's mark */
  'agent-logo'?: (props: { agent: MemoryAgent }) => unknown
}>()

const uid = useId()
const nowMs = computed(() => props.now ?? Date.now())

// Switches: start from the data, then follow the user until the data changes
const off = ref(new Map<string, boolean>())
const offKey = (k: MemoryKind, id: string) => `${k}:${id}`
const isOff = (k: MemoryKind, id: string, base?: boolean) => off.value.get(offKey(k, id)) ?? !!base
watch(() => [props.memories.map(m => m.disabled), props.tools.map(t => t.disabled)], () => (off.value = new Map()), { deep: true })
function toggle(k: MemoryKind, id: string, base?: boolean) {
  const next = !isOff(k, id, base)
  off.value = new Map(off.value).set(offKey(k, id), next)
  props.onToggle?.(k, id, !next)
  announce(`${k === 'tool' ? props.tools.find(t => t.id === id)?.name : 'Memory'} switched ${next ? 'off' : 'on'}`)
}

const outdatedIds = computed(() => new Set([
  ...props.memories.filter(m => m.outdated).map(m => m.id),
  ...props.memories.map(m => m.replaces).filter((x): x is string => !!x),
]))
const toolOn = (t: MemoryTool) => !isOff('tool', t.id, t.disabled)
const usingSet = computed(() => new Set(props.using.filter(id => props.tools.some(t => t.id === id && toolOn(t)))))
const recallSet = computed(() => new Set(props.recalling.filter(id => props.memories.some(m => m.id === id && !isOff('memory', id, m.disabled)))))

const mem = computed(() => place(props.memories, LEFT))
const tls = computed(() => place(props.tools, RIGHT))
const moreSpot = computed(() => (mem.value.rest.length ? LEFT[FILL_ORDER[SPOTS - 1]!]! : null))
const toolMoreSpot = computed(() => (tls.value.rest.length ? RIGHT[FILL_ORDER[SPOTS - 1]!]! : null))
const memSpotOf = (id: string) => mem.value.placed.find(p => p.item.id === id)?.spot ?? (mem.value.rest.some(m => m.id === id) ? moreSpot.value : null)
const toolSpotOf = (id: string) => tls.value.placed.find(p => p.item.id === id)?.spot ?? (tls.value.rest.some(t => t.id === id) ? toolMoreSpot.value : null)

const paths = computed(() => [
  ...mem.value.placed.map(p => ({ key: `m-${p.item.id}`, spot: p.spot, active: recallSet.value.has(p.item.id), faded: isOff('memory', p.item.id, p.item.disabled) || outdatedIds.value.has(p.item.id) })),
  ...(moreSpot.value ? [{ key: 'm-more', spot: moreSpot.value, active: false, faded: false }] : []),
  ...tls.value.placed.map(p => ({ key: `t-${p.item.id}`, spot: p.spot, active: usingSet.value.has(p.item.id), faded: !toolOn(p.item) })),
  ...(toolMoreSpot.value ? [{ key: 't-more', spot: toolMoreSpot.value, active: false, faded: false }] : []),
])

// Status under the agent's name
const learning = ref(false)
let learnTimer: ReturnType<typeof setTimeout> | undefined
const toolName = (id: string) => props.tools.find(t => t.id === id)?.name ?? id
const status = computed(() => {
  if (learning.value) return 'Learning…'
  const u = [...usingSet.value]
  if (u.length) return `Using ${u.length > 2 ? `${toolName(u[0]!)} and ${u.length - 1} more` : u.map(toolName).join(' and ')}`
  if (recallSet.value.size) return `Recalling ${recallSet.value.size} ${recallSet.value.size === 1 ? 'memory' : 'memories'}`
  return props.agent.subtitle ?? ''
})
const working = computed(() => learning.value || usingSet.value.size > 0 || recallSet.value.size > 0)

// Lights along the connectors, and the card they reach lighting up
const lights = ref<Light[]>([])
const floors = ref(new Map<string, string>())
const born = ref(new Set<string>())
const timers = new Set<ReturnType<typeof setTimeout>>()
const later = (fn: () => void, ms: number) => {
  const t = setTimeout(() => { timers.delete(t); fn() }, ms)
  timers.add(t)
}
let reduced = false
function run(d: string, reverse: boolean, delay = 0) {
  if (reduced) return
  const key = lightSeq++
  lights.value = [...lights.value, { key, d, reverse, delay }]
  later(() => (lights.value = lights.value.filter(l => l.key !== key)), delay + LIGHT_MS + 100)
}
function floor(key: string, edge: string, delay: number) {
  if (reduced) return
  later(() => {
    floors.value = new Map(floors.value).set(key, edge)
    later(() => {
      const f = new Map(floors.value)
      f.delete(key)
      floors.value = f
    }, 1300)
  }, delay)
}
const inEdge = (s: Spot, side: 'm' | 't') => (s.edge === 'top' ? 'bottom' : s.edge === 'bottom' ? 'top' : side === 'm' ? 'right' : 'left')

// Live region
const live = ref('')
function announce(text: string) {
  live.value = ''
  nextTick(() => (live.value = text))
}

let known = { m: new Set<string>(), t: new Set<string>(), u: new Set<string>() }
onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  known = { m: new Set(props.memories.map(m => m.id)), t: new Set(props.tools.map(t => t.id)), u: new Set(usingSet.value) }
})
watch(() => props.memories.map(m => m.id).join('|'), () => {
  for (const m of props.memories) {
    if (known.m.has(m.id)) continue
    known.m.add(m.id)
    const spot = memSpotOf(m.id)
    born.value = new Set(born.value).add(`m-${m.id}`)
    learning.value = true
    clearTimeout(learnTimer)
    learnTimer = setTimeout(() => (learning.value = false), 1700)
    announce(`${props.agent.name} learned: ${m.text}`)
    if (!spot) continue
    const via = m.via ? toolSpotOf(m.via) : null
    if (via) {
      run(roundPath(via.path), false, 0)
      run(roundPath(spot.path), true, LIGHT_MS * 0.75)
      floor(`m-${m.id}`, inEdge(spot, 'm'), LIGHT_MS * 1.6)
    }
    else {
      run(roundPath(spot.path), true, 0)
      floor(`m-${m.id}`, inEdge(spot, 'm'), LIGHT_MS * 0.85)
    }
  }
})
watch(() => props.tools.map(t => t.id).join('|'), () => {
  for (const t of props.tools) {
    if (known.t.has(t.id)) continue
    known.t.add(t.id)
    born.value = new Set(born.value).add(`t-${t.id}`)
    announce(`${t.name} connected`)
    const spot = toolSpotOf(t.id)
    if (!spot) continue
    run(roundPath(spot.path), true, 0)
    floor(`t-${t.id}`, inEdge(spot, 't'), LIGHT_MS * 0.85)
  }
})
watch(usingSet, (u) => {
  for (const id of u) {
    if (known.u.has(id)) continue
    announce(`${props.agent.name} is using ${toolName(id)}`)
    const spot = toolSpotOf(id)
    if (!spot) continue
    run(roundPath(spot.path), true, 0)
    floor(`t-${id}`, inEdge(spot, 't'), LIGHT_MS * 0.85)
  }
  known.u = new Set(u)
})

// Details and Add
type Open = { kind: 'memory' | 'tool' | 'more' | 'tool-more', id: string } | null
const open = ref<Open>(null)
const addOpen = ref(false)
const canAdd = computed(() => !!(props.onAddFiles || (props.onAddTool && props.catalog.length)))
const openMemory = computed(() => (open.value?.kind === 'memory' ? props.memories.find(m => m.id === open.value!.id) ?? null : null))
const openTool = computed(() => (open.value?.kind === 'tool' ? props.tools.find(t => t.id === open.value!.id) ?? null : null))
let returnFocus: HTMLElement | null = null
const dialogEl = ref<HTMLElement>()
function show(kind: NonNullable<Open>['kind'], id: string, e?: Event) {
  returnFocus = (e?.currentTarget as HTMLElement) ?? null
  addOpen.value = false
  if (open.value?.kind === kind && open.value.id === id) return close()
  open.value = { kind, id }
  if (kind === 'memory') emit('select', props.memories.find(m => m.id === id) ?? null)
  nextTick(() => dialogEl.value?.focus())
}
function close() {
  if (open.value?.kind === 'memory') emit('select', null)
  open.value = null
  addOpen.value = false
  nextTick(() => returnFocus?.focus())
}
function showAdd(e?: Event) {
  if (!canAdd.value) return
  returnFocus = (e?.currentTarget as HTMLElement) ?? null
  open.value = null
  addOpen.value = !addOpen.value
  if (addOpen.value) nextTick(() => dialogEl.value?.focus())
}
const openSpot = computed(() => {
  const o = open.value
  if (!o) return null
  if (o.kind === 'memory') return { spot: memSpotOf(o.id), side: 'm' as const }
  if (o.kind === 'tool') return { spot: toolSpotOf(o.id), side: 't' as const }
  if (o.kind === 'more') return { spot: moreSpot.value, side: 'm' as const }
  return { spot: toolMoreSpot.value, side: 't' as const }
})
const dialogStyle = computed(() => {
  const s = openSpot.value
  if (!s?.spot) return {}
  const x = s.side === 'm' ? s.spot.x - 6 : s.spot.x + CARD.w + 6 - 272
  const below = s.spot.y < CANVAS.h / 2
  return below
    ? { left: `${x}px`, top: `${s.spot.y + CARD.h + 8}px` }
    : { left: `${x}px`, bottom: `${CANVAS.h - s.spot.y + 8}px` }
})
function forget(m: Memory) {
  props.onForget?.(m)
  announce(`Forgot ${m.text}`)
  close()
}
const fileInput = ref<HTMLInputElement>()
const dragging = ref(false)
function addFiles(list: FileList | null | undefined) {
  const files = list ? [...list] : []
  if (!files.length) return
  props.onAddFiles?.(files)
  announce(`${files.length} ${files.length === 1 ? 'file' : 'files'} added`)
  addOpen.value = false
}
function addTool(t: MemoryTool) {
  props.onAddTool?.(t)
  addOpen.value = false
}
const catalogLeft = computed(() => props.catalog.filter(c => !props.tools.some(t => t.id === c.id)))

// Related memories light up around the outside when you point at one
const pointed = ref<string | null>(null)
const relatedPaths = computed(() => {
  const id = pointed.value
  if (!id) return []
  const m = props.memories.find(x => x.id === id)
  if (!m) return []
  const ids = new Set([...(m.related ?? []), ...(m.replaces ? [m.replaces] : []), ...props.memories.filter(x => x.replaces === id || x.related?.includes(id)).map(x => x.id)])
  const from = memSpotOf(id)
  if (!from) return []
  return [...ids].map(memSpotOf).filter((s): s is Spot => !!s && s !== from).map((to) => {
    const ox = Math.min(from.x, to.x) - 10
    return roundPath([[from.x, from.y + CARD.h / 2], [ox, from.y + CARD.h / 2], [ox, to.y + CARD.h / 2], [to.x, to.y + CARD.h / 2]], 6)
  })
})

// Keyboard: three stops – memories, agent, tools
const memFocus = ref(0)
const toolFocus = ref(0)
const memOrder = computed(() => [
  ...mem.value.placed.map(p => ({ id: p.item.id, slot: p.slot, kind: 'memory' as const })),
  ...(moreSpot.value ? [{ id: 'more', slot: FILL_ORDER[SPOTS - 1]!, kind: 'more' as const }] : []),
].sort((a, b) => a.slot - b.slot))
const toolOrder = computed(() => [
  ...tls.value.placed.map(p => ({ id: p.item.id, slot: p.slot, kind: 'tool' as const })),
  ...(toolMoreSpot.value ? [{ id: 'tool-more', slot: FILL_ORDER[SPOTS - 1]!, kind: 'tool-more' as const }] : []),
].sort((a, b) => a.slot - b.slot))
const root = ref<HTMLElement>()
const focusEl = (sel: string) => nextTick(() => root.value?.querySelector<HTMLElement>(sel)?.focus())
function sideKey(e: KeyboardEvent, side: 'm' | 't') {
  const order = side === 'm' ? memOrder.value : toolOrder.value
  const cur = side === 'm' ? memFocus : toolFocus
  let i = cur.value
  if (e.key === 'ArrowDown') i = Math.min(order.length - 1, i + 1)
  else if (e.key === 'ArrowUp') i = Math.max(0, i - 1)
  else if (e.key === 'Home') i = 0
  else if (e.key === 'End') i = order.length - 1
  else if ((e.key === 'ArrowRight' && side === 'm') || (e.key === 'ArrowLeft' && side === 't')) {
    e.preventDefault()
    return focusEl('[data-mgr-agent]')
  }
  else if (e.key === 'Escape' && (open.value || addOpen.value)) { e.preventDefault(); return close() }
  else return
  e.preventDefault()
  cur.value = i
  focusEl(`[data-mgr-${side}="${i}"]`)
}
function agentKey(e: KeyboardEvent) {
  if (e.key === 'ArrowLeft' && memOrder.value.length) { e.preventDefault(); focusEl(`[data-mgr-m="${memFocus.value}"]`) }
  else if (e.key === 'ArrowRight' && toolOrder.value.length) { e.preventDefault(); focusEl(`[data-mgr-t="${toolFocus.value}"]`) }
  else if (e.key === 'Escape' && addOpen.value) { e.preventDefault(); close() }
}
const memIndex = (id: string) => memOrder.value.findIndex(o => o.id === id)
const toolIndex = (id: string) => toolOrder.value.findIndex(o => o.id === id)

function memLabel(m: Memory) {
  const bits = [m.text]
  if (m.source) bits.push(m.source)
  if (m.artifact) bits.push(`from ${m.artifact.name}`)
  if (outdatedIds.value.has(m.id)) bits.push('outdated')
  if (isOff('memory', m.id, m.disabled)) bits.push('switched off')
  if (recallSet.value.has(m.id)) bits.push('recalled now')
  return bits.join(', ')
}
function toolLabel(t: MemoryTool) {
  const bits = [t.name, [t.access, t.scope].filter(Boolean).join(' on ')].filter(Boolean)
  if (t.note) bits.push(t.note)
  if (!toolOn(t)) bits.push('switched off')
  if (usingSet.value.has(t.id)) bits.push('in use')
  return bits.join(', ')
}

// Below 640px everything stacks; between that and the canvas the ring scales down
const width = ref<number | null>(null)
let ro: ResizeObserver | undefined
onMounted(() => {
  if (!root.value) return
  width.value = root.value.clientWidth
  ro = new ResizeObserver(([e]) => (width.value = e!.contentRect.width))
  ro.observe(root.value)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  clearTimeout(learnTimer)
  timers.forEach(clearTimeout)
})
const stacked = computed(() => width.value !== null && width.value < 640)
const scale = computed(() => (width.value === null ? 1 : Math.min(1, width.value / CANVAS.w)))

const counts = computed(() => `${props.memories.length} ${props.memories.length === 1 ? 'memory' : 'memories'}`)
const toolCounts = computed(() => `${props.tools.length} ${props.tools.length === 1 ? 'tool' : 'tools'}`)

function cardAttrs(kind: 'm' | 't', id: string, active: boolean, faded: boolean) {
  const key = `${kind}-${id}`
  return {
    'data-active': active || undefined,
    'data-faded': faded || undefined,
    'data-floor': floors.value.get(key),
    'data-born': born.value.has(key) || undefined,
  }
}
</script>

<template>
  <section ref="root" class="mgr w-full min-w-0 text-default" :aria-labelledby="`${uid}-t`">
    <header class="mb-[26px] flex items-baseline gap-3">
      <h3 :id="`${uid}-t`" class="m-0 min-w-0 flex-1 truncate text-[13px] leading-5 font-medium text-highlighted">
        {{ title ?? `What ${agent.name} knows and can reach` }}
      </h3>
      <span class="shrink-0 text-xs text-dimmed">{{ counts }}<span class="ms-2.5">{{ toolCounts }}</span></span>
    </header>

    <!-- The ring -->
    <div v-if="!stacked" class="relative mx-auto" :style="{ width: `${CANVAS.w * scale}px`, height: `${CANVAS.h * scale}px` }">
      <div class="mgr-canvas absolute start-0 top-0 origin-top-left" :style="{ width: `${CANVAS.w}px`, height: `${CANVAS.h}px`, transform: scale < 1 ? `scale(${scale})` : undefined }">
        <svg class="pointer-events-none absolute inset-0 overflow-visible" :width="CANVAS.w" :height="CANVAS.h" aria-hidden="true">
          <path v-for="p in paths" :key="p.key" :d="roundPath(p.spot.path)" class="mgr-line" :data-active="p.active || undefined" :data-faded="p.faded || undefined" />
          <path v-for="(d, i) in relatedPaths" :key="`r${i}`" :d="d" class="mgr-related" />
          <path v-for="l in lights" :key="l.key" :d="l.d" pathLength="1" class="mgr-light" :data-reverse="l.reverse || undefined" :style="{ animationDelay: `${l.delay}ms` }" />
        </svg>

        <!-- Memories -->
        <ul class="m-0 list-none p-0" :aria-label="`Memories, ${counts}`" @keydown="sideKey($event, 'm')">
          <li v-for="p in mem.placed" :key="p.item.id" class="absolute" :style="{ left: `${p.spot.x}px`, top: `${p.spot.y}px`, width: `${CARD.w}px`, height: `${CARD.h}px` }">
            <button
              type="button"
              class="mgr-card"
              v-bind="cardAttrs('m', p.item.id, recallSet.has(p.item.id), isOff('memory', p.item.id, p.item.disabled) || outdatedIds.has(p.item.id))"
              :data-mgr-m="memIndex(p.item.id)"
              :tabindex="memIndex(p.item.id) === memFocus ? 0 : -1"
              :aria-label="memLabel(p.item)"
              :aria-expanded="open?.kind === 'memory' && open.id === p.item.id"
              @click="memFocus = memIndex(p.item.id); show('memory', p.item.id, $event)"
              @mouseenter="pointed = p.item.id"
              @mouseleave="pointed = null"
              @focus="pointed = p.item.id; memFocus = memIndex(p.item.id)"
              @blur="pointed = null"
            >
              <MemoryGraphCard :memory="p.item" :active="recallSet.has(p.item.id)" :off="isOff('memory', p.item.id, p.item.disabled)" :outdated="outdatedIds.has(p.item.id)" :now="nowMs" />
            </button>
          </li>
          <li v-if="moreSpot" class="absolute" :style="{ left: `${moreSpot.x}px`, top: `${moreSpot.y}px`, width: `${CARD.w}px`, height: `${CARD.h}px` }">
            <button
              type="button"
              class="mgr-card"
              :data-mgr-m="memIndex('more')"
              :tabindex="memIndex('more') === memFocus ? 0 : -1"
              :aria-label="`${mem.rest.length} more memories`"
              :aria-expanded="open?.kind === 'more'"
              @click="show('more', 'more', $event)"
            >
              <MemoryGraphCard :more="mem.rest.length" :now="nowMs" />
            </button>
          </li>
        </ul>

        <!-- The agent -->
        <div class="absolute" :style="{ left: `${AGENT.x}px`, top: `${AGENT.y}px`, width: `${AGENT.w}px`, height: `${AGENT.h}px` }">
          <button
            type="button"
            class="mgr-agent group"
            data-mgr-agent
            :aria-label="`${agent.name}, ${status}${canAdd ? '. Add files or tools' : ''}`"
            :aria-haspopup="canAdd ? 'dialog' : undefined"
            :aria-expanded="canAdd ? addOpen : undefined"
            :aria-disabled="!canAdd || undefined"
            @click="showAdd($event)"
            @keydown="agentKey"
          >
            <span class="flex items-center gap-[11px]">
              <span class="mgr-tile grid size-[30px] shrink-0 place-items-center rounded-lg">
                <slot name="agent-logo" :agent="agent">
                  <UIcon v-if="agent.logo" :name="agent.logo" class="size-4 text-primary" />
                  <MemoryGraphMark v-else :working="working" />
                </slot>
              </span>
              <span class="min-w-0 text-start">
                <span class="block truncate text-[13px] leading-[18px] font-medium text-highlighted">{{ agent.name }}</span>
                <span class="mgr-status block truncate text-xs text-toned" :data-working="working || undefined">{{ status }}</span>
              </span>
            </span>
            <span class="mt-[9px] flex gap-[5px]" aria-hidden="true">
              <span v-for="t in tools.slice(0, 6)" :key="t.id" class="mgr-chip grid size-[22px] place-items-center rounded-md" :data-active="usingSet.has(t.id) || undefined">
                <slot name="tool-logo" :tool="t">
                  <UIcon v-if="t.logo" :name="t.logo" class="size-3" :style="{ color: t.color }" />
                  <span v-else class="text-[10px] font-semibold">{{ t.name.charAt(0) }}</span>
                </slot>
              </span>
            </span>
          </button>
          <span v-if="canAdd && !addOpen" class="mgr-add-hint pointer-events-none absolute start-1/2 top-full mt-[7px] inline-flex h-7 -translate-x-1/2 items-center gap-1 rounded-lg px-2.5 text-[13px] font-medium text-highlighted" aria-hidden="true">
            <UIcon name="i-lucide-plus" class="size-3.5" />Add
          </span>
        </div>

        <svg class="pointer-events-none absolute inset-0 z-[1] overflow-visible" :width="CANVAS.w" :height="CANVAS.h" aria-hidden="true">
          <circle v-for="p in paths" :key="`c-${p.key}`" :cx="p.spot.port[0]" :cy="p.spot.port[1]" r="3.5" class="mgr-port" :data-active="p.active || undefined" />
        </svg>

        <!-- Tools -->
        <ul class="m-0 list-none p-0" :aria-label="`Tools, ${toolCounts}`" @keydown="sideKey($event, 't')">
          <li v-for="p in tls.placed" :key="p.item.id" class="absolute" :style="{ left: `${p.spot.x}px`, top: `${p.spot.y}px`, width: `${CARD.w}px`, height: `${CARD.h}px` }">
            <button
              type="button"
              class="mgr-card"
              v-bind="cardAttrs('t', p.item.id, usingSet.has(p.item.id), !toolOn(p.item))"
              :data-mgr-t="toolIndex(p.item.id)"
              :tabindex="toolIndex(p.item.id) === toolFocus ? 0 : -1"
              :aria-label="toolLabel(p.item)"
              :aria-expanded="open?.kind === 'tool' && open.id === p.item.id"
              @click="toolFocus = toolIndex(p.item.id); show('tool', p.item.id, $event)"
              @focus="toolFocus = toolIndex(p.item.id)"
            >
              <MemoryGraphCard :tool="p.item" :active="usingSet.has(p.item.id)" :off="!toolOn(p.item)" :now="nowMs">
                <template v-if="$slots['tool-logo']" #logo>
                  <slot name="tool-logo" :tool="p.item" />
                </template>
              </MemoryGraphCard>
            </button>
          </li>
          <li v-if="toolMoreSpot" class="absolute" :style="{ left: `${toolMoreSpot.x}px`, top: `${toolMoreSpot.y}px`, width: `${CARD.w}px`, height: `${CARD.h}px` }">
            <button type="button" class="mgr-card" :data-mgr-t="toolIndex('tool-more')" :tabindex="toolIndex('tool-more') === toolFocus ? 0 : -1" :aria-label="`${tls.rest.length} more tools`" @click="show('tool-more', 'tool-more', $event)">
              <span class="flex h-full flex-col justify-center text-start">
                <span class="text-[13px] font-medium text-highlighted">+{{ tls.rest.length }} more</span>
                <span class="text-[12px] text-muted">{{ tls.rest.length === 1 ? 'tool' : 'tools' }} behind this spot</span>
              </span>
            </button>
          </li>
        </ul>

        <!-- Details -->
        <div
          v-if="open && openSpot?.spot"
          ref="dialogEl"
          role="dialog"
          tabindex="-1"
          class="mgr-pop absolute z-20 w-[272px] rounded-[14px] p-3 outline-none"
          :aria-label="openMemory ? `Memory: ${short(openMemory.text)}` : openTool ? `Tool: ${openTool.name}` : 'More'"
          :style="dialogStyle"
          @keydown.esc.stop.prevent="close"
        >
          <template v-if="openMemory">
            <div class="flex items-center gap-1.5">
              <span v-if="openMemory.tag" class="mgr-pill">{{ openMemory.tag }}</span>
              <span v-if="recallSet.has(openMemory.id)" class="mgr-pill" data-tone="blue">Recalled now</span>
              <span v-if="outdatedIds.has(openMemory.id)" class="mgr-pill">Outdated</span>
              <span v-if="isOff('memory', openMemory.id, openMemory.disabled)" class="mgr-pill">Off</span>
              <button type="button" class="mgr-x ms-auto" aria-label="Close" @click="close">
                <UIcon name="i-lucide-x" class="size-4" />
              </button>
            </div>
            <p class="m-0 mt-2.5 text-[14px] leading-5 font-medium text-highlighted">
              {{ openMemory.text }}
            </p>
            <div v-if="openMemory.artifact" class="mt-2.5 flex items-center gap-2.5 rounded-[10px] bg-elevated px-2.5 py-2">
              <UIcon :name="artifactLogo(openMemory.artifact)[0]" class="size-[18px] shrink-0" :style="{ color: artifactLogo(openMemory.artifact)[1] }" />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-[13px] text-highlighted">{{ openMemory.artifact.name }}</span>
                <span class="block text-[12px] text-muted">{{ artifactKind(openMemory.artifact) }}</span>
              </span>
              <a v-if="openMemory.artifact.href" :href="openMemory.artifact.href" target="_blank" rel="noopener" class="mgr-btn shrink-0">Open</a>
            </div>
            <p v-if="openMemory.source" class="m-0 mt-2.5 text-[13px] text-toned">
              {{ openMemory.source }}
            </p>
            <label v-if="onToggle" class="mt-3 flex items-center justify-between gap-3 text-[13px] text-highlighted">
              Use this memory
              <button type="button" role="switch" class="mgr-switch" :aria-checked="!isOff('memory', openMemory.id, openMemory.disabled)" @click="toggle('memory', openMemory.id, openMemory.disabled)"><span /></button>
            </label>
            <div class="mt-3 flex items-center gap-3 border-t border-default pt-2.5 text-[12.5px] text-dimmed">
              <span v-if="isNum(openMemory.learned)">Learned {{ formatDate(openMemory.learned) }}</span>
              <span v-if="isNum(openMemory.uses)">Used {{ openMemory.uses }}×</span>
              <button v-if="onForget" type="button" class="mgr-btn ms-auto" @click="forget(openMemory)">
                <UIcon name="i-lucide-trash-2" class="size-3.5" />Forget
              </button>
            </div>
          </template>
          <template v-else-if="openTool">
            <div class="flex items-center gap-2.5">
              <span class="mgr-tile grid size-7 shrink-0 place-items-center rounded-lg">
                <slot name="tool-logo" :tool="openTool">
                  <UIcon v-if="openTool.logo" :name="openTool.logo" class="size-4" :style="{ color: openTool.color }" />
                  <span v-else class="text-[12px] font-semibold">{{ openTool.name.charAt(0) }}</span>
                </slot>
              </span>
              <span class="min-w-0 flex-1 truncate text-[14px] font-medium text-highlighted">{{ openTool.name }}</span>
              <button type="button" class="mgr-x" aria-label="Close" @click="close">
                <UIcon name="i-lucide-x" class="size-4" />
              </button>
            </div>
            <div v-if="openTool.access || openTool.scope || usingSet.has(openTool.id)" class="mt-2.5 flex flex-wrap gap-1.5">
              <span v-if="usingSet.has(openTool.id)" class="mgr-pill" data-tone="blue">In use</span>
              <span v-if="openTool.access" class="mgr-pill">{{ openTool.access }}</span>
              <span v-if="openTool.scope" class="mgr-pill">{{ openTool.scope }}</span>
            </div>
            <p v-if="openTool.note" class="m-0 mt-2.5 text-[13px] text-toned">
              {{ openTool.note }}
            </p>
            <label v-if="onToggle" class="mt-3 flex items-center justify-between gap-3 text-[13px] text-highlighted">
              Allow access
              <button type="button" role="switch" class="mgr-switch" :aria-checked="toolOn(openTool)" @click="toggle('tool', openTool.id, openTool.disabled)"><span /></button>
            </label>
            <div v-if="isNum(openTool.used) || isNum(openTool.calls)" class="mt-3 flex gap-3 border-t border-default pt-2.5 text-[12.5px] text-dimmed">
              <span v-if="isNum(openTool.used)">Used {{ ago(openTool.used, nowMs) }}</span>
              <span v-if="isNum(openTool.calls)">{{ openTool.calls }} calls</span>
            </div>
          </template>
          <template v-else>
            <div class="flex items-center">
              <span class="text-[13px] font-medium text-highlighted">{{ open.kind === 'more' ? `${mem.rest.length} more memories` : `${tls.rest.length} more tools` }}</span>
              <button type="button" class="mgr-x ms-auto" aria-label="Close" @click="close">
                <UIcon name="i-lucide-x" class="size-4" />
              </button>
            </div>
            <ul class="m-0 mt-2 max-h-56 list-none overflow-y-auto p-0">
              <li v-for="m in open.kind === 'more' ? mem.rest : []" :key="m.id">
                <button type="button" class="mgr-row" @click="show('memory', m.id)">
                  <span class="block truncate text-[13px] text-highlighted">{{ m.text }}</span>
                  <span v-if="m.source" class="block truncate text-[12px] text-muted">{{ m.source }}</span>
                </button>
              </li>
              <li v-for="t in open.kind === 'tool-more' ? tls.rest : []" :key="t.id" class="mgr-row">
                <span class="block truncate text-[13px] text-highlighted">{{ t.name }}</span>
                <span class="block truncate text-[12px] text-muted">{{ [t.access, t.scope].filter(Boolean).join(' · ') }}</span>
              </li>
            </ul>
          </template>
        </div>

        <!-- Add -->
        <div
          v-if="addOpen"
          ref="dialogEl"
          role="dialog"
          tabindex="-1"
          :aria-label="`Add to ${agent.name}`"
          class="mgr-pop mgr-add absolute z-20 w-[280px] rounded-[14px] p-3 outline-none"
          :style="{ left: `${AGENT.x + AGENT.w / 2 - 140}px`, top: `${AGENT.y + AGENT.h + 8}px` }"
          @keydown.esc.stop.prevent="close"
        >
          <div class="flex items-center">
            <span class="text-[13.5px] font-medium text-highlighted">Add</span>
            <button type="button" class="mgr-x ms-auto" aria-label="Close" @click="close">
              <UIcon name="i-lucide-x" class="size-4" />
            </button>
          </div>
          <button
            v-if="onAddFiles"
            type="button"
            class="mgr-drop mt-2.5 flex w-full flex-col items-center gap-1 rounded-[10px] px-3 py-4 text-[12.5px] text-muted"
            :data-drag="dragging || undefined"
            @click="fileInput?.click()"
            @dragover.prevent="dragging = true"
            @dragleave="dragging = false"
            @drop.prevent="dragging = false; addFiles($event.dataTransfer?.files)"
          >
            <UIcon name="i-lucide-upload" class="size-[18px] text-toned" />
            <span><span class="text-highlighted">Drop files</span> or browse</span>
          </button>
          <input ref="fileInput" type="file" multiple class="sr-only" tabindex="-1" aria-hidden="true" @change="addFiles(($event.target as HTMLInputElement).files)">
          <ul v-if="onAddTool && catalogLeft.length" class="m-0 mt-2.5 list-none p-0">
            <li v-for="t in catalogLeft" :key="t.id" class="mgr-addrow flex items-center gap-2.5 rounded-lg px-1.5">
              <span class="mgr-tile grid size-6 shrink-0 place-items-center rounded-md">
                <slot name="tool-logo" :tool="t">
                  <UIcon v-if="t.logo" :name="t.logo" class="size-3.5" :style="{ color: t.color }" />
                  <span v-else class="text-[11px] font-semibold">{{ t.name.charAt(0) }}</span>
                </slot>
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-[13px] text-highlighted">{{ t.name }}</span>
                <span v-if="t.access || t.scope" class="block truncate text-[12px] text-muted">{{ [t.access, t.scope].filter(Boolean).join(' · ') }}</span>
              </span>
              <button type="button" class="mgr-btn shrink-0" :aria-label="`Connect ${t.name}`" @click="addTool(t)">
                Connect
              </button>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <!-- Stacked, below 640px -->
    <div v-else class="mgr-stack">
      <div class="mgr-agent relative w-full" role="group" :aria-label="`${agent.name}, ${status}`">
        <span class="flex items-center gap-[11px]">
          <span class="mgr-tile grid size-[30px] shrink-0 place-items-center rounded-lg">
            <slot name="agent-logo" :agent="agent">
              <MemoryGraphMark :working="working" />
            </slot>
          </span>
          <span class="min-w-0 text-start">
            <span class="block truncate text-[13.5px] font-medium text-highlighted">{{ agent.name }}</span>
            <span class="mgr-status block truncate text-[12.5px] text-toned" :data-working="working || undefined">{{ status }}</span>
          </span>
        </span>
      </div>
      <ul class="mgr-hang m-0 list-none p-0" :aria-label="`Memories, ${counts}`">
        <li v-for="m in memories" :key="m.id">
          <button type="button" class="mgr-card" v-bind="cardAttrs('m', m.id, recallSet.has(m.id), isOff('memory', m.id, m.disabled) || outdatedIds.has(m.id))" :aria-label="memLabel(m)" @click="emit('select', m)">
            <MemoryGraphCard :memory="m" :active="recallSet.has(m.id)" :off="isOff('memory', m.id, m.disabled)" :outdated="outdatedIds.has(m.id)" :now="nowMs" />
          </button>
        </li>
      </ul>
      <ul class="mgr-hang m-0 list-none p-0" :aria-label="`Tools, ${toolCounts}`">
        <li v-for="t in tools" :key="t.id">
          <div class="mgr-card" v-bind="cardAttrs('t', t.id, usingSet.has(t.id), !toolOn(t))" role="group" :aria-label="toolLabel(t)">
            <MemoryGraphCard :tool="t" :active="usingSet.has(t.id)" :off="!toolOn(t)" :now="nowMs" />
          </div>
        </li>
      </ul>
    </div>

    <p class="sr-only" aria-live="polite">
      {{ live }}
    </p>
  </section>
</template>

<style>
.mgr {
  --ui-mgr-line: #a6d4f8;
  --ui-mgr-active: #2b8ff0;
  --ui-mgr-tint: #eef6fe;
  --ui-mgr-tint-ring: #b2d8fb;
  --ui-mgr-card: var(--ui-bg);
  --ui-mgr-mark: #3b82f6;
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
}
.dark .mgr, [data-theme='dark'] .mgr {
  --ui-mgr-line: #2d6493;
  --ui-mgr-active: #4ea6ff;
  --ui-mgr-tint: #18283a;
  --ui-mgr-tint-ring: #2b5a87;
  --ui-mgr-card: #1d1d1f;
  --ui-mgr-mark: #4f8ff7;
}
.mgr-line { fill: none; stroke: var(--ui-mgr-line); stroke-width: 1.5; transition: opacity 250ms ease, stroke 250ms ease; }
.mgr-line[data-faded] { opacity: 0.35; }
.mgr-line[data-active] { stroke: var(--ui-mgr-active); stroke-dasharray: 4 4; animation: mgr-march 0.9s linear infinite; }
@keyframes mgr-march { to { stroke-dashoffset: -8; } }
.mgr-related { fill: none; stroke: var(--ui-mgr-active); stroke-width: 1.25; stroke-dasharray: 2 3; opacity: 0.7; }
.mgr-port { fill: var(--ui-bg); stroke: var(--ui-mgr-line); stroke-width: 1.5; }
.mgr-port[data-active] { stroke: var(--ui-mgr-active); }
.mgr-light {
  fill: none;
  stroke: var(--ui-mgr-active);
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-dasharray: 0.28 2;
  stroke-dashoffset: 0.28;
  opacity: 0;
  filter: drop-shadow(0 0 3px var(--ui-mgr-active));
  animation: mgr-light 900ms cubic-bezier(0.45, 0, 0.55, 1) forwards;
}
.mgr-light[data-reverse] { animation-name: mgr-light-back; }
@keyframes mgr-light {
  0% { stroke-dashoffset: 0.28; opacity: 0; }
  20%, 80% { opacity: 1; }
  100% { stroke-dashoffset: -1; opacity: 0; }
}
@keyframes mgr-light-back {
  0% { stroke-dashoffset: -1; opacity: 0; }
  20%, 80% { opacity: 1; }
  100% { stroke-dashoffset: 0.28; opacity: 0; }
}
.mgr-card, .mgr-agent {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: 10px;
  background: var(--ui-mgr-card);
  box-shadow: 0 0 0 1px var(--ui-border), 0 1px 3px rgb(0 0 0 / 0.04);
  text-align: start;
  cursor: pointer;
  transition: background-color 250ms ease, box-shadow 250ms ease, opacity 250ms ease;
}
.mgr-card { padding: 9px 11px; }
.mgr-card:hover { box-shadow: 0 0 0 1px var(--ui-border-accented), 0 2px 8px rgb(0 0 0 / 0.06); }
.mgr-card[data-faded] { opacity: 0.5; }
.mgr-card[data-active] { background: var(--ui-mgr-tint); box-shadow: 0 0 0 1px var(--ui-mgr-tint-ring), 0 0 0 4px color-mix(in oklab, var(--ui-mgr-tint) 60%, transparent); }
.mgr-card[data-born] { animation: mgr-rise 520ms cubic-bezier(0.22, 1, 0.36, 1) both; }
@keyframes mgr-rise { from { opacity: 0; transform: translateY(8px); } }
/* The Gradient Floor, rising from the edge the light came in by */
.mgr-card[data-floor]::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(var(--mgr-dir, to right), color-mix(in oklab, var(--ui-mgr-active) 32%, transparent), transparent 70%);
  animation: mgr-floor 1300ms ease-out forwards;
}
.mgr-card[data-floor='left']::before { --mgr-dir: to right; }
.mgr-card[data-floor='right']::before { --mgr-dir: to left; }
.mgr-card[data-floor='top']::before { --mgr-dir: to bottom; }
.mgr-card[data-floor='bottom']::before { --mgr-dir: to top; }
@keyframes mgr-floor { 0% { opacity: 0; } 25% { opacity: 1; } 100% { opacity: 0; } }
.mgr-agent { padding: 15px 15px 0 14px; box-shadow: 0 0 0 1px var(--ui-border), 0 4px 16px -4px rgb(0 0 0 / 0.08); }
.mgr-agent[aria-disabled='true'] { cursor: default; }
.mgr-add-hint { opacity: 0; transform: translateY(-4px); background: var(--ui-mgr-card); box-shadow: 0 0 0 1px var(--ui-border), 0 2px 6px rgb(0 0 0 / 0.06); transition: opacity 150ms ease, transform 150ms ease; }
.mgr-agent:hover + .mgr-add-hint, .mgr-agent:focus-visible + .mgr-add-hint { opacity: 1; transform: none; }
.mgr-tile { background: var(--ui-mgr-card); box-shadow: 0 0 0 1px var(--ui-border); }
.mgr-chip { background: var(--ui-mgr-card); box-shadow: 0 0 0 1px var(--ui-border); opacity: 0.45; filter: grayscale(0.6); transition: opacity 250ms ease, filter 250ms ease, background-color 250ms ease; }
.mgr-chip[data-active] { opacity: 1; filter: none; background: var(--ui-mgr-tint); box-shadow: 0 0 0 1px var(--ui-mgr-tint-ring); }
.mgr-mark > span { background: var(--ui-mgr-mark); }
.mgr-mark[data-working] > span { animation: mgr-twinkle 900ms ease-in-out infinite alternate; }
@keyframes mgr-twinkle { from { opacity: 1; } to { opacity: 0.25; } }
.mgr-status[data-working] {
  background: linear-gradient(90deg, var(--ui-text-toned) 30%, var(--ui-text-highlighted) 50%, var(--ui-text-toned) 70%) 0 0 / 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: mgr-shimmer 1.6s linear infinite;
}
@keyframes mgr-shimmer { from { background-position: 100% 0; } to { background-position: -150% 0; } }
.mgr-pop { background: var(--ui-mgr-card); box-shadow: 0 0 0 1px var(--ui-border), 0 12px 32px -8px rgb(0 0 0 / 0.16); animation: mgr-pop 180ms cubic-bezier(0.22, 1, 0.36, 1) both; }
.dark .mgr-pop { background: #232325; }
@keyframes mgr-pop { from { opacity: 0; transform: translateY(-4px) scale(0.98); } }
.mgr-pill { display: inline-flex; height: 22px; align-items: center; border-radius: 6px; padding: 0 7px; background: var(--ui-bg-elevated); font-size: 12px; color: var(--ui-text-toned); }
.mgr-pill[data-tone='blue'] { background: var(--ui-mgr-tint); color: var(--ui-mgr-active); }
.mgr-x { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 6px; color: var(--ui-text-muted); cursor: pointer; }
.mgr-x:hover { background: var(--ui-bg-elevated); color: var(--ui-text-highlighted); }
.mgr-btn { display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 9px; border-radius: 8px; font-size: 12.5px; color: var(--ui-text-highlighted); box-shadow: inset 0 0 0 1px var(--ui-border); cursor: pointer; }
.mgr-btn:hover { background: var(--ui-bg-elevated); }
.mgr-switch { position: relative; width: 30px; height: 18px; flex-shrink: 0; border-radius: 9999px; background: var(--ui-bg-accented); cursor: pointer; transition: background-color 200ms ease; }
.mgr-switch > span { position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 9999px; background: #fff; box-shadow: 0 1px 2px rgb(0 0 0 / 0.2); transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1); }
.mgr-switch[aria-checked='true'] { background: var(--ui-mgr-active); }
.mgr-switch[aria-checked='true'] > span { transform: translateX(12px); }
.mgr-row { display: block; width: 100%; padding: 6px 8px; border-radius: 8px; text-align: start; }
button.mgr-row { cursor: pointer; }
button.mgr-row:hover { background: var(--ui-bg-elevated); }
.mgr-drop { box-shadow: inset 0 0 0 1px var(--ui-border-accented); background-image: none; border: 1px dashed transparent; cursor: pointer; transition: background-color 150ms ease; }
.mgr-drop:hover, .mgr-drop[data-drag] { background: var(--ui-mgr-tint); }
.mgr-addrow { min-height: 40px; }
.mgr-addrow:hover { background: var(--ui-bg-elevated); }
.mgr :focus { outline: none; }
.mgr :focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.mgr-stack { display: grid; gap: 10px; }
.mgr-stack .mgr-agent { height: auto; padding: 12px 14px; }
.mgr-hang { display: grid; gap: 8px; margin-inline-start: 14px !important; padding-inline-start: 16px !important; border-inline-start: 1.5px solid var(--ui-mgr-line); }
.mgr-hang > li { position: relative; }
.mgr-hang > li::before { content: ''; position: absolute; inset-inline-start: -16px; top: 50%; width: 16px; border-top: 1.5px solid var(--ui-mgr-line); }
.mgr-hang .mgr-card { height: auto; }
@media (hover: none) {
  .mgr-x { width: 36px; height: 36px; }
  .mgr-switch { width: 38px; height: 22px; }
  .mgr-switch > span { width: 18px; height: 18px; }
  .mgr-switch[aria-checked='true'] > span { transform: translateX(16px); }
  .mgr-addrow { min-height: 48px; }
}
@media (prefers-reduced-motion: reduce) {
  .mgr *, .mgr *::before { animation: none !important; transition: none !important; }
}
</style>

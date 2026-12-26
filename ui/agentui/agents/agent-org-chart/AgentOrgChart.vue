<script lang="ts">
import type { Component } from 'vue'

/** An Iconify name or a component that renders a logo */
export type OrgGlyph = string | Component

export interface OrgNode {
  id: string
  kind: 'person' | 'agent'
  name: string
  /** Whom it reports to – a manager, an owner, or the agent a sub-agent runs under */
  parent?: string
  /** People: their role */
  role?: string
  /** People: a photo URL */
  avatar?: string
  /** Agents: the model */
  model?: string
  /** The model maker's logo */
  logo?: OrgGlyph
  /** Tool logos sit on white chips; `color` tints a one-colour logo */
  tools?: { name: string, logo?: OrgGlyph, color?: string }[]
  status?: 'working' | 'waiting' | 'idle'
  /** What the agent is on right now */
  task?: string
  color?: string
  /** Agents: nine 0/1 cells for the pixel mark, row by row – made from the id when left out */
  pattern?: number[]
}

export interface OrgEscalation {
  id: string
  /** The agent that asks */
  from: string
  /** Whom it asks – the nearest person above the agent when left out */
  to?: string
  label?: string
}

// Theme-aware defaults, set in the style block
const PALETTE = [1, 2, 3, 4, 5].map(i => `var(--aoc-c${i})`)
const CARD_W = 182
const CARD_H = 80
const GAP_X = 14
const GAP_Y = 36
// How long an escalation takes to climb to its person, however many lines
const TRAVEL_MS = 1300
// A quadratic quarter corner is this many times its radius long
const CORNER = 1.6232
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import PixelMark from '../_shared/PixelMark.vue'
import { useKeepInside } from '../_shared/keep-inside'
import { rolledPattern } from '../_shared/pixel-patterns'

export interface AgentOrgChartProps {
  nodes: OrgNode[]
  escalations?: OrgEscalation[]
  /** The name in the bar */
  title?: string
  /** Shows Approve on each request in its person's card */
  onApprove?: (escalation: OrgEscalation) => void
  /** Shows Reply next to Approve */
  onReply?: (escalation: OrgEscalation) => void
}

const props = withDefaults(defineProps<AgentOrgChartProps>(), {
  escalations: () => [],
  title: 'Org chart',
})
const colorOf = (id: string) => agentColor.value.get(id) ?? 'var(--ui-primary)'
const MARK = { size: 16, transition: 'opacity 240ms ease' } as const
// All nine cells for people, else the node's own pattern or one from its id
function markOf(seed: string, pattern?: number[], full?: boolean) {
  if (full) return undefined
  return pattern?.length === 9 ? pattern : rolledPattern(seed)
}

const uid = useId()

/* ---------- Tree ---------- */
const nodeMap = computed(() => {
  const map = new Map<string, OrgNode>()
  for (const n of props.nodes) if (n && !map.has(n.id)) map.set(n.id, n)
  return map
})
const children = computed(() => {
  const map = new Map<string | undefined, OrgNode[]>()
  for (const n of nodeMap.value.values()) {
    const p = n.parent && nodeMap.value.has(n.parent) && n.parent !== n.id ? n.parent : undefined
    map.set(p, [...(map.get(p) ?? []), n])
  }
  return map
})
const roots = computed(() => children.value.get(undefined) ?? [])
const agentColor = computed(() => {
  const map = new Map<string, string>()
  let i = 0
  for (const n of nodeMap.value.values()) if (n.kind === 'agent') map.set(n.id, n.color ?? PALETTE[i++ % PALETTE.length]!)
  return map
})

// Depth-first order, with level and place among siblings
const flat = computed(() => {
  const out: { node: OrgNode, level: number, pos: number, size: number, parent?: string }[] = []
  const seen = new Set<string>()
  const walk = (list: OrgNode[], level: number, parent?: string) => {
    list.forEach((n, i) => {
      if (seen.has(n.id)) return
      seen.add(n.id)
      out.push({ node: n, level, pos: i + 1, size: list.length, parent })
      walk(children.value.get(n.id) ?? [], level + 1, n.id)
    })
  }
  walk(roots.value, 1)
  return out
})
const flatIndex = computed(() => new Map(flat.value.map((f, i) => [f.node.id, i])))

function ancestors(id: string) {
  const out: string[] = []
  let cur = nodeMap.value.get(id)?.parent
  while (cur && nodeMap.value.has(cur) && !out.includes(cur)) {
    out.push(cur)
    cur = nodeMap.value.get(cur)?.parent
  }
  return out
}

/* ---------- Escalations ---------- */
const openEsc = computed(() => {
  const seen = new Set<string>()
  return props.escalations
    .filter(e => e && !seen.has(e.id) && seen.add(e.id) && nodeMap.value.get(e.from)?.kind === 'agent')
    .map((e) => {
      const to = e.to && nodeMap.value.has(e.to) ? e.to : ancestors(e.from).find(a => nodeMap.value.get(a)?.kind === 'person')
      return to ? { ...e, to } : null
    })
    .filter(Boolean) as (OrgEscalation & { to: string })[]
})
function requestsFor(id: string) {
  return openEsc.value.filter(e => e.to === id && !travelling.value.has(e.id))
}
// Includes requests still on their way, for the dot on the person's photo
function pendingFor(id: string) {
  return openEsc.value.some(e => e.to === id)
}
function statusOf(n: OrgNode) {
  if (openEsc.value.some(e => e.from === n.id)) return 'waiting'
  return n.status ?? 'idle'
}
function chainOf(e: OrgEscalation & { to: string }) {
  const out = [e.from]
  let cur: string | undefined = e.from
  while (cur && cur !== e.to && out.length < 50) {
    cur = nodeMap.value.get(cur)?.parent
    if (cur) out.push(cur)
  }
  return out
}
// Edges (child id) the escalation travels along, agent up to its person
const escEdges = computed(() => {
  const set = new Set<string>()
  for (const e of openEsc.value) chainOf(e).slice(0, -1).forEach(id => set.add(id))
  return set
})
// Ports that lit up once a request has landed
const litPorts = computed(() => {
  const set = new Set<string>()
  for (const e of openEsc.value) if (!travelling.value.has(e.id)) chainOf(e).slice(1).forEach(id => set.add(id))
  return set
})

// New escalations climb the lines first, then land with a ring on the person's card
const known = new Set<string>()
const arrived = ref<Record<string, string>>({})
const travelling = ref<Set<string>>(new Set())
const said = ref('')
let started = false
let hopTimers: ReturnType<typeof setTimeout>[] = []
watch(openEsc, (list) => {
  for (const e of list) {
    if (known.has(e.id)) continue
    known.add(e.id)
    if (!started) continue
    travelling.value = new Set([...travelling.value, e.id])
    const from = nodeMap.value.get(e.from)?.name
    const to = nodeMap.value.get(e.to)?.name
    said.value = `${from} asks ${to}${e.label ? `: ${e.label}` : ''}`
    hopTimers.push(setTimeout(() => {
      const next = new Set(travelling.value)
      next.delete(e.id)
      travelling.value = next
      arrived.value = { ...arrived.value, [e.to]: e.id }
    }, TRAVEL_MS))
  }
}, { immediate: true })
onMounted(() => (started = true))
onBeforeUnmount(() => hopTimers.forEach(clearTimeout))

const counts = computed(() => {
  const all = [...nodeMap.value.values()]
  const agents = all.filter(n => n.kind === 'agent')
  return {
    people: all.length - agents.length,
    agents: agents.length,
    working: agents.filter(a => statusOf(a) === 'working').length,
    waiting: openEsc.value.length,
  }
})

/* ---------- Layout ---------- */
interface Box { id: string, x: number, y: number }
const layout = computed(() => {
  const boxes = new Map<string, Box>()
  const placed = new Set<string>()
  const width = (id: string, depth = 0): number => {
    const kids = (children.value.get(id) ?? []).filter(k => depth < 50)
    if (!kids.length) return CARD_W
    return Math.max(CARD_W, kids.reduce((s, k) => s + width(k.id, depth + 1), 0) + GAP_X * (kids.length - 1))
  }
  const place = (n: OrgNode, left: number, level: number) => {
    if (placed.has(n.id)) return
    placed.add(n.id)
    const w = width(n.id)
    boxes.set(n.id, { id: n.id, x: left + w / 2 - CARD_W / 2, y: level * (CARD_H + GAP_Y) })
    let x = left + (w - (children.value.get(n.id) ?? []).reduce((s, k) => s + width(k.id), 0) - GAP_X * Math.max(0, (children.value.get(n.id) ?? []).length - 1)) / 2
    for (const k of children.value.get(n.id) ?? []) {
      place(k, x, level + 1)
      x += width(k.id) + GAP_X
    }
  }
  let x = 0
  for (const r of roots.value) {
    place(r, x, 0)
    x += width(r.id) + GAP_X * 2
  }
  const all = [...boxes.values()]
  const w = Math.max(CARD_W, ...all.map(b => b.x + CARD_W))
  const h = Math.max(CARD_H, ...all.map(b => b.y + CARD_H))
  return { boxes, w, h }
})
const edges = computed(() => {
  const out: { id: string, d: string, tip: string, level: number }[] = []
  for (const f of flat.value) {
    if (!f.parent) continue
    const p = layout.value.boxes.get(f.parent)
    const c = layout.value.boxes.get(f.node.id)
    if (!p || !c) continue
    const x1 = p.x + CARD_W / 2
    const y1 = p.y + CARD_H
    const x2 = c.x + CARD_W / 2
    const mid = y1 + 18
    const dx = x2 - x1
    const s = Math.sign(dx)
    const r1 = Math.min(8, Math.abs(dx) / 2)
    const r2 = Math.min(6, Math.abs(dx) / 2)
    const d = Math.abs(dx) < 1
      ? `M${x1} ${y1}V${c.y - 6}`
      : `M${x1} ${y1}V${mid - r1}Q${x1} ${mid} ${x1 + s * r1} ${mid}H${x2 - s * r2}Q${x2} ${mid} ${x2} ${mid + r2}V${c.y - 6}`
    out.push({ id: f.node.id, d, tip: `M${x2 - 4} ${c.y - 7}L${x2} ${c.y}L${x2 + 4} ${c.y - 7}Z`, level: f.level })
  }
  return out
})
// One port under each card that has reports
const ports = computed(() => [...new Set(flat.value.map(f => f.parent).filter(Boolean) as string[])]
  .map(id => ({ id, b: layout.value.boxes.get(id) }))
  .filter(p => p.b)
  .map(p => ({ id: p.id, x: p.b!.x + CARD_W / 2, y: p.b!.y + CARD_H })))
// One line per escalation, from the agent's card up to its person's port, with its length for the dashes
const escPaths = computed(() => openEsc.value.flatMap((e) => {
  const chain = chainOf(e)
  if (chain.length < 2) return []
  let d = ''
  let len = 0
  let last = 0
  for (let i = 0; i < chain.length - 1; i++) {
    const c = layout.value.boxes.get(chain[i]!)
    const p = layout.value.boxes.get(chain[i + 1]!)
    if (!c || !p) return []
    const x2 = c.x + CARD_W / 2
    const x1 = p.x + CARD_W / 2
    const y1 = p.y + CARD_H
    const mid = y1 + 18
    const dx = x1 - x2
    const r = Math.min(8, Math.abs(dx) / 2)
    const s = Math.sign(dx)
    if (!d) {
      d = `M${x2} ${c.y}`
      last = c.y
    }
    if (Math.abs(dx) < 1) {
      d += `V${y1}`
      len += last - y1
    }
    else {
      d += `V${mid + r}Q${x2} ${mid} ${x2 + s * r} ${mid}H${x1 - s * r}Q${x1} ${mid} ${x1} ${mid - r}V${y1}`
      len += last - (mid + r) + Math.abs(dx) - 2 * r + 2 * CORNER * r + (mid - r - y1)
    }
    last = y1
  }
  return [{ id: e.id, d, len }]
}))

const box = ref<HTMLElement>()
const boxW = ref(0)
let ro: ResizeObserver | undefined
onMounted(() => {
  boxW.value = box.value?.clientWidth ?? 0
  if (typeof ResizeObserver !== 'undefined' && box.value) {
    ro = new ResizeObserver(() => (boxW.value = box.value?.clientWidth ?? 0))
    ro.observe(box.value)
  }
  document.addEventListener('pointerdown', onDocDown)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  document.removeEventListener('pointerdown', onDocDown)
})
// Wide enough: a tree; otherwise an indented list
const asList = computed(() => boxW.value > 0 && boxW.value < layout.value.w)

/* ---------- Focus, hover, details ---------- */
const focusId = ref<string | null>(null)
const tabId = computed(() => focusId.value ?? flat.value[0]?.node.id)
const hoverId = ref<string | null>(null)
const chain = computed(() => {
  const id = hoverId.value
  return id ? new Set([id, ...ancestors(id)]) : null
})
const itemEls = ref<Record<string, HTMLElement>>({})
const detailId = ref<string | null>(null)
const detailEl = ref<HTMLElement>()

function focusNode(id: string | undefined) {
  if (!id) return
  focusId.value = id
  void nextTick(() => itemEls.value[id]?.focus())
}
function toggleDetail(id: string) {
  detailId.value = detailId.value === id ? null : id
  if (detailId.value) {
    void nextTick(() => {
      const el = detailEl.value
      ;(el?.querySelector<HTMLElement>('[data-approve]') ?? el?.querySelector<HTMLElement>('button'))?.focus()
    })
  }
}
function closeDetail() {
  const id = detailId.value
  detailId.value = null
  if (id) focusNode(id)
}
function onDocDown(e: PointerEvent) {
  if (!detailId.value) return
  const t = e.target as Node
  if (detailEl.value?.contains(t) || itemEls.value[detailId.value]?.contains(t)) return
  detailId.value = null
}

function siblingsOnLevel(id: string) {
  const b = layout.value.boxes.get(id)
  if (!b) return []
  return [...layout.value.boxes.values()].filter(o => o.y === b.y).sort((a, c) => a.x - c.x).map(o => o.id)
}
function onItemKey(e: KeyboardEvent, id: string) {
  const f = flat.value[flatIndex.value.get(id) ?? 0]
  if (!f) return
  const firstChild = (children.value.get(id) ?? [])[0]?.id
  const idx = flatIndex.value.get(id) ?? 0
  let to: string | undefined
  const tree = !asList.value
  switch (e.key) {
    case 'ArrowUp':
      to = tree ? f.parent : flat.value[idx - 1]?.node.id
      break
    case 'ArrowDown':
      to = tree ? firstChild : flat.value[idx + 1]?.node.id
      break
    case 'ArrowLeft':
      if (tree) {
        const row = siblingsOnLevel(id)
        to = row[row.indexOf(id) - 1]
      }
      else {
        to = f.parent
      }
      break
    case 'ArrowRight':
      if (tree) {
        const row = siblingsOnLevel(id)
        to = row[row.indexOf(id) + 1]
      }
      else {
        to = firstChild
      }
      break
    case 'Home':
      to = flat.value[0]?.node.id
      break
    case 'End':
      to = flat.value[flat.value.length - 1]?.node.id
      break
    case 'Enter':
    case ' ':
      e.preventDefault()
      toggleDetail(id)
      return
    case 'Escape':
      if (detailId.value) {
        e.preventDefault()
        closeDetail()
      }
      return
    default:
      return
  }
  e.preventDefault()
  focusNode(to)
}

// Direct reports who are people, plus every agent below – sub-agents included, down to the next person
function owned(id: string) {
  const kids = children.value.get(id) ?? []
  const agents: OrgNode[] = []
  const walk = (pid: string) => {
    for (const k of children.value.get(pid) ?? []) {
      if (k.kind !== 'agent' || agents.includes(k)) continue
      agents.push(k)
      walk(k.id)
    }
  }
  walk(id)
  return [...kids.filter(k => k.kind === 'person'), ...agents]
}
function footerText(n: OrgNode) {
  const kids = owned(n.id)
  const people = kids.filter(k => k.kind === 'person').length
  const agents = kids.length - people
  if (people && !agents) return `Leads ${people} ${people === 1 ? 'person' : 'people'}`
  if (agents && !people) return `Owns ${agents} ${agents === 1 ? 'agent' : 'agents'}`
  if (people && agents) return `${people} people · ${agents} agents`
  return 'No reports'
}
function itemLabel(n: OrgNode) {
  const parts = [n.name]
  if (n.kind === 'person') {
    if (n.role) parts.push(n.role)
    parts.push(footerText(n))
    const r = requestsFor(n.id)
    if (r.length) parts.push(`${r.length} ${r.length === 1 ? 'request' : 'requests'} waiting`)
  }
  else {
    parts.push(`agent${n.model ? `, ${n.model}` : ''}`, statusOf(n))
    if (n.tools?.length) parts.push(`uses ${n.tools.map(t => t.name).join(', ')}`)
  }
  return parts.join(', ')
}
function tint(id: string) {
  const c = agentColor.value.get(id) ?? 'var(--ui-primary)'
  return { background: `color-mix(in srgb, ${c} var(--aoc-tint), var(--aoc-top))`, boxShadow: `inset 0 0 0 0.5px color-mix(in srgb, ${c} 32%, transparent)` }
}
function topStyle(n: OrgNode) {
  if (n.kind === 'agent') {
    const c = agentColor.value.get(n.id)
    return {
      backgroundImage: `radial-gradient(90% 130% at 0% 0%, color-mix(in srgb, ${c} 10%, transparent), transparent 70%), radial-gradient(70% 120% at 100% 100%, color-mix(in srgb, ${c} 6%, transparent), transparent 70%)`,
      boxShadow: `0 0 0 0.5px color-mix(in srgb, ${c} 26%, transparent), 0 1px 2px rgb(0 0 0 / 0.05)`,
    }
  }
  if (requestsFor(n.id).length) {
    return {
      backgroundImage: 'radial-gradient(90% 130% at 0% 0%, color-mix(in srgb, var(--aoc-warn) 12%, transparent), transparent 70%)',
      boxShadow: '0 0 0 0.5px color-mix(in srgb, var(--aoc-warn) 35%, transparent), 0 1px 2px rgb(0 0 0 / 0.05)',
    }
  }
  return undefined
}
const detailNode = computed(() => (detailId.value ? nodeMap.value.get(detailId.value) : undefined))
const detailStyle = computed(() => {
  const id = detailId.value
  if (!id) return {}
  if (asList.value) {
    const el = itemEls.value[id]
    return { left: '0px', top: `${(el?.offsetTop ?? 0) + (el?.offsetHeight ?? 0) + 6}px` }
  }
  const b = layout.value.boxes.get(id)
  if (!b) return {}
  const offsetX = Math.max(0, (boxW.value - layout.value.w) / 2)
  const left = Math.max(0, Math.min(offsetX + b.x + CARD_W / 2 - 140, boxW.value - 280))
  return { left: `${left}px`, top: `${b.y + CARD_H + 10}px` }
})
useKeepInside(detailEl, detailStyle, { anchor: () => (detailId.value ? itemEls.value[detailId.value] : null), gap: 10 })
</script>

<template>
  <section class="aoc relative w-full px-4 pt-3.5 pb-4 text-[13px] text-(--aoc-muted)" :aria-label="title">
    <span class="sr-only" role="status" aria-live="polite">{{ said }}</span>

    <!-- Bar -->
    <div class="flex h-5 items-center gap-2">
      <h3 class="m-0 mr-auto text-[13px] leading-5 font-medium text-highlighted">
        {{ title }}
      </h3>
      <span v-if="counts.waiting" class="aoc-fade rounded-md bg-(--aoc-warn)/14 px-[7px] text-xs leading-5 font-medium text-(--aoc-warn-text)">
        <span :key="counts.waiting" class="aoc-roll inline-block">{{ counts.waiting }}</span> waiting
      </span>
      <span class="text-xs text-(--aoc-dimmed)">
        {{ counts.people }} {{ counts.people === 1 ? 'person' : 'people' }} ·
        <span :key="counts.working" class="aoc-roll inline-block">{{ counts.working }}</span>/{{ counts.agents }} working
      </span>
    </div>

    <div ref="box" class="relative mt-[18px]">
      <!-- Tree -->
      <div
        role="tree"
        :aria-label="title"
        class="relative"
        :class="asList ? 'grid gap-2' : 'mx-auto'"
        :style="asList ? undefined : { width: `${layout.w}px`, height: `${layout.h}px` }"
      >
        <svg
          v-if="!asList"
          class="pointer-events-none absolute inset-0 overflow-visible"
          :width="layout.w"
          :height="layout.h"
          aria-hidden="true"
        >
          <path
            v-for="e in edges"
            :key="e.id"
            :d="e.d"
            fill="none"
            stroke="var(--aoc-edge)"
            stroke-width="1.5"
            pathLength="1"
            class="aoc-edge transition-opacity duration-300"
            :style="{ opacity: chain && !(chain.has(e.id)) ? 0.3 : 1 }"
          />
          <g v-for="p in escPaths" :key="p.id" fill="none" stroke-width="1.5" :style="{ '--n': p.len }">
            <path :d="p.d" class="aoc-trail" stroke-linecap="round" stroke-linejoin="round" :stroke-dasharray="p.len" />
            <path
              v-for="l in 8"
              :key="l"
              :d="p.d"
              class="aoc-light"
              stroke="var(--aoc-warn)"
              stroke-opacity="0.4"
              :stroke-dasharray="`${l * 12} ${p.len + 192}`"
              :style="{ '--l': l * 12 }"
            />
          </g>
          <path
            v-for="e in edges"
            :key="`a-${e.id}`"
            :d="e.tip"
            class="aoc-tip transition-[fill,opacity] duration-300"
            :fill="escEdges.has(e.id) ? 'var(--aoc-trail)' : 'var(--aoc-edge)'"
            :style="{ opacity: chain && !(chain.has(e.id)) ? 0.3 : 1 }"
          />
        </svg>

        <div
          v-for="(f, i) in flat"
          :key="f.node.id"
          :ref="el => { if (el) itemEls[f.node.id] = el as HTMLElement }"
          role="treeitem"
          :aria-level="f.level"
          :aria-posinset="f.pos"
          :aria-setsize="f.size"
          :aria-expanded="detailId === f.node.id"
          :aria-label="itemLabel(f.node)"
          :tabindex="tabId === f.node.id ? 0 : -1"
          class="aoc-card group outline-none"
          :class="asList ? 'relative' : 'absolute'"
          :style="asList
            ? { marginLeft: `${(f.level - 1) * 22}px`, maxWidth: `${CARD_W + 80}px`, animationDelay: `${i * 70}ms` }
            : { left: `${layout.boxes.get(f.node.id)?.x}px`, top: `${layout.boxes.get(f.node.id)?.y}px`, width: `${CARD_W}px`, animationDelay: `${i * 70}ms` }"
          :data-dim="chain && !chain.has(f.node.id) ? '' : undefined"
          @click="focusId = f.node.id; toggleDetail(f.node.id)"
          @focus="focusId = f.node.id; hoverId = f.node.id"
          @blur="hoverId = null"
          @pointerenter="hoverId = f.node.id"
          @pointerleave="hoverId = null"
          @keydown="onItemKey($event, f.node.id)"
        >
          <div
            :key="arrived[f.node.id]"
            class="aoc-inner relative h-20 cursor-pointer rounded-[10px] transition-transform duration-300"
            :class="{ 'aoc-ring': arrived[f.node.id] && requestsFor(f.node.id).length }"
          >
            <!-- Top: who -->
            <div class="aoc-top flex h-[52px] items-center gap-[9px] rounded-[10px] px-2.5" :style="topStyle(f.node)">
              <span class="relative shrink-0">
                <template v-if="f.node.kind === 'person'">
                  <span class="aoc-face block size-[30px] overflow-hidden rounded-full">
                    <img v-if="f.node.avatar" :src="f.node.avatar" :alt="f.node.name" class="size-full object-cover">
                    <span v-else class="grid size-full place-items-center">
                      <PixelMark v-bind="MARK" color="var(--aoc-muted)" :size="16" />
                    </span>
                  </span>
                  <span
                    v-if="pendingFor(f.node.id)"
                    class="aoc-pop absolute top-0 right-0 size-[7px] rounded-full bg-(--aoc-warn) shadow-[0_0_0_1.5px_var(--aoc-top)]"
                    aria-hidden="true"
                  />
                </template>
                <template v-else>
                  <span class="grid size-[30px] place-items-center rounded-lg" :style="tint(f.node.id)">
                    <PixelMark v-bind="MARK" :cells="markOf(f.node.id, f.node.pattern)" :twinkle="statusOf(f.node) === 'working'" :color="colorOf(f.node.id)" :class="statusOf(f.node) === 'idle' && 'opacity-40'" />
                  </span>
                  <span
                    v-if="statusOf(f.node) === 'waiting'"
                    class="aoc-pop absolute -top-0.5 -right-0.5 size-[9px] rounded-full bg-(--aoc-warn) shadow-[0_0_0_2px_var(--aoc-top)]"
                    aria-hidden="true"
                  />
                </template>
              </span>
              <span class="grid min-w-0 flex-1">
                <span class="truncate text-[13px] leading-[17px] font-medium text-highlighted">{{ f.node.name }}</span>
                <span class="flex min-w-0 items-center gap-1 text-xs leading-4 text-(--aoc-dimmed)">
                  <template v-if="f.node.kind === 'agent'">
                    <span v-if="f.node.logo" class="flex shrink-0 text-highlighted" aria-hidden="true">
                      <UIcon v-if="typeof f.node.logo === 'string'" :name="f.node.logo" class="size-3" />
                      <component :is="f.node.logo" v-else />
                    </span>
                    <span class="truncate">{{ f.node.model }}</span>
                  </template>
                  <span v-else class="truncate">{{ f.node.role }}</span>
                </span>
              </span>
            </div>

            <!-- Footer strip -->
            <div class="flex h-7 items-center gap-1.5 px-2.5 text-[11.5px] leading-4 font-medium">
              <span v-if="f.node.kind === 'person' && requestsFor(f.node.id).length" :key="requestsFor(f.node.id)[0]!.id" class="aoc-fade flex min-w-0 flex-1 items-center gap-1.5">
                <span class="grid size-[18px] shrink-0 place-items-center rounded-[5px]" :style="tint(requestsFor(f.node.id)[0]!.from)">
                  <PixelMark v-bind="MARK" :cells="markOf(requestsFor(f.node.id)[0]!.from, nodeMap.get(requestsFor(f.node.id)[0]!.from)?.pattern)" :color="colorOf(requestsFor(f.node.id)[0]!.from)" :size="10.88" />
                </span>
                <span class="min-w-0 flex-1 truncate text-(--aoc-warn-text)">
                  {{ nodeMap.get(requestsFor(f.node.id)[0]!.from)?.name }} asks<template v-if="requestsFor(f.node.id).length > 1"> · +{{ requestsFor(f.node.id).length - 1 }}</template>
                </span>
                <span class="shrink-0 text-(--aoc-warn-text)" aria-hidden="true">→</span>
              </span>
              <template v-else-if="f.node.kind === 'person'">
                <span class="flex shrink-0 gap-0.5">
                  <template v-for="k in owned(f.node.id).slice(0, 3)" :key="k.id">
                    <span v-if="k.kind === 'person'" class="aoc-face block size-3.5 overflow-hidden rounded-full">
                      <img v-if="k.avatar" :src="k.avatar" :alt="k.name" class="size-full object-cover">
                    </span>
                    <span v-else class="grid size-3.5 place-items-center rounded-[3.5px]" :style="tint(k.id)">
                      <PixelMark v-bind="MARK" :cells="markOf(k.id, k.pattern)" :twinkle="statusOf(k) === 'working'" :color="colorOf(k.id)" :size="9.28" :class="statusOf(k) === 'idle' && 'opacity-40'" />
                    </span>
                  </template>
                </span>
                <span class="min-w-0 truncate text-(--aoc-muted)">{{ footerText(f.node) }}</span>
              </template>
              <template v-else>
                <span class="flex shrink-0 items-center">
                  <span
                    v-for="(t, ti) in (f.node.tools ?? []).slice(0, 3)"
                    :key="t.name"
                    class="aoc-tool relative -mr-[5px] grid size-[18px] place-items-center rounded-[5px] bg-white text-neutral-900"
                    :style="{ zIndex: 3 - ti }"
                    :title="t.name"
                  >
                    <UIcon v-if="!t.logo || typeof t.logo === 'string'" :name="(t.logo as string) ?? 'i-lucide-wrench'" class="size-[11px]" :style="t.color ? { color: t.color } : undefined" />
                    <component :is="t.logo" v-else />
                  </span>
                  <span v-if="(f.node.tools?.length ?? 0) > 3" class="ml-[9px] text-(--aoc-dimmed) tabular-nums">+{{ f.node.tools!.length - 3 }}</span>
                </span>
                <span
                  v-if="statusOf(f.node) === 'waiting'"
                  class="-mr-1 ml-auto shrink-0 rounded-[5px] bg-(--aoc-warn)/14 px-[5px] leading-[18px] text-(--aoc-warn-text)"
                >Waiting</span>
                <span v-else-if="statusOf(f.node) === 'working'" class="aoc-shine ml-auto shrink-0">Working</span>
                <span v-else class="ml-auto shrink-0 text-(--aoc-faint)">Idle</span>
              </template>
            </div>
          </div>
        </div>

        <!-- Ports sit on the card's bottom edge, so they draw over the cards -->
        <svg
          v-if="!asList"
          class="pointer-events-none absolute inset-0 overflow-visible"
          :width="layout.w"
          :height="layout.h"
          aria-hidden="true"
        >
          <circle
            v-for="p in ports"
            :key="`p-${p.id}`"
            :cx="p.x"
            :cy="p.y"
            r="3.25"
            fill="var(--aoc-top)"
            stroke-width="1.5"
            class="aoc-port transition-[stroke,opacity] duration-300"
            :stroke="litPorts.has(p.id) ? 'var(--aoc-trail)' : 'var(--aoc-edge)'"
            :style="{ opacity: chain && !(chain.has(p.id)) ? 0.3 : 1 }"
          />
        </svg>
      </div>

      <!-- Details -->
      <div
        v-if="detailNode"
        :id="`${uid}-detail`"
        ref="detailEl"
        class="aoc-detail absolute z-20 w-[280px] rounded-xl bg-default p-3.5 shadow-lg ring ring-default"
        :style="detailStyle"
        role="dialog"
        :aria-label="detailNode.name"
        @keydown.esc.stop.prevent="closeDetail"
      >
        <div class="flex items-center gap-2.5">
          <UAvatar v-if="detailNode.kind === 'person' && detailNode.avatar" :src="detailNode.avatar" :alt="detailNode.name" size="md" />
          <span v-else class="grid size-8 place-items-center rounded-lg bg-elevated">
            <PixelMark v-bind="MARK" :cells="markOf(detailNode.id, detailNode.pattern, detailNode.kind === 'person')" :color="detailNode.kind === 'agent' ? colorOf(detailNode.id) : 'var(--ui-text-muted)'" :size="16" />
          </span>
          <span class="grid min-w-0 flex-1 leading-tight">
            <span class="truncate text-[13px] font-medium text-highlighted">{{ detailNode.name }}</span>
            <span class="truncate text-xs text-muted">{{ detailNode.kind === 'person' ? detailNode.role : detailNode.model }}</span>
          </span>
        </div>

        <template v-if="detailNode.kind === 'person'">
          <div v-for="r in requestsFor(detailNode.id)" :key="r.id" class="mt-3 rounded-lg bg-(--aoc-warn)/8 p-3 ring ring-(--aoc-warn)/25">
            <div class="flex items-center gap-2 font-medium text-(--aoc-warn-text)">
              <PixelMark v-bind="MARK" :cells="markOf(r.from, nodeMap.get(r.from)?.pattern)" :color="colorOf(r.from)" :size="12" />
              {{ nodeMap.get(r.from)?.name }} asks
            </div>
            <p v-if="r.label" class="m-0 mt-1.5 text-[13.5px] text-highlighted">
              {{ r.label }}
            </p>
            <div v-if="onApprove || onReply" class="mt-3 flex justify-end gap-1.5">
              <UButton v-if="onReply" label="Reply" color="neutral" variant="soft" size="xs" @click="onReply(r)" />
              <UButton v-if="onApprove" label="Approve" color="neutral" size="xs" data-approve @click="onApprove(r)" />
            </div>
          </div>
          <p v-if="!requestsFor(detailNode.id).length" class="m-0 mt-3 text-muted">
            {{ footerText(detailNode) }} · nothing waiting
          </p>
        </template>
        <template v-else>
          <p v-if="detailNode.task" class="m-0 mt-3 text-default">
            {{ detailNode.task }}
          </p>
          <dl class="m-0 mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            <dt class="text-dimmed">
              Status
            </dt>
            <dd class="m-0 capitalize" :class="statusOf(detailNode) === 'waiting' ? 'text-(--aoc-warn-text)' : 'text-highlighted'">
              {{ statusOf(detailNode) }}
            </dd>
            <template v-if="detailNode.parent && nodeMap.get(detailNode.parent)">
              <dt class="text-dimmed">
                {{ nodeMap.get(detailNode.parent)!.kind === 'agent' ? 'Runs under' : 'Owner' }}
              </dt>
              <dd class="m-0 text-highlighted">
                {{ nodeMap.get(detailNode.parent)!.name }}
              </dd>
            </template>
            <template v-if="detailNode.tools?.length">
              <dt class="text-dimmed">
                Tools
              </dt>
              <dd class="m-0 text-highlighted">
                {{ detailNode.tools.map(t => t.name).join(', ') }}
              </dd>
            </template>
          </dl>
        </template>
      </div>
    </div>
  </section>
</template>

<style>
.aoc {
  --aoc-warn: #e08a00;
  --aoc-warn-text: #b25e00;
  --aoc-trail: color-mix(in srgb, var(--aoc-warn) 60%, transparent);
  --aoc-card: var(--ui-bg-elevated);
  --aoc-top: var(--ui-bg);
  --aoc-edge: color-mix(in srgb, var(--ui-text-highlighted) 22%, var(--ui-bg));
  --aoc-muted: color-mix(in srgb, var(--ui-text-highlighted) 61%, transparent);
  --aoc-dimmed: color-mix(in srgb, var(--ui-text-highlighted) 45%, transparent);
  --aoc-faint: color-mix(in srgb, var(--ui-text-highlighted) 30%, transparent);
  --aoc-tint: 11%;
  --aoc-card-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --aoc-top-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 2px rgb(0 0 0 / 0.04);
  --aoc-tool-ring: rgb(0 0 0 / 0.1);
  --aoc-c1: #0190fe;
  --aoc-c2: #a651f0;
  --aoc-c3: #13b3a0;
  --aoc-c4: #ee3e9e;
  --aoc-c5: #5fc88a;
}
.dark .aoc {
  --aoc-warn: #ffb35c;
  --aoc-warn-text: #ffb35c;
  --aoc-card: color-mix(in srgb, var(--ui-bg-elevated) 73%, var(--ui-bg));
  --aoc-top: color-mix(in srgb, var(--ui-bg-accented) 21%, var(--ui-bg-elevated));
  --aoc-edge: color-mix(in srgb, var(--ui-text-highlighted) 15%, var(--aoc-top));
  --aoc-muted: color-mix(in srgb, var(--ui-text-highlighted) 62%, transparent);
  --aoc-dimmed: color-mix(in srgb, var(--ui-text-highlighted) 46%, transparent);
  --aoc-tint: 16%;
  --aoc-card-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.09), 0 1px 2px rgb(0 0 0 / 0.4);
  --aoc-top-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.04);
  --aoc-tool-ring: rgb(0 0 0 / 0.2);
  --aoc-c1: #4fb0fe;
  --aoc-c2: #b98af0;
  --aoc-c3: #4fc3b4;
  --aoc-c4: #f06db5;
  --aoc-c5: #7dcf9f;
}
.aoc-card {
  animation: aoc-in 420ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards;
  transition: opacity 260ms ease;
}
.aoc-inner { background: var(--aoc-card); box-shadow: var(--aoc-card-shadow); }
.aoc-top { background-color: var(--aoc-top); box-shadow: var(--aoc-top-shadow); }
.aoc-face { background: rgb(127 127 127 / 0.1); box-shadow: inset 0 0 0 0.5px rgb(0 0 0 / 0.08); }
.aoc-tool { box-shadow: 0 0 0 1.5px var(--aoc-card), inset 0 0 0 0.5px var(--aoc-tool-ring); }
.aoc-tool:last-of-type { margin-right: 0; }
.aoc-card[data-dim] { opacity: 0.45; }
.aoc-card:hover .aoc-inner { transform: translateY(-2px); }
.aoc-card:focus-visible .aoc-inner { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.aoc-edge {
  stroke-dasharray: 1;
  animation: aoc-draw 620ms cubic-bezier(0.32, 0.72, 0.24, 1) both;
}
.aoc-trail {
  stroke: var(--aoc-trail);
  stroke-dashoffset: calc(var(--n) * 1px);
  animation: aoc-trail 1.3s cubic-bezier(0.65, 0, 0.35, 1) forwards;
}
/* Eight stacked dashes share one head, so the light is bright in front and fades behind */
.aoc-light {
  stroke-dashoffset: calc(var(--l) * 1px);
  animation: aoc-light 2.3s infinite;
}
.aoc-ring::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  animation: aoc-ring 700ms ease-out 1 both;
}
.aoc-shine {
  color: transparent;
  background: linear-gradient(100deg, var(--aoc-muted) 40%, color-mix(in srgb, var(--ui-text-highlighted) 95%, transparent) 50%, var(--aoc-muted) 60%) 130% 0 / 250% 100%;
  background-clip: text;
  animation: aoc-sheen 2.4s ease infinite;
}
.aoc-tip, .aoc-port { animation: aoc-fade 240ms ease backwards; }
.aoc-fade { animation: aoc-fade 360ms ease backwards; }
.aoc-pop { animation: aoc-pop 320ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.aoc-roll { animation: aoc-roll 360ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.aoc-detail { animation: aoc-drop 240ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
@keyframes aoc-in {
  from { opacity: 0; transform: translateY(4px) scale(0.97); }
}
@keyframes aoc-draw {
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
}
@keyframes aoc-trail {
  to { stroke-dashoffset: 0; }
}
@keyframes aoc-light {
  0% { stroke-dashoffset: calc(var(--l) * 1px); animation-timing-function: cubic-bezier(0.65, 0, 0.35, 1); }
  56.5%, 100% { stroke-dashoffset: calc((var(--l) - var(--n) - 96) * 1px); }
}
@keyframes aoc-ring {
  from { box-shadow: 0 0 0 0 color-mix(in srgb, var(--aoc-warn) 28%, transparent); }
  to { box-shadow: 0 0 0 5px transparent; }
}
@keyframes aoc-sheen {
  from { background-position: 130% 0; }
  to { background-position: -30% 0; }
}
@keyframes aoc-fade {
  from { opacity: 0; }
}
@keyframes aoc-pop {
  from { opacity: 0; transform: scale(0.4); }
}
@keyframes aoc-roll {
  from { opacity: 0.35; transform: translateY(45%); }
}
@keyframes aoc-drop {
  from { opacity: 0; transform: translateY(-4px); }
}
@media (prefers-reduced-motion: reduce) {
  .aoc *, .aoc *::after { animation: none !important; transition-duration: 1ms !important; }
  .aoc-edge, .aoc-trail { stroke-dashoffset: 0; }
  .aoc-light { display: none; }
}
</style>

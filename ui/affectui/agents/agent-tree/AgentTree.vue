<script lang="ts">
import type { Component } from 'vue'

/** An Iconify name with a colour, for brand marks that are single-colour */
export interface TreeBrandIcon { icon: string, color?: string }

export type TreeStatus = 'queued' | 'running' | 'waiting' | 'done' | 'failed' | 'stopped'

export interface TreeAgent {
  id: string
  name: string
  task: string
  model?: string
  /** Iconify name (optionally with a colour) or a component for the mark on the card */
  avatar?: string | TreeBrandIcon | Component
  /** Small marks before the task, shown as overlapping tiles */
  tools?: (string | TreeBrandIcon | Component)[]
  status: TreeStatus
  /** What a waiting agent needs you to decide */
  ask?: string
  /** What went wrong for a failed one */
  error?: string
  /** The agent's own cost – cards with children show the branch */
  cost?: number
  /** ms since epoch */
  started?: number
  ended?: number
  children?: TreeAgent[]
}

export type TreeAction = 'approve' | 'reject' | 'retry' | 'dismiss'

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

function toolIcon(t: string | TreeBrandIcon | Component): TreeBrandIcon | undefined {
  if (typeof t === 'string') return { icon: t }
  return typeof (t as TreeBrandIcon).icon === 'string' ? t as TreeBrandIcon : undefined
}

function dollars(n: number) {
  return n > 0 && n < 0.005 ? '<$0.01' : `$${n.toFixed(2)}`
}

function took(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
}

/** Chevron after Hugeicons Free (MIT) */
const CHEVRON = 'M18 9s-4.42 6-6 6-6-6-6-6'

const STATUS = {
  queued: { label: 'Queued', icon: 'i-lucide-circle-dashed', cls: 'agt-tone-idle' },
  running: { label: 'Running', icon: 'i-lucide-loader-circle', cls: 'agt-tone-run' },
  waiting: { label: 'Needs you', icon: 'i-lucide-clock', cls: 'agt-tone-warn' },
  done: { label: 'Done', icon: 'i-lucide-check', cls: 'agt-tone-ok' },
  failed: { label: 'Failed', icon: 'i-lucide-triangle-alert', cls: 'agt-tone-fail' },
  stopped: { label: 'Stopped', icon: 'i-lucide-circle-stop', cls: 'agt-tone-idle' },
} as const
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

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

function branchCost(a: TreeAgent): number {
  return (a.cost ?? 0) + (a.children ?? []).reduce((s, c) => s + branchCost(c), 0)
}
function climbing(a: TreeAgent): boolean {
  return a.status === 'running' || (a.children ?? []).some(climbing)
}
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

type Placed = { a: TreeAgent, x: number, y: number, depth: number, parent: string | null, pos: number, size: number }

const layout = computed(() => {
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
    placed.push({ a, x: x0 + (depth - 1) * INDENT, y, depth, parent, pos, size })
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
    const rootAt = placed.push({ a: root, x: (W - cw) / 2, y: 0, depth: 0, parent: null, pos: 1, size: 1 }) - 1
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
    placed.push({ a: root, x: 0, y: 0, depth: 0, parent: null, pos: 1, size: 1 })
    let next = CARD_H + GAP_Y
    const fk = kids(root)
    fk.forEach((c, i) => (next = hang(c, INDENT, 1, next, root.id, i + 1, fk.length)))
    height = next - GAP_Y
  }
  return { placed, cw, wide, height }
})

const byId = computed(() => new Map(layout.value.placed.map(p => [p.a.id, p])))

// Connectors: always the same commands, so CSS can morph `d` while cards glide
const links = computed(() => {
  const { cw, wide } = layout.value
  return layout.value.placed.filter(p => p.parent).map((p) => {
    const par = byId.value.get(p.parent!)!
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
    const muted = p.a.status === 'queued' || p.a.status === 'stopped'
    return { id: p.a.id, d, muted }
  })
})

// New agents grow in – one after another; the ones there at mount simply show
const known = new Set<string>()
const fresh = ref(new Map<string, number>())
let ready = false
watch(() => layout.value.placed.map(p => p.a.id).join('|'), () => {
  if (!ready) return
  const add = new Map<string, number>()
  let n = 0
  for (const p of layout.value.placed) if (!known.has(p.a.id)) add.set(p.a.id, n++)
  known.clear()
  layout.value.placed.forEach(p => known.add(p.a.id))
  if (add.size) fresh.value = add
}, { flush: 'pre' })
onMounted(() => {
  layout.value.placed.forEach(p => known.add(p.a.id))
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
        <svg class="size-3" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path :d="CHEVRON" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
      <button
        v-if="totals.failed.length"
        type="button"
        class="agt-tone-fail -my-px flex h-5.5 cursor-pointer items-center gap-0.5 rounded-[5px] pr-1 pl-[7px] text-[12px] leading-4 font-medium tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-current"
        @click="openWindow(totals.failed[0]!)"
      >
        {{ totals.failed.length }} failed
        <svg class="size-3" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path :d="CHEVRON" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
      <span class="agt-cost min-w-11 text-right text-[12px] leading-4 font-medium tabular-nums"><span :class="root && climbing(root) && 'agt-shine'">{{ formatCost(totals.cost) }}</span></span>
      <span class="sr-only" aria-live="polite">{{ announce }}</span>
    </header>

    <div ref="box" class="relative w-full" role="tree" :aria-label="title" :style="{ height: `${layout.height}px` }">
      <svg class="pointer-events-none absolute inset-0 overflow-visible" width="100%" height="100%" aria-hidden="true">
        <TransitionGroup name="agt-link" tag="g">
          <g v-for="l in links" :key="l.id" :class="l.muted && 'opacity-40'">
            <path
              class="agt-link"
              :class="fresh.has(l.id) && 'agt-draw'"
              :style="{ d: `path('${l.d}')`, animationDelay: `${(fresh.get(l.id) ?? 0) * 110}ms` }"
              pathLength="1"
            />
          </g>
        </TransitionGroup>
      </svg>

      <TransitionGroup name="agt-card">
        <div
          v-for="p in layout.placed"
          :key="p.a.id"
          class="agt-place absolute top-0 left-0"
          :style="{ width: `${layout.cw}px`, height: `${CARD_H}px`, transform: `translate(${p.x}px, ${p.y}px)`, '--agt-delay': `${(fresh.get(p.a.id) ?? 0) * 110 + 160}ms`, '--agt-out': `${Math.max(0, Math.round((layout.height - p.y) / (CARD_H + GAP_Y)) - 1) * 70}ms` }"
          :data-fresh="fresh.has(p.a.id) || undefined"
        >
          <div
            class="agt-card agt-tile flex h-full flex-col rounded-lg px-2.5 pt-2.5 pb-2 outline-none"
            :class="[
              (p.a.status === 'queued' || p.a.status === 'stopped') && 'opacity-60',
              onSelect && 'cursor-pointer focus-visible:ring-2 focus-visible:ring-primary',
            ]"
            role="treeitem"
            :aria-label="`${p.a.name}, ${STATUS[p.a.status].label}`"
            :aria-level="p.depth + 1"
            :aria-posinset="p.pos"
            :aria-setsize="p.size"
            :aria-expanded="p.a.children?.length ? !folded.has(p.a.id) : undefined"
            :tabindex="onSelect ? 0 : undefined"
            @click="select(p.a)"
            @keydown.enter="select(p.a, $event)"
          >
            <div class="flex h-7.5 items-start gap-2">
              <span class="agt-tile mt-1 grid size-5.5 shrink-0 place-items-center rounded-md text-highlighted" aria-hidden="true">
                <UIcon v-if="p.a.avatar && toolIcon(p.a.avatar)" :name="toolIcon(p.a.avatar)!.icon" class="size-[13px]" :style="{ color: toolIcon(p.a.avatar)!.color }" />
                <component :is="(p.a.avatar as Component)" v-else-if="p.a.avatar" class="size-[13px]" />
                <UIcon v-else name="i-lucide-bot" class="size-[13px]" />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-[13px] leading-4 font-medium text-highlighted" :title="p.a.name">{{ p.a.name }}</span>
                <span v-if="p.a.model" class="agt-dim block truncate text-[11px] leading-3.5">{{ p.a.model }}</span>
              </span>
              <UPopover
                v-if="p.a.status === 'waiting' || p.a.status === 'failed'"
                :open="windowId === p.a.id"
                :content="{ align: 'end', sideOffset: 6 }"
                @update:open="(o: boolean) => (windowId = o ? p.a.id : null)"
              >
                <button
                  type="button"
                  class="flex h-4.5 shrink-0 cursor-pointer items-center gap-1 rounded-[4px] pr-1.5 pl-1 text-[11px] leading-4 font-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-current"
                  :class="STATUS[p.a.status].cls"
                  :aria-expanded="windowId === p.a.id"
                  @click.stop
                  @keydown.enter.stop
                >
                  <UIcon :name="STATUS[p.a.status].icon" class="size-3" />{{ STATUS[p.a.status].label }}
                </button>
                <template #content>
                  <div class="w-64 p-3 text-[12px]" role="dialog" :aria-label="`${p.a.name} – ${STATUS[p.a.status].label}`">
                    <p class="m-0 mb-1 font-medium text-highlighted">{{ p.a.name }}</p>
                    <p class="m-0 mb-3 text-muted">{{ p.a.status === 'waiting' ? (p.a.ask ?? 'Waiting for your answer.') : (p.a.error ?? 'Something went wrong.') }}</p>
                    <div v-if="p.a.status === 'waiting'" class="flex gap-2">
                      <UButton label="Approve" size="xs" @click="resolve(p.a, 'approve')" />
                      <UButton label="Reject" size="xs" color="neutral" variant="outline" @click="resolve(p.a, 'reject')" />
                    </div>
                    <div v-else class="flex gap-2">
                      <UButton label="Retry" icon="i-lucide-rotate-ccw" size="xs" @click="resolve(p.a, 'retry')" />
                      <UButton label="Dismiss" size="xs" color="neutral" variant="outline" @click="resolve(p.a, 'dismiss')" />
                    </div>
                  </div>
                </template>
              </UPopover>
              <span v-else class="flex h-4.5 shrink-0 items-center gap-1 rounded-[4px] pr-1.5 pl-1 text-[11px] leading-4 font-medium whitespace-nowrap" :class="STATUS[p.a.status].cls">
                <svg v-if="p.a.status === 'running'" class="size-3 animate-[spin_.9s_linear_infinite]" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-opacity=".25" stroke-width="2.5" /><path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" /></svg>
                <UIcon v-else :name="STATUS[p.a.status].icon" class="size-3" />{{ STATUS[p.a.status].label }}
              </span>
            </div>

            <p class="agt-muted m-0 mx-[-2px] mt-1 mb-[-3px] line-clamp-2 px-0.5 pt-0.5 pb-[3px] text-[12px] leading-4" :title="p.a.task">
              <span v-if="p.a.tools?.length" class="mr-1.5 inline-flex -space-x-1 align-top" aria-hidden="true">
                <span v-for="(t, k) in p.a.tools.slice(0, 3)" :key="k" class="agt-tile grid size-4 place-items-center rounded-[4px]">
                  <UIcon v-if="toolIcon(t)" :name="toolIcon(t)!.icon" class="size-2.5" :class="!toolIcon(t)!.color && 'text-highlighted'" :style="{ color: toolIcon(t)!.color }" />
                  <component :is="(t as Component)" v-else class="size-2.5" />
                </span>
              </span>{{ p.a.task }}
            </p>

            <div class="mt-auto flex h-5 items-center text-[11px] leading-4 tabular-nums">
              <span v-if="p.a.cost !== undefined || p.a.children?.length" class="agt-cost font-medium"><span :class="climbing(p.a) && 'agt-shine'">{{ formatCost(branchCost(p.a)) }}</span></span>
              <span v-if="timeOf(p.a)" class="agt-dim whitespace-pre"> · {{ timeOf(p.a) }}</span>
              <button
                v-if="p.a.children?.length"
                type="button"
                class="agt-dim ml-auto flex h-5 cursor-pointer items-center gap-0.5 rounded-[5px] pr-1 pl-1.5 text-[11px] leading-5 font-medium outline-none hover:bg-elevated focus-visible:ring-2 focus-visible:ring-primary"
                :aria-label="`${folded.has(p.a.id) ? 'Show' : 'Hide'} ${p.a.children.length} sub-agent${p.a.children.length === 1 ? '' : 's'} of ${p.a.name}`"
                :aria-expanded="!folded.has(p.a.id)"
                @click.stop="toggleFold(p.a)"
                @keydown.enter.stop
              >
                {{ folded.has(p.a.id) ? '+' : '' }}{{ p.a.children.length }}
                <svg class="size-3 transition-transform duration-300" :class="folded.has(p.a.id) && '-rotate-90'" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path :d="CHEVRON" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </TransitionGroup>
      <svg class="pointer-events-none absolute inset-0 z-1 overflow-visible" width="100%" height="100%" aria-hidden="true">
        <TransitionGroup name="agt-dot" tag="g">
          <circle
            v-for="p in layout.placed.filter(p => p.a.children?.length && !folded.has(p.a.id))"
            :key="`dot-${p.a.id}`"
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
.agt {
  --ui-agt-link: #83c7fe;
  --ui-agt-accent: rgb(0 96 226 / .765);
  --agt-card: var(--ui-bg);
  --agt-shadow: 0 0 0 .5px rgb(0 0 0 / .06), 0 1px 1px -1px rgb(0 0 0 / .1), 0 1px 2px rgb(0 0 0 / .05);
  --agt-muted: color-mix(in srgb, var(--ui-text-highlighted) 61%, transparent);
  --agt-dim: color-mix(in srgb, var(--ui-text-highlighted) 45%, transparent);
  --agt-cost: color-mix(in srgb, var(--ui-text-highlighted) 88%, transparent);
  --agt-shine-mid: color-mix(in srgb, var(--ui-text-highlighted) 22%, transparent);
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
  --agt-shine-mid: color-mix(in srgb, var(--ui-text-highlighted) 35%, transparent);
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
.agt-place[data-fresh] .agt-card { animation: agt-rise 460ms var(--agt-ease) var(--agt-delay) both; }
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
/* A darker band sweeps over costs that are still climbing */
.agt-shine {
  color: transparent;
  background: linear-gradient(90deg, var(--agt-cost) 38%, var(--agt-shine-mid) 50%, var(--agt-cost) 62%) 100% 0 / 300% 100% no-repeat;
  background-clip: text;
  animation: agt-sweep 1.1s linear infinite;
}
@keyframes agt-rise { from { opacity: 0; transform: translateY(10px); } }
@keyframes agt-draw { to { stroke-dashoffset: 0; } }
@keyframes agt-sweep { from { background-position: 100% 0; } to { background-position: 0 0; } }
@media (prefers-reduced-motion: reduce) {
  .agt-place, .agt-link, .agt-dot { transition: none; }
  .agt *, .agt *::after { animation: none !important; }
  .agt-draw { stroke-dashoffset: 0; }
  .agt-shine { color: var(--agt-cost); background: none; }
}
</style>

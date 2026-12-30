<script lang="ts">
export type RunKind = 'agent' | 'llm' | 'tool'
export type RunStatus = 'queued' | 'running' | 'done' | 'failed'
/** An Iconify name with a colour, for single-colour brand marks */
export interface RunIcon { icon: string, color?: string }

export interface RunSpan {
  id: string
  name: string
  kind: RunKind
  status: RunStatus
  /** ms on the run's clock */
  start: number
  /** Leave out while it runs */
  end?: number
  model?: string
  /** Iconify name for the avatar or the call's row */
  icon?: string | RunIcon
  /** What an agent works on */
  task?: string
  /** The tool a tool call ran – shown in its details */
  tool?: string
  args?: Record<string, unknown>
  result?: string
  tokensIn?: number
  tokensOut?: number
  cost?: number
  input?: string
  output?: string
  error?: string
  children?: RunSpan[]
}

const CARD_W = 292
const GAP_X = 40
const DROP = 40
const BESIDE = 56
const STACK = 12
const INDENT = 24
const R = 8
const STEM_X = 21
const STEM_Y = 20
const ROWS = 5

function dollars(n: number) {
  if (!n) return '$0'
  return n < 0.01 ? `$${n.toFixed(3)}` : `$${n.toFixed(2)}`
}
function dur(ms: number) {
  const s = Math.max(0, ms) / 1000
  if (s < 10) return `${s.toFixed(1)}s`
  if (s < 60) return `${Math.floor(s)}s`
  const m = Math.floor(s / 60)
  return `${m}m ${String(Math.floor(s % 60)).padStart(2, '0')}s`
}
function tokens(n: number) {
  if (n < 1000) return String(n)
  if (n < 10_000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`
  return `${Math.round(n / 1000)}k`
}
function iconOf(i: string | RunIcon | undefined) {
  return typeof i === 'string' ? { icon: i, color: undefined } : i
}
function tint(i: string | RunIcon | undefined) {
  const color = iconOf(i)?.color
  return color ? `color:${color}` : undefined
}

const STATUS = {
  queued: { label: 'Queued', icon: 'i-lucide-circle-dashed' },
  running: { label: 'Running', icon: '' },
  done: { label: 'Done', icon: 'i-hugeicons-tick-02' },
  failed: { label: 'Failed', icon: 'i-hugeicons-alert-02' },
} as const
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from 'vue'
import GlintText from '../../agents/_shared/GlintText.vue'
import { useTicker } from '../../../motion'

export interface RunInspectorProps {
  /** The orchestrator with everything under it */
  run: RunSpan
  /** An agent that watches the run – shown beside the orchestrator, joined by a dashed line */
  supervisor?: RunSpan
  /** The run's clock in ms – without it the block ticks by itself while something runs */
  now?: number
  /** When the run started (epoch ms) – the self-ticking clock counts from here */
  startedAt?: number
  /** Id of the picked agent, for v-model:selected */
  selected?: string | null
  /** Id of the opened call, for v-model:call */
  call?: string | null
  formatCost?: (amount: number) => string
}

const props = withDefaults(defineProps<RunInspectorProps>(), {
  selected: undefined,
  call: undefined,
  formatCost: dollars,
})
const emit = defineEmits<{
  'update:selected': [id: string | null]
  'update:call': [id: string | null]
}>()

const uid = useId()

// --- Flattened spans
const agents = computed(() => {
  const out: RunSpan[] = []
  const walk = (s: RunSpan) => {
    if (s.kind !== 'agent') return
    out.push(s)
    s.children?.forEach(walk)
  }
  walk(props.run)
  if (props.supervisor) walk(props.supervisor)
  return out
})
const callsOf = (a: RunSpan) => (a.children ?? []).filter(c => c.kind !== 'agent')
const subsOf = (a: RunSpan) => (a.children ?? []).filter(c => c.kind === 'agent')
const anyRunning = computed(() => agents.value.some(a => a.status === 'running' || callsOf(a).some(c => c.status === 'running')))

// --- Clock: the run's own when given, otherwise it ticks while something runs
const mountedAt = ref(0)
const tick = ref(0)
const clock = computed(() => {
  if (props.now != null) return props.now
  if (!tick.value) return Math.max(0, ...agents.value.map(a => a.end ?? a.start))
  return props.startedAt != null ? tick.value - props.startedAt : tick.value - mountedAt.value
})
const box = ref<HTMLElement>()
useTicker(box, () => (tick.value = Date.now()), { fps: 15, active: () => anyRunning.value && props.now == null })

// Bars glide to their place on a slow clock; a fast one already moves them
const fast = ref(false)
let ticked = 0
watch(clock, () => {
  const at = Date.now()
  fast.value = at - ticked < 250
  ticked = at
})

// --- Picking an agent and opening a call
const selState = ref<string | null>(null)
const picked = computed(() => (props.selected === undefined ? selState.value : props.selected))
function pick(a: RunSpan) {
  const next = picked.value === a.id ? null : a.id
  if (props.selected === undefined) selState.value = next
  emit('update:selected', next)
}
const callState = ref<string | null>(null)
const openCall = computed(() => (props.call === undefined ? callState.value : props.call))
function setCall(id: string | null) {
  if (props.call === undefined) callState.value = id
  emit('update:call', id)
}
const expanded = reactive(new Set<string>())
const folded = reactive(new Set<string>())

// --- The numbers: the whole run, or the picked agent with its sub-agents
const facts = computed(() => {
  const pickedAgent = agents.value.find(a => a.id === picked.value)
  const roots = pickedAgent ? [pickedAgent] : [props.run, ...(props.supervisor ? [props.supervisor] : [])]
  const spans: RunSpan[] = []
  const walk = (s: RunSpan) => {
    spans.push(s)
    s.children?.forEach(walk)
  }
  roots.forEach(walk)
  const start = Math.min(...roots.map(r => r.start))
  const live = spans.some(s => s.status === 'running')
  const end = live ? clock.value : Math.max(...spans.map(s => s.end ?? s.start))
  const calls = spans.filter(s => s.kind !== 'agent')
  return {
    label: pickedAgent ? pickedAgent.name : 'Whole run',
    duration: dur(end - start),
    cost: spans.reduce((s, x) => s + (x.cost ?? 0), 0),
    tokens: calls.reduce((s, x) => s + (x.tokensIn ?? 0) + (x.tokensOut ?? 0), 0),
    llm: calls.filter(c => c.kind === 'llm').length,
    tools: calls.filter(c => c.kind === 'tool').length,
    errors: calls.filter(c => c.status === 'failed').length,
  }
})
function branchCost(a: RunSpan): number {
  return (a.cost ?? 0) + (a.children ?? []).reduce((s, c) => s + branchCost(c), 0)
}
const total = computed(() => branchCost(props.run) + (props.supervisor ? branchCost(props.supervisor) : 0))
const running = computed(() => agents.value.filter(a => a.status === 'running').length)
const ageOf = (a: RunSpan) => dur((a.end ?? (a.status === 'running' ? clock.value : a.start)) - a.start)

// --- Layout: measured card heights, positions from the container width
const width = ref(1100)
const heights = reactive<Record<string, number>>({})
const els = new Map<string, HTMLElement>()
let ro: ResizeObserver | undefined
let boxRo: ResizeObserver | undefined
function track(id: string, el: unknown) {
  const node = el instanceof HTMLElement ? el : null
  const old = els.get(id)
  if (old === node) return
  if (old) ro?.unobserve(old)
  if (node) {
    els.set(id, node)
    ro?.observe(node)
    heights[id] = node.offsetHeight
  }
  else {
    els.delete(id)
  }
}
const h = (id: string) => heights[id] || 120

type Placed = { a: RunSpan, x: number, y: number, w: number, depth: number, parent: string | null, beside?: boolean }
const layout = computed(() => {
  const W = width.value
  const root = props.run
  const sup = props.supervisor
  const kids = (a: RunSpan) => (folded.has(a.id) ? [] : subsOf(a))
  const below = (a: RunSpan): number => Math.max(0, ...kids(a).map(c => 1 + below(c)))
  const first = kids(root)
  const colW = first.map(c => CARD_W + below(c) * INDENT)
  const total = colW.reduce((s, w) => s + w, 0) + Math.max(0, first.length - 1) * GAP_X
  const wide = W >= Math.max(total, sup ? CARD_W + 2 * (BESIDE + CARD_W) : CARD_W)
  const placed: Placed[] = []
  let bottom = 0

  if (wide) {
    const rx = (W - CARD_W) / 2
    placed.push({ a: root, x: rx, y: 0, w: CARD_W, depth: 0, parent: null })
    if (sup) placed.push({ a: sup, x: rx + CARD_W + BESIDE, y: 0, w: CARD_W, depth: 0, parent: root.id, beside: true })
    const top = Math.max(h(root.id), sup ? h(sup.id) : 0) + DROP
    bottom = top - DROP
    const hang = (a: RunSpan, x0: number, depth: number, y: number, parent: string): number => {
      placed.push({ a, x: x0 + (depth - 1) * INDENT, y, w: CARD_W, depth, parent })
      let next = y + h(a.id) + STACK
      kids(a).forEach(c => (next = hang(c, x0, depth + 1, next, a.id)))
      return next
    }
    let x = (W - total) / 2
    first.forEach((c, i) => {
      bottom = Math.max(bottom, hang(c, x, 1, top, root.id) - STACK)
      x += colW[i]! + GAP_X
    })
  }
  else {
    let next = 0
    const stack = (a: RunSpan, depth: number, parent: string | null, beside = false) => {
      const x = depth * INDENT
      placed.push({ a, x, y: next, w: W - x, depth, parent, beside })
      next += h(a.id) + STACK
      if (a === root && sup) stack(sup, 1, root.id, true)
      kids(a).forEach(c => stack(c, depth + 1, a.id))
    }
    stack(root, 0, null)
    bottom = next - STACK
  }
  return { placed, wide, height: bottom }
})

const links = computed(() => {
  const { placed, wide } = layout.value
  const byId = new Map(placed.map(p => [p.a.id, p]))
  return placed.filter(p => p.parent).map((p) => {
    const par = byId.get(p.parent!)!
    let d: string
    if (wide && p.beside) {
      const y = par.y + Math.min(h(par.a.id), h(p.a.id)) / 2
      d = `M${par.x + par.w} ${y}H${p.x}`
    }
    else if (wide && par.depth === 0) {
      const sx = par.x + par.w / 2
      const sy = par.y + h(par.a.id)
      const ex = p.x + p.w / 2
      const ey = p.y
      const my = ey - DROP / 2
      const dir = Math.sign(ex - sx)
      const r = Math.min(R, Math.abs(ex - sx) / 2)
      d = `M${sx} ${sy}V${my - r}Q${sx} ${my} ${sx + dir * r} ${my}H${ex - dir * r}Q${ex} ${my} ${ex} ${my + r}V${ey}`
    }
    else {
      const sx = par.x + STEM_X
      const sy = par.y + h(par.a.id)
      const ey = p.y + STEM_Y
      const r = Math.min(R, (p.x - sx) / 2)
      d = `M${sx} ${sy}V${ey - r}Q${sx} ${ey} ${sx + r} ${ey}H${p.x}`
    }
    return { id: p.a.id, d, dashed: !!p.beside }
  })
})
const dots = computed(() => {
  const { placed, wide } = layout.value
  const out: { id: string, x: number, y: number }[] = []
  for (const p of placed) {
    const hasKids = !folded.has(p.a.id) && subsOf(p.a).length > 0
    if (hasKids) out.push({ id: p.a.id, x: wide && p.depth === 0 ? p.x + p.w / 2 : p.x + STEM_X, y: p.y + h(p.a.id) })
    if (p.beside && wide) {
      const par = placed.find(x => x.a.id === p.parent)!
      out.push({ id: `${p.a.id}-beside`, x: par.x + par.w, y: par.y + Math.min(h(par.a.id), h(p.a.id)) / 2 })
    }
  }
  return out
})

// --- Rows on a card: bars on the agent's own time span
function rows(a: RunSpan) {
  const all = callsOf(a)
  if (expanded.has(a.id) || all.length <= ROWS) return { list: all, more: 0 }
  const list = all.slice(0, ROWS - 1)
  const open = all.find(c => c.id === openCall.value)
  if (open && !list.includes(open)) list.push(open)
  return { list, more: all.length - list.length }
}
function bar(a: RunSpan, c: RunSpan) {
  const from = a.start
  const to = Math.max(a.end ?? clock.value, from + 1)
  const s = Math.max(from, c.start)
  const e = Math.min(to, c.end ?? clock.value)
  const w = (Math.max(0, e - s) / (to - from)) * 100
  // A string: Vue leaves an unchanged one alone, but writes every part of an object again
  const box = `left:${(((s - from) / (to - from)) * 100).toFixed(1)}%;width:${w.toFixed(1)}%`
  // The light's path goes in steps: a new length starts it again
  return c.status === 'running' ? `${box};--rin-w:${Math.max(1, Math.ceil(w / 15)) * 9}px` : box
}
function rowLabel(c: RunSpan) {
  const time = c.status === 'running' ? 'running' : dur((c.end ?? c.start) - c.start)
  return `${c.name}, ${time}${c.status === 'failed' ? ', failed' : ''}`
}
function calledWith(c: RunSpan) {
  if (c.args) return JSON.stringify(c.args).replace(/"(\w+)":/g, '$1: ')
  return c.input
}
function onCardKey(e: KeyboardEvent, a: RunSpan) {
  if (e.target !== e.currentTarget) return
  e.preventDefault()
  pick(a)
}

onMounted(() => {
  mountedAt.value = Date.now()
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        const id = [...els].find(([, el]) => el === e.target)?.[0]
        if (id) heights[id] = (e.target as HTMLElement).offsetHeight
      }
    })
    els.forEach(el => ro!.observe(el))
    boxRo = new ResizeObserver(() => (width.value = box.value?.clientWidth ?? width.value))
    if (box.value) boxRo.observe(box.value)
  }
})
onBeforeUnmount(() => {
  ro?.disconnect()
  boxRo?.disconnect()
})
</script>

<template>
  <section :data-fast="fast || undefined" class="rin @container w-full min-w-0 text-[13px] leading-5" :aria-label="`Run: ${run.task ?? run.name}`">
    <div class="rin-head mx-auto">
      <header class="mb-4 flex items-center gap-x-2 gap-y-1 @max-[559px]:flex-wrap">
        <svg class="rin-accent size-3.5 shrink-0" viewBox="0 0 14 14" aria-hidden="true">
          <path d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z" fill="currentColor" />
          <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55" />
        </svg>
        <h3 class="m-0 min-w-0 flex-1 truncate text-[13px] @max-[559px]:basis-[calc(100%-22px)] leading-5 font-medium text-highlighted" dir="auto" :title="run.task ?? run.name">
          {{ run.task ?? run.name }}
        </h3>
        <span class="rin-dim flex shrink-0 flex-wrap items-center @max-[559px]:ml-auto gap-x-2.5 gap-y-1 text-xs leading-4 tabular-nums" aria-live="polite">
          <span>{{ agents.length }} {{ agents.length === 1 ? 'agent' : 'agents' }}</span>
          <span v-if="running" class="rin-run">{{ running }} running</span>
          <span class="rin-fg min-w-11 text-right font-medium">{{ formatCost(total) }}</span>
        </span>
      </header>
      <section class="rin-card mb-6 rounded-[10px] px-5 py-3" :aria-label="facts.label">
        <dl class="m-0 grid grid-cols-3 gap-x-7 gap-y-3 @min-[560px]:grid-cols-6">
          <div v-for="f in [
            { k: 'Duration', v: facts.duration },
            { k: 'Cost', v: formatCost(facts.cost) },
            { k: 'Tokens', v: tokens(facts.tokens) },
            { k: 'Model calls', v: String(facts.llm) },
            { k: 'Tool calls', v: String(facts.tools) },
            { k: 'Errors', v: String(facts.errors), bad: facts.errors > 0 },
          ]" :key="f.k" class="min-w-0"
          >
            <dt class="rin-dim truncate text-[11px] leading-4">{{ f.k }}</dt>
            <dd class="m-0 truncate text-[13px] leading-[18px] font-medium tabular-nums" :class="'bad' in f && f.bad ? 'rin-fail' : 'rin-muted'">{{ f.v }}</dd>
          </div>
        </dl>
      </section>
    </div>

    <div ref="box" class="relative w-full" role="tree" :aria-label="run.task ?? run.name" :style="`height:${layout.height}px`">
      <svg class="pointer-events-none absolute inset-0 overflow-visible" width="100%" height="100%" aria-hidden="true">
        <path v-for="l in links" :key="l.id" class="rin-link" :class="l.dashed ? 'rin-dashed' : 'rin-draw'" :d="l.d" :pathLength="l.dashed ? undefined : 1" />
      </svg>

      <div
        v-for="p in layout.placed"
        :key="p.a.id"
        :ref="el => track(p.a.id, el)"
        class="rin-place absolute top-0 left-0"
        :style="`width:${p.w}px;transform:translate(${p.x}px, ${p.y}px)`"
      >
        <div
          class="rin-card rin-node grid cursor-pointer gap-1.5 rounded-lg px-2.5 pt-2.5 pb-2 outline-none focus-visible:ring-2 focus-visible:ring-primary"
          :data-faded="picked && picked !== p.a.id ? '' : undefined"
          :data-picked="picked === p.a.id ? '' : undefined"
          :data-sub="p.a.id !== run.id && !p.beside ? '' : undefined"
          role="treeitem"
          :aria-label="`${p.a.name}: ${STATUS[p.a.status].label}${p.beside ? `, beside ${run.name}` : ''}`"
          :aria-selected="picked === p.a.id"
          :aria-expanded="subsOf(p.a).length ? !folded.has(p.a.id) : undefined"
          tabindex="0"
          @click="pick(p.a)"
          @keydown.enter="onCardKey($event, p.a)"
          @keydown.space="onCardKey($event, p.a)"
        >
          <div class="flex h-[30px] items-start gap-2">
            <span class="rin-tile mt-1 grid size-[22px] shrink-0 place-items-center rounded-md text-highlighted" aria-hidden="true">
              <UIcon :name="iconOf(p.a.icon)?.icon ?? 'i-lucide-bot'" class="size-[13px]" :style="tint(p.a.icon)" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-[13px] leading-4 font-medium text-highlighted" dir="auto" :title="p.a.name">{{ p.a.name }}</span>
              <span v-if="p.a.model" class="rin-dim block truncate text-[11px] leading-[14px]">{{ p.a.model }}</span>
            </span>
            <span class="rin-pill flex h-[18px] shrink-0 items-center gap-1 rounded-[4px] pr-1.5 pl-1 text-[11px] leading-4 font-medium whitespace-nowrap" :data-status="p.a.status">
              <span v-if="p.a.status === 'running'" class="size-3 animate-[spin_.9s_linear_infinite]" aria-hidden="true"><svg class="block size-3" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-opacity=".25" stroke-width="2.5" /><path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" /></svg></span>
              <UIcon v-else :name="STATUS[p.a.status].icon" class="size-3" />{{ STATUS[p.a.status].label }}
            </span>
          </div>
          <p v-if="p.a.task" class="rin-muted m-0 line-clamp-2 text-[12px] leading-4" dir="auto" :title="p.a.task">
            {{ p.a.task }}
          </p>

          <div v-if="callsOf(p.a).length" class="rin-trace -mx-1.5 mt-0.5 grid gap-px pt-1.5" role="list" :aria-label="`Calls of ${p.a.name}`">
            <div v-for="c in rows(p.a).list" :key="c.id" role="listitem" class="rin-item grid">
              <div class="min-h-0 overflow-hidden">
                <button
                  type="button"
                  class="rin-row grid h-6 w-full cursor-pointer grid-cols-[16px_minmax(0,1fr)_60px_46px] items-center gap-1.5 rounded-md px-1.5 text-left text-[12px] leading-4 outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
                  :data-kind="c.kind"
                  :data-status="c.status"
                  :aria-expanded="openCall === c.id"
                  :aria-controls="`${uid}-c-${c.id}`"
                  :aria-label="rowLabel(c)"
                  @click.stop="setCall(openCall === c.id ? null : c.id)"
                  @keydown.enter.stop
                  @keydown.space.stop
                  @keydown.esc.stop="setCall(null)"
                >
                  <span class="grid size-4 place-items-center" aria-hidden="true">
                    <UIcon :name="iconOf(c.icon)?.icon ?? (c.kind === 'llm' ? 'i-lucide-sparkles' : 'i-lucide-wrench')" class="size-3" :style="tint(c.icon)" />
                  </span>
                  <span class="rin-name truncate" dir="auto" :title="c.name">{{ c.name }}</span>
                  <span class="rin-track relative h-2 overflow-hidden rounded-[3px]" aria-hidden="true">
                    <span class="rin-bar absolute inset-y-0 rounded-[3px]" :style="bar(p.a, c)" />
                  </span>
                  <span class="rin-took truncate text-right tabular-nums">{{ c.status === 'running' ? '…' : dur((c.end ?? c.start) - c.start) }}</span>
                </button>
                <div :id="`${uid}-c-${c.id}`" class="rin-fold grid" :data-open="openCall === c.id || undefined" :inert="openCall !== c.id || undefined" @click.stop>
                  <div class="min-h-0 overflow-hidden">
                    <div class="rin-detail mt-0.5 mb-1.5 grid cursor-default gap-0.5 rounded-[7px] px-2.5 pt-2 pb-[9px] text-[12px] leading-[17px]">
                      <div class="flex items-baseline gap-2">
                        <code class="rin-muted min-w-0 flex-1 truncate font-mono text-[11.5px]">{{ c.tool ?? c.model ?? c.name }}</code>
                        <span class="rin-state shrink-0 text-[11.5px] font-medium" :data-status="c.status">{{ STATUS[c.status].label }}</span>
                      </div>
                      <p v-if="c.error" class="rin-fail m-0">{{ c.error }}</p>
                      <p v-else-if="c.output ?? c.result" class="rin-muted m-0 line-clamp-3">{{ c.output ?? c.result }}</p>
                      <p v-if="calledWith(c)" class="rin-dim m-0 truncate text-[11px]">Called with <code class="font-mono">{{ calledWith(c) }}</code></p>
                      <p v-if="c.tokensIn != null || c.cost != null" class="rin-dim m-0 truncate text-[11px] tabular-nums">
                        <template v-if="c.tokensIn != null">{{ tokens(c.tokensIn) }} in · {{ tokens(c.tokensOut ?? 0) }} out</template><template v-if="c.tokensIn != null && c.cost != null"> · </template><template v-if="c.cost != null">{{ formatCost(c.cost) }}</template>
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <button v-if="rows(p.a).more" type="button" class="rin-more ms-0.5 h-[22px] justify-self-start rounded-[5px] px-1 text-[11.5px] leading-5" @click.stop="expanded.add(p.a.id)">
              +{{ rows(p.a).more }} more
            </button>
          </div>

          <div class="flex h-5 items-center text-[11px] leading-4 tabular-nums">
            <span class="rin-fg min-w-0 flex-1 truncate font-medium"><GlintText inline v-if="p.a.status === 'running'" class="rin-amount">{{ formatCost(branchCost(p.a)) }}</GlintText><span v-else>{{ formatCost(branchCost(p.a)) }}</span><span class="rin-dim font-normal whitespace-pre"> · {{ ageOf(p.a) }}</span></span>
            <button
              v-if="subsOf(p.a).length"
              type="button"
              class="rin-dim flex h-5 cursor-pointer items-center gap-0.5 rounded-[5px] pr-1 pl-1.5 text-[11px] leading-5 font-medium outline-none hover:bg-elevated focus-visible:ring-2 focus-visible:ring-primary"
              :aria-expanded="!folded.has(p.a.id)"
              :aria-label="`${folded.has(p.a.id) ? 'Show' : 'Fold'} the sub-agents of ${p.a.name}`"
              @click.stop="folded.has(p.a.id) ? folded.delete(p.a.id) : folded.add(p.a.id)"
              @keydown.enter.stop
              @keydown.space.stop
            >
              {{ folded.has(p.a.id) ? '+' : '' }}{{ subsOf(p.a).length }}
              <UIcon name="i-hugeicons-arrow-down-01" class="size-3 transition-transform duration-300" :class="folded.has(p.a.id) && '-rotate-90'" />
            </button>
          </div>
        </div>
      </div>

      <svg class="pointer-events-none absolute inset-0 z-[1] overflow-visible" width="100%" height="100%" aria-hidden="true">
        <circle v-for="d in dots" :key="d.id" class="rin-dot" :cx="d.x" :cy="d.y" r="3.25" />
      </svg>
    </div>
  </section>
</template>

<style>
.rin {
  --rin-details-w: 680px;
  --rin-link: #83c7fe;
  --rin-accent: rgb(0 96 226 / 0.765);
  --rin-card: var(--ui-bg);
  --rin-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --rin-fg: rgb(0 0 0 / 0.88);
  --rin-muted: rgb(0 0 0 / 0.61);
  --rin-dim: rgb(0 0 0 / 0.45);
  --rin-line: rgb(0 0 0 / 0.06);
  --rin-trackbg: rgb(0 0 0 / 0.04);
  --rin-detail: rgb(0 0 0 / 0.05);
  --rin-open: rgb(0 96 226 / 0.06);
  --rin-run: rgb(0 109 203 / 0.95);
  --rin-run-bg: rgb(0 143 245 / 0.098);
  --rin-ok: rgb(0 125 46 / 0.88);
  --rin-ok-bg: rgb(0 164 51 / 0.098);
  --rin-fail: rgb(215 36 0 / 0.855);
  --rin-fail-bg: rgb(245 43 0 / 0.094);
  --rin-llm: rgb(166 81 240);
  --rin-llm-a: 0.14;
  --rin-tool: rgb(20 179 240);
  --rin-tool-a: 0.12;
  --rin-bad: rgb(240 68 56);
  --rin-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --rin-move: cubic-bezier(0.32, 0.72, 0.24, 1);
  color: var(--rin-muted);
}
.dark .rin,
[data-theme="dark"] .rin {
  --rin-link: #4fb0fe;
  --rin-accent: #4fb0fe;
  --rin-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --rin-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --rin-fg: rgb(255 255 255 / 0.9);
  --rin-muted: rgb(255 255 255 / 0.62);
  --rin-dim: rgb(255 255 255 / 0.45);
  --rin-line: rgb(255 255 255 / 0.08);
  --rin-trackbg: rgb(255 255 255 / 0.05);
  --rin-detail: rgb(255 255 255 / 0.07);
  --rin-open: rgb(79 176 254 / 0.12);
  --rin-run: rgb(112 184 255);
  --rin-run-bg: rgb(0 119 255 / 0.227);
  --rin-ok: rgb(95 200 138);
  --rin-ok-bg: rgb(0 240 74 / 0.12);
  --rin-fail: rgb(255 138 122);
  --rin-fail-bg: rgb(255 53 35 / 0.17);
  --rin-llm: rgb(185 138 240);
  --rin-llm-a: 0.22;
  --rin-tool: rgb(92 198 238);
  --rin-tool-a: 0.2;
  --rin-bad: rgb(255 107 95);
}
.rin-head { max-width: var(--rin-details-w); }
.rin-accent { color: var(--rin-accent); }
.rin-fg { color: var(--rin-fg); }
.rin-muted { color: var(--rin-muted); }
.rin-dim { color: var(--rin-dim); }
.rin-run { color: var(--rin-run); }
.rin-fail { color: var(--rin-fail); }
.rin-card, .rin-tile { background: var(--rin-card); box-shadow: var(--rin-shadow); }
.rin-head .rin-card { box-shadow: 0 0 0 1px var(--rin-line), 0 1px 2px rgb(0 0 0 / 0.05); }
.dark .rin-head .rin-card { box-shadow: 0 0 0 1px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4); }

.rin-place { transition: transform 420ms var(--rin-move), width 420ms var(--rin-move); }
.rin-node { transition: opacity 240ms ease; animation: rin-rise 360ms var(--rin-move) backwards; }
.rin-node[data-sub] { animation-delay: 160ms; }
.rin-node[data-faded] { opacity: 0.4; }

.rin-pill[data-status="running"] { color: var(--rin-run); background: var(--rin-run-bg); }
.rin-pill[data-status="done"] { color: var(--rin-ok); background: var(--rin-ok-bg); }
.rin-pill[data-status="failed"] { color: var(--rin-fail); background: var(--rin-fail-bg); }
.rin-pill[data-status="queued"] { color: var(--rin-dim); background: var(--rin-trackbg); }
.rin-state { color: var(--rin-dim); }
.rin-state[data-status="running"] { color: var(--rin-run); }
.rin-state[data-status="done"] { color: var(--rin-ok); }
.rin-state[data-status="failed"] { color: var(--rin-fail); }

.rin-trace { box-shadow: inset 0 0.5px 0 var(--rin-line); }
.rin-item { grid-template-rows: 1fr; animation: rin-grow 420ms var(--rin-move) backwards; }
.rin-row { color: var(--rin-muted); transition: background-color 140ms ease, color 140ms ease; }
.rin-row:hover { background: var(--rin-trackbg); }
.rin-row[aria-expanded="true"] { color: var(--rin-fg); background: var(--rin-open); }
.rin-took { color: var(--rin-dim); }
.rin-row[data-status="failed"] .rin-took { color: var(--rin-fail); }
.rin-track { background: var(--rin-trackbg); }
.rin-bar {
  --rin-c: var(--rin-tool);
  --rin-a: var(--rin-tool-a);
  background: color-mix(in srgb, var(--rin-c) calc(var(--rin-a) * 100%), transparent);
  box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--rin-c) calc(var(--rin-a) * 240%), transparent);
  /* Not max() in the width: a transition that restarts on every update nests it deeper each time */
  min-width: 2px;
  transition: left 400ms var(--rin-ease), width 400ms var(--rin-ease);
}
.rin-row[data-kind="llm"] .rin-bar { --rin-c: var(--rin-llm); --rin-a: var(--rin-llm-a); }
.rin-row[data-status="failed"] .rin-bar { --rin-c: var(--rin-bad); --rin-a: 0.2; }
/* A running bar: a light sweeps over it and its leading edge is a shade stronger */
.rin[data-fast] .rin-bar { transition: none; }
.rin-row[data-status="running"] .rin-bar { overflow: hidden; }
.rin-row[data-status="running"] .rin-bar::before {
  content: "";
  position: absolute;
  inset-block: 0;
  left: -40px;
  width: 40px;
  background: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.7), transparent);
  animation: rin-sweep 1.3s linear infinite;
}
.rin-row[data-status="running"] .rin-bar::after {
  content: "";
  position: absolute;
  inset-block: 0;
  right: 0;
  width: 6px;
  border-radius: 3px;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--rin-c) calc(var(--rin-a) * 240%), transparent));
}
.rin-detail { background: var(--rin-detail); }
/* A running agent's cost shimmers while it climbs */
.rin-amount.glint { --glint-band: 0.39; --glint-size: 3; --glint-from: -2; --glint-ms: 1100ms; }
.rin-fold {
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows 420ms var(--rin-move), opacity 200ms ease;
}
.rin-fold[data-open] { grid-template-rows: 1fr; opacity: 1; }
.rin-fold[data-open] .rin-detail { animation: rin-open 260ms var(--rin-ease); }
.rin-more { color: var(--rin-dim); cursor: pointer; }
.rin-more:hover { color: var(--rin-fg); background: var(--rin-trackbg); }
.rin-more:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }

.rin-link { fill: none; stroke: var(--rin-link); stroke-width: 1.5; stroke-linecap: round; }
.rin-dashed { stroke-dasharray: 4 3; stroke-linecap: butt; }
.rin-draw { stroke-dasharray: 1; stroke-dashoffset: 1; animation: rin-draw 420ms var(--rin-move) forwards; }
.rin-dot { fill: var(--rin-card); stroke: var(--rin-link); stroke-width: 1.5; }

@keyframes rin-rise { from { opacity: 0; transform: translateY(6px) scale(0.98); } }
@keyframes rin-open { from { opacity: 0; transform: translateY(-3px); } }
@keyframes rin-grow { from { grid-template-rows: 0fr; opacity: 0; } }
@keyframes rin-draw { to { stroke-dashoffset: 0; } }
@keyframes rin-sweep { to { transform: translateX(calc(var(--rin-w) + 40px)); } }
@media (prefers-reduced-motion: reduce) {
  .rin *, .rin *::before, .rin *::after { animation: none !important; transition: none !important; }
  .rin-draw { stroke-dashoffset: 0; }
}
</style>

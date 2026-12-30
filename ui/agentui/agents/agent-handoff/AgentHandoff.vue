<script lang="ts">
export interface HandoffAgent {
  id: string
  name: string
  model?: string
  /** Iconify name for the avatar tile */
  avatar?: string
  /** Tint of the avatar icon */
  color?: string
  /** What it's for – two lines at most */
  description?: string
  /** Spend so far, e.g. "$1.33" */
  cost?: string
}

export interface HandoffItem {
  id: string
  label: string
  kind?: 'file' | 'source' | 'fact' | 'decision' | 'note'
  /** Didn't make it to the next agent */
  lost?: boolean
  /** Why it got lost – shows on hover and when opened */
  why?: string
}

export interface Handoff {
  id: string
  from: string
  to: string
  /** Title of the task in tasks */
  task: string
  items: HandoffItem[]
}

export interface HandoffTask {
  id: string
  title: string
  /** Iconify name of the app it lives in */
  logo?: string
  logoColor?: string
  status: 'todo' | 'working' | 'done' | 'warning'
  /** Id of the agent it's with */
  agent?: string
  note?: string
}

const KIND_ICON = {
  file: 'i-lucide-file',
  source: 'i-lucide-link',
  fact: 'i-lucide-check',
  decision: 'i-lucide-split',
  note: 'i-lucide-align-left',
} as const

// Light timing: in along the line, the card lands, out to the next agent, who then starts
const LAND_MS = 650
const RELAY_MS = 1800
const TRAIL = 16
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, Transition, watch } from 'vue'

export interface AgentHandoffProps {
  /** In relay order */
  agents: HandoffAgent[]
  /** Each lands as a card in the column between from and to, latest on top */
  handoffs: Handoff[]
  tasks?: HandoffTask[]
  /** A card was given to an agent to the right of its column – cards only move on down the relay */
  onAssign?: (task: HandoffTask, agent: HandoffAgent) => void
  /** Adds "Add back" to a lost item */
  onRestore?: (handoff: Handoff, item: HandoffItem) => void
}

const props = withDefaults(defineProps<AgentHandoffProps>(), { tasks: () => [] })

const agentIndex = computed(() => new Map(props.agents.map((a, i) => [a.id, i])))
const taskByTitle = computed(() => new Map(props.tasks.map(t => [t.title, t])))
const agentName = (id?: string) => props.agents.find(a => a.id === id)?.name ?? ''

// One column between each pair of neighbours, latest handoff on top
const columns = computed(() => props.agents.slice(0, -1).map((a, i) => {
  const b = props.agents[i + 1]!
  return { key: `${a.id}>${b.id}`, from: a, to: b, index: i, cards: props.handoffs.filter(h => h.from === a.id && h.to === b.id).slice().reverse() }
}))

// While a new handoff's light is still on its way, the next agent hasn't picked it up yet
const relay = ref<{ id: string, to: string, task: string } | null>(null)
function workingTask(agentId: string) {
  if (relay.value?.to === agentId) return undefined
  return props.tasks.find(t => t.agent === agentId && t.status === 'working')
}
const todo = computed(() => props.tasks.filter(t => t.status === 'todo'))

// Every card of a task tells where that task is now
function cardState(h: Handoff) {
  const t = taskByTitle.value.get(h.task)
  if (relay.value?.task === h.task) return { tone: 'working', text: 'Handing on' }
  if (!t) return { tone: 'done', text: 'Handed over' }
  if (t.status === 'warning') return { tone: 'warning', text: t.note ?? 'Needs a look' }
  if (t.status === 'done') return { tone: 'done', text: t.note ?? 'Looks good' }
  if (t.status === 'working' && t.agent) return { tone: 'working', text: `With ${agentName(t.agent)}` }
  return { tone: 'idle', text: 'Waiting' }
}

const openCard = ref<string | null>(null)
const openWhy = ref<string | null>(null)

// Picking a card up: drag it, or double-tap it and tap an agent to its right
const picked = ref<Handoff | null>(null)
const dragOver = ref<string | null>(null)
function canTake(agentId: string) {
  if (!picked.value) return false
  return (agentIndex.value.get(agentId) ?? -1) >= (agentIndex.value.get(picked.value.to) ?? Infinity)
}
function pick(h: Handoff) {
  if (!props.onAssign) return
  picked.value = picked.value?.id === h.id ? null : h
}
function give(agent: HandoffAgent) {
  const h = picked.value
  if (!h || !canTake(agent.id) || !props.onAssign) return
  const task = taskByTitle.value.get(h.task) ?? { id: h.task, title: h.task, status: 'todo' as const }
  props.onAssign(task, agent)
  picked.value = null
  dragOver.value = null
}
function onDragStart(e: DragEvent, h: Handoff) {
  if (!props.onAssign) return
  picked.value = h
  e.dataTransfer?.setData('text/plain', h.id)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}
function onDragEnd() {
  picked.value = null
  dragOver.value = null
}

// Geometry for the rounded lines between the agents and the columns
const root = ref<HTMLElement>()
const stacked = ref(false)
const lines = ref<{ key: string, d: string, len: number, out: boolean, dots: [number, number][] }[]>([])
const size = ref({ w: 0, h: 0 })
function measure() {
  const el = root.value
  if (!el || stacked.value) {
    lines.value = []
    return
  }
  const base = el.getBoundingClientRect()
  size.value = { w: base.width, h: base.height }
  const rel = (r: DOMRect) => ({ l: r.left - base.left, r: r.right - base.left, t: r.top - base.top, b: r.bottom - base.top })
  const agentEls = [...el.querySelectorAll<HTMLElement>('[data-agent]')].map(n => rel(n.getBoundingClientRect()))
  const colEls = [...el.querySelectorAll<HTMLElement>('[data-column]')].map(n => rel(n.getBoundingClientRect()))
  const out: typeof lines.value = []
  const r = 10
  colEls.forEach((c, j) => {
    const cx = (c.l + c.r) / 2
    for (const side of ['from', 'to'] as const) {
      const a = agentEls[side === 'from' ? j : j + 1]
      if (!a) continue
      const ax = Math.round((a.l + a.r) / 2)
      const tx = Math.round(side === 'from' ? cx - 14 : cx + 14)
      const y0 = Math.round(a.b)
      const y1 = Math.round(c.t)
      const my = (y0 + y1) / 2
      const dir = tx > ax ? 1 : -1
      const straight = Math.abs(tx - ax) < 1
      const len = straight ? y1 - y0 : (y1 - y0 - 2 * r) + Math.PI * r + Math.abs(tx - ax) - 2 * r
      // The outgoing line is drawn from the column up, so its light runs that way
      const d = straight
        ? (side === 'from' ? `M${ax} ${y0}V${y1}` : `M${tx} ${y1}V${y0}`)
        : side === 'from'
          ? `M${ax} ${y0}V${my - r}Q${ax} ${my} ${ax + dir * r} ${my}H${tx - dir * r}Q${tx} ${my} ${tx} ${my + r}V${y1}`
          : `M${tx} ${y1}V${my + r}Q${tx} ${my} ${tx - dir * r} ${my}H${ax + dir * r}Q${ax} ${my} ${ax} ${my - r}V${y0}`
      out.push({ key: `${j}-${side}`, d, len, out: side === 'to', dots: [[ax, y0], [tx, y1]] })
    }
  })
  lines.value = out
}

// A new handoff sends light from its agent into the column, and on out to the next one
const flash = ref<{ col: number, n: number } | null>(null)
let flashTimer: ReturnType<typeof setTimeout> | undefined
let relayTimer: ReturnType<typeof setTimeout> | undefined
let landTimer: ReturnType<typeof setTimeout> | undefined
// The count goes up once the card lands
const landed = ref(true)
function count(cards: Handoff[]) {
  return cards.filter(h => landed.value || h.id !== relay.value?.id).length
}
watch(() => props.handoffs.map(h => h.id), (ids, before) => {
  const fresh = ids.filter(id => !before?.includes(id))
  const h = props.handoffs.find(x => x.id === fresh[fresh.length - 1])
  if (!h || !before) return
  const col = columns.value.findIndex(c => c.from.id === h.from && c.to.id === h.to)
  if (col < 0) return
  flash.value = { col, n: (flash.value?.n ?? 0) + 1 }
  clearTimeout(flashTimer)
  flashTimer = setTimeout(() => (flash.value = null), 1800)
  relay.value = { id: h.id, to: h.to, task: h.task }
  landed.value = false
  clearTimeout(relayTimer)
  clearTimeout(landTimer)
  landTimer = setTimeout(() => (landed.value = true), LAND_MS)
  relayTimer = setTimeout(() => (relay.value = null), RELAY_MS)
})

let ro: ResizeObserver | undefined
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  if (picked.value) picked.value = null
  else if (openCard.value) openCard.value = null
}
onMounted(() => {
  const el = root.value
  if (!el) return
  const layout = () => {
    // Narrower than this the three agent headers truncate their names
    stacked.value = el.clientWidth < 780
    nextTick(measure)
  }
  layout()
  ro = new ResizeObserver(layout)
  ro.observe(el)
  document.addEventListener('keydown', onKey)
})
watch(() => [props.handoffs.length, props.agents.length, openCard.value], () => nextTick(measure))
onBeforeUnmount(() => {
  ro?.disconnect()
  clearTimeout(flashTimer)
  clearTimeout(relayTimer)
  clearTimeout(landTimer)
  document.removeEventListener('keydown', onKey)
})

function summary(h: Handoff) {
  return h.items.filter(i => !i.lost).map(i => i.label).join(', ')
}
// Stacked: agent, its handoff, the next agent
const sequence = computed(() => {
  const out: ({ type: 'agent', agent: HandoffAgent, i: number } | { type: 'col', col: (typeof columns.value)[number] })[] = []
  props.agents.forEach((a, i) => {
    out.push({ type: 'agent', agent: a, i })
    const col = columns.value[i]
    if (col) out.push({ type: 'col', col })
  })
  return out
})
</script>

<template>
  <section
    ref="root"
    class="aho relative w-full min-w-0 pt-2 text-[13px] leading-5"
    :class="!stacked && 'px-2'"
    :data-stacked="stacked || undefined"
    :data-picking="picked ? '' : undefined"
    :style="stacked ? undefined : { display: 'grid', gridTemplateColumns: `repeat(${agents.length * 2}, minmax(0, 1fr))`, columnGap: '16px', rowGap: '72px' }"
  >
    <!-- The lines behind everything -->
    <svg v-if="lines.length" class="pointer-events-none absolute inset-0 overflow-visible" :width="size.w" :height="size.h" aria-hidden="true">
      <g v-for="(l, li) in lines" :key="l.key">
        <path :d="l.d" fill="none" stroke="var(--aho-line)" stroke-width="1.5" />
        <g v-if="flash && Math.floor(li / 2) === flash.col" :key="`f-${flash.n}`" class="aho-light" :class="l.out && 'aho-light--out'">
          <path
            v-for="i in TRAIL"
            :key="i"
            :d="l.d"
            fill="none"
            stroke="var(--aho-info)"
            stroke-width="2"
            stroke-linecap="round"
            :style="{ '--len': `${l.len}px`, '--i': i - 1 }"
          />
        </g>
      </g>
    </svg>
    <!-- The pins sit on top of the cards' edges -->
    <svg v-if="lines.length" class="pointer-events-none absolute inset-0 z-[2] overflow-visible" :width="size.w" :height="size.h" aria-hidden="true">
      <template v-for="l in lines" :key="l.key">
        <circle v-for="(p, pi) in l.dots" :key="pi" :cx="p[0]" :cy="p[1]" r="3.25" fill="var(--aho-card)" stroke="var(--aho-line)" stroke-width="1.5" />
      </template>
    </svg>

    <template v-for="entry in (stacked ? sequence : [...agents.map((agent, i) => ({ type: 'agent' as const, agent, i })), ...columns.map(col => ({ type: 'col' as const, col }))])" :key="entry.type === 'agent' ? `a-${entry.agent.id}` : `c-${entry.col.key}`">
      <!-- Agent card -->
      <div
        v-if="entry.type === 'agent'"
        data-agent
        class="aho-agent relative z-[1] grid gap-2.5 rounded-[14px] px-3.5 pt-3.5 pb-3 transition-[transform,box-shadow,opacity] duration-300"
        :class="[
          picked && canTake(entry.agent.id) && 'aho-target -translate-y-1 cursor-pointer',
          picked && !canTake(entry.agent.id) && 'scale-[0.98] opacity-50',
          dragOver === entry.agent.id && 'aho-target',
          stacked && 'mb-3',
        ]"
        :style="stacked ? undefined : { gridColumn: `${entry.i * 2 + 1} / span 2`, gridRow: 1 }"
        :role="picked && canTake(entry.agent.id) ? 'button' : undefined"
        :tabindex="picked && canTake(entry.agent.id) ? 0 : undefined"
        :aria-label="picked && canTake(entry.agent.id) ? `Give ${picked.task} to ${entry.agent.name}` : entry.agent.name"
        @click="give(entry.agent)"
        @keydown.enter.prevent="give(entry.agent)"
        @keydown.space.prevent="give(entry.agent)"
        @dragover.prevent="canTake(entry.agent.id) && (dragOver = entry.agent.id)"
        @dragleave="dragOver = null"
        @drop.prevent="give(entry.agent)"
      >
        <header class="flex h-[30px] min-w-0 items-center gap-2">
          <span class="aho-tile grid size-[26px] shrink-0 place-items-center rounded-[7px]">
            <UIcon :name="entry.agent.avatar ?? 'i-lucide-bot'" class="size-3.5" :style="entry.agent.color ? { color: entry.agent.color } : undefined" />
          </span>
          <span class="min-w-0 flex-1">
            <span class="aho-c100 block truncate text-[13px] leading-4 font-medium">{{ entry.agent.name }}</span>
            <span v-if="entry.agent.model" class="aho-c45 block truncate text-[11px] leading-[14px]">{{ entry.agent.model }}</span>
          </span>
          <span
            v-if="entry.agent.cost"
            class="shrink-0 text-[11px] leading-[14px] tabular-nums"
            :class="workingTask(entry.agent.id) ? 'aho-shine aho-shine--cost' : 'aho-c45'"
          >{{ entry.agent.cost }}</span>
          <span
            class="grid h-[18px] shrink-0 items-center rounded-[4px] px-1.5 text-[11px] font-medium transition-colors duration-300"
            :class="workingTask(entry.agent.id) ? 'aho-badge--on' : 'aho-badge'"
          >
            <Transition name="aho-x">
              <span :key="workingTask(entry.agent.id) ? 'w' : 'i'" class="inline-flex items-center gap-1 [grid-area:1/1]">
                <svg v-if="workingTask(entry.agent.id)" viewBox="0 0 12 12" class="aho-spin size-2.5" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="6" cy="6" r="4.25" opacity="0.25" /><path d="M6 1.75A4.25 4.25 0 0 1 10.25 6" stroke-linecap="round" /></svg>
                {{ workingTask(entry.agent.id) ? 'Working' : 'Idle' }}
              </span>
            </Transition>
          </span>
        </header>
        <p v-if="entry.agent.description" class="aho-c62 m-0 line-clamp-2 min-h-9 text-[12.5px] leading-[18px]">
          {{ entry.agent.description }}
        </p>
        <!-- The task it's on, or what's next -->
        <div class="aho-sunk grid h-8 min-w-0 items-center rounded-lg px-[9px] text-xs">
          <Transition name="aho-x">
            <span
              :key="workingTask(entry.agent.id)?.title ?? (entry.i === 0 && todo.length ? `n-${todo[0]!.title}-${todo.length}` : 'r')"
              class="flex min-w-0 items-center gap-1.5 [grid-area:1/1]"
            >
              <template v-if="workingTask(entry.agent.id)">
                <span v-if="workingTask(entry.agent.id)!.logo" class="aho-tile grid size-4 shrink-0 place-items-center rounded-[4px]">
                  <UIcon :name="workingTask(entry.agent.id)!.logo!" class="size-2.5" :style="workingTask(entry.agent.id)!.logoColor ? { color: workingTask(entry.agent.id)!.logoColor } : undefined" />
                </span>
                <span class="aho-c90 min-w-0 truncate font-medium">{{ workingTask(entry.agent.id)!.title }}</span>
                <span v-if="workingTask(entry.agent.id)!.note" class="aho-shine min-w-0 shrink-[2.5] truncate">{{ workingTask(entry.agent.id)!.note }}</span>
              </template>
              <template v-else-if="entry.i === 0 && todo.length">
                <span class="aho-c28 shrink-0">Up next</span>
                <span v-if="todo[0]!.logo" class="aho-tile grid size-4 shrink-0 place-items-center rounded-[4px]">
                  <UIcon :name="todo[0]!.logo!" class="size-2.5" :style="todo[0]!.logoColor ? { color: todo[0]!.logoColor } : undefined" />
                </span>
                <span class="aho-c90 min-w-0 truncate font-medium">{{ todo[0]!.title }}</span>
                <span v-if="todo.length > 1" class="aho-c62 shrink-0">+{{ todo.length - 1 }}</span>
              </template>
              <span v-else class="aho-c28">Ready for a task</span>
            </span>
          </Transition>
        </div>
      </div>

      <!-- Handoff column -->
      <div
        v-else
        data-column
        class="aho-sunk aho-fade relative z-[1] mx-auto h-[228px] w-full overflow-hidden rounded-[14px] p-1"
        :class="stacked && 'mb-3 h-auto max-w-md'"
        :style="stacked ? undefined : { gridColumn: `${entry.col.index * 2 + 2} / span 2`, gridRow: 2 }"
      >
        <header class="flex h-[30px] items-center gap-2 ps-2 pe-1.5">
          <span class="aho-c45 flex min-w-0 flex-1 items-center gap-[5px] text-[11.5px] font-medium">
            <span class="aho-tile grid size-4 shrink-0 place-items-center rounded-[4px]"><UIcon :name="entry.col.from.avatar ?? 'i-lucide-bot'" class="size-2.5" :style="entry.col.from.color ? { color: entry.col.from.color } : undefined" /></span>
            <span class="truncate">{{ entry.col.from.name }}</span>
            <UIcon name="i-lucide-arrow-right" class="aho-c28 mx-0.5 size-3 shrink-0" />
            <span class="aho-tile grid size-4 shrink-0 place-items-center rounded-[4px]"><UIcon :name="entry.col.to.avatar ?? 'i-lucide-bot'" class="size-2.5" :style="entry.col.to.color ? { color: entry.col.to.color } : undefined" /></span>
            <span class="truncate">{{ entry.col.to.name }}</span>
          </span>
          <span class="aho-count aho-c62 grid h-[18px] min-w-5 place-items-center rounded-md px-[5px] text-[11px] font-medium tabular-nums">{{ count(entry.col.cards) }}</span>
        </header>
        <ul class="aho-list m-0 grid list-none content-start p-0" :aria-label="`Handed from ${entry.col.from.name} to ${entry.col.to.name}`">
          <li v-for="h in entry.col.cards" :key="h.id" class="aho-drop grid">
            <div
              class="aho-drop-card aho-item mb-1 min-h-0 rounded-[10px] transition-[opacity,box-shadow]"
              :class="picked?.id === h.id && 'aho-picked opacity-60'"
              :draggable="!!onAssign"
              @dragstart="onDragStart($event, h)"
              @dragend="onDragEnd"
            >
              <button
                type="button"
                class="grid w-full cursor-pointer gap-[3px] rounded-[10px] py-[9px] ps-2.5 pe-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                :aria-expanded="openCard === h.id"
                @click="openCard = openCard === h.id ? null : h.id"
                @dblclick.prevent="pick(h)"
              >
                <span class="flex h-[18px] min-w-0 items-center gap-2">
                  <span class="grid w-3.5 shrink-0 place-items-center">
                    <UIcon v-if="taskByTitle.get(h.task)?.logo" :name="taskByTitle.get(h.task)!.logo!" class="size-3" :style="taskByTitle.get(h.task)!.logoColor ? { color: taskByTitle.get(h.task)!.logoColor } : undefined" />
                  </span>
                  <span class="aho-c93 truncate text-[13px] leading-[18px] font-medium">{{ h.task }}</span>
                </span>
                <span class="aho-c68 truncate ps-[22px] text-xs leading-[17px]">
                  {{ summary(h) }}
                </span>
                <span class="aho-c68 mt-[3px] grid h-5 items-center ps-[22px] text-xs">
                  <Transition name="aho-x">
                    <span :key="cardState(h).text" class="flex items-center gap-1.5 [grid-area:1/1]">
                      <svg v-if="cardState(h).tone === 'working'" viewBox="0 0 12 12" class="aho-spin aho-info size-[11px] shrink-0" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="6" cy="6" r="4.6" opacity="0.25" /><path d="M6 1.4a4.6 4.6 0 0 1 4.6 4.6" stroke-linecap="round" /></svg>
                      <svg v-else-if="cardState(h).tone === 'warning'" viewBox="0 0 12 12" class="aho-warn size-[11px] shrink-0" aria-hidden="true"><path d="M6 1.6 11 10.4H1z" fill="currentColor" stroke="currentColor" stroke-width="0.8" stroke-linejoin="round" /></svg>
                      <svg v-else viewBox="0 0 12 12" class="size-[11px] shrink-0" :class="cardState(h).tone === 'done' ? 'aho-ok' : 'aho-c28'" aria-hidden="true"><circle cx="6" cy="6" r="3.4" fill="currentColor" /></svg>
                      {{ cardState(h).text }}
                    </span>
                  </Transition>
                </span>
              </button>
              <div
                class="grid transition-[grid-template-rows,opacity] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                :class="openCard === h.id ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"
                :inert="openCard !== h.id || undefined"
              >
                <div class="min-h-0 overflow-hidden">
                  <ul class="aho-rule m-0 mx-2.5 grid list-none gap-1 border-t pt-2 pb-2.5" :aria-label="`What went along with ${h.task}`">
                    <li v-for="item in h.items" :key="item.id" class="text-xs font-medium">
                      <button
                        v-if="item.lost"
                        type="button"
                        class="aho-lost flex h-6 w-full cursor-pointer items-center gap-1.5 rounded-md px-2 text-left"
                        :title="item.why"
                        :aria-expanded="openWhy === `${h.id}:${item.id}`"
                        @click="openWhy = openWhy === `${h.id}:${item.id}` ? null : `${h.id}:${item.id}`"
                      >
                        <UIcon name="i-lucide-ban" class="size-3 shrink-0 text-error" />
                        <s class="min-w-0 truncate">{{ item.label }}</s>
                        <span class="ms-auto shrink-0 text-error">Lost</span>
                      </button>
                      <span v-else class="aho-pill aho-c90 flex h-6 items-center gap-1.5 rounded-md px-2">
                        <UIcon :name="KIND_ICON[item.kind ?? 'note']" class="aho-c45 size-3 shrink-0" />
                        <span class="min-w-0 truncate">{{ item.label }}</span>
                      </span>
                      <div v-if="item.lost && openWhy === `${h.id}:${item.id}`" class="aho-in aho-c62 mt-1 mb-1 flex items-start gap-2 rounded-md bg-error/8 px-2 py-1.5 font-normal ring ring-error/20">
                        <span class="min-w-0 flex-1">{{ item.why ?? 'It did not make it to the next agent.' }}</span>
                        <UButton v-if="onRestore" label="Add back" size="xs" color="neutral" variant="outline" class="-my-0.5 shrink-0" @click="onRestore(h, item)" />
                      </div>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </li>
          <li v-if="!entry.col.cards.length" class="aho-c45 py-6 text-center text-[12.5px]">
            Nothing handed over yet
          </li>
        </ul>
      </div>
    </template>
  </section>
</template>

<style>
.aho {
  --aho-fg: var(--ui-text-highlighted);
  --aho-info: #0070d6;
  --aho-line: #83c7fe;
  --aho-on: 8%;
  --aho-card: var(--ui-bg);
  --aho-sunk: var(--ui-bg-elevated);
  --aho-ring: color-mix(in srgb, var(--aho-fg) 7%, transparent);
  --aho-item-ring: color-mix(in srgb, var(--aho-card), var(--aho-fg) 8%);
  --aho-shadow: 0 10px 6px rgb(0 0 0 / 0.02), 0 5px 5px rgb(0 0 0 / 0.03), 0 1px 2px rgb(0 0 0 / 0.04);
  --aho-tile-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --aho-idle: color-mix(in srgb, var(--aho-fg) 2.4%, transparent);
  --aho-ok: #1e8a4f;
  --aho-ok-alpha: 1;
  --aho-warn: #e6c24d;
  color: color-mix(in srgb, var(--aho-fg) 62%, transparent);
}
.dark .aho {
  --aho-info: #4fb0fe;
  --aho-line: #4fb0fe;
  --aho-on: 16%;
  --aho-ok: #5fc88a;
  --aho-ok-alpha: 0.7;
  --aho-card: color-mix(in srgb, var(--ui-bg), var(--aho-fg) 2%);
  --aho-sunk: var(--ui-bg);
  --aho-ring: color-mix(in srgb, var(--aho-fg) 8%, transparent);
  --aho-item-ring: color-mix(in srgb, var(--aho-card), var(--aho-fg) 7.5%);
  --aho-shadow: 0 10px 16px -6px rgb(0 0 0 / 0.5);
  --aho-tile-shadow: 0 0 0 0.5px color-mix(in srgb, var(--aho-fg) 10%, transparent), 0 1px 2px rgb(0 0 0 / 0.4);
  --aho-idle: color-mix(in srgb, var(--aho-fg) 4%, transparent);
}
.aho-c100 { color: var(--aho-fg); }
.aho-c93 { color: color-mix(in srgb, var(--aho-fg) 93%, transparent); }
.aho-c90 { color: color-mix(in srgb, var(--aho-fg) 90%, transparent); }
.aho-c68 { color: color-mix(in srgb, var(--aho-fg) 68%, transparent); }
.aho-c62 { color: color-mix(in srgb, var(--aho-fg) 62%, transparent); }
.aho-c45 { color: color-mix(in srgb, var(--aho-fg) 45%, transparent); }
.aho-c28 { color: color-mix(in srgb, var(--aho-fg) 28%, transparent); }
.aho-agent {
  background: var(--aho-card);
  box-shadow: 0 0 0 1px var(--aho-ring), var(--aho-shadow);
}
.aho-agent.aho-target { box-shadow: 0 0 0 2px var(--aho-info), var(--aho-shadow); }
.aho-tile {
  background: var(--aho-card);
  box-shadow: var(--aho-tile-shadow);
  color: color-mix(in srgb, var(--aho-fg) 90%, transparent);
}
.aho-sunk { background: var(--aho-sunk); }
.aho-badge { background: var(--aho-idle); color: color-mix(in srgb, var(--aho-fg) 45%, transparent); }
.aho-badge--on { background: color-mix(in srgb, var(--aho-info) var(--aho-on), transparent); color: var(--aho-info); }
.aho-count { background: color-mix(in srgb, #a651f0 6%, transparent); }
.aho-item {
  background: var(--aho-card);
  box-shadow: 0 0 0 1px var(--aho-item-ring), 0 1px 2px rgb(0 0 0 / 0.04);
}
.aho-item.aho-picked { box-shadow: 0 0 0 2px var(--aho-info); }
.aho-rule { border-color: var(--aho-item-ring); }
.aho-pill { background: color-mix(in srgb, var(--aho-fg) 4%, transparent); }
.aho-lost {
  background: color-mix(in srgb, var(--ui-error) 8%, transparent);
  box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--ui-error) 40%, transparent);
}
.aho-info { color: var(--aho-info); }
.aho-ok { color: var(--aho-ok); opacity: var(--aho-ok-alpha); }
.aho-warn { color: var(--aho-warn); }
.aho-spin { animation: aho-spin 0.9s linear infinite; }
/* The columns fade out at the bottom */
.aho-fade {
  mask-image: linear-gradient(to bottom, #000 calc(100% - 64px), transparent);
}
/* A new card opens its row as the light arrives, so nothing below jumps */
.aho-drop {
  animation: aho-open 300ms cubic-bezier(0.3, 0, 0.4, 1) 650ms backwards;
}
.aho-drop-card {
  animation: aho-drop 360ms cubic-bezier(0.45, 0, 0.55, 1) 650ms backwards;
}
.aho-in {
  animation: aho-in 360ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
.aho-x-enter-active {
  animation: aho-x-in 320ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
.aho-x-leave-active {
  animation: aho-out 260ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
/* The original drops the spinner as Working fades out, so the badge narrows at once */
.aho-x-leave-active > .aho-spin {
  display: none;
}
/* A short comet with a soft glow runs along the line */
.aho-light {
  filter: drop-shadow(0 0 1.5px color-mix(in srgb, var(--aho-info) 50%, transparent));
}
.aho-light path {
  stroke-dasharray: 3.4px calc(var(--len) + 80px);
  opacity: calc(1 - var(--i) / 16);
  animation: aho-run 650ms cubic-bezier(0.45, 0, 0.55, 1) 150ms both;
}
.aho-light--out path {
  animation-duration: 550ms;
  animation-delay: 850ms;
}
/* The band is a strip in the colour behind the text gliding over it: only that strip moves */
.aho-shine {
  position: relative;
  overflow: hidden;
  color: color-mix(in srgb, var(--aho-fg) 45%, transparent);
}
.aho-shine::after {
  content: '';
  position: absolute;
  inset: 0 auto 0 -200%;
  width: 300%;
  background: linear-gradient(90deg, var(--aho-out, transparent) 38%, var(--aho-in, var(--aho-under)) 50%, var(--aho-out, transparent) 62%) 0 0 / 33.3333% 100% no-repeat;
  opacity: 0.556;
  pointer-events: none;
  animation: aho-sweep 1.8s linear infinite;
  --aho-under: var(--aho-sunk);
}
/* In the dark the band is brighter: bright text, covered everywhere else */
.dark .aho-shine:not(.aho-shine--cost) { color: color-mix(in srgb, var(--aho-fg) 85%, transparent); }
.dark .aho-shine:not(.aho-shine--cost)::after {
  background-repeat: repeat-x;
  opacity: 0.47;
  --aho-out: var(--aho-under);
  --aho-in: transparent;
}
.aho-shine--cost { color: color-mix(in srgb, var(--aho-fg) 90%, transparent); }
.aho-shine--cost::after { --aho-under: var(--aho-card); }
@keyframes aho-run {
  0% { stroke-dashoffset: calc(3.4px + var(--i) * 2px); opacity: calc(1 - var(--i) / 16); }
  92% { stroke-dashoffset: calc(var(--len) * -1 + var(--i) * 2px); opacity: calc(1 - var(--i) / 16); }
  100% { stroke-dashoffset: calc(var(--len) * -1 + var(--i) * 2px); opacity: 0; }
}
@keyframes aho-open {
  from { grid-template-rows: 0fr; }
  to { grid-template-rows: 1fr; }
}
@keyframes aho-drop {
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: none; }
}
@keyframes aho-in {
  from { opacity: 0; transform: translateY(3px); filter: blur(2px); }
  to { opacity: 1; transform: none; filter: none; }
}
@keyframes aho-x-in {
  from { opacity: 0; transform: translateY(6px); filter: blur(2px); }
}
@keyframes aho-out {
  to { opacity: 0; transform: translateY(-6px); filter: blur(2px); }
}
@keyframes aho-sweep {
  to { transform: translateX(66.6667%); }
}
@keyframes aho-spin {
  to { transform: rotate(1turn); }
}
@media (prefers-reduced-motion: reduce) {
  .aho *,
  .aho *::after {
    animation: none !important;
    transition: none !important;
  }
  .aho-light, .aho-shine::after { display: none; }
}
</style>

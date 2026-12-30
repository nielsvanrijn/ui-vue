<script lang="ts">
import type { Slot } from './scheduled-runs'

// Pace of Auto in ms: one task per step; the other pieces of a split task drop in a beat later
const STEP = 820
const DROP = 630
const LOOP_HOLD = 4100
const FLY = 560
const DRAG_THRESHOLD = 4

const sameSlot = (a?: Slot | null, b?: Slot | null) => !!a && !!b && a.day === b.day && a.session === b.session
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, useId, watch } from 'vue'
import { useKeepInside } from '../_shared/keep-inside'
import ScheduledRunsCard from './ScheduledRunsCard.vue'
import { normUsage, partsOf, Week, type Piece, type ScheduledPart, type ScheduledTask } from './scheduled-runs'

export interface ScheduledAgent {
  name: string
  /** Iconify name */
  logo?: string
  /** CSS colour or gradient for a mono logo */
  logoColor?: string
}

type Mode = 'auto' | 'manual'
type Origin = 'booked' | 'manual' | 'auto'

const props = withDefaults(defineProps<{
  tasks: ScheduledTask[]
  /** Column heads – three days read best */
  days?: (string | { name: string, date?: string })[]
  /** Row heads – when each session starts */
  sessions?: string[]
  /** The session running now – earlier ones are dimmed and take no new tasks */
  now?: Slot
  /** What one session can take, in the unit of usage */
  limit?: number
  /** A split task never leaves a piece smaller than this in a session */
  minPiece?: number
  /** The agents in the head; every task's agent when left out */
  agents?: ScheduledAgent[]
  defaultMode?: Mode
  /** In Auto: sorts the stack in on its own – after 800ms, or after the number of ms */
  autoRun?: boolean | number
  /** Clears the week and sorts in again, over and over – for demos */
  loop?: boolean
  title?: string
  note?: string
}>(), {
  days: () => ['Mon', 'Tue', 'Wed'],
  sessions: () => ['07:00', '12:00', '17:00'],
  now: () => ({ day: 0, session: 0 }),
  limit: 100,
  minPiece: 15,
  defaultMode: 'auto',
  autoRun: false,
  loop: false,
  title: 'This week',
})

const emit = defineEmits<{
  /** Every piece in the week once the stack is sorted in */
  scheduled: [parts: ScheduledPart[]]
  /** A task was dragged from the stack into a session */
  place: [task: ScheduledTask, parts: ScheduledPart[]]
  /** A card was dragged to another session */
  move: [part: ScheduledPart, to: Slot]
}>()

defineSlots<{
  /** Replaces a task's logo */
  logo?: (props: { task: ScheduledTask }) => unknown
}>()

const uid = useId()
const root = ref<HTMLElement>()

const dayHeads = computed(() => props.days.map(d => (typeof d === 'string' ? { name: d, date: undefined } : d)))
const options = computed(() => ({ days: props.days.length, sessions: props.sessions.length, now: props.now, limit: props.limit, minPiece: props.minPiece }))
const taskById = computed(() => new Map(props.tasks.map(t => [t.id, t])))

/* ---------- State ---------- */

const week = shallowRef(new Week(options.value))
const origin = ref<Record<string, Origin>>({})
const noRoom = ref<Set<string>>(new Set())
const mode = ref<Mode>(props.defaultMode)

function seed() {
  const w = new Week(options.value)
  const o: Record<string, Origin> = {}
  for (const t of props.tasks) {
    const at = t.at
    if (!at || at.day < 0 || at.session < 0 || at.day >= props.days.length || at.session >= props.sessions.length) continue
    const u = normUsage(t.usage)
    if (!Number.isFinite(u)) continue
    w.set(t.id, [{ ...at, usage: Math.min(u, props.limit) }])
    o[t.id] = 'booked'
  }
  week.value = w
  origin.value = o
  noRoom.value = new Set()
  left.value = new Set()
}

const stack = computed(() => props.tasks.filter(t => !week.value.pieces.has(t.id)))
// Tasks that left the stack keep a collapsed row, so the others spread out instead of sliding up
const left = ref<Set<string>>(new Set())
watch(stack, (now, before) => {
  const ids = new Set(now.map(t => t.id))
  const gone = before.filter(t => !ids.has(t.id) && origin.value[t.id] !== 'booked')
  if (gone.length) left.value = new Set([...left.value, ...gone.map(t => t.id)])
})
const stackRows = computed(() => {
  const ids = new Set(stack.value.map(t => t.id))
  return props.tasks.filter(t => ids.has(t.id) || left.value.has(t.id)).map(t => ({ t, gone: !ids.has(t.id) }))
})
seed()
const cells = computed(() => {
  const w = week.value
  return Array.from({ length: props.sessions.length }, (_, session) => Array.from({ length: props.days.length }, (_, day) => {
    const slot = { day, session }
    const items: { key: string, task: ScheduledTask, piece: Piece, part: number, parts: number }[] = []
    w.pieces.forEach((list, id) => {
      const task = taskById.value.get(id)
      if (!task) return
      list.forEach((p, i) => {
        if (p.day === day && p.session === session) items.push({ key: `${id}-${i + 1}`, task, piece: p, part: i + 1, parts: list.length })
      })
    })
    items.sort((a, b) => props.tasks.indexOf(a.task) - props.tasks.indexOf(b.task))
    return { slot, items, used: w.used(slot), past: w.isPast(slot) }
  }))
})
const allParts = () => partsOf(week.value, props.tasks)

function commit(id: string, pieces: Piece[], how: Origin) {
  const w = week.value.clone()
  w.set(id, pieces)
  week.value = w
  origin.value = { ...origin.value, [id]: how }
  if (noRoom.value.has(id)) {
    const n = new Set(noRoom.value)
    n.delete(id)
    noRoom.value = n
  }
}

function unplace(ids: string[]) {
  const w = week.value.clone()
  const o = { ...origin.value }
  ids.forEach((id) => {
    w.pieces.delete(id)
    delete o[id]
  })
  week.value = w
  origin.value = o
}

/* ---------- Agents ---------- */

const agentList = computed<ScheduledAgent[]>(() => {
  if (props.agents) return props.agents
  const seen = new Map<string, ScheduledAgent>()
  props.tasks.forEach((t) => {
    if (t.agent && !seen.has(t.agent)) seen.set(t.agent, { name: t.agent })
  })
  return [...seen.values()]
})
const focusAgent = ref<string | null>(null)
const faded = (t: ScheduledTask) => !!focusAgent.value && t.agent !== focusAgent.value

/* ---------- Auto ---------- */

const reduced = ref(false)
const hovering = ref(false)
const loopStopped = ref(false)
const sorting = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
const later = (ms: number, fn: () => void) => {
  clearTimeout(timer)
  timer = setTimeout(fn, ms)
}
const autoDelay = computed(() => (typeof props.autoRun === 'number' ? props.autoRun : 800))

function nextForAuto() {
  return stack.value.find(t => !noRoom.value.has(t.id) && Number.isFinite(normUsage(t.usage)) && drag.value?.id !== t.id && held.value?.id !== t.id)
}

function stepAuto() {
  if (mode.value !== 'auto') return (sorting.value = false)
  if (drag.value || (hovering.value && props.loop && !loopStopped.value)) return later(300, stepAuto)
  const t = nextForAuto()
  if (!t) {
    sorting.value = false
    emit('scheduled', allParts())
    if (props.loop && !loopStopped.value) later(LOOP_HOLD, restartLoop)
    return
  }
  sorting.value = true
  const fit = week.value.autoFit(t.id, normUsage(t.usage))
  if (!fit) {
    noRoom.value = new Set([...noRoom.value, t.id])
    return later(60, stepAuto)
  }
  fly(t.id, () => commit(t.id, fit, 'auto'))
  later(STEP, stepAuto)
}

function startAuto(delay = autoDelay.value) {
  if (mode.value !== 'auto') return
  sorting.value = true
  later(delay, stepAuto)
}

function restartLoop() {
  if (hovering.value) return later(300, restartLoop)
  if (loopStopped.value || !props.loop) return
  unplace(Object.keys(origin.value).filter(id => origin.value[id] === 'auto'))
  noRoom.value = new Set()
  startAuto(300)
}

function setMode(m: Mode) {
  if (m === mode.value) return
  mode.value = m
  loopStopped.value = true
  if (m === 'manual') {
    clearTimeout(timer)
    sorting.value = false
    unplace(Object.keys(origin.value).filter(id => origin.value[id] === 'auto'))
    noRoom.value = new Set()
  }
  else startAuto(300)
}

function onModeKey(e: KeyboardEvent) {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
  e.preventDefault()
  const m = mode.value === 'auto' ? 'manual' : 'auto'
  setMode(m)
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-mode="${m}"]`)?.focus())
}

/* ---------- Motion ---------- */

const EASE = 'cubic-bezier(0.32, 0.72, 0.24, 1)'

/** The card leaves the stack and flies into its first session, narrowing to the cell's width on the way */
// While a split task is in the air it still shows its stack face; the split shows once the rest drops in
const landing = ref<string | null>(null)
let landTimer: ReturnType<typeof setTimeout> | undefined

function fly(id: string, change: () => void) {
  const from = root.value?.querySelector<HTMLElement>(`[data-stack="${id}"]`)?.getBoundingClientRect()
  change()
  if (reduced.value || !from) return
  landing.value = id
  clearTimeout(landTimer)
  landTimer = setTimeout(() => (landing.value = null), DROP)
  nextTick(() => {
    const els = [...(root.value?.querySelectorAll<HTMLElement>(`[data-task="${id}"]`) ?? [])]
    els.forEach((el, i) => {
      if (i === 0) {
        const to = el.getBoundingClientRect()
        const dx = from.left - to.left
        const dy = from.top - to.top
        el.style.zIndex = '5'
        el.animate([
          { transform: `translate(${dx}px, ${dy}px)`, width: `${from.width}px`, boxShadow: 'rgba(166, 81, 240, 0.28) 0 12px 28px -10px, rgba(166, 81, 240, 0.06) 0 0 0 1px' },
          { transform: 'none', width: `${to.width}px` },
        ], { duration: FLY, easing: EASE }).onfinish = () => (el.style.zIndex = '')
      }
      else {
        el.animate([{ opacity: 0, transform: 'translateY(-6px) scale(0.96)' }, { opacity: 1, transform: 'none' }], { duration: 480, delay: DROP, easing: EASE, fill: 'backwards' })
      }
    })
  })
}

/* ---------- Details ---------- */

const open = ref<{ key: string, task: ScheduledTask, part?: number, parts?: number, piece?: Piece, x: number, y: number } | null>(null)

function toggleDetails(key: string, el: HTMLElement, task: ScheduledTask, item?: { piece: Piece, part: number, parts: number }) {
  if (open.value?.key === key) return (open.value = null)
  const R = root.value!.getBoundingClientRect()
  const r = el.getBoundingClientRect()
  const x = Math.min(r.left - R.left, R.width - 264)
  open.value = { key, task, ...item, x: Math.max(0, x), y: r.bottom - R.top + 6 }
}
const detailsEl = ref<HTMLElement>()
useKeepInside(detailsEl, open, { anchor: () => open.value && root.value?.querySelector(`[data-key="${CSS.escape(open.value.key)}"]`) })
function onDocDown(e: PointerEvent) {
  if (!open.value) return
  const t = e.target as HTMLElement
  if (t.closest('[data-details]') || t.closest(`[data-key="${open.value.key}"]`)) return
  open.value = null
}
const sessionLabel = (s: Slot) => `${dayHeads.value[s.day]?.name ?? ''}${dayHeads.value[s.day]?.date ? ` ${dayHeads.value[s.day]!.date}` : ''} · ${props.sessions[s.session] ?? ''}`

/* ---------- Drag ---------- */

type Source = { id: string, from: Slot | null, part?: number }
const press = ref<(Source & { x: number, y: number, el: HTMLElement, key: string, item?: { piece: Piece, part: number, parts: number } }) | null>(null)
const drag = ref<(Source & { x: number, y: number, ox: number, oy: number, w: number, h: number, over: Slot | null, usage: number, part?: number, parts?: number }) | null>(null)

function blockedFor(src: Source, s: Slot) {
  return week.value.blocked(s, src.from ? src.id : undefined)
}
const blockLabel = { past: 'Over', full: 'Full', room: 'No room' } as const

function onDown(e: PointerEvent, key: string, task: ScheduledTask, from: Slot | null, item?: { piece: Piece, part: number, parts: number }) {
  if (e.button !== 0) return
  if (from && week.value.isPast(from)) {
    press.value = { id: task.id, from, x: e.clientX, y: e.clientY, el: e.currentTarget as HTMLElement, key, item, part: item?.part }
    return
  }
  press.value = { id: task.id, from, part: item?.part, x: e.clientX, y: e.clientY, el: e.currentTarget as HTMLElement, key, item }
}

function onMove(e: PointerEvent) {
  const p = press.value
  if (drag.value) {
    drag.value.x = e.clientX
    drag.value.y = e.clientY
    const hit = document.elementsFromPoint(e.clientX, e.clientY).find(el => (el as HTMLElement).dataset?.cell != null) as HTMLElement | undefined
    drag.value.over = hit ? { day: +hit.dataset.day!, session: +hit.dataset.session! } : null
    return
  }
  if (!p || Math.hypot(e.clientX - p.x, e.clientY - p.y) < DRAG_THRESHOLD) return
  if (p.from && week.value.isPast(p.from)) return
  const r = p.el.getBoundingClientRect()
  const task = taskById.value.get(p.id)!
  loopStopped.value = true
  open.value = null
  drag.value = {
    id: p.id, from: p.from, part: p.part, parts: p.item?.parts,
    x: e.clientX, y: e.clientY, ox: p.x - r.left, oy: p.y - r.top, w: r.width, h: r.height, over: null,
    usage: p.item ? p.item.piece.usage : normUsage(task.usage),
  }
}

function onUp() {
  const p = press.value
  const d = drag.value
  press.value = null
  if (d) {
    drag.value = null
    if (d.over && !blockedFor(d, d.over)) drop(d, d.over, false)
    if (mode.value === 'auto' && nextForAuto()) startAuto(400)
    return
  }
  if (p) {
    loopStopped.value = true
    const task = taskById.value.get(p.id)
    if (task) toggleDetails(p.key, p.el, task, p.item)
  }
}

function cancelDrag() {
  drag.value = null
  press.value = null
}

/** Puts a task – or one piece of it – where it was aimed; returns the slot it landed in */
function drop(src: Source, to: Slot, keyboard: boolean) {
  const task = taskById.value.get(src.id)
  if (!task) return null
  const w = week.value.clone()
  let keep: Piece[] = []
  let usage = normUsage(task.usage)
  if (src.from) {
    const list = w.pieces.get(src.id) ?? []
    const idx = (src.part ?? 1) - 1
    usage = list[idx]?.usage ?? usage
    keep = list.filter((_, i) => i !== idx)
    w.pieces.set(src.id, keep)
  }
  const fit = w.handFit(src.id, usage, to)
  if (!fit) {
    if (keyboard) say(`No room for ${task.title} from ${sessionLabel(to)}`)
    return null
  }
  commit(src.id, [...keep, ...fit], 'manual')
  const parts = allParts().filter(x => x.task.id === src.id)
  if (src.from) {
    const moved = parts.find(x => sameSlot(x, to)) ?? parts[0]!
    emit('move', moved, to)
  }
  else emit('place', task, parts)
  if (keyboard) say(`${task.title} landed in ${sessionLabel(to)}${fit.length > 1 ? `, split into ${parts.length} pieces` : ''}`)
  return to
}

/* ---------- Keyboard ---------- */

const held = ref<(Source & { aim: Slot, back: string }) | null>(null)
const live = ref('')
const say = (s: string) => {
  live.value = ''
  nextTick(() => (live.value = s))
}

function describeAim(src: Source, s: Slot) {
  const why = blockedFor(src, s)
  const reason = why === 'past' ? 'this session is over' : why === 'full' ? 'it has two cards already' : why === 'room' ? 'not enough room left' : null
  return `${sessionLabel(s)}, ${reason ? `no room – ${reason}` : `${Math.round(week.value.room(s, src.from ? src.id : undefined))}% free`}`
}

function onKey(e: KeyboardEvent, key: string, task: ScheduledTask, from: Slot | null, item?: { piece: Piece, part: number, parts: number }) {
  const h = held.value
  if (e.key === 'Enter' && !h) {
    e.preventDefault()
    toggleDetails(key, e.currentTarget as HTMLElement, task, item)
    return
  }
  if (e.key === 'Escape') {
    if (h) {
      held.value = null
      say(`${task.title} put back`)
      nextTick(() => root.value?.querySelector<HTMLElement>(`[data-key="${h.back}"]`)?.focus())
    }
    else open.value = null
    return
  }
  if (e.key === ' ') {
    e.preventDefault()
    loopStopped.value = true
    if (!h) {
      if (from && week.value.isPast(from)) return say(`${task.title} is in a session that is over and can't move`)
      const aim = from ?? { day: props.now.day, session: props.now.session }
      held.value = { id: task.id, from, part: item?.part, aim, back: key }
      open.value = null
      say(`Picked up ${task.title}. ${describeAim(held.value, aim)}. Arrows aim, Space drops, Escape puts it back.`)
      return
    }
    if (blockedFor(h, h.aim)) return say(describeAim(h, h.aim))
    const landed = drop(h, h.aim, true)
    held.value = null
    if (landed) {
      nextTick(() => root.value?.querySelector<HTMLElement>(`[data-cell-key="${landed.day}-${landed.session}"] [data-task="${task.id}"]`)?.focus())
    }
    return
  }
  if (h && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
    e.preventDefault()
    const a = { ...h.aim }
    if (e.key === 'ArrowLeft') a.day = Math.max(0, a.day - 1)
    if (e.key === 'ArrowRight') a.day = Math.min(props.days.length - 1, a.day + 1)
    if (e.key === 'ArrowUp') a.session = Math.max(0, a.session - 1)
    if (e.key === 'ArrowDown') a.session = Math.min(props.sessions.length - 1, a.session + 1)
    h.aim = a
    say(describeAim(h, a))
  }
}

const target = computed<{ src: Source, over: Slot | null } | null>(() => (drag.value ? { src: drag.value, over: drag.value.over } : held.value ? { src: held.value, over: held.value.aim } : null))

/* ---------- Lifecycle ---------- */

let mq: MediaQueryList | undefined
const onMq = () => (reduced.value = !!mq?.matches)

onMounted(() => {
  mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  onMq()
  mq.addEventListener('change', onMq)
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', cancelDrag)
  document.addEventListener('pointerdown', onDocDown)
  window.addEventListener('keydown', onEsc)
  if (props.autoRun !== false && mode.value === 'auto') startAuto()
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  clearTimeout(landTimer)
  mq?.removeEventListener('change', onMq)
  window.removeEventListener('pointermove', onMove)
  window.removeEventListener('pointerup', onUp)
  window.removeEventListener('pointercancel', cancelDrag)
  document.removeEventListener('pointerdown', onDocDown)
  window.removeEventListener('keydown', onEsc)
})
function onEsc(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  if (drag.value) cancelDrag()
  else if (!held.value) open.value = null
}

watch(() => [props.tasks, props.days.length, props.sessions.length, props.now, props.limit, props.minPiece], () => {
  clearTimeout(timer)
  seed()
  if (props.autoRun !== false && mode.value === 'auto') startAuto()
})

const noteFor = (t: ScheduledTask) => (!Number.isFinite(normUsage(t.usage)) ? 'No usage – can’t be scheduled' : noRoom.value.has(t.id) ? 'No room this week' : undefined)
const hint = (past: boolean) => (past ? `${uid}-help-past` : `${uid}-help`)
</script>

<template>
  <div
    ref="root"
    class="srn relative @container"
    :data-dragging="drag ? '' : undefined"
    @pointerenter="hovering = true"
    @pointerleave="hovering = false"
  >
    <p class="sr-only" aria-live="polite">{{ live }}</p>
    <p :id="`${uid}-help`" class="hidden">Enter shows the details. Space picks it up to move it.</p>
    <p :id="`${uid}-help-past`" class="hidden">Enter shows the details. This session is over, so it can't be moved.</p>

    <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div class="flex min-w-0 items-baseline gap-2">
        <span class="srn-strong text-[15px] leading-6 font-medium">{{ title }}</span>
        <span v-if="note" class="srn-muted truncate text-xs leading-5">{{ note }}</span>
      </div>
      <div class="flex items-center gap-3">
        <div v-if="agentList.length" role="group" aria-label="Show one agent's tasks" class="srn-agents flex items-center pl-[9px]" :data-focus="focusAgent ? '' : undefined">
          <button
            v-for="a in agentList"
            :key="a.name"
            type="button"
            class="srn-agent flex h-[26px] min-w-[26px] items-center rounded-[7px] px-[5px]"
            :aria-label="a.name"
            :aria-pressed="focusAgent === a.name"
            @click="focusAgent = focusAgent === a.name ? null : a.name; loopStopped = true"
          >
            <span class="grid size-4 shrink-0 place-items-center" aria-hidden="true">
              <UIcon v-if="a.logo" :name="a.logo" class="srn-strong size-3.5" :style="a.logoColor ? { background: a.logoColor } : undefined" />
              <span v-else class="srn-muted text-[10px] font-medium">{{ a.name.charAt(0) }}</span>
            </span>
            <span class="srn-agent-name overflow-hidden text-xs leading-4 font-medium whitespace-nowrap" aria-hidden="true">{{ a.name }}</span>
          </button>
        </div>
        <span class="srn-muted text-xs leading-5 tabular-nums">{{ tasks.length }} {{ tasks.length === 1 ? 'task' : 'tasks' }}</span>
        <div role="radiogroup" aria-label="Scheduling" class="srn-seg flex rounded-lg p-0.5" @keydown="onModeKey">
          <button
            v-for="m in (['auto', 'manual'] as const)"
            :key="m"
            type="button"
            role="radio"
            :data-mode="m"
            :aria-checked="mode === m"
            :tabindex="mode === m ? 0 : -1"
            class="srn-seg-btn flex h-6 items-center gap-[5px] rounded-md px-2.5 text-[12.5px] leading-5 font-medium"
            @click="setMode(m)"
          >
            <svg v-if="m === 'auto'" viewBox="0 0 16 16" class="size-3" fill="currentColor" aria-hidden="true">
              <path d="M8 1.75c.3 2.9 1.35 3.95 4.25 4.25C9.35 6.3 8.3 7.35 8 10.25 7.7 7.35 6.65 6.3 3.75 6 6.65 5.7 7.7 4.65 8 1.75Z" />
              <path d="M12.25 9.5c.15 1.3.6 1.75 1.9 1.9-1.3.15-1.75.6-1.9 1.9-.15-1.3-.6-1.75-1.9-1.9 1.3-.15 1.75-.6 1.9-1.9Z" />
            </svg>
            {{ m === 'auto' ? 'Auto' : 'Manual' }}
          </button>
        </div>
      </div>
    </div>

    <div class="srn-body mt-3 flex gap-3">
      <!-- Stack -->
      <section aria-label="To schedule" class="srn-stack flex w-[220px] shrink-0 flex-col rounded-[14px] p-1">
        <header class="flex h-[30px] shrink-0 items-center justify-between pr-1.5 pl-2">
          <span class="srn-muted text-[11.5px] leading-5 font-medium">To schedule</span>
          <span class="srn-count grid h-[18px] min-w-5 place-items-center rounded-md px-[5px] text-[11px] leading-[18px] font-medium tabular-nums">{{ stack.length }}</span>
        </header>
        <ul class="srn-stack-list relative -mx-1 -mb-1 grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] overflow-y-auto p-1">
          <li v-for="{ t, gone } in stackRows" :key="t.id" class="srn-row-li" :data-gone="gone || undefined" :aria-hidden="gone || undefined" :inert="gone || undefined">
            <div
              role="button"
              tabindex="0"
              :data-stack="gone ? undefined : t.id"
              :data-key="`s-${t.id}`"
              :aria-expanded="open?.key === `s-${t.id}`"
              :aria-describedby="hint(false)"
              :aria-label="`${t.title}${t.agent ? `, ${t.agent}` : ''}, ${Number.isFinite(normUsage(t.usage)) ? `${Math.round(normUsage(t.usage))}% of a session` : 'no usage'}`"
              class="srn-card flex h-16 flex-col justify-center rounded-[7px] pr-2 pl-1.5"
              :data-faded="faded(t) || undefined"
              :data-lifted="drag?.id === t.id || held?.id === t.id || undefined"
              :data-open="open?.key === `s-${t.id}` || undefined"
              @pointerdown="onDown($event, `s-${t.id}`, t, null)"
              @keydown="onKey($event, `s-${t.id}`, t, null)"
            >
              <ScheduledRunsCard :task="t" :usage="normUsage(t.usage)" :note="noteFor(t)">
                <template v-if="$slots.logo" #logo="s"><slot name="logo" v-bind="s" /></template>
              </ScheduledRunsCard>
            </div>
          </li>
        </ul>
        <Transition name="srn-fade">
          <p v-if="!stack.length" class="srn-empty pointer-events-none absolute inset-x-1 top-[34px] bottom-1 grid place-items-center text-xs leading-5" style="position: absolute">
            Everything's scheduled
          </p>
        </Transition>
      </section>

      <!-- Week -->
      <div class="srn-week-scroll min-w-0 flex-1">
        <div role="grid" :aria-label="title" class="srn-week" :style="{ '--srn-cols': days.length }">
          <div role="row" class="srn-row srn-head-row">
            <span aria-hidden="true" />
            <span v-for="(d, i) in dayHeads" :key="i" role="columnheader" class="srn-colhead flex h-[26px] items-start gap-1 self-center rounded-lg px-2 pt-[5px] text-[10px] leading-4 font-medium tracking-[0.05em] uppercase">
              {{ d.name }}<b v-if="d.date" class="srn-date text-xs leading-4 font-medium tracking-normal normal-case tabular-nums">{{ d.date }}</b>
            </span>
          </div>
          <div v-for="(row, s) in cells" :key="s" role="row" class="srn-row">
            <span role="rowheader" class="srn-rowhead pt-1.5 text-[11px] leading-4 tabular-nums">{{ sessions[s] }}</span>
            <div
              v-for="c in row"
              :key="c.slot.day"
              role="gridcell"
              :data-cell="''"
              :data-day="c.slot.day"
              :data-session="c.slot.session"
              :data-cell-key="`${c.slot.day}-${c.slot.session}`"
              :data-past="c.past || undefined"
              :data-blocked="(target && blockedFor(target.src, c.slot)) ? '' : undefined"
              :data-over="(target && sameSlot(target.over, c.slot) && !blockedFor(target.src, c.slot)) || undefined"
              :aria-label="`${sessionLabel(c.slot)}, ${Math.round(c.used)}% used`"
              class="srn-cell relative h-[156px] rounded-[10px] px-1 pt-1 pb-5"
            >
              <span v-if="sameSlot(c.slot, now) && (now.day > 0 || now.session > 0)" class="srn-now" aria-hidden="true" />
              <ul class="flex flex-col gap-[3px]" :class="c.past && 'opacity-45'">
                <li
                  v-for="it in c.items"
                  :key="it.key"
                  role="button"
                  tabindex="0"
                  :data-task="it.task.id"
                  :data-key="it.key"
                  :aria-expanded="open?.key === it.key"
                  :aria-describedby="hint(c.past)"
                  :aria-label="`${it.task.title}${it.parts > 1 ? `, part ${it.part} of ${it.parts}` : ''}, ${Math.round(it.piece.usage)}% of ${sessionLabel(c.slot)}`"
                  class="srn-card flex h-16 flex-col justify-center rounded-[7px] pr-2 pl-1.5"
                  :data-faded="faded(it.task) || undefined"
                  :data-lifted="(drag?.id === it.task.id && drag?.part === it.part) || (held?.id === it.task.id && held?.part === it.part) || undefined"
                  :data-open="open?.key === it.key || undefined"
                  @pointerdown="onDown($event, it.key, it.task, c.slot, it)"
                  @keydown="onKey($event, it.key, it.task, c.slot, it)"
                >
                  <ScheduledRunsCard v-bind="landing === it.task.id ? { task: it.task, usage: normUsage(it.task.usage) } : { task: it.task, usage: it.piece.usage, part: it.part, parts: it.parts }">
                    <template v-if="$slots.logo" #logo="sl"><slot name="logo" v-bind="sl" /></template>
                  </ScheduledRunsCard>
                </li>
              </ul>
              <span
                v-if="target && sameSlot(target.over, c.slot) && blockedFor(target.src, c.slot)"
                class="srn-flag absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-md px-2 text-xs leading-5"
                aria-hidden="true"
              >{{ blockLabel[blockedFor(target.src, c.slot)!] }}</span>
              <span class="srn-meter absolute right-2 bottom-[9px] left-2 h-1 overflow-hidden rounded-sm" aria-hidden="true">
                <i class="srn-meter-fill block h-full rounded-sm" :style="{ transform: `translateX(${Math.min(100, (c.used / limit) * 100) - 100}%)` }" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Details -->
    <div
      v-if="open"
      ref="detailsEl"
      data-details
      role="dialog"
      :aria-label="open.task.title"
      class="srn-details absolute z-20 w-[264px] rounded-[10px] p-3"
      :style="{ left: `${open.x}px`, top: `${open.y}px` }"
    >
      <div class="flex items-center gap-1.5">
        <span class="srn-tile grid size-[18px] shrink-0 place-items-center rounded-[5px]" aria-hidden="true">
          <slot name="logo" :task="open.task">
            <UIcon v-if="open.task.logo" :name="open.task.logo" class="size-3" :style="open.task.logoColor ? { color: open.task.logoColor } : undefined" />
          </slot>
        </span>
        <span class="srn-strong min-w-0 truncate text-[13px] leading-[18px] font-medium">{{ open.task.title }}</span>
      </div>
      <p v-if="open.task.detail" class="srn-body-text mt-2 text-xs leading-[17px]">{{ open.task.detail }}</p>
      <dl class="srn-dl mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 pt-2 text-xs leading-4">
        <template v-if="open.task.agent"><dt class="srn-muted">Agent</dt><dd class="srn-text">{{ open.task.agent }}</dd></template>
        <dt class="srn-muted">Session</dt>
        <dd class="srn-text">{{ open.piece ? sessionLabel(open.piece) : 'Not scheduled yet' }}</dd>
        <template v-for="s in open.task.stats ?? []" :key="s.label">
          <dt class="srn-muted capitalize">{{ s.label.split(' ').pop() }}</dt><dd class="srn-text">{{ s.value }}</dd>
        </template>
        <dt class="srn-muted">Needs</dt>
        <dd class="srn-text">
          {{ open.piece ? `${Math.round(open.piece.usage)}% of the session${(open.parts ?? 1) > 1 ? ` · part ${open.part} of ${open.parts}` : ''}` : Number.isFinite(normUsage(open.task.usage)) ? `${Math.round(normUsage(open.task.usage))}% of a session` : 'No usage given' }}
        </dd>
      </dl>
      <p class="srn-faint mt-2 text-[11px] leading-[15px]">
        {{ open.piece && week.isPast(open.piece) ? 'This session is over' : open.piece ? 'Drag it to another session to move it' : 'Drag it into a session to book it' }}
      </p>
    </div>

    <!-- Lifted copy under the pointer -->
    <Teleport to="body">
      <div
        v-if="drag"
        class="srn srn-ghost srn-card pointer-events-none fixed z-[1000] flex flex-col justify-center rounded-[7px] pr-2 pl-1.5"
        :style="{ left: `${drag.x - drag.ox}px`, top: `${drag.y - drag.oy}px`, width: `${drag.w}px`, height: `${drag.h}px` }"
        aria-hidden="true"
      >
        <ScheduledRunsCard :task="taskById.get(drag.id)!" :usage="drag.usage" :part="drag.part" :parts="drag.parts" />
      </div>
    </Teleport>
  </div>
</template>

<style>
.srn {
  --srn-focus: rgb(0 96 226 / 0.7);
  --srn-bg: #fff;
  --srn-ring: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --srn-strong: #000;
  --srn-text: rgba(0, 0, 0, 0.88);
  --srn-body: rgba(0, 0, 0, 0.61);
  --srn-muted: rgba(0, 0, 0, 0.45);
  --srn-faint: rgba(0, 0, 0, 0.27);
  --srn-stack: #f4f4f5;
  --srn-count: color-mix(in srgb, #a651f0 6%, transparent);
  --srn-cell: rgba(0, 0, 0, 0.024);
  --srn-cell-ring: inset 0 0 0 0.5px rgba(0, 0, 0, 0.06);
  --srn-stripe: rgba(0, 0, 0, 0.05);
  --srn-gray: rgba(0, 0, 0, 0.05);
  --srn-track: rgba(0, 0, 0, 0.045);
  --srn-meter: #c8c8ce;
  --srn-now: #f04438;
  --srn-accent: rgba(0, 96, 226, 0.78);
  --srn-over: rgba(0, 96, 226, 0.08);
  --srn-over-ring: inset 0 0 0 1px rgba(0, 96, 226, 0.4);
  --srn-pop: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 14px 32px -12px color-mix(in srgb, #a651f0 24%, transparent), 0 4px 10px -4px rgba(0, 0, 0, 0.08);
  color: var(--srn-text);
}
.dark .srn, [data-theme='dark'] .srn {
  --srn-focus: rgb(77 141 255 / 0.8);
  --srn-bg: #1c1c1f;
  --srn-ring: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --srn-strong: #fff;
  --srn-text: rgba(255, 255, 255, 0.9);
  --srn-body: rgba(255, 255, 255, 0.62);
  --srn-muted: rgba(255, 255, 255, 0.45);
  --srn-faint: rgba(255, 255, 255, 0.28);
  --srn-stack: #161618;
  --srn-count: rgba(255, 255, 255, 0.08);
  --srn-cell: rgba(255, 255, 255, 0.03);
  --srn-cell-ring: inset 0 0 0 0.5px rgba(255, 255, 255, 0.08);
  --srn-stripe: rgba(255, 255, 255, 0.06);
  --srn-gray: rgba(255, 255, 255, 0.07);
  --srn-track: rgba(255, 255, 255, 0.06);
  --srn-meter: #55555c;
  --srn-now: #ff6b5f;
  --srn-accent: rgba(77, 141, 255, 0.85);
  --srn-over: rgba(77, 141, 255, 0.1);
  --srn-over-ring: inset 0 0 0 1px rgba(77, 141, 255, 0.45);
  --srn-pop: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 14px 32px -12px rgba(0, 0, 0, 0.6);
}
.srn-strong { color: var(--srn-strong); }
.srn-text, .srn-title { color: var(--srn-text); }
.srn-body-text { color: var(--srn-body); }
.srn-muted { color: var(--srn-muted); }
.srn-faint { color: var(--srn-faint); }
.srn-note { color: var(--srn-body); }
.srn-tile { background: var(--srn-bg); box-shadow: var(--srn-ring); color: var(--srn-strong); }
.srn-pct { background: var(--srn-gray); color: var(--srn-body); }

.srn-agent {
  background: var(--srn-bg);
  box-shadow: var(--srn-ring);
  margin-left: -9px;
  color: var(--srn-text);
  transition: margin-left 0.38s cubic-bezier(0.32, 0.72, 0.24, 1), transform 0.16s, opacity 0.2s;
}
.srn-agents[data-focus] .srn-agent { margin-left: 3px; }
.srn-agents[data-focus] .srn-agent[aria-pressed='false'] { opacity: 0.55; }
.srn-agent:hover { transform: translateY(-1px); }
.srn-agent-name { max-width: 0; margin-left: 0; opacity: 0; transition: max-width 0.38s cubic-bezier(0.32, 0.72, 0.24, 1), margin 0.38s cubic-bezier(0.32, 0.72, 0.24, 1), opacity 0.3s; }
.srn-agent[aria-pressed='true'] .srn-agent-name { max-width: 120px; margin-left: 5px; margin-right: 2px; opacity: 1; }
.srn-agent:focus-visible, .srn-seg-btn:focus-visible, .srn-card:focus-visible { outline: 2px solid var(--srn-focus); outline-offset: 2px; }
.srn-seg-btn:focus-visible { outline-offset: -2px; }

.srn-seg { background: var(--srn-gray); }
.srn-seg-btn { color: var(--srn-body); transition: background-color 0.16s, color 0.16s, box-shadow 0.16s; }
.srn-seg-btn[aria-checked='true'] { background: var(--srn-bg); color: var(--srn-strong); box-shadow: var(--srn-ring); }

.srn-stack { position: relative; background: var(--srn-stack); height: 510px; }
.srn-count { background: var(--srn-count); color: var(--srn-body); }
.srn-stack-list { scrollbar-width: thin; }
.srn-empty { color: var(--srn-faint); }
.srn-fade-enter-active, .srn-fade-leave-active { transition: opacity 0.3s ease 0.3s; }
.srn-fade-enter-from, .srn-fade-leave-to { opacity: 0; }
.srn-row-li { height: 68px; transition: height 0.3s cubic-bezier(0.32, 0.72, 0.24, 1), opacity 0.3s ease, filter 0.3s ease; }
.srn-row-li[data-gone] { height: 0; opacity: 0; filter: blur(4px); transition: opacity 0.15s ease, filter 0s linear 0.15s, height 0.3s cubic-bezier(0.32, 0.72, 0.24, 1) 0.15s; }

/* A card that changes size in flight, or a row that folds away, only lays out itself */
.srn-card, .srn-row-li { contain: layout style; }
.srn-card {
  position: relative;
  background: var(--srn-bg);
  box-shadow: var(--srn-ring);
  cursor: grab;
  touch-action: none;
  user-select: none;
  transition: opacity 0.24s, box-shadow 0.16s;
}
.srn-card[data-faded] { opacity: 0.3; }
.srn-card[data-lifted] { opacity: 0.35; }
.srn-card[data-open] { box-shadow: var(--srn-ring), 0 0 0 1.5px var(--srn-accent); }
.srn-cell[data-past] .srn-card { cursor: default; }
.srn-ghost { cursor: grabbing; transform: rotate(-2deg); box-shadow: var(--srn-pop); opacity: 1; }
.srn[data-dragging] { cursor: grabbing; }

.srn-week { display: grid; gap: 4px; }
.srn-row { display: grid; grid-template-columns: 34px repeat(var(--srn-cols), minmax(0, 1fr)); gap: 4px; }
.srn-head-row { height: 30px; }
.srn-colhead { background: var(--srn-cell); box-shadow: var(--srn-cell-ring); color: var(--srn-muted); }
.srn-date { color: var(--srn-body); }
.srn-rowhead { color: var(--srn-faint); }
.srn-cell {
  background: var(--srn-cell);
  box-shadow: var(--srn-cell-ring);
  transition: background-color 0.16s, box-shadow 0.16s, opacity 0.16s;
}
.srn-cell[data-past] { background: transparent; }
.srn-cell[data-blocked] {
  background: repeating-linear-gradient(135deg, var(--srn-cell) 0, var(--srn-cell) 6px, var(--srn-stripe) 6px, var(--srn-stripe) 7px);
}
.srn-cell[data-over] { background: var(--srn-over); box-shadow: var(--srn-over-ring); }
.srn-flag { background: var(--srn-bg); box-shadow: var(--srn-ring); color: var(--srn-body); }
.srn-meter { background: var(--srn-track); }
.srn-meter-fill { background: var(--srn-meter); transition: transform 0.52s cubic-bezier(0.32, 0.72, 0.24, 1); }
.srn-cell[data-past] .srn-meter-fill { opacity: 0.5; }
.srn-now { position: absolute; left: 0; right: 0; top: -2.75px; height: 1.5px; background: var(--srn-now); z-index: 2; }
.srn-now::before { content: ''; position: absolute; left: -4px; top: -3.25px; width: 8px; height: 8px; border-radius: 50%; background: var(--srn-now); }

.srn-details { background: var(--srn-bg); box-shadow: var(--srn-pop); animation: srn-pop 0.2s cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.srn-dl { border-top: 1px solid var(--srn-gray); }
@keyframes srn-pop { from { opacity: 0; transform: translateY(-4px) scale(0.98); } }

@container (max-width: 640px) {
  .srn-body { flex-direction: column; }
  .srn-stack { width: 100%; height: auto; max-height: 260px; }
  .srn-week-scroll { overflow-x: auto; }
  .srn-week { min-width: calc(34px + var(--srn-cols) * 150px); }
}
@media (prefers-reduced-motion: reduce) {
  .srn *, .srn { transition: none !important; animation: none !important; }
}
</style>

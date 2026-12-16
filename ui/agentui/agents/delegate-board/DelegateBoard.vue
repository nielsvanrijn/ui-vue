<script lang="ts">
import type { Component } from 'vue'

/** An Iconify name or a component, e.g. a brand logo */
export type DelegateIcon = string | Component
/** An Iconify name with a colour, for brand marks that are single-colour */
export interface DelegateBrandIcon { icon: string, color?: string }
export interface DelegateAgent {
  id: string
  name: string
  model?: string
  avatar?: DelegateIcon | DelegateBrandIcon
  /** Minutes left on the task it runs now */
  current?: number
  /** Cost per minute of work */
  rate?: number
}
export interface DelegateTask {
  id: string
  title: string
  /** Minutes */
  estimate: number
  tools?: (DelegateIcon | DelegateBrandIcon)[]
  /** Leave out for unassigned */
  agentId?: string | null
}
export type DelegateMode = 'auto' | 'manual'
export interface DelegateSuggestion { taskId: string, agentId: string }

function dollars(n: number) {
  return `$${n.toFixed(2)}`
}
function hhmm(t: number) {
  const d = new Date(t)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
const EASE = 'cubic-bezier(0.32, 0.72, 0.24, 1)'
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface DelegateBoardProps {
  agents: DelegateAgent[]
  tasks: DelegateTask[]
  /** A drop, a keyboard pick or Auto – null means back to Unassigned. Without it the board moves tasks itself */
  onAssign?: (taskId: string, agentId: string | null) => void
  /** Controlled mode, for v-model:mode */
  mode?: DelegateMode
  defaultMode?: DelegateMode
  /** A proposed hand-off: the agent lights up and previews its new time, the task is marked */
  suggestion?: DelegateSuggestion | null
  /** The clock for the Busy until times, in ms – defaults to the current time */
  now?: number
  /** Formats every cost */
  formatCost?: (amount: number) => string
  title?: string
  /** Header icon; a sparkle when left out */
  icon?: string
}

const props = withDefaults(defineProps<DelegateBoardProps>(), {
  mode: undefined,
  defaultMode: 'manual',
  suggestion: null,
  now: undefined,
  formatCost: dollars,
  title: 'Delegate',
  icon: undefined,
})
const emit = defineEmits<{ 'update:mode': [mode: DelegateMode] }>()
defineSlots<{ avatar?: (p: { agent: DelegateAgent }) => unknown, icon?: () => unknown }>()

const uid = useId()
const root = ref<HTMLElement>()
const reduced = ref(false)

// Mode
const modeState = ref<DelegateMode>(props.defaultMode)
const mode = computed(() => props.mode ?? modeState.value)
function setMode(m: DelegateMode) {
  if (props.mode === undefined) modeState.value = m
  emit('update:mode', m)
}

// The clock – read on the client only, so server and browser render the same
const clock = ref<number | null>(props.now ?? null)
let clockTimer: ReturnType<typeof setInterval> | undefined
watch(() => props.now, (v) => {
  if (v != null) clock.value = v
})

// Tasks – a local copy, re-synced from the prop; every change glides
const list = ref<DelegateTask[]>(props.tasks.map(t => ({ ...t })))

interface Spot { x: number, y: number, kind: string }
function spots() {
  const m = new Map<string, Spot>()
  root.value?.querySelectorAll<HTMLElement>('[data-dlb-slot]').forEach((el) => {
    const r = el.getBoundingClientRect()
    m.set(el.dataset.dlbSlot!, { x: r.left, y: r.top, kind: el.dataset.kind! })
  })
  return m
}
function glide(before: Map<string, Spot>) {
  if (reduced.value) return
  nextTick(() => {
    root.value?.querySelectorAll<HTMLElement>('[data-dlb-slot]').forEach((el) => {
      const a = before.get(el.dataset.dlbSlot!)
      if (!a) return
      const r = el.getBoundingClientRect()
      // Rects are zoomed, transforms are not
      const z = el.offsetWidth ? r.width / el.offsetWidth : 1
      const dx = (a.x - r.left) / z
      const dy = (a.y - r.top) / z
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return
      const from = a.kind !== el.dataset.kind && a.kind !== 'drop' ? 0.4 : 1
      el.animate(
        [{ transform: `translate(${dx}px, ${dy}px)`, opacity: from, zIndex: 3 }, { transform: 'none', opacity: 1, zIndex: 3 }],
        { duration: 480, easing: EASE },
      )
    })
  })
}
let pendingFrom: Spot | null = null
let pendingId: string | null = null
function withGlide(mutate: () => void) {
  const before = spots()
  if (pendingId && pendingFrom) before.set(pendingId, pendingFrom)
  pendingId = null
  pendingFrom = null
  mutate()
  glide(before)
}
watch(() => props.tasks, (v) => {
  withGlide(() => {
    list.value = v.map(t => ({ ...t }))
  })
}, { deep: true })

const byId = computed(() => new Map(list.value.map(t => [t.id, t])))
const unassigned = computed(() => list.value.filter(t => !t.agentId))
const queues = computed(() => {
  const m = new Map<string, DelegateTask[]>()
  for (const a of props.agents) m.set(a.id, [])
  for (const t of list.value) if (t.agentId) m.get(t.agentId)?.push(t)
  return m
})

function minutes(agent: DelegateAgent, q: DelegateTask[]) {
  if (!q.length) return 0
  return (agent.current ?? q[0]!.estimate) + q.slice(1).reduce((s, t) => s + t.estimate, 0)
}
const load = computed(() => new Map(props.agents.map(a => [a.id, minutes(a, queues.value.get(a.id) ?? [])])))
const inQueues = computed(() => props.agents.reduce((s, a) => s + (load.value.get(a.id) ?? 0) * (a.rate ?? 0), 0))
const until = (m: number) => (clock.value == null ? '' : hhmm(clock.value + m * 60_000))

function preview(agent: DelegateAgent, taskId: string) {
  const task = byId.value.get(taskId)
  if (!task || task.agentId === agent.id) return null
  const q = [...(queues.value.get(agent.id) ?? []), task]
  const next = minutes(agent, q)
  const delta = next - (load.value.get(agent.id) ?? 0)
  return { delta, cost: agent.rate != null ? delta * agent.rate : null, at: until(next) }
}

// Hand-offs
const announce = ref('')
function assign(taskId: string, agentId: string | null) {
  const task = byId.value.get(taskId)
  if (!task || (task.agentId ?? null) === agentId) return
  announce.value = `${task.title} → ${agentId ? props.agents.find(a => a.id === agentId)?.name : 'Unassigned'}`
  if (props.onAssign) {
    props.onAssign(taskId, agentId)
    return
  }
  withGlide(() => {
    const rest = list.value.filter(t => t.id !== taskId)
    list.value = [...rest, { ...task, agentId }]
  })
}

// Auto – the next unassigned task to the least busy agent, about one a second
let autoTimer: ReturnType<typeof setTimeout> | undefined
function autoStep() {
  clearTimeout(autoTimer)
  if (mode.value !== 'auto' || !unassigned.value.length || !props.agents.length || drag.value) return
  autoTimer = setTimeout(() => {
    const task = unassigned.value[0]
    if (mode.value !== 'auto' || !task) return
    const free = [...props.agents].sort((a, b) => (load.value.get(a.id) ?? 0) - (load.value.get(b.id) ?? 0))[0]!
    assign(task.id, free.id)
  }, 900)
}
watch([mode, () => unassigned.value.length], autoStep)

// Dragging – pointer events, so touch works too
interface Drag { id: string, x: number, y: number, ox: number, oy: number, w: number, h: number, z: number, chip: boolean }
const drag = ref<Drag | null>(null)
const over = ref<string | null>(null)
let press: { id: string, x: number, y: number, el: HTMLElement, pointer: number } | null = null

function onDown(e: PointerEvent, id: string) {
  if (e.button !== 0) return
  press = { id, x: e.clientX, y: e.clientY, el: e.currentTarget as HTMLElement, pointer: e.pointerId }
}
function hit(x: number, y: number) {
  for (const el of root.value?.querySelectorAll<HTMLElement>('[data-dlb-drop]') ?? []) {
    const r = el.getBoundingClientRect()
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return el.dataset.dlbDrop!
  }
  return null
}
function onMove(e: PointerEvent) {
  if (!press) return
  if (!drag.value) {
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5) return
    const r = press.el.getBoundingClientRect()
    const z = press.el.offsetWidth ? r.width / press.el.offsetWidth : 1
    press.el.setPointerCapture?.(press.pointer)
    drag.value = { id: press.id, x: e.clientX, y: e.clientY, ox: press.x - r.left, oy: press.y - r.top, w: r.width / z, h: r.height / z, z, chip: press.el.dataset.chip != null }
    picked.value = null
  }
  drag.value.x = e.clientX
  drag.value.y = e.clientY
  over.value = hit(e.clientX, e.clientY)
}
const ghost = ref<HTMLElement>()
function onUp() {
  const d = drag.value
  press = null
  if (!d) return
  const target = over.value
  const g = ghost.value?.getBoundingClientRect()
  const from = g ? { x: g.left, y: g.top, kind: 'drop' } : null
  drag.value = null
  over.value = null
  const task = byId.value.get(d.id)
  const dest = target === 'pile' ? null : target
  if (task && target && (task.agentId ?? null) !== dest) {
    pendingId = d.id
    pendingFrom = from
    assign(d.id, dest)
  }
  else if (from) {
    glide(new Map([[d.id, from]]))
  }
  autoStep()
}
function onCancel() {
  press = null
  drag.value = null
  over.value = null
}

// Keyboard – pick up, choose an agent, hand off
const picked = ref<string | null>(null)
const pickAgent = ref(0)
const focusedTask = ref<string | null>(null)
function onTaskKey(e: KeyboardEvent, id: string) {
  const n = props.agents.length
  if (/^[1-9]$/.test(e.key) && +e.key <= n) {
    e.preventDefault()
    picked.value = null
    assign(id, props.agents[+e.key - 1]!.id)
    return
  }
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    if (picked.value === id) {
      picked.value = null
      assign(id, props.agents[pickAgent.value]!.id)
    }
    else {
      picked.value = id
      const own = props.agents.findIndex(a => a.id === byId.value.get(id)?.agentId)
      pickAgent.value = own >= 0 ? (own + 1) % n : 0
    }
  }
  else if (picked.value === id && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault()
    pickAgent.value = (pickAgent.value + (e.key === 'ArrowDown' ? 1 : n - 1)) % n
  }
  else if (e.key === 'Escape' && picked.value) {
    e.preventDefault()
    picked.value = null
  }
}

// Which agent previews which task
const lit = computed<{ agentId: string, taskId: string } | null>(() => {
  if (drag.value && over.value && over.value !== 'pile') return { agentId: over.value, taskId: drag.value.id }
  if (picked.value) return { agentId: props.agents[pickAgent.value]?.id ?? '', taskId: picked.value }
  if (props.suggestion) return props.suggestion
  return null
})
const marked = computed(() => drag.value?.id ?? picked.value ?? props.suggestion?.taskId ?? null)
const ghostTask = computed(() => (drag.value ? byId.value.get(drag.value.id) ?? null : null))

const help = 'Drag onto an agent, or press Enter to pick up, the arrow keys to choose an agent and Enter to hand it off, or a number to hand it to that agent.'

onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (props.now == null) {
    clock.value = Date.now()
    clockTimer = setInterval(() => {
      if (props.now == null) clock.value = Date.now()
    }, 15_000)
  }
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onCancel)
  autoStep()
})
onBeforeUnmount(() => {
  clearInterval(clockTimer)
  clearTimeout(autoTimer)
  window.removeEventListener('pointermove', onMove)
  window.removeEventListener('pointerup', onUp)
  window.removeEventListener('pointercancel', onCancel)
})

function toolIcon(i: DelegateIcon | DelegateBrandIcon): DelegateBrandIcon | undefined {
  if (typeof i === 'string') return { icon: i }
  return typeof (i as DelegateBrandIcon).icon === 'string' ? i as DelegateBrandIcon : undefined
}
// The number hints are for the keyboard only
function onTaskFocus(e: FocusEvent, id: string) {
  focusedTask.value = (e.target as HTMLElement).matches(':focus-visible') ? id : null
}
</script>

<template>
  <section ref="root" class="dlb" :aria-labelledby="`${uid}-t`">
    <header class="dlb-bar">
      <span class="dlb-spark" aria-hidden="true">
        <slot name="icon">
          <UIcon v-if="icon" :name="icon" class="size-3.5" />
          <svg v-else viewBox="0 0 14 14" width="14" height="14" fill="currentColor">
            <path d="M7.5 1.4c.45 2.8 1.8 4.15 4.6 4.6-2.8.45-4.15 1.8-4.6 4.6-.45-2.8-1.8-4.15-4.6-4.6 2.8-.45 4.15-1.8 4.6-4.6Z" />
            <circle cx="12" cy="12" r="0.95" opacity="0.6" />
          </svg>
        </slot>
      </span>
      <h3 :id="`${uid}-t`" class="dlb-title">{{ title }}</h3>
      <p class="dlb-sub">{{ mode === 'auto' ? 'New tasks go to whoever is free first' : 'Drag a task onto an agent' }}</p>
      <button
        type="button"
        role="switch"
        class="dlb-auto"
        :aria-checked="mode === 'auto'"
        @click="setMode(mode === 'auto' ? 'manual' : 'auto')"
      >
        <span class="dlb-auto-label">Auto</span>
        <span class="dlb-switch" aria-hidden="true"><span class="dlb-knob" /></span>
      </button>
    </header>

    <div class="dlb-body">
      <!-- Unassigned -->
      <section class="dlb-pile" data-dlb-drop="pile" :data-over="over === 'pile' || undefined" :aria-labelledby="`${uid}-u`">
        <h4 class="dlb-head">
          <span :id="`${uid}-u`">Unassigned</span>
          <span class="dlb-count">{{ unassigned.length }}</span>
        </h4>
        <ul class="dlb-cards">
          <li v-for="t in unassigned" :key="t.id" class="dlb-slot" :data-dlb-slot="t.id" data-kind="card">
            <button
              type="button"
              class="dlb-card"
              :data-marked="marked === t.id || undefined"
              :data-ghosted="drag?.id === t.id || undefined"
              :aria-describedby="`${uid}-help`"
              :aria-pressed="picked === t.id"
              @pointerdown="onDown($event, t.id)"
              @keydown="onTaskKey($event, t.id)"
              @focus="onTaskFocus($event, t.id)"
              @blur="focusedTask = null; picked === t.id && (picked = null)"
            >
              <span class="dlb-grip"><UIcon name="i-lucide-grip-vertical" class="size-3" /></span>
              <span class="dlb-card-text">
                <span class="dlb-card-title">{{ t.title }}</span>
                <span class="dlb-card-meta">
                  <span v-if="t.tools?.length" class="dlb-tools">
                    <template v-for="(ic, k) in t.tools" :key="k">
                      <UIcon v-if="toolIcon(ic)" :name="toolIcon(ic)!.icon" class="size-3" :style="{ color: toolIcon(ic)!.color }" />
                      <component :is="(ic as Component)" v-else class="size-3" />
                    </template>
                  </span>
                  ~{{ t.estimate }} min
                </span>
              </span>
            </button>
          </li>
          <li v-if="!unassigned.length" class="dlb-empty">Everything is handed out</li>
        </ul>
      </section>

      <!-- Agents -->
      <section class="dlb-agents" :aria-labelledby="`${uid}-a`">
        <h4 class="dlb-head dlb-head-agents">
          <span :id="`${uid}-a`">Agents</span>
          <span v-if="agents.some(a => a.rate != null)" :key="formatCost(inQueues)" class="dlb-in tabular-nums">{{ formatCost(inQueues) }} in queues</span>
        </h4>
        <ul class="dlb-list">
          <li
            v-for="(a, k) in agents"
            :key="a.id"
            class="dlb-agent"
            :data-dlb-drop="a.id"
            :data-lit="lit?.agentId === a.id || undefined"
          >
            <span class="dlb-avatar">
              <slot name="avatar" :agent="a">
                <UIcon v-if="a.avatar && toolIcon(a.avatar)" :name="toolIcon(a.avatar)!.icon" class="size-[15px]" :style="{ color: toolIcon(a.avatar)!.color }" />
                <component :is="(a.avatar as Component)" v-else-if="a.avatar" class="size-[15px]" />
                <span v-else class="dlb-initial">{{ a.name.slice(0, 1) }}</span>
              </slot>
            </span>
            <span class="dlb-who">
              <span class="dlb-name-row">
                <span class="dlb-name">{{ a.name }}</span>
                <kbd v-if="focusedTask && k < 9" class="dlb-num">{{ k + 1 }}</kbd>
              </span>
              <span class="dlb-model">
                <span>{{ a.model }}</span><span v-if="a.rate != null" class="dlb-rate">{{ formatCost(a.rate) }}/min</span>
              </span>
            </span>
            <span class="dlb-status">
              <template v-if="lit?.agentId === a.id && preview(a, lit.taskId)">
                <span v-if="preview(a, lit.taskId)!.cost != null" :key="`c${preview(a, lit.taskId)!.cost}`" class="dlb-cost dlb-in">+{{ formatCost(preview(a, lit.taskId)!.cost!) }}</span>
                <span :key="`n${lit.taskId}`" class="dlb-badge dlb-badge-new dlb-in">+{{ preview(a, lit.taskId)!.delta }}m<template v-if="clock != null"> until {{ preview(a, lit.taskId)!.at }}</template></span>
              </template>
              <span v-else-if="!load.get(a.id)" key="free" class="dlb-badge dlb-badge-free dlb-in">Free</span>
              <span v-else :key="`b${load.get(a.id)}`" class="dlb-badge dlb-in">Busy<template v-if="clock != null"> until {{ until(load.get(a.id)!) }}</template></span>
            </span>
            <ul class="dlb-queue" :aria-label="`${a.name}'s queue`">
              <li v-for="(t, i) in queues.get(a.id)!.slice(0, 3)" :key="t.id" class="dlb-slot" :data-dlb-slot="t.id" data-kind="chip">
                <button
                  type="button"
                  class="dlb-chip"
                  data-chip
                  :data-running="i === 0 || undefined"
                  :data-marked="marked === t.id || undefined"
                  :data-ghosted="drag?.id === t.id || undefined"
                  :aria-label="`${t.title}, ${i === 0 ? 'running' : 'queued'}, about ${t.estimate} minutes`"
                  :aria-describedby="`${uid}-help`"
                  @pointerdown="onDown($event, t.id)"
                  @keydown="onTaskKey($event, t.id)"
                  @focus="onTaskFocus($event, t.id)"
                  @blur="focusedTask = null; picked === t.id && (picked = null)"
                >
                  <span v-if="i === 0" class="dlb-spin" aria-hidden="true" />
                  <span v-else-if="t.tools?.length" class="dlb-tools">
                    <template v-for="(ic, j) in t.tools" :key="j">
                      <UIcon v-if="toolIcon(ic)" :name="toolIcon(ic)!.icon" class="size-3" :style="{ color: toolIcon(ic)!.color }" />
                      <component :is="(ic as Component)" v-else class="size-3" />
                    </template>
                  </span>
                  <span class="truncate">{{ t.title }}</span>
                </button>
              </li>
              <li v-if="queues.get(a.id)!.length > 3">
                <UTooltip :text="queues.get(a.id)!.slice(3).map(t => t.title).join(', ')">
                  <button type="button" class="dlb-chip" :aria-label="`${queues.get(a.id)!.length - 3} more: ${queues.get(a.id)!.slice(3).map(t => t.title).join(', ')}`">
                    +{{ queues.get(a.id)!.length - 3 }}
                  </button>
                </UTooltip>
              </li>
            </ul>
          </li>
        </ul>
      </section>
    </div>

    <p :id="`${uid}-help`" class="sr-only">{{ help }}</p>
    <p class="sr-only" aria-live="polite">{{ announce }}</p>

    <Teleport to="body">
      <div
        v-if="drag && ghostTask"
        ref="ghost"
        class="dlb dlb-ghost"
        :style="{ left: `${drag.x - drag.ox}px`, top: `${drag.y - drag.oy}px`, width: `${drag.w}px`, height: `${drag.h}px`, zoom: drag.z }"
        aria-hidden="true"
      >
        <span v-if="drag.chip" class="dlb-chip" data-lifted>
          <span class="truncate">{{ ghostTask.title }}</span>
        </span>
        <span v-else class="dlb-card" data-lifted>
          <span class="dlb-grip"><UIcon name="i-lucide-grip-vertical" class="size-3" /></span>
          <span class="dlb-card-text">
            <span class="dlb-card-title">{{ ghostTask.title }}</span>
            <span class="dlb-card-meta">
              <span v-if="ghostTask.tools?.length" class="dlb-tools">
                <template v-for="(ic, k) in ghostTask.tools" :key="k">
                  <UIcon v-if="toolIcon(ic)" :name="toolIcon(ic)!.icon" class="size-3" :style="{ color: toolIcon(ic)!.color }" />
                  <component :is="(ic as Component)" v-else class="size-3" />
                </template>
              </span>
              ~{{ ghostTask.estimate }} min
            </span>
          </span>
        </span>
      </div>
    </Teleport>
  </section>
</template>

<style>
.dlb {
  --dlb-surface: #fff;
  --dlb-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --dlb-strong: #000;
  --dlb-t1: rgb(0 0 0 / 0.88);
  --dlb-t2: rgb(0 0 0 / 0.61);
  --dlb-t3: rgb(0 0 0 / 0.45);
  --dlb-t4: rgb(0 0 0 / 0.27);
  --dlb-line: rgb(0 0 0 / 0.06);
  --dlb-pile-bg: rgb(0 0 0 / 0.035);
  --dlb-badge-bg: rgb(0 0 0 / 0.06);
  --dlb-track: rgb(0 0 0 / 0.12);
  --dlb-accent: rgb(0 96 226 / 0.765);
  --dlb-blue: rgb(0 109 203 / 0.95);
  --dlb-run-bg: rgb(0 143 245 / 0.098);
  --dlb-wash: rgb(1 144 254 / 0.045);
  --dlb-ring: rgb(0 96 226 / 0.3);
  --dlb-green: rgb(0 113 63 / 0.87);
  --dlb-green-bg: rgb(0 164 51 / 0.098);
  position: relative;
  width: 100%;
  max-width: 720px;
  min-width: 0;
  margin-inline: auto;
  container-type: inline-size;
  border-radius: 10px;
  background: var(--dlb-surface);
  box-shadow: var(--dlb-raise);
  color: var(--dlb-t2);
  font-size: 13px;
  line-height: 20px;
}
.dark .dlb {
  --dlb-surface: #1c1c1f;
  --dlb-raise: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --dlb-strong: #fff;
  --dlb-t1: rgb(255 255 255 / 0.9);
  --dlb-t2: rgb(255 255 255 / 0.62);
  --dlb-t3: rgb(255 255 255 / 0.45);
  --dlb-t4: rgb(255 255 255 / 0.28);
  --dlb-line: rgb(255 255 255 / 0.08);
  --dlb-pile-bg: rgb(255 255 255 / 0.035);
  --dlb-badge-bg: rgb(255 255 255 / 0.08);
  --dlb-track: rgb(255 255 255 / 0.16);
  --dlb-accent: #4fb0fe;
  --dlb-blue: #70b8ff;
  --dlb-run-bg: rgb(0 119 255 / 0.227);
  --dlb-wash: rgb(79 176 254 / 0.08);
  --dlb-ring: rgb(79 176 254 / 0.35);
  --dlb-green: rgb(70 254 165 / 0.83);
  --dlb-green-bg: rgb(34 255 153 / 0.118);
}

/* Bar */
.dlb-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 12px 12px 16px;
  border-bottom: 1px solid var(--dlb-line);
}
.dlb-spark { display: flex; justify-content: center; width: 16px; flex: none; color: var(--dlb-accent); }
.dlb-title { margin: 0; flex: none; font-size: 13px; font-weight: 500; color: var(--dlb-strong); }
.dlb-sub { margin: 0; flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 12px; line-height: 16px; color: var(--dlb-t3); }
.dlb-auto {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 28px;
  padding: 0 2px 0 6px;
  border-radius: 6px;
  flex: none;
  cursor: pointer;
}
.dlb-auto-label { font-size: 12px; font-weight: 500; color: var(--dlb-strong); opacity: 0.45; transition: opacity 200ms ease; }
.dlb-switch {
  position: relative;
  width: 28px;
  height: 16px;
  border-radius: 999px;
  background: var(--dlb-track);
  transition: background-color 220ms ease;
}
.dlb-knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.18), 0 0 0 0.5px rgb(0 0 0 / 0.04);
  transition: transform 240ms cubic-bezier(0.32, 0.72, 0.24, 1);
}
.dlb-auto[aria-checked='true'] .dlb-auto-label { opacity: 1; }
.dlb-auto[aria-checked='true'] .dlb-switch { background: var(--dlb-accent); }
.dlb-auto[aria-checked='true'] .dlb-knob { transform: translateX(12px); }
.dlb-auto:focus-visible { outline: 2px solid var(--dlb-accent); outline-offset: 1px; }

/* Body */
.dlb-body { display: grid; grid-template-columns: 236px minmax(0, 1fr); }
.dlb-head { margin: 0; display: flex; align-items: center; gap: 6px; font-size: 12px; line-height: 16px; font-weight: 400; color: var(--dlb-t3); }
.dlb-pile {
  display: flex;
  flex-direction: column;
  min-width: 0;
  margin: 12px 0 12px 12px;
  padding: 10px 6px 6px;
  border-radius: 10px;
  background: var(--dlb-pile-bg);
  transition: background-color 200ms ease, box-shadow 200ms ease;
}
.dlb-pile[data-over] { box-shadow: inset 0 0 0 1px var(--dlb-ring); }
.dlb-pile > .dlb-head { margin: 0 4px 8px 6px; }
.dlb-count {
  display: grid;
  place-items: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 4px;
  background: var(--dlb-surface);
  box-shadow: var(--dlb-raise);
  font-size: 10px;
  font-weight: 500;
  color: var(--dlb-t2);
  font-variant-numeric: tabular-nums;
}
.dlb-cards, .dlb-list, .dlb-queue { margin: 0; padding: 0; list-style: none; }
.dlb-cards, .dlb-list { display: grid; gap: 4px; }
.dlb-slot { position: relative; min-width: 0; }
.dlb-empty { padding: 8px 10px; min-height: 52px; display: grid; place-items: center; text-align: center; font-size: 12px; line-height: 16px; color: var(--dlb-t3); }

.dlb-card {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  padding: 8px 10px 8px 6px;
  border-radius: 8px;
  background: var(--dlb-surface);
  box-shadow: var(--dlb-raise);
  color: var(--dlb-t2);
  text-align: start;
  cursor: grab;
  touch-action: none;
  transition: opacity 160ms ease, box-shadow 160ms ease;
}
.dlb-card[data-marked] { background: var(--dlb-wash); box-shadow: inset 0 0 0 0.5px var(--dlb-ring), var(--dlb-raise); }
.dlb-card[data-ghosted], .dlb-chip[data-ghosted] { opacity: 0.35; }
.dlb-card:focus-visible, .dlb-chip:focus-visible { outline: 2px solid var(--dlb-accent); outline-offset: 1px; }
.dlb-grip { display: flex; align-items: center; height: 20px; flex: none; color: var(--dlb-t4); }
.dlb-card-text { display: grid; gap: 2px; min-width: 0; }
.dlb-card-title { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-weight: 500; color: var(--dlb-t1); }
.dlb-card-meta { display: flex; align-items: center; gap: 6px; font-size: 12px; line-height: 16px; color: var(--dlb-t3); font-variant-numeric: tabular-nums; }
.dlb-tools { display: flex; align-items: center; gap: 4px; flex: none; }
/* Single-colour brand marks follow the text */
.dlb-tools > [class*='i-simple-icons:']:not([style*='color']) { color: var(--dlb-strong); }

.dlb-agents { min-width: 0; padding: 14px 12px 12px; }
.dlb-head-agents { justify-content: space-between; margin: 0 4px 8px; }
.dlb-agent {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr) auto;
  gap: 6px 10px;
  padding: 8px;
  border-radius: 8px;
  transition: background-color 180ms ease, box-shadow 180ms ease;
}
.dlb-agent[data-lit] { background: var(--dlb-wash); }
.dlb-avatar {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 7px;
  background: var(--dlb-surface);
  box-shadow: var(--dlb-raise);
  color: var(--dlb-t2);
}
.dlb-avatar > [class*='i-simple-icons:']:not([style*='color']) { color: var(--dlb-strong); }
.dlb-initial { font-size: 10px; font-weight: 500; }
.dlb-who { display: grid; min-width: 0; }
.dlb-name-row { display: flex; align-items: center; gap: 6px; min-width: 0; }
.dlb-name { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-weight: 500; color: var(--dlb-t1); }
.dlb-model { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 12px; line-height: 16px; color: var(--dlb-t3); }
.dlb-rate { margin-left: 6px; color: var(--dlb-t4); font-variant-numeric: tabular-nums; }
.dlb-num {
  display: inline-grid;
  place-items: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 4px;
  background: var(--dlb-badge-bg);
  font: 500 10px/1 inherit;
  color: var(--dlb-t2);
}
.dlb-status { display: flex; align-items: center; gap: 8px; height: 20px; }
.dlb-badge {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 5px;
  background: var(--dlb-badge-bg);
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  white-space: nowrap;
  color: var(--dlb-t2);
  font-variant-numeric: tabular-nums;
}
.dlb-badge-free { background: var(--dlb-green-bg); color: var(--dlb-green); }
.dlb-badge-new { background: var(--dlb-surface); box-shadow: var(--dlb-raise); color: var(--dlb-blue); }
.dlb-cost { font-size: 11px; line-height: 16px; font-weight: 500; color: var(--dlb-blue); font-variant-numeric: tabular-nums; }
.dlb-in { animation: dlb-in 260ms cubic-bezier(0.32, 0.72, 0.24, 1); }

.dlb-queue { grid-column: 2 / -1; display: flex; flex-wrap: wrap; gap: 4px; min-width: 0; }
.dlb-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  height: 24px;
  padding: 0 8px 0 6px;
  border-radius: 6px;
  background: var(--dlb-surface);
  box-shadow: var(--dlb-raise);
  color: var(--dlb-t2);
  font-size: 12px;
  line-height: 16px;
  white-space: nowrap;
  cursor: grab;
  touch-action: none;
}
.dlb-chip[data-running] { font-weight: 500; background: var(--dlb-run-bg); color: var(--dlb-blue); box-shadow: none; }
.dlb-chip[data-marked] { box-shadow: inset 0 0 0 0.5px var(--dlb-ring), var(--dlb-raise); }
.dlb-chip[data-running][data-marked] { box-shadow: inset 0 0 0 0.5px var(--dlb-ring); }
.dlb-spin {
  flex: none;
  width: 10px;
  height: 10px;
  margin: 1px;
  border-radius: 50%;
  background: conic-gradient(currentColor 0 28%, color-mix(in srgb, currentColor 28%, transparent) 0);
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 1.8px), #000 calc(100% - 1.6px));
  mask: radial-gradient(farthest-side, transparent calc(100% - 1.8px), #000 calc(100% - 1.6px));
  animation: dlb-spin 900ms linear infinite;
}

@container (max-width: 560px) {
  .dlb-body { grid-template-columns: minmax(0, 1fr); }
  .dlb-pile { margin: 12px 12px 0; }
  .dlb-sub { visibility: hidden; }
}

.dlb-ghost {
  position: fixed;
  z-index: 60;
  max-width: none;
  margin: 0;
  pointer-events: none;
  background: none;
  box-shadow: none;
}
.dlb-ghost > [data-lifted] {
  width: 100%;
  height: 100%;
  cursor: grabbing;
  transform: rotate(-2.5deg) scale(1.03);
  box-shadow: var(--dlb-raise), 0 12px 28px -8px rgb(0 0 0 / 0.25);
  animation: dlb-lift 160ms cubic-bezier(0.32, 0.72, 0.24, 1);
}

@keyframes dlb-spin { to { transform: rotate(360deg); } }
@keyframes dlb-in { from { opacity: 0; transform: translateY(2px); } }
@keyframes dlb-lift { from { transform: none; } }
@media (prefers-reduced-motion: reduce) {
  .dlb-spin { animation-duration: 3s; }
  .dlb-in, .dlb-ghost > [data-lifted] { animation: none; }
  .dlb-auto-label, .dlb-switch, .dlb-knob, .dlb-agent, .dlb-card { transition: none; }
}
</style>

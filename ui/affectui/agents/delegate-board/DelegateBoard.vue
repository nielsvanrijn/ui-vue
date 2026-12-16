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
  avatar?: DelegateIcon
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
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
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
}

const props = withDefaults(defineProps<DelegateBoardProps>(), {
  mode: undefined,
  defaultMode: 'manual',
  suggestion: null,
  now: undefined,
  formatCost: dollars,
  title: 'Delegate',
})
const emit = defineEmits<{ 'update:mode': [mode: DelegateMode] }>()
defineSlots<{ avatar?: (p: { agent: DelegateAgent }) => unknown }>()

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

// Tasks – a local copy, re-synced from the prop and animated on every change
const list = ref<DelegateTask[]>(props.tasks.map(t => ({ ...t })))

function rects() {
  const m = new Map<string, DOMRect>()
  root.value?.querySelectorAll<HTMLElement>('[data-dlb-task]').forEach((el) => {
    m.set(el.dataset.dlbTask!, el.getBoundingClientRect())
  })
  return m
}
function glide(before: Map<string, DOMRect>) {
  if (reduced.value) return
  nextTick(() => {
    root.value?.querySelectorAll<HTMLElement>('[data-dlb-task]').forEach((el) => {
      const a = before.get(el.dataset.dlbTask!)
      if (!a) return
      const b = el.getBoundingClientRect()
      const dx = a.left - b.left
      const dy = a.top - b.top
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(a.width - b.width) < 1) return
      el.animate(
        [{ transform: `translate(${dx}px, ${dy}px) scale(${a.width / b.width}, ${a.height / b.height})`, transformOrigin: 'top left' }, { transform: 'none', transformOrigin: 'top left' }],
        { duration: 440, easing: EASE },
      )
    })
  })
}
let pendingFrom: DOMRect | null = null
let pendingId: string | null = null
function withGlide(mutate: () => void) {
  const before = rects()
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
  }, 1000)
}
watch([mode, () => unassigned.value.length], autoStep)

// Dragging – pointer events, so touch works too
interface Drag { id: string, x: number, y: number, ox: number, oy: number, w: number, h: number, chip: boolean }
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
    press.el.setPointerCapture?.(press.pointer)
    drag.value = { id: press.id, x: e.clientX, y: e.clientY, ox: press.x - r.left, oy: press.y - r.top, w: r.width, h: r.height, chip: press.el.dataset.chip != null }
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
  const from = ghost.value?.getBoundingClientRect() ?? null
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

const help = 'Press Enter to pick up, the arrow keys to choose an agent and Enter to hand it off, or a number to hand it to that agent.'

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

const isIcon = (i: DelegateIcon): i is string => typeof i === 'string'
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
  <section
    ref="root"
    class="dlb @container w-full min-w-0 rounded-[14px] bg-default text-[13px] text-default ring ring-default"
    :aria-labelledby="`${uid}-t`"
  >
    <header class="flex h-14 items-center gap-2.5 border-b border-default ps-5 pe-4">
      <UIcon name="i-lucide-sparkle" class="dlb-spark size-3.5 shrink-0" />
      <h3 :id="`${uid}-t`" class="m-0 shrink-0 text-[13px] leading-5 font-medium text-highlighted">
        {{ title }}
      </h3>
      <p class="dlb-sub m-0 ms-0.5 min-w-0 truncate text-[12px] leading-4 text-muted">
        {{ mode === 'auto' ? 'New tasks go to whoever is free first' : 'Drag a task onto an agent' }}
      </p>
      <label class="ms-auto flex shrink-0 cursor-pointer items-center gap-2.5 text-[12px] font-medium text-muted select-none">
        <span :id="`${uid}-auto`">Auto</span>
        <button
          type="button"
          role="switch"
          class="dlb-switch"
          :aria-checked="mode === 'auto'"
          :aria-labelledby="`${uid}-auto`"
          @click="setMode(mode === 'auto' ? 'manual' : 'auto')"
        >
          <span class="dlb-knob" />
        </button>
      </label>
    </header>

    <div class="dlb-body grid gap-3 p-[13px]">
      <!-- Unassigned -->
      <section
        class="dlb-pile flex min-h-0 flex-col rounded-xl bg-elevated p-1.5"
        data-dlb-drop="pile"
        :data-over="over === 'pile' || undefined"
        :aria-labelledby="`${uid}-u`"
      >
        <h4 class="m-0 flex items-center gap-2 px-1.5 pt-0.5 pb-2 text-[12px] leading-4 font-normal text-muted">
          <span :id="`${uid}-u`">Unassigned</span>
          <span class="grid h-[17px] min-w-[17px] place-items-center rounded-[5px] bg-default px-1 text-[10px] font-medium text-toned tabular-nums ring ring-default">{{ unassigned.length }}</span>
        </h4>
        <ul class="m-0 grid list-none gap-1 p-0">
          <li v-for="t in unassigned" :key="t.id">
            <button
              type="button"
              class="dlb-card"
              :data-dlb-task="t.id"
              :data-marked="marked === t.id || undefined"
              :data-ghosted="drag?.id === t.id || undefined"
              :aria-describedby="`${uid}-help`"
              :aria-pressed="picked === t.id"
              @pointerdown="onDown($event, t.id)"
              @keydown="onTaskKey($event, t.id)"
              @focus="onTaskFocus($event, t.id)"
              @blur="focusedTask = null; picked === t.id && (picked = null)"
            >
              <UIcon name="i-lucide-grip-vertical" class="dlb-grip size-3 shrink-0 text-dimmed" />
              <span class="grid min-w-0 gap-px">
                <span class="truncate text-[13px] leading-5 font-medium text-highlighted">{{ t.title }}</span>
                <span class="flex h-5 items-center gap-1.5 text-[12px] text-muted">
                  <span v-if="t.tools?.length" class="flex items-center gap-1">
                    <template v-for="(ic, k) in t.tools" :key="k">
                      <UIcon v-if="toolIcon(ic)" :name="toolIcon(ic)!.icon" class="size-3.5" :style="{ color: toolIcon(ic)!.color }" />
                      <component :is="(ic as Component)" v-else class="size-3.5" />
                    </template>
                  </span>
                  ~{{ t.estimate }} min
                </span>
              </span>
            </button>
          </li>
        </ul>
        <p v-if="!unassigned.length" class="m-0 px-2 pt-2 text-center text-muted">
          Everything is handed out
        </p>
      </section>

      <!-- Agents -->
      <section class="min-w-0" :aria-labelledby="`${uid}-a`">
        <h4 class="m-0 flex items-center justify-between ps-[5px] pe-1 pt-[1px] text-[12px] leading-4 font-normal text-muted">
          <span :id="`${uid}-a`">Agents</span>
          <span v-if="agents.some(a => a.rate != null)" class="tabular-nums">{{ formatCost(inQueues) }} in queues</span>
        </h4>
        <ul class="m-0 mt-[6px] grid list-none gap-[5px] p-0">
          <li
            v-for="(a, k) in agents"
            :key="a.id"
            class="dlb-agent"
            :data-dlb-drop="a.id"
            :data-lit="lit?.agentId === a.id || undefined"
          >
            <span class="dlb-avatar">
              <slot name="avatar" :agent="a">
                <UIcon v-if="a.avatar && isIcon(a.avatar)" :name="a.avatar" class="size-4" />
                <component :is="a.avatar" v-else-if="a.avatar" class="size-4" />
                <span v-else class="text-xs font-medium text-highlighted">{{ a.name.slice(0, 1) }}</span>
              </slot>
            </span>
            <div class="min-w-0">
              <div class="flex items-start gap-2">
                <div class="min-w-0 flex-1">
                  <p class="m-0 flex items-center gap-1.5 truncate text-[13px] leading-5 font-medium text-highlighted">
                    {{ a.name }}
                    <kbd v-if="focusedTask && k < 9" class="dlb-num">{{ k + 1 }}</kbd>
                  </p>
                  <p class="m-0 truncate text-[12px] leading-4 text-muted">
                    {{ a.model }}<span v-if="a.rate != null" class="ms-2 text-dimmed">{{ formatCost(a.rate) }}/min</span>
                  </p>
                </div>
                <template v-if="lit?.agentId === a.id && preview(a, lit.taskId)">
                  <span v-if="preview(a, lit.taskId)!.cost != null" class="dlb-cost">+{{ formatCost(preview(a, lit.taskId)!.cost!) }}</span>
                  <span class="dlb-badge dlb-badge-new">+{{ preview(a, lit.taskId)!.delta }}m<template v-if="clock != null"> until {{ preview(a, lit.taskId)!.at }}</template></span>
                </template>
                <span v-else-if="!load.get(a.id)" class="dlb-badge dlb-badge-free">Free</span>
                <span v-else class="dlb-badge">Busy<template v-if="clock != null"> until {{ until(load.get(a.id)!) }}</template></span>
              </div>
              <ul v-if="queues.get(a.id)?.length" class="m-0 mt-[7px] flex list-none flex-wrap gap-1.5 p-0" :aria-label="`${a.name}'s queue`">
                <li v-for="(t, i) in queues.get(a.id)!.slice(0, 3)" :key="t.id" class="min-w-0">
                  <button
                    type="button"
                    class="dlb-chip"
                    data-chip
                    :data-dlb-task="t.id"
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
                    <span v-else-if="t.tools?.length" class="flex items-center gap-1">
                      <template v-for="(ic, j) in t.tools" :key="j">
                        <UIcon v-if="toolIcon(ic)" :name="toolIcon(ic)!.icon" class="size-3.5" :style="{ color: toolIcon(ic)!.color }" />
                        <component :is="(ic as Component)" v-else class="size-3.5" />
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
            </div>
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
        :style="{ left: `${drag.x - drag.ox}px`, top: `${drag.y - drag.oy}px`, width: `${drag.w}px`, height: `${drag.h}px` }"
        aria-hidden="true"
      >
        <span v-if="drag.chip" class="dlb-chip" data-lifted>
          <span class="truncate">{{ ghostTask.title }}</span>
        </span>
        <span v-else class="dlb-card" data-lifted>
          <UIcon name="i-lucide-grip-vertical" class="dlb-grip size-3 shrink-0 text-dimmed" />
          <span class="grid min-w-0 gap-1">
            <span class="truncate text-highlighted">{{ ghostTask.title }}</span>
            <span class="flex items-center gap-1.5 text-muted">
              <span v-if="ghostTask.tools?.length" class="flex items-center gap-1">
                <template v-for="(ic, k) in ghostTask.tools" :key="k">
                  <UIcon v-if="toolIcon(ic)" :name="toolIcon(ic)!.icon" class="size-3.5" :style="{ color: toolIcon(ic)!.color }" />
                  <component :is="(ic as Component)" v-else class="size-3.5" />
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
  --dlb-blue: #0d74ce;
  --dlb-blue-soft: #e6f4fe;
  --dlb-wash: #f4faff;
  --dlb-pick: #ebf1f6;
  --dlb-pick-ring: #a6c6f0;
  --dlb-green: #1e8255;
  --dlb-green-soft: #e6f6eb;
  --dlb-spark: #3c85e9;
}
.dark .dlb {
  --dlb-blue: #70b8ff;
  --dlb-blue-soft: #163152;
  --dlb-wash: #202831;
  --dlb-pick: #272f38;
  --dlb-pick-ring: #355b7c;
  --dlb-green: #3fdc91;
  --dlb-green-soft: #1d372d;
  --dlb-spark: #4fb0fe;
}
.dlb-spark { color: var(--dlb-spark); }
.dlb-body { grid-template-columns: minmax(0, 235fr) minmax(0, 483fr); }
@container (max-width: 560px) {
  .dlb-body { grid-template-columns: minmax(0, 1fr); }
  .dlb-sub { display: none; }
}

.dlb-switch {
  position: relative;
  width: 28px;
  height: 16px;
  border-radius: 999px;
  background: var(--ui-bg-accented);
  transition: background-color 180ms ease;
  cursor: pointer;
}
.dlb-switch[aria-checked='true'] { background: var(--ui-primary); }
.dlb-knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 12px;
  height: 12px;
  border-radius: 999px;
  background: #fff;
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
.dlb-switch[aria-checked='true'] .dlb-knob { transform: translateX(12px); }
.dlb-switch:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }

.dlb-pile { transition: box-shadow 160ms ease; }
.dlb-pile[data-over] { box-shadow: inset 0 0 0 1.5px var(--dlb-pick-ring); }

.dlb-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  padding: 8px 12px 8px 11px;
  border-radius: 10px;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border), 0 1px 2px rgb(0 0 0 / 0.04);
  text-align: start;
  cursor: grab;
  touch-action: none;
  transition: background-color 160ms ease, box-shadow 160ms ease, opacity 160ms ease;
}
.dlb-card .dlb-grip { margin-top: 4px; }
.dlb-card[data-marked] { background: var(--dlb-pick); box-shadow: 0 0 0 1px var(--dlb-pick-ring); }
.dlb-card[data-ghosted], .dlb-chip[data-ghosted] { opacity: 0.35; }
.dlb-card:focus-visible, .dlb-chip:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }

.dlb-agent {
  display: grid;
  grid-template-columns: 30px minmax(0, 1fr);
  gap: 10px;
  padding: 8.5px 8.5px 7.5px 9px;
  border-radius: 12px;
  transition: background-color 180ms ease;
}
.dlb-agent[data-lit] { background: var(--dlb-wash); }
.dlb-avatar {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border), 0 1px 2px rgb(0 0 0 / 0.05);
}
.dlb-num {
  display: inline-grid;
  place-items: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 4px;
  font-weight: 500;
  font-size: 11px;
  line-height: 1;
  font-family: inherit;
  color: var(--ui-text-muted);
  box-shadow: 0 0 0 1px var(--ui-border);
}
.dlb-badge {
  flex: none;
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 500;
  background: var(--ui-bg-elevated);
  color: var(--ui-text-toned);
  font-variant-numeric: tabular-nums;
}
.dlb-badge-free { background: var(--dlb-green-soft); color: var(--dlb-green); }
.dlb-badge-new { background: var(--ui-bg); color: var(--dlb-blue); box-shadow: 0 0 0 1px var(--ui-border); }
.dlb-cost { flex: none; font-size: 11px; font-weight: 500; line-height: 20px; color: var(--dlb-blue); font-variant-numeric: tabular-nums; margin-right: 2px; }

.dlb-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  height: 25px;
  padding: 0 8px 0 7px;
  border-radius: 6px;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border);
  color: var(--ui-text);
  font-size: 12px;
  cursor: grab;
  touch-action: none;
  transition: opacity 160ms ease;
}
.dlb-chip[data-running] { font-weight: 500; background: var(--dlb-blue-soft); color: var(--dlb-blue); box-shadow: none; }
.dlb-chip[data-marked] { box-shadow: 0 0 0 1px var(--dlb-pick-ring); }
.dlb-spin {
  flex: none;
  width: 11px;
  height: 11px;
  border-radius: 999px;
  border: 1.5px solid color-mix(in srgb, currentColor 25%, transparent);
  border-top-color: currentColor;
  border-right-color: currentColor;
  animation: dlb-spin 1.1s linear infinite;
}

.dlb-ghost {
  position: fixed;
  z-index: 60;
  pointer-events: none;
  font-size: 13px;
  color: var(--ui-text);
}
.dlb-ghost > [data-lifted] {
  width: 100%;
  height: 100%;
  cursor: grabbing;
  transform: rotate(-2.5deg) scale(1.03);
  box-shadow: 0 0 0 1px var(--ui-border), 0 12px 28px -8px rgb(0 0 0 / 0.22);
  animation: dlb-lift 160ms cubic-bezier(0.22, 1, 0.36, 1);
}

@keyframes dlb-spin { to { transform: rotate(360deg); } }
@keyframes dlb-lift { from { transform: none; } }
@media (prefers-reduced-motion: reduce) {
  .dlb-spin { animation-duration: 3s; }
  .dlb-ghost > [data-lifted] { animation: none; }
  .dlb-switch, .dlb-knob, .dlb-agent, .dlb-card { transition: none; }
}
</style>

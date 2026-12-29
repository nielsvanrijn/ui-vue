<script lang="ts">
const ROW = 30
const LANE = 12
/** How long an activity line stays before the next one takes its turn */
const TURN = 1600
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import AgentLogo from './AgentLogo.vue'
import CardFacts from './CardFacts.vue'
import FoldCard from './FoldCard.vue'
import { clamp01, formatRuntime, iconOf, percent, PRIORITY, type CardMenuItem, type CardPriority } from './fold-card'
import { STATUS, type TaskAgent, type TaskStatus, type TaskSubtask } from './task-card'

export interface AgentTaskCardProps {
  title: string
  subtasks: TaskSubtask[]
  agents?: TaskAgent[]
  /** Iconify name for the task's glyph – a filled hexagon by default */
  icon?: string
  /** CSS colour of the glyph – blue by default */
  color?: string
  priority?: CardPriority
  /** Seconds the agents have worked on it */
  runtime?: number
  /** Shown when there is no runtime */
  status?: TaskStatus
  /** Without it there is no ⋯ button */
  menu?: CardMenuItem[]
  open?: boolean
  defaultOpen?: boolean
}

const props = withDefaults(defineProps<AgentTaskCardProps>(), {
  agents: () => [],
  priority: 'medium',
  status: 'todo',
  open: undefined,
  defaultOpen: false,
})
const emit = defineEmits<{ 'update:open': [open: boolean], 'openChange': [open: boolean] }>()
defineSlots<{
  /** Replaces the task's glyph */
  icon?: () => unknown
}>()

const uid = useId()

const agentOf = (t: TaskSubtask) => props.agents.find(a => a.id === t.agent)
const doneCount = computed(() => props.subtasks.filter(t => t.done).length)
const current = computed(() => props.subtasks.find(t => t.working && !t.done))
const progress = computed(() => {
  if (!props.subtasks.length) return props.status === 'done' ? 1 : 0
  return props.subtasks.reduce((sum, t) => sum + (t.done ? 1 : t.working ? clamp01(t.progress ?? 0) : 0), 0) / props.subtasks.length
})
const done = computed(() => `${percent(progress.value)}% done`)
const runtimeText = computed(() => (props.runtime == null ? STATUS[props.status] : formatRuntime(props.runtime)))

const foldedLabel = computed(() => [
  `${props.title}. ${done.value}`,
  `${PRIORITY[props.priority].label} priority`,
  props.runtime == null ? STATUS[props.status].toLowerCase() : `running for ${runtimeText.value}`,
  ...props.agents.map(a => a.name),
].join(', ').concat('. Show details'))

const tries = (t: TaskSubtask) => (t.retry || t.retries ? Math.max(1, t.retries ?? 1) : 0)
function spoken(t: TaskSubtask) {
  const n = tries(t)
  return [
    `${t.label} – ${t.done ? 'done' : t.working ? 'in progress' : 'not started'}`,
    agentOf(t)?.name,
    n && `retried ${n === 1 ? 'once' : `${n} times`}${t.retry ? `: ${t.retry}` : ''}`,
  ].filter(Boolean).join(', ')
}

/* ---------- Activity lines ---------- */

const turn = ref(0)
let timer: ReturnType<typeof setInterval> | undefined
const activityKey = computed(() => {
  const t = current.value
  return t ? [t.id, ...(t.activity ?? []).map(a => (typeof a === 'string' ? a : a.text))].join('\n') : ''
})
function restart() {
  clearInterval(timer)
  turn.value = 0
  if ((current.value?.activity?.length ?? 0) > 1) timer = setInterval(() => turn.value++, TURN)
}
const settled = ref(false)
onMounted(() => {
  restart()
  watch(activityKey, restart)
  settled.value = true
})
onBeforeUnmount(() => clearInterval(timer))

function activityOf(t: TaskSubtask) {
  const a = t.activity?.length ? t.activity[turn.value % t.activity.length]! : t.label
  return typeof a === 'string' ? { text: a, icon: undefined } : { text: a.text, icon: a.icon ? iconOf(a.icon) : undefined }
}

/* ---------- Line ---------- */

const lanes = computed(() => {
  let lane = 0
  return props.subtasks.map((t) => {
    const at = lane
    if (tries(t)) lane++
    return at
  })
})
const extra = computed(() => Math.max(0, Math.max(0, ...lanes.value) - 1) * LANE)
const xOf = (lane: number) => 6 + lane * LANE
const yOf = (i: number) => ROW / 2 + i * ROW

const lines = computed(() => {
  const out: { key: string, d: string, kind: 'run' | 'branch' }[] = []
  const last = props.subtasks.length - 1
  let start = 0
  lanes.value.forEach((lane, i) => {
    if (i < last && lanes.value[i + 1] === lane) return
    // A lane after the first one starts with the curve that leaves the retried subtask above it
    const x = xOf(lane)
    const y = yOf(start)
    const head = lane ? `M${x - LANE} ${y - ROW}C${x - LANE} ${y - 18} ${x} ${y - 14} ${x} ${y}` : `M${x} ${y}`
    if (lane || i > start) out.push({ key: `${lane}-${start}-${i}`, d: `${head}V${yOf(i)}`, kind: lane ? 'branch' : 'run' })
    start = i + 1
  })
  return out
})
const stubs = computed(() => lanes.value.flatMap((lane, i) => (lanes.value[i + 1] ?? lane) > lane ? [{ key: `${lane}-${i}`, x: xOf(lane), y: yOf(i) }] : []))
const stateOf = (t: TaskSubtask) => (t.done ? 'done' : t.working ? 'working' : 'todo')
const dots = computed(() => {
  let fork = props.subtasks.length
  return props.subtasks.map((t, i) => {
    if (i && lanes.value[i]! > lanes.value[i - 1]!) fork = i
    return { key: `${t.id}-${lanes.value[i]}`, x: xOf(lanes.value[i]!), y: yOf(i), state: stateOf(t), delay: Math.max(0, i - fork) * 90 }
  })
})
</script>

<template>
  <FoldCard
    :title="title"
    :icon="icon"
    :color="color"
    :progress="progress"
    :progress-label="`${done}, ${doneCount} of ${subtasks.length} subtasks`"
    :working="!!current"
    :folded-label="foldedLabel"
    :open-label="`${title}. Hide details`"
    :menu="menu"
    :open="open"
    :default-open="defaultOpen"
    @update:open="emit('update:open', $event)"
    @open-change="emit('openChange', $event)"
  >
    <template v-if="$slots.icon" #icon>
      <slot name="icon" />
    </template>

    <template #folded>
      <span class="atk-short">
        <span data-fly="priority"><CardFacts kind="priority" :priority="priority" /></span>
        <span data-fly="priority-text" class="atk-cut">{{ PRIORITY[priority].label }}</span>
      </span>
      <span class="atk-short">
        <span v-if="runtime != null" data-fly="clock"><CardFacts kind="runtime" /></span>
        <span data-fly="runtime" class="atk-cut tabular-nums"><bdi>{{ runtimeText }}</bdi></span>
      </span>
      <span class="fdc-rings atk-rings">
        <span v-for="a in agents.slice(0, 3)" :key="a.id" class="fdc-disc" :data-fly="`agent-${a.id}`">
          <AgentLogo :agent="a" />
        </span>
        <span v-if="agents.length > 3" class="atk-more" data-in><bdi dir="ltr">+{{ agents.length - 3 }}</bdi></span>
      </span>
    </template>

    <div v-if="subtasks.length" class="atk-tasks" data-in :style="{ '--atk-extra': `${extra}px` }">
      <svg class="atk-line" :width="26 + extra" :height="subtasks.length * ROW" aria-hidden="true">
        <defs>
          <linearGradient v-for="s in stubs" :id="`${uid}-${s.key}`" :key="s.key" gradientUnits="userSpaceOnUse" x1="0" x2="0" :y1="s.y" :y2="s.y + 25">
            <stop offset="0.2" class="atk-stop" />
            <stop offset="1" class="atk-stop" stop-opacity="0" />
          </linearGradient>
        </defs>
        <TransitionGroup tag="g" name="atk-line">
          <path v-for="l in lines" :key="l.key" class="atk-path" :data-draw="!settled || l.kind === 'branch' || undefined" :data-branch="l.kind === 'branch' || undefined" pathLength="1" :d="l.d" />
          <path v-for="s in stubs" :key="`stub-${s.key}`" class="atk-stub" :d="`M${s.x} ${s.y}V${s.y + 25}`" :stroke="`url(#${uid}-${s.key})`" />
        </TransitionGroup>
        <TransitionGroup tag="g" name="atk-dot">
          <g v-for="d in dots" :key="d.key" :style="{ '--atk-delay': `${d.delay}ms` }">
            <g :key="d.state" class="atk-pop" :data-state="d.state">
              <template v-if="d.state === 'working'">
                <circle class="atk-back" :cx="d.x" :cy="d.y" r="6.6" />
                <circle class="atk-ring" :cx="d.x" :cy="d.y" r="6" />
                <circle class="atk-spin" :cx="d.x" :cy="d.y" r="6" pathLength="100" stroke-dasharray="30 70" />
                <circle class="atk-core" :cx="d.x" :cy="d.y" r="2.6" />
              </template>
              <circle v-else-if="d.state === 'done'" class="atk-done" :cx="d.x" :cy="d.y" r="4.1" />
              <circle v-else class="atk-todo" :cx="d.x" :cy="d.y" r="3.5" />
            </g>
          </g>
        </TransitionGroup>
      </svg>
      <ul class="atk-list">
        <li v-for="t in subtasks" :key="t.id" class="atk-row" :data-state="stateOf(t)">
          <span class="fdc-sr">{{ spoken(t) }}</span>
          <span v-if="t.working && !t.done" class="atk-label" aria-hidden="true" :title="t.label">
            <span :key="`${t.id}-${activityOf(t).text}`" class="atk-activity fdc-swap">
              <UIcon v-if="activityOf(t).icon" :name="activityOf(t).icon!.icon" class="atk-activity-icon" :style="{ color: activityOf(t).icon!.color }" />
              <span class="atk-cut fdc-shimmer" dir="auto">{{ activityOf(t).text }}</span>
            </span>
          </span>
          <span v-else class="atk-label atk-cut" dir="auto" aria-hidden="true" :title="t.label">{{ t.label }}</span>
          <span v-if="tries(t)" class="atk-retry fdc-swap" aria-hidden="true" :title="t.retry">
            <svg :key="tries(t)" class="atk-reload" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M13.4 8a5.4 5.4 0 1 1-1.7-3.9M13.3 2.4v2.9h-2.9" />
            </svg>
            <span v-if="tries(t) > 1" :key="`n${tries(t)}`" class="fdc-swap">{{ tries(t) }}</span>
          </span>
          <AgentLogo v-if="agentOf(t)" class="atk-logo" :agent="agentOf(t)!" />
        </li>
      </ul>
    </div>

    <dl class="fdc-facts atk-facts">
      <div>
        <dt data-in>
          Priority
        </dt>
        <dd>
          <span data-fly="priority"><CardFacts kind="priority" :priority="priority" /></span>
          <span data-fly="priority-text">{{ PRIORITY[priority].label }}</span>
        </dd>
      </div>
      <div>
        <dt data-in>
          {{ runtime == null ? 'Status' : 'Runtime' }}
        </dt>
        <dd>
          <span v-if="runtime != null" data-fly="clock"><CardFacts kind="runtime" /></span>
          <span data-fly="runtime"><bdi>{{ runtimeText }}</bdi></span>
        </dd>
      </div>
    </dl>

    <ul v-if="agents.length" class="atk-agents" aria-label="Agents">
      <li v-for="a in agents" :key="a.id" class="atk-agent">
        <i class="atk-chip" data-in aria-hidden="true" />
        <span class="atk-agent-logo" :data-fly="`agent-${a.id}`"><AgentLogo :agent="a" :size="15" /></span>
        <span class="atk-cut" dir="auto" data-in :title="a.name">{{ a.name }}</span>
      </li>
    </ul>
  </FoldCard>
</template>

<style>
.fdc-line .atk-short {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  margin-inline-end: 12px;
}
.atk-cut { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.atk-rings .fdc-disc + .fdc-disc { margin-inline-start: -6px; }
.atk-more { margin-inline-start: 4px; align-self: center; font-size: 12px; color: var(--fdc-dim); }

.atk-tasks { position: relative; padding-bottom: 12px; }
.atk-line {
  position: absolute;
  top: 0;
  inset-inline-start: 22px;
  overflow: visible;
}
.atk-line:dir(rtl) { scale: -1 1; }
.atk-path, .atk-stub { fill: none; stroke-width: 1.5; stroke-linecap: round; }
.atk-path { stroke: var(--fdc-line); }
.atk-path[data-draw] {
  stroke-dasharray: 1 1;
  animation: atk-draw 0.64s 0.12s cubic-bezier(0.45, 0, 0.25, 1) backwards;
}
.atk-path[data-branch] { animation-delay: 0.38s; }
.atk-stub { animation: atk-fade 0.4s 0.3s backwards; }
.atk-stop { stop-color: var(--fdc-line); }
.atk-back { fill: var(--fdc-card); }
.atk-todo { fill: var(--fdc-card); stroke: var(--fdc-line); stroke-width: 1.5; }
.atk-done { fill: var(--fdc-line); stroke: var(--fdc-card); stroke-width: 2; }
.atk-ring, .atk-spin { fill: none; stroke-width: 1.3; }
.atk-ring { stroke: var(--fdc-strong); opacity: 0.16; }
.dark .atk-ring, [data-theme="dark"] .atk-ring { opacity: 0.32; }
.atk-spin {
  stroke: var(--fdc-strong);
  stroke-linecap: round;
  transform-box: fill-box;
  transform-origin: center;
  animation: atk-spin 0.9s linear infinite;
}
.atk-core { fill: var(--fdc-strong); }
.atk-pop, .atk-dot-enter-active, .atk-dot-leave-active { transform-box: fill-box; transform-origin: center; }
.atk-pop { animation: atk-pop 0.26s cubic-bezier(0.32, 0.72, 0, 1); }
.atk-dot-enter-active { animation: atk-pop 0.3s calc(0.2s + var(--atk-delay)) cubic-bezier(0.32, 0.72, 0, 1) backwards; }
.atk-dot-leave-active { animation: atk-pop 0.22s var(--atk-delay) ease-in reverse both; }
.atk-line-leave-active { transition: opacity 0.32s; }
.atk-line-leave-to { opacity: 0; }

.atk-list { margin: 0; padding: 0; padding-inline: calc(56px + var(--atk-extra)) 22px; list-style: none; }
.atk-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 30px;
  color: var(--fdc-muted);
  transition: color 0.24s;
}
.atk-row[data-state="working"] { color: var(--fdc-fg); }
.atk-row[data-state="todo"] { color: var(--fdc-faint); }
.atk-label { flex: 1; min-width: 0; }
.atk-activity { display: flex; align-items: center; gap: 6px; min-width: 0; }
.atk-activity-icon { flex-shrink: 0; width: 13px; height: 13px; }
.atk-retry { display: flex; flex-shrink: 0; align-items: center; gap: 5px; font-size: 12px; color: var(--fdc-icon); }
.atk-reload { width: 13px; height: 13px; animation: atk-turn 0.6s cubic-bezier(0.32, 0.72, 0, 1); }
.atk-logo { color: var(--fdc-fg); transition: opacity 0.24s; }
.atk-row[data-state="todo"] .atk-logo { opacity: 0.4; }

.atk-facts { --fdc-dt: 88px; padding: 4px 14px 6px; }
.atk-agents {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 10px 14px 14px;
  list-style: none;
}
.atk-agent {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  height: 26px;
  padding-inline: 8px 10px;
}
.atk-chip { position: absolute; inset: 0; border-radius: 999px; background: var(--fdc-chip); }
.atk-agent > span { position: relative; }

@keyframes atk-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes atk-fade { from { opacity: 0; } }
@keyframes atk-pop { from { opacity: 0; scale: 0.4; } to { opacity: 1; scale: 1; } }
@keyframes atk-spin { to { rotate: 360deg; } }
@keyframes atk-turn { from { rotate: -360deg; } }
@media (prefers-reduced-motion: reduce) {
  .atk-path[data-draw], .atk-stub, .atk-spin, .atk-pop, .atk-reload,
  .atk-dot-enter-active, .atk-dot-leave-active { animation: none; }
  .atk-line-leave-active, .atk-row, .atk-logo { transition: none; }
}
</style>

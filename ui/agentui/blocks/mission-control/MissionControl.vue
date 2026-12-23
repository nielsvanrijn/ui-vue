<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import type { FleetResolveAction } from '../../agents/agent-fleet/fleet'
import MissionFleet from './MissionFleet.vue'
import MissionInbox from './MissionInbox.vue'
import MissionSummary from './MissionSummary.vue'
import { FILTERS, flatten, matches, prune, type MissionAgent, type MissionEvent, type MissionFilter, type MissionStatus } from './mission'

export interface MissionControlProps {
  /** The leads and their sub-agents; a waiting agent's ask and a failed agent's error land in the inbox */
  agents: MissionAgent[]
  /** What happened since you looked, each with the id of its agent */
  events: MissionEvent[]
  /** When you last looked (epoch ms) – the curve starts here */
  since: number
  /** The clock for running times and the end of the curve – ticks every second without it */
  now?: number
  /** Controlled filter (v-model:filter) */
  filter?: MissionFilter
  defaultFilter?: MissionFilter
  onApprove?: (agent: MissionAgent) => void
  onReject?: (agent: MissionAgent) => void
  onRetry?: (agent: MissionAgent) => void
  /** Dismiss for a failed agent, from its card in the fleet – it then counts as done */
  onDismiss?: (agent: MissionAgent) => void
  title?: string
}

const props = withDefaults(defineProps<MissionControlProps>(), {
  now: undefined,
  filter: undefined,
  defaultFilter: 'all',
  onApprove: undefined,
  onReject: undefined,
  onRetry: undefined,
  onDismiss: undefined,
  title: 'Mission control',
})
const emit = defineEmits<{ 'update:filter': [filter: MissionFilter] }>()
defineSlots<{ avatar?: (props: { agent: MissionAgent }) => unknown }>()


/* ---------- clock ---------- */
const ticking = ref<number | null>(null)
let tick: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  watch(() => props.now, (now) => {
    clearInterval(tick)
    ticking.value = now ?? Date.now()
    if (now == null) tick = setInterval(() => (ticking.value = Date.now()), 1000)
  }, { immediate: true })
})
onBeforeUnmount(() => clearInterval(tick))
// The curve needs an end before mount too, so the server render has one
const clock = computed(() => ticking.value ?? props.now ?? props.since + 3_600_000)

/* ---------- answers: held until the agent's status changes in the data ---------- */
const held = reactive<Record<string, { from: MissionStatus, to: MissionStatus }>>({})
function apply(list: MissionAgent[]): MissionAgent[] {
  return list.map((a) => {
    const h = held[a.id]
    const status = h && h.from === a.status ? h.to : a.status
    return { ...a, status, children: a.children ? apply(a.children) : undefined }
  })
}
const agents = computed(() => apply(props.agents))
watch(() => props.agents, () => {
  const now = new Map(flatten(props.agents).map(x => [x.agent.id, x.agent.status]))
  for (const id of Object.keys(held)) if (now.get(id) !== held[id]!.from) delete held[id]
}, { deep: true })

function answer(agent: MissionAgent, action: FleetResolveAction) {
  const original = flatten(props.agents).find(x => x.agent.id === agent.id)?.agent
  if (!original) return
  const to: MissionStatus = action === 'approve' || action === 'retry' ? 'running' : action === 'reject' ? 'stopped' : 'done'
  held[agent.id] = { from: original.status, to }
  if (action === 'approve') props.onApprove?.(original)
  else if (action === 'reject') props.onReject?.(original)
  else if (action === 'retry') props.onRetry?.(original)
  else props.onDismiss?.(original)
}

/* ---------- filter ---------- */
const localFilter = ref<MissionFilter>(props.defaultFilter)
const filter = computed(() => props.filter ?? localFilter.value)
const flat = computed(() => flatten(agents.value))
const counts = computed(() => Object.fromEntries(FILTERS.map(f => [f.id, flat.value.filter(x => matches(x.agent, f.id)).length])) as Record<MissionFilter, number>)

const chips = ref<HTMLButtonElement[]>([])
function pick(f: MissionFilter) {
  if (f === filter.value) return
  rowMin.value = Math.max(rowMin.value, row.value?.offsetHeight ?? 0)
  localFilter.value = f
  emit('update:filter', f)
}
function onChipKey(e: KeyboardEvent, i: number) {
  const n = FILTERS.length
  const to = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % n
    : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + n) % n
      : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
  if (to < 0) return
  e.preventDefault()
  pick(FILTERS[to]!.id)
  chips.value[to]?.focus()
}

const shownAgents = computed(() => prune(agents.value, filter.value))
const matching = computed(() => new Set(flat.value.filter(x => matches(x.agent, filter.value)).map(x => x.agent.id)))
// Once an agent is answered or retried, its ask or failure reads as done on the curve
const events = computed(() => props.events
  .filter(e => matching.value.has(e.agent))
  .map((e) => {
    const s = flat.value.find(x => x.agent.id === e.agent)?.agent.status
    const settled = (e.kind === 'needs' && s !== 'waiting') || (e.kind === 'failed' && s !== 'failed')
    return settled ? { ...e, kind: 'done' as const } : e
  }))
const inbox = computed(() => flatten(shownAgents.value)
  .map(x => x.agent)
  .filter(a => matching.value.has(a.id) && (a.status === 'waiting' || a.status === 'failed')))

/* ---------- the open lead and pointing from the curve ---------- */
const openState = ref<string | null>(props.agents[0]?.id ?? null)
const pointed = ref<string | null>(null)
const leadOf = (id: string) => flatten(shownAgents.value).find(x => x.agent.id === id)?.lead.id ?? null
const open = computed(() => {
  if (pointed.value) return leadOf(pointed.value) ?? openState.value
  if (openState.value && shownAgents.value.some(a => a.id === openState.value)) return openState.value
  return shownAgents.value[0]?.id ?? null
})
function onPoint(e: MissionEvent | null) {
  pointed.value = e && leadOf(e.agent) ? e.agent : null
}

/* ---------- the row keeps its height when a filter empties it ---------- */
const row = ref<HTMLElement>()
const rowMin = ref(0)

// The white fill slides to the picked chip and takes its width; before mount the chip itself is filled
const seg = ref<HTMLElement>()
const fill = ref<{ x: number, w: number } | null>(null)
function placeFill() {
  const el = chips.value[FILTERS.findIndex(f => f.id === filter.value)]
  if (el) fill.value = { x: el.offsetLeft, w: el.offsetWidth }
}
let segRo: ResizeObserver | undefined
onMounted(() => {
  placeFill()
  segRo = new ResizeObserver(placeFill)
  if (seg.value) segRo.observe(seg.value)
  watch([filter, counts], () => nextTick(placeFill))
})
onBeforeUnmount(() => segRo?.disconnect())
watch(filter, f => f === 'all' && (rowMin.value = 0))
</script>

<template>
  <section class="mcc @container flex w-full min-w-0 flex-col gap-4" :aria-label="title">
    <header class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h2 class="m-0 min-w-0 truncate text-[15px] leading-[22px] font-medium text-highlighted">{{ title }}</h2>
      <div ref="seg" class="mcc-seg relative flex rounded-[9px] p-0.5" role="radiogroup" aria-label="Show agents" :data-fill="fill ? '' : undefined">
        <span v-if="fill" class="mcc-fill" aria-hidden="true" :style="{ width: `${fill.w}px`, transform: `translateX(${fill.x}px)` }" />
        <button
          v-for="(f, i) in FILTERS"
          :key="f.id"
          :ref="el => { if (el) chips[i] = el as HTMLButtonElement }"
          type="button"
          role="radio"
          :aria-checked="filter === f.id"
          :aria-label="`${f.label}, ${counts[f.id]}`"
          :tabindex="filter === f.id ? 0 : -1"
          class="mcc-chip relative flex h-7 items-center gap-1.5 rounded-[7px] px-2.5 text-[12.5px] leading-5 font-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-primary"
          :data-on="filter === f.id || undefined"
          @click="pick(f.id)"
          @keydown="onChipKey($event, i)"
        >
          {{ f.label }}<span class="mcc-n tabular-nums" aria-hidden="true">{{ counts[f.id] }}</span>
        </button>
      </div>
    </header>

    <MissionSummary :events="events" :since="since" :now="clock" @point="onPoint" />

    <div ref="row" class="mcc-row grid items-stretch gap-4" :style="rowMin ? { minHeight: `${rowMin}px` } : undefined">
      <div class="mcc-fleet min-w-0 rounded-[10px]">
        <MissionFleet
          :agents="shownAgents"
          :open="open"
          :highlight="pointed"
          :now="ticking ?? now ?? null"
          title="Agents"
          @update:open="openState = $event"
          @resolve="answer"
        >
          <template v-if="$slots.avatar" #avatar="{ agent }"><slot name="avatar" :agent="agent" /></template>
        </MissionFleet>
      </div>
      <MissionInbox
        :agents="inbox"
        :now="ticking ?? now ?? null"
        :highlight="pointed"
        @approve="answer($event, 'approve')"
        @reject="answer($event, 'reject')"
        @retry="answer($event, 'retry')"
      />
    </div>
  </section>
</template>

<style>
.mcc {
  --mcc-seg: rgb(0 0 0 / 0.05);
  --mcc-on: #fff;
  --mcc-on-shadow: 0 1px 2px rgb(0 0 0 / 0.08), 0 0 0 0.5px rgb(0 0 0 / 0.06);
  --mcc-fg: rgb(0 0 0 / 0.88);
  --mcc-text: rgb(0 0 0 / 0.61);
  --mcc-dim: rgb(0 0 0 / 0.45);
  --mcc-card: var(--ui-bg);
  --mcc-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.05);
  color: var(--mcc-fg);
}
.dark .mcc, [data-theme="dark"] .mcc {
  --mcc-seg: rgb(255 255 255 / 0.07);
  --mcc-on: rgb(42 42 46);
  --mcc-on-shadow: none;
  --mcc-fg: rgb(255 255 255 / 0.9);
  --mcc-text: rgb(255 255 255 / 0.62);
  --mcc-dim: rgb(255 255 255 / 0.45);
  --mcc-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --mcc-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.4);
}
.mcc-seg { gap: 2px; background: var(--mcc-seg); }
.mcc-chip { color: var(--mcc-text); transition: color 200ms; }
.mcc-chip:hover, .mcc-chip[data-on] { color: var(--mcc-fg); }
.mcc-seg:not([data-fill]) .mcc-chip[data-on], .mcc-fill { background: var(--mcc-on); box-shadow: var(--mcc-on-shadow); }
.mcc-fill {
  position: absolute;
  top: 2px;
  left: 0;
  height: 28px;
  border-radius: 7px;
  transition: transform 380ms cubic-bezier(0.32, 0.72, 0, 1), width 380ms cubic-bezier(0.32, 0.72, 0, 1);
}
@media (prefers-reduced-motion: reduce) {
  .mcc-fill { transition: none; }
}
.mcc-n { color: var(--mcc-dim); }
.mcc-fleet { background: var(--mcc-card); box-shadow: var(--mcc-shadow); }
.mcc-row { grid-template-columns: minmax(0, 1fr); }
@container (min-width: 640px) {
  .mcc-row { grid-template-columns: minmax(0, 1fr) 323px; }
}
@container (min-width: 1000px) {
  .mcc-row { grid-template-columns: minmax(0, 1fr) 420px; }
}
</style>

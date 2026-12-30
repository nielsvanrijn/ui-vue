<script lang="ts">
/** Width that shows `span` seconds: the open card's lanes at full width */
const SPAN_PX = 312
const LANE = 34
const BAR = 22
/** Top of the first bar, under the scale */
const TOP = 26
/** Where "now" comes to rest, as a part of the lanes' width */
const REST = 0.61
/** Room kept behind the end of the plan */
const TAIL = 34
const SOFT = 60
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useTicker } from '../../../motion'
import PixelMark from '../_shared/PixelMark.vue'
import { rolledPattern } from '../_shared/pixel-patterns'
import CardFacts from '../agent-task-card/CardFacts.vue'
import FoldCard from '../agent-task-card/FoldCard.vue'
import { clamp01, formatRuntime, iconOf, percent, PRIORITY, type CardMenuItem, type CardPriority } from '../agent-task-card/fold-card'
import { clockLabel, PALETTE, softMax, softMin, tickStep, type LaneAgent, type LaneStep } from './swimlane-card'

export interface AgentSwimlaneCardProps {
  title: string
  /** One lane each, top to bottom, the orchestrator first */
  agents: LaneAgent[]
  /** One bar each, in seconds into the run */
  steps: LaneStep[]
  /** Iconify name for the task's glyph – a filled hexagon by default */
  icon?: string
  /** CSS colour of the glyph – blue by default */
  color?: string
  /** How far into the run it is, in seconds */
  time?: number
  /** The card counts on from `time` by itself */
  running?: boolean
  /** 0 to 1 – without it the part of the planned work that is behind "now" */
  progress?: number
  /** How many seconds the lanes show at full width */
  span?: number
  priority?: CardPriority
  /** Without it there is no ⋯ button */
  menu?: CardMenuItem[]
  open?: boolean
  defaultOpen?: boolean
}

const props = withDefaults(defineProps<AgentSwimlaneCardProps>(), {
  time: 0,
  span: 18,
  priority: 'medium',
  progress: undefined,
  open: undefined,
  defaultOpen: false,
})
const emit = defineEmits<{ 'update:open': [open: boolean], 'openChange': [open: boolean] }>()
defineSlots<{
  /** Replaces the task's glyph */
  icon?: () => unknown
}>()

const internal = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? internal.value)
function onOpen(open: boolean) {
  internal.value = open
  emit('update:open', open)
}

/* ---------- Clock ---------- */

const now = ref(props.time)
/** Counts the restarts, so the lanes fade in anew */
const round = ref(0)
let base = props.time
let since = 0
const reduced = ref(false)

/** The progress bar follows the clock without a transition, except for a while after a jump */
const even = ref(false)
const SETTLE = 2000
let jumped = 0
function jump() {
  jumped = performance.now()
  even.value = false
}

function tick() {
  const at = performance.now()
  now.value = base + (at - since) / 1000
  even.value = props.progress == null && at - jumped > SETTLE
}
function sync() {
  jump()
  if (props.time < now.value - 1) round.value++
  base = props.time
  since = performance.now()
  now.value = props.time
}

const card = ref<InstanceType<typeof FoldCard>>()
// The lanes slide slowly; folded, or without motion, a few steps a second are enough
useTicker(() => card.value?.$el, tick, { active: () => props.running, fps: () => (reduced.value ? 2 : isOpen.value ? 30 : 10) })

const area = ref<HTMLElement>()
const width = ref(319)
let sizes: ResizeObserver | undefined
let motion: MediaQueryList | undefined
const onMotion = () => (reduced.value = !!motion?.matches)
onMounted(() => {
  motion = matchMedia('(prefers-reduced-motion: reduce)')
  onMotion()
  motion.addEventListener('change', onMotion)
  sizes = new ResizeObserver(() => {
    if (area.value?.offsetWidth) width.value = area.value.offsetWidth
  })
  watch(area, (el, old) => {
    if (old) sizes?.unobserve(old)
    if (el) sizes?.observe(el)
  }, { immediate: true })
  sync()
  watch(() => [props.time, props.running], sync)
  watch(() => props.steps, jump)
})
onBeforeUnmount(() => {
  sizes?.disconnect()
  motion?.removeEventListener('change', onMotion)
})

/* ---------- Steps ---------- */

const agentById = computed(() => new Map(props.agents.map((a, i) => [a.id, { ...a, lane: i, tone: a.color ?? PALETTE[i % PALETTE.length]! }])))
const placed = computed(() => props.steps.filter(s => agentById.value.has(s.agent)))
const stepById = computed(() => new Map(placed.value.map(s => [s.id, s])))
const endOf = (s: LaneStep) => s.end ?? Math.max(s.start, now.value)
const stateOf = (s: LaneStep) => (now.value < s.start ? 'planned' : s.end != null && now.value >= s.end ? 'done' : 'working')
const planEnd = computed(() => Math.max(0, ...placed.value.map(endOf)))

const working = computed(() => placed.value.filter(s => stateOf(s) === 'working' && (props.running || s.end != null)).sort((a, b) => b.start - a.start))
const finished = computed(() => placed.value.filter(s => stateOf(s) === 'done').length)
const links = computed(() => placed.value.flatMap(to => [to.from ?? []].flat().flatMap((id) => {
  const from = stepById.value.get(id)
  return from ? [{ from, to }] : []
})))
const handoffs = computed(() => links.value.filter(l => now.value >= l.to.start).length)

const progress = computed(() => {
  if (props.progress != null) return clamp01(props.progress)
  let all = 0
  let behind = 0
  for (const s of placed.value) {
    const length = endOf(s) - s.start
    all += length
    behind += Math.min(length, Math.max(0, now.value - s.start))
  }
  // In steps of 0.1 px of the bar
  return all ? (behind >= all ? 1 : Math.floor(behind / all * 640) / 640) : 0
})

function laneState(id: string) {
  const own = placed.value.filter(s => s.agent === id)
  const on = working.value.find(s => s.agent === id)
  if (on) return { key: 'working', text: `working on ${on.label}` }
  if (own.length && own.every(s => stateOf(s) === 'done')) return { key: 'done', text: 'done' }
  return own.some(s => stateOf(s) === 'done') ? { key: 'waiting', text: 'waiting' } : { key: 'planned', text: 'not started' }
}

/** Who stands on the folded card's second line */
const lead = computed(() => {
  const on = working.value
  const next = placed.value.filter(s => stateOf(s) === 'planned').sort((a, b) => a.start - b.start)[0]
  const last = [...placed.value].sort((a, b) => endOf(b) - endOf(a))[0]
  const step = on[0] ?? next ?? last
  const agent = step ? agentById.value.get(step.agent) : agentById.value.values().next().value
  return agent && { ...agent, on: on.length > 0, more: new Set(on.map(s => s.agent)).size - 1 }
})

const done = computed(() => `${percent(progress.value)}% done`)
const runtime = computed(() => formatRuntime(now.value))
const foldedLabel = computed(() => [
  `${props.title}. ${done.value}`,
  ...working.value.map(s => `${agentById.value.get(s.agent)!.name} is on it: ${s.label}`),
  `running for ${runtime.value}`,
  `${PRIORITY[props.priority].label} priority`,
].join(', ').concat('. Show the lanes'))

const names = new Intl.ListFormat('en', { type: 'conjunction' })
function spoken(s: LaneStep) {
  const by = links.value.filter(l => l.to === s).map(l => agentById.value.get(l.from.agent)!.name)
  const state = { planned: 'planned', working: 'in progress', done: 'done' }[stateOf(s)]
  return `${agentById.value.get(s.agent)!.name}: ${s.label} – ${state}${by.length ? `, handed over by ${names.format(by)}` : ''}`
}

/* ---------- Lanes ---------- */

const scale = computed(() => SPAN_PX / Math.max(0.001, props.span))
const px = (seconds: number) => seconds * scale.value
const height = computed(() => 20 + props.agents.length * LANE)
const middle = (id: string) => TOP + BAR / 2 + agentById.value.get(id)!.lane * LANE

const scroll = computed(() => {
  const end = Math.max(0, px(planEnd.value) - (width.value - TAIL))
  return Math.max(0, softMin(softMax(px(now.value) - width.value * REST, 0, SOFT), end, SOFT))
})
const ticks = computed(() => {
  const step = tickStep(scale.value)
  const from = Math.max(0, Math.floor(scroll.value / px(step)) - 1)
  const count = Math.ceil(width.value / px(step)) + 3
  return Array.from({ length: count }, (_, i) => (from + i) * step)
})

const bars = computed(() => placed.value.map((s) => {
  const x = px(s.start)
  const w = Math.max(6, px(endOf(s) - s.start) - 1)
  const behind = Math.min(w, Math.max(0, px(now.value - s.start)))
  return {
    step: s,
    icon: s.icon && iconOf(s.icon),
    state: stateOf(s),
    tone: agentById.value.get(s.agent)!.tone,
    // The part of the bar that has left the lanes on the left pushes the label along
    gone: Math.min(w, Math.max(0, scroll.value - x)),
    behind,
    style: { left: `${x}px`, top: `${middle(s.agent) - BAR / 2}px`, width: `${w}px` },
  }
}))

const wires = computed(() => links.value.map(({ from, to }) => {
  const x2 = px(to.start)
  const y1 = middle(from.agent)
  const y2 = middle(to.agent)
  const down = Math.sign(y2 - y1)
  const gap = x2 - px(endOf(from))
  const beside = gap > 1
  // Next to each other the line turns between the bars; an overlap leaves from the bar's edge
  const x1 = beside ? px(endOf(from)) : x2 - 8
  const turn = beside ? x2 - Math.min(8.7, gap / 2) : x1
  const y = beside ? y1 : y1 + (down * BAR) / 2
  const r = Math.min(6, turn - x1 || 6, x2 - turn, Math.abs(y2 - y) / 2)
  const d = !down
    ? `M${x1} ${y1}H${x2}`
    : beside
      ? `M${x1} ${y1}H${turn - r}Q${turn} ${y1} ${turn} ${y1 + down * r}V${y2 - down * r}Q${turn} ${y2} ${turn + r} ${y2}H${x2}`
      : `M${x1} ${y}V${y2 - down * r}Q${x1} ${y2} ${x1 + r} ${y2}H${x2}`
  const t1 = beside ? endOf(from) : to.start - 8 / scale.value
  const part = clamp01((now.value - t1) / Math.max(0.001, to.start - t1))
  return { key: `${from.id}-${to.id}`, d, x: x1, y, part }
}))
</script>

<template>
  <FoldCard
    ref="card"
    class="asw"
    :class="even && 'asw-even'"
    :title="title"
    :icon="icon"
    :color="color"
    :progress="progress"
    :progress-label="done"
    :working="running && progress < 1"
    :folded-label="foldedLabel"
    :open-label="`${title}. Hide the lanes`"
    :menu="menu"
    :open="open"
    :default-open="defaultOpen"
    @update:open="onOpen"
    @open-change="emit('openChange', $event)"
  >
    <template v-if="$slots.icon" #icon>
      <slot name="icon" />
    </template>

    <template #folded>
      <span v-if="lead" class="asw-lead">
        <span class="asw-mark" :data-fly="`mark-${lead.id}`">
          <PixelMark :key="lead.id" :cells="rolledPattern(lead.id)" :color="lead.tone" :size="16" :cell="2.5" :gap="1.25" :twinkle="lead.on" :dim="0.15" />
        </span>
        <span :key="lead.id" class="asw-cut fdc-swap" data-in dir="auto"><span :class="lead.on ? 'fdc-shimmer' : ''">{{ lead.name }}</span></span>
        <span v-if="lead.more > 0" class="asw-more fdc-swap" data-in><bdi dir="ltr">+{{ lead.more }}</bdi></span>
      </span>
      <span class="asw-clock">
        <span data-fly="clock"><CardFacts kind="runtime" /></span>
        <span data-fly="runtime"><bdi>{{ runtime }}</bdi></span>
      </span>
      <span class="fdc-rings asw-rings">
        <span v-for="a in agents.slice(0, 3)" :key="a.id" class="asw-disc">
          <span class="fdc-disc" data-in />
          <span class="asw-mark" :data-fly="a.id === lead?.id ? undefined : `mark-${a.id}`" :data-in="a.id === lead?.id || undefined">
            <PixelMark :cells="rolledPattern(a.id)" :color="agentById.get(a.id)!.tone" :size="16" :cell="2.5" :gap="1.25" />
          </span>
        </span>
        <span v-if="agents.length > 3" class="asw-more" data-in><bdi dir="ltr">+{{ agents.length - 3 }}</bdi></span>
      </span>
    </template>

    <div class="asw-lanes" :style="{ height: `${height}px` }">
      <div class="asw-agents">
        <button
          v-for="a in agents"
          :key="a.id"
          type="button"
          class="asw-agent"
          :aria-label="`${a.name}, ${laneState(a.id).text}`"
          :data-state="laneState(a.id).key"
          :style="{ top: `${middle(a.id) - 13}px` }"
        >
          <span class="asw-mark" :data-fly="`mark-${a.id}`">
            <PixelMark :cells="rolledPattern(a.id)" :color="agentById.get(a.id)!.tone" :size="16" :cell="2.5" :gap="1.25" :twinkle="running && laneState(a.id).key === 'working'" :dim="0.15" />
          </span>
          <span class="asw-tip" aria-hidden="true"><bdi>{{ a.name }}</bdi></span>
        </button>
      </div>

      <div ref="area" class="asw-area" aria-hidden="true" data-in :style="{ '--asw-fade': `${Math.min(24, scroll)}px` }">
        <div :key="round" class="asw-track" dir="ltr" :data-again="round > 0 || undefined" :style="{ transform: `translateX(${-scroll}px)` }">
          <span v-for="t in ticks" :key="t" class="asw-tick" :style="{ left: `${px(t)}px` }">{{ clockLabel(t) }}</span>
          <span v-if="running || now < planEnd" class="asw-now" :style="{ transform: `translateX(${px(now).toFixed(2)}px)` }" />
          <svg class="asw-wires" width="1" :height="height">
            <template v-for="w in wires" :key="w.key">
              <path :d="w.d" />
              <path v-if="w.part > 0" :d="w.d" class="asw-live" pathLength="1" :stroke-dasharray="`${w.part} 1`" />
            </template>
          </svg>
          <div v-for="b in bars" :key="b.step.id" class="asw-bar" :style="{ ...b.style, '--asw-tone': b.tone }">
            <span v-for="layer in (b.behind > 0 ? ['plan', 'fill'] : ['plan'])" :key="layer" :class="`asw-${layer}`" :data-state="b.state" :style="layer === 'fill' ? { width: `${b.behind}px` } : undefined">
              <span class="asw-label" :style="{ width: b.style.width }">
                <i :style="{ flexBasis: `${b.gone}px` }" />
                <span class="asw-name">
                  <UIcon v-if="b.icon" :name="b.icon.icon" class="asw-icon" :style="{ color: b.icon.color }" />
                  <span class="asw-cut" dir="auto">{{ b.step.label }}</span>
                </span>
              </span>
            </span>
          </div>
          <svg class="asw-wires" width="1" :height="height">
            <circle v-for="w in wires" :key="w.key" :cx="w.x" :cy="w.y" r="2.75" :class="w.part > 0 ? 'asw-live' : ''" />
          </svg>
        </div>
      </div>
    </div>
    <ol class="fdc-sr" aria-label="Steps">
      <li v-for="s in placed" :key="s.id">
        {{ spoken(s) }}
      </li>
    </ol>

    <dl class="fdc-facts asw-facts">
      <div data-in>
        <dt>Priority</dt>
        <dd>
          <CardFacts class="asw-fact-icon" kind="priority" :priority="priority" />
          <span class="asw-cut">{{ PRIORITY[priority].label }}</span>
        </dd>
      </div>
      <div data-in>
        <dt>Handoffs</dt>
        <dd>
          <UIcon name="i-lucide-arrow-right-left" class="asw-fact-icon asw-soft" />
          <span>{{ handoffs }}/{{ links.length }}</span>
        </dd>
      </div>
      <div>
        <dt data-in>
          Runtime
        </dt>
        <dd>
          <span data-fly="clock" class="asw-fact-icon"><CardFacts kind="runtime" /></span>
          <span data-fly="runtime" class="asw-cut"><bdi>{{ runtime }}</bdi></span>
        </dd>
      </div>
      <div data-in>
        <dt>Steps</dt>
        <dd>
          <UIcon name="i-lucide-list-checks" class="asw-fact-icon asw-soft" />
          <span>{{ finished }}/{{ placed.length }}</span>
        </dd>
      </div>
    </dl>
  </FoldCard>
</template>

<style>
.asw {
  --fdc-percent: 36px;
  --asw-blue: #0190fe;
  --asw-violet: #8b5cf6;
  --asw-teal: #13b3a0;
  --asw-pink: #dd4a97;
  --asw-amber: #d98a00;
  --asw-green: #22a55b;
  --asw-plan: #f4f4f5;
  --asw-plan-text: #a6a6aa;
  --asw-wire: #dcdce0;
  --asw-grid: rgb(0 0 0 / 0.06);
  --asw-now: #b9defd;
  --asw-fill: 11%;
  --asw-edge: 34%;
  --asw-gleam: rgb(255 255 255 / 0.55);
  --asw-tip-bg: #1d1d20;
  --asw-tip-shadow: 0 4px 12px -4px rgb(0 0 0 / 0.3);
}
.dark .asw, [data-theme="dark"] .asw {
  --asw-blue: #4fb0fe;
  --asw-violet: #a78bfa;
  --asw-teal: #3fd0bd;
  --asw-pink: #f06db5;
  --asw-amber: #f0b040;
  --asw-green: #4cc47b;
  --asw-plan: #1b1b1e;
  --asw-plan-text: #6c6c72;
  --asw-wire: #35353a;
  --asw-grid: rgb(255 255 255 / 0.07);
  --asw-now: #1f4b70;
  --asw-fill: 19%;
  --asw-edge: 38%;
  --asw-gleam: rgb(255 255 255 / 0.16);
  --asw-tip-bg: #323237;
  --asw-tip-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 6px 16px -4px rgb(0 0 0 / 0.7);
}

/* The clock moves the bar by itself, so a transition would never end */
.asw-even .fdc-bar i { transition: none; }

.asw-cut { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.asw-mark { display: grid; flex-shrink: 0; width: 16px; height: 16px; place-items: center; }
.asw-lead { display: flex; align-items: center; gap: 7px; min-width: 0; padding-inline-start: 4px; color: var(--fdc-fg); }
.asw-more { flex-shrink: 0; align-self: center; margin-inline-start: 2px; font-size: 12px; color: var(--fdc-dim); }
.asw-clock {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 5px;
  margin-inline: auto 12px;
  padding-inline-start: 12px;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.asw .asw-rings { margin-inline-start: 0; }
.asw-disc { position: relative; display: grid; width: 24px; height: 24px; place-items: center; }
.asw-disc + .asw-disc { margin-inline-start: -5px; }
.asw-disc > * { grid-area: 1 / 1; }
.asw-disc > .asw-mark { position: relative; }

.asw-lanes { position: relative; }
.asw-agent {
  position: absolute;
  inset-inline-start: 9px;
  z-index: 1;
  display: grid;
  width: 26px;
  height: 26px;
  place-items: center;
  border-radius: 8px;
  transition: background-color 0.16s;
}
.asw-agent:hover { z-index: 2; background: var(--fdc-hover); }
.asw-agent .pxmk { transition: opacity 0.3s; }
.asw-agent[data-state="planned"] .pxmk { opacity: 0.4; }
.asw-agent:focus { outline: none; }
.asw-agent:focus-visible { z-index: 2; outline: 2px solid var(--fdc-strong); outline-offset: -1px; }
.asw-tip {
  position: absolute;
  top: 1px;
  inset-inline-start: 27px;
  height: 24px;
  padding: 0 8px;
  border-radius: 7px;
  background: var(--asw-tip-bg);
  box-shadow: var(--asw-tip-shadow);
  font-size: 12px;
  font-weight: 500;
  line-height: 24px;
  white-space: nowrap;
  color: #fff;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.14s;
}
.asw-agent:hover .asw-tip, .asw-agent:focus-visible .asw-tip { opacity: 1; }

.asw-area {
  position: absolute;
  inset-block: 0;
  inset-inline: 41px 0;
  overflow: hidden;
  mask-image: linear-gradient(90deg, transparent, #000 var(--asw-fade), #000 calc(100% - 30px), transparent);
}
.asw-track { position: absolute; inset: 0; will-change: transform; }
.asw-track[data-again] { animation: asw-again 0.4s cubic-bezier(0.32, 0.72, 0, 1); }
.asw-tick {
  position: absolute;
  inset-block: 0;
  padding: 1px 0 0 5px;
  border-left: 1px solid var(--asw-grid);
  font-size: 10px;
  line-height: 12px;
  letter-spacing: 0;
  font-variant-numeric: tabular-nums;
  color: var(--fdc-icon);
}
.asw-now {
  position: absolute;
  top: 15px;
  bottom: 0;
  left: 0;
  width: 1.5px;
  margin-left: -0.75px;
  border-radius: 1px;
  background: var(--asw-now);
  will-change: transform;
}
.asw-now::before {
  content: '';
  position: absolute;
  top: 0;
  left: -2px;
  width: 5.5px;
  height: 5.5px;
  border-radius: 50%;
  background: var(--fdc-strong);
}
.asw-wires { position: absolute; top: 0; left: 0; overflow: visible; fill: none; stroke: var(--asw-wire); stroke-width: 1.5; }
.asw-wires .asw-live { stroke: var(--fdc-line); }
.asw-wires circle { fill: var(--fdc-card); transition: stroke 0.24s; }

.asw-bar { position: absolute; height: 22px; contain: layout; }
.asw-plan, .asw-fill {
  position: absolute;
  inset-block: 0;
  left: 0;
  overflow: hidden;
  border-radius: 6px;
}
.asw-plan { width: 100%; background: var(--asw-plan); color: var(--asw-plan-text); }
.asw-fill {
  background: color-mix(in srgb, var(--asw-tone) var(--asw-fill), var(--fdc-card));
  color: color-mix(in srgb, var(--asw-tone) 72%, #000); }
.dark .asw-fill, [data-theme="dark"] .asw-fill { color: color-mix(in srgb, var(--asw-tone) 80%, #fff); }
.asw-fill::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 6px;
  box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--asw-tone) var(--asw-edge), var(--fdc-card));
}
.asw-fill[data-state="working"]::after { border-right: 2px solid var(--asw-tone); }
.asw-fill[data-state="working"]::before {
  content: '';
  position: absolute;
  inset-block: 0;
  left: 0;
  width: 48px;
  background: linear-gradient(90deg, transparent, var(--asw-gleam), transparent);
  animation: asw-gleam 2.4s linear infinite;
}
.asw-label {
  position: relative;
  display: flex;
  height: 22px;
  font-size: 12px;
  font-weight: 500;
  line-height: 22px;
}
/* The spacer gives way once the label reaches the bar's end */
.asw-label > i { flex: 0 1 0; }
.asw-name {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  padding: 0 7px;
}
.asw-icon { flex-shrink: 0; width: 12px; height: 12px; color: var(--fdc-fg); }
.asw-plan .asw-icon { opacity: 0.45; }

.asw-facts {
  --fdc-dt: 66px;
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  column-gap: 12px;
  padding: 14px 14px 12px;
}
.asw-fact-icon { flex-shrink: 0; width: 16px; height: 16px; }
.asw-soft { --icon-stroke: 1.9; color: var(--fdc-icon); }
@container (max-width: 319px) {
  .asw-facts .asw-fact-icon { display: none; }
  .asw-facts { --fdc-dt: 62px; }
}

@container (max-width: 229px) {
  .asw-facts { grid-template-columns: minmax(0, 1fr); }
}

@keyframes asw-again { from { opacity: 0; } }
@keyframes asw-gleam {
  from { transform: translateX(-48px); }
  to { transform: translateX(260px); }
}
@media (prefers-reduced-motion: reduce) {
  .asw-track[data-again] { animation: none; }
  .asw-fill[data-state="working"]::before { content: none; }
}
</style>

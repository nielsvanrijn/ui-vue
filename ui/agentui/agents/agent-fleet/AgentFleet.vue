<script lang="ts">
// Fixed card heights, so the tree can be laid out without measuring
const MAIN_H = 96
const MAIN_GAP = 8
const SUB_H = 96
const SUB_GAP = 10
const COL_W = 288
const GAP = 56
const SUB_W = 240
const INDENT = 32
// Links meet a sub-agent at its title row and leave a parent below its avatar
const ROW_Y = 21
const AVATAR_X = 21
const R = 8
const R_NESTED = 5.5
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import GlintText from '../_shared/GlintText.vue'
import FleetBadge from './FleetBadge.vue'
import FleetSubCard from './FleetSubCard.vue'
import { branchCost, descendants, dollars, elapsed, phrase, type FleetAgent, type FleetResolveAction } from './fleet'

export interface AgentFleetProps {
  agents: FleetAgent[]
  /** Id of the main agent whose tree is open – for v-model:open; null folds them all */
  open?: string | null
  /** Uncontrolled start – defaults to the first agent */
  defaultOpen?: string | null
  /** Clock in epoch ms for running times – without it the cards tick every second */
  now?: number
  formatCost?: (amount: number) => string
  title?: string
  /** Listening gives waiting and failed sub-agents an Answer / Resolve button */
  onResolve?: (agent: FleetAgent, action: FleetResolveAction) => void
  /** Listening makes every sub-agent card clickable */
  onSelect?: (agent: FleetAgent) => void
}

const props = withDefaults(defineProps<AgentFleetProps>(), {
  open: undefined,
  defaultOpen: undefined,
  formatCost: dollars,
  title: 'Agents',
})
const emit = defineEmits<{ 'update:open': [id: string | null] }>()
defineSlots<{
  avatar?: (props: { agent: FleetAgent }) => unknown
  tool?: (props: { tool: string }) => unknown
}>()

const openState = ref<string | null>(props.defaultOpen === undefined ? (props.agents[0]?.id ?? null) : props.defaultOpen)
const openId = computed(() => (props.open !== undefined ? props.open : openState.value))
const openAgent = computed(() => props.agents.find(a => a.id === openId.value) ?? null)
const treeId = useId()

function toggle(id: string) {
  const next = openId.value === id ? null : id
  if (props.open === undefined) openState.value = next
  taskFor.value = null
  emit('update:open', next)
}

// Clock – rendered only after mount, so server and client agree
const clock = ref<number | null>(null)
let tick: ReturnType<typeof setInterval> | undefined
const anyRunning = computed(() => props.agents.some(a => a.status === 'running' || descendants(a).some(c => c.status === 'running')))
onMounted(() => {
  watch([() => props.now, anyRunning], ([now, running]) => {
    clearInterval(tick)
    clock.value = now ?? Date.now()
    if (now == null && running) tick = setInterval(() => (clock.value = Date.now()), 1000)
  }, { immediate: true })
})

// Wide enough for column, gap and the deepest tree: the tree opens to the right
const root = ref<HTMLElement>()
const width = ref(1000)
let ro: ResizeObserver | undefined
onMounted(() => {
  if (!root.value || typeof ResizeObserver === 'undefined') return
  ro = new ResizeObserver(([e]) => (width.value = e!.contentRect.width))
  ro.observe(root.value)
})
onBeforeUnmount(() => {
  clearInterval(tick)
  ro?.disconnect()
  document.removeEventListener('pointerdown', onOutside)
})

type Row = { agent: FleetAgent, depth: number, parent: number }
const rows = computed<Row[]>(() => {
  const out: Row[] = []
  const walk = (list: FleetAgent[], depth: number, parent: number) => {
    for (const a of list) {
      out.push({ agent: a, depth, parent })
      walk(a.children ?? [], depth + 1, out.length - 1)
    }
  }
  walk(openAgent.value?.children ?? [], 0, -1)
  return out
})
const maxDepth = computed(() => rows.value.reduce((m, r) => Math.max(m, r.depth), 0))
const wide = computed(() => width.value >= COL_W + GAP + SUB_W + maxDepth.value * INDENT)

const openIndex = computed(() => props.agents.findIndex(a => a.id === openId.value))
const colH = computed(() => props.agents.length * (MAIN_H + MAIN_GAP) - MAIN_GAP)
const treeH = computed(() => (rows.value.length ? rows.value.length * (SUB_H + SUB_GAP) - SUB_GAP : 0))
// Centered on its agent, as far as the column reaches
const treeTop = computed(() => {
  const center = openIndex.value * (MAIN_H + MAIN_GAP) + MAIN_H / 2
  return Math.round(Math.max(0, Math.min(center - treeH.value / 2, colH.value - treeH.value)))
})
const height = computed(() => Math.max(colH.value, treeTop.value + treeH.value))

const links = computed(() => {
  const y0 = openIndex.value * (MAIN_H + MAIN_GAP) + MAIN_H / 2
  const mx = COL_W + GAP / 2
  const tx = COL_W + GAP
  return rows.value.map((row, i) => {
    const y = treeTop.value + i * (SUB_H + SUB_GAP) + ROW_Y
    const muted = row.agent.status === 'queued' || row.agent.status === 'stopped'
    if (row.depth === 0) {
      const dy = y - y0
      const r = Math.min(R, Math.abs(dy) / 2)
      const s = Math.sign(dy)
      const d = Math.abs(dy) < 1
        ? `M${COL_W} ${y0}H${tx}`
        : `M${COL_W} ${y0}H${mx - r}Q${mx} ${y0} ${mx} ${y0 + s * r}V${y - s * r}Q${mx} ${y} ${mx + r} ${y}H${tx}`
      return { id: row.agent.id, d, muted }
    }
    const px = tx + (row.depth - 1) * INDENT + AVATAR_X
    const py = treeTop.value + row.parent * (SUB_H + SUB_GAP) + SUB_H
    const cx = tx + row.depth * INDENT
    const r = R_NESTED
    return { id: row.agent.id, d: `M${px} ${py}V${y - r}Q${px} ${y} ${px + r} ${y}H${cx}`, muted, dot: { x: px, y: py } }
  })
})

// Totals in the bar
const all = computed(() => props.agents.flatMap(a => [a, ...descendants(a)]))
const subCount = computed(() => all.value.length - props.agents.length)
const running = computed(() => all.value.filter(a => a.status === 'running').length)
const waiting = computed(() => all.value.filter(a => a.status === 'waiting').length)
const total = computed(() => props.agents.reduce((t, a) => t + branchCost(a), 0))

function timeOf(a: FleetAgent) {
  if (a.started == null || clock.value == null) return ''
  return elapsed((a.ended ?? clock.value) - a.started)
}

// Pie inside a ring: the share of sub-agents that are through
function piePath(f: number) {
  const r = 3.5
  if (f <= 0) return ''
  if (f >= 1) return `M6 ${6 - r}A${r} ${r} 0 1 1 5.99 ${6 - r}Z`
  const a = f * Math.PI * 2
  const x = 6 + r * Math.sin(a)
  const y = 6 - r * Math.cos(a)
  return `M6 6V${6 - r}A${r} ${r} 0 ${f > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}Z`
}

// Keyboard: arrows, Home and End move between the main agents
const mainCards = ref<HTMLElement[]>([])
const focusIndex = ref(0)
function onColumnKey(e: KeyboardEvent) {
  const n = props.agents.length
  const i = mainCards.value.indexOf(document.activeElement as HTMLElement)
  if (i < 0) return
  const next = e.key === 'ArrowDown' ? Math.min(n - 1, i + 1) : e.key === 'ArrowUp' ? Math.max(0, i - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
  if (next < 0) return
  e.preventDefault()
  focusIndex.value = next
  mainCards.value[next]?.focus()
}

// Tasks window of a sub-agent
const taskFor = ref<string | null>(null)
function hasWindow(a: FleetAgent) {
  return !!a.steps?.length || (!!props.onResolve && (a.status === 'waiting' || a.status === 'failed'))
}
function interactive(a: FleetAgent) {
  return hasWindow(a) || !!props.onSelect
}
function activate(a: FleetAgent) {
  props.onSelect?.(a)
  if (hasWindow(a)) taskFor.value = taskFor.value === a.id ? null : a.id
}
function resolve(a: FleetAgent, action: FleetResolveAction) {
  props.onResolve?.(a, action)
  taskFor.value = null
}
function onOutside(e: PointerEvent) {
  if (!(e.target as HTMLElement).closest?.('[data-agf-sub]')) taskFor.value = null
}
watch(taskFor, (id) => {
  document.removeEventListener('pointerdown', onOutside)
  if (id) document.addEventListener('pointerdown', onOutside)
})
</script>

<template>
  <section ref="root" class="ui-agf agf-text min-w-0 text-[13px] leading-5">
    <header class="mb-4 flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1" role="status" aria-live="polite">
      <span class="agf-mark flex h-3.5 w-4 shrink-0 justify-center" aria-hidden="true">
        <svg class="size-3.5" viewBox="0 0 14 14" fill="currentColor"><path d="M7 1.3c.4 2.8 1.9 4.3 4.7 4.7-2.8.4-4.3 1.9-4.7 4.7C6.6 7.9 5.1 6.4 2.3 6 5.1 5.6 6.6 4.1 7 1.3Z" /><circle cx="11.6" cy="11.4" r="1.1" opacity="0.55" /></svg>
      </span>
      <h3 class="m-0 min-w-0 flex-1 text-[13px] leading-5 font-medium text-highlighted">{{ title }}</h3>
      <span class="agf-dim flex flex-wrap items-center justify-end gap-x-2.5 gap-y-1 text-xs leading-4 tabular-nums">
        <span>{{ agents.length }} {{ agents.length === 1 ? 'agent' : 'agents' }} / {{ subCount }} sub-agents</span>
        <span v-if="running">{{ running }} running</span>
        <span v-if="waiting">{{ waiting }} needs you</span>
        <span class="agf-strong pl-2.5 font-medium"><GlintText inline v-if="running">{{ formatCost(total) }}</GlintText><template v-else>{{ formatCost(total) }}</template></span>
      </span>
    </header>

    <div class="relative" :style="wide ? { height: `${height}px` } : undefined">
      <!-- Main agents -->
      <ul
        class="m-0 grid list-none gap-2 p-0"
        :style="wide ? { width: `${COL_W}px` } : undefined"
        @keydown="onColumnKey"
      >
        <li v-for="(agent, i) in agents" :key="agent.id">
          <button
            :ref="el => { if (el) mainCards[i] = el as HTMLElement }"
            type="button"
            :tabindex="i === focusIndex ? 0 : -1"
            :aria-expanded="openId === agent.id"
            :aria-controls="openId === agent.id ? treeId : undefined"
            class="agf-main agf-card flex w-full cursor-pointer flex-col gap-1.5 rounded-[10px] px-2.5 pt-2.5 pb-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary"
            :style="{ height: `${MAIN_H}px` }"
            :data-dim="(openId && openId !== agent.id) || undefined"
            @click="focusIndex = i; toggle(agent.id)"
          >
            <span class="flex h-7.5 w-full min-w-0 items-start gap-2">
              <span class="agf-tile mt-1 grid size-[22px] shrink-0 place-items-center rounded-md text-highlighted" aria-hidden="true">
                <slot name="avatar" :agent="agent">
                  <UIcon :name="agent.avatar ?? 'i-lucide-bot'" class="size-[13px]" />
                </slot>
              </span>
              <span class="grid min-w-0 flex-1">
                <span class="truncate text-[13px] leading-4 font-medium text-highlighted">{{ agent.name }}</span>
                <span v-if="agent.model" class="agf-dim truncate text-[11px] leading-3.5">{{ agent.model }}</span>
              </span>
              <FleetBadge :status="agent.status" />
            </span>
            <span class="flex h-4 w-full min-w-0 items-center gap-1.5 text-xs leading-4">
              <span v-if="agent.tools?.length" class="flex shrink-0" aria-hidden="true">
                <span
                  v-for="(tool, t) in agent.tools.slice(0, 3)"
                  :key="tool"
                  class="agf-tile grid size-4 place-items-center rounded-[4px] text-highlighted"
                  :class="t > 0 && '-ml-1'"
                >
                  <slot name="tool" :tool="tool">
                    <UIcon :name="tool" class="size-2.5" />
                  </slot>
                </span>
              </span>
              <span class="min-w-0 truncate" :title="agent.task">{{ agent.task }}</span>
            </span>
            <span class="flex h-5 w-full min-w-0 items-center gap-2 text-[11px] leading-4 font-medium tabular-nums">
              <span class="agf-dim flex min-w-0 items-center gap-[5px]">
                <svg class="size-2.5 shrink-0" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                  <circle cx="6" cy="6" r="5.25" stroke="currentColor" stroke-width="1.5" />
                  <path :d="piePath(phrase(agent).through)" fill="currentColor" />
                </svg>
                <span class="truncate">{{ phrase(agent).text }}</span>
              </span>
              <span class="agf-strong ml-auto shrink-0"><GlintText inline v-if="agent.status === 'running'">{{ formatCost(branchCost(agent)) }}</GlintText><template v-else>{{ formatCost(branchCost(agent)) }}</template><span v-if="timeOf(agent)" class="agf-dim font-normal"> · {{ timeOf(agent) }}</span></span>
            </span>
          </button>

          <!-- Narrow: the tree opens under its card -->
          <div v-if="!wide && openId === agent.id && rows.length" :id="treeId" role="tree" :aria-label="`Sub-agents of ${agent.name}`" class="agf-narrow grid gap-2.5 pt-2.5 pl-5">
            <div
              v-for="(row, r) in rows"
              :key="row.agent.id"
              class="agf-sub agf-elbow relative"
              data-agf-sub
              :style="{ height: `${SUB_H}px`, marginLeft: `${row.depth * INDENT}px`, '--i': r }"
              :data-muted="row.agent.status === 'queued' || row.agent.status === 'stopped' || undefined"
            >
              <FleetSubCard
                :agent="row.agent"
                :clock="clock"
                :format-cost="formatCost"
                :interactive="interactive(row.agent)"
                :resolvable="!!onResolve"
                :window-open="taskFor === row.agent.id"
                @activate="activate(row.agent)"
                @close="taskFor = null"
                @resolve="resolve(row.agent, $event)"
              >
                <template v-if="$slots.avatar" #avatar>
                  <slot name="avatar" :agent="row.agent" />
                </template>
                <template v-if="$slots.tool" #tool="{ tool }">
                  <slot name="tool" :tool="tool" />
                </template>
              </FleetSubCard>
            </div>
          </div>
        </li>
      </ul>

      <!-- Wide: the tree to the right, connectors in between -->
      <Transition name="agf-tree" mode="out-in" :duration="{ enter: 450 + rows.length * 50, leave: 400 }" appear>
        <div
          v-if="wide && openAgent && rows.length"
          :id="treeId"
          :key="openAgent.id"
          class="pointer-events-none absolute inset-0"
          role="tree"
          :aria-label="`Sub-agents of ${openAgent.name}`"
        >
          <svg class="absolute inset-0 size-full overflow-visible" aria-hidden="true">
            <g fill="none" stroke-width="1.5" stroke-linecap="round">
              <path
                v-for="(link, i) in links"
                :key="link.id"
                class="agf-link"
                :d="link.d"
                pathLength="1"
                :data-muted="link.muted || undefined"
                :style="{ '--i': i }"
              />
            </g>
            <circle class="agf-dot" :cx="COL_W" :cy="openIndex * (MAIN_H + MAIN_GAP) + MAIN_H / 2" r="3.25" />
          </svg>
          <div
            v-for="(row, r) in rows"
            :key="row.agent.id"
            class="agf-sub pointer-events-auto absolute"
            data-agf-sub
            :style="{
              top: `${treeTop + r * (SUB_H + SUB_GAP)}px`,
              left: `${COL_W + GAP + row.depth * INDENT}px`,
              width: `${SUB_W}px`,
              height: `${SUB_H}px`,
              zIndex: taskFor === row.agent.id ? 10 : undefined,
              '--i': r,
              '--n': rows.length,
            }"
          >
            <FleetSubCard
              :agent="row.agent"
              :clock="clock"
              :format-cost="formatCost"
              :interactive="interactive(row.agent)"
              :resolvable="!!onResolve"
              :window-open="taskFor === row.agent.id"
              @activate="activate(row.agent)"
              @close="taskFor = null"
              @resolve="resolve(row.agent, $event)"
            >
              <template v-if="$slots.avatar" #avatar>
                <slot name="avatar" :agent="row.agent" />
              </template>
              <template v-if="$slots.tool" #tool="{ tool }">
                <slot name="tool" :tool="tool" />
              </template>
            </FleetSubCard>
          </div>
          <!-- Dots on a sub-agent's bottom edge go over its card -->
          <svg class="absolute inset-0 size-full overflow-visible" aria-hidden="true">
            <template v-for="link in links" :key="`dot-${link.id}`">
              <circle v-if="link.dot" class="agf-dot" :cx="link.dot.x" :cy="link.dot.y" r="3.25" />
            </template>
          </svg>
        </div>
      </Transition>
    </div>
  </section>
</template>

<style>
.ui-agf {
  --agf-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  --agf-card: var(--ui-bg);
  --agf-edge: 0 0 0 0.5px color-mix(in srgb, var(--ui-text-highlighted) 6%, transparent), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --agf-link: #83c7fe;
  --agf-link-muted: color-mix(in srgb, var(--ui-text-highlighted) 10%, transparent);
  --agf-mark: rgb(0 96 226 / 0.77);
  --agf-strong-mix: 88%;
  --agf-shine-mix: 22%;
  --glint-band: 0.25;
  --agf-running: rgb(0 109 203 / 0.95);
  --agf-running-bg: rgb(0 143 245 / 0.1);
  --agf-done: rgb(0 125 46 / 0.88);
  --agf-done-bg: rgb(0 164 51 / 0.1);
  --agf-waiting: #b25e00;
  --agf-waiting-bg: rgb(255 156 0 / 0.16);
  --agf-failed: rgb(215 36 0 / 0.86);
  --agf-failed-bg: rgb(245 43 0 / 0.09);
  --agf-idle-bg: color-mix(in srgb, var(--ui-text-highlighted) 6%, transparent);
}
.ui-agf .glint { --glint-size: 3; --glint-from: -2; --glint-ms: 1100ms; }
.dark .ui-agf {
  --agf-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 33%);
  --agf-edge: 0 0 0 0.5px color-mix(in srgb, var(--ui-text-highlighted) 10%, transparent), 0 1px 2px rgb(0 0 0 / 0.4);
  --agf-link: #4fb0fe;
  --agf-link-muted: color-mix(in srgb, var(--ui-text-highlighted) 14%, transparent);
  --agf-mark: #4fb0fe;
  --agf-strong-mix: 90%;
  --agf-shine-mix: 35%;
  --glint-band: 0.39;
  --agf-running: #70b8ff;
  --agf-running-bg: rgb(0 119 255 / 0.23);
  --agf-done: #5fc88a;
  --agf-done-bg: rgb(0 240 74 / 0.12);
  --agf-waiting: #ffb35c;
  --agf-waiting-bg: rgb(251 106 0 / 0.145);
  --agf-failed: #ff8a7a;
  --agf-failed-bg: rgb(255 53 35 / 0.17);
  --agf-idle-bg: color-mix(in srgb, var(--ui-text-highlighted) 8%, transparent);
}
/* Text inks are the highlighted colour at fixed strengths */
.ui-agf.agf-text { color: color-mix(in srgb, var(--ui-text-highlighted) 62%, transparent); }
.ui-agf .agf-dim { color: color-mix(in srgb, var(--ui-text-highlighted) 45%, transparent); }
.ui-agf .agf-strong { color: color-mix(in srgb, var(--ui-text-highlighted) var(--agf-strong-mix), transparent); }
.ui-agf .agf-mark { color: var(--agf-mark); }

.ui-agf .agf-card,
.ui-agf .agf-tile { background: var(--agf-card); box-shadow: var(--agf-edge); }
.ui-agf .agf-card { transition: box-shadow 200ms; }
.ui-agf .agf-card[tabindex="0"]:hover,
.ui-agf .agf-card-active { box-shadow: var(--agf-edge), 0 0 0 1px color-mix(in srgb, var(--ui-text-highlighted) 8%, transparent); }
.ui-agf .agf-main { transition: box-shadow 200ms, opacity 320ms var(--agf-ease); }
.ui-agf .agf-main[data-dim] { opacity: 0.45; }
.ui-agf .agf-main[data-dim]:hover,
.ui-agf .agf-main[data-dim]:focus-visible { opacity: 1; }

.ui-agf .agf-badge { color: color-mix(in srgb, var(--ui-text-highlighted) 62%, transparent); background: var(--agf-idle-bg); --icon-stroke: 2; }
.ui-agf .agf-badge[data-tone="done"] { --icon-stroke: 2.4; }
.ui-agf .agf-badge[data-tone="running"] { color: var(--agf-running); background: var(--agf-running-bg); }
.ui-agf .agf-badge[data-tone="done"] { color: var(--agf-done); background: var(--agf-done-bg); }
.ui-agf .agf-badge[data-tone="waiting"] { color: var(--agf-waiting); background: var(--agf-waiting-bg); }
.ui-agf .agf-badge[data-tone="failed"] { color: var(--agf-failed); background: var(--agf-failed-bg); }

.ui-agf .agf-link {
  stroke: var(--agf-link);
  stroke-dasharray: 1;
  stroke-dashoffset: 0;
  transition: stroke 240ms;
}
.ui-agf .agf-link[data-muted] { stroke: var(--agf-link-muted); }
.ui-agf .agf-dot {
  fill: var(--agf-card);
  stroke: var(--agf-link);
  stroke-width: 1.5;
}

.ui-agf .agf-tree-enter-active .agf-link,
.ui-agf .agf-tree-appear-active .agf-link { animation: agf-draw 420ms var(--agf-ease) backwards; animation-delay: calc(var(--i, 0) * 50ms); }
.ui-agf .agf-tree-enter-active .agf-dot,
.ui-agf .agf-tree-appear-active .agf-dot { animation: agf-fade 200ms linear backwards; }
.ui-agf .agf-tree-enter-active .agf-sub,
.ui-agf .agf-tree-appear-active .agf-sub { animation: agf-rise 360ms var(--agf-ease) backwards; animation-delay: calc(90ms + var(--i, 0) * 50ms); }
.ui-agf .agf-tree-leave-active .agf-sub { animation: agf-sink 220ms var(--agf-ease) both; animation-delay: calc((var(--n, 1) - var(--i, 0) - 1) * 50ms); }
.ui-agf .agf-tree-leave-active .agf-link { animation: agf-retract 220ms var(--agf-ease) both; animation-delay: calc(var(--i, 0) * 50ms); }
.ui-agf .agf-tree-leave-active .agf-dot { animation: agf-fade 220ms linear 150ms reverse both; }
.ui-agf .agf-sub { transition: top 500ms var(--agf-ease); }

/* Narrow: a small elbow from the parent's edge to every card */
.ui-agf .agf-elbow::before {
  content: "";
  position: absolute;
  left: -13px;
  top: -10px;
  width: 13px;
  height: 31px;
  border-left: 1.5px solid var(--agf-link);
  border-bottom: 1.5px solid var(--agf-link);
  border-bottom-left-radius: 8px;
}
.ui-agf .agf-elbow[data-muted]::before { border-color: var(--agf-link-muted); }

.ui-agf .agf-shine {
  color: transparent;
  --agf-ink: color-mix(in srgb, var(--ui-text-highlighted) var(--agf-strong-mix), transparent);
  background: linear-gradient(90deg, var(--agf-ink) 38%, color-mix(in srgb, var(--ui-text-highlighted) var(--agf-shine-mix), transparent) 50%, var(--agf-ink) 62%) 100% 0 / 300% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  animation: agf-sweep 1.1s linear infinite;
}
.ui-agf .agf-spin { animation: agf-turn 900ms linear infinite; }
.ui-agf .agf-window { animation: agf-drop 260ms var(--agf-ease) backwards; transform-origin: top center; }
.ui-agf .agf-step { animation: agf-fade 260ms ease backwards; }

@keyframes agf-rise { from { opacity: 0; transform: translateX(-8px) scale(0.98); } }
@keyframes agf-sink { to { opacity: 0; transform: translateX(-8px) scale(0.97); } }
@keyframes agf-draw { from { stroke-dashoffset: 1; } }
@keyframes agf-retract { to { stroke-dashoffset: 1; } }
@keyframes agf-fade { from { opacity: 0; } }
@keyframes agf-drop { from { opacity: 0; transform: translateY(-4px) scale(0.98); } }
@keyframes agf-sweep { from { background-position: 100% 0; } to { background-position: 0% 0; } }
@keyframes agf-turn { to { transform: rotate(360deg); } }

@media (prefers-reduced-motion: reduce) {
  .ui-agf *,
  .ui-agf *::before { animation-duration: 1ms !important; animation-delay: 0ms !important; transition-duration: 1ms !important; }
  .ui-agf .agf-shine { animation: none; color: inherit; background: none; }
}
</style>

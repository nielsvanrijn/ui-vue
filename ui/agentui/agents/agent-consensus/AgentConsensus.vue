<script lang="ts">
export interface ConsensusAgent {
  id: string
  name: string
  /** Any CSS color – blue, purple, pink, orange and teal in turn when left out */
  color?: string
  /** Its mark: nine on/off cells, row by row; derived from the id when left out */
  mark?: number[]
}
export interface ConsensusOption {
  id: string
  label: string
  /** A few words on the right under the label */
  detail?: string
  /** Iconify name, a small icon before the detail */
  icon?: string
}
export interface ConsensusVote {
  agent: string
  /** Left out while the agent is still thinking */
  option?: string
  /** Shown when it disagrees with the consensus */
  reason?: string
}

const PALETTE = ['rgb(0 96 226 / 0.78)', '#8b5cf6', '#e5488e', '#f08c2e', '#14a39a']
// Fixed rows, so nothing jumps while votes come in
const AGENT_H = 36
const AGENT_GAP = 6
const OPTION_H = 58
const OPTION_GAP = 10
// Voters of one answer land this far apart on its port
const SPREAD = 5
// A spark at the tip of a drawing line: ten short dashes, each a step further behind and fainter
const TAIL = Array.from({ length: 10 }, (_, k) => ({
  dash: k ? `0 ${(3.04 - k * 0.04).toFixed(2)} 0.04 ${(k * 0.04 - 0.04).toFixed(2)}` : '0.04 3',
  opacity: 1 - k / 10,
}))
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import AgentMark from './AgentMark.vue'

export interface AgentConsensusProps {
  agents: ConsensusAgent[]
  options: ConsensusOption[]
  /** One per agent, its latest pick */
  votes: ConsensusVote[]
  /** More than this share of agents must agree */
  quorum?: number
  /** The round of the debate, shown in the status while it runs */
  round?: number
  /** What the agents answer, next to the title */
  question?: string
  title?: string
}

const props = withDefaults(defineProps<AgentConsensusProps>(), {
  quorum: 0.5,
  title: 'Consensus',
})

const titleId = `${useId()}-title`

const colorOf = computed(() => new Map(props.agents.map((a, i) => [a.id, a.color ?? PALETTE[i % PALETTE.length]!])))

/** Each agent's valid pick – votes for unknown agents or options are ignored */
const picks = computed(() => {
  const opts = new Set(props.options.map(o => o.id))
  const known = new Set(props.agents.map(a => a.id))
  const map = new Map<string, ConsensusVote>()
  for (const v of props.votes) {
    if (!known.has(v.agent)) continue
    map.set(v.agent, v.option && opts.has(v.option) ? v : { agent: v.agent, reason: v.reason })
  }
  return map
})

const votersOf = computed(() => {
  const map = new Map<string, string[]>(props.options.map(o => [o.id, []]))
  for (const a of props.agents) {
    const o = picks.value.get(a.id)?.option
    if (o) map.get(o)!.push(a.id)
  }
  return map
})

const answered = computed(() => props.agents.filter(a => picks.value.get(a.id)?.option).length)
const winner = computed(() => {
  const n = props.agents.length
  if (!n) return null
  let best: string | null = null
  let count = 0
  votersOf.value.forEach((v, id) => {
    if (v.length > count) {
      best = id
      count = v.length
    }
  })
  return best && count / n > props.quorum ? { id: best as string, count } : null
})
const state = computed(() => {
  if (winner.value) return 'agree'
  return answered.value === props.agents.length && props.agents.length ? 'split' : 'running'
})
const roundLabel = computed(() => (props.round ? `Round ${props.round} · ` : ''))
const announce = computed(() => {
  const n = props.agents.length
  if (state.value === 'agree') return `${winner.value!.count} of ${n} agree`
  if (state.value === 'split') return 'No consensus'
  return `${roundLabel.value}${answered.value} of ${n} answered`
})

const dissent = computed(() => {
  const w = winner.value
  if (!w) return []
  return props.agents.flatMap((a) => {
    const p = picks.value.get(a.id)
    return p?.option && p.option !== w.id && p.reason ? [{ agent: a, reason: p.reason }] : []
  })
})
/** Agents that answered but not with the consensus */
const outvoted = computed(() => {
  const w = winner.value
  return new Set(w ? props.agents.filter(a => { const o = picks.value.get(a.id)?.option; return o && o !== w.id }).map(a => a.id) : [])
})

/* ---------- Dissent panel: shows at once, collapses a beat after it empties ---------- */

const shownDissent = ref(dissent.value)
const dissentOpen = ref(dissent.value.length > 0)
const dissentVisible = ref(dissent.value.length > 0)
const dissentRun = ref(0)
let dissentTimer: ReturnType<typeof setTimeout> | undefined
watch(dissent, (d) => {
  clearTimeout(dissentTimer)
  if (d.length) {
    if (!dissentVisible.value) dissentRun.value++
    shownDissent.value = d
    dissentOpen.value = true
    dissentVisible.value = true
  }
  else if (dissentVisible.value) {
    dissentVisible.value = false
    dissentTimer = setTimeout(() => (dissentOpen.value = false), 280)
  }
})
onBeforeUnmount(() => clearTimeout(dissentTimer))

/* ---------- Status pill: its width follows the label ---------- */

const pillInner = ref<HTMLElement>()
const pillW = ref<number>()
let pillRo: ResizeObserver | undefined
onMounted(() => {
  const el = pillInner.value
  if (!el || typeof ResizeObserver === 'undefined') return
  pillRo = new ResizeObserver(() => (pillW.value = el.offsetWidth))
  pillRo.observe(el)
})
onBeforeUnmount(() => pillRo?.disconnect())

/* ---------- Geometry ---------- */

const agentsH = computed(() => props.agents.length * (AGENT_H + AGENT_GAP) - AGENT_GAP)
const optionsH = computed(() => props.options.length * (OPTION_H + OPTION_GAP) - OPTION_GAP)
const boardH = computed(() => Math.max(agentsH.value, optionsH.value, 0))
const agentTop = computed(() => (boardH.value - agentsH.value) / 2)
const optionTop = computed(() => (boardH.value - optionsH.value) / 2)

const wire = ref<HTMLElement>()
const width = ref(0)
let ro: ResizeObserver | undefined
onMounted(() => {
  const el = wire.value
  if (!el) return
  width.value = el.clientWidth
  if (typeof ResizeObserver === 'undefined') return
  ro = new ResizeObserver(() => (width.value = el.clientWidth))
  ro.observe(el)
})
onBeforeUnmount(() => ro?.disconnect())

const lines = computed(() => {
  const w = width.value
  if (!w) return []
  const optIndex = new Map(props.options.map((o, i) => [o.id, i]))
  return props.agents.flatMap((a, i) => {
    const o = picks.value.get(a.id)?.option
    if (!o) return []
    const voters = votersOf.value.get(o)!
    const k = voters.indexOf(a.id)
    const y0 = agentTop.value + i * (AGENT_H + AGENT_GAP) + AGENT_H / 2
    const mid = optionTop.value + optIndex.get(o)! * (OPTION_H + OPTION_GAP) + OPTION_H / 2
    const y1 = mid + (k - (voters.length - 1) / 2) * SPREAD
    const path = (y: number) => `M0 ${y0}C${w / 2} ${y0} ${w / 2} ${y} ${w} ${y}`
    return [{
      key: `${a.id}:${o}`,
      d: path(y1),
      // Where a retracting line ends: the middle of the port, now that it no longer shares it
      leave: path(mid),
      color: colorOf.value.get(a.id)!,
      dashed: !!winner.value && o !== winner.value.id,
    }]
  })
})

// A line that just appeared draws with a spark at its tip
const sparking = ref(new Set<string>())
const sparkTimers: ReturnType<typeof setTimeout>[] = []
watch(() => lines.value.map(l => l.key), (now, before) => {
  const added = now.filter(k => !before.includes(k))
  if (!added.length) return
  sparking.value = new Set([...sparking.value, ...added])
  sparkTimers.push(setTimeout(() => (sparking.value = new Set([...sparking.value].filter(k => !added.includes(k)))), 900))
})
onBeforeUnmount(() => sparkTimers.forEach(clearTimeout))

function onLineLeave(el: Element) {
  el.removeAttribute('data-dashed')
  el.setAttribute('d', el.getAttribute('data-leave') ?? el.getAttribute('d') ?? '')
}

function votesLabel(n: number) {
  return `${n} ${n === 1 ? 'vote' : 'votes'}`
}
</script>

<template>
  <section
    class="acn @container relative min-w-0 text-[13px] leading-5"
    :data-state="state"
    :aria-labelledby="titleId"
  >
    <header class="flex flex-wrap items-center gap-x-2 px-4 pt-3 leading-6">
      <h3 :id="titleId" class="acn-fg m-0 shrink-0 text-[13px] leading-6 font-medium">
        {{ title }}
      </h3>
      <!-- Narrow: the question gets its own line instead of shrinking to its first word -->
      <span v-if="question" class="acn-dim min-w-0 flex-1 truncate @max-[540px]:order-last @max-[540px]:basis-full @max-[540px]:whitespace-normal" :title="question">{{ question }}</span>
      <span v-else class="flex-1" />
      <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>
      <span
        class="acn-pill flex h-5 shrink-0 overflow-hidden text-xs leading-5 @max-[540px]:ms-auto"
        :style="pillW ? { width: `${pillW}px` } : undefined"
        aria-hidden="true"
      >
        <span ref="pillInner" class="flex w-max shrink-0">
          <span
            v-if="state === 'agree'"
            key="agree"
            class="acn-fade acn-ok inline-flex items-center gap-1 rounded-md px-[7px] font-medium tabular-nums"
          >
            <UIcon name="i-lucide-check" class="size-3" />
            {{ winner!.count }}/{{ agents.length }} agree
          </span>
          <span v-else-if="state === 'split'" key="split" class="acn-fade acn-warn inline-flex items-center rounded-md px-[7px] font-medium">
            No consensus
          </span>
          <span v-else key="running" class="acn-dim inline-flex items-center gap-1.5 tabular-nums">
            <svg class="size-3" viewBox="0 0 12 12" fill="none" stroke="currentColor">
              <circle cx="6" cy="6" r="5.25" stroke-width="1.25" />
              <circle
                cx="6"
                cy="6"
                r="1.75"
                stroke-width="3.5"
                class="acn-progress"
                transform="rotate(-90 6 6)"
                pathLength="100"
                :stroke-dasharray="`${agents.length ? (answered / agents.length) * 100 : 0} 100`"
              />
            </svg>
            {{ roundLabel }}{{ answered }}/{{ agents.length }} answered
          </span>
        </span>
      </span>
    </header>

    <div class="px-4 pt-4 pb-3.5">
      <div class="relative mb-1 flex @max-[540px]:flex-col @max-[540px]:gap-4" :style="{ '--acn-board': `${boardH}px` }">
        <!-- Agents -->
        <ul
          class="m-0 flex w-42 shrink-0 list-none flex-col gap-1.5 p-0 @min-[541px]:h-(--acn-board) @min-[541px]:justify-center @max-[540px]:w-full"
          aria-label="Agents"
        >
          <li
            v-for="a in agents"
            :key="a.id"
            class="acn-agent relative flex h-9 items-center gap-[7px] rounded-[10px] pr-3.5 pl-2.5"
            :style="{ '--acn-c': colorOf.get(a.id) }"
          >
            <span class="flex size-4 shrink-0 items-center justify-center">
              <AgentMark :id="a.id" :cells="a.mark" :color="colorOf.get(a.id)" :working="!picks.get(a.id)?.option" />
            </span>
            <span
              class="min-w-0 flex-1 truncate font-medium"
              :class="!picks.get(a.id)?.option ? 'acn-dim' : outvoted.has(a.id) ? 'acn-muted' : 'acn-strong'"
              :title="a.name"
            >{{ a.name }}</span>
            <span class="sr-only">
              {{ picks.get(a.id)?.option ? `: picks ${options.find(o => o.id === picks.get(a.id)?.option)?.label}` : ': thinking' }}
            </span>
            <span class="acn-dim hidden truncate text-xs @max-[540px]:block" aria-hidden="true">
              {{ options.find(o => o.id === picks.get(a.id)?.option)?.label ?? 'Thinking…' }}
            </span>
            <span
              class="acn-port absolute top-1/2 -right-[3px] -mt-[3px] size-1.5 rounded-full @max-[540px]:hidden"
              :data-on="picks.get(a.id)?.option ? '' : undefined"
              aria-hidden="true"
            />
          </li>
        </ul>

        <!-- Lines -->
        <div ref="wire" class="relative mx-[3px] min-w-12 flex-1 @max-[540px]:hidden" aria-hidden="true">
          <svg v-if="width" class="absolute inset-0 overflow-visible" :width="width" :height="boardH">
            <TransitionGroup tag="g" name="acn-line" fill="none" stroke-width="1.5" stroke-linecap="round" @before-leave="onLineLeave">
              <path
                v-for="l in lines"
                :key="l.key"
                :d="l.d"
                :data-leave="l.leave"
                :stroke="l.color"
                pathLength="1"
                class="acn-line"
                :data-dashed="l.dashed || undefined"
              />
            </TransitionGroup>
            <template v-for="l in lines" :key="l.key">
              <g v-if="sparking.has(l.key)" class="acn-spark" :stroke="l.color" :style="{ color: l.color }" fill="none" stroke-linecap="round">
                <path
                  v-for="t in TAIL"
                  :key="t.dash"
                  :d="l.d"
                  pathLength="1"
                  stroke-width="2.25"
                  :stroke-dasharray="t.dash"
                  :stroke-opacity="t.opacity"
                />
              </g>
            </template>
          </svg>
        </div>

        <!-- Answers -->
        <ul
          class="m-0 flex w-54 shrink-0 list-none flex-col gap-2.5 p-0 @min-[541px]:h-(--acn-board) @min-[541px]:justify-center @max-[540px]:w-full"
          aria-label="Answers"
        >
          <li
            v-for="o in options"
            :key="o.id"
            class="acn-option relative flex h-[58px] flex-col justify-center gap-0.5 rounded-xl pr-3 pl-3.5"
            :data-win="winner?.id === o.id || undefined"
            :data-lose="(winner && winner.id !== o.id) || undefined"
          >
            <span
              :key="winner?.id === o.id ? 'win' : 'idle'"
              class="acn-port-in absolute top-1/2 -left-[3px] -mt-[3px] size-1.5 rounded-full @max-[540px]:hidden"
              :data-win="winner?.id === o.id || undefined"
              aria-hidden="true"
            />
            <span class="flex items-center">
              <span class="acn-strong min-w-0 flex-1 truncate font-medium" :title="o.label">{{ o.label }}</span>
              <span class="acn-badge-wrap flex shrink-0 justify-end overflow-hidden" :data-on="winner?.id === o.id || undefined">
                <span
                  v-if="winner?.id === o.id"
                  class="acn-in acn-ok ml-2 rounded-md px-[7px] text-[11.5px] leading-5 font-medium whitespace-nowrap"
                >Consensus</span>
              </span>
            </span>
            <span class="acn-dim flex items-center gap-1.5 text-xs leading-5">
              <TransitionGroup tag="span" name="acn-bar" class="flex h-3 items-center gap-0.5 empty:hidden" aria-hidden="true">
                <i
                  v-for="v in votersOf.get(o.id)"
                  :key="v"
                  class="block h-[11px] w-[3px] rounded-[1.5px]"
                  :style="{ background: colorOf.get(v) }"
                />
              </TransitionGroup>
              <span class="tabular-nums">{{ votesLabel(votersOf.get(o.id)?.length ?? 0) }}</span>
              <span v-if="o.detail" class="ml-auto flex min-w-0 items-center gap-[5px] pl-2">
                <UIcon v-if="o.icon" :name="o.icon" class="acn-faint size-3.5 shrink-0" />
                <span class="truncate">{{ o.detail }}</span>
              </span>
            </span>
          </li>
        </ul>
      </div>

      <!-- Dissent -->
      <div class="acn-dissent grid" :data-open="dissentOpen || undefined">
        <div class="min-h-0 overflow-hidden">
          <ul
            :key="dissentRun"
            class="m-0 grid list-none gap-1.5 p-0 pt-2.5"
            :class="dissentVisible ? 'acn-in' : 'invisible'"
            :aria-hidden="!dissentVisible || undefined"
          >
            <li
              v-for="d in shownDissent"
              :key="d.agent.id"
              class="flex items-start gap-[7px] rounded-[10px] px-2.5 py-2"
              :style="{ color: colorOf.get(d.agent.id), background: `color-mix(in srgb, ${colorOf.get(d.agent.id)} 9%, transparent)` }"
            >
              <span class="flex size-4 shrink-0 items-center justify-center self-start mt-0.5">
                <AgentMark :id="d.agent.id" :cells="d.agent.mark" :color="colorOf.get(d.agent.id)" />
              </span>
              <span class="shrink-0 font-medium">{{ d.agent.name }}</span>
              <span class="min-w-0">disagrees – {{ d.reason }}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </section>
</template>

<style>
.acn {
  --acn-fg: var(--ui-text-highlighted);
  --acn-card: var(--ui-bg);
  --acn-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  --acn-draw: cubic-bezier(0.65, 0, 0.35, 1);
  --acn-green: #1f8a3b;
  --acn-green-bg: rgb(47 178 76 / 0.12);
  --acn-amber: #b45309;
  --acn-amber-bg: color-mix(in srgb, #f59e0b 12%, transparent);
  --acn-row: color-mix(in srgb, var(--acn-fg) 3%, transparent);
  --acn-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --acn-lift: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.06), 0 4px 12px -4px rgb(0 0 0 / 0.08);
  border-radius: 12px;
  background: var(--acn-card);
  box-shadow: var(--acn-shadow);
  color: color-mix(in srgb, var(--acn-fg) 62%, transparent);
}
.dark .acn {
  --acn-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --acn-green: #4ade80;
  --acn-green-bg: rgb(74 222 128 / 0.14);
  --acn-amber: #fbbf24;
  --acn-amber-bg: color-mix(in srgb, #fbbf24 12%, transparent);
  --acn-row: color-mix(in srgb, var(--acn-fg) 5%, transparent);
  --acn-shadow: 0 0 0 0.5px color-mix(in srgb, var(--acn-fg) 10%, transparent), 0 1px 2px rgb(0 0 0 / 0.4);
  --acn-lift: 0 0 0 0.5px color-mix(in srgb, var(--acn-fg) 12%, transparent), 0 1px 2px rgb(0 0 0 / 0.4), 0 4px 12px -4px rgb(0 0 0 / 0.5);
}
.acn-fg { color: var(--acn-fg); }
.acn-strong { color: color-mix(in srgb, var(--acn-fg) 90%, transparent); }
.acn-muted { color: color-mix(in srgb, var(--acn-fg) 62%, transparent); }
.acn-dim { color: color-mix(in srgb, var(--acn-fg) 45%, transparent); }
.acn-faint { color: color-mix(in srgb, var(--acn-fg) 28%, transparent); }
.acn-ok { color: var(--acn-green); background: var(--acn-green-bg); }
.acn-warn { color: var(--acn-amber); background: var(--acn-amber-bg); }
.acn-pill { transition: width 320ms var(--acn-ease); }
.acn-fade { animation: acn-fade 400ms ease backwards; }
.acn-progress { transition: stroke-dasharray 400ms var(--acn-ease); }

.acn-agent { background: var(--acn-row); }
/* Thinking: a faint half-size dot in the agent's colour; answered: a full dot */
.acn-port {
  background: var(--acn-c);
  box-shadow: 0 0 0 1.5px var(--acn-card);
  opacity: 0.35;
  transform: scale(0.5);
  transition: transform 300ms var(--acn-ease), opacity 300ms;
}
.acn-port[data-on] { opacity: 1; transform: none; }

.acn-option {
  background: var(--acn-card);
  box-shadow: var(--acn-shadow);
  transition: background-color 300ms, box-shadow 300ms, opacity 300ms;
}
.acn-option[data-win] { box-shadow: var(--acn-lift); }
.acn-option[data-lose] { opacity: 0.6; }
.acn-port-in {
  background: var(--acn-card);
  box-shadow: inset 0 0 0 1.25px color-mix(in srgb, var(--acn-fg) 28%, transparent);
  transition: background-color 300ms;
}
.acn-port-in[data-win] {
  background: var(--acn-green);
  box-shadow: 0 0 0 1.5px var(--acn-card);
  animation: acn-pop 300ms var(--acn-ease) backwards;
}
.acn-badge-wrap { width: 0; opacity: 0; transition: width 320ms var(--acn-ease), opacity 220ms; }
.acn-badge-wrap[data-on] { width: 84px; opacity: 1; }

.acn-line { opacity: 0.9; stroke-dasharray: 1 2; transition: opacity 400ms; }
.acn-line[data-dashed] { opacity: 0.5; stroke-dasharray: 0.012 0.012; }
.acn-line-enter-active { animation: acn-draw 620ms var(--acn-draw) both; }
.acn-line-leave-active { animation: acn-undraw 430ms cubic-bezier(0.7, 0, 0.75, 0.35) both; }
.acn-spark { filter: blur(0.4px) drop-shadow(0 0 2.5px currentColor); }
.acn-spark path { animation: acn-spark 820ms var(--acn-draw) both; }

.acn-bar-enter-active { animation: acn-grow 300ms var(--acn-ease) 460ms backwards; }
.acn-bar-leave-active { animation: acn-shrink 300ms var(--acn-ease) both; }

.acn-dissent { grid-template-rows: 0fr; transition: grid-template-rows 360ms var(--acn-ease); }
.acn-dissent[data-open] { grid-template-rows: 1fr; }
.acn-in { animation: acn-in 300ms var(--acn-ease) backwards; }

@keyframes acn-draw {
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
}
@keyframes acn-undraw {
  from { stroke-dashoffset: 0; opacity: 0.9; }
  to { stroke-dashoffset: 1; opacity: 0; }
}
@keyframes acn-spark {
  from { stroke-dashoffset: 0.04; }
  to { stroke-dashoffset: -1.36; }
}
@keyframes acn-grow {
  from { opacity: 0; transform: scale(0.3); }
  to { opacity: 1; transform: none; }
}
@keyframes acn-shrink {
  from { opacity: 1; transform: none; width: 3px; }
  to { opacity: 0; transform: scale(0.3); width: 0; }
}
@keyframes acn-pop {
  from { transform: scale(0.3); }
  to { transform: none; }
}
@keyframes acn-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes acn-in {
  from { opacity: 0; transform: translateY(3px); filter: blur(4px); }
  to { opacity: 1; transform: none; filter: none; }
}
@media (prefers-reduced-motion: reduce) {
  .acn-pill, .acn-progress, .acn-port, .acn-badge-wrap, .acn-dissent { transition: none; }
  .acn-line-enter-active, .acn-line-leave-active, .acn-bar-enter-active, .acn-bar-leave-active, .acn-in, .acn-fade, .acn-port-in[data-win] { animation: none; }
  .acn-spark { display: none; }
}
</style>

<script lang="ts">
const TILE = 38
const LINES = 5
const LINE_H = 32
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import AgentMark from './AgentMark.vue'
import { dollars, seconds } from './handoff-relay'
import type { RelayAgent, RelayEvent } from './handoff-relay'

const props = withDefaults(defineProps<{
  /** In the order the baton travels */
  agents: RelayAgent[]
  /** Everything that happened, in ms from the start */
  events: RelayEvent[]
  /** What the run is about – muted, under the title */
  task?: string
  /** Drives it from your own run (ms) – no own clock, no controls */
  time?: number
  autoPlay?: boolean
  speed?: number
  title?: string
  formatCost?: (amount: number) => string
}>(), { autoPlay: true, speed: 1, title: 'Handoff Relay', time: undefined, formatCost: dollars })

const emit = defineEmits<{
  handoff: [from: string, to: string]
  finish: []
}>()

defineSlots<{
  /** Replaces a log line's logo */
  logo?: (p: { event: RelayEvent }) => unknown
}>()

const uid = useId()
const sorted = computed(() => [...props.events].sort((a, b) => a.at - b.at))
const length = computed(() => sorted.value[sorted.value.length - 1]?.at ?? 0)
const color = (i: number) => props.agents[i]?.color ?? `var(--ui-hr-c${i % 8})`
const indexOf = (id: string) => props.agents.findIndex(a => a.id === id)

// Clock: our own unless `time` drives it
const clock = ref(0)
const playing = ref(false)
const controlled = computed(() => props.time !== undefined)
const now = computed(() => Math.min(length.value, controlled.value ? props.time! : clock.value))
const finished = computed(() => sorted.value.length > 0 && now.value >= length.value)

let raf = 0
let last = 0
function tickFrame(t: number) {
  if (!playing.value) return
  clock.value = Math.min(length.value, clock.value + (t - last) * props.speed)
  last = t
  if (clock.value >= length.value) {
    playing.value = false
    return
  }
  raf = requestAnimationFrame(tickFrame)
}
function play() {
  if (controlled.value) return
  if (clock.value >= length.value) clock.value = 0
  playing.value = true
  last = performance.now()
  cancelAnimationFrame(raf)
  raf = requestAnimationFrame(tickFrame)
}
function pause() {
  playing.value = false
  cancelAnimationFrame(raf)
}
function restart() {
  clock.value = 0
  play()
}
function seek(ms: number) {
  clock.value = Math.max(0, Math.min(length.value, ms))
}

const past = computed(() => sorted.value.filter(e => e.at <= now.value))
const holder = computed(() => {
  let id = props.agents[0]?.id
  for (const e of past.value) if (e.to && indexOf(e.to) >= 0) id = e.to
  return id
})
const holderIndex = computed(() => Math.max(0, indexOf(holder.value ?? '')))
const endEvent = computed(() => past.value.find(e => e.end))
const cost = computed(() => past.value.reduce((s, e) => s + (e.cost ?? 0), 0))
const hasCost = computed(() => props.events.some(e => e.cost !== undefined))
const handoffs = computed(() => past.value.filter(e => e.to).length)

type State = 'done' | 'working' | 'waiting'
function stateOf(i: number): State {
  if (endEvent.value) return i <= holderIndex.value ? 'done' : 'waiting'
  if (i < holderIndex.value) return 'done'
  return i === holderIndex.value ? 'working' : 'waiting'
}

const doing = computed(() => {
  const a = props.agents[holderIndex.value]
  if (!a) return ''
  if (a.doing) return a.doing
  return [...past.value].reverse().find(e => e.agent === a.id && !e.to)?.text ?? ''
})

// Handoffs fire while it plays
watch(() => past.value.length, (n, o) => {
  if (!playing.value || n <= o) return
  for (const e of past.value.slice(o)) if (e.to) emit('handoff', e.agent, e.to)
  if (finished.value) emit('finish')
})

/** When each line between two agents filled – drives its spark */
const filledAt = computed(() => props.agents.slice(1).map((a) => {
  const e = sorted.value.find(x => x.to === a.id)
  return e && e.at <= now.value ? e.at : null
}))

// Log: five lines; it glides to the newest
const log = ref<HTMLOListElement>()
watch(() => past.value.length, () => nextTick(() => {
  const el = log.value
  if (!el) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollTo({ top: el.scrollHeight, behavior: reduce ? 'auto' : 'smooth' })
}))

const announce = computed(() => {
  if (endEvent.value) return `${endEvent.value.end === 'failed' ? 'Failed' : 'Approved'} in ${seconds(endEvent.value.at)}.`
  const a = props.agents[holderIndex.value]
  return a ? `${a.name} has the task.` : ''
})

// Agents: one tab stop, arrows walk them
const focusIndex = ref(0)
const agentEls = ref<HTMLButtonElement[]>([])
function onAgentsKey(e: KeyboardEvent) {
  const n = props.agents.length
  let i = focusIndex.value
  if (e.key === 'ArrowRight') i = Math.min(n - 1, i + 1)
  else if (e.key === 'ArrowLeft') i = Math.max(0, i - 1)
  else if (e.key === 'Home') i = 0
  else if (e.key === 'End') i = n - 1
  else return
  e.preventDefault()
  focusIndex.value = i
  agentEls.value[i]?.focus()
}

// An agent's card: a popover in the top layer, under its agent or above it
const openIndex = ref<number | null>(null)
const cardEl = ref<HTMLElement>()
const cardPos = ref({ left: 0, top: 0, above: false })
const closeBtn = ref<HTMLButtonElement>()

function openCard(i: number) {
  if (openIndex.value === i) return closeCard()
  openIndex.value = i
  focusIndex.value = i
  nextTick(() => {
    const btn = agentEls.value[i]
    const card = cardEl.value
    if (!btn || !card) return
    card.showPopover?.()
    const r = btn.getBoundingClientRect()
    const w = card.offsetWidth
    const h = card.offsetHeight
    const above = r.bottom + h + 8 > window.innerHeight && r.top - h - 8 > 0
    cardPos.value = {
      left: Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)),
      top: above ? r.top - h - 6 : r.bottom + 6,
      above,
    }
    closeBtn.value?.focus()
  })
}
function closeCard(refocus = true) {
  const i = openIndex.value
  if (i === null) return
  try {
    cardEl.value?.hidePopover?.()
  }
  catch {}
  openIndex.value = null
  if (refocus) agentEls.value[i]?.focus()
}
function jumpTo(i: number) {
  const a = props.agents[i]
  if (!a) return
  const got = i === 0 ? 0 : sorted.value.find(e => e.to === a.id)?.at ?? 0
  pause()
  seek(got)
  closeCard()
}
const openAgent = computed(() => (openIndex.value === null ? null : props.agents[openIndex.value] ?? null))
const openSteps = computed(() => (openAgent.value ? past.value.filter(e => e.agent === openAgent.value!.id && !e.to).length : 0))

function onDocDown(e: PointerEvent) {
  if (openIndex.value === null) return
  const t = e.target as Node
  if (cardEl.value?.contains(t) || agentEls.value[openIndex.value]?.contains(t)) return
  closeCard(false)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && openIndex.value !== null) closeCard()
}

function stateLabel(s: State) {
  return s === 'done' ? 'done' : s === 'working' ? 'working' : 'waiting'
}

onMounted(() => {
  if (props.autoPlay && !controlled.value) play()
  document.addEventListener('pointerdown', onDocDown)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  document.removeEventListener('pointerdown', onDocDown)
})

// Replay from the outside: new events start over
watch(() => props.events, () => {
  if (!controlled.value) restart()
})
</script>

<template>
  <section
    class="hr @container relative flex min-w-0 flex-col rounded-xl bg-default text-[13px] leading-5 text-muted"
    :aria-labelledby="`${uid}-title`"
    @keydown="onKey"
  >
    <header class="flex h-[52px] shrink-0 items-start gap-3 px-4 pt-3.5">
      <span class="flex min-w-0 flex-1 flex-col">
        <span :id="`${uid}-title`" class="truncate font-medium text-highlighted" :title="title">{{ title }}</span>
        <span v-if="task" class="mt-0.5 truncate text-xs leading-4 text-dimmed @max-[280px]:hidden" :title="task">{{ task }}</span>
      </span>
      <span class="flex shrink-0 gap-2.5 pt-0.5 text-xs leading-4 text-dimmed tabular-nums">
        <span>{{ seconds(now) }}</span>
        <span v-if="hasCost">{{ formatCost(cost) }}</span>
      </span>
    </header>

    <div class="hr-lane relative h-[136px] shrink-0 overflow-x-auto overscroll-x-contain px-2 pt-[30px]">
      <div
        role="group"
        aria-label="Agents – Enter opens an agent's card"
        class="relative grid h-20"
        :style="{ gridTemplateColumns: `repeat(${agents.length}, minmax(72px, 1fr))` }"
        @keydown="onAgentsKey"
      >
        <span
          v-for="(f, i) in filledAt"
          :key="`l${i}`"
          class="hr-line pointer-events-none absolute top-[18px] h-0.5 rounded-sm"
          :style="{ left: `calc(${((i + 0.5) / agents.length) * 100}% + ${TILE / 2 + 6}px)`, width: `calc(${100 / agents.length}% - ${TILE + 12}px)` }"
          aria-hidden="true"
        >
          <span class="hr-fill absolute inset-y-0 left-0" :data-on="f !== null || undefined" />
          <span v-if="f !== null" :key="f" class="hr-spark hr-spark--first" />
          <span v-if="f !== null" class="hr-spark hr-spark--idle" :data-paused="!playing || undefined" :style="{ animationDelay: `${2.4 + i * 0.7}s` }" />
        </span>
        <button
          v-for="(a, i) in agents"
          :key="a.id"
          ref="agentEls"
          type="button"
          class="hr-agent relative flex min-w-0 flex-col items-center rounded-[7px] outline-none"
          :data-state="stateOf(i)"
          :tabindex="i === focusIndex ? 0 : -1"
          :aria-label="`${a.name}${a.role ? `, ${a.role}` : ''}${a.model ? `, ${a.model}` : ''} – ${stateLabel(stateOf(i))}`"
          :aria-expanded="openIndex === i"
          :aria-controls="`${uid}-card`"
          @click="openCard(i)"
          @focus="focusIndex = i"
        >
          <span
            :key="stateOf(i) === 'working' ? `w${holderIndex}` : 'idle'"
            class="hr-tile flex size-[38px] items-center justify-center rounded-[9px]"
            :style="{ color: stateOf(i) === 'waiting' ? undefined : color(i) }"
          >
            <AgentMark :id="a.id" color="currentColor" :size="16" :working="stateOf(i) === 'working' && !finished" />
          </span>
          <span class="hr-name mt-2.5 max-w-full truncate px-1 text-xs leading-4 text-default" :title="a.name">{{ a.name }}</span>
          <span v-if="a.role" class="max-w-full truncate px-1 text-xs leading-4 text-dimmed">{{ a.role }}</span>
        </button>
      </div>
    </div>

    <ol
      ref="log"
      aria-label="Handoff log"
      tabindex="0"
      class="hr-log m-0 mt-2 list-none overflow-y-auto overscroll-contain p-0 outline-none"
      :style="{ height: `${LINES * LINE_H}px` }"
    >
      <li
        v-for="(e, k) in past"
        :key="`${e.at}-${k}`"
        class="hr-entry flex h-8 items-center gap-2.5 px-4"
      >
        <span
          class="hr-logo flex size-5 shrink-0 items-center justify-center overflow-hidden rounded-md"
          :style="{ color: color(Math.max(0, indexOf(e.to ?? e.agent))) }"
          :data-quiet="!e.to && !e.end && !e.logo || undefined"
          aria-hidden="true"
        >
          <slot name="logo" :event="e">
            <UIcon v-if="e.logo" :name="e.logo" :class="e.logoFill ? 'size-5' : 'size-3'" :style="{ color: e.logoColor }" />
            <AgentMark v-else :id="e.to ?? e.agent" color="currentColor" :size="12" />
          </slot>
        </span>
        <span class="min-w-0 flex-1 truncate">
          <template v-if="e.end">
            <span class="hr-end mr-1.5 rounded px-1.5 py-px text-xs font-medium" :data-end="e.end">{{ e.text }}</span>
            <span v-if="e.note" class="text-dimmed">{{ e.note }}</span>
          </template>
          <template v-else-if="e.to">
            <span class="text-default">{{ agents[indexOf(e.agent)]?.name ?? e.agent }}</span>
            <span class="hr-faint mx-1" aria-label="to">→</span>
            <span class="text-default">{{ agents[indexOf(e.to)]?.name ?? e.to }}</span>
            <span class="ml-1 text-dimmed">{{ e.text }}</span>
          </template>
          <template v-else>
            {{ e.text }}
            <span v-if="e.note" class="text-dimmed">{{ e.note }}</span>
          </template>
        </span>
        <span class="shrink-0 text-xs leading-4 text-dimmed tabular-nums">{{ seconds(e.at) }}</span>
      </li>
    </ol>

    <footer class="hr-foot mt-2 flex h-11 shrink-0 items-center gap-3 pr-2 pl-4">
      <span class="flex min-w-0 flex-1 items-center gap-2">
        <template v-if="endEvent">
          <span class="hr-end shrink-0 rounded px-1.5 py-px text-xs font-medium" :data-end="endEvent.end">{{ endEvent.end === 'failed' ? 'Failed' : 'Approved' }}</span>
          <span class="truncate">in {{ seconds(endEvent.at) }} · {{ handoffs }} {{ handoffs === 1 ? 'handoff' : 'handoffs' }}</span>
        </template>
        <template v-else-if="agents[holderIndex]">
          <span class="flex shrink-0" :style="{ color: color(holderIndex) }">
            <AgentMark :id="agents[holderIndex]!.id" color="currentColor" :size="12" :working="playing || controlled" />
          </span>
          <span class="shrink-0 text-default">{{ agents[holderIndex]!.name }}</span>
          <span v-if="doing" class="hr-faint shrink-0">·</span>
          <span class="truncate">{{ doing }}</span>
        </template>
      </span>
      <span v-if="!controlled" class="flex shrink-0 items-center gap-1">
        <button type="button" class="hr-icon flex size-7 items-center justify-center rounded-md" aria-label="Restart" title="Restart" @click="restart">
          <UIcon name="i-lucide-rotate-ccw" class="size-4" />
        </button>
        <button
          type="button"
          class="hr-btn flex h-7 items-center gap-1.5 rounded-md pr-2.5 pl-1.5 font-medium text-highlighted"
          @click="finished ? restart() : playing ? pause() : play()"
        >
          <UIcon :name="finished ? 'i-lucide-rotate-ccw' : playing ? 'i-lucide-pause' : 'i-lucide-play'" class="hr-dim size-4" />
          {{ finished ? 'Replay' : playing ? 'Pause' : 'Resume' }}
        </button>
      </span>
    </footer>

    <div class="sr-only" aria-live="polite">{{ announce }}</div>

    <div
      :id="`${uid}-card`"
      ref="cardEl"
      popover="manual"
      role="dialog"
      :aria-label="openAgent?.name"
      class="hr-card m-0 w-[232px] rounded-[10px] p-3 text-[13px] leading-5 text-muted"
      :data-above="cardPos.above || undefined"
      :style="{ left: `${cardPos.left}px`, top: `${cardPos.top}px` }"
    >
      <template v-if="openAgent && openIndex !== null">
        <div class="flex items-center gap-2.5">
          <span class="hr-tile flex size-8 shrink-0 items-center justify-center rounded-lg" :style="{ color: color(openIndex) }">
            <AgentMark :id="openAgent.id" color="currentColor" :size="14" />
          </span>
          <span class="flex min-w-0 flex-col">
            <span class="truncate font-medium text-highlighted">{{ openAgent.name }}</span>
            <span class="truncate text-xs leading-4 text-dimmed">{{ [openAgent.role, openAgent.model].filter(Boolean).join(' · ') }}</span>
          </span>
        </div>
        <p class="m-0 mt-2.5 text-xs leading-[18px]">
          <span class="text-default">{{ stateOf(openIndex) === 'working' ? 'Has the baton' : stateOf(openIndex) === 'done' ? 'Handed on' : 'Waiting' }}</span>
          <template v-if="stateOf(openIndex) === 'working' && doing"> · {{ doing }}</template>
          <template v-else-if="openSteps"> · {{ openSteps }} {{ openSteps === 1 ? 'step' : 'steps' }}</template>
        </p>
        <div class="mt-3 flex justify-end gap-1.5">
          <button v-if="!controlled" type="button" class="hr-btn h-7 rounded-md px-2.5 text-xs font-medium text-highlighted" @click="jumpTo(openIndex)">Jump to</button>
          <button ref="closeBtn" type="button" class="hr-btn h-7 rounded-md px-2.5 text-xs font-medium text-highlighted" @click="closeCard()">Close</button>
        </div>
      </template>
    </div>
  </section>
</template>

<style>
.hr {
  --ui-hr-c0: rgb(0 96 226 / 0.78);
  --ui-hr-c1: #a651f0;
  --ui-hr-c2: #f28a2e;
  --ui-hr-c3: #3fb872;
  --ui-hr-c4: #ee3e9e;
  --ui-hr-c5: #e8b000;
  --ui-hr-c6: #14b8a6;
  --ui-hr-c7: #8e8e93;
  --ui-hr-link: #83c7fe;
  --ui-hr-head: #0090fe;
  --ui-hr-ok: #1e8a4f;
  --ui-hr-fail: #d93025;
  --ui-text-highlighted: #000;
  --ui-text: rgb(0 0 0 / 0.88);
  --ui-text-muted: rgb(0 0 0 / 0.61);
  --ui-text-dimmed: rgb(0 0 0 / 0.45);
  --ui-bg: #fff;
  --hr-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 2px 4px rgb(0 0 0 / 0.05);
  --hr-hair: rgb(0 0 0 / 0.06);
  --hr-ease: cubic-bezier(0.22, 1, 0.36, 1);
  box-shadow: var(--hr-ring);
}
.dark .hr {
  --ui-hr-c0: #4fb0fe;
  --ui-hr-c1: #b98af0;
  --ui-hr-c2: #f5a35c;
  --ui-hr-c3: #5fd08f;
  --ui-hr-link: #1d6fc0;
  --ui-hr-head: #4fb0ff;
  --ui-hr-ok: #5fd08f;
  --ui-hr-fail: #ff8c7a;
  --ui-text-highlighted: #fff;
  --ui-text: rgb(255 255 255 / 0.9);
  --ui-text-muted: rgb(255 255 255 / 0.62);
  --ui-text-dimmed: rgb(255 255 255 / 0.46);
  --ui-bg: #1c1c1e;
  --hr-ring: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --hr-hair: rgb(255 255 255 / 0.07);
  -webkit-font-smoothing: antialiased;
}
.hr-lane { box-shadow: inset 0 -0.5px 0 var(--hr-hair); scrollbar-width: none; }
.hr-foot { box-shadow: inset 0 0.5px 0 var(--hr-hair); }
.hr-faint { color: rgb(0 0 0 / 0.27); }
.dark .hr-faint { color: rgb(255 255 255 / 0.3); }
.hr-dim { color: var(--ui-text-dimmed); }

.hr-tile { background: var(--ui-bg); box-shadow: var(--hr-ring); color: rgb(0 0 0 / 0.27); }
.dark .hr-tile { background: #232325; color: rgb(255 255 255 / 0.3); }
.hr-agent { transition: opacity 300ms ease; }
.hr-agent:focus-visible .hr-tile { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.hr-agent[data-state="waiting"] { opacity: 0.45; }
.hr-agent[data-state="working"] .hr-tile { animation: hr-bounce 520ms var(--hr-ease); }
.hr-agent[data-state="working"] .hr-name {
  color: transparent;
  background: linear-gradient(90deg, var(--ui-text) 0, var(--ui-text) 40%, rgb(0 0 0 / 0.27) 50%, var(--ui-text) 60%, var(--ui-text) 100%) 0 0 / 300% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  animation: hr-shimmer 2.2s linear infinite;
}
.dark .hr-agent[data-state="working"] .hr-name {
  background-image: linear-gradient(90deg, var(--ui-text) 0, var(--ui-text) 40%, rgb(255 255 255 / 0.3) 50%, var(--ui-text) 60%, var(--ui-text) 100%);
}

.hr-line { background: rgb(0 0 0 / 0.1); overflow: hidden; }
.dark .hr-line { background: rgb(255 255 255 / 0.1); }
.hr-fill { width: 0; background: var(--ui-hr-link); transition: width 420ms var(--hr-ease); }
.hr-fill[data-on] { width: 100%; }
/* A line on the line: full at its head, nothing at its tail */
.hr-spark {
  position: absolute;
  inset-block: 0;
  left: -20px;
  width: 20px;
  border-radius: 2px;
  background: linear-gradient(90deg, transparent, var(--ui-hr-head));
  opacity: 0;
}
.hr-spark--first { animation: hr-run 520ms var(--hr-ease) forwards; }
.hr-spark--idle { animation: hr-idle 4.2s ease-in-out infinite; }
.hr-spark--idle[data-paused] { animation-play-state: paused; }

.hr-log { scrollbar-width: none; }
.hr-log:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: -2px; }
.hr-entry { animation: hr-in 260ms var(--hr-ease) backwards; }
.hr-logo { background: #fff; box-shadow: var(--hr-ring); }
.hr-logo[data-quiet] .hr-mark { opacity: 0.45; }
.dark .hr-logo { background: #2a2a2d; }
.hr-end { animation: hr-pop 260ms var(--hr-ease); }
.hr-end[data-end="approved"] { background: color-mix(in srgb, #5fc88a 18%, transparent); color: var(--ui-hr-ok); }
.hr-end[data-end="failed"] { background: color-mix(in srgb, #f04438 14%, transparent); color: var(--ui-hr-fail); }

.hr-icon { color: var(--ui-text-dimmed); }
.hr-icon:hover { background: rgb(0 0 0 / 0.04); color: var(--ui-text); }
.dark .hr-icon:hover { background: rgb(255 255 255 / 0.06); }
.hr-btn { background: var(--ui-bg); box-shadow: var(--hr-ring); }
.hr-btn:hover { background: color-mix(in srgb, var(--ui-text) 4%, var(--ui-bg)); }
.hr-icon:focus-visible, .hr-btn:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }

.hr-card {
  position: fixed;
  inset: auto;
  border: 0;
  background: var(--ui-bg);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.18), 0 2px 6px rgb(0 0 0 / 0.05);
  font-family: inherit;
}
.dark .hr-card { background: #232326; box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6); }
.hr-card:popover-open { animation: hr-lift 180ms var(--hr-ease); }
.hr-card[data-above]:popover-open { animation-name: hr-drop; }

@keyframes hr-bounce { 30% { transform: translateY(-4px); } 60% { transform: translateY(1px); } }
@keyframes hr-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes hr-run { 0% { opacity: 1; left: -20px; } 90% { opacity: 1; } 100% { opacity: 0; left: 100%; } }
@keyframes hr-idle { 0%, 70% { opacity: 0; left: -20px; } 72%, 88% { opacity: 1; } 90%, 100% { opacity: 0; left: 100%; } }
@keyframes hr-in { from { opacity: 0; transform: translateY(8px); } }
@keyframes hr-pop { from { transform: scale(0.85); opacity: 0; } }
@keyframes hr-lift { from { opacity: 0; transform: translateY(4px); } }
@keyframes hr-drop { from { opacity: 0; transform: translateY(-4px); } }
@media (prefers-reduced-motion: reduce) {
  .hr-tile, .hr-name, .hr-spark, .hr-entry, .hr-end, .hr-card:popover-open { animation: none !important; }
  .hr-fill, .hr-agent { transition: none; }
}
</style>

<script lang="ts">
export type LaneTaskStatus = 'done' | 'running' | 'waiting' | 'failed'

export interface LaneAgent {
  id: string
  name: string
  model?: string
  /** Iconify name for the avatar tile – without it the initials show */
  avatar?: string
  /** Tint of the avatar icon */
  color?: string
}

/** An Iconify name, or one with a tint for single-colour brand icons */
export type LaneTool = string | { icon: string, color?: string }

export interface LaneTask {
  id: string
  agentId: string
  title: string
  status: LaneTaskStatus
  /** Epoch ms */
  start: number
  /** Epoch ms – without it the block reaches "now" */
  end?: number
  /** Id of the next agent's task this one hands over to */
  handoffTo?: string
  /** One sentence on what needs deciding, for a waiting task */
  ask?: string
  /** Two or three short points on what got done */
  summary?: string[]
  /** Up to three apps it works in */
  tools?: LaneTool[]
}

const MIN = 60_000

function initials(name: string) {
  return name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase()
}
function dur(ms: number) {
  const m = Math.max(0, Math.round(ms / MIN))
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`
}
function toolOf(t: LaneTool) {
  return typeof t === 'string' ? { icon: t, color: undefined } : t
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

export interface AgentLanesProps {
  agents: LaneAgent[]
  tasks: LaneTask[]
  /** How much time the lanes show, in ms */
  span?: number
  /** A clock you control – otherwise real time, every second */
  now?: number
  /** Approve on a waiting task – without handlers the lanes change the status themselves */
  onApprove?: (task: LaneTask) => void
  onReject?: (task: LaneTask) => void
  /** Shows an Open link in the tooltip of a block that doesn't wait */
  onOpen?: (task: LaneTask) => void
  title?: string
  /** An agent's id: its lane stays, the others fade back */
  highlight?: string | null
  /** Keeps "0 running" in the header instead of hiding it */
  showZeroRunning?: boolean
  /** Width of the names column in px */
  nameWidth?: number
}

const props = withDefaults(defineProps<AgentLanesProps>(), {
  span: 30 * MIN,
  title: 'Agents',
  highlight: null,
  nameWidth: 168,
})
const faded = (id: string) => (props.highlight != null && props.highlight !== id) || undefined

const clock = ref(props.now ?? Date.now())
const nowMs = computed(() => props.now ?? clock.value)
let timer: ReturnType<typeof setInterval> | undefined

// Without handlers the lanes keep their own changes
const local = ref<Record<string, Partial<LaneTask>>>({})
const all = computed(() => props.tasks.map(t => ({ ...t, ...local.value[t.id] })))
watch(() => props.tasks, () => (local.value = {}))

const LANE_H = 48
const MIN_W = 16
const FADE = 40
// Below this track width (also the container query in the styles) titles end in "…" and the flag shrinks to its icon
const NARROW = 500
const CHAR_W = 7

const track = ref<HTMLElement>()
const width = ref(0)
const mounted = ref(false)
// With a controlled clock the blocks are placed in the server render too; real time waits for the client
const placed = computed(() => mounted.value || props.now != null)
const from = computed(() => nowMs.value - props.span)
// Percent of the track, rounded so server and client agree
function pct(t: number) {
  return Math.round(((t - from.value) / props.span) * 100_000) / 1000
}
function place(t: LaneTask) {
  const l = pct(t.start)
  const r = pct(t.end ?? nowMs.value)
  return { left: l, width: r - l, gone: r < 0 }
}
// Blocks fade in over the first pixels of the track; per block, so open popovers stay unmasked.
// The track is a size container, so 1cqw is 1% of it and the mask needs no measuring.
function fade(t: LaneTask) {
  const l = place(t).left
  if (width.value ? (l * width.value) / 100 >= FADE : l >= 10) return undefined
  const g = `linear-gradient(to right, transparent calc(${-l} * 1cqw), #000 calc(${FADE}px - ${l} * 1cqw))`
  return { maskImage: g, WebkitMaskImage: g }
}
const ticks = computed(() => [1, 2, 3, 4, 5].map(k => ({ at: (k / 6) * 100, label: Math.round((props.span * (6 - k)) / 6 / MIN) })))

const lanes = computed(() => props.agents.map((a) => {
  const mine = all.value.filter(t => t.agentId === a.id)
  const busy = mine.some(t => (t.status === 'running' || t.status === 'waiting') && !t.end)
  const waiting = mine.some(t => t.status === 'waiting')
  return { agent: a, tasks: mine.filter(t => !place(t).gone), tag: waiting ? 'needs' : busy ? null : 'idle' }
}))
const compact = computed(() => width.value > 0 && width.value < NARROW)
// On narrow tracks a title that doesn't fit its block moves next to it when there is room before the next block
const outside = computed(() => {
  const room = new Map<string, number>()
  if (!compact.value || !placed.value) return room
  const px = (p: number) => (p * width.value) / 100
  for (const lane of lanes.value) {
    const list = [...lane.tasks].sort((a, b) => a.start - b.start)
    list.forEach((t, i) => {
      if (t.status === 'waiting') return
      const p = place(t)
      const need = t.title.length * CHAR_W
      const inner = Math.max(MIN_W, px(p.width)) - 16 - (t.tools?.length ? Math.min(3, t.tools.length) * 16 + 2 : 0)
      if (inner >= need) return
      const next = list[i + 1]
      const free = px((next ? place(next).left : 100) - (p.left + p.width)) - 12
      if (free >= need) room.set(t.id, Math.min(free, need + 16))
    })
  }
  return room
})
const running = computed(() => all.value.filter(t => t.status === 'running' && !t.end).length)
const needs = computed(() => all.value.filter(t => t.status === 'waiting').length)

// Hand-off curves: from the end of one block to the start of the next agent's block, in percent across
const curves = computed(() => {
  if (!placed.value) return []
  const laneOf = new Map(props.agents.map((a, i) => [a.id, i]))
  const out: { id: string, d: string }[] = []
  for (const t of all.value) {
    const to = t.handoffTo && all.value.find(x => x.id === t.handoffTo)
    if (!to) continue
    const a = laneOf.get(t.agentId)
    const b = laneOf.get(to.agentId)
    if (a == null || b == null) continue
    const x1 = pct(t.end ?? nowMs.value)
    const x2 = pct(to.start)
    const y1 = a * LANE_H + LANE_H / 2
    const y2 = b * LANE_H + LANE_H / 2
    const k = 2.4
    out.push({ id: t.id, d: `M${x1} ${y1} C${x1 + k} ${y1} ${x2 - k} ${y2} ${x2} ${y2}` })
  }
  return out
})

const openId = ref<string | null>(null)
const openTask = computed(() => all.value.find(t => t.id === openId.value))
function toggle(t: LaneTask) {
  openId.value = openId.value === t.id ? null : t.id
  if (openId.value && t.status === 'waiting') nextTick(() => document.getElementById(`aln-approve-${t.id}`)?.focus())
}
function close() {
  const id = openId.value
  openId.value = null
  if (id) nextTick(() => document.getElementById(`aln-block-${id}`)?.focus())
}
function approve(t: LaneTask) {
  if (props.onApprove) props.onApprove(t)
  else local.value = { ...local.value, [t.id]: { status: 'running' } }
  close()
}
function reject(t: LaneTask) {
  if (props.onReject) props.onReject(t)
  else local.value = { ...local.value, [t.id]: { status: 'failed', end: nowMs.value } }
  close()
}
function onDocDown(e: PointerEvent) {
  if (openId.value && !(e.target as HTMLElement).closest?.('[data-aln-pop],[data-aln-block]')) openId.value = null
}

let ro: ResizeObserver | undefined
onMounted(() => {
  mounted.value = true
  clock.value = Date.now()
  timer = setInterval(() => (clock.value = Date.now()), 1000)
  document.addEventListener('pointerdown', onDocDown)
  if (track.value && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(([e]) => (width.value = e?.contentRect.width ?? 0))
    ro.observe(track.value)
  }
})
onBeforeUnmount(() => {
  clearInterval(timer)
  ro?.disconnect()
  document.removeEventListener('pointerdown', onDocDown)
})

const statusWord: Record<LaneTaskStatus, string> = { done: 'done', running: 'running', waiting: 'waiting for you', failed: 'failed' }
function label(a: LaneAgent, t: LaneTask) {
  return `${a.name}: ${t.title}, ${statusWord[t.status]}, ${dur((t.end ?? nowMs.value) - t.start)}`
}
</script>

<template>
  <section class="aln @container w-full min-w-0 rounded-[10px] text-[13px] leading-5" @keydown.esc="close">
    <span class="sr-only" role="status" aria-live="polite">{{ needs }} {{ needs === 1 ? 'task needs' : 'tasks need' }} you</span>

    <header class="aln-bar flex items-center gap-2.5 px-4 py-3.5">
      <span class="grid size-4 shrink-0 place-items-center" aria-hidden="true">
        <svg viewBox="0 0 14 14" class="size-3.5" fill="currentColor">
          <path d="M7 1.2Q7.5 5.5 11.8 6 7.5 6.5 7 10.8 6.5 6.5 2.2 6 6.5 5.5 7 1.2Z" />
          <circle cx="11.6" cy="11.6" r="1.1" opacity="0.55" />
        </svg>
      </span>
      <h3 class="aln-strong m-0 text-[13px] leading-5 font-medium">
        {{ title }}
      </h3>
      <span class="flex min-w-0 flex-1 gap-3 overflow-hidden text-xs leading-4">
        <span v-if="running || showZeroRunning" class="aln-dim aln-dot inline-flex items-center gap-1.5 whitespace-nowrap">{{ running }} running</span>
        <span v-if="needs" class="aln-warn aln-dot aln-dot-pulse inline-flex items-center gap-1.5 whitespace-nowrap">{{ needs }} {{ needs === 1 ? 'needs' : 'need' }} you</span>
      </span>
      <span class="aln-pill shrink-0 rounded-md px-2 py-0.5 text-xs leading-4 font-medium @max-[360px]:hidden">Last {{ Math.round(span / MIN) }}m</span>
    </header>

    <div class="aln-body grid grid-cols-[var(--aln-names)_1fr] pt-[26px] pr-4 pb-3 @max-[520px]:grid-cols-[48px_1fr]" :style="{ '--aln-names': `${nameWidth}px` }">
      <!-- Names -->
      <ul class="m-0 list-none p-0">
        <li v-for="lane in lanes" :key="lane.agent.id" class="aln-fade flex items-center gap-2.5 ps-4" :data-faded="faded(lane.agent.id)" :style="{ height: `${LANE_H}px` }">
          <span class="aln-avatar grid size-6 shrink-0 place-items-center rounded-md text-[10px] font-semibold">
            <slot name="avatar" :agent="lane.agent">
              <UIcon v-if="lane.agent.avatar" :name="lane.agent.avatar" class="size-3.5" :style="lane.agent.color ? { color: lane.agent.color } : undefined" />
              <template v-else>{{ initials(lane.agent.name) }}</template>
            </slot>
          </span>
          <span class="min-w-0 @max-[520px]:hidden">
            <span class="flex items-center">
              <span class="aln-name truncate font-medium">{{ lane.agent.name }}</span>
              <span class="aln-state grid shrink-0" :data-on="lane.tag ? '' : undefined">
                <span class="min-w-0 overflow-hidden">
                  <span
                    class="block rounded px-1.5 text-[11px] leading-4 font-medium whitespace-nowrap"
                    :class="lane.tag === 'needs' ? 'aln-warn aln-warn-bg' : 'aln-soft aln-pill'"
                  >{{ lane.tag === 'needs' ? 'Needs you' : 'Idle' }}</span>
                </span>
              </span>
            </span>
            <span v-if="lane.agent.model" class="aln-dim block truncate text-xs leading-4">{{ lane.agent.model }}</span>
          </span>
        </li>
      </ul>

      <!-- Timeline -->
      <div ref="track" class="aln-track relative" :style="{ height: `${LANE_H * lanes.length}px` }">
        <span v-for="tk in ticks" :key="tk.at" class="aln-tick pointer-events-none absolute inset-y-0" :style="{ left: `${tk.at}%` }" aria-hidden="true">
          <span class="aln-faint absolute -top-5 left-0 -translate-x-1/2 text-[11px] leading-[14px] whitespace-nowrap tabular-nums">−{{ tk.label }}m</span>
        </span>
        <span class="aln-info aln-info-bg absolute -top-5 right-0 rounded px-[5px] text-[10px] leading-[14px] font-medium">now</span>

        <div class="aln-clip absolute inset-0">
          <svg class="pointer-events-none absolute inset-0 size-full overflow-visible" :viewBox="`0 0 100 ${LANE_H * lanes.length}`" preserveAspectRatio="none" aria-hidden="true">
            <path v-for="c in curves" :key="c.id" class="aln-curve" :d="c.d" fill="none" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" />
          </svg>

          <ul
            v-for="(lane, li) in lanes"
            :key="lane.agent.id"
            class="aln-fade absolute inset-x-0 m-0 list-none p-0"
            :class="openTask?.agentId === lane.agent.id && 'z-10'"
            :data-faded="faded(lane.agent.id)"
            :style="{ top: `${li * LANE_H}px`, height: `${LANE_H}px` }"
            :aria-label="lane.agent.name"
          >
            <li
              v-for="t in (placed ? lane.tasks : [])"
              :key="t.id"
              class="absolute top-2.5 h-7"
              :style="{ left: `${place(t).left}%`, width: `max(${MIN_W}px, ${place(t).width}%)` }"
            >
              <button
                :id="`aln-block-${t.id}`"
                type="button"
                data-aln-block
                class="aln-block relative flex size-full cursor-pointer items-center gap-1.5 overflow-hidden rounded-md px-2 text-left text-xs leading-4 font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                :data-status="t.status"
                :data-live="!t.end && t.status === 'running' ? '' : undefined"
                :style="fade(t)"
                :aria-label="label(lane.agent, t)"
                :title="compact ? t.title : undefined"
                :aria-expanded="openId === t.id"
                :aria-haspopup="t.status === 'waiting' ? 'dialog' : undefined"
                @click="toggle(t)"
              >
                <span v-if="t.tools?.length" class="aln-tools flex shrink-0 gap-1">
                  <UIcon v-for="(tool, i) in t.tools.slice(0, 3)" :key="i" :name="toolOf(tool).icon" class="size-3 shrink-0" :style="toolOf(tool).color ? { color: toolOf(tool).color } : undefined" />
                </span>
                <span v-if="!outside.has(t.id)" class="aln-title min-w-0 overflow-hidden">{{ t.title }}</span>
              </button>
              <span
                v-if="outside.has(t.id)"
                class="aln-dim pointer-events-none absolute top-1/2 left-full ms-1.5 -translate-y-1/2 truncate text-xs leading-4 font-medium whitespace-nowrap"
                :style="{ maxWidth: `${outside.get(t.id)}px` }"
                aria-hidden="true"
              >{{ t.title }}</span>
              <span v-if="t.status === 'waiting'" class="aln-flag aln-warn pointer-events-none absolute top-1/2 right-1 flex h-[18px] -translate-y-1/2 items-center gap-1 rounded px-1.5 text-[11px] leading-[18px] font-medium">
                <svg viewBox="0 0 12 12" class="size-3" fill="currentColor" aria-hidden="true"><path d="M6 1.8 10.8 10H1.2Z" /></svg><span class="aln-flag-text">Needs you</span>
              </span>

              <div
                v-if="openTask && openTask.id === t.id"
                data-aln-pop
                :role="t.status === 'waiting' ? 'dialog' : 'tooltip'"
                :aria-label="t.status === 'waiting' ? `Decision: ${t.title}` : undefined"
                class="aln-pop absolute z-20 text-[12.5px] shadow-lg"
                :class="[
                  li >= lanes.length / 2 ? 'bottom-full mb-1.5' : 'top-full mt-1.5',
                  t.status === 'waiting' ? 'w-74 max-w-[calc(var(--aln-cw)*0.8)] rounded-[10px] bg-default p-4 text-[13px] text-muted ring ring-default' : 'w-64 rounded-lg bg-inverted p-3 text-inverted',
                  place(t).left + place(t).width / 2 > 60 ? 'end-0' : 'start-0',
                ]"
              >
                <template v-if="t.status === 'waiting'">
                  <p class="m-0 font-medium text-highlighted">
                    {{ t.title }}
                  </p>
                  <p class="m-0 mt-1">
                    {{ t.ask ?? 'This task waits for a decision.' }}
                  </p>
                  <div class="mt-3 flex justify-end gap-2">
                    <UButton label="Reject" color="neutral" variant="outline" size="sm" @click="reject(t)" />
                    <UButton :id="`aln-approve-${t.id}`" label="Approve" color="neutral" size="sm" @click="approve(t)" />
                  </div>
                </template>
                <template v-else>
                  <p class="m-0 flex items-baseline gap-2 font-medium">
                    <span class="min-w-0 flex-1 truncate">{{ t.title }}</span>
                    <span class="shrink-0 font-normal opacity-60">{{ dur((t.end ?? nowMs) - t.start) }}</span>
                  </p>
                  <ul v-if="t.summary?.length" class="m-0 mt-1.5 grid list-disc gap-0.5 ps-4 opacity-80">
                    <li v-for="(s, i) in t.summary" :key="i">
                      {{ s }}
                    </li>
                  </ul>
                  <button v-if="onOpen" type="button" class="mt-2 inline-flex cursor-pointer items-center gap-1 font-medium underline-offset-2 hover:underline" @click="onOpen(t)">
                    Open <UIcon name="i-lucide-arrow-up-right" class="size-3" />
                  </button>
                </template>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </section>
</template>

<style>
.aln {
  --aln-fg: var(--ui-text-highlighted);
  --aln-card: var(--ui-bg);
  --aln-line: color-mix(in srgb, var(--aln-fg) 6%, transparent);
  --aln-fill: color-mix(in srgb, var(--aln-fg) 5%, transparent);
  --aln-pill: color-mix(in srgb, var(--aln-fg) 6%, transparent);
  --aln-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 2px rgb(0 0 0 / 0.1);
  --aln-info: rgb(0 109 203 / 0.95);
  --aln-info-bg: rgb(0 143 245 / 0.1);
  --aln-info-edge: rgb(0 96 226 / 0.5);
  --aln-spark: rgb(0 96 226 / 0.77);
  --aln-warn: #b25e00;
  --aln-warn-bg: rgb(255 156 0 / 0.16);
  --aln-error: rgb(215 36 0 / 0.86);
  --aln-error-bg: rgb(245 43 0 / 0.094);
  background: var(--aln-card);
  box-shadow: var(--aln-shadow);
  color: color-mix(in srgb, var(--aln-fg) 62%, transparent);
}
.dark .aln {
  --aln-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --aln-line: color-mix(in srgb, var(--aln-fg) 8%, transparent);
  --aln-fill: color-mix(in srgb, var(--aln-fg) 6%, transparent);
  --aln-pill: color-mix(in srgb, var(--aln-fg) 8%, transparent);
  --aln-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --aln-info: #4fb0fe;
  --aln-info-bg: rgb(0 119 255 / 0.227);
  --aln-info-edge: rgb(79 176 254 / 0.6);
  --aln-warn: #ffb35c;
  --aln-warn-bg: rgb(251 106 0 / 0.145);
  --aln-error: #ff8a7a;
  --aln-error-bg: rgb(255 53 35 / 0.17);
}
.aln-bar { border-bottom: 1px solid var(--aln-line); color: var(--aln-spark); }
.aln-strong { color: var(--aln-fg); }
.aln-name { color: color-mix(in srgb, var(--aln-fg) 89%, transparent); }
.aln-soft { color: color-mix(in srgb, var(--aln-fg) 62%, transparent); }
.aln-dim { color: color-mix(in srgb, var(--aln-fg) 45%, transparent); }
.aln-faint { color: color-mix(in srgb, var(--aln-fg) 28%, transparent); }
.aln-pill { background: var(--aln-pill); color: color-mix(in srgb, var(--aln-fg) 62%, transparent); }
.aln-info { color: var(--aln-info); }
.aln-info-bg { background: var(--aln-info-bg); }
.aln-warn { color: var(--aln-warn); }
.aln-warn-bg { background: var(--aln-warn-bg); }
.aln-avatar,
.aln-flag {
  background: var(--aln-card);
  box-shadow: var(--aln-shadow);
}
.aln-avatar,
.aln-tools { color: var(--aln-fg); }
.aln-dot::before {
  content: "";
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}
.aln-dim.aln-dot::before { background: var(--aln-info); }
.aln-dot-pulse::before,
.aln-flag { animation: aln-pulse 1.6s ease-in-out infinite; }

/* Name tags fold open and shut */
.aln-state {
  grid-template-columns: 0fr;
  opacity: 0;
  transition: grid-template-columns 0.32s, margin-left 0.32s, opacity 0.22s;
}
.aln-state[data-on] {
  grid-template-columns: 1fr;
  margin-left: 5px;
  opacity: 1;
  transition: grid-template-columns 0.32s, margin-left 0.32s, opacity 0.26s;
}

.aln-track::before {
  content: "";
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(transparent 0 47.5px, var(--aln-line) 47.5px 48px);
  pointer-events: none;
}
.aln-tick { border-left: 1px dashed var(--aln-line); }
.aln-clip { overflow-x: clip; container-type: inline-size; }
@container (max-width: 499px) {
  .aln-title { text-overflow: ellipsis; }
  .aln-block[data-status="waiting"] { padding-right: 28px; }
  .aln-flag { width: 20px; padding: 0; justify-content: center; }
  .aln-flag-text {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
}
/* The card's width, fixed here before the track becomes the nearest container */
@property --aln-cw { syntax: "<length>"; inherits: true; initial-value: 0px; }
.aln-body { --aln-cw: 100cqw; }
.aln-curve {
  stroke: var(--aln-info-edge);
  animation: aln-flow 0.9s linear infinite;
}

.aln-block {
  background: var(--aln-fill);
  color: color-mix(in srgb, var(--aln-fg) 62%, transparent);
  transition: background-color 0.3s, color 0.3s, filter 0.15s;
}
.aln-block:hover { filter: brightness(1.1); }
.aln-block[data-status="running"] { background: var(--aln-info-bg); color: var(--aln-info); }
.aln-block[data-status="waiting"] { background: var(--aln-warn-bg); color: var(--aln-warn); }
.aln-block[data-status="failed"] { background: var(--aln-error-bg); color: var(--aln-error); }
.aln-block[data-live] { box-shadow: inset -2px 0 0 var(--aln-info-edge); }
/* A light sweeps across live blocks */
.aln-block[data-live]::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.12), transparent) no-repeat;
  background-size: 50% 100%;
  animation: aln-shimmer 2.2s ease-in-out infinite;
  pointer-events: none;
}

.aln-fade { transition: opacity 0.25s ease; }
.aln-fade[data-faded] { opacity: 0.3; }
.aln-pop { animation: aln-pop 200ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
@keyframes aln-shimmer {
  from { background-position: -100% 0; }
  to { background-position: 200% 0; }
}
@keyframes aln-flow {
  to { stroke-dashoffset: -6; }
}
@keyframes aln-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.55; }
}
@keyframes aln-pop {
  from { opacity: 0; transform: translateY(-4px); }
  to { opacity: 1; transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  .aln *,
  .aln *::before,
  .aln *::after {
    animation: none !important;
    transition: none !important;
  }
}
</style>

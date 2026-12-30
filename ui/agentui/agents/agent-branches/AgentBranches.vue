<script lang="ts">
// Lane geometry in px
const AXIS_H = 30
const LANE_H = 52
const MID = 34
const BLOCK_TOP = 23
const LABEL_TOP = 2
const STEP = 6
const R = 10
const REACH = 18
const NODE_UP = 6
// Scene seconds the clock rests on the end before the next run
const REST = 2.6
// Scene seconds a fork or join line takes to draw in, the comet riding it, and the stagger between lanes
const DRAW_LINE = 1.7
const DRAW_COMET = 2.2
const DRAW_GAP = 0.1
// forksOf puts the join this far after the last sub-agent ends
const JOIN_LEAD = 0.8
// Stacked comet dashes in px: bright head, fading tail
const TAIL = [{ len: 12, w: 2.2, o: 1 }, { len: 24, w: 2, o: 0.55 }, { len: 40, w: 1.7, o: 0.25 }]
const POP: Keyframe[] = [{ transform: 'scale(0)', easing: 'cubic-bezier(0.32, 0.72, 0.24, 1)' }, { transform: 'scale(1)' }]
const REACHED = TAIL.at(-1)!.len
// Lane width up to which the card hides its names
const NARROW = 519
// Narrowest block
const LEAST = 14
// Real seconds things stand ready past the right edge before they slide in
const AHEAD = 0.25
// Ticks a second of the clock; numbers, bars and accessible values follow every n-th
const FPS = 8
const BAR_EVERY = 2
// Runs after which the coordinates start from zero again
const FAR = 40
</script>

<script setup lang="ts">
import { computed, h, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useTicker } from '../../../motion'
import AgentMark from './AgentMark.vue'
import BranchMeter from './BranchMeter.vue'
import { clock, forksOf, LEAD_TONE, PALETTE, tokens, type BranchAgent, type BranchTask } from './branches'
import { createRides, type Ride } from './ride'

export interface AgentBranchesProps {
  /** The run's name, in the bar */
  title?: string
  agents: BranchAgent[]
  tasks: BranchTask[]
  /** The run's length in seconds – the end of the last task by default */
  duration?: number
  /** Seconds the card shows – three quarters of the run by default */
  window?: number
  /** Where it opens – halfway into the first fork by default */
  startAt?: number
  /** Every agent's context window in tokens */
  contextLimit?: number
  /** How much faster than real time it plays */
  speed?: number
  /** Plays the run again and again; reduced motion keeps it still */
  autoPlay?: boolean
}

const props = withDefaults(defineProps<AgentBranchesProps>(), {
  contextLimit: 200_000,
  speed: 4,
  autoPlay: true,
})
const emit = defineEmits<{ time: [seconds: number] }>()

const lead = computed(() => props.agents.find(a => !a.parent) ?? props.agents[0])
const subCount = computed(() => props.agents.filter(a => a.parent).length)
const toneOf = computed(() => {
  const map = new Map<string, string>()
  let i = 0
  for (const a of props.agents) map.set(a.id, a.tone ?? (a === lead.value ? LEAD_TONE : PALETTE[i++ % PALETTE.length]!))
  return map
})
const tasksOf = computed(() => {
  const map = new Map<string, BranchTask[]>()
  for (const t of [...props.tasks].sort((a, b) => a.start - b.start)) map.set(t.agent, [...(map.get(t.agent) ?? []), t])
  return map
})
const endOf = (id: string) => {
  const a = props.agents.find(x => x.id === id)
  return a?.end ?? tasksOf.value.get(id)?.at(-1)?.end ?? a?.start ?? 0
}
const agentOf = (id: string) => props.agents.find(a => a.id === id)
const D = computed(() => props.duration ?? Math.max(1, ...props.tasks.map(t => t.end)) + 2)
const P = computed(() => D.value + REST)
const win = computed(() => props.window ?? D.value * 0.75)
const forks = computed(() => forksOf(props.agents, endOf))

/** Lanes are reused once free: lead on 0, every sub-agent on the lowest lane free while it runs */
const laneOf = computed(() => {
  const lanes = new Map<string, number>()
  if (lead.value) lanes.set(lead.value.id, 0)
  const busy: number[] = []
  for (const f of forks.value) {
    for (const id of f.agents) {
      let l = 1
      while ((busy[l] ?? -Infinity) > f.at) l++
      lanes.set(id, l)
      busy[l] = f.join
    }
  }
  return lanes
})
const laneCount = computed(() => Math.max(1, ...laneOf.value.values()) + 1)
const laneTop = (id: string) => (laneOf.value.get(id) ?? 0) * LANE_H
const mid = (id: string) => laneTop(id) + MID
const lanesH = computed(() => laneCount.value * LANE_H)

/* ---------- The clock ---------- */

const defaultStart = computed(() => {
  const f = forks.value[0]
  return f ? (f.at + f.join) / 2 : 0
})
// Global time keeps growing; each run is a copy offset by the period
const T = ref(props.startAt ?? defaultStart.value)
const playing = ref(false)
const reduced = ref(false)
function play() {
  if (!reduced.value) playing.value = true
}
function pause() {
  playing.value = false
}
const run = computed(() => Math.floor(T.value / P.value))
const local = computed(() => T.value - run.value * P.value)
const shown = computed(() => Math.min(local.value, D.value))

let lastEmitted = -1
// Throttled to 0.1 s steps, but the start and end of a run always go out
watch(shown, (s) => {
  if (Math.abs(s - lastEmitted) < 0.1 && s !== D.value && s !== 0) return
  lastEmitted = s
  emit('time', s)
})

const lanesEl = ref<HTMLElement>()
const layer = ref<HTMLElement>()
const width = ref(732)
const scale = computed(() => width.value / win.value)
// Everything sits at its place in the run, counted from `origin`; the layer slides it past
const origin = ref(Math.floor(T.value / P.value) * P.value)
const px = (t: number) => (t - origin.value) * scale.value
const slide = (t: number) => `translateX(${width.value - px(t)}px)`

const rides = createRides(() => props.speed)
const { vRide } = rides
const still = ref(T.value)
function carry() {
  if (!layer.value) return
  const end = origin.value + FAR * P.value
  rides.carry(layer.value, [{ transform: slide(origin.value) }, { transform: slide(end) }], origin.value, end, T.value)
}

/* Moments at which the picture changes other than by sliding on, within one run */
const moments = computed(() => {
  const ahead = AHEAD * props.speed
  const out = [-ahead, 0, D.value]
  for (const t of props.tasks) out.push(t.start - ahead, t.start, t.end, t.end + win.value + 4)
  for (const a of props.agents) if (a.parent) out.push(a.start ?? 0, endOf(a.id))
  for (const f of forks.value) {
    out.push(f.at - ahead, f.at, f.join, f.join + win.value + 60 / scale.value)
    for (let i = 0; i < f.agents.length; i++) {
      for (const from of [f.at, f.join - JOIN_LEAD]) out.push(from + i * DRAW_GAP - ahead, from + i * DRAW_GAP + DRAW_LINE, from + i * DRAW_GAP + 2 * DRAW_COMET)
    }
  }
  return out
})
const passed = (now: number) => moments.value.reduce((n, m) => n + Math.floor((now - m) / P.value), 0)
// The clock as of the last such moment, for what only changes then
const at = ref(T.value)
const barT = ref(T.value)
const ariaT = ref(T.value)
let beats = 0
function tick() {
  const now = rides.now()
  if (now == null) return
  T.value = now
  beats++
  const turned = passed(now) !== passed(at.value)
  if (turned) at.value = now
  if (turned || beats % BAR_EVERY === 0) barT.value = now
  if (beats % FPS === 0) ariaT.value = now
  if (now - origin.value > (FAR - 1) * P.value) origin.value = run.value * P.value
}
const onScreen = useTicker(lanesEl, tick, { fps: FPS, active: playing })
watch(() => playing.value && onScreen.value, on => rides.play(on))
// After the render, so that the new places and their animations start together
watch([origin, scale, P, () => props.speed], () => {
  at.value = still.value = T.value
  carry()
}, { flush: 'post' })
let ro: ResizeObserver | undefined
onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const el = lanesEl.value
  if (el) {
    width.value = el.clientWidth
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => (width.value = el.clientWidth))
      ro.observe(el)
    }
  }
  carry()
  if (props.autoPlay) play()
})
onBeforeUnmount(() => {
  ro?.disconnect()
  rides.stop()
})

/* ---------- What the window shows ---------- */

type Block = { key: string, agent: string, label: string, start: number, x: number, w: number, y: number, running: boolean, failed?: boolean, tool?: string, grow?: Ride, hold?: Ride, sweep?: Ride }
type Line = { key: string, d: string, color: string, agent: string, kind: 'rail' | 'wait' | 'curve' | 'idle', dash?: number, draw?: Ride }
type Comet = { key: string, d: string, color: string, fade: Ride, tail: Ride[] }
type Label = { key: string, agent: string, x: number, y: number, working: boolean }
type Badge = { key: string, x: number, y: number, text: string, done: boolean }

/** A running block uncovers its full width up to now; the label stays put and the sheen spans what shows */
function growing(s: number, e: number, w: number) {
  const hold = Math.min(1, (LEAST + 2) / scale.value / (e - s))
  const ride = (first: string, last: string): Ride => ({ from: s, to: e, frames: [{ transform: first }, { transform: first, offset: hold }, { transform: last }] })
  return {
    grow: ride(`translateX(${LEAST - w}px)`, 'translateX(0px)'),
    hold: ride(`translateX(${w - LEAST}px)`, 'translateX(0px)'),
    sweep: ride(`scaleX(${LEAST / w})`, 'scaleX(1)'),
  }
}
const dashes = (from: number, to: number, a: number, b: number): Ride => ({ from, to, frames: [{ strokeDashoffset: a }, { strokeDashoffset: b }] })

const scene = computed(() => {
  const now = at.value
  const soon = now + AHEAD * props.speed
  const left = now - win.value - 4
  const x = px
  const blocks: Block[] = []
  const lines: Line[] = []
  const comets: Comet[] = []
  const labels: Label[] = []
  const badges: Badge[] = []
  const nodes: { key: string, x: number, y: number, color: string, pop?: Ride }[] = []
  const leadId = lead.value?.id
  if (!leadId) return { blocks, lines, comets, labels, badges, nodes }
  const leadTone = toneOf.value.get(leadId)!
  const seg = (key: string, a: number, b: number, y: number, kind: Line['kind'], color: string, agent: string) => {
    if (b > a && b > left && a < soon) lines.push({ key, d: `M${x(a)} ${y}H${x(b)}`, color, agent, kind })
  }
  // A line that draws itself in, with a comet at its head
  const drawn = (key: string, d: string, len: number, from: number, color: string, agent: string) => {
    if (from > soon) return
    const drawing = now < from + DRAW_LINE
    lines.push({ key, d, color, agent, kind: 'curve', dash: drawing ? len : undefined, draw: drawing ? dashes(from, from + DRAW_LINE, len, 0) : undefined })
    const to = from + DRAW_COMET * (1 + REACHED / len)
    if (now >= to) return
    const way = len + REACHED
    comets.push({
      key, d, color,
      fade: { from, to, frames: [{ opacity: 1 }, { opacity: 1, offset: Math.max(0, 1 - 30 / way) }, { opacity: 0 }] },
      tail: TAIL.map(s => dashes(from, to, s.len, s.len - way)),
    })
  }

  const nowRun = Math.floor(now / P.value)
  // The next run stands ready while this one rests
  for (const k of [nowRun - 1, nowRun, nowRun + 1]) {
    const o = k * P.value
    if (o > soon) continue
    const current = k === nowRun

    // The lead: solid while it works, dashed while it waits on a fork and while the run rests
    const waits = forks.value.filter(f => f.parent === leadId).map(f => [o + f.at, o + f.join] as const)
    let from = o
    for (const [a, b] of waits) {
      seg(`${k}:lead:${a}`, from, a, MID, 'rail', leadTone, leadId)
      seg(`${k}:leadw:${a}`, a, b, MID, 'wait', leadTone, leadId)
      from = b
    }
    seg(`${k}:lead:end`, from, o + D.value, MID, 'rail', leadTone, leadId)
    seg(`${k}:lead:rest`, o + D.value, o + P.value, MID, 'idle', leadTone, leadId)

    for (const t of props.tasks) {
      const s = o + t.start
      const e = o + t.end
      if (s > soon || e < left) continue
      const x0 = x(s) + 1
      const w = Math.max(x(e) - 1 - x0, LEAST)
      blocks.push({ key: `${k}:${t.id}`, agent: t.agent, label: t.label, start: s, x: x0, w, y: laneTop(t.agent) + BLOCK_TOP, running: now < e, failed: t.failed, tool: t.tool, ...(now < e && growing(s, e, w)) })
    }

    for (const f of forks.value) {
      const from = o + f.at
      if (from > soon || (now - o - f.join) * scale.value > width.value + 60) continue
      const m0 = mid(f.parent)
      const fx = x(from)
      const n = f.agents.length
      const enter = fx + STEP * (n - 1) + R + REACH
      const J = x(o + f.join)
      nodes.push({ key: `${k}:${f.parent}@${f.at}`, x: fx, y: m0 - NODE_UP, color: toneOf.value.get(f.parent)!, pop: reduced.value ? undefined : { from, to: from + 0.26 * props.speed, frames: POP } })
      // Deepest lane outermost on both sides, so no line crosses another lane
      const sorted = [...f.agents].sort((a, b) => (laneOf.value.get(b) ?? 0) - (laneOf.value.get(a) ?? 0))
      let back = 0
      sorted.forEach((id, i) => {
        const color = toneOf.value.get(id)!
        const y = mid(id)
        const tasks = tasksOf.value.get(id) ?? []
        const end = o + endOf(id)
        if (end <= now) back++
        const sx = fx + i * STEP
        drawn(`${k}:fork:${id}`, `M${sx} ${m0}V${y - R}Q${sx} ${y} ${sx + R} ${y}H${enter}`, y - m0 + enter - sx - R * 0.43, from + i * DRAW_GAP, color, id)

        const ex = x(end)
        if (ex > enter) lines.push({ key: `${k}:rail:${id}`, d: `M${enter} ${y}H${ex}`, color, agent: id, kind: 'rail' })
        const jx = J - i * STEP
        const bx = x(end)
        if (soon > end && jx - R > bx) lines.push({ key: `${k}:wait:${id}`, d: `M${bx} ${y}H${jx - R}`, color, agent: id, kind: 'wait' })
        // Join lines draw in as soon as the last sub-agent is back, ahead of the join itself
        const backAt = o + f.join - JOIN_LEAD
        if (soon >= backAt) {
          const cs = Math.max(bx, jx - R)
          drawn(`${k}:join:${id}`, `M${cs} ${y}Q${jx} ${y} ${jx} ${y - R}V${m0}`, y - m0 + jx - cs - R * 0.43, backAt + i * DRAW_GAP, color, id)
        }
        const first = o + (tasks[0]?.start ?? f.at)
        const working = current && now >= from && now < end
        labels.push({ key: `${k}:${id}`, agent: id, x: x(first) + 14, y: laneTop(id) + LABEL_TOP, working })
      })
      const done = now >= o + f.join
      badges.push({ key: `${k}:b:${f.at}`, x: J, y: m0 - NODE_UP, text: `${done ? n : back}/${n}`, done })
    }
  }
  return { blocks, lines, comets, labels, badges, nodes }
})

const ticks = computed(() => {
  const step = win.value > 90 ? 30 : win.value > 30 ? 15 : 5
  const out: { key: number, x: number, label: string }[] = []
  for (let s = step; s < win.value; s += step) out.push({ key: s, x: width.value - s * scale.value, label: `−${s}s` })
  return out
})

// Uncut once it fits, so a long block stops asking for new widths
function labelRoom(b: Block) {
  // Narrow cards hide the labels
  if (width.value < NARROW) return 0
  const most = b.label.length * 12
  return Math.max(0, Math.min(most, (T.value - b.start) * scale.value - 2 - LEAST - (b.tool ? 17 : 0)))
}
const RunningLabel = (p: { block: Block }) => h('span', { class: 'min-w-0 truncate @max-[559px]:hidden', style: { maxWidth: `${labelRoom(p.block).toFixed(1)}px` } }, p.block.label)
RunningLabel.props = ['block']
const ClockText = () => h('span', clock(shown.value))

/* ---------- Status and context ---------- */

const inRun = (t: number) => t - Math.floor(t / P.value) * P.value
const localAt = computed(() => inRun(at.value))

// A sub-agent is at work from its fork until its last task ends
const working = (id: string) => {
  const a = agentOf(id)
  return !!a?.parent && localAt.value >= (a.start ?? 0) && localAt.value < endOf(id)
}
const leadWorking = computed(() => !!lead.value && localAt.value < D.value && !props.agents.some(a => a.parent && working(a.id)))
const status = computed(() => {
  const n = props.agents.filter(a => a.parent && working(a.id)).length
  if (n) return `${n} sub-agent${n === 1 ? '' : 's'} at work`
  if (localAt.value >= D.value) return `Done · ${subCount.value} sub-agent${subCount.value === 1 ? '' : 's'}`
  return `${lead.value?.name ?? 'The lead'} at work`
})
const done = computed(() => localAt.value >= D.value)

function contextAt(a: BranchAgent, s: number) {
  if (a.parent && s < (a.start ?? 0)) return null
  let n = a.base ?? 0
  for (const t of tasksOf.value.get(a.id) ?? []) {
    if (s <= t.start) continue
    n += (t.tokens ?? 0) * Math.min(1, (s - t.start) / Math.max(0.001, t.end - t.start))
  }
  // A parent takes in the summaries its sub-agents hand back at the join
  for (const f of forks.value) {
    if (f.parent !== a.id || s < f.join) continue
    for (const id of f.agents) n += props.agents.find(x => x.id === id)?.summary ?? 0
  }
  return n
}
const context = computed(() => props.agents.map(a => ({
  agent: a,
  started: !a.parent || localAt.value >= (a.start ?? 0),
  working: a === lead.value ? leadWorking.value : working(a.id),
  tokensAt: (s: number) => contextAt(a, s),
})))
const time = () => inRun(T.value)
const barTime = () => inRun(barT.value)
const ariaTime = () => inRun(ariaT.value)

/* ---------- Announcements ---------- */

const announce = ref('')
watch(local, (s, prev) => {
  if (prev == null) return
  if (prev < D.value && s >= D.value) {
    announce.value = `${props.title ?? 'The run'} is done`
    return
  }
  for (const f of forks.value) {
    if (prev < f.join && s >= f.join) {
      const p = props.agents.find(a => a.id === f.parent)
      announce.value = `All ${f.agents.length} sub-agents of ${p?.name ?? 'the lead'} are back`
    }
  }
})

const hover = ref<string | null>(null)
const dim = (id: string) => !!hover.value && hover.value !== id
const nameOf = (id: string) => agentOf(id)?.name ?? id
const tabbable = (key: string) => key.startsWith(`${run.value}:`)
function labelFor(l: Label) {
  return `${nameOf(l.agent)}, ${l.working ? 'working' : 'done'}`
}
</script>

<template>
  <section class="abr @container relative min-w-0 text-[13px] leading-5 tabular-nums" :aria-label="title ?? 'Agent run'">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <div class="abr-card relative z-[1] overflow-hidden rounded-xl">
      <!-- Bar -->
      <header class="abr-bar flex h-[51px] items-center gap-2.5 py-3 pr-3 pl-4">
        <UIcon name="i-lucide-git-branch" class="abr-muted size-4 shrink-0" />
        <h3 v-if="title" class="abr-strong m-0 shrink-0 truncate text-[13px] leading-5 font-medium">
          {{ title }}
        </h3>
        <span class="abr-muted flex min-w-0 flex-1 items-center gap-1.5 text-xs leading-4 @max-[559px]:hidden">
          <span v-if="!done" class="abr-spin size-[9px] shrink-0 rounded-full" :data-paused="!playing || undefined" aria-hidden="true" />
          <span class="truncate">{{ status }}</span>
        </span>
        <span class="abr-clock shrink-0 rounded-md px-[7px] py-px text-xs leading-4 font-medium tabular-nums">
          <ClockText /> / {{ clock(D) }}
        </span>
        <button
          type="button"
          class="abr-muted abr-btn flex size-[26px] shrink-0 items-center justify-center rounded-[7px] outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
          :aria-label="playing ? 'Pause' : 'Play'"
          :disabled="reduced"
          @click="playing ? pause() : play()"
        >
          <span v-if="playing" class="flex size-3 items-center justify-center gap-[2px]" aria-hidden="true">
            <i class="h-[7px] w-[2px] rounded-[0.6px] bg-current" />
            <i class="h-[7px] w-[2px] rounded-[0.6px] bg-current" />
          </span>
          <UIcon v-else name="i-lucide-play" class="size-3" />
        </button>
      </header>

      <!-- Lanes -->
      <div class="relative px-5 pb-4" :style="{ paddingTop: `${AXIS_H}px` }">
        <div
          v-for="i in laneCount - 1"
          :key="`sep${i}`"
          class="abr-sep absolute inset-x-0 h-px"
          :style="{ top: `${AXIS_H + i * LANE_H - 1}px` }"
          aria-hidden="true"
        />
        <div ref="lanesEl" class="relative" :style="{ height: `${lanesH}px` }">
          <div class="absolute inset-0" aria-hidden="true">
            <template v-for="t in ticks" :key="t.key">
              <span class="abr-faint absolute -top-[22px] -translate-x-1/2 text-[11px] leading-[14px] tabular-nums" :style="{ left: `${t.x}px` }">{{ t.label }}</span>
              <i class="abr-tick absolute inset-y-0 w-0" :style="{ left: `${t.x}px` }" />
            </template>
          </div>

          <div class="absolute inset-0 overflow-hidden">
            <div class="abr-fade absolute inset-0">
              <div ref="layer" class="absolute inset-0" :style="{ transform: slide(still) }">
              <svg class="pointer-events-none absolute inset-0 overflow-visible" :width="width" :height="lanesH" aria-hidden="true">
                <g fill="none" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                  <path
                    v-for="l in scene.lines"
                    :key="l.key"
                    v-ride="l.draw"
                    :d="l.d"
                    :stroke="l.color"
                    :stroke-opacity="l.kind === 'curve' ? 0.55 : l.kind === 'wait' && l.agent === lead?.id ? 0.4 : 0.45"
                    :stroke-dasharray="l.dash != null ? `${l.dash} 100000` : l.kind === 'wait' || l.kind === 'idle' ? '2 4' : undefined"
                    class="transition-opacity duration-200"
                    :opacity="dim(l.agent) ? 0.25 : 1"
                  />
                  <g v-for="c in scene.comets" :key="c.key" v-ride="c.fade" :style="{ color: c.color }">
                    <path
                      v-for="(s, i) in TAIL"
                      :key="i"
                      v-ride="c.tail[i]"
                      :class="i === 0 && 'abr-comet'"
                      :d="c.d"
                      stroke="currentColor"
                      :stroke-width="s.w"
                      :stroke-opacity="s.o"
                      :stroke-dasharray="`${s.len} 100000`"
                      :stroke-dashoffset="s.len"
                    />
                  </g>
                </g>
              </svg>

              <span
                v-for="b in scene.blocks"
                :key="b.key"
                class="abr-block absolute flex h-[22px] items-center overflow-hidden rounded-md text-[11.5px] leading-4 font-medium whitespace-nowrap transition-opacity duration-200"
                :data-running="b.running || undefined"
                :class="dim(b.agent) && 'opacity-30'"
                :style="{ left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, '--c': b.failed ? 'var(--ui-error)' : toneOf.get(b.agent) }"
                :title="b.label"
                aria-hidden="true"
              >
                <span v-if="b.running" v-ride="b.grow" class="abr-grow absolute inset-0 overflow-hidden rounded-md">
                  <span v-ride="b.hold" class="abr-hold absolute inset-0 flex items-center gap-[5px] px-[7px]">
                    <UIcon v-if="b.tool" :name="b.tool" class="size-3 shrink-0" />
                    <RunningLabel :block="b" />
                  </span>
                  <span v-ride="b.sweep" class="abr-sweep absolute inset-0" />
                </span>
                <span v-else class="flex min-w-0 flex-1 items-center gap-[5px] px-[7px]">
                  <UIcon v-if="b.tool" :name="b.tool" class="size-3 shrink-0" />
                  <span class="min-w-0 truncate @max-[559px]:hidden">{{ b.label }}</span>
                </span>
              </span>

              <i
                v-for="m in scene.nodes"
                :key="m.key"
                v-ride="m.pop"
                class="abr-node absolute size-[9px] rounded-full"
                :style="{ left: `${m.x - 4.5}px`, top: `${m.y - 4.5}px`, '--c': m.color }"
                aria-hidden="true"
              />
              <span
                v-for="b in scene.badges"
                :key="b.key"
                class="abr-badge absolute h-4 -translate-x-1/2 rounded-[5px] px-[5px] text-[10.5px] leading-4 font-medium tabular-nums"
                :data-done="b.done || undefined"
                :style="{ left: `${b.x}px`, top: `${b.y - 8}px`, '--c': toneOf.get(lead?.id ?? '') }"
                aria-hidden="true"
              >{{ b.text }}</span>

              <button
                v-for="l in scene.labels"
                :key="l.key"
                type="button"
                class="abr-label absolute flex h-[18px] items-center gap-1.5 rounded-[5px] pr-1 pl-0.5 text-xs leading-[18px] font-medium whitespace-nowrap outline-none transition-opacity duration-200 focus-visible:ring-2 focus-visible:ring-primary"
                :class="dim(l.agent) && 'opacity-30'"
                :style="{ left: `${l.x}px`, top: `${l.y}px` }"
                :tabindex="tabbable(l.key) ? 0 : -1"
                :aria-label="labelFor(l)"
                @pointerenter="hover = l.agent"
                @pointerleave="hover = null"
                @focus="hover = l.agent"
                @blur="hover = null"
              >
                <AgentMark :id="l.agent" :mark="agentOf(l.agent)?.mark" :color="toneOf.get(l.agent)" :working="l.working && playing" />
                <span class="@max-[559px]:hidden">{{ nameOf(l.agent) }}</span>
              </button>
              </div>
            </div>

            <!-- The lead's name stays clear of the fade -->
            <button
              v-if="lead"
              type="button"
              class="abr-label abr-lead absolute flex h-[18px] items-center gap-1.5 rounded-[5px] pr-1.5 pl-0.5 text-xs leading-[18px] font-medium whitespace-nowrap outline-none transition-opacity duration-200 focus-visible:ring-2 focus-visible:ring-primary"
              :class="dim(lead.id) && 'opacity-30'"
              :style="{ left: '0px', top: `${LABEL_TOP}px` }"
              :aria-label="`${lead.name}, ${leadWorking ? 'working' : 'done'}`"
              @pointerenter="hover = lead.id"
              @pointerleave="hover = null"
              @focus="hover = lead.id"
              @blur="hover = null"
            >
              <AgentMark :id="lead.id" :mark="lead.mark" :color="toneOf.get(lead.id)" :working="leadWorking && playing" />
              <span class="@max-[559px]:hidden">{{ lead.name }}</span>
            </button>
          </div>

          <!-- Now -->
          <span class="abr-now-line absolute -top-1.5 bottom-0 w-0" :style="{ left: `${width - 1}px` }" aria-hidden="true" />
          <span class="abr-now absolute -top-[22px] -translate-x-1/2 rounded px-[5px] text-[10px] leading-[14px] font-medium" :style="{ left: `${width}px` }" aria-hidden="true">now</span>
        </div>
      </div>
    </div>

    <!-- Context -->
    <div class="abr-tray -mt-3.5 rounded-xl px-4 pt-6 pb-3">
      <div class="mb-1.5 flex items-center justify-between gap-3 text-[11px] leading-4">
        <span class="abr-text font-medium">Context</span>
        <span class="abr-muted">{{ tokens(contextLimit) }} window each</span>
      </div>
      <ul class="m-0 grid list-none grid-cols-2 gap-x-6 p-0 @max-[559px]:grid-cols-1">
        <li
          v-for="c in context"
          :key="c.agent.id"
          class="grid h-[22px] grid-cols-[14px_104px_minmax(0,1fr)_30px] items-center gap-2 transition-opacity duration-200"
          :class="[!c.started && 'opacity-45', dim(c.agent.id) && 'opacity-30']"
        >
          <AgentMark :id="c.agent.id" :mark="c.agent.mark" :color="toneOf.get(c.agent.id)" :working="c.working && playing" />
          <span class="abr-text truncate text-[11.5px]" :title="c.agent.name">{{ c.agent.name }}</span>
          <BranchMeter
            :name="c.agent.name"
            :color="toneOf.get(c.agent.id)"
            :limit="contextLimit"
            :tokens-at="c.tokensAt"
            :time="time"
            :bar-time="barTime"
            :spoken-time="ariaTime"
          />
        </li>
      </ul>
    </div>
  </section>
</template>

<style>
.abr {
  --abr-card: #fff;
  --abr-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --abr-tray: #f6f6f6;
  --abr-line: rgb(0 0 0 / 0.08);
  --abr-strong: #000;
  --abr-ink: rgb(0 0 0 / 0.88);
  --abr-text: rgb(0 0 0 / 0.61);
  --abr-muted: rgb(0 0 0 / 0.45);
  --abr-faint: rgb(0 0 0 / 0.3);
  --abr-wash: rgb(0 0 0 / 0.05);
  --abr-track: rgb(0 0 0 / 0.06);
  --abr-now: #0070d6;
  --abr-now-bg: rgb(1 144 254 / 0.1);
  --abr-now-line: rgb(1 144 254 / 0.45);
  --abr-on: #000;
  --abr-on-block: 70%;
  --abr-on-badge: 80%;
  --abr-fill: 11%;
  --abr-sheen: rgb(255 255 255 / 0.6);
  color: var(--abr-text);
}
.dark .abr {
  --abr-card: #1c1c1e;
  --abr-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px 0 rgb(0 0 0 / 0.4);
  --abr-tray: #242426;
  --abr-line: rgb(255 255 255 / 0.12);
  --abr-strong: #fff;
  --abr-ink: rgb(255 255 255 / 0.9);
  --abr-text: rgb(255 255 255 / 0.62);
  --abr-muted: rgb(255 255 255 / 0.46);
  --abr-faint: rgb(255 255 255 / 0.3);
  --abr-wash: rgb(255 255 255 / 0.06);
  --abr-track: rgb(255 255 255 / 0.063);
  --abr-now: #4fb0fe;
  --abr-now-bg: rgb(79 176 254 / 0.14);
  --abr-now-line: rgb(79 176 254 / 0.45);
  --abr-on: #fff;
  --abr-on-block: 65%;
  --abr-on-badge: 70%;
  --abr-fill: 18%;
  --abr-sheen: rgb(255 255 255 / 0.12);
}
.abr-card { background: var(--abr-card); box-shadow: var(--abr-shadow); }
.abr-bar { border-bottom: 1px solid var(--abr-line); }
.abr-fill { transition: transform 250ms linear; }
.abr-sep { background: var(--abr-line); }
.abr-tick { border-left: 1px dashed var(--abr-line); }
.abr-tray { background: var(--abr-tray); border: 1px solid var(--abr-line); }
.abr-strong { color: var(--abr-strong); }
.abr-ink { color: var(--abr-ink); }
.abr-text { color: var(--abr-text); }
.abr-muted { color: var(--abr-muted); }
.abr-faint { color: var(--abr-faint); }
.abr-track { background: var(--abr-track); }
.abr-clock { background: var(--abr-wash); color: var(--abr-text); }
.abr-btn:hover { background: var(--abr-wash); }
.abr-label { color: var(--abr-ink); }
.abr-lead { background: var(--abr-card); }
.abr-now { color: var(--abr-now); background: var(--abr-now-bg); }
.abr-now-line { border-left: 1px solid var(--abr-now-line); }
.abr-spin {
  border: 1.5px solid color-mix(in srgb, var(--abr-now) 22%, transparent);
  border-top-color: var(--abr-now);
  animation: abr-spin 0.8s linear infinite;
}
.abr-spin[data-paused] { animation-play-state: paused; }
/* The past fades out at the left edge */
.abr-fade { mask-image: linear-gradient(to right, transparent 0, #000 56px); }
.abr-block {
  color: color-mix(in srgb, var(--c) var(--abr-on-block), var(--abr-on));
  background: color-mix(in srgb, var(--c) var(--abr-fill), var(--abr-card));
  box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--c) 30%, transparent);
}
.abr-block[data-running] { background: none; box-shadow: inset 0.5px 0 0 color-mix(in srgb, var(--c) 45%, transparent); }
.abr-grow {
  background: color-mix(in srgb, var(--c) 16%, var(--abr-card));
  box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--c) 45%, transparent), inset -2px 0 0 var(--c);
}
.abr-sweep { transform-origin: right; }
.abr-sweep::after {
  content: "";
  position: absolute;
  inset: 0 50% 0 0;
  background: linear-gradient(90deg, transparent 0%, var(--abr-sheen) 50%, transparent 100%);
  animation: abr-sheen 2s linear infinite;
}
.abr-node {
  background: var(--abr-card);
  box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--c) 70%, transparent);
}
.abr-badge {
  color: var(--abr-muted);
  background: var(--abr-card);
  box-shadow: inset 0 0 0 1px var(--abr-line);
}
.abr-badge[data-done] {
  color: color-mix(in srgb, var(--c) var(--abr-on-badge), var(--abr-on));
  background: color-mix(in srgb, var(--c) 12%, var(--abr-card));
  box-shadow: none;
}
.abr-comet { filter: drop-shadow(0 0 3px currentColor); }
@keyframes abr-spin { to { transform: rotate(360deg); } }
@keyframes abr-sheen {
  from { transform: translateX(-100%); }
  to { transform: translateX(200%); }
}
@media (prefers-reduced-motion: reduce) {
  .abr-sweep::after, .abr-comet { display: none; }
  .abr-spin { animation: none; }
  .abr-fill { transition: none; }
}
</style>

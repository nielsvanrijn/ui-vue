<script lang="ts">
export type QueueStatus = 'queued' | 'merging' | 'conflict' | 'merged'

export interface QueueBranch {
  /** Kept for as long as the branch is in the list – its line is told apart by it */
  id: string
  name: string
  /** How many commits it brings; the graph draws up to five */
  commits: number
  /** Where it stands – "queued" by default */
  status?: QueueStatus
  /** 0 to 1, how far the merge is – read while merging or in conflict */
  progress?: number
  added?: number
  removed?: number
  /** The commit it became on the target, shown once it is merged */
  commit?: string
  /** How many conflicts it ran into */
  conflicts?: number
}

const GRAPH_H = 162
const MAIN_Y = 64
/** Lane of each slot in the graph; the fourth takes the top lane after the first came in */
const LANES = [30, 98, 132, 30]
const HUES = 4
const MAX_DOTS = 5
const ROWS = 8
/** Seconds one piece of a line takes to draw */
const PIECE = 0.42
const TRAIL = [26, 17, 9]

interface Pt { x: number, y: number }
interface Piece { d: string, len: number }

function curve(a: Pt, b: Pt): Piece {
  const k = (b.x - a.x) * 0.55
  const c1 = { x: a.x + k, y: a.y }
  const c2 = { x: b.x - k, y: b.y }
  let len = 0
  let p = a
  for (let i = 1; i <= 24; i++) {
    const t = i / 24
    const u = 1 - t
    const q = {
      x: u ** 3 * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t ** 3 * b.x,
      y: u ** 3 * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t ** 3 * b.y,
    }
    len += Math.hypot(q.x - p.x, q.y - p.y)
    p = q
  }
  return { d: `C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${b.x} ${b.y}`, len }
}

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const lines = (n: number) => (n >= 10_000 ? compact.format(n) : String(n))
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from 'vue'
import { useTicker } from '../../../motion'

export interface MergeQueueProps {
  /** In the order they merge */
  branches: QueueBranch[]
  /** Where all of them go */
  target?: string
  title?: string
  /** Turns the tag of a branch in conflict into a Resolve button */
  onResolve?: (branch: QueueBranch) => void
}

const props = withDefaults(defineProps<MergeQueueProps>(), {
  target: 'main',
  title: 'Merge queue',
  onResolve: undefined,
})

const uid = useId()
const statusOf = (b: QueueBranch): QueueStatus => b.status ?? 'queued'
const activeIndex = computed(() => props.branches.findIndex(b => statusOf(b) === 'merging' || statusOf(b) === 'conflict'))
const waiting = computed(() => props.branches.filter(b => statusOf(b) === 'queued').length)
/** The one at the top: on its way, else the next one, else the last that went in */
const currentIndex = computed(() => {
  if (activeIndex.value >= 0) return activeIndex.value
  const next = props.branches.findIndex(b => statusOf(b) === 'queued')
  return next >= 0 ? next : props.branches.length - 1
})
const current = computed(() => props.branches[currentIndex.value])

// A branch keeps its hue when merged ones leave the list
const hues = new Map<string, number>()
let nextHue = 0
const hueOf = (id: string) => {
  if (!hues.has(id)) hues.set(id, nextHue++ % HUES)
  return hues.get(id)!
}

const state = computed<'conflict' | 'merging' | 'done' | 'idle'>(() => {
  const b = current.value
  if (!b) return 'idle'
  const s = statusOf(b)
  if (s === 'conflict' || s === 'merging') return s
  return waiting.value ? 'idle' : 'done'
})
const status = computed(() => {
  const n = props.branches.length
  switch (state.value) {
    case 'conflict': return { lead: '', text: current.value!.conflicts ? plural(current.value!.conflicts, 'conflict') : 'Conflict' }
    case 'merging': return { lead: 'Merging', text: `${currentIndex.value + 1} of ${n}` }
    case 'done': return { lead: '', text: `${n} merged` }
    default: return { lead: '', text: n ? `${waiting.value} in queue` : 'Nothing in queue' }
  }
})
const TILE = { conflict: 'i-lucide-triangle-alert', merging: 'i-lucide-git-merge', done: 'i-lucide-circle-check', idle: 'i-lucide-git-merge' }
const TAG: Record<QueueStatus, string> = { queued: 'Queued', merging: 'Merging', conflict: 'Conflict', merged: 'Merged' }

// ---- Graph ---------------------------------------------------------------
const graph = ref<HTMLElement>()
const width = ref(404)
const slots = computed(() => Math.min(props.branches.length, width.value >= 360 ? 4 : width.value >= 260 ? 3 : 2))
const first = computed(() => Math.max(0, Math.min(currentIndex.value - 1, props.branches.length - slots.value)))

const geo = computed(() => {
  const w = width.value
  const k = w / 404
  const n = slots.value
  const merge = Array.from({ length: n }, (_, i) => w - 40 - (n - 1 - i) * Math.max(46, w * 0.133))
  const forks = [83, 56, 29].map(x => x * k)
  const bend = n > 3 ? 36 * k : 50.4 * k
  const base = forks[0]!
  const gap = (merge[0] ?? w - 40) - base
  const between = Math.max(0, Math.round(gap / 58) - 1)
  const mains = [...forks].reverse().concat(Array.from({ length: between }, (_, i) => base + (gap * (i + 1)) / (between + 1)))
  const lanes = props.branches.slice(first.value, first.value + n).map((b, i) => {
    const y = LANES[i]!
    const from = { x: i === 3 ? merge[0]! : forks[i]!, y: MAIN_Y }
    const to = { x: merge[i]!, y: MAIN_Y }
    const x0 = from.x + bend
    const x1 = Math.max(x0, to.x - bend)
    const count = Math.max(1, Math.min(MAX_DOTS, Math.round(b.commits) || 1, Math.floor((x1 - x0) / 13) + 1))
    const dots = Array.from({ length: count }, (_, j) => ({ x: count === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * j) / (count - 1), y }))
    // One commit sits in the middle of its lane, so its curves run on straight to it
    const fork = curve(from, { x: x0, y })
    const back = curve({ x: x1, y }, to)
    const lead = dots[0]!.x - x0
    const pieces: Piece[] = [
      { d: `${fork.d}H${dots[0]!.x}`, len: fork.len + lead },
      ...dots.slice(1).map((p, j) => ({ d: `H${p.x}`, len: p.x - dots[j]!.x })),
    ]
    const last = dots[count - 1]!
    return {
      id: b.id,
      b,
      y,
      from,
      to,
      dots,
      starts: [from, ...dots],
      pieces,
      len: pieces.reduce((a, p) => a + p.len, 0),
      d: `M${from.x} ${from.y}${pieces.map(p => p.d).join('')}`,
      back: { d: `M${last.x} ${y}H${x1}${back.d}`, len: back.len + x1 - last.x },
      onward: { d: `M${to.x} ${MAIN_Y}H${merge[i + 1] ?? w}`, len: (merge[i + 1] ?? w) - to.x },
      label: { x: dots[0]!.x - 3, y: y < MAIN_Y ? y - 14 : y + 13, room: Math.max(40, (i === 0 && n > 3 ? merge[0]! + bend - 14 : w - 8) - dots[0]!.x) },
      hash: { x: to.x, y: y < MAIN_Y ? MAIN_Y + 16 : MAIN_Y - 16 },
    }
  })
  return { w, k, mains, lanes, start: merge[0] ?? w }
})
type Lane = (typeof geo.value.lanes)[number]

/** How many pieces of a branch should be drawn: its fork, one per commit, the way back and main up to the next */
const reach = (l: Lane) => {
  const s = statusOf(l.b)
  if (s === 'merged') return l.dots.length + 2
  if (s === 'queued') return 0
  const p = Math.min(1, Math.max(0, l.b.progress ?? 0))
  return 1 + Math.round(p * (l.dots.length - 1))
}
const goals = computed(() => new Map(geo.value.lanes.map(l => [l.id, reach(l)])))

const drawn = reactive(new Map<string, number>())
// Merged before the card appeared: simply there
for (const l of geo.value.lanes) drawn.set(l.id, statusOf(l.b) === 'merged' ? reach(l) : 0)
const at = (id: string) => drawn.get(id) ?? 0

let motion: MediaQueryList | undefined
const drawing = ref(false)
const onScreen = useTicker(graph, step, { active: drawing })
function step(ms: number) {
  const dt = Math.min(0.05, ms / 1000)
  let busy = false
  for (const [id, goal] of goals.value) {
    const v = at(id)
    if (v >= goal) continue
    const left = goal - v
    drawn.set(id, Math.min(goal, v + (dt / PIECE) * Math.max(1, left / 1.6)))
    busy = true
  }
  drawing.value = busy
}
function sync() {
  for (const l of geo.value.lanes) {
    const goal = goals.value.get(l.id)!
    // A branch the window just moved to that was already in, or a step back, needs no drawing; nor does one nobody sees
    if (motion?.matches || !onScreen.value || at(l.id) > goal || (!drawn.has(l.id) && statusOf(l.b) === 'merged')) drawn.set(l.id, goal)
    else if (!drawn.has(l.id)) drawn.set(l.id, 0)
  }
  drawing.value = !motion?.matches
}

const view = computed(() => geo.value.lanes.map((l) => {
  const v = at(l.id)
  const n = l.dots.length
  const moving = v < goals.value.get(l.id)!
  const whole = Math.min(n, Math.floor(v))
  let len = 0
  for (let i = 0; i < whole; i++) len += l.pieces[i]!.len
  if (whole < n) len += l.pieces[whole]!.len * (v - whole)
  const part = (i: number) => Math.min(1, Math.max(0, v - i))
  const tip = Math.min(n, Math.max(1, Math.round(v)))
  const s = statusOf(l.b)
  const runs = [
    { key: 'a', d: l.d, len: l.len, at: len, live: v < n, green: false },
    { key: 'b', d: l.back.d, len: l.back.len, at: l.back.len * part(n), live: v > n && v < n + 1, green: true },
    { key: 'c', d: l.onward.d, len: l.onward.len, at: l.onward.len * part(n + 1), live: v > n + 1 && v < n + 2, green: true },
  ]
  return {
    ...l,
    s,
    v,
    hue: hueOf(l.id),
    active: s === 'merging' || s === 'conflict',
    landed: v >= n + 1,
    shown: runs.filter(r => r.at > 0.01),
    comet: moving ? runs.find(r => r.live && r.at > 0.5) : undefined,
    red: { d: `M${l.starts[tip - 1]!.x} ${l.starts[tip - 1]!.y}${l.pieces[tip - 1]!.d}`, x0: l.starts[tip - 1]!.x, x1: l.dots[tip - 1]!.x },
    tip: l.dots[tip - 1]!,
    tipIndex: tip - 1,
    hashed: v >= n + 1 && l.b.commit,
  }
}))
const greyTo = computed(() => {
  const f = view.value[0]
  const last = geo.value.mains.at(-1)!
  return f ? last + (geo.value.start - last) * Math.min(1, Math.max(0, f.v - f.dots.length)) : geo.value.w
})
const trail = (len: number, seg: number) => {
  const t = Math.min(seg, len)
  return `0 ${len - t} ${t} 9999`
}

// ---- List ----------------------------------------------------------------
const scroller = ref<HTMLElement>()
const scrolls = computed(() => props.branches.length > ROWS)
function follow(smooth = true) {
  const box = scroller.value
  const row = box?.querySelectorAll<HTMLElement>('.mgq-row')[currentIndex.value]
  if (!box || !row || !scrolls.value) return
  const top = row.offsetTop - box.offsetTop - (box.clientHeight - row.offsetHeight) / 2
  box.scrollTo({ top, behavior: smooth && !motion?.matches ? 'smooth' : 'auto' })
}

let ro: ResizeObserver | undefined
onMounted(() => {
  motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  if (graph.value) {
    width.value = graph.value.clientWidth || width.value
    ro = new ResizeObserver(([e]) => {
      if (e && e.contentRect.width > 0) width.value = e.contentRect.width
    })
    ro.observe(graph.value)
  }
  sync()
  nextTick(() => follow(false))
})
watch([goals, geo], sync)
watch(currentIndex, () => nextTick(follow))
onBeforeUnmount(() => {
  ro?.disconnect()
})
</script>

<template>
  <section class="mgq w-full max-w-[420px] min-w-0 rounded-[16px] pb-2" :aria-labelledby="`${uid}-t`" :data-state="state">
    <header class="flex items-center justify-between gap-3 ps-4 pe-4 pt-3">
      <h3 :id="`${uid}-t`" class="mgq-strong m-0 min-w-0 truncate text-[13px] leading-5 font-medium">
        {{ title }}
      </h3>
      <span class="mgq-tile grid size-6 shrink-0 place-items-center rounded-[7px]" aria-hidden="true">
        <Transition name="mgq-swap" mode="out-in">
          <UIcon :key="TILE[state]" :name="TILE[state]" class="size-3.5" />
        </Transition>
      </span>
    </header>

    <div class="mt-2.5 flex h-6 items-center gap-1.5 px-4 text-xs leading-5">
      <template v-if="current">
        <span class="mgq-chip mgq-strong flex h-6 min-w-0 items-center gap-1.5 rounded-[7px] px-2" :data-hue="hueOf(current.id)" :data-in="state === 'done' || undefined">
          <i class="mgq-dot size-1.5 shrink-0 rounded-full" />
          <Transition name="mgq-swap" mode="out-in">
            <bdi :key="current.id" class="truncate" :title="current.name">{{ current.name }}</bdi>
          </Transition>
        </span>
        <UIcon name="i-lucide-arrow-right" class="mgq-faint size-3.5 shrink-0 rtl:-scale-x-100" />
        <span class="sr-only">into</span>
        <span class="mgq-chip mgq-strong flex h-6 max-w-[40%] min-w-0 shrink-0 items-center gap-1.5 rounded-[7px] px-2">
          <i class="mgq-main size-1.5 shrink-0 rounded-full" />
          <bdi class="truncate" :title="target">{{ target }}</bdi>
        </span>
      </template>
      <span class="mgq-status ms-auto shrink-0 ps-2 whitespace-nowrap tabular-nums" role="status">
        <span v-if="status.lead" class="mgq-lead">{{ status.lead }}&nbsp;</span>{{ status.text }}
      </span>
    </div>

    <div ref="graph" class="mgq-graph relative mx-2 mt-3 overflow-hidden rounded-[10px]" dir="ltr" aria-hidden="true">
      <Transition name="mgq-pan">
        <div :key="first" class="absolute inset-0">
          <svg class="absolute inset-0 block" :width="geo.w" :height="GRAPH_H" :viewBox="`0 0 ${geo.w} ${GRAPH_H}`" fill="none">
            <defs>
              <linearGradient v-for="l in view" :id="`${uid}-r-${l.id}`" :key="l.id" gradientUnits="userSpaceOnUse" :x1="l.red.x0" :x2="l.red.x1" y1="0" y2="0">
                <stop offset="0" class="mgq-stop" stop-opacity="0" />
                <stop offset="0.85" class="mgq-stop" />
              </linearGradient>
            </defs>
            <path v-for="l in [...view].reverse()" :key="l.id" class="mgq-line mgq-dim" :data-hue="l.hue" :d="`${l.d}${l.back.d.replace(/^M\S+ \S+?(?=H)/, '')}`" />
            <path class="mgq-line mgq-mdim" :d="`M0 ${MAIN_Y}H${geo.w}`" />
            <path class="mgq-line mgq-mline" :d="`M0 ${MAIN_Y}H${greyTo}`" />
            <g v-for="l in view" :key="l.id" :data-hue="l.hue" :data-in="l.landed || undefined">
              <path v-for="r in l.shown" :key="r.key" class="mgq-line" :class="r.green ? 'mgq-green' : 'mgq-lit'" :d="r.d" :stroke-dasharray="`${r.at} 9999`" />
              <path class="mgq-line mgq-red" :d="l.red.d" :stroke="`url(#${uid}-r-${l.id})`" :data-on="(l.s === 'conflict' && l.v >= l.tipIndex + 1) || undefined" />
              <g v-if="l.comet" class="mgq-comet" :class="{ 'mgq-greenish': l.comet.green }">
                <path v-for="t in TRAIL" :key="t" class="mgq-line" :d="l.comet.d" :stroke-dasharray="trail(l.comet.at, t)" />
              </g>
            </g>
          </svg>
          <!-- Between two drawings, so its pulse redraws neither -->
          <template v-for="l in view" :key="l.id">
            <i v-if="l.active && l.v >= 1" class="mgq-pulse" :data-hue="l.hue" :data-in="l.landed || undefined" :data-red="l.s === 'conflict' || undefined" :style="{ left: `${l.tip.x - 4}px`, top: `${l.tip.y - 4}px` }" />
          </template>
          <svg class="absolute inset-0 block" :width="geo.w" :height="GRAPH_H" :viewBox="`0 0 ${geo.w} ${GRAPH_H}`" fill="none">
            <circle v-for="x in geo.mains" :key="x" class="mgq-knot mgq-mknot" :cx="x" :cy="MAIN_Y" r="4" />
            <g v-for="l in view" :key="l.id" :data-hue="l.hue" :data-in="l.landed || undefined">
              <circle
                v-for="(p, j) in l.dots"
                :key="j"
                class="mgq-knot"
                :data-lit="l.v >= j + 1 || undefined"
                :data-red="(l.s === 'conflict' && j === l.tipIndex && l.v >= j + 1) || undefined"
                :cx="p.x"
                :cy="p.y"
                r="4"
              />
              <circle class="mgq-knot" :data-lit="l.landed || undefined" :cx="l.to.x" :cy="l.to.y" r="4" />
            </g>
          </svg>
          <span class="mgq-label" :style="{ left: `${geo.mains[0]! - 12}px`, top: `${MAIN_Y - 16}px`, maxWidth: `${Math.max(40, geo.mains[2]! + 20 * geo.k - geo.mains[0]! + 12)}px` }">
            <UIcon name="i-lucide-git-branch" class="mgq-micon size-[11px] shrink-0" />
            <span class="truncate">{{ target }}</span>
          </span>
          <template v-for="l in view" :key="l.id">
            <span class="mgq-label" :data-hue="l.hue" :data-in="l.landed || undefined" :data-active="l.active || undefined" :style="{ left: `${l.label.x}px`, top: `${l.label.y}px`, maxWidth: `${l.label.room}px` }">
              <UIcon name="i-lucide-git-branch" class="mgq-bicon size-[11px] shrink-0" />
              <span class="truncate">{{ l.b.name }}</span>
            </span>
            <Transition name="mgq-hash">
              <span v-if="l.hashed" class="mgq-hash" :style="{ left: `${l.hash.x}px`, top: `${l.hash.y}px` }">{{ l.b.commit!.slice(0, 7) }}</span>
            </Transition>
          </template>
        </div>
      </Transition>
    </div>

    <div
      ref="scroller"
      class="mgq-scroll mt-1.5 px-4"
      :data-scrolls="scrolls || undefined"
      :tabindex="scrolls ? 0 : undefined"
      :role="scrolls ? 'region' : undefined"
      :aria-labelledby="scrolls ? `${uid}-t` : undefined"
      :style="scrolls ? { maxHeight: `${ROWS * 32}px` } : undefined"
    >
      <ul class="mgq-list m-0 list-none p-0">
        <li v-for="b in branches" :key="b.id" v-memo="[b.name, b.status, b.commit, b.commits, b.added, b.removed, onResolve]" class="mgq-row h-8" :data-hue="hueOf(b.id)" :data-in="statusOf(b) === 'merged' || undefined" :data-wait="statusOf(b) === 'queued' || undefined">
          <UIcon name="i-lucide-git-branch" class="mgq-bicon ms-px me-[9px] size-3.5" />
          <bdi class="mgq-name truncate text-start rtl:text-right text-[13px] leading-5" :title="b.name">{{ b.name }}</bdi>
          <span class="mgq-commits mgq-muted w-[82px] ps-2 text-end text-xs leading-5 whitespace-nowrap tabular-nums">
            <Transition name="mgq-swap" mode="out-in">
              <span v-if="statusOf(b) === 'merged' && b.commit" key="hash" class="font-mono text-[11px]"><span class="sr-only">Commit </span><bdi>{{ b.commit.slice(0, 7) }}</bdi></span>
              <bdi v-else key="count">{{ plural(b.commits, 'commit') }}</bdi>
            </Transition>
          </span>
          <span class="mgq-added ps-5 text-end text-xs leading-5 tabular-nums">
            <template v-if="b.added !== undefined"><bdi dir="ltr" aria-hidden="true">+{{ lines(b.added) }}</bdi><span class="sr-only">{{ lines(b.added) }} lines added</span></template>
          </span>
          <span class="mgq-removed ps-1.5 text-end text-xs leading-5 tabular-nums">
            <template v-if="b.removed !== undefined"><bdi dir="ltr" aria-hidden="true">−{{ lines(b.removed) }}</bdi><span class="sr-only">{{ lines(b.removed) }} removed</span></template>
          </span>
          <span class="flex min-w-[70px] justify-end ps-3.5">
            <Transition name="mgq-swap" mode="out-in">
              <button v-if="statusOf(b) === 'conflict' && onResolve" key="resolve" type="button" class="mgq-tag mgq-resolve relative" data-s="conflict" :aria-label="`Resolve ${b.name}`" @click="onResolve(b)">
                Resolve
              </button>
              <span v-else :key="statusOf(b)" class="mgq-tag" :data-s="statusOf(b)">{{ TAG[statusOf(b)] }}</span>
            </Transition>
          </span>
        </li>
      </ul>
    </div>
  </section>
</template>

<style>
.mgq {
  --mgq-card: #fff;
  --mgq-soft: #f7f7f8;
  --mgq-ink: 0 0 0;
  --mgq-strong: rgb(0 0 0 / 0.88);
  --mgq-text: rgb(0 0 0 / 0.61);
  --mgq-muted: rgb(0 0 0 / 0.45);
  --mgq-faint: rgb(0 0 0 / 0.3);
  --mgq-main: #b4b4b6;
  --mgq-blue: #0190fe;
  --mgq-green: #27a35f;
  --mgq-green-text: #1e8a4f;
  --mgq-red: #e5482d;
  --mgq-red-text: #c4320a;
  --mgq-h0: #0190fe;
  --mgq-h1: #a651f0;
  --mgq-h2: #ee3e9e;
  --mgq-h3: #e08a00;
  --mgq-glow: #fff 0%;
  container-type: inline-size;
  color: var(--mgq-text);
  background: var(--mgq-card);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
}
.dark .mgq {
  --mgq-card: #1c1c1e;
  --mgq-soft: #29292b;
  --mgq-strong: rgb(255 255 255 / 0.9);
  --mgq-text: rgb(255 255 255 / 0.62);
  --mgq-muted: rgb(255 255 255 / 0.46);
  --mgq-faint: rgb(255 255 255 / 0.3);
  --mgq-main: #77777b;
  --mgq-blue: #4fb0fe;
  --mgq-green: #7dcf9f;
  --mgq-green-text: #7dcf9f;
  --mgq-red: #f4705c;
  --mgq-red-text: #ff8a7a;
  --mgq-h0: #4fb0fe;
  --mgq-h1: #b98af0;
  --mgq-h2: #f06db5;
  --mgq-h3: #f2a65a;
  --mgq-glow: #fff 32%;
  box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
}
.mgq [data-hue="0"] { --mgq-c: var(--mgq-h0); }
.mgq [data-hue="1"] { --mgq-c: var(--mgq-h1); }
.mgq [data-hue="2"] { --mgq-c: var(--mgq-h2); }
.mgq [data-hue="3"] { --mgq-c: var(--mgq-h3); }
.mgq [data-in] { --mgq-c: var(--mgq-green); }

.mgq-strong { color: var(--mgq-strong); }
.mgq-muted { color: var(--mgq-muted); }
.mgq-faint { color: var(--mgq-faint); }
.mgq-chip { background: var(--mgq-soft); }
.mgq-dot { background: var(--mgq-c); transition: background-color 400ms; }
.mgq-main { background: var(--mgq-main); }
.mgq-status { color: var(--mgq-muted); transition: color 200ms; }
.mgq[data-state="conflict"] .mgq-status { color: var(--mgq-red-text); }
.mgq-tile { --icon-stroke: 2; color: var(--mgq-muted); background: var(--mgq-soft); transition: color 200ms, background-color 200ms; }
.mgq[data-state="merging"] .mgq-tile { color: var(--mgq-blue); background: color-mix(in srgb, var(--mgq-blue) 14%, transparent); }
.mgq[data-state="conflict"] .mgq-tile { color: var(--mgq-red); background: color-mix(in srgb, var(--mgq-red) 16%, transparent); }
.mgq[data-state="done"] .mgq-tile { color: var(--mgq-green); background: color-mix(in srgb, var(--mgq-green) 16%, transparent); }

.mgq-graph { height: 162px; background: var(--mgq-soft); }
.mgq-graph > div > svg { -webkit-mask-image: linear-gradient(90deg, transparent 4px, #000 26px, #000 calc(100% - 30px), transparent calc(100% - 6px)); mask-image: linear-gradient(90deg, transparent 4px, #000 26px, #000 calc(100% - 30px), transparent calc(100% - 6px)); }
.mgq-line { stroke-width: 1.5; transition: stroke 600ms; }
.mgq-dim { stroke: color-mix(in srgb, var(--mgq-c) 38%, var(--mgq-soft)); }
.mgq-mdim { stroke: color-mix(in srgb, var(--mgq-main) 38%, var(--mgq-soft)); }
.mgq-mline { stroke: var(--mgq-main); }
.mgq-lit { stroke: var(--mgq-c); }
.mgq-green { stroke: var(--mgq-green); }
.mgq-stop { stop-color: var(--mgq-red); }
.mgq-red { opacity: 0; transition: opacity 500ms; }
.mgq-red[data-on] { opacity: 1; }
.mgq-comet { color: var(--mgq-c); filter: drop-shadow(0 0 3px currentColor); }
.mgq-greenish { color: var(--mgq-green); }
.mgq-comet path { stroke: color-mix(in srgb, currentColor, var(--mgq-glow)); stroke-width: 1.75; opacity: 0.55; transition: none; }
.mgq-knot { fill: color-mix(in srgb, var(--mgq-c) 38%, var(--mgq-soft)); stroke: var(--mgq-soft); stroke-width: 2; transition: fill 400ms; }
.mgq-knot[data-lit] { fill: var(--mgq-c); }
.mgq-knot[data-red] { fill: var(--mgq-red); }
.mgq-mknot { fill: var(--mgq-main); }
.mgq-pulse { position: absolute; width: 8px; height: 8px; border-radius: 50%; background: var(--mgq-c); opacity: 0; animation: mgq-pulse 1.6s ease-out infinite; }
.mgq-pulse[data-red] { background: var(--mgq-red); }
@keyframes mgq-pulse { 0% { opacity: 0.5; transform: scale(0.9); } 70%, 100% { opacity: 0; transform: scale(2.1); } }

.mgq-label { --icon-stroke: 2; position: absolute; display: flex; align-items: center; gap: 4px; font-size: 11px; line-height: 14px; white-space: nowrap; color: var(--mgq-muted); transform: translateY(-50%); transition: color 300ms; }
.mgq-label[data-active] { color: var(--mgq-strong); }
.mgq-micon { color: var(--mgq-main); }
.mgq-bicon { --icon-stroke: 2; color: var(--mgq-c); transition: color 400ms; }
.mgq-hash { position: absolute; font-family: var(--font-mono, ui-monospace, monospace); font-size: 10.5px; line-height: 14px; color: var(--mgq-muted); transform: translate(-50%, -50%); }

.mgq-list { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto auto auto; }
.mgq-row { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: center; }
.mgq-name { color: var(--mgq-strong); transition: color 300ms; }
.mgq-row[data-wait] .mgq-name { color: var(--mgq-text); }
.mgq-added { color: var(--mgq-green-text); }
.mgq-removed { color: var(--mgq-red-text); }
.mgq-tag { height: 18px; padding: 0 6px; border-radius: 5px; font-size: 11px; line-height: 18px; font-weight: 500; white-space: nowrap; color: var(--mgq-muted); background: var(--mgq-soft); }
.mgq-tag[data-s="merging"] { color: var(--mgq-blue); background: color-mix(in srgb, var(--mgq-blue) 14%, transparent); }
.mgq-tag[data-s="merged"] { color: var(--mgq-green-text); background: color-mix(in srgb, var(--mgq-green) 20%, transparent); }
.mgq-tag[data-s="conflict"] { color: var(--mgq-red-text); background: color-mix(in srgb, var(--mgq-red) 20%, transparent); }
.mgq-resolve { cursor: pointer; transition: background-color 160ms; }
.mgq-resolve:hover { background: color-mix(in srgb, var(--mgq-red) 30%, transparent) !important; }
.mgq-resolve::after { content: ''; position: absolute; inset: -7px -8px; }
.mgq-resolve:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.mgq-scroll[data-scrolls] { overflow-y: auto; scrollbar-width: thin; overscroll-behavior: contain; }
.mgq-scroll:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: -2px; border-radius: 10px; }

.mgq-swap-enter-active, .mgq-swap-leave-active { transition: opacity 180ms, filter 180ms; }
.mgq-swap-enter-from, .mgq-swap-leave-to { opacity: 0; filter: blur(3px); }
.mgq-hash-enter-active { transition: opacity 360ms, filter 360ms; }
.mgq-hash-enter-from { opacity: 0; filter: blur(4px); }
.mgq-pan-enter-active, .mgq-pan-leave-active { transition: opacity 320ms, translate 420ms cubic-bezier(0.32, 0.72, 0, 1); }
.mgq-pan-enter-from { opacity: 0; translate: 40px; }
.mgq-pan-leave-to { opacity: 0; translate: -40px; }

@container (max-width: 379px) {
  .mgq-commits { display: none; }
  .mgq-lead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
}
@media (prefers-reduced-motion: reduce) {
  .mgq *, .mgq *::after { transition: none !important; animation: none !important; }
}
</style>

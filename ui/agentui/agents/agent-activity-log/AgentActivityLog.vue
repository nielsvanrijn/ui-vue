<script lang="ts">
const defaultFormatTime = (at: Date) => at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

// Rail geometry in px: first lane's x, distance between lanes, space between the last lane and the text
const LANE_X = 5
const LANE_GAP = 14
const LANE_PAD = 19
// Stacked dashes sharing one head: dense at the head, fading along the tail
const TAIL = [0.06, 0.15, 0.3]

/** Splits a quote so @names can be highlighted */
function splitMentions(text: string) {
  return text.split(/(@[\w.-]+)/g).filter(Boolean).map(part => ({ text: part, mention: part.startsWith('@') }))
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import AgentMark from './AgentMark.vue'
import { KIND_LABEL, PALETTE, type ActivityAgent, type ActivityAnswer, type ActivityBadge, type ActivityChip, type ActivityEntry } from './activity-log'

export interface AgentActivityLogProps {
  /** In the order they happened – pass them again whenever one is added or changes */
  entries: ActivityEntry[]
  agents?: ActivityAgent[]
  /** What the run is for, next to the title */
  task?: string
  formatTime?: (at: Date) => string
  title?: string
  /** Shown without entries */
  empty?: string
  /** Approve or Not now was pressed on a question; without it, questions show no buttons */
  onAnswer?: (entry: ActivityEntry, answer: ActivityAnswer) => void
}

const props = withDefaults(defineProps<AgentActivityLogProps>(), {
  agents: () => [],
  formatTime: defaultFormatTime,
  title: 'Activity',
  empty: 'Nothing happened yet',
})

defineSlots<{
  /** Replaces the Iconify icon in front of a chip's label */
  'chip-icon'?: (props: { chip: ActivityChip, entry: ActivityEntry }) => unknown
}>()

const titleId = `${useId()}-title`

const agentMap = computed(() => {
  const map = new Map<string, ActivityAgent & { tone: string }>()
  const bots = props.agents.filter(a => !a.person)
  props.agents.forEach((a) => {
    const i = bots.indexOf(a)
    map.set(a.id, { ...a, tone: a.color ?? (bots.length === 1 ? PALETTE[0]! : PALETTE[i % PALETTE.length]!) })
  })
  return map
})

const running = computed(() => props.entries.some(e => e.status === 'running'))
const countLabel = computed(() => {
  if (running.value) return 'Working'
  const n = props.entries.length
  return `${n.toLocaleString('en-US')} ${n === 1 ? 'event' : 'events'}`
})

function badgeOf(e: ActivityEntry): ActivityBadge | null {
  if (!e.badge && e.status !== 'failed') return null
  const b = typeof e.badge === 'string' ? { label: e.badge } : (e.badge ?? { label: 'Failed' })
  return e.status === 'failed' ? { ...b, tone: 'error' } : b
}

// Times only render on the client, so server and browser never disagree on the time zone
const mounted = ref(false)
function timeOf(at: ActivityEntry['at']) {
  if (at == null) return null
  const d = at instanceof Date ? at : new Date(at)
  return { iso: d.toISOString(), text: mounted.value ? props.formatTime(d) : '' }
}

/* ---------- Rail ---------- */

type Lanes = { lane: Map<string, number>, laneOf: (e: ActivityEntry) => number }

/** Which lane each entry sits on: 0 for the main run, the lowest free one for a thread */
const lanes = computed<Lanes>(() => {
  const lane = new Map<string, number>()
  const open = new Map<string, number>()
  const byEntry = new Map<string, number>()
  for (const e of props.entries) {
    if (e.thread) {
      if (!open.has(e.thread)) {
        const used = new Set(open.values())
        let l = 1
        while (used.has(l)) l++
        open.set(e.thread, l)
        lane.set(e.thread, l)
      }
      byEntry.set(e.id, open.get(e.thread)!)
    }
    else {
      byEntry.set(e.id, 0)
      e.merges?.forEach(t => open.delete(t))
    }
  }
  return { lane, laneOf: e => byEntry.get(e.id) ?? 0 }
})

const laneCount = computed(() => 1 + Math.max(0, ...lanes.value.lane.values()))
const gutter = computed(() => LANE_X + (laneCount.value - 1) * LANE_GAP + LANE_PAD)

const list = ref<HTMLElement>()
const rows = ref<HTMLElement>()
const scroller = ref<HTMLElement>()
const dotY = ref<Record<string, number>>({})
const height = ref(0)

function measure() {
  const el = list.value
  if (!el) return
  const next: Record<string, number> = {}
  el.querySelectorAll<HTMLElement>('[data-dot]').forEach((d) => {
    // Layout offsets, not client rects: rows still sliding in would place their dots too low
    let y = d.offsetHeight / 2
    for (let n: HTMLElement | null = d; n && n !== el; n = n.offsetParent as HTMLElement | null) y += n.offsetTop
    next[d.dataset.dot!] = Math.round(y)
  })
  dotY.value = next
  // The rows' own height: the list's scrollHeight includes the rail and would never shrink
  height.value = rows.value?.offsetHeight ?? 0
}

type Segment = { key: string, d: string }
type Dot = { key: string, x: number, y: number, tone: 'link' | 'head' | 'error', pulse: boolean }

const rail = computed(() => {
  const segs: Segment[] = []
  const dots: Dot[] = []
  const y = dotY.value
  const xOf = (l: number) => LANE_X + l * LANE_GAP
  const mx = xOf(0)
  const last = new Map<string, { y: number }>()
  let mainPrev: number | null = null
  const lastIndex = props.entries.length - 1

  props.entries.forEach((e, i) => {
    const ey = y[e.id]
    if (ey == null) return
    const l = lanes.value.laneOf(e)
    const x = xOf(l)
    if (e.thread) {
      const prev = last.get(e.thread)
      if (prev) {
        segs.push({ key: `t-${e.id}`, d: `M${x} ${prev.y}V${ey}` })
      }
      else {
        // Leaves the main line just under the dot it forks from and bends out into its lane
        const y0 = mainPrev ?? Math.max(0, ey - 40)
        const s = y0 + Math.min(11, (ey - y0) / 4)
        const h = Math.min(13 + 1.5 * l, ey - s)
        segs.push({ key: `f-${e.id}`, d: `M${mx} ${y0}V${s}C${mx} ${s + h * 0.3} ${x} ${s + h * 0.5} ${x} ${s + h}V${ey}` })
      }
      last.set(e.thread, { y: ey })
    }
    else {
      if (mainPrev != null) segs.push({ key: `m-${e.id}`, d: `M${x} ${mainPrev}V${ey}` })
      for (const t of e.merges ?? []) {
        const from = last.get(t)
        const tl = lanes.value.lane.get(t)
        if (!from || tl == null) continue
        const tx = xOf(tl)
        // Bends back in just above the merging dot
        const end = ey - Math.min(11.5, (ey - from.y) / 4)
        const h = Math.min(12 + 1.5 * tl, end - from.y)
        segs.push({ key: `j-${e.id}-${t}`, d: `M${tx} ${from.y}V${end - h}C${tx} ${end - h * 0.5} ${mx} ${end - h * 0.3} ${mx} ${end}V${ey}` })
        last.delete(t)
      }
      mainPrev = ey
    }
    const failed = e.kind === 'error' || e.status === 'failed'
    dots.push({
      key: e.id,
      x,
      y: ey,
      tone: failed ? 'error' : e.status === 'running' || (i === lastIndex && !running.value) ? 'head' : 'link',
      pulse: e.status === 'running',
    })
  })
  return { segs, dots }
})

// Whatever is there on mount stays still; only pieces added later draw themselves, once:
// Chrome replays finished SVG animations on repaint, so they come off after a while
const initial = new Set<string>()
let settled = false
const done = ref(new Set<string>())
const fresh = (key: string) => settled && !initial.has(key) && !done.value.has(key)
const doneTimers: ReturnType<typeof setTimeout>[] = []
const pieces = computed(() => [...props.entries.map(e => e.id), ...rail.value.segs.map(s => s.key)])

// A list that drops entries starts over: its rows blur in again, its rail stands still
const generation = ref(0)
const replaying = ref(false)
watch(pieces, (now, before) => {
  if (before.some(k => !now.includes(k)) && props.entries.length) {
    done.value = new Set(now)
    generation.value++
    replaying.value = true
    doneTimers.push(setTimeout(() => (replaying.value = false), 400))
    return
  }
  const added = now.filter(k => !before.includes(k))
  if (added.length) doneTimers.push(setTimeout(() => (done.value = new Set([...done.value, ...added])), 700))
})

/* ---------- Scrolling ---------- */

const pinned = ref(true)
const fadeTop = ref(false)
const fadeBottom = ref(false)
function onScroll() {
  const s = scroller.value
  if (!s) return
  if (!glide) pinned.value = s.scrollHeight - s.scrollTop - s.clientHeight < 24
  fadeTop.value = s.scrollTop > 2
  // While following, the newest row stays clear of the fade
  fadeBottom.value = !pinned.value && s.scrollHeight - s.scrollTop - s.clientHeight > 2
}
// Own glide instead of scroll-behavior: smooth, so a new row arriving mid-glide retargets it
let glide = 0
function follow() {
  const s = scroller.value
  if (!s || !pinned.value) return onScroll()
  // A running glide reads the target live, so it just carries on
  if (glide) return
  if (!settled || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    s.scrollTop = s.scrollHeight
    return onScroll()
  }
  // Start and end are read in the first frame, once the new rows have been laid out
  const FRAME = 16
  let start = 0
  let from = 0
  const tick = (now: number) => {
    const to = s.scrollHeight - s.clientHeight
    if (!start) {
      start = now - FRAME
      from = s.scrollTop
      if (to - from < 1) return (glide = 0)
    }
    const t = Math.min(1, (now - start) / 160)
    s.scrollTop = from + (to - from) * (1 - (1 - t) ** 3)
    glide = t < 1 ? requestAnimationFrame(tick) : 0
  }
  glide = requestAnimationFrame(tick)
}
function stopGlide() {
  cancelAnimationFrame(glide)
  glide = 0
}

let ro: ResizeObserver | undefined
onMounted(() => {
  mounted.value = true
  measure()
  props.entries.forEach(e => initial.add(e.id))
  rail.value.segs.forEach(s => initial.add(s.key))
  nextTick(() => {
    settled = true
    follow()
  })
  if (typeof ResizeObserver !== 'undefined' && list.value) {
    ro = new ResizeObserver(() => {
      measure()
      follow()
    })
    ro.observe(list.value)
  }
})
onBeforeUnmount(() => {
  ro?.disconnect()
  cancelAnimationFrame(glide)
  doneTimers.forEach(clearTimeout)
})

watch(() => props.entries, async () => {
  await nextTick()
  measure()
  follow()
}, { deep: true })

function answer(e: ActivityEntry, a: ActivityAnswer) {
  props.onAnswer?.(e, a)
}
</script>

<template>
  <section
    class="aal @container relative flex min-w-0 flex-col aal-card rounded-2xl bg-default text-[13px] text-muted shadow-xs ring ring-default"
    :aria-labelledby="titleId"
  >
    <header class="flex items-baseline gap-2 px-4 pt-3.5 pb-1.5">
      <h3 :id="titleId" class="m-0 shrink-0 text-[13px] leading-5 font-medium text-highlighted">
        {{ title }}
      </h3>
      <span v-if="task" class="min-w-0 flex-1 truncate text-dimmed @max-md:hidden" :title="task">{{ task }}</span>
      <span v-else class="flex-1" />
      <span class="shrink-0 text-xs text-dimmed tabular-nums" role="status" aria-live="polite">{{ countLabel }}</span>
    </header>

    <div
      ref="scroller"
      class="aal-scroll relative min-h-0 overflow-y-auto overscroll-contain rounded-b-2xl px-4 pb-5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
      :data-fade-top="fadeTop || undefined"
      :data-fade-bottom="fadeBottom || undefined"
      tabindex="0"
      :aria-label="`${title}${task ? `: ${task}` : ''}`"
      @scroll.passive="onScroll"
      @wheel.passive="stopGlide"
      @touchstart.passive="stopGlide"
    >
      <p v-if="!entries.length" class="m-0 py-6 text-center text-dimmed">
        {{ empty }}
      </p>

      <div ref="list" class="relative" :style="{ '--aal-gutter': `${gutter}px` }">
        <svg
          v-if="height"
          class="aal-rail pointer-events-none absolute top-0 left-0 overflow-visible"
          :width="gutter"
          :height="height"
          aria-hidden="true"
        >
          <g fill="none" stroke-width="2">
            <template v-for="s in rail.segs" :key="s.key">
              <path class="aal-line" :class="fresh(s.key) && 'aal-line--new'" :d="s.d" pathLength="1" />
              <template v-if="fresh(s.key)">
                <path
                  v-for="len in TAIL"
                  :key="len"
                  class="aal-spark"
                  :class="len === TAIL[0] && 'aal-spark--head'"
                  :d="s.d"
                  pathLength="1"
                  :stroke-dasharray="`0 ${0.3 - len} ${len} 2`"
                />
              </template>
            </template>
          </g>
          <g>
            <template v-for="d in rail.dots" :key="d.key">
              <circle v-if="d.pulse" class="aal-pulse" :cx="d.x" :cy="d.y" r="3" />
              <circle
                class="aal-dot"
                :class="fresh(d.key) && 'aal-dot--new'"
                :data-tone="d.tone"
                :cx="d.x"
                :cy="d.y"
                r="3"
              />
            </template>
          </g>
        </svg>

        <ol ref="rows" class="aal-rows m-0 list-none p-0">
          <li
            v-for="(e, i) in entries"
            :key="`${generation}-${e.id}`"
            class="pl-(--aal-gutter)"
            :class="(fresh(e.id) || replaying) && 'aal-in'"
          >
            <p
              v-if="e.group && e.group !== entries[i - 1]?.group"
              class="m-0 text-xs leading-4 font-medium text-dimmed"
              :class="i === 0 ? 'pt-[13px]' : 'pt-[18px]'"
            >
              {{ e.group }}
            </p>
            <div
              class="aal-row relative flex items-start gap-3 py-1.5"
              :data-running="e.status === 'running' || undefined"
            >
              <div class="flex min-w-0 flex-1 flex-col gap-2">
                <p class="m-0 leading-6 [overflow-wrap:anywhere]" dir="auto">
                  <span class="sr-only">{{ KIND_LABEL[e.kind] }}: </span>
                  <span
                    v-if="e.agent"
                    class="mr-1.5 inline-flex w-4 justify-center align-middle"
                    :data-dot="e.id"
                  >
                    <AgentMark
                      :id="e.agent"
                      :size="12"
                      :color="agentMap.get(e.agent)?.person ? 'var(--ui-text-highlighted)' : agentMap.get(e.agent)?.tone"
                      :full="agentMap.get(e.agent)?.person"
                      :working="e.status === 'running'"
                    />
                  </span>
                  <span v-else class="inline-block h-3 w-0 align-middle" :data-dot="e.id" />
                  <template v-if="e.agent">
                    <span class="font-medium text-default">{{ agentMap.get(e.agent)?.name ?? e.agent }}</span>{{ ' ' }}
                  </template>
                  <span :class="!e.agent && e.kind === 'done' && 'font-medium text-default'">{{ e.action }}</span>
                  <template v-if="e.chip">
                    {{ ' ' }}
                    <component
                      :is="e.chip.href ? 'a' : 'span'"
                      :href="e.chip.href"
                      :target="e.chip.href ? '_blank' : undefined"
                      :rel="e.chip.href ? 'noopener noreferrer' : undefined"
                      class="-my-px inline-flex h-[22px] max-w-full items-center gap-1 rounded-md bg-elevated pr-2 pl-1.5 align-middle text-[12.5px] leading-5 text-default"
                      :class="e.chip.href && 'transition-colors hover:bg-accented focus-visible:outline-2 focus-visible:outline-primary'"
                    >
                      <slot name="chip-icon" :chip="e.chip" :entry="e">
                        <UIcon v-if="e.chip.icon" :name="e.chip.icon" class="size-3.5 shrink-0" :class="!e.chip.color && 'text-muted'" :style="e.chip.color ? { color: e.chip.color } : undefined" />
                      </slot>
                      <span class="truncate">{{ e.chip.label }}</span>
                    </component>
                  </template>
                  <template v-if="e.after">
                    {{ ' ' }}<span class="whitespace-nowrap tabular-nums">{{ e.after }}</span>
                  </template>
                  <template v-if="badgeOf(e)">
                    {{ ' ' }}
                    <span class="aal-badge ml-0.5 inline-block rounded-md px-2 text-xs leading-[18px]" :data-tone="badgeOf(e)!.tone ?? 'neutral'">{{ badgeOf(e)!.label }}</span>
                  </template>
                </p>

                <blockquote
                  v-if="e.quote"
                  class="m-0 -mt-px rounded-lg bg-elevated/70 px-3 py-2 leading-5 text-default"
                  dir="auto"
                >
                  <template v-for="(part, j) in splitMentions(e.quote)" :key="j">
                    <span v-if="part.mention" class="text-primary">{{ part.text }}</span>
                    <template v-else>
                      {{ part.text }}
                    </template>
                  </template>
                </blockquote>

                <div v-if="e.kind === 'ask' && !e.answer && onAnswer" class="flex gap-1.5">
                  <UButton label="Approve" color="neutral" size="xs" class="px-3" @click="answer(e, 'approved')" />
                  <UButton label="Not now" color="neutral" variant="soft" size="xs" class="px-3" @click="answer(e, 'denied')" />
                </div>
                <p v-if="e.answer" class="m-0 -mt-1 mb-0.5 text-xs leading-4 text-dimmed">
                  {{ e.answer === 'approved' ? 'You approved' : 'You said not now' }}
                </p>

                <span v-if="timeOf(e.at)" class="hidden text-xs text-dimmed tabular-nums @max-md:block">
                  <time :datetime="timeOf(e.at)!.iso">{{ timeOf(e.at)!.text }}</time>
                </span>
              </div>
              <time
                v-if="timeOf(e.at)"
                class="shrink-0 text-xs leading-6 text-dimmed tabular-nums @max-md:hidden"
                :datetime="timeOf(e.at)!.iso"
                aria-hidden="true"
              >{{ timeOf(e.at)!.text }}</time>
            </div>
          </li>
        </ol>
      </div>
    </div>
  </section>
</template>

<style>
.aal {
  --ui-aal-link: #83c7fe;
  --ui-aal-head: #0b6bdc;
  --ui-aal-error: var(--ui-color-error-500, #ef4444);
  --ui-aal-max: 440px;
  --aal-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --aal-line-ease: cubic-bezier(0.4, 0, 0.2, 1);
}
.dark .aal {
  --ui-aal-link: #028ffb;
  --ui-aal-head: #4fb0ff;
  --ui-aal-error: #ff6a5f;
  /* The card's own greys, a touch cooler than the page's */
  --ui-bg: #1c1c1f;
  --ui-bg-elevated: #2c2c2f;
  --ui-border: rgb(255 255 255 / 0.045);
  --ui-text: #ebebeb;
  --ui-text-muted: #ababab;
  --ui-text-dimmed: #828283;
  -webkit-font-smoothing: antialiased;
}
.dark .aal-card { box-shadow: 0 0 0 1px var(--ui-border), 0 2px 0 rgb(0 0 0 / 0.12); }
.aal-scroll {
  max-height: var(--ui-aal-max);
  /* Scroll anchoring would nudge the list back while the glide runs */
  overflow-anchor: none;
  --aal-ft: 0px;
  --aal-fb: 0px;
  mask-image: linear-gradient(to bottom, transparent, #000 var(--aal-ft), #000 calc(100% - var(--aal-fb)), transparent);
}
.aal-scroll[data-fade-top] { --aal-ft: 20px; }
.aal-scroll[data-fade-bottom] { --aal-fb: 20px; }

/* A result lands softly once its step finishes */
.aal-badge { animation: aal-in 220ms ease-out backwards; }
.aal-badge[data-tone="neutral"] { background: var(--ui-bg-elevated); color: var(--ui-text-muted); }
.aal-badge[data-tone="success"] { background: color-mix(in oklab, var(--ui-success) 12%, transparent); color: var(--ui-success); }
.aal-badge[data-tone="error"] { background: color-mix(in oklab, var(--ui-error) 12%, transparent); color: var(--ui-error); }
.aal-badge[data-tone="warning"] { background: color-mix(in oklab, var(--ui-warning) 12%, transparent); color: var(--ui-warning); }
.dark .aal-badge[data-tone="success"] { background: #22362e; color: #4ae17f; }
.dark .aal-badge[data-tone="error"] { background: #3c2828; color: #ff8c7a; }

.aal-line { stroke: var(--ui-aal-link); stroke-opacity: 0.75; }
.aal-line--new { animation: aal-draw 200ms var(--aal-line-ease) 70ms backwards; }
/* A short spark running at the tip of a new line */
.aal-spark {
  stroke: var(--ui-aal-head);
  stroke-opacity: 0.35;
  stroke-dashoffset: 0.3;
  opacity: 0;
  animation: aal-spark 220ms var(--aal-line-ease) 70ms forwards;
}
.aal-spark--head { stroke-opacity: 1; filter: drop-shadow(0 0 2px var(--ui-aal-link)); }
.aal-dot { fill: var(--ui-aal-link); stroke: var(--ui-bg); stroke-width: 4; paint-order: stroke; transform-box: fill-box; transform-origin: center; transition: fill 180ms ease; }
.aal-dot[data-tone="head"] { fill: var(--ui-aal-head); }
.aal-dot[data-tone="error"] { fill: var(--ui-aal-error); }
.aal-dot--new { animation: aal-pop 140ms var(--aal-ease) 280ms backwards; }
.aal-pulse {
  fill: var(--ui-aal-head);
  transform-box: fill-box;
  transform-origin: center;
  opacity: 0;
  animation: aal-pulse 1s ease-out 280ms infinite;
}

.aal-rows > li { transition: padding-left 180ms var(--aal-ease); }
.aal-in { animation: aal-in 140ms ease-out backwards; }

/* One band of the card colour passing over the row the agent works on */
.aal-row::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, color-mix(in oklab, var(--ui-bg) 66%, transparent) 50%, transparent) no-repeat;
  background-size: 220px 100%;
  background-position: -220px 0;
  opacity: 0;
  pointer-events: none;
}
.aal-row[data-running]::after {
  opacity: 1;
  animation: aal-sweep 340ms linear 120ms both;
}

@keyframes aal-draw {
  from { stroke-dasharray: 1; stroke-dashoffset: 1; }
  to { stroke-dasharray: 1; stroke-dashoffset: 0; }
}
@keyframes aal-spark {
  0% { opacity: 1; stroke-dashoffset: 0.3; }
  85% { opacity: 1; }
  100% { opacity: 0; stroke-dashoffset: -0.7; }
}
@keyframes aal-pop {
  from { transform: scale(0.4); opacity: 0; }
  to { transform: scale(1); opacity: 1; }
}
@keyframes aal-pulse {
  from { transform: scale(1.7); opacity: 0.4; }
  to { transform: scale(3.2); opacity: 0; }
}
@keyframes aal-in {
  from { opacity: 0; filter: blur(4px); }
  to { opacity: 1; filter: none; }
}
@keyframes aal-sweep {
  from { background-position: -220px 0; }
  to { background-position: calc(100% + 220px) 0; }
}
@media (prefers-reduced-motion: reduce) {
  .aal-line--new { animation: none; }
  .aal-spark { display: none; }
  .aal-dot--new, .aal-in, .aal-pulse, .aal-badge { animation: none; }
  .aal-rows > li { transition: none; }
  .aal-pulse { display: none; }
  .aal-row::after { display: none; }
}
</style>

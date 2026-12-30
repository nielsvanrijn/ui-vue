<script lang="ts">
export interface BlockedAgent { id: string, name: string, color?: string }

export interface BlockedSpan {
  id: string
  /** Id from `agents` */
  agent: string
  kind: 'work' | 'wait'
  /** Short title for the bar */
  title: string
  start: number | Date
  /** Leave out while it still runs or waits */
  end?: number | Date
  /** The full question, shown when a wait is opened */
  ask?: string
}

const PALETTE = ['rgb(0 96 226 / 0.78)', '#8b5cf6', '#14a39a', '#f08c2e', '#64748b', '#22c55e']
const MIN = 60_000
const STEPS = [5, 10, 15, 30, 60, 120, 180, 240, 360].map(m => m * MIN)

const toMs = (t: number | Date | undefined) => (t instanceof Date ? t.getTime() : typeof t === 'number' ? t : Number.NaN)

export function formatDuration(ms: number) {
  const m = Math.max(0, Math.round(ms / MIN))
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  return m % 60 ? `${h}h ${m % 60}m` : `${h}h`
}
function clock24(t: number) {
  const d = new Date(t)
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, ref, useId, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import { useKeepInside } from '../_shared/keep-inside'
import { pace } from '../_shared/pace'
import BlockedOnYouMark from './BlockedOnYouMark.vue'

export interface BlockedOnYouProps {
  agents: BlockedAgent[]
  spans: BlockedSpan[]
  /** Called with an open wait when you approve it – set its end to close it; without it the card shows no buttons */
  onResolve?: (span: BlockedSpan) => void
  /** A clock you control – without it the timeline follows real time */
  now?: number | Date
  /** Where the timeline starts – default the earliest span */
  from?: number | Date
  /** Where it ends – default a little after now */
  to?: number | Date
  /** Times on the axis and in the card */
  formatTime?: (t: number) => string
  title?: string
}

const props = withDefaults(defineProps<BlockedOnYouProps>(), {
  title: 'Blocked on you',
  formatTime: clock24,
})

const uid = useId()
const root = ref<HTMLElement>()
const onScreen = useOnScreen(root)

// Real time, unless a clock is passed in
const tick = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  tick.value = Date.now()
  watch(() => onScreen.value && props.now == null, (runs) => {
    clearInterval(timer)
    if (!runs) return
    tick.value = Date.now()
    timer = setInterval(() => (tick.value = Date.now()), 1000)
  }, { immediate: true })
})
onBeforeUnmount(() => clearInterval(timer))
const nowMs = computed(() => (props.now != null ? toMs(props.now) : tick.value))

const agentList = computed(() => props.agents.map((a, i) => ({ ...a, color: a.color ?? PALETTE[i % PALETTE.length]! })))
const agentIds = computed(() => new Set(props.agents.map(a => a.id)))

interface Bar { span: BlockedSpan, start: number, end: number, open: boolean }

const bars = computed(() => {
  const now = nowMs.value
  const out: Bar[] = []
  for (const s of props.spans) {
    const start = toMs(s.start)
    if (!agentIds.value.has(s.agent) || !Number.isFinite(start) || start > now) continue
    const e = toMs(s.end)
    const open = !Number.isFinite(e) || e > now
    out.push({ span: s, start, end: open ? now : Math.max(start, e), open: !Number.isFinite(e) })
  }
  return out
})

const range = computed(() => {
  const starts = bars.value.map(b => b.start)
  const from = props.from != null ? toMs(props.from) : starts.length ? Math.min(...starts) : nowMs.value - 60 * MIN
  const to = props.to != null ? toMs(props.to) : nowMs.value + Math.max(10 * MIN, (nowMs.value - from) * 0.08)
  return { from, to: Math.max(to, from + MIN) }
})
const pct = (t: number) => ((Math.min(Math.max(t, range.value.from), range.value.to) - range.value.from) / (range.value.to - range.value.from)) * 100

// Track width drives tick density, labels and the narrow layout
const track = ref<HTMLElement>()
const trackW = ref(530)
const narrow = ref(false)
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(() => {
    trackW.value = track.value?.offsetWidth ?? 530
    narrow.value = (root.value?.offsetWidth ?? 760) < 560
  })
  if (root.value) ro.observe(root.value)
  if (track.value) ro.observe(track.value)
})
onBeforeUnmount(() => ro?.disconnect())

const ticks = computed(() => {
  const { from, to } = range.value
  const pxPerMs = trackW.value / (to - from)
  const step = STEPS.find(s => s * pxPerMs >= 52) ?? STEPS.at(-1)!
  const first = Math.ceil(from / step) * step
  const nowX = pct(nowMs.value)
  const list: { t: number, x: number, hidden: boolean }[] = []
  for (let t = first; t <= to; t += step) {
    const x = pct(t)
    list.push({ t, x, hidden: Math.abs(((x - nowX) / 100) * trackW.value) < 34 })
  }
  return list
})

const lanes = computed(() => agentList.value.map((a) => {
  const mine = bars.value.filter(b => b.span.agent === a.id).sort((x, y) => x.start - y.start)
  const waits = mine.filter(b => b.span.kind === 'wait')
  return {
    agent: a,
    bars: mine,
    waited: waits.reduce((n, b) => n + (b.end - b.start), 0),
    waiting: waits.some(b => b.open),
    running: mine.some(b => b.span.kind === 'work' && b.open),
  }
}))
const waitingCount = computed(() => bars.value.filter(b => b.span.kind === 'wait' && b.open).length)
const lost = computed(() => lanes.value.reduce((n, l) => n + l.waited, 0))

function barPos(b: Bar) {
  const end = b.open ? `var(--bly-end, ${pct(b.end)}%)` : `${pct(b.end)}%`
  return { left: `calc(${pct(b.start)}% + 1px)`, width: `calc(${end} - ${pct(b.start)}% - 2px)` }
}

// While only the clock runs, the now line and the open bars follow it per device pixel, all in one write;
// any other change goes through their CSS transitions
const follow = ref(false)
const moving = ref(false)
let shownEnd = pct(nowMs.value)
let speed = 0
let written = ''
function writeEnd() {
  const px = trackW.value * window.devicePixelRatio
  const v = follow.value ? `${(Math.round(shownEnd / 100 * px) / px * 100).toFixed(4)}%` : ''
  const els = root.value?.querySelectorAll<HTMLElement>('.bly-now, .bly-bar[data-open]') ?? []
  for (const el of els) if (v !== written || el.style.getPropertyValue('--bly-end') !== v) el.style.setProperty('--bly-end', v)
  written = v
}
watch(() => ({ to: pct(nowMs.value), range: `${range.value.from} ${range.value.to}` }), (now, before) => {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const from = shownEnd
  follow.value = !still && now.range === before.range && now.to >= before.to
  moving.value = follow.value && now.to !== from
  shownEnd = moving.value ? from : now.to
  speed = (now.to - from) / 400
}, { flush: 'sync' })
onUpdated(writeEnd)
let halt = () => {}
watch(() => moving.value && onScreen.value, (runs) => {
  halt()
  if (!runs) return
  let last = performance.now()
  halt = pace((now) => {
    const to = pct(nowMs.value)
    shownEnd = Math.min(to, shownEnd + speed * (now - last))
    last = now
    writeEnd()
    if (shownEnd >= to) moving.value = false
    return moving.value
  }, 33)
})
onBeforeUnmount(() => halt())
function widthPx(b: Bar) {
  return ((b.end - b.start) / (range.value.to - range.value.from)) * trackW.value
}
// Rough 12px Inter text widths, enough to decide what fits
const textW = (s: string, bold = false) => [...s].reduce((n, c) => n + (c === 'm' ? 11.6 : c === ' ' ? 3 : /\d/.test(c) ? 7.2 : bold ? 7.3 : 6.26), 0)

// What fits on a bar: title and time, only the time, or nothing
function fit(b: Bar) {
  const w = widthPx(b) - 2
  if (b.span.kind === 'work') return { title: !narrow.value && w >= 30, time: '' }
  const time = formatDuration(b.end - b.start)
  const tw = textW(time, true)
  if (!narrow.value && w >= 22 + textW(b.span.title) + tw) return { title: true, time }
  return { title: false, time: w >= tw + 8 ? time : '' }
}

// Only spans that turn up after mount grow in
const mounted = ref(false)
const initial = new Set<string>()
onMounted(() => {
  for (const b of bars.value) initial.add(b.span.id)
  mounted.value = true
})
const grows = (id: string) => mounted.value && !initial.has(id)

// The opened wait
const openId = ref<string | null>(null)
const opened = computed(() => bars.value.find(b => b.span.id === openId.value) ?? null)
const openedLane = computed(() => lanes.value.findIndex(l => l.agent.id === opened.value?.span.agent))
const openedAgent = computed(() => agentList.value.find(a => a.id === opened.value?.span.agent))
const card = ref<HTMLElement>()
const lanesEl = ref<HTMLElement>()
const cardLeft = ref(0)
useKeepInside(card, [openId, cardLeft], { anchor: () => (openId.value ? waitButton(openId.value) : null) })

function waitButton(id: string) {
  return root.value?.querySelector<HTMLElement>(`[data-wait="${id}"]`)
}
function open(b: Bar) {
  if (openId.value === b.span.id) return close()
  openId.value = b.span.id
  nextTick(() => {
    place()
    const approve = card.value?.querySelector<HTMLElement>('[data-approve]')
    ;(approve ?? card.value)?.focus({ preventScroll: true })
  })
}
function close(refocus = true) {
  const id = openId.value
  openId.value = null
  if (refocus && id) nextTick(() => waitButton(id)?.focus({ preventScroll: true }))
}
function place() {
  const btn = openId.value ? waitButton(openId.value) : null
  const host = lanesEl.value
  if (!btn || !host) return
  const cw = card.value?.offsetWidth ?? 280
  const r = btn.getBoundingClientRect()
  const h = host.getBoundingClientRect()
  const left = r.left - h.left
  // Hang from the bar's start, or from its end when that would run off the edge
  const x = left + cw <= h.width ? left : r.right - h.left - cw
  cardLeft.value = narrow.value ? 0 : Math.max(0, Math.min(x, h.width - cw))
}
function approve() {
  if (!opened.value) return
  props.onResolve?.(opened.value.span)
  close()
}
function onDocDown(e: PointerEvent) {
  const t = e.target as Node
  if (card.value?.contains(t) || (openId.value && waitButton(openId.value)?.contains(t))) return
  close(false)
}
watch(openId, (id) => {
  if (typeof document === 'undefined') return
  if (id) document.addEventListener('pointerdown', onDocDown)
  else document.removeEventListener('pointerdown', onDocDown)
})
// A wait that disappears takes its card with it
watch(opened, (b) => {
  if (openId.value && !b) openId.value = null
})
onBeforeUnmount(() => typeof document !== 'undefined' && document.removeEventListener('pointerdown', onDocDown))

function waitLabel(b: Bar, agent: string) {
  return `${agent}: ${b.open ? 'waiting' : 'waited'} ${formatDuration(b.end - b.start)} on ${b.span.title}`
}
</script>

<template>
  <section
    ref="root"
    class="bly @container w-full min-w-0 rounded-xl text-[13px]"
    :data-narrow="narrow || undefined"
    :data-follow="follow || undefined"
    :aria-labelledby="`${uid}-t`"
  >
    <header class="flex min-w-0 items-center gap-3 px-4 pt-3">
      <h3 :id="`${uid}-t`" class="m-0 truncate text-[13px] leading-6 font-medium text-highlighted">
        {{ title }}
      </h3>
      <span class="bly-soft ms-auto flex shrink-0 items-center gap-2.5 text-[12px] leading-5" role="status" aria-live="polite">
        <span v-if="waitingCount" class="bly-pill inline-flex h-5 items-center gap-1.5 rounded-md px-[7px] font-medium tabular-nums">
          <span class="bly-blink size-1.5 rounded-full" aria-hidden="true" />{{ waitingCount }} waiting
        </span>
        <span v-else>Nothing waiting</span>
        <span class="tabular-nums">{{ formatDuration(lost) }} lost</span>
      </span>
    </header>

    <div class="relative mx-4 mt-3 mb-3.5">
      <div class="bly-grid bly-faint h-6 text-[11px] leading-4" aria-hidden="true">
        <span />
        <div ref="track" class="relative h-full">
          <template v-for="t in ticks" :key="t.t">
            <span v-if="!t.hidden" class="absolute top-0.5 -translate-x-1/2 tabular-nums" :style="{ left: `${t.x}%` }">{{ formatTime(t.t) }}</span>
          </template>
        </div>
        <span class="pt-0.5 text-end">Waited</span>
      </div>

      <div ref="lanesEl" class="relative">
        <ul class="relative m-0 list-none p-0" :aria-label="`Agents ${title.toLowerCase()}`">
          <li v-for="l in lanes" :key="l.agent.id" class="bly-grid bly-lane h-11 items-center">
            <span class="flex min-w-0 items-center gap-2 pe-3">
              <span class="flex size-4 shrink-0 items-center justify-center">
                <BlockedOnYouMark :id="l.agent.id" :color="l.agent.color" :size="12" :working="l.running" />
              </span>
              <span class="bly-name truncate leading-5 font-medium">{{ l.agent.name }}</span>
            </span>
            <div class="relative h-6.5">
              <template v-for="b in l.bars" :key="b.span.id">
                <button
                  v-if="b.span.kind === 'wait'"
                  type="button"
                  class="bly-bar bly-wait"
                  :data-wait="b.span.id"
                  :data-open="b.open || undefined"
                  :data-grow="grows(b.span.id) || undefined"
                  :data-bare="!fit(b).time || undefined"
                  :aria-label="waitLabel(b, l.agent.name)"
                  :aria-expanded="openId === b.span.id"
                  aria-haspopup="dialog"
                  :style="barPos(b)"
                  @click="open(b)"
                >
                  <span v-if="fit(b).title" class="min-w-0 truncate">{{ b.span.title }}</span>
                  <b v-if="fit(b).time" class="shrink-0 font-medium tabular-nums" :class="fit(b).title ? 'ms-auto' : 'mx-auto'">{{ fit(b).time }}</b>
                </button>
                <span
                  v-else
                  class="bly-bar bly-work"
                  :data-open="b.open || undefined"
                  :data-bare="!fit(b).title || undefined"
                  :data-grow="grows(b.span.id) || undefined"
                  :style="{ ...barPos(b), '--bly-c': l.agent.color }"
                >
                  <span class="sr-only">{{ l.agent.name }} {{ b.open ? 'is working on' : 'worked on' }}</span>
                  <span v-if="fit(b).title" class="truncate">{{ b.span.title }}</span>
                  <span v-else class="sr-only">{{ b.span.title }}</span>
                </span>
              </template>
            </div>
            <span class="text-end text-[12px] leading-5 whitespace-nowrap tabular-nums" :class="l.waiting ? 'bly-hot font-medium' : 'bly-soft'">
              <span class="sr-only">waited </span>{{ formatDuration(l.waited) }}
            </span>
          </li>
        </ul>

        <Transition name="bly-card">
          <div
            v-if="opened && openedAgent"
            ref="card"
            role="dialog"
            tabindex="-1"
            :aria-labelledby="`${uid}-c`"
            :aria-describedby="`${uid}-ask`"
            class="bly-card absolute z-20 rounded-xl bg-default p-3 text-[12px] outline-none"
            :style="{ top: `${(openedLane + 1) * 44}px`, left: narrow ? '0' : `${cardLeft}px`, width: narrow ? '100%' : '280px' }"
            @keydown.esc.prevent.stop="close()"
          >
            <div class="flex items-center gap-2">
              <BlockedOnYouMark :id="openedAgent.id" :color="openedAgent.color" :size="12" />
              <span :id="`${uid}-c`" class="min-w-0 flex-1 truncate text-sm font-medium text-highlighted">{{ openedAgent.name }}<span class="sr-only">: {{ opened.span.title }}</span></span>
              <span v-if="opened.open" class="bly-pill inline-flex h-5.5 items-center gap-1.5 rounded-md px-2 font-medium"><span class="size-1.5 rounded-full bg-current" aria-hidden="true" />Waiting</span>
              <span v-else class="inline-flex h-5.5 items-center gap-1 rounded-md bly-ok px-2 font-medium"><UIcon name="i-lucide-check" class="size-3.5" />Resolved</span>
            </div>
            <p :id="`${uid}-ask`" class="m-0 mt-2 text-sm leading-5 text-highlighted">
              {{ opened.span.ask ?? opened.span.title }}
            </p>
            <dl class="m-0 mt-2.5 grid grid-cols-3 gap-2 border-t border-default pt-2.5">
              <div>
                <dt class="text-xs text-dimmed">Asked</dt>
                <dd class="m-0 mt-0.5 text-highlighted tabular-nums">{{ formatTime(opened.start) }}</dd>
              </div>
              <div>
                <dt class="text-xs text-dimmed">{{ opened.open ? 'Waiting' : 'Waited' }}</dt>
                <dd class="m-0 mt-0.5 text-highlighted tabular-nums">{{ formatDuration(opened.end - opened.start) }}</dd>
              </div>
              <div v-if="!opened.open">
                <dt class="text-xs text-dimmed">Answered</dt>
                <dd class="m-0 mt-0.5 text-highlighted tabular-nums">{{ formatTime(opened.end) }}</dd>
              </div>
            </dl>
            <div v-if="opened.open && onResolve" class="mt-2.5 flex justify-end gap-1.5">
              <button type="button" class="bly-btn bly-later text-highlighted" @click="close()">Later</button>
              <button type="button" data-approve class="bly-btn bg-inverted text-inverted hover:opacity-90" @click="approve">Approve</button>
            </div>
          </div>
        </Transition>
      </div>

      <!-- Grid lines and the now line, from the axis down -->
      <div class="bly-grid pointer-events-none absolute inset-0" aria-hidden="true">
        <span />
        <div class="relative">
          <i v-for="t in ticks" :key="t.t" class="bly-tick absolute top-5 bottom-0" :style="{ left: `${t.x}%` }" />
          <span class="bly-now absolute inset-y-0 z-[2]" :style="{ left: `var(--bly-end, ${pct(nowMs)}%)` }">
            <b class="bly-now-pill absolute top-0.5 left-0 -translate-x-1/2">Now</b>
          </span>
        </div>
      </div>
    </div>
  </section>
</template>

<style>
.bly {
  --bly-wait: #dd0674;
  --bly-stripe: 16%;
  --bly-wait-ink: #b8055f;
  --bly-now-c: #2b2552;
  --bly-now-ink: #fff;
  --bly-ok: #1f8a3b;
  --bly-surface: var(--ui-bg);
  --bly-line: color-mix(in srgb, var(--ui-text-highlighted) 6%, transparent);
  background: var(--bly-surface);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  color: color-mix(in srgb, var(--ui-text-highlighted) 61%, transparent);
}
.dark .bly,
[data-theme='dark'] .bly {
  --bly-wait: #f472b6;
  --bly-stripe: 20%;
  --bly-wait-ink: #f9a8d4;
  --bly-now-c: #c4c1f0;
  --bly-now-ink: var(--bly-surface);
  --bly-ok: #4ade80;
  --bly-surface: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --bly-line: color-mix(in srgb, var(--ui-text-highlighted) 8%, transparent);
  box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  color: color-mix(in srgb, var(--ui-text-highlighted) 62%, transparent);
}
.bly-grid {
  display: grid;
  grid-template-columns: 150px minmax(0, 1fr) 58px;
}
.bly[data-narrow] .bly-grid { grid-template-columns: 28px minmax(0, 1fr) 58px; }
.bly[data-narrow] .bly-name { display: none; }

.bly-soft { color: color-mix(in srgb, var(--ui-text-highlighted) 45%, transparent); }
.bly-faint { color: color-mix(in srgb, var(--ui-text-highlighted) 27%, transparent); }
.dark .bly-faint { color: color-mix(in srgb, var(--ui-text-highlighted) 28%, transparent); }
.bly-name { color: color-mix(in srgb, var(--ui-text-highlighted) 88%, transparent); }
.dark .bly-name { color: color-mix(in srgb, var(--ui-text-highlighted) 90%, transparent); }
.bly-lane { border-top: 1px solid var(--bly-line); }
.bly-lane:last-child { border-bottom: 1px solid var(--bly-line); }

.bly-pill {
  background: color-mix(in srgb, var(--bly-wait) 9%, transparent);
  color: var(--bly-wait-ink);
}
.bly-blink { background: var(--bly-wait); animation: bly-blink 1.6s ease-in-out infinite; }
.bly-hot { color: var(--bly-wait-ink); }
.bly-hot, .bly-lane > .bly-soft { transition: color 0.3s; }

.bly-now { width: 0; border-left: 1px solid color-mix(in srgb, var(--bly-now-c) 40%, transparent); transition: left 0.4s linear; }
.bly-now-pill {
  height: 16px;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--bly-now-c);
  color: var(--bly-now-ink);
  font-size: 10.5px;
  font-weight: 500;
  line-height: 16px;
  white-space: nowrap;
}
.bly[data-follow] .bly-now { transition: none; }
.bly-tick { width: 0; border-left: 1px dashed var(--bly-line); }

.bly-bar {
  position: absolute;
  inset-block: 0;
  min-width: 3px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 8px;
  border-radius: 6px;
  overflow: hidden;
  white-space: nowrap;
  font-size: 12px;
  line-height: 16px;
  transform-origin: left center;
  transition: width 0.4s linear, left 0.4s linear;
}
.bly-work {
  background: color-mix(in srgb, var(--bly-c) 9%, transparent);
  box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--bly-c) 32%, transparent);
  color: color-mix(in srgb, var(--ui-text-highlighted) 88%, transparent);
}
.bly-work[data-open]::before,
.bly-work[data-open]::after {
  content: '';
  position: absolute;
  inset-block: 0;
}
.bly-work[data-open]::before {
  left: -60px;
  right: 0;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--bly-surface) 70%, transparent), transparent) 0 0 / 60px 100% no-repeat;
  animation: bly-sheen 1.5s linear infinite;
}
.bly-work[data-open]::after {
  right: 0;
  width: 28px;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--bly-c) 30%, transparent));
  animation: bly-breathe 1.1s ease-in-out infinite alternate;
}
.bly-wait {
  background:
    repeating-linear-gradient(-45deg, color-mix(in srgb, var(--bly-wait) 16%, transparent) 0 1.5px, transparent 1.5px 5px) 0 0 / 7.07px 7.07px,
    color-mix(in srgb, var(--bly-wait) 5%, transparent);
  box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--bly-wait) 32%, transparent);
  color: var(--bly-wait-ink);
  line-height: 20px;
  cursor: pointer;
  transition: width 0.4s linear, left 0.4s linear, filter 140ms ease;
}
.dark .bly-wait:not([data-open]) {
  background:
    repeating-linear-gradient(-45deg, color-mix(in srgb, var(--bly-wait) 20%, transparent) 0 1.5px, transparent 1.5px 5px) 0 0 / 7.07px 7.07px,
    color-mix(in srgb, var(--bly-wait) 6%, transparent);
  box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--bly-wait) 36%, transparent);
}
.dark .bly-wait[data-open] { box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--bly-wait) 36%, transparent); }
.bly-bar[data-bare] { padding: 0; }
.bly-wait:hover, .bly-wait[aria-expanded='true'] { filter: saturate(1.3) brightness(0.97); }
.bly-wait:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }
.bly-wait[data-open] {
  isolation: isolate;
  background: color-mix(in srgb, var(--bly-wait) 8%, transparent);
}
/* The stripes march on a layer of their own, one stripe wider than the bar */
.bly-wait[data-open]::before {
  content: '';
  position: absolute;
  inset: 0 0 0 -7.07px;
  z-index: -1;
  background: repeating-linear-gradient(-45deg, color-mix(in srgb, var(--bly-wait) var(--bly-stripe), transparent) 0 1.5px, transparent 1.5px 5px) 0 0 / 7.07px 7.07px;
  animation: bly-march 0.9s linear infinite;
}
.bly[data-follow] .bly-bar[data-open] { transition: left 0.4s linear, filter 140ms ease; }
.bly-wait[data-open]::after {
  content: '';
  position: absolute;
  inset-block: 0;
  right: 0;
  width: 2px;
  border-radius: 1px;
  background: var(--bly-wait);
  box-shadow: 0 0 8px 1px color-mix(in srgb, var(--bly-wait) 55%, transparent);
  animation: bly-breathe 1.1s ease-in-out infinite alternate;
}
.bly-bar[data-grow] { animation: bly-grow 420ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }

.bly-card { box-shadow: 0 10px 30px -8px rgb(0 0 0 / 0.16), 0 0 0 1px var(--ui-border); }
.dark .bly-card { background: var(--ui-bg-muted); }
.bly-btn {
  height: 1.75rem;
  padding: 0 0.625rem;
  border-radius: 0.5rem;
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 140ms ease, opacity 140ms ease, transform 140ms ease;
}
.bly-later { box-shadow: 0 1px 2px rgb(0 0 0 / 0.05), 0 0 0 1px var(--ui-border); }
.bly-later:hover { background: var(--ui-bg-elevated); }
.bly-ok { background: color-mix(in oklab, var(--bly-ok) 11%, transparent); color: var(--bly-ok); }
.bly-btn:active { transform: scale(0.97); }
.bly-btn:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.bly-card-enter-active { transition: opacity 160ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1); }
.bly-card-leave-active { transition: opacity 120ms ease, transform 120ms ease; }
.bly-card-enter-from, .bly-card-leave-to { opacity: 0; transform: translateY(-4px) scale(0.98); }

@keyframes bly-grow { from { transform: scaleX(0); opacity: 0.4; } }
@keyframes bly-march { to { transform: translateX(7.07px); } }
@keyframes bly-sheen { to { transform: translateX(100%); } }
@keyframes bly-breathe { from { opacity: 0.45; } to { opacity: 1; } }
@keyframes bly-blink { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }

@media (prefers-reduced-motion: reduce) {
  .bly *, .bly *::before, .bly *::after, .bly-card-enter-active, .bly-card-leave-active { animation: none !important; transition: none !important; }
}
</style>

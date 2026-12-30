<script lang="ts">
// Styles are strings here: Vue compares those and leaves what stays the same alone, which it does not do for objects
import type { PhaseKind } from './workflow-run-timeline'

const STEPS = [1, 3, 6, 12, 24]
const ROW = 64
const PAD_X = 28
const MIN_W = 620
const LIST_PAD = 8
// The agent kind is drawn as a pixel mark in the legend and the card
const MARK = [0, 1, 0, 1, 0, 1, 1, 0, 1]

// Room a phase needs before its title is drawn under it
function textWidth(s: string) {
  return s.length * 6 + 14
}

const DOT: Record<PhaseKind, string> = {
  trigger: 'var(--wrtc-trigger)',
  lookup: 'var(--wrtc-lookup)',
  agent: 'var(--wrtc-agent)',
  approval: 'var(--wrtc-approval)',
  action: 'var(--wrtc-action)',
  wait: 'var(--wrtc-wait)',
  record: 'var(--wrtc-record)',
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useTicker } from '../../../motion'
import { useKeepInside } from '../_shared/keep-inside'
import { HOUR, KINDS, KIND_LABELS, RUN_STATUS, dateLabel, dayLabel, duration, hhmm, ms, phaseStatus, runStatus } from './workflow-run-timeline'
import type { PhaseStatus, WorkflowRun } from './workflow-run-timeline'

export interface WorkflowRunTimelineProps {
  runs: WorkflowRun[]
  /** Where the axis starts */
  from: number | Date
  /** Where the axis ends */
  to: number | Date
  /** A clock you control – without it the now line follows real time */
  now?: number
  /** Your own names for the kinds in the legend */
  labels?: Partial<Record<PhaseKind, string>>
  /** Shows buttons beside the range to move it earlier or later */
  onShift?: (dir: -1 | 1) => void
  /** Called when a run's track is clicked or picked with Enter */
  onOpen?: (id: string) => void
}

const props = defineProps<WorkflowRunTimelineProps>()

const uid = useId()
const scroller = ref<HTMLElement>()
const list = ref<HTMLElement>()
const cardEl = ref<HTMLElement>()
const width = ref(MIN_W + PAD_X * 2)
const W = computed(() => Math.max(MIN_W, width.value - PAD_X * 2))

const clock = ref(0)
const now = computed(() => props.now ?? clock.value)
const t0 = computed(() => ms(props.from))
const t1 = computed(() => ms(props.to))
const x = (t: number) => ((t - t0.value) / (t1.value - t0.value)) * W.value

// The hatched part follows the clock a little later, so it glides when the clock jumps
const root = ref<HTMLElement>()
const trail = ref(now.value)
useTicker(root, (dt) => {
  const rest = now.value - trail.value
  trail.value = Math.abs(x(now.value) - x(trail.value)) < 0.1 ? now.value : trail.value + rest * (1 - Math.exp(-Math.min(dt, 300) / 270))
}, { fps: 15, active: () => trail.value !== now.value })

const kindLabel = (k: PhaseKind) => props.labels?.[k] ?? KIND_LABELS[k]

// Axis
const step = computed(() => {
  const pxPerHour = W.value / ((t1.value - t0.value) / HOUR)
  return STEPS.find(s => s * pxPerHour >= 60) ?? 24
})
const ticks = computed(() => {
  const out: number[] = []
  const start = new Date(t0.value)
  start.setMinutes(0, 0, 0)
  for (let t = start.getTime(); t <= t1.value; t += HOUR) {
    if (t >= t0.value && new Date(t).getHours() % step.value === 0) out.push(t)
  }
  return out
})
const days = computed(() => ticks.value.filter(t => new Date(t).getHours() === 0))
const nowX = computed(() => (now.value >= t0.value && now.value <= t1.value ? x(now.value) : null))

// Runs
const rows = computed(() => props.runs
  .map((run) => {
    const phases = run.phases.map((p) => {
      const status = phaseStatus(p)
      const start = ms(p.start)
      const end = p.end != null ? ms(p.end) : run.scheduled ? start : Math.max(start, now.value)
      return { ...p, status, start, end, open: p.end == null && !run.scheduled }
    })
    const start = Math.min(...phases.map(p => p.start))
    const last = Math.max(...phases.map(p => p.end))
    const status = runStatus(run)
    const until = run.until != null ? ms(run.until) : last
    const live = !run.scheduled && phases.some(p => p.open)
    return { run, phases, start, last, live, trackEnd: Math.max(last, until), status }
  })
  .filter(r => r.phases.length && r.trackEnd >= t0.value && r.start <= t1.value))

function hatchWidth(r: (typeof rows.value)[number]) {
  const end = r.live ? Math.max(r.start, Math.min(r.last, trail.value)) : r.last
  return Math.round(Math.max(0, x(end) - x(r.start) + 8) * 10) / 10
}

const legend = computed(() => KINDS.filter(k => k !== 'trigger' && props.runs.some(r => r.phases.some(p => p.kind === k))))

function lineFor(s: PhaseStatus, scheduled?: boolean) {
  if (scheduled) return 'wrtc-line-plan'
  return { done: 'wrtc-line-done', running: 'wrtc-line-run', waiting: 'wrtc-line-wait', failed: 'wrtc-line-fail' }[s]
}

function ariaFor(r: (typeof rows.value)[number]) {
  const name = [r.run.label, r.run.subject].filter(Boolean).join(', ')
  const open = r.status === 'running' || r.status === 'needs-you'
  return `${r.run.scheduled ? 'Upcoming run' : `Run ${name}`}${r.run.scheduled && r.run.subject ? `, ${r.run.subject}` : ''} – ${RUN_STATUS[r.status]}, ${hhmm(r.start)} to ${open ? 'now' : hhmm(r.trackEnd)}`
}

// Focus and pointing share one "active" run
const active = ref<string | null>(null)
const activeRow = computed(() => rows.value.find(r => r.run.id === active.value))
const activeIndex = computed(() => rows.value.findIndex(r => r.run.id === active.value))
const cardTop = ref(0)
watch([active, () => rows.value.length], async () => {
  if (!activeRow.value) return
  await nextTick()
  // Below the track when it fits, otherwise above the row
  const listH = rows.value.length * ROW + LIST_PAD * 2
  const h = cardEl.value?.offsetHeight ?? 0
  const rowTop = LIST_PAD + activeIndex.value * ROW
  cardTop.value = rowTop + 48 + h <= listH ? rowTop + 48 : Math.max(0, rowTop - h - 2)
})
const cardLeft = computed(() => {
  if (!activeRow.value) return 0
  return Math.max(0, Math.min(x(activeRow.value.start) - 10, W.value - 264))
})

// Sideways into the visible part of the scroller
const fitCard = useKeepInside(cardEl, [cardTop, cardLeft], { sideways: true })

function open(id: string) {
  props.onOpen?.(id)
}

// Scroll fades
const fade = ref({ l: false, r: false, b: false })
function onScroll() {
  const s = scroller.value
  const l = list.value
  fade.value = {
    l: !!s && s.scrollLeft > 1,
    r: !!s && s.scrollLeft + s.clientWidth < s.scrollWidth - 1,
    b: !!l && l.scrollTop + l.clientHeight < l.scrollHeight - 1,
  }
  fitCard()
}

let ro: ResizeObserver | undefined
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  clock.value = Date.now()
  timer = setInterval(() => (clock.value = Date.now()), 30_000)
  ro = new ResizeObserver(() => {
    width.value = scroller.value?.clientWidth ?? width.value
    onScroll()
  })
  if (scroller.value) ro.observe(scroller.value)
  if (list.value) ro.observe(list.value)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  ro?.disconnect()
})

const rangeLabel = computed(() => `${dateLabel(t0.value)} – ${dateLabel(t1.value - 1)}`)
</script>

<template>
  <div ref="root" class="wrtc relative w-full min-w-0">
    <span class="wrtc-fade-x left-0 rounded-tl-[14px]" data-side="l" :data-on="fade.l || undefined" aria-hidden="true" />
    <span class="wrtc-fade-x right-0 rounded-tr-[14px]" data-side="r" :data-on="fade.r || undefined" aria-hidden="true" />

    <div ref="scroller" class="overflow-x-auto overflow-y-hidden rounded-t-[14px]" @scroll="onScroll">
      <div class="relative" :style="`width:${W + PAD_X * 2}px`" dir="ltr">
        <div ref="list" class="wrtc-scroll relative overflow-y-auto" :style="`padding-inline:${PAD_X}px`" @scroll="onScroll">
          <!-- Axis -->
          <div class="wrtc-axis sticky top-0 z-10 -mx-7 h-16 px-7" aria-hidden="true">
            <div class="relative h-full">
            <span v-for="d in days" :key="`g${d}`" class="wrtc-grid absolute top-[18px] bottom-0 w-px" :style="`left:${x(d)}px`" />
            <span v-if="nowX != null" class="wrtc-now absolute top-[55px] bottom-0 w-px" :style="`left:${nowX}px`" />
            <div class="absolute inset-x-0 top-4 h-[18px]">
              <i v-for="t in ticks" :key="`t${t}`" class="wrtc-tick absolute top-1.5 h-1.5 w-px rounded-[0.5px]" :style="`left:${x(t)}px`" />
              <span v-for="d in days.filter(d => x(d) < W - 40)" :key="`d${d}`" class="wrtc-day absolute top-0 pr-1 pl-px text-[11px]/[18px] font-medium tracking-[0.04em] uppercase" :style="`left:${x(d)}px`">{{ dayLabel(d) }}</span>
            </div>
            <div class="absolute inset-x-0 top-[37px] h-[18px]">
              <span
                v-for="t in ticks"
                :key="`h${t}`"
                class="wrtc-hour absolute top-px -translate-x-1/2 px-0.5 text-[11px]/4 tabular-nums"
                :style="`left:${x(t)}px;opacity:${(nowX != null && Math.abs(x(t) - nowX) < 34) || (activeRow && Math.abs(x(t) - x(activeRow.start)) < 34) ? 0 : 1}`"
              >{{ hhmm(t) }}</span>
              <span v-if="activeRow" class="wrtc-start-chip absolute top-0 -translate-x-1/2 rounded-[5px] px-1.5 text-[11px]/[18px] tabular-nums" :style="`left:${x(activeRow.start)}px`">{{ hhmm(activeRow.start) }}</span>
              <span v-if="nowX != null" class="wrtc-now-chip absolute top-0 -translate-x-1/2 rounded-[5px] px-1.5 text-[11px]/[18px] font-medium tabular-nums" :style="`left:${nowX}px`">{{ hhmm(now) }}</span>
            </div>
            </div>
          </div>

          <!-- Body -->
          <div class="relative">
            <span v-for="d in days" :key="`bg${d}`" class="wrtc-grid absolute inset-y-0 w-px" :style="`left:${x(d)}px`" aria-hidden="true" />
            <span
              v-if="activeRow"
              class="wrtc-span absolute inset-y-0"
              :style="`left:${x(activeRow.start)}px;width:${Math.max(1, x(activeRow.status === 'running' || activeRow.status === 'needs-you' ? Math.max(now, activeRow.last) : activeRow.trackEnd) - x(activeRow.start))}px`"
              aria-hidden="true"
            />
            <span v-if="nowX != null" class="wrtc-now absolute inset-y-0 w-px" :style="`left:${nowX}px`" aria-hidden="true" />

            <ol class="relative m-0 list-none p-0 py-2" aria-label="Runs">
              <li
                v-for="r in rows"
                :key="r.run.id"
                class="wrtc-row relative h-16"
                :data-dim="active && active !== r.run.id ? '' : undefined"
                :data-scheduled="r.run.scheduled || undefined"
              >
                <span class="absolute top-0 flex h-4 max-w-[60%] items-center gap-1.5 whitespace-nowrap" :style="`left:${Math.min(x(r.start) - 6, W - 240)}px`">
                  <bdi class="text-xs/4 font-medium text-(--wrtc-label)">{{ r.run.label }}</bdi>
                  <bdi v-if="r.run.subject" class="truncate text-xs/4 text-(--wrtc-dimmed)">{{ r.run.subject }}</bdi>
                  <span v-if="r.status === 'needs-you' || r.status === 'failed'" class="wrtc-pill" :data-tone="r.status">{{ RUN_STATUS[r.status] }}</span>
                </span>

                <button
                  type="button"
                  class="wrtc-track absolute top-5 h-[18px] rounded-[9px]"
                  :style="`left:${x(r.start) - 10}px;width:${Math.max(18, x(r.trackEnd) - x(r.start) + 20)}px`"
                  :aria-label="ariaFor(r)"
                  :aria-describedby="active === r.run.id ? `${uid}-card` : undefined"
                  @mouseenter="active = r.run.id"
                  @mouseleave="active = null"
                  @focus="active = r.run.id"
                  @blur="active = null"
                  @click="open(r.run.id)"
                >
                  <span
                    v-if="!r.run.scheduled"
                    class="wrtc-hatch absolute top-0.5 left-0.5 h-3.5 rounded-[7px]"
                    :data-live="r.status === 'running' || r.status === 'needs-you' || undefined"
                    :style="`width:${hatchWidth(r)}px;--wrtc-w:${Math.ceil(hatchWidth(r) / 24) * 24}px`"
                  />
                </button>

                <span v-for="p in r.phases" :key="p.id" class="pointer-events-none absolute inset-0" aria-hidden="true">
                  <span
                    class="absolute top-[28.25px] h-[1.5px] rounded-[1px]"
                    :class="lineFor(p.status, r.run.scheduled)"
                    :style="`left:${x(p.start)}px;width:${Math.max(0, x(p.end) - x(p.start))}px`"
                  />
                  <span class="wrtc-dot absolute top-[26.75px] size-[4.5px] -translate-x-1/2 rounded-full" :style="`left:${x(p.start)}px;background:${r.run.scheduled ? 'var(--wrtc-plan)' : DOT[p.kind]}`" />
                  <span
                    v-if="!p.open"
                    class="wrtc-end absolute top-[27px] size-1 rotate-45 rounded-[0.75px]"
                    :class="lineFor(p.status, r.run.scheduled)"
                    :style="`left:${x(p.end) - 2}px`"
                  />
                  <span v-else class="wrtc-head absolute top-[25.5px] size-[7px] -translate-x-1/2 rounded-full" :data-status="p.status" :style="`left:${x(p.end)}px`" />
                  <bdi
                    v-if="!r.run.scheduled && x(p.end) - x(p.start) >= textWidth(p.title)"
                    class="wrtc-phase absolute top-[42px] max-w-[200px] -translate-x-1/2 truncate text-[11px]/[14px]"
                    :data-status="p.status"
                    :style="`left:${(x(p.start) + x(p.end)) / 2}px`"
                  >{{ p.title }}</bdi>
                </span>
              </li>
            </ol>

            <!-- Card of the active run -->
            <div
              v-if="activeRow"
              :id="`${uid}-card`"
              ref="cardEl"
              role="tooltip"
              class="wrtc-card pointer-events-none absolute z-20 w-[264px] rounded-xl p-3 text-xs/4"
              :style="`left:${cardLeft}px;top:${cardTop}px`"
            >
              <span class="flex items-center justify-between gap-2 pb-2.5">
                <span class="flex min-w-0 items-baseline gap-1.5 text-[13px]/5 font-medium text-(--wrtc-strong)">
                  <bdi>{{ activeRow.run.scheduled ? 'Upcoming run' : activeRow.run.label }}</bdi>
                  <bdi v-if="activeRow.run.subject" class="truncate text-xs/5 font-normal text-(--wrtc-dimmed)">{{ activeRow.run.subject }}</bdi>
                </span>
                <span class="wrtc-status" :data-tone="activeRow.status">{{ RUN_STATUS[activeRow.status] }}</span>
              </span>
              <span class="wrtc-card-rows grid gap-1.5 pt-2.5">
                <span v-for="p in activeRow.phases" :key="p.id" class="flex items-start gap-2">
                  <span class="grid h-4 w-4 shrink-0 place-items-center">
                    <span v-if="p.kind === 'agent'" class="wrtc-mark grid" :data-live="p.status === 'running' || undefined">
                      <i v-for="(on, i) in MARK" :key="i" :style="p.status === 'running' ? { animationDelay: `${(Math.floor(i / 3) + (i % 3)) * 0.12}s` } : { opacity: on }" />
                    </span>
                    <i v-else class="size-1.5 rounded-full" :style="{ background: p.status === 'failed' ? 'var(--wrtc-fail)' : DOT[p.kind] }" />
                  </span>
                  <span class="min-w-0 flex-1">
                    <bdi class="block truncate text-(--wrtc-ink)">{{ p.title }}</bdi>
                    <bdi v-if="p.note" class="block truncate text-[11.5px]/4" :class="p.status === 'failed' ? 'text-(--wrtc-fail-ink)' : 'text-(--wrtc-dimmed)'">{{ p.note }}</bdi>
                  </span>
                  <span class="shrink-0 tabular-nums" :class="p.status === 'running' ? 'text-(--wrtc-run-ink)' : p.status === 'waiting' ? 'text-(--wrtc-wait-ink)' : 'text-(--wrtc-dimmed)'">
                    {{ activeRow.run.scheduled ? hhmm(p.start) : `${duration(p.end - p.start)}${p.open ? ' so far' : ''}` }}
                  </span>
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
    <span class="wrtc-fade-b" :data-on="fade.b || undefined" aria-hidden="true" />

    <footer class="wrtc-footer flex min-h-[37px] flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1.5 pr-3 pl-4">
      <ul class="m-0 flex list-none flex-wrap items-center gap-x-3 gap-y-1 p-0" aria-label="Phases">
        <li v-for="k in legend" :key="k" class="flex h-4 items-center" :class="k === 'agent' ? 'gap-1' : 'gap-1.5'">
          <span v-if="k === 'agent'" class="wrtc-mark grid" aria-hidden="true">
            <i v-for="(on, i) in MARK" :key="i" :style="{ opacity: on }" />
          </span>
          <i v-else class="size-1.5 rounded-full" :style="{ background: DOT[k] }" aria-hidden="true" />
          <bdi class="text-[11.5px]/4 text-(--wrtc-muted)">{{ kindLabel(k) }}</bdi>
        </li>
      </ul>
      <span class="flex items-center gap-0.5">
        <button v-if="onShift" type="button" class="wrtc-shift" aria-label="Earlier" @click="onShift(-1)">
          <UIcon name="i-lucide-chevron-left" class="size-3.5" />
        </button>
        <span class="px-1 text-[11.5px]/5 whitespace-nowrap text-(--wrtc-ink)">{{ rangeLabel }}</span>
        <button v-if="onShift" type="button" class="wrtc-shift" aria-label="Later" @click="onShift(1)">
          <UIcon name="i-lucide-chevron-right" class="size-3.5" />
        </button>
      </span>
    </footer>
  </div>
</template>

<style>
.wrtc {
  --wrtc-focus: rgb(0 96 226 / 0.7);
  --ui-wrtc-max-height: 560px;
  --wrtc-card: #fff;
  --wrtc-strong: #000;
  --wrtc-ink: rgb(0 0 0 / 0.88);
  --wrtc-label: rgb(0 0 0 / 0.7);
  --wrtc-muted: rgb(0 0 0 / 0.61);
  --wrtc-dimmed: rgb(0 0 0 / 0.45);
  --wrtc-line: rgb(0 0 0 / 0.06);
  --wrtc-grid: rgb(0 0 0 / 0.09);
  --wrtc-tick: rgb(0 0 0 / 0.27);
  --wrtc-plan: rgb(0 0 0 / 0.27);
  --wrtc-done: rgb(91 85 133);
  --wrtc-run: rgb(240 82 156);
  --wrtc-run-ink: rgb(200 50 122);
  --wrtc-run-bg: rgb(240 82 156 / 0.12);
  --wrtc-wait-ink: rgb(217 101 11);
  --wrtc-wait-bg: rgb(242 138 46 / 0.16);
  --wrtc-fail: rgb(229 72 77);
  --wrtc-fail-ink: rgb(196 50 10);
  --wrtc-fail-bg: rgb(229 72 77 / 0.12);
  --wrtc-ok-ink: rgb(15 154 74);
  --wrtc-ok-bg: rgb(22 179 90 / 0.15);
  --wrtc-neutral-bg: rgb(0 0 0 / 0.06);
  --wrtc-trigger: rgb(0 0 0 / 0.35);
  --wrtc-lookup: rgb(20 179 240);
  --wrtc-agent: rgb(1 144 254);
  --wrtc-mark: rgb(0 96 226 / 0.78);
  --wrtc-approval: rgb(242 138 46);
  --wrtc-action: rgb(95 200 138);
  --wrtc-wait: rgb(166 81 240);
  --wrtc-record: rgb(19 179 160);
  --wrtc-nowline: rgb(94 62 224 / 0.28);
  --wrtc-now-bg: rgb(43 37 82);
  --wrtc-now-ink: #fff;
  --wrtc-hatch: rgb(94 62 224 / 0.15);
  --wrtc-hatch-bg: rgb(94 62 224 / 0.08);
  --wrtc-sheen: rgb(255 255 255 / 0.9);
  --wrtc-span: rgb(94 62 224 / 0.04);
  --wrtc-track: #fff;
  --wrtc-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --wrtc-track-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.06), 0 2px 6px -2px rgb(0 0 0 / 0.06);
  --wrtc-card-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 4px 12px -2px rgb(0 0 0 / 0.12), 0 12px 32px -8px rgb(0 0 0 / 0.12);
  --wrtc-pop: #fff;
  background: var(--wrtc-card);
  border-radius: 14px;
  box-shadow: var(--wrtc-shadow);
  color: var(--wrtc-muted);
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  font-size: 13px;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
}
.dark .wrtc,
[data-theme='dark'] .wrtc {
  --wrtc-focus: rgb(77 141 255 / 0.8);
  --wrtc-card: rgb(28 28 31);
  --wrtc-strong: #fff;
  --wrtc-ink: rgb(255 255 255 / 0.9);
  --wrtc-label: rgb(255 255 255 / 0.75);
  --wrtc-muted: rgb(255 255 255 / 0.62);
  --wrtc-dimmed: rgb(255 255 255 / 0.45);
  --wrtc-line: rgb(255 255 255 / 0.08);
  --wrtc-grid: rgb(255 255 255 / 0.11);
  --wrtc-tick: rgb(255 255 255 / 0.28);
  --wrtc-plan: rgb(255 255 255 / 0.28);
  --wrtc-done: rgb(169 163 214);
  --wrtc-run: rgb(255 111 176);
  --wrtc-run-ink: rgb(255 140 194);
  --wrtc-run-bg: rgb(255 111 176 / 0.16);
  --wrtc-wait-ink: rgb(255 173 102);
  --wrtc-wait-bg: rgb(242 138 46 / 0.18);
  --wrtc-fail: rgb(255 107 95);
  --wrtc-fail-ink: rgb(255 138 122);
  --wrtc-fail-bg: rgb(255 107 95 / 0.16);
  --wrtc-ok-ink: rgb(79 219 138);
  --wrtc-ok-bg: rgb(47 210 122 / 0.18);
  --wrtc-neutral-bg: rgb(255 255 255 / 0.08);
  --wrtc-trigger: rgb(255 255 255 / 0.4);
  --wrtc-agent: rgb(79 157 255);
  --wrtc-mark: rgb(77 141 255 / 0.85);
  --wrtc-nowline: rgb(150 128 255 / 0.4);
  --wrtc-now-bg: rgb(233 230 255);
  --wrtc-now-ink: rgb(28 26 51);
  --wrtc-hatch: rgb(150 128 255 / 0.2);
  --wrtc-hatch-bg: rgb(150 128 255 / 0.12);
  --wrtc-sheen: rgb(255 255 255 / 0.18);
  --wrtc-span: rgb(150 128 255 / 0.06);
  --wrtc-track: rgb(38 38 43);
  --wrtc-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --wrtc-track-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --wrtc-card-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 16px 32px -12px rgb(0 0 0 / 0.6);
  --wrtc-pop: rgb(42 42 47);
  -webkit-font-smoothing: antialiased;
}
.wrtc-scroll { max-height: var(--ui-wrtc-max-height); overscroll-behavior: contain; }
.wrtc-axis { background: var(--wrtc-card); }
.wrtc-grid { background: repeating-linear-gradient(var(--wrtc-grid) 0 3px, transparent 3px 7px); }
.wrtc-tick { background: var(--wrtc-tick); opacity: 0.7; }
.wrtc-day { background: var(--wrtc-card); color: var(--wrtc-muted); }
.wrtc-hour { background: var(--wrtc-card); color: var(--wrtc-dimmed); transition: opacity 160ms; }
.wrtc-now { background: var(--wrtc-nowline); }
.wrtc-now-chip { background: var(--wrtc-now-bg); color: var(--wrtc-now-ink); }
.wrtc-start-chip { background: var(--wrtc-card); color: var(--wrtc-ink); box-shadow: var(--wrtc-track-shadow); }
.wrtc-span { background: var(--wrtc-span); }

.wrtc-row { transition: opacity 220ms; }
.wrtc-row[data-dim] { opacity: 0.35; }
.wrtc-pill {
  display: inline-flex;
  align-items: center;
  height: 16px;
  padding: 0 5px;
  border-radius: 4px;
  font-size: 10.5px;
  line-height: 16px;
  font-weight: 500;
}
.wrtc-pill[data-tone='needs-you'] { color: var(--wrtc-wait-ink); background: var(--wrtc-wait-bg); }
.wrtc-pill[data-tone='failed'] { color: var(--wrtc-fail-ink); background: var(--wrtc-fail-bg); }

.wrtc-track {
  background: var(--wrtc-track);
  box-shadow: var(--wrtc-track-shadow);
  overflow: hidden;
  cursor: pointer;
  transition: box-shadow 200ms;
}
.wrtc-row[data-scheduled] .wrtc-track {
  background:
    repeating-linear-gradient(90deg, var(--wrtc-plan) 0 3px, transparent 3px 6px) top / 100% 1px no-repeat,
    repeating-linear-gradient(90deg, var(--wrtc-plan) 0 3px, transparent 3px 6px) bottom / 100% 1px no-repeat;
  box-shadow: none;
}
.wrtc-track:focus-visible { outline: 2px solid var(--wrtc-focus); outline-offset: 2px; }
.wrtc-hatch { overflow: hidden; }
.wrtc-hatch::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: repeating-linear-gradient(-45deg, var(--wrtc-hatch) 0 1px, transparent 1px 6px) var(--wrtc-hatch-bg);
  mask-image: linear-gradient(90deg, rgb(0 0 0 / 0.25), #000 60%);
}
.wrtc-hatch[data-live]::after {
  content: '';
  position: absolute;
  inset-block: 0;
  left: 0;
  /* In steps: a new size restarts the light on every tick */
  width: calc(var(--wrtc-w) * 0.4);
  background: linear-gradient(90deg, transparent, var(--wrtc-sheen) 50%, transparent);
  opacity: 0.6;
  transform: translateX(calc(var(--wrtc-w) * -0.36));
  animation: wrtc-sheen 2.6s ease-in-out infinite;
}
@keyframes wrtc-sheen { to { transform: translateX(calc(var(--wrtc-w) * 0.96)); } }

.wrtc-line-done { background: var(--wrtc-done); }
.wrtc-line-fail { background: var(--wrtc-fail); }
.wrtc-line-run { background: linear-gradient(90deg, color-mix(in srgb, var(--wrtc-run) 35%, transparent), var(--wrtc-run)); }
.wrtc-line-wait { background: repeating-linear-gradient(90deg, var(--wrtc-approval) 0 4px, transparent 4px 7px); }
.wrtc-line-plan { background: repeating-linear-gradient(90deg, var(--wrtc-plan) 0 2px, transparent 2px 5px); }
.wrtc-end.wrtc-line-plan { background: var(--wrtc-plan); }
.wrtc-dot { box-shadow: 0 0 0 1.5px var(--wrtc-card); }
.wrtc-end { box-shadow: 0 0 0 1.5px var(--wrtc-card); animation: wrtc-pop 320ms cubic-bezier(0.32, 0.72, 0.24, 1); }
@keyframes wrtc-pop { from { scale: 0.3; opacity: 0; } }
.wrtc-head { background: var(--wrtc-card); --wrtc-head: var(--wrtc-run); box-shadow: inset 0 0 0 1.5px var(--wrtc-head); }
.wrtc-head[data-status='waiting'] { --wrtc-head: var(--wrtc-approval); }
.wrtc-head::after {
  content: '';
  position: absolute;
  inset: -3px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--wrtc-head) 18%, transparent);
  opacity: 0;
  animation: wrtc-halo 2.2s ease-out infinite;
}
.wrtc-head[data-status='waiting']::after { animation-duration: 1.3s; }
@keyframes wrtc-halo { 0% { transform: scale(0.6); opacity: 0.9; } 70%, 100% { transform: scale(2); opacity: 0; } }

.wrtc-phase { color: var(--wrtc-dimmed); }
.wrtc-phase[data-status='running'] { color: var(--wrtc-run-ink); }
.wrtc-phase[data-status='waiting'] { color: var(--wrtc-wait-ink); }
.wrtc-phase[data-status='failed'] { color: var(--wrtc-fail-ink); }

.wrtc-card {
  background: var(--wrtc-pop);
  box-shadow: var(--wrtc-card-shadow);
  color: var(--wrtc-muted);
  animation: wrtc-card 160ms cubic-bezier(0.22, 1, 0.36, 1);
}
.wrtc-card-rows { border-top: 1px solid var(--wrtc-line); }
@keyframes wrtc-card { from { opacity: 0; transform: translateY(-4px); } }
.wrtc-status {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 10px;
  font-size: 11.5px;
  font-weight: 500;
  white-space: nowrap;
}
.wrtc-status[data-tone='running'] { color: var(--wrtc-run-ink); background: var(--wrtc-run-bg); }
.wrtc-status[data-tone='needs-you'] { color: var(--wrtc-wait-ink); background: var(--wrtc-wait-bg); }
.wrtc-status[data-tone='failed'] { color: var(--wrtc-fail-ink); background: var(--wrtc-fail-bg); }
.wrtc-status[data-tone='done'] { color: var(--wrtc-ok-ink); background: var(--wrtc-ok-bg); }
.wrtc-status[data-tone='scheduled'] { color: var(--wrtc-muted); background: var(--wrtc-neutral-bg); }

.wrtc-mark { grid-template-columns: repeat(3, 3px); grid-auto-rows: 3px; gap: 1.5px; }
.wrtc-mark i { border-radius: 0.75px; background: var(--wrtc-mark); }
.wrtc-mark[data-live] i { animation: wrtc-pixel 1.2s ease-in-out infinite; }
@keyframes wrtc-pixel { 50% { opacity: 0.2; } }

.wrtc-footer { border-top: 1px solid var(--wrtc-line); }
.wrtc-shift {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 5px;
  color: var(--wrtc-muted);
  cursor: pointer;
}
.wrtc-shift:hover { background: var(--wrtc-neutral-bg); color: var(--wrtc-ink); }
.wrtc-shift:focus-visible { outline: 2px solid var(--wrtc-focus); outline-offset: 1px; }

.wrtc-fade-x {
  position: absolute;
  top: 0;
  z-index: 15;
  width: 40px;
  height: calc(100% - 37px);
  background: linear-gradient(90deg, var(--wrtc-card), transparent);
  pointer-events: none;
  opacity: 0;
  transition: opacity 200ms;
}
.wrtc-fade-x[data-side='r'] { background: linear-gradient(270deg, var(--wrtc-card), transparent); }
.wrtc-fade-b {
  position: absolute;
  inset-inline: 0;
  bottom: 37px;
  height: 32px;
  background: linear-gradient(0deg, var(--wrtc-card), transparent);
  pointer-events: none;
  opacity: 0;
  transition: opacity 200ms;
}
.wrtc-fade-x[data-on], .wrtc-fade-b[data-on] { opacity: 1; }

@media (prefers-reduced-motion: reduce) {
  .wrtc-head::after, .wrtc-hatch[data-live]::after, .wrtc-end, .wrtc-card, .wrtc-mark i { animation: none; }
  .wrtc-row { transition: none; }
}
</style>

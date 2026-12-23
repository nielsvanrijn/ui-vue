<script lang="ts">
import type { PhaseKind } from '../../agents/workflow-run-timeline/workflow-run-timeline'

// Label steps for the axis, the first that leaves 80px between labels wins
const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200].map(s => s * 1000)
const ROW = 64
const ROWS_SHOWN = 3
const PAD = 8
const MIN_W = 620
const MARK = [0, 1, 0, 1, 0, 1, 1, 0, 1]

const DOT: Record<PhaseKind, string> = {
  trigger: 'var(--wfm-trigger)',
  lookup: 'var(--wfm-lookup)',
  agent: 'var(--wfm-agent)',
  approval: 'var(--wfm-approval)',
  action: 'var(--wfm-action)',
  wait: 'var(--wfm-wait)',
  record: 'var(--wfm-record)',
}

const pad = (n: number) => String(n).padStart(2, '0')
function clockLabel(t: number, seconds: boolean) {
  const d = new Date(t)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}${seconds ? `:${pad(d.getSeconds())}` : ''}`
}
function took(d: number) {
  const s = Math.max(0, Math.round(d / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m}m${s % 60 ? ` ${s % 60}s` : ''}` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`
}
// Room a phase needs before its name is drawn under it
const textWidth = (s: string) => s.length * 6 + 14
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import ComputerUse, { type ComputerUseProps } from '../../agents/computer-use/ComputerUse.vue'
import { KINDS, KIND_LABELS, RUN_STATUS, ms, phaseStatus, runStatus } from '../../agents/workflow-run-timeline/workflow-run-timeline'
import type { PhaseStatus, WorkflowRun } from '../../agents/workflow-run-timeline/workflow-run-timeline'

export interface WorkflowMonitorProps {
  /** The workflow's name – labels the block for screen readers */
  title?: string
  /** Everything Computer Use takes; Take over and Hand back move onto the page's corner */
  agent: ComputerUseProps
  /** A run per page the agent visits, its clicks and entries as phases; a phase with start = end is a dot */
  runs: WorkflowRun[]
  from: number | Date
  to: number | Date
  /** A clock you control – without it the now line follows real time */
  now?: number
  /** Your own names for the phase kinds in the legend */
  labels?: Partial<Record<PhaseKind, string>>
  /** Shows buttons beside the range to move it */
  onShift?: (dir: -1 | 1) => void
  /** Called when a run on the log is clicked */
  onOpen?: (id: string) => void
}

const props = withDefaults(defineProps<WorkflowMonitorProps>(), {
  title: 'Workflow',
})
defineSlots<{ 'default'?: () => unknown, 'model-logo'?: () => unknown }>()

const uid = useId()

// --- The browser
const useProps = computed(() => {
  const { onTakeOver: _t, onHandBack: _h, ...rest } = props.agent
  return rest
})
const control = computed(() => props.agent.control ?? 'agent')
const finished = computed(() => props.agent.status === 'done' || props.agent.status === 'failed' || props.agent.current >= props.agent.steps.length)
const canTake = computed(() => !finished.value && control.value === 'agent' && !!props.agent.onTakeOver)
const canGive = computed(() => !finished.value && control.value === 'you' && !!props.agent.onHandBack)

// --- The log
const scroller = ref<HTMLElement>()
const body = ref<HTMLElement>()
const cardEl = ref<HTMLElement>()
const width = ref(MIN_W)
const clock = ref(0)
const now = computed(() => props.now ?? clock.value)
const t0 = computed(() => ms(props.from))
const t1 = computed(() => Math.max(ms(props.to), t0.value + 1000))
const pct = (t: number) => ((t - t0.value) / (t1.value - t0.value)) * 100
const kindLabel = (k: PhaseKind) => props.labels?.[k] ?? KIND_LABELS[k]

const axis = computed(() => {
  const span = t1.value - t0.value
  const step = STEPS.find(s => (s / span) * width.value >= 80) ?? 86_400_000
  const labels: number[] = []
  const ticks: number[] = []
  for (let t = Math.ceil(t0.value / step) * step; t <= t1.value; t += step) {
    labels.push(t)
    if (t + step / 2 <= t1.value) ticks.push(t + step / 2)
  }
  return { labels, ticks, seconds: step < 60_000 }
})
const nowPct = computed(() => (now.value >= t0.value && now.value <= t1.value ? pct(now.value) : null))

const rows = computed(() => props.runs
  .map((run) => {
    const phases = run.phases.map((p) => {
      const status = phaseStatus(p)
      const start = ms(p.start)
      const end = p.end != null ? ms(p.end) : Math.max(start, now.value)
      return { ...p, status, start, end, open: p.end == null }
    })
    const start = Math.min(...phases.map(p => p.start))
    const last = Math.max(...phases.map(p => p.end))
    const until = run.until != null ? Math.max(last, ms(run.until)) : last
    // Spans first, then the clicks and entries in time order – drawn on top of the spans and listed after them
    const listed = [...phases].sort((a, b) => Number(b.kind === 'agent' || b.kind === 'approval') - Number(a.kind === 'agent' || a.kind === 'approval') || a.start - b.start)
    return { run, phases, listed, start, last, until, status: runStatus(run) }
  })
  .filter(r => r.phases.length))

const legend = computed(() => KINDS.filter(k => props.runs.some(r => r.phases.some(p => p.kind === k))))

function lineFor(s: PhaseStatus) {
  return { done: 'wfm-line-done', running: 'wfm-line-run', waiting: 'wfm-line-wait', failed: 'wfm-line-fail' }[s]
}
function ariaFor(r: (typeof rows.value)[number]) {
  const live = r.status === 'running' || r.status === 'needs-you'
  return `Run ${[r.run.label, r.run.subject].filter(Boolean).join(', ')} – ${RUN_STATUS[r.status]}, ${clockLabel(r.start, true)} to ${live ? 'now' : clockLabel(r.until, true)}`
}

// Pointing or focus opens a run's card
const active = ref<string | null>(null)
const activeRow = computed(() => rows.value.find(r => r.run.id === active.value))
const activeIndex = computed(() => rows.value.findIndex(r => r.run.id === active.value))
const cardTop = ref(0)
watch([active, () => rows.value.length], async () => {
  if (!activeRow.value) return
  await nextTick()
  const h = cardEl.value?.offsetHeight ?? 0
  const rowTop = PAD + activeIndex.value * ROW
  const room = Math.max(body.value?.scrollHeight ?? 0, PAD * 2 + ROWS_SHOWN * ROW)
  cardTop.value = rowTop + 48 + h <= room ? rowTop + 48 : Math.max(0, rowTop - h - 2)
})
const cardLeft = computed(() => (activeRow.value ? `clamp(0px, ${pct(activeRow.value.start)}% - 10px, 100% - 264px)` : '0px'))

// Rows past the third scroll inside the tray and fade out at its bottom
const fadeBottom = ref(false)
function onScroll() {
  const b = body.value
  fadeBottom.value = !!b && b.scrollTop + b.clientHeight < b.scrollHeight - 1
}
watch(() => rows.value.length, () => nextTick(onScroll))

let ro: ResizeObserver | undefined
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  clock.value = Date.now()
  timer = setInterval(() => (clock.value = Date.now()), 250)
  ro = new ResizeObserver(() => {
    width.value = Math.max(MIN_W, (scroller.value?.clientWidth ?? MIN_W + 84) - 84)
    onScroll()
  })
  if (scroller.value) ro.observe(scroller.value)
  onScroll()
})
onBeforeUnmount(() => {
  clearInterval(timer)
  ro?.disconnect()
})
</script>

<template>
  <section class="wfm @container w-full min-w-0 overflow-hidden rounded-[14px]" :aria-label="title">
    <div class="relative">
      <ComputerUse v-bind="useProps">
        <slot />
        <template v-if="$slots['model-logo']" #model-logo>
          <slot name="model-logo" />
        </template>
      </ComputerUse>
      <button v-if="canTake" type="button" class="wfm-take" @click="agent.onTakeOver?.()">
        <UIcon name="i-lucide-hand" class="size-[13px]" aria-hidden="true" />Take over
      </button>
      <button v-else-if="canGive" type="button" class="wfm-take" data-solid @click="agent.onHandBack?.()">
        <UIcon name="i-lucide-undo-2" class="size-[13px]" aria-hidden="true" />Hand back
      </button>
    </div>

    <!-- The log -->
    <div class="relative">
      <div ref="scroller" class="wfm-tray mx-1.5 overflow-x-auto overflow-y-hidden rounded-[10px]">
        <div class="relative mx-[42px]" :style="{ width: `${width}px` }" dir="ltr">
          <div class="relative h-11" aria-hidden="true">
            <span v-for="t in axis.labels" :key="`g${t}`" class="wfm-grid absolute top-[34px] bottom-0 w-px" :style="{ left: `${pct(t)}%` }" />
            <span v-if="nowPct != null" class="wfm-now absolute top-[35px] bottom-0 -ml-px w-px" :style="{ left: `${nowPct}%` }" />
            <i v-for="t in axis.ticks" :key="`t${t}`" class="wfm-tick absolute top-[17px] -ml-px h-1.5 w-px rounded-[0.5px]" :style="{ left: `${pct(t)}%` }" />
            <span
              v-for="t in axis.labels"
              :key="`l${t}`"
              class="wfm-label absolute top-3 -translate-x-1/2 px-0.5 text-[11px]/4 tabular-nums"
              :style="{ left: `${pct(t)}%`, opacity: (nowPct != null && Math.abs(pct(t) - nowPct) * width / 100 < 56) || (activeRow && Math.abs(pct(t) - pct(activeRow.start)) * width / 100 < 56) ? 0 : 1 }"
            >{{ clockLabel(t, axis.seconds) }}</span>
            <span v-if="activeRow" class="wfm-start-chip absolute top-[11px] -translate-x-1/2 rounded-[5px] px-1.5 text-[11px]/[18px] tabular-nums" :style="{ left: `${pct(activeRow.start)}%` }">{{ clockLabel(activeRow.start, axis.seconds) }}</span>
            <span v-if="nowPct != null" class="wfm-now-chip absolute top-[11px] z-[1] -translate-x-1/2 rounded-[5px] px-1.5 text-[11px]/[18px] font-medium tabular-nums" :style="{ left: `${nowPct}%` }">{{ clockLabel(now, axis.seconds) }}</span>
          </div>

          <div ref="body" class="wfm-body relative overflow-x-hidden overflow-y-auto" :style="{ height: `${PAD * 2 + ROWS_SHOWN * ROW}px` }" @scroll="onScroll">
            <div class="relative" :style="{ minHeight: `${PAD * 2 + Math.max(ROWS_SHOWN, rows.length) * ROW}px` }">
              <span v-for="t in axis.labels" :key="`b${t}`" class="wfm-grid absolute inset-y-0 w-px" :style="{ left: `${pct(t)}%` }" aria-hidden="true" />
              <span
                v-if="activeRow"
                class="wfm-span absolute inset-y-0"
                :style="{ left: `${pct(activeRow.start)}%`, width: `${Math.max(0, pct(activeRow.status === 'running' || activeRow.status === 'needs-you' ? Math.max(now, activeRow.last) : activeRow.until) - pct(activeRow.start))}%` }"
                aria-hidden="true"
              />
              <span v-if="nowPct != null" class="wfm-now absolute inset-y-0 -ml-px w-px" :style="{ left: `${nowPct}%` }" aria-hidden="true" />

              <ol class="relative m-0 list-none p-0 py-2" aria-label="Runs">
                <li
                  v-for="r in rows"
                  :key="r.run.id"
                  class="wfm-row relative h-16"
                  :data-dim="active && active !== r.run.id ? '' : undefined"
                >
                  <span class="absolute top-0 flex h-4 max-w-[60%] items-center gap-1.5 whitespace-nowrap" :style="{ left: `clamp(0px, ${pct(r.start)}% - 6px, 100% - 240px)` }">
                    <bdi class="wfm-id text-xs/4 font-medium">{{ r.run.label }}</bdi>
                    <bdi v-if="r.run.subject" class="wfm-dimmed min-w-0 truncate text-xs/4">{{ r.run.subject }}</bdi>
                    <span v-if="r.status === 'needs-you' || r.status === 'failed'" class="wfm-pill" :data-tone="r.status">{{ RUN_STATUS[r.status] }}</span>
                  </span>

                  <button
                    type="button"
                    class="wfm-track absolute top-5 h-[18px] rounded-[9px]"
                    :style="{ left: `calc(${pct(r.start)}% - 10px)`, width: `calc(${Math.max(0, pct(r.until) - pct(r.start))}% + 20px)` }"
                    :aria-label="ariaFor(r)"
                    :aria-describedby="active === r.run.id ? `${uid}-card` : undefined"
                    @mouseenter="active = r.run.id"
                    @mouseleave="active = null"
                    @focus="active = r.run.id"
                    @blur="active = null"
                    @click="onOpen?.(r.run.id)"
                  >
                    <span
                      class="wfm-hatch absolute top-0.5 left-0.5 h-3.5 rounded-[7px]"
                      :data-live="r.status === 'running' || r.status === 'needs-you' || undefined"
                      :style="{ width: `${Math.max(0, pct(r.last) - pct(r.start)) * width / 100 + 8}px` }"
                    />
                  </button>

                  <span v-for="p in r.listed" :key="p.id" class="pointer-events-none absolute inset-0" aria-hidden="true">
                    <template v-if="p.end > p.start || p.open">
                      <span
                        class="absolute top-[28.25px] h-[1.5px] rounded-[1px]"
                        :class="lineFor(p.status)"
                        :style="{ left: `${pct(p.start)}%`, width: `${Math.max(0, pct(p.end) - pct(p.start))}%` }"
                      />
                      <span v-if="!p.open" class="wfm-end absolute top-[27px] -ml-0.5 size-1 rotate-45 rounded-[0.75px]" :class="lineFor(p.status)" :style="{ left: `${pct(p.end)}%` }" />
                      <span v-else class="wfm-head absolute top-[25.5px] size-[7px] -translate-x-1/2 rounded-full" :data-status="p.status" :style="{ left: `${pct(p.end)}%` }" />
                    </template>
                    <span class="wfm-dot absolute top-[26.75px] size-[4.5px] -translate-x-1/2 rounded-full" :style="{ left: `${pct(p.start)}%`, background: p.status === 'failed' ? 'var(--wfm-fail)' : DOT[p.kind] }" />
                    <bdi
                      v-if="(p.end - p.start) / (t1 - t0) * width >= textWidth(kindLabel(p.kind)) && (p.kind === 'agent' || p.kind === 'approval')"
                      class="wfm-phase absolute top-[42px] max-w-[200px] -translate-x-1/2 truncate text-[11px]/[14px]"
                      :data-status="p.status"
                      :style="{ left: `${(pct(p.start) + pct(p.end)) / 2}%` }"
                    >{{ kindLabel(p.kind) }}</bdi>
                  </span>
                </li>
              </ol>

              <div
                v-if="activeRow"
                :id="`${uid}-card`"
                ref="cardEl"
                role="tooltip"
                class="wfm-card pointer-events-none absolute z-20 w-[264px] rounded-xl p-3 text-xs/4"
                :style="{ left: cardLeft, top: `${cardTop}px` }"
              >
                <span class="flex items-center justify-between gap-2 pb-2.5">
                  <span class="flex min-w-0 items-baseline gap-1.5 text-[13px]/5 font-medium">
                    <bdi class="wfm-strong shrink-0">{{ activeRow.run.label }}</bdi>
                    <bdi v-if="activeRow.run.subject" class="wfm-dimmed truncate text-xs/5 font-normal">{{ activeRow.run.subject }}</bdi>
                  </span>
                  <span class="wfm-status" :data-tone="activeRow.status">{{ RUN_STATUS[activeRow.status] }}</span>
                </span>
                <span class="wfm-card-rows grid gap-1.5 pt-2.5">
                  <span v-for="p in activeRow.listed" :key="p.id" class="flex items-start gap-2">
                    <span class="grid h-4 w-4 shrink-0 place-items-center">
                      <span v-if="p.kind === 'agent'" class="wfm-mark grid" :data-live="p.status === 'running' || undefined">
                        <i v-for="(on, i) in MARK" :key="i" :style="p.status === 'running' ? { animationDelay: `${(Math.floor(i / 3) + (i % 3)) * 0.12}s` } : { opacity: on }" />
                      </span>
                      <i v-else class="size-1.5 rounded-full" :style="{ background: p.status === 'failed' ? 'var(--wfm-fail)' : DOT[p.kind] }" />
                    </span>
                    <span class="flex min-w-0 flex-1 items-baseline gap-1.5">
                      <bdi class="wfm-ink shrink-0">{{ p.title }}</bdi>
                      <bdi v-if="p.note" class="min-w-0 truncate" :class="p.status === 'failed' ? 'wfm-fail-ink' : 'wfm-dimmed'">{{ p.note }}</bdi>
                    </span>
                    <span class="shrink-0 tabular-nums" :class="p.status === 'running' ? 'wfm-run-ink' : p.status === 'waiting' ? 'wfm-wait-ink' : 'wfm-dimmed'">
                      {{ took(p.end - p.start) }}{{ p.open ? ' so far' : '' }}
                    </span>
                  </span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <span class="wfm-fade-b" :data-on="fadeBottom || undefined" aria-hidden="true" />
    </div>

    <footer class="flex min-h-[37px] flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1.5 pr-3 pl-4">
      <ul class="m-0 flex list-none flex-wrap items-center gap-x-3 gap-y-0.5 p-0" aria-label="Phases">
        <li v-for="k in legend" :key="k" class="flex h-4 items-center" :class="k === 'agent' ? 'gap-1' : 'gap-[5px]'">
          <span v-if="k === 'agent'" class="wfm-mark grid" aria-hidden="true">
            <i v-for="(on, i) in MARK" :key="i" :style="{ opacity: on }" />
          </span>
          <i v-else class="size-1.5 rounded-full" :style="{ background: DOT[k] }" aria-hidden="true" />
          <bdi class="wfm-muted text-[11.5px]/4">{{ kindLabel(k) }}</bdi>
        </li>
      </ul>
      <span class="flex items-center gap-0.5">
        <button v-if="onShift" type="button" class="wfm-shift" aria-label="Earlier" @click="onShift(-1)">
          <UIcon name="i-lucide-chevron-left" class="size-3.5" />
        </button>
        <span class="wfm-ink px-1 text-[11.5px]/5 whitespace-nowrap tabular-nums">{{ clockLabel(t0, axis.seconds) }} – {{ clockLabel(t1, axis.seconds) }}</span>
        <button v-if="onShift" type="button" class="wfm-shift" aria-label="Later" @click="onShift(1)">
          <UIcon name="i-lucide-chevron-right" class="size-3.5" />
        </button>
      </span>
    </footer>
  </section>
</template>

<style>
.wfm {
  --wfm-card: var(--ui-bg);
  --wfm-tray: #fafafa;
  --wfm-strong: #000;
  --wfm-ink: rgb(0 0 0 / 0.88);
  --wfm-id: rgb(0 0 0 / 0.7);
  --wfm-muted: rgb(0 0 0 / 0.61);
  --wfm-dimmed: rgb(0 0 0 / 0.45);
  --wfm-line: rgb(0 0 0 / 0.06);
  --wfm-grid: rgb(0 0 0 / 0.09);
  --wfm-tick: rgb(0 0 0 / 0.27);
  --wfm-done: rgb(91 85 133);
  --wfm-run: rgb(240 82 156);
  --wfm-run-ink: rgb(200 50 122);
  --wfm-run-bg: rgb(240 82 156 / 0.12);
  --wfm-wait-ink: rgb(217 101 11);
  --wfm-wait-bg: rgb(242 138 46 / 0.16);
  --wfm-fail: rgb(229 72 77);
  --wfm-fail-ink: rgb(196 50 10);
  --wfm-fail-bg: rgb(229 72 77 / 0.12);
  --wfm-ok-ink: rgb(15 154 74);
  --wfm-ok-bg: rgb(22 179 90 / 0.15);
  --wfm-trigger: rgb(242 178 0);
  --wfm-lookup: rgb(20 179 240);
  --wfm-agent: rgb(1 144 254);
  --wfm-mark: rgb(0 96 226 / 0.78);
  --wfm-approval: rgb(242 138 46);
  --wfm-action: rgb(236 74 95);
  --wfm-wait: rgb(166 81 240);
  --wfm-record: rgb(109 92 246);
  --wfm-nowline: rgb(94 62 224 / 0.28);
  --wfm-now-bg: rgb(43 37 82);
  --wfm-now-ink: #fff;
  --wfm-hatch: rgb(94 62 224 / 0.15);
  --wfm-hatch-bg: rgb(94 62 224 / 0.08);
  --wfm-sheen: rgb(255 255 255 / 0.9);
  --wfm-span: rgb(94 62 224 / 0.04);
  --wfm-track: #fff;
  --wfm-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --wfm-track-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.06), 0 2px 6px -2px rgb(0 0 0 / 0.06);
  --wfm-pop: #fff;
  --wfm-pop-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 4px 12px -2px rgb(0 0 0 / 0.12), 0 12px 32px -8px rgb(0 0 0 / 0.12);
  --wfm-btn: #fff;
  --wfm-btn-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 2px 8px -2px rgb(0 0 0 / 0.16);
  background: var(--wfm-card);
  box-shadow: var(--wfm-shadow);
  color: var(--wfm-muted);
  font-size: 13px;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
}
.dark .wfm,
[data-theme="dark"] .wfm {
  --wfm-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --wfm-tray: rgb(32 32 35);
  --wfm-strong: #fff;
  --wfm-ink: rgb(255 255 255 / 0.9);
  --wfm-id: rgb(255 255 255 / 0.75);
  --wfm-muted: rgb(255 255 255 / 0.62);
  --wfm-dimmed: rgb(255 255 255 / 0.45);
  --wfm-line: rgb(255 255 255 / 0.08);
  --wfm-grid: rgb(255 255 255 / 0.11);
  --wfm-tick: rgb(255 255 255 / 0.28);
  --wfm-done: rgb(169 163 214);
  --wfm-run: rgb(255 111 176);
  --wfm-run-ink: rgb(255 140 194);
  --wfm-run-bg: rgb(255 111 176 / 0.16);
  --wfm-wait-ink: rgb(255 173 102);
  --wfm-wait-bg: rgb(242 138 46 / 0.18);
  --wfm-fail: rgb(255 107 95);
  --wfm-fail-ink: rgb(255 138 122);
  --wfm-fail-bg: rgb(255 107 95 / 0.16);
  --wfm-ok-ink: rgb(79 219 138);
  --wfm-ok-bg: rgb(47 210 122 / 0.18);
  --wfm-agent: rgb(79 157 255);
  --wfm-mark: rgb(77 141 255 / 0.85);
  --wfm-action: rgb(255 107 125);
  --wfm-record: rgb(143 130 255);
  --wfm-nowline: rgb(150 128 255 / 0.4);
  --wfm-now-bg: rgb(233 230 255);
  --wfm-now-ink: rgb(28 26 51);
  --wfm-hatch: rgb(150 128 255 / 0.2);
  --wfm-hatch-bg: rgb(150 128 255 / 0.12);
  --wfm-sheen: rgb(255 255 255 / 0.18);
  --wfm-span: rgb(150 128 255 / 0.06);
  --wfm-track: rgb(38 38 43);
  --wfm-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --wfm-track-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --wfm-pop: rgb(42 42 47);
  --wfm-pop-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 16px 32px -12px rgb(0 0 0 / 0.6);
  --wfm-btn: rgb(28 28 30);
  --wfm-btn-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 2px 8px -2px rgb(0 0 0 / 0.16);
}

/* The browser sits on the block's card; Take over moves onto the page */
.wfm .cuse { background: transparent; box-shadow: none; }
.wfm .cuse-step { display: none; }
.wfm-take {
  position: absolute;
  right: 24px;
  bottom: 24px;
  z-index: 20;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 10px 0 8px;
  border-radius: 6px;
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  color: var(--wfm-ink);
  background: var(--wfm-btn);
  box-shadow: var(--wfm-btn-shadow);
  cursor: pointer;
  animation: wfm-in 240ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
.wfm-take[data-solid] { background: rgb(46 46 46); color: #fff; box-shadow: none; }
.dark .wfm-take[data-solid] { background: rgb(214 214 215); color: #000; }
/* While you have the screen the state chip stays neutral, as in the original's monitor */
.wfm .cuse-badge[data-tone='you'] { background: rgb(0 0 0 / 0.04); color: rgb(0 0 0 / 0.88); }
.wfm .cuse-badge[data-tone='you'] > :first-child { color: rgb(0 0 0 / 0.45); }
.dark .wfm .cuse-badge[data-tone='you'] { background: rgb(255 255 255 / 0.06); color: rgb(255 255 255 / 0.9); }
.dark .wfm .cuse-badge[data-tone='you'] > :first-child { color: rgb(255 255 255 / 0.46); }
.wfm-take:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }

.wfm-tray { background: var(--wfm-tray); --wfm-under: var(--wfm-tray); }
.wfm-strong { color: var(--wfm-strong); }
.wfm-ink { color: var(--wfm-ink); }
.wfm-id { color: var(--wfm-id); }
.wfm-muted { color: var(--wfm-muted); }
.wfm-dimmed { color: var(--wfm-dimmed); }
.wfm-run-ink { color: var(--wfm-run-ink); }
.wfm-wait-ink { color: var(--wfm-wait-ink); }
.wfm-fail-ink { color: var(--wfm-fail-ink); }
.wfm-grid { background: repeating-linear-gradient(var(--wfm-grid) 0 3px, transparent 3px 7px); }
.wfm-tick { background: var(--wfm-tick); opacity: 0.7; }
.wfm-label { background: var(--wfm-tray); color: var(--wfm-dimmed); transition: opacity 160ms; }
.wfm-now { background: var(--wfm-nowline); }
.wfm-now-chip { background: var(--wfm-now-bg); color: var(--wfm-now-ink); }
.wfm-start-chip { background: var(--wfm-track); color: var(--wfm-ink); box-shadow: var(--wfm-track-shadow); }
.wfm-span { background: var(--wfm-span); }
.wfm-body { overscroll-behavior: contain; scrollbar-width: none; }

.wfm-row { transition: opacity 220ms; }
.wfm-row[data-dim] { opacity: 0.35; }
.wfm-row { animation: wfm-in 320ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.wfm-pill {
  display: inline-flex;
  align-items: center;
  height: 16px;
  padding: 0 5px;
  border-radius: 4px;
  font-size: 10.5px;
  line-height: 16px;
  font-weight: 500;
}
.wfm-pill[data-tone="needs-you"] { color: var(--wfm-wait-ink); background: var(--wfm-wait-bg); }
.wfm-pill[data-tone="failed"] { color: var(--wfm-fail-ink); background: var(--wfm-fail-bg); }

.wfm-track {
  background: var(--wfm-track);
  box-shadow: var(--wfm-track-shadow);
  overflow: hidden;
  cursor: pointer;
}
.wfm-track:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.wfm-hatch { overflow: hidden; }
.wfm-hatch::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: repeating-linear-gradient(-45deg, var(--wfm-hatch) 0 1px, transparent 1px 6px) var(--wfm-hatch-bg);
  mask-image: linear-gradient(90deg, rgb(0 0 0 / 0.25), #000 60%);
}
.wfm-hatch[data-live]::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, var(--wfm-sheen) 50%, transparent) -60% 0 / 40% 100% no-repeat;
  opacity: 0.6;
  animation: wfm-sheen 2.6s ease-in-out infinite;
}

.wfm-line-done { background: var(--wfm-done); }
.wfm-line-fail { background: var(--wfm-fail); }
.wfm-line-run { background: linear-gradient(90deg, color-mix(in srgb, var(--wfm-run) 35%, transparent), var(--wfm-run)); }
.wfm-line-wait { background: repeating-linear-gradient(90deg, var(--wfm-approval) 0 4px, transparent 4px 7px); }
.wfm-dot { box-shadow: 0 0 0 1.5px var(--wfm-card); animation: wfm-pop 320ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.wfm-end { box-shadow: 0 0 0 1.5px var(--wfm-card); animation: wfm-pop 320ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.wfm-head { background: var(--wfm-track); --wfm-head: var(--wfm-run); box-shadow: inset 0 0 0 1.5px var(--wfm-head); }
.wfm-head[data-status="waiting"] { --wfm-head: var(--wfm-approval); }
.wfm-head::after {
  content: "";
  position: absolute;
  inset: -3px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--wfm-head) 18%, transparent);
  opacity: 0;
  animation: wfm-halo 2.2s ease-out infinite;
}
.wfm-phase { color: var(--wfm-dimmed); }
.wfm-phase[data-status="running"] { color: var(--wfm-run-ink); }
.wfm-phase[data-status="waiting"] { color: var(--wfm-wait-ink); }
.wfm-phase[data-status="failed"] { color: var(--wfm-fail-ink); }

.wfm-card {
  background: var(--wfm-pop);
  box-shadow: var(--wfm-pop-shadow);
  color: var(--wfm-muted);
  animation: wfm-card 160ms cubic-bezier(0.22, 1, 0.36, 1);
}
.wfm-card-rows { border-top: 1px solid var(--wfm-line); }
.wfm-status {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 10px;
  font-size: 11.5px;
  font-weight: 500;
  white-space: nowrap;
}
.wfm-status[data-tone="running"] { color: var(--wfm-run-ink); background: var(--wfm-run-bg); }
.wfm-status[data-tone="needs-you"] { color: var(--wfm-wait-ink); background: var(--wfm-wait-bg); }
.wfm-status[data-tone="failed"] { color: var(--wfm-fail-ink); background: var(--wfm-fail-bg); }
.wfm-status[data-tone="done"] { color: var(--wfm-ok-ink); background: var(--wfm-ok-bg); }

.wfm-mark { grid-template-columns: repeat(3, 3px); grid-auto-rows: 3px; gap: 1.5px; }
.wfm-mark i { border-radius: 0.75px; background: var(--wfm-mark); }
.wfm-mark[data-live] i { animation: wfm-pixel 1.2s ease-in-out infinite; }

.wfm-shift {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 5px;
  color: var(--wfm-muted);
  cursor: pointer;
}
.wfm-shift:hover { background: var(--wfm-line); color: var(--wfm-ink); }
.wfm-shift:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 1px; }

.wfm-fade-b {
  position: absolute;
  inset-inline: 6px;
  bottom: 0;
  height: 32px;
  border-radius: 0 0 10px 10px;
  background: linear-gradient(0deg, var(--wfm-tray), transparent);
  pointer-events: none;
  opacity: 0;
  transition: opacity 200ms;
}
.wfm-fade-b[data-on] { opacity: 1; }

@keyframes wfm-in { from { opacity: 0; transform: translateY(3px); } }
@keyframes wfm-pop { from { scale: 0.3; opacity: 0; } }
@keyframes wfm-sheen { to { background-position: 160% 0; } }
@keyframes wfm-halo { 0% { transform: scale(0.6); opacity: 0.9; } 70%, 100% { transform: scale(2); opacity: 0; } }
@keyframes wfm-card { from { opacity: 0; transform: translateY(-4px); } }
@keyframes wfm-pixel { 50% { opacity: 0.2; } }
@media (prefers-reduced-motion: reduce) {
  .wfm *, .wfm *::before, .wfm *::after { animation: none !important; transition: none !important; }
}
</style>

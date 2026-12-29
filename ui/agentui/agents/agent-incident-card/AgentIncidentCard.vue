<script lang="ts">
export type { IncidentChange, IncidentPoint, IncidentRun, IncidentStatus } from './incident'

const FOLDED = 80
const TOP = 82
const MAX_RUNS = 3
const STATUS = { ongoing: 'Ongoing', recovering: 'Recovering', resolved: 'Resolved' }
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import PixelMark from '../_shared/PixelMark.vue'
import { filledPattern } from '../_shared/pixel-patterns'
import { useFold } from '../_shared/fold'
import { elapsed, percentFormat, timeFormat } from './incident'
import type { IncidentChange, IncidentPoint, IncidentRun, IncidentStatus } from './incident'
import IncidentChart from './IncidentChart.vue'

export interface AgentIncidentCardProps {
  /** What is wrong, in a few words */
  title: string
  /** Whose incident it is – its pixel mark comes from the id */
  agent: { id: string, name: string, color?: string }
  status?: IncidentStatus
  /** The line, times in ms since 1970; new points at the end run in */
  points: IncidentPoint[]
  /** What is normal, as a dashed line */
  usual?: number
  /** How a value reads – percent of 0–1 by default */
  format?: (value: number) => string
  startedAt?: number
  endedAt?: number
  /** Marks in the chart */
  changes?: IncidentChange[]
  /** The likely cause; `icon` is an Iconify name */
  cause?: { title: string, detail?: string, icon?: string }
  /** How many runs failed in all */
  affected?: number
  /** The first three are shown */
  runs?: IncidentRun[]
  /** The main button's texts */
  action?: { label?: string, busy?: string, done?: string }
  /** Presence shows the main button; it stays busy until a returned promise is done */
  onAction?: () => void | Promise<unknown>
  /** Presence shows "View runs" */
  onViewRuns?: () => void
  open?: boolean
  defaultOpen?: boolean
}

const props = withDefaults(defineProps<AgentIncidentCardProps>(), {
  status: 'ongoing',
  usual: undefined,
  format: percentFormat,
  startedAt: undefined,
  endedAt: undefined,
  changes: () => [],
  cause: undefined,
  affected: undefined,
  runs: () => [],
  action: undefined,
  onAction: undefined,
  onViewRuns: undefined,
  open: undefined,
  defaultOpen: false,
})
const emit = defineEmits<{
  'update:open': [open: boolean]
  'openChange': [open: boolean]
}>()
defineSlots<{
  /** Instead of a failed run's icon */
  runIcon?: (props: { run: IncidentRun }) => unknown
  /** Instead of the cause's pencil */
  causeIcon?: () => unknown
}>()

const bodyId = `${useId()}-details`
const root = ref<HTMLElement>()
const body = ref<HTMLElement>()
const small = ref<HTMLElement>()

const internalOpen = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? internalOpen.value)
const { style: foldStyle, moving } = useFold(root, () => isOpen.value)
function toggle() {
  const next = !isOpen.value
  internalOpen.value = next
  emit('update:open', next)
  emit('openChange', next)
}

const now = computed(() => props.points.at(-1))
const value = computed(() => (now.value ? props.format(now.value.value) : '–'))
const lasted = computed(() => {
  const end = props.endedAt ?? now.value?.time
  return props.startedAt == null || end == null ? undefined : elapsed(Math.max(0, end - props.startedAt))
})
const failed = computed(() => props.affected ?? props.runs.length)
const listed = computed(() => props.runs.slice(0, MAX_RUNS))

// Written on the client only, as the server may live in another time zone
const mounted = ref(false)
const time = computed(() => {
  const format = timeFormat((now.value?.time ?? 0) - (props.points[0]?.time ?? 0))
  return (t: number) => (mounted.value ? format(t) : '')
})

// A resolved incident from a while ago ends at its last point instead of "Now"
const past = computed(() => mounted.value && props.status === 'resolved' && !!now.value && Date.now() - now.value.time > 300_000)

// ── The main button ──
const step = ref<'idle' | 'busy' | 'done' | 'failed'>('idle')
const words = computed(() => ({
  idle: props.action?.label ?? 'Roll back',
  busy: props.action?.busy ?? 'Rolling back',
  done: props.action?.done ?? 'Rolled back',
  failed: 'Try again',
}))
let alive = true
let attempt = 0
async function act() {
  if (!props.onAction || step.value === 'busy' || step.value === 'done') return
  const mine = ++attempt
  step.value = 'busy'
  let next: 'done' | 'failed' = 'done'
  try {
    await props.onAction()
  }
  catch {
    next = 'failed'
  }
  if (alive && mine === attempt) step.value = next
}
// It broke again: there is something to roll back once more
watch(() => props.status, (to, from) => {
  if (to === 'ongoing' && from !== 'ongoing' && step.value === 'done') step.value = 'idle'
})

const news = ref('')
watch(() => props.status, (to) => {
  news.value = to === 'ongoing' ? '' : `${props.title}: ${STATUS[to].toLowerCase()}`
})
const buttonNews = computed(() => (step.value === 'idle' ? '' : words.value[step.value]))

// ── Sizes ──
const width = ref(336)
const slotX = ref(240)
const slotWidth = ref(68)
const bodyHeight = ref<number>()
const estimate = computed(() => 146 + (props.cause ? 60 : 0)
  + (failed.value || listed.value.length ? 28 + (listed.value.length ? 4 + listed.value.length * 28 : 0) : 0)
  + (props.onAction || props.onViewRuns ? 40 : 0) + 12)
const more = computed(() => TOP - FOLDED + (bodyHeight.value ?? estimate.value))
const asleep = ref(false)

function measure() {
  if (!root.value) return
  width.value = Math.max(40, root.value.clientWidth - 24)
  if (small.value) {
    slotX.value = small.value.offsetLeft
    slotWidth.value = small.value.offsetWidth
  }
  if (body.value) bodyHeight.value = body.value.offsetHeight
}
let ro: ResizeObserver | undefined
let io: IntersectionObserver | undefined
onMounted(() => {
  mounted.value = true
  measure()
  ro = new ResizeObserver(measure)
  for (const el of [root.value, small.value, body.value]) if (el) ro.observe(el)
  io = new IntersectionObserver(([entry]) => (asleep.value = !entry?.isIntersecting))
  if (root.value) io.observe(root.value)
})
watch([value, () => props.runs.length], () => nextTick(measure))
onBeforeUnmount(() => {
  alive = false
  ro?.disconnect()
  io?.disconnect()
})
</script>

<template>
  <div
    ref="root"
    class="aidc"
    :data-open="isOpen || undefined"
    :data-moving="moving || undefined"
    :data-asleep="asleep || undefined"
    :style="{ ...foldStyle(), '--aidc-more': `${more}px` }"
  >
    <button type="button" class="aidc-head" :aria-expanded="isOpen" :aria-controls="bodyId" @click="toggle">
      <span class="aidc-row">
        <span class="aidc-tile" :data-status="status" aria-hidden="true">
          <UIcon :key="status === 'resolved' ? 1 : 0" :name="status === 'resolved' ? 'i-lucide-circle-check' : 'i-lucide-triangle-exclamation-point'" class="aidc-in size-4" />
        </span>
        <span class="aidc-title" :title="title" dir="auto">{{ title }}</span>
        <span ref="small" class="aidc-slot" />
        <span class="aidc-value"><bdi>{{ value }}</bdi></span>
      </span>
      <span class="aidc-row aidc-second">
        <PixelMark class="ms-1 me-2.5" :cells="filledPattern(agent.id)" :color="agent.color ?? 'var(--aidc-mark)'" :size="16" />
        <span class="aidc-name" :title="agent.name" dir="auto">{{ agent.name }}</span>
        <span :key="status" class="aidc-tag aidc-in" :data-status="status">{{ STATUS[status] }}</span>
        <span v-if="lasted" class="aidc-lasted">
          <UIcon name="i-lucide-clock" class="aidc-clock size-3.5" />
          <span class="sr-only">Lasted </span><bdi>{{ lasted }}</bdi>
        </span>
        <UIcon name="i-lucide-chevron-down" class="aidc-chev size-3.5" />
      </span>
    </button>

    <IncidentChart
      v-if="points.length"
      :points="points"
      :status="status"
      :usual="usual"
      :started-at="startedAt"
      :ended-at="endedAt"
      :changes="changes"
      :format="format"
      :time="time"
      :width="width"
      :slot-x="slotX"
      :slot-width="slotWidth"
      :open="isOpen"
      :moving="moving"
      :asleep="asleep"
    />

    <div :id="bodyId" ref="body" class="aidc-body" :inert="!isOpen || undefined">
      <div class="aidc-extra aidc-foot" dir="ltr" aria-hidden="true">
        <span>{{ points.length ? time(points[0]!.time) : '' }}</span>
        <span v-if="usual != null" class="flex items-center gap-1.5"><i class="aidc-key" />Usually {{ format(usual) }}</span>
        <span>{{ past ? time(now!.time) : 'Now' }}</span>
      </div>

      <div v-if="cause" class="aidc-extra aidc-cause">
        <span class="aidc-cause-icon">
          <slot name="causeIcon"><UIcon :name="cause.icon ?? 'i-lucide-pencil'" class="size-[15px]" /></slot>
        </span>
        <span class="grid min-w-0">
          <span class="truncate leading-4 font-medium" :title="cause.title" dir="auto">{{ cause.title }}</span>
          <span v-if="cause.detail" class="truncate text-xs/4 text-(--aidc-dim)" :title="cause.detail" dir="auto">{{ cause.detail }}</span>
        </span>
      </div>

      <template v-if="failed || listed.length">
        <div class="aidc-extra mx-3 mt-3 text-xs/4 text-(--aidc-dim) tabular-nums">
          <bdi>{{ failed.toLocaleString('en-US') }} {{ failed === 1 ? 'run' : 'runs' }} failed</bdi>
        </div>
        <ul v-if="listed.length" class="mx-3 mt-1">
          <li v-for="run in listed" :key="run.id" class="aidc-extra flex h-7 items-center gap-2">
            <span class="grid size-4 shrink-0 place-items-center">
              <slot name="runIcon" :run="run"><UIcon :name="run.icon ?? 'i-lucide-circle-x'" class="size-3.5" /></slot>
            </span>
            <span class="min-w-0 shrink truncate" :title="run.label" dir="auto">{{ run.label }}</span>
            <span class="ms-auto flex min-w-[30%] shrink-[2] justify-end text-xs/5 text-(--aidc-dim)"><span class="truncate" :title="run.error" dir="auto">{{ run.error }}</span></span>
          </li>
        </ul>
      </template>

      <div v-if="onAction || onViewRuns" class="aidc-extra aidc-acts">
        <button
          v-if="onAction"
          type="button"
          class="aidc-btn aidc-main"
          :data-step="step"
          :aria-label="words[step]"
          :aria-busy="step === 'busy' || undefined"
          :aria-disabled="step === 'busy' || step === 'done' || undefined"
          @click="act"
        >
          <span v-for="key in (['idle', 'busy', 'done', 'failed'] as const)" :key="key" class="aidc-word" :data-on="step === key || undefined" aria-hidden="true">
            <UIcon v-if="key === 'busy'" name="i-lucide-loader-circle" class="aidc-spin size-3.5" />
            <UIcon v-if="key === 'done'" name="i-lucide-check" class="size-3.5 shrink-0" />
            <span class="truncate">{{ words[key] }}</span>
          </span>
        </button>
        <button v-if="onViewRuns" type="button" class="aidc-btn aidc-second-btn" @click="onViewRuns?.()">View runs</button>
      </div>
    </div>

    <span class="sr-only" role="status">{{ news }}</span>
    <span class="sr-only" role="status">{{ buttonNews }}</span>
  </div>
</template>

<style>
.aidc {
  --aidc-bg: #fff;
  --aidc-fg: rgb(0 0 0 / 0.88);
  --aidc-text: rgb(0 0 0 / 0.61);
  --aidc-dim: rgb(0 0 0 / 0.45);
  --aidc-rule: rgb(0 0 0 / 0.2);
  --aidc-dash: rgb(0 0 0 / 0.2);
  --aidc-calm: #b0b0b0;
  --aidc-soft: #f7f7f7;
  --aidc-solid: #1f1f1f;
  --aidc-on-solid: #fff;
  --aidc-mark: rgb(0 96 226 / 0.78);
  --aidc-red: #f04438;
  --aidc-green: #22a55b;
  --aidc-blue: #0060e2;
  --aidc-red-text: #c4320a;
  --aidc-green-text: #15803d;
  --aidc-blue-text: #0a57c2;
  --aidc-tint: 10%;
  --aidc-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --aidc-lift: 0 0 0 0.5px rgb(0 0 0 / 0.07), 0 1px 2px rgb(0 0 0 / 0.05), 0 8px 20px -10px rgb(0 0 0 / 0.14);
  position: relative;
  container-type: inline-size;
  width: 360px;
  max-width: 100%;
  height: calc(80px + var(--fold) * var(--aidc-more));
  margin-inline: auto;
  overflow: hidden;
  border-radius: 16px;
  background: var(--aidc-bg);
  box-shadow: var(--aidc-shadow);
  color: var(--aidc-fg);
  font-size: 13px;
  line-height: 20px;
  transition: box-shadow 0.2s ease;
}
.dark .aidc, [data-theme="dark"] .aidc {
  --aidc-bg: #1c1c1e;
  --aidc-fg: rgb(255 255 255 / 0.9);
  --aidc-text: rgb(255 255 255 / 0.62);
  --aidc-dim: rgb(255 255 255 / 0.46);
  --aidc-rule: rgb(255 255 255 / 0.24);
  --aidc-dash: rgb(255 255 255 / 0.2);
  --aidc-calm: #6b6b6d;
  --aidc-soft: #252527;
  --aidc-solid: #e8e8e9;
  --aidc-on-solid: #161618;
  --aidc-mark: rgb(77 141 255 / 0.85);
  --aidc-red: #ff6b5f;
  --aidc-green: #7dcf9f;
  --aidc-blue: #4fb0fe;
  --aidc-red-text: #ff8a7a;
  --aidc-green-text: #7dcf9f;
  --aidc-blue-text: #7cbcff;
  --aidc-tint: 14%;
  --aidc-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --aidc-lift: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4), 0 10px 24px -10px rgb(0 0 0 / 0.6);
}
.aidc:not([data-open]):has(.aidc-head:hover) { box-shadow: var(--aidc-lift); }

.aidc-head {
  position: absolute;
  inset: 0 0 auto;
  display: block;
  width: 100%;
  height: 80px;
  padding: 12px;
  border-radius: 16px;
  text-align: start;
  cursor: pointer;
  outline: none;
}
.aidc-head:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: -2px; }
.aidc-row { display: flex; align-items: center; height: 24px; }
.aidc-second { margin-top: 8px; }
.aidc-tile {
  margin-inline-end: 10px;
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 7px;
  color: var(--aidc-red);
  background: color-mix(in srgb, currentColor var(--aidc-tint), transparent);
  transition: color 0.3s ease, background-color 0.3s ease;
}
.aidc-tile[data-status="resolved"] { color: var(--aidc-green); }
/* The outline icons filled in; the check stays readable in the card's colour */
.aidc-tile path, .aidc-tile circle { fill: currentColor; }
.aidc-tile[data-status="resolved"] path { fill: none; stroke: var(--aidc-bg); }
.aidc-tile:not([data-status="resolved"])::after {
  content: '';
  grid-area: 1 / 1;
  width: 1.75px;
  height: 7px;
  margin-top: 2px;
  border-radius: 1px;
  background: linear-gradient(var(--aidc-bg) 4.25px, transparent 4.25px 5.25px, var(--aidc-bg) 5.25px);
}
.aidc-tile > * { grid-area: 1 / 1; }
/* Names read in their own direction, but line up with the card */
.aidc [dir="auto"] { text-align: -webkit-match-parent; text-align: match-parent; }
.aidc-title { flex: 1 1 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.aidc-slot { flex-shrink: 0; width: 68px; height: 24px; margin-inline-start: 10px; }
.aidc-value { flex-shrink: 0; min-width: 30px; margin-inline-start: 10px; font-size: 12px; font-weight: 500; text-align: end; font-variant-numeric: tabular-nums; }
.aidc-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--aidc-text); }
.aidc-tag {
  flex-shrink: 0;
  height: 18px;
  margin-inline-start: 8px;
  padding-inline: 6px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 500;
  line-height: 18px;
  color: var(--aidc-red-text);
  background: color-mix(in srgb, var(--aidc-red) var(--aidc-tint), transparent);
}
.aidc-tag[data-status="recovering"] { color: var(--aidc-blue-text); background: color-mix(in srgb, var(--aidc-blue) calc(var(--aidc-tint) + 6%), transparent); }
.aidc-tag[data-status="resolved"] { color: var(--aidc-green-text); background: color-mix(in srgb, var(--aidc-green) calc(var(--aidc-tint) + 2%), transparent); }
.aidc-lasted { display: flex; flex-shrink: 0; align-items: center; gap: 5px; margin-inline-start: auto; padding-inline-start: 8px; font-size: 12px; color: var(--aidc-dim); font-variant-numeric: tabular-nums; }
.aidc-chev { flex-shrink: 0; margin-inline-start: 6px; color: var(--aidc-dim); transition: rotate 0.3s cubic-bezier(0.22, 1, 0.36, 1), color 0.15s ease; }
.aidc-tag + .aidc-chev { margin-inline-start: auto; }
.aidc[data-open] .aidc-chev { rotate: 180deg; }
.aidc-head:hover .aidc-chev { color: var(--aidc-fg); }
@container (max-width: 309px) {
  .aidc-slot { width: 44px; }
  .aidc-clock { display: none; }
}

.aidc-body { position: absolute; inset: 82px 0 auto; padding: 132px 0 12px; }
.aidc:not([data-open], [data-moving]) :is(.aidc-body, .aidc-box) { visibility: hidden; }
.aidc-foot {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  height: 14px;
  margin-inline: 12px;
  font-size: 11px;
  line-height: 14px;
  white-space: nowrap;
  color: var(--aidc-dim);
}
.aidc-key { width: 14px; height: 1px; background: repeating-linear-gradient(90deg, currentColor 0 3px, transparent 3px 5.5px); }
.aidc-cause { display: flex; align-items: center; gap: 10px; height: 48px; margin: 12px 12px 0; padding-inline: 8px; border-radius: 10px; background: var(--aidc-soft); }
.aidc-cause-icon { --icon-stroke: 1.75; display: grid; flex-shrink: 0; place-items: center; width: 28px; height: 28px; border-radius: 7px; background: var(--aidc-bg); box-shadow: var(--aidc-shadow); color: var(--aidc-text); }
.aidc-acts { display: flex; gap: 8px; margin: 8px 12px 0; }
.aidc-btn {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  height: 32px;
  border-radius: 9px;
  font-weight: 500;
  cursor: pointer;
  outline: none;
  transition: background-color 0.2s ease, color 0.2s ease, box-shadow 0.2s ease, scale 0.12s ease;
}
.aidc-btn:active:not([aria-disabled]) { scale: 0.98; }
.aidc-btn:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.aidc-main { background: var(--aidc-solid); color: var(--aidc-on-solid); }
.aidc-main:hover:not([aria-disabled]) { background: color-mix(in srgb, var(--aidc-solid) 88%, var(--aidc-bg)); }
.aidc-main[aria-disabled] { cursor: default; }
.aidc-main[data-step="done"] { background: var(--aidc-soft); color: var(--aidc-text); }
.aidc-second-btn { background: var(--aidc-bg); box-shadow: var(--aidc-shadow); }
.aidc-second-btn:hover { background: var(--aidc-soft); }
.aidc-word {
  position: absolute;
  inset: 0 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  opacity: 0;
  filter: blur(4px);
  transition: opacity 0.22s ease, filter 0.22s ease;
}
.aidc-word[data-on] { opacity: 1; filter: none; }
.aidc-spin { flex-shrink: 0; animation: aidc-spin 0.9s linear infinite; }
.aidc-word:not([data-on]) .aidc-spin { animation: none; }
@media (pointer: coarse) { .aidc-btn { height: 40px; } }

.aidc[data-moving] .aidc-extra {
  opacity: clamp(0, (var(--fold) - 0.5) * 2.2, 1);
  transform: translateY(calc((1 - var(--fold)) * -10px));
  filter: blur(calc((1 - var(--fold)) * 8px));
}
.aidc[data-asleep] * { animation-play-state: paused !important; }
.aidc-in { animation: aidc-in 0.3s cubic-bezier(0.22, 1, 0.36, 1); }
@keyframes aidc-in { from { opacity: 0; filter: blur(3px); scale: 0.9; } }
@keyframes aidc-spin { to { rotate: 360deg; } }

@media (prefers-reduced-motion: reduce) {
  .aidc, .aidc * { transition: none !important; }
  .aidc *:not(.aidc-spin) { animation: none !important; }
  .aidc-spin { animation-duration: 2.4s; }
  .aidc-halo { transform: scale(0.9); opacity: 0.16; }
}
</style>

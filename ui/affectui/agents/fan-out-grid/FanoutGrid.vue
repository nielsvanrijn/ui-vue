<script lang="ts">
const ORDER: FanoutStatus[] = ['done', 'running', 'retrying', 'failed']
const GAP = 4
const PAD = 2
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { dollars, formatSpan, STATUS_LABEL, type FanoutStatus, type FanoutTask } from './fan-out'

export interface FanoutGridProps {
  /** One per task, in the order the cells should show – pass them all again on every change */
  tasks: FanoutTask[]
  /** What the whole job does, next to the title */
  job?: string
  /** How many workers run at once – used for the time left */
  workers?: number
  /** The clock, in ms from the start of the job */
  now?: number
  /** Shows "Retry failed" while tasks have failed, and gets their ids */
  onRetry?: (ids: string[]) => void
  formatCost?: (amount: number) => string
  title?: string
}

const props = withDefaults(defineProps<FanoutGridProps>(), {
  now: 0,
  formatCost: dollars,
  title: 'Fan-out',
})

const emit = defineEmits<{
  /** A task was picked (click or Enter) – null when it's let go */
  select: [task: FanoutTask | null]
}>()

defineSlots<{
  /** A small mark before the title, e.g. the agent's logo */
  icon?: () => unknown
}>()

const uid = useId()

/* ---------- Numbers ---------- */

const counts = computed(() => {
  const c: Record<FanoutStatus, number> = { queued: 0, running: 0, retrying: 0, done: 0, failed: 0 }
  for (const t of props.tasks) c[t.status]++
  return c
})
const cost = computed(() => props.tasks.reduce((s, t) => s + (t.cost ?? 0), 0))
const finished = computed(() => props.tasks.length > 0 && counts.value.queued + counts.value.running + counts.value.retrying === 0)
const failedIds = computed(() => props.tasks.filter(t => t.status === 'failed').map(t => t.id))

const timeText = computed(() => {
  if (finished.value) {
    const end = Math.max(0, ...props.tasks.map(t => t.end ?? 0))
    return `Finished in ${formatSpan(end || props.now)}`
  }
  const spans = props.tasks.filter(t => t.status === 'done' && t.start != null && t.end != null).map(t => t.end! - t.start!)
  if (spans.length < 3) return `${formatSpan(props.now)} so far`
  const avg = spans.reduce((a, b) => a + b, 0) / spans.length
  const active = props.tasks.filter(t => t.status === 'running' || t.status === 'retrying')
  const lanes = props.workers ?? Math.max(1, active.length)
  const busy = active.reduce((s, t) => s + Math.max(0, avg - (props.now - (t.start ?? props.now))), 0)
  return `~${formatSpan((counts.value.queued * avg + busy) / lanes)} left`
})

// Announced in steps of ten percent, and once more at the end
const announced = ref('')
const progressStep = computed(() => finished.value ? 11 : Math.floor((counts.value.done / Math.max(1, props.tasks.length)) * 10))
watch(progressStep, () => {
  const c = counts.value
  announced.value = finished.value
    ? `Finished: ${c.done} done, ${c.failed} failed, ${props.formatCost(cost.value)}.`
    : `${c.done} of ${props.tasks.length} done${c.failed ? `, ${c.failed} failed` : ''}.`
}, { immediate: true })

/* ---------- Grid ---------- */

const grid = ref<HTMLElement>()
const cols = ref(45)
const cell = ref(12)
const compact = ref(false)
const intro = ref(true)
let ro: ResizeObserver | undefined
let introTimer: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  ro = new ResizeObserver(() => {
    const root = grid.value?.closest('.fog') as HTMLElement | null
    compact.value = (root?.clientWidth ?? 600) < 520
    cell.value = compact.value ? 10 : 12
    const w = (grid.value?.clientWidth ?? 0) - PAD * 2
    cols.value = Math.max(1, Math.floor((w + GAP) / (cell.value + GAP)))
  })
  if (grid.value) ro.observe(grid.value)
  introTimer = setTimeout(() => { intro.value = false }, 1400)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  clearTimeout(introTimer)
})

const filter = ref<FanoutStatus | null>(null)
watch(counts, (c) => {
  if (filter.value && c[filter.value] === 0) filter.value = null
})

const active = ref(-1)
const hovered = ref(-1)
const pinned = ref(false)
const shown = computed(() => hovered.value >= 0 ? hovered.value : active.value)
const shownTask = computed(() => props.tasks[shown.value])

function release() {
  if (pinned.value) emit('select', null)
  pinned.value = false
  active.value = -1
}

function onKey(e: KeyboardEvent) {
  const n = props.tasks.length
  if (!n) return
  const at = Math.max(0, active.value)
  const moves: Record<string, number> = {
    ArrowRight: Math.min(n - 1, at + 1),
    ArrowLeft: Math.max(0, at - 1),
    ArrowDown: Math.min(n - 1, at + cols.value),
    ArrowUp: Math.max(0, at - cols.value),
    Home: 0,
    End: n - 1,
  }
  if (e.key in moves) {
    e.preventDefault()
    active.value = active.value < 0 ? 0 : moves[e.key]!
    hovered.value = -1
  }
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    if (active.value < 0) active.value = 0
    pinned.value = !pinned.value
    emit('select', pinned.value ? props.tasks[active.value]! : null)
  }
  else if (e.key === 'Escape') {
    release()
  }
}

function onClick(i: number) {
  if (pinned.value && active.value === i) {
    pinned.value = false
    emit('select', null)
    return
  }
  active.value = i
  pinned.value = true
  emit('select', props.tasks[i]!)
}

function onFocusOut(e: FocusEvent) {
  if (!grid.value?.contains(e.relatedTarget as Node) && !pinned.value) active.value = -1
}

const tipPos = computed(() => {
  const i = shown.value
  if (i < 0) return null
  const el = grid.value?.children[i] as HTMLElement | undefined
  const step = cell.value + GAP
  const x = el?.offsetLeft ?? PAD + (i % cols.value) * step
  const y = el?.offsetTop ?? PAD + Math.floor(i / cols.value) * step
  const gridW = grid.value?.clientWidth ?? 728
  // The grid sits 14px into the panel
  const left = Math.min(Math.max(0, x - 6), Math.max(0, gridW - 240))
  return { left: `${left + 14}px`, top: `${y + cell.value + 10 + 14}px` }
})

function metaOf(t: FanoutTask) {
  const parts: string[] = []
  if (t.worker) parts.push(t.worker)
  if (t.start != null) {
    if (t.end != null) parts.push(formatSpan(t.end - t.start))
    else if (t.status === 'running' || t.status === 'retrying') parts.push(`${formatSpan(props.now - t.start)} so far`)
  }
  if (t.cost) parts.push(props.formatCost(t.cost))
  if ((t.attempts ?? 1) >= 2) parts.push(`${t.attempts} attempts`)
  return parts.join(' · ')
}

function pillOf(t: FanoutTask) {
  if (t.status === 'retrying' || (t.status === 'running' && (t.attempts ?? 1) >= 2)) return `${STATUS_LABEL[t.status]} · try ${Math.max(2, t.attempts ?? 2)}`
  return STATUS_LABEL[t.status]
}
</script>

<template>
  <section class="fog" :data-compact="compact || undefined" :aria-labelledby="`${uid}-title`">
    <header class="fog-bar">
      <span class="fog-mark" aria-hidden="true">
        <slot name="icon">
          <svg viewBox="0 0 16 16" class="size-4">
            <circle cx="3" cy="8" r="1.9" />
            <path d="M4.9 8h2.2M7.1 8c0-2.6.6-3.5 2.6-3.5M7.1 8c0 2.6.6 3.5 2.6 3.5M7.1 8h2.6" fill="none" stroke-width="1.1" stroke-linecap="round" />
            <rect x="10.2" y="2.6" width="3.8" height="3.8" rx="1" opacity="0.9" />
            <rect x="10.2" y="6.1" width="3.8" height="3.8" rx="1" opacity="0.6" />
            <rect x="10.2" y="9.6" width="3.8" height="3.8" rx="1" opacity="0.3" />
          </svg>
        </slot>
      </span>
      <h3 :id="`${uid}-title`" class="fog-title">
        {{ title }}
      </h3>
      <span v-if="job" class="fog-job">{{ job }}</span>
      <span class="fog-sum">
        <span><b>{{ counts.done }}</b> / {{ tasks.length }}</span>
        <span><b>{{ formatCost(cost) }}</b></span>
        <span class="fog-time">{{ timeText }}</span>
      </span>
    </header>

    <div class="fog-panel">
      <div
        ref="grid"
        class="fog-grid"
        role="group"
        tabindex="0"
        :data-intro="intro || undefined"
        :data-filter="filter || undefined"
        :aria-label="`${tasks.length} tasks – arrow keys move, Enter keeps the details`"
        :aria-describedby="shownTask ? `${uid}-tip` : undefined"
        :style="{ '--fog-cell': `${cell}px` }"
        @keydown="onKey"
        @focusout="onFocusOut"
        @mouseleave="hovered = -1"
      >
        <span
          v-for="(t, i) in tasks"
          :key="t.id"
          class="fog-cell"
          :data-status="t.status"
          :data-active="i === shown || undefined"
          :data-dim="(filter && t.status !== filter) || undefined"
          :style="{ '--i': i % 13, '--d': Math.min(i, 160) }"
          @mouseenter="hovered = i"
          @click="onClick(i)"
        />
      </div>

      <Transition name="fog-tip">
        <div v-if="shownTask && tipPos" :id="`${uid}-tip`" :key="shownTask.id" role="tooltip" class="fog-tip" :style="tipPos">
          <div class="fog-tip-head">
            <span class="fog-tip-label">{{ shownTask.label }}</span>
            <span class="fog-pill" :data-status="shownTask.status">{{ pillOf(shownTask) }}</span>
          </div>
          <p v-if="metaOf(shownTask)" class="fog-tip-meta">
            {{ metaOf(shownTask) }}
          </p>
          <p v-if="shownTask.status === 'failed' && shownTask.error" class="fog-tip-error">
            {{ shownTask.error }}
          </p>
          <p v-else-if="shownTask.status === 'done' && shownTask.result" class="fog-tip-result">
            {{ shownTask.result }}
          </p>
        </div>
      </Transition>

      <div class="fog-foot">
        <div class="fog-legend">
          <template v-for="s in ORDER" :key="s">
            <button
              v-if="counts[s] > 0"
              type="button"
              class="fog-key"
              :aria-pressed="filter === s"
              @click="filter = filter === s ? null : s"
            >
              <span class="fog-swatch" :data-status="s" aria-hidden="true" />
              <span class="fog-n">{{ counts[s] }}</span> {{ s }}
            </button>
          </template>
        </div>
        <button v-if="onRetry && failedIds.length" type="button" class="fog-retry" @click="onRetry(failedIds)">
          <svg viewBox="0 0 14 14" class="size-[13px]" aria-hidden="true"><path d="M12 7a5 5 0 1 1-1.6-3.7M12 1.8v2.6H9.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
          Retry failed
        </button>
      </div>
    </div>
    <p class="sr-only" aria-live="polite">
      {{ announced }}
    </p>
  </section>
</template>

<style>
.fog {
  --fog-ink: rgba(0, 0, 0, 0.88);
  --fog-strong: #000;
  --fog-muted: rgba(0, 0, 0, 0.45);
  --fog-soft: rgba(0, 0, 0, 0.61);
  --fog-panel: #fff;
  --fog-tip: #fff;
  --fog-ring: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --fog-tip-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 12px 28px -10px rgba(0, 0, 0, 0.2);
  --fog-hover: rgba(0, 0, 0, 0.04);
  --fog-mark: rgba(0, 96, 226, 0.765);
  --fog-queued-bg: rgba(0, 0, 0, 0.04);
  --fog-queued-edge: rgba(0, 0, 0, 0.07);
  --fog-running-bg: rgba(0, 96, 226, 0.12);
  --fog-running-edge: rgba(0, 96, 226, 0.36);
  --fog-running-solid: #0060e2;
  --fog-retrying-bg: rgba(255, 156, 0, 0.19);
  --fog-retrying-edge: rgba(242, 138, 46, 0.45);
  --fog-retrying-solid: #c26a00;
  --fog-done-bg: rgba(95, 200, 138, 0.2);
  --fog-done-edge: rgba(95, 200, 138, 0.38);
  --fog-done-solid: #1e8a4f;
  --fog-failed-bg: rgba(245, 43, 0, 0.18);
  --fog-failed-edge: rgba(240, 68, 56, 0.48);
  --fog-failed-solid: rgba(215, 36, 0, 0.86);
  --fog-shine: rgba(255, 255, 255, 0.9);
  color: var(--fog-soft);
  font-size: 12px;
  line-height: 16px;
}
.dark .fog {
  --fog-ink: rgba(255, 255, 255, 0.9);
  --fog-strong: #fff;
  --fog-muted: rgba(255, 255, 255, 0.45);
  --fog-soft: rgba(255, 255, 255, 0.62);
  --fog-panel: #1c1c1f;
  --fog-tip: #232326;
  --fog-ring: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --fog-tip-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 12px 28px -10px rgba(0, 0, 0, 0.6);
  --fog-hover: rgba(255, 255, 255, 0.05);
  --fog-mark: rgba(79, 176, 254, 0.85);
  --fog-queued-bg: rgba(255, 255, 255, 0.05);
  --fog-queued-edge: rgba(255, 255, 255, 0.09);
  --fog-running-bg: rgba(79, 176, 254, 0.24);
  --fog-running-edge: rgba(79, 176, 254, 0.5);
  --fog-running-solid: #4fb0fe;
  --fog-retrying-bg: rgba(242, 161, 92, 0.24);
  --fog-retrying-edge: rgba(242, 161, 92, 0.5);
  --fog-retrying-solid: #f2a15c;
  --fog-done-bg: rgba(125, 207, 159, 0.22);
  --fog-done-edge: rgba(125, 207, 159, 0.42);
  --fog-done-solid: #5fc88a;
  --fog-failed-bg: rgba(255, 107, 95, 0.24);
  --fog-failed-edge: rgba(255, 107, 95, 0.5);
  --fog-failed-solid: #ff8a7a;
  --fog-shine: rgba(255, 255, 255, 0.35);
}

.fog-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin-bottom: 16px; }
.fog-mark { display: grid; place-items: center; width: 16px; height: 16px; color: var(--fog-mark); }
.fog-mark svg { fill: currentColor; stroke: currentColor; }
.fog-mark svg path { fill: none; }
.fog-mark svg circle, .fog-mark svg rect { stroke: none; }
.fog-title { font-size: 13px; line-height: 20px; font-weight: 500; color: var(--fog-strong); }
.fog-job { font-size: 13px; line-height: 20px; color: var(--fog-muted); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fog-sum { display: flex; flex-wrap: wrap; gap: 2px 14px; margin-left: auto; color: var(--fog-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
.fog-sum b { font-weight: 500; color: var(--fog-ink); }
.fog[data-compact] .fog-sum { margin-left: 0; width: 100%; }

.fog-panel { position: relative; display: grid; gap: 14px; padding: 16px 16px 14px; border-radius: 10px; background: var(--fog-panel); box-shadow: var(--fog-ring); }
.fog-grid { position: relative; display: grid; grid-template-columns: repeat(auto-fill, var(--fog-cell, 12px)); justify-content: space-between; gap: 4px; padding: 2px; margin: -2px; border-radius: 6px; outline: none; }
.fog-grid:focus-visible { box-shadow: 0 0 0 2px var(--ui-primary); }
.fog-cell {
  position: relative;
  width: var(--fog-cell, 12px);
  height: var(--fog-cell, 12px);
  border-radius: 3px;
  overflow: hidden;
  cursor: pointer;
  background: var(--fog-queued-bg);
  box-shadow: inset 0 0 0 0.5px var(--fog-queued-edge);
  transition: background 240ms ease, box-shadow 240ms ease, opacity 200ms ease, transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
}
.fog-cell[data-status='running'] { background: var(--fog-running-bg); box-shadow: inset 0 0 0 0.5px var(--fog-running-edge); }
.fog-cell[data-status='retrying'] { background: var(--fog-retrying-bg); box-shadow: inset 0 0 0 0.5px var(--fog-retrying-edge); animation: fog-breathe 1.1s ease-in-out infinite; }
.fog-cell[data-status='done'] { background: var(--fog-done-bg); box-shadow: inset 0 0 0 0.5px var(--fog-done-edge); animation: fog-pop 420ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.fog-cell[data-status='failed'] { background: var(--fog-failed-bg); box-shadow: inset 0 0 0 0.5px var(--fog-failed-edge); animation: fog-pop 420ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.fog-cell[data-status='running']::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg, transparent 20%, var(--fog-shine) 50%, transparent 80%);
  transform: translateX(-100%);
  animation: fog-sweep 1.4s ease-in-out infinite;
  animation-delay: calc(var(--i) * -110ms);
  opacity: 0.7;
}
.fog-grid[data-intro] .fog-cell { animation: fog-in 420ms cubic-bezier(0.22, 1, 0.36, 1) both; animation-delay: calc(var(--d) * 4ms); }
.fog-cell[data-active] { transform: scale(1.3333); z-index: 1; }
.fog-cell[data-active][data-status='queued'] { box-shadow: inset 0 0 0 1px var(--fog-muted); }
.fog-cell[data-active][data-status='running'] { box-shadow: inset 0 0 0 1px var(--fog-running-solid); }
.fog-cell[data-active][data-status='retrying'] { box-shadow: inset 0 0 0 1px var(--fog-retrying-solid); }
.fog-cell[data-active][data-status='done'] { box-shadow: inset 0 0 0 1px var(--fog-done-solid); }
.fog-cell[data-active][data-status='failed'] { box-shadow: inset 0 0 0 1px var(--fog-failed-solid); }
.fog-cell[data-dim] { opacity: 0.25; }

.fog-tip {
  position: absolute;
  z-index: 10;
  display: grid;
  gap: 3px;
  min-width: 200px;
  max-width: 260px;
  padding: 9px 12px 10px;
  border-radius: 10px;
  background: var(--fog-tip);
  box-shadow: var(--fog-tip-shadow);
  pointer-events: none;
  transform-origin: 12px 0;
}
.fog-tip-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.fog-tip-label { font-size: 13px; line-height: 20px; font-weight: 500; color: var(--fog-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fog-pill { flex-shrink: 0; height: 18px; padding: 0 6px; border-radius: 4px; font-size: 11px; line-height: 18px; font-weight: 500; color: var(--fog-soft); background: var(--fog-queued-bg); white-space: nowrap; }
.fog-pill[data-status='running'] { color: var(--fog-running-solid); background: var(--fog-running-bg); }
.fog-pill[data-status='retrying'] { color: var(--fog-retrying-solid); background: var(--fog-retrying-bg); }
.fog-pill[data-status='done'] { color: var(--fog-done-solid); background: var(--fog-done-bg); }
.fog-pill[data-status='failed'] { color: var(--fog-failed-solid); background: var(--fog-failed-bg); }
.fog-tip-meta { color: var(--fog-muted); font-variant-numeric: tabular-nums; }
.fog-tip-result { font-size: 12.5px; line-height: 18px; color: var(--fog-soft); }
.fog-tip-error { font-size: 12.5px; line-height: 18px; color: var(--fog-failed-solid); }
.fog-tip-enter-active { transition: opacity 160ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1); }
.fog-tip-leave-active { transition: opacity 100ms ease; position: absolute; }
.fog-tip-enter-from { opacity: 0; transform: scale(0.96) translateY(-2px); }
.fog-tip-leave-to { opacity: 0; }

.fog-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; min-height: 18px; }
.fog-legend { display: flex; flex-wrap: wrap; gap: 0 2px; margin: -3px -6px; }
.fog-key { display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 6px; border-radius: 6px; color: var(--fog-muted); cursor: pointer; transition: background 160ms ease; }
.fog-key:hover, .fog-key[aria-pressed='true'] { background: var(--fog-hover); }
.fog-key:focus-visible, .fog-retry:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 0; }
.fog-n { color: var(--fog-ink); font-variant-numeric: tabular-nums; }
.fog-swatch { width: 8px; height: 8px; border-radius: 2.5px; }
.fog-swatch[data-status='running'] { background: var(--fog-running-bg); box-shadow: inset 0 0 0 0.5px var(--fog-running-edge); }
.fog-swatch[data-status='retrying'] { background: var(--fog-retrying-bg); box-shadow: inset 0 0 0 0.5px var(--fog-retrying-edge); }
.fog-swatch[data-status='done'] { background: var(--fog-done-bg); box-shadow: inset 0 0 0 0.5px var(--fog-done-edge); }
.fog-swatch[data-status='failed'] { background: var(--fog-failed-bg); box-shadow: inset 0 0 0 0.5px var(--fog-failed-edge); }
.fog-retry { display: inline-flex; align-items: center; gap: 5px; height: 24px; margin: -3px -6px; padding: 0 6px; border-radius: 6px; font-size: 12px; line-height: 20px; font-weight: 500; color: var(--fog-failed-solid); cursor: pointer; }
.fog-retry:hover { background: var(--fog-failed-bg); }

@keyframes fog-in { from { opacity: 0; transform: scale(0.4); } }
@keyframes fog-pop { 0% { transform: scale(0.7); } 60% { transform: scale(1.18); } 100% { transform: scale(1); } }
@keyframes fog-breathe { 50% { opacity: 0.5; } }
@keyframes fog-sweep { 0% { transform: translateX(-100%); } 60%, 100% { transform: translateX(100%); } }
@media (prefers-reduced-motion: reduce) {
  .fog-cell, .fog-cell::before, .fog-grid[data-intro] .fog-cell { animation: none !important; }
  .fog-tip-enter-active, .fog-tip-leave-active { transition: none; }
}
</style>

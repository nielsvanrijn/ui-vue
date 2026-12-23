<script lang="ts">
export interface TaskQueueJob {
  id: string
  /** A short action – "Refund order #4821" */
  title: string
  /** Who it is for and what the agent will do – two lines, then … */
  text?: string
  /** Iconify name for the kind of job, shown before the title while it waits */
  icon?: string
  /** How long it takes, in seconds */
  eta?: number
  /** How many tool calls it takes */
  tools?: number
}

export interface TaskQueueAgent {
  /** Seeds the pixel mark; the name when left out */
  id?: string
  name: string
  /** Any CSS colour for the mark; blue by default */
  color?: string
}

/** Seconds as 15s, 2m or 2m 5s */
export function formatQueueTime(seconds: number) {
  const s = Math.max(0, Math.round(seconds))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  return s % 60 ? `${m}m ${s % 60}s` : `${m}m`
}

const CARD = 108
const GAP = 8
const PEEK = 12
const SCALE = [1, 0.96, 0.92]
const FADE = [1, 0.85, 0.6]
const RING = 2 * Math.PI * 6.5
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import TaskQueueMark from './TaskQueueMark.vue'
import TaskQueueRoll from './TaskQueueRoll.vue'

export interface AgentTaskQueueProps {
  /** In order – the one the agent is on first */
  jobs: TaskQueueJob[]
  agent: TaskQueueAgent
  /** How far the front job is, 0 to 1 – at 1 the ring turns into a check */
  progress?: number
  /** How long the front job has run, in seconds */
  elapsed?: number
  /** Jobs done today, in the footer */
  done?: number
  open?: boolean
  defaultOpen?: boolean
  /** Presence shows Run next and Remove in the open list – gets the new order */
  onJobsChange?: (jobs: TaskQueueJob[]) => void
  /** True while someone points at the open list – hold the queue then */
  onHoldChange?: (held: boolean) => void
  /** The name screen readers give the queue */
  label?: string
}

const props = withDefaults(defineProps<AgentTaskQueueProps>(), {
  progress: 0,
  open: undefined,
  defaultOpen: false,
  label: 'Queue',
})
const emit = defineEmits<{
  'update:open': [open: boolean]
  'openChange': [open: boolean]
}>()

defineSlots<{
  /** Overrides a waiting job's glyph */
  icon?: (props: { job: TaskQueueJob }) => unknown
}>()

const uid = useId()
const headId = `${uid}-head`
const listId = `${uid}-list`

const internalOpen = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? internalOpen.value)

function setOpen(open: boolean) {
  if (open === isOpen.value) return
  internalOpen.value = open
  emit('update:open', open)
  emit('openChange', open)
  if (!open) setHeld(false)
}

const held = ref(false)
function setHeld(value: boolean) {
  if (held.value === value) return
  held.value = value
  props.onHoldChange?.(value)
}
onBeforeUnmount(() => setHeld(false))
// Nothing left to list: fold back to the stack, which also lifts the hold
watch(() => props.jobs.length, (n) => {
  if (n <= 1) setOpen(false)
})

const front = computed(() => props.jobs[0])
const finished = computed(() => props.progress >= 1)
const waiting = computed(() => Math.max(0, props.jobs.length - 1))
const agentId = computed(() => props.agent.id ?? props.agent.name)

const announce = computed(() => {
  if (!front.value) return 'Nothing in the queue'
  return finished.value ? `${front.value.title} done` : `Working on ${front.value.title}`
})

const arc = computed(() => {
  const p = Math.min(1, Math.max(0, props.progress))
  return `${(p * RING).toFixed(3)} ${RING.toFixed(3)}`
})

const stageH = computed(() => {
  const n = props.jobs.length
  if (!n) return 56
  if (isOpen.value) return n * CARD + (n - 1) * GAP
  const back = Math.min(n, 3) - 1
  return back * PEEK + CARD * SCALE[back]!
})

function cardStyle(i: number) {
  if (isOpen.value) return { transform: `translateY(${i * (CARD + GAP)}px) scale(1)`, zIndex: props.jobs.length - i }
  const k = Math.min(i, 2)
  return {
    transform: `translateY(${k * PEEK}px) scale(${SCALE[k]})`,
    opacity: i > 2 ? 0 : FADE[k],
    zIndex: props.jobs.length - i,
  }
}

function runNext(job: TaskQueueJob) {
  const rest = props.jobs.filter(j => j.id !== job.id)
  props.onJobsChange?.([...rest.slice(0, 1), job, ...rest.slice(1)])
}
function remove(job: TaskQueueJob) {
  props.onJobsChange?.(props.jobs.filter(j => j.id !== job.id))
}
</script>

<template>
  <section class="atq" :aria-labelledby="headId" :data-open="isOpen || undefined">
    <div class="atq-head">
      <TaskQueueMark :id="agentId" :color="agent.color" :working="!!front && !finished" />
      <h3 :id="headId" class="atq-name" dir="auto">
        <span class="atq-sr">{{ label }}: </span>{{ agent.name }}
      </h3>
      <span class="atq-meta" aria-hidden="true"><TaskQueueRoll :value="waiting" /> waiting</span>
      <span class="atq-sr">{{ waiting }} waiting</span>
      <button
        v-if="jobs.length > 1"
        type="button"
        class="atq-toggle"
        :aria-expanded="isOpen"
        :aria-controls="listId"
        @click="setOpen(!isOpen)"
      >
        {{ isOpen ? 'Stack' : 'Show all' }}
        <UIcon name="i-lucide-chevron-down" class="atq-chevron" />
      </button>
    </div>

    <div
      class="atq-stage"
      :style="{ height: `${stageH}px` }"
      @click="!isOpen && jobs.length > 1 && setOpen(true)"
      @pointerenter="isOpen && setHeld(true)"
      @pointerleave="setHeld(false)"
    >
      <p v-if="!jobs.length" class="atq-empty">
        Nothing in the queue
      </p>
      <TransitionGroup :id="listId" tag="ol" name="atq" class="atq-list">
        <li
          v-for="(job, i) in jobs"
          :key="job.id"
          class="atq-card"
          :data-pos="i"
          :data-front="i === 0 || undefined"
          :aria-hidden="!isOpen && i > 0 ? 'true' : undefined"
          :style="cardStyle(i)"
        >
          <div class="atq-top">
            <span class="atq-lead">
              <TaskQueueMark v-if="i === 0" :id="agentId" :color="agent.color" :working="!finished" />
              <slot v-else name="icon" :job="job">
                <UIcon v-if="job.icon" :name="job.icon" class="size-3.5" />
              </slot>
            </span>
            <span class="atq-title" dir="auto">{{ job.title }}</span>
            <span v-if="onJobsChange && isOpen && i > 0" class="atq-acts">
              <button
                v-if="i > 1"
                type="button"
                class="atq-act"
                :aria-label="`Run ${job.title} next`"
                title="Run next"
                @click.stop="runNext(job)"
              >
                <UIcon name="i-lucide-arrow-up" class="size-3.5" />
              </button>
              <button
                type="button"
                class="atq-act"
                :aria-label="`Remove ${job.title}`"
                title="Remove"
                @click.stop="remove(job)"
              >
                <UIcon name="i-lucide-x" class="size-3.5" />
              </button>
            </span>
          </div>
          <p v-if="job.text" class="atq-desc" dir="auto">
            {{ job.text }}
          </p>
          <div class="atq-foot">
            <span v-if="i === 0" class="atq-state" :data-state="finished ? 'done' : 'working'">
              <svg class="atq-ring" viewBox="0 0 18 18" aria-hidden="true">
                <circle class="atq-fill" cx="9" cy="9" r="8.5" fill="currentColor" />
                <circle class="atq-track" cx="9" cy="9" r="6.5" fill="none" stroke="currentColor" stroke-opacity="0.16" stroke-width="2" />
                <circle
                  class="atq-arc"
                  cx="9"
                  cy="9"
                  r="6.5"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  :stroke-dasharray="arc"
                  transform="rotate(-90 9 9)"
                />
                <path class="atq-tick" d="M5.8 9.2l2.2 2.2 4.2-4.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" pathLength="1" />
              </svg>
              <span class="atq-label">{{ finished ? 'Done' : 'Working now' }}</span>
            </span>
            <span v-else class="atq-state" :data-state="i === 1 ? 'next' : 'queued'">
              <svg class="atq-queued" viewBox="0 0 16 16" aria-hidden="true">
                <template v-if="i === 1">
                  <circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.6" />
                  <path d="M8 4.5a3.5 3.5 0 0 1 0 7Z" fill="currentColor" />
                </template>
                <circle v-else cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.2 2.1" />
              </svg>
              <span class="atq-label">{{ i === 1 ? 'Up next' : `Queued · #${i + 1}` }}</span>
            </span>

            <span class="atq-metas">
              <template v-if="i === 0 && elapsed != null">
                <span class="atq-meta2" :title="`Running for ${formatQueueTime(elapsed)}`">
                  <UIcon name="i-lucide-clock" class="size-3" />
                  <span dir="ltr">{{ formatQueueTime(elapsed) }}</span>
                </span>
              </template>
              <template v-else-if="job.eta != null">
                <span class="atq-meta2" :title="`Takes about ${formatQueueTime(job.eta)}`">
                  <UIcon name="i-lucide-clock" class="size-3" />
                  <span dir="ltr">~{{ formatQueueTime(job.eta) }}</span>
                </span>
              </template>
              <i v-if="job.tools != null && (job.eta != null || (i === 0 && elapsed != null))" class="atq-sep" aria-hidden="true" />
              <span v-if="job.tools != null" class="atq-meta2" :title="`${job.tools} tool ${job.tools === 1 ? 'call' : 'calls'}`">
                <UIcon name="i-lucide-wrench" class="size-3" />
                <span dir="ltr">{{ job.tools }}</span>
              </span>
            </span>
          </div>
        </li>
      </TransitionGroup>
    </div>

    <div class="atq-foot-row">
      <span v-if="done != null">
        <TaskQueueRoll :value="done" /> done today<span class="atq-sr">{{ done }} done today</span>
      </span>
      <span class="atq-how" :data-held="held || undefined">{{ held ? 'Paused while you look' : 'Runs one at a time' }}</span>
    </div>

    <span class="atq-sr" aria-live="polite">{{ announce }}</span>
  </section>
</template>

<style>
.atq {
  --atq-fg: rgb(0 0 0 / 0.88);
  --atq-title: #000;
  --atq-text: rgb(0 0 0 / 0.61);
  --atq-dim: rgb(0 0 0 / 0.45);
  --atq-icon: rgb(0 0 0 / 0.447);
  --atq-faint: rgb(0 0 0 / 0.27);
  --atq-shimmer: rgb(0 0 0 / 0.22);
  --atq-mark: #3c83f6;
  --atq-blue: rgb(0 96 226 / 0.77);
  --atq-green: #22a55b;
  --atq-card: #fff;
  --atq-hover: rgb(0 0 0 / 0.05);
  --atq-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --atq-raise-front: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 4px 10px -4px rgb(0 0 0 / 0.08);
  display: grid;
  align-content: start;
  gap: 10px;
  width: min(360px, 100%);
  margin-inline: auto;
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  font-size: 13px;
  line-height: 20px;
  letter-spacing: -0.15px;
  color: var(--atq-text);
}
.dark .atq, [data-theme="dark"] .atq {
  --atq-fg: rgb(255 255 255 / 0.9);
  --atq-title: #fff;
  --atq-text: rgb(255 255 255 / 0.62);
  --atq-dim: rgb(255 255 255 / 0.45);
  --atq-icon: rgb(255 255 255 / 0.5);
  --atq-faint: rgb(255 255 255 / 0.28);
  --atq-shimmer: rgb(255 255 255 / 0.32);
  --atq-mark: #609cff;
  --atq-blue: rgb(77 141 255 / 0.9);
  --atq-green: #7dcf9f;
  --atq-card: #242427;
  --atq-hover: rgb(255 255 255 / 0.08);
  --atq-raise: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px 0 rgb(0 0 0 / 0.4);
  --atq-raise-front: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 4px 12px -4px rgb(0 0 0 / 0.6);
}

.atq-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.atq-head {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 28px;
  padding: 0 4px;
}
.atq-name {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  color: var(--atq-fg);
  white-space: nowrap;
}
.atq-meta { color: var(--atq-dim); white-space: nowrap; }
.atq-toggle {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  margin-inline-start: auto;
  border-radius: 6px;
  font-weight: 500;
  letter-spacing: normal;
  color: var(--atq-text);
  cursor: pointer;
  transition: color 0.16s;
}
.atq-toggle:hover { color: var(--atq-fg); }
.atq-chevron {
  width: 12px;
  height: 12px;
  transition: transform 0.36s cubic-bezier(0.32, 0.72, 0, 1);
}
.atq[data-open] .atq-chevron { transform: rotate(180deg); }

.atq-stage {
  position: relative;
  transition: height 0.52s cubic-bezier(0.32, 0.72, 0, 1);
}
.atq:not([data-open]) .atq-stage { cursor: pointer; }
.atq-list {
  position: relative;
  margin: 0;
  padding: 0;
  list-style: none;
}
.atq-empty {
  display: grid;
  height: 56px;
  margin: 0;
  place-items: center;
  border-radius: 10px;
  border: 1px dashed var(--atq-faint);
  color: var(--atq-dim);
}

.atq-card {
  position: absolute;
  inset: 0 0 auto;
  display: flex;
  flex-direction: column;
  height: 108px;
  padding: 12px 14px 12px 12px;
  border-radius: 10px;
  background: var(--atq-card);
  box-shadow: var(--atq-raise);
  transform-origin: 50% 0;
  transition: transform 0.52s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.36s, box-shadow 0.36s;
}
.atq:not([data-open]) .atq-card[data-front] { box-shadow: var(--atq-raise-front); }
.atq-top, .atq-desc, .atq-foot { transition: opacity 0.28s 0.12s; }
.atq-card[data-front] :is(.atq-top, .atq-desc, .atq-foot) { transition: opacity 0.24s; }
.atq:not([data-open]) .atq-card:not([data-front]) :is(.atq-top, .atq-desc, .atq-foot) {
  opacity: 0;
  transition: opacity 0.24s;
}

.atq-top {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 20px;
}
.atq-lead {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 16px;
  height: 16px;
  color: var(--atq-icon);
}
.atq-title {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
  color: var(--atq-title);
}
.atq-desc {
  display: -webkit-box;
  height: 36px;
  margin: 2px 0 0 24px;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  font-size: 12.5px;
  line-height: 18px;
}
.atq-foot {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 18px;
  margin: auto 0 0 24px;
  font-size: 12px;
  line-height: 16px;
  font-variant-numeric: tabular-nums;
}
.atq-state {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 6px;
  min-width: 0;
  white-space: nowrap;
}
.atq-ring, .atq-queued {
  display: block;
  flex-shrink: 0;
  width: 13px;
  height: 13px;
  color: var(--atq-blue);
  transition: color 0.24s;
}
.atq-state[data-state="queued"] .atq-queued { color: var(--atq-faint); }
.atq-state[data-state="done"] .atq-ring { color: var(--atq-green); }
.atq-fill { opacity: 0; transition: opacity 0.24s; }
.atq-track, .atq-arc { transition: opacity 0.2s, stroke-dasharray 0.3s linear; }
.atq-tick {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  transition: stroke-dashoffset 0.28s 0.08s ease;
}
.atq-state[data-state="done"] .atq-fill { opacity: 0.16; }
.atq-state[data-state="done"] :is(.atq-track, .atq-arc) { opacity: 0; }
.atq-state[data-state="done"] .atq-tick { stroke-dashoffset: 0; }
.atq-state[data-state="working"] .atq-label {
  background-image: linear-gradient(90deg, var(--atq-text) 0%, var(--atq-text) 40%, var(--atq-shimmer) 50%, var(--atq-text) 60%, var(--atq-text) 100%);
  background-size: 250% 100%;
  background-clip: text;
  -webkit-background-clip: text;
  color: transparent;
  animation: atq-shimmer 2.2s linear infinite;
}
.atq-metas {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
  color: var(--atq-dim);
}
.atq-meta2 {
  display: flex;
  align-items: center;
  gap: 4px;
}
.atq-meta2 > .iconify { color: var(--atq-icon); }
.atq-sep {
  width: 0.5px;
  height: 12px;
  background: var(--atq-faint);
}

.atq-acts {
  position: absolute;
  inset: -4px -6px -2px auto;
  display: flex;
  align-items: center;
  gap: 2px;
  padding-inline-start: 16px;
  background-image: linear-gradient(to right, transparent, var(--atq-card) 16px);
  opacity: 0;
  transition: opacity 0.14s;
}
.atq-card:hover .atq-acts, .atq-card:focus-within .atq-acts { opacity: 1; }
@media (hover: none) {
  .atq-acts { opacity: 1; }
}
.atq-act {
  display: grid;
  width: 26px;
  height: 26px;
  place-items: center;
  border-radius: 6px;
  color: var(--atq-icon);
  cursor: pointer;
  transition: background-color 0.14s, color 0.14s;
}
.atq-act:hover { background: var(--atq-hover); color: var(--atq-fg); }

.atq-foot-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 2px 4px 0;
  font-size: 12px;
  line-height: 16px;
  color: var(--atq-dim);
}
.atq-how {
  margin-inline-start: auto;
  transition: color 0.2s;
}
.atq-how[data-held] { color: var(--atq-text); }

.atq button:focus { outline: none; }
.atq button:focus-visible { outline: 2px solid var(--atq-blue); outline-offset: 1px; }

.atq-leave-active { animation: atq-gone 0.44s cubic-bezier(0.32, 0.72, 0, 1) forwards; }

@keyframes atq-gone {
  to { opacity: 0; translate: 0 -18px; scale: 0.97; }
}
@keyframes atq-shimmer {
  from { background-position: 100% 0; }
  to { background-position: 0 0; }
}

@media (prefers-reduced-motion: reduce) {
  .atq-stage, .atq-card, .atq-chevron, .atq-top, .atq-desc, .atq-foot, .atq-fill, .atq-track, .atq-arc, .atq-tick { transition: none !important; }
  .atq-leave-active { animation: none; }
  .atq-state[data-state="working"] .atq-label { animation: none; background: none; color: var(--atq-text); }
}
</style>

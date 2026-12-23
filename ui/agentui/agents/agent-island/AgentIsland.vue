<script lang="ts">
export type IslandStepKind = 'think' | 'search' | 'read' | 'edit' | 'run' | 'write' | 'tool'
export type IslandStatus = 'idle' | 'working' | 'paused' | 'done'

export interface IslandStep {
  id: string
  /** Picks the glyph in the panel, and its colour while the agent is on it */
  kind?: IslandStepKind
  /** What the agent does, short and in the present – "Reading session.ts" */
  label: string
  /** One short fact on the right in the panel – "212 lines" */
  detail?: string
}

export interface IslandAgent {
  /** Seeds the pixel mark; the name when left out */
  id?: string
  name: string
  /** Any CSS colour for the mark; blue by default */
  color?: string
}

export const ISLAND_KIND_ICON: Record<IslandStepKind, string> = {
  think: 'i-lucide-ellipsis',
  search: 'i-lucide-search',
  read: 'i-lucide-file-text',
  edit: 'i-lucide-pencil',
  run: 'i-lucide-square-terminal',
  write: 'i-lucide-pen-line',
  tool: 'i-lucide-wrench',
}

/** Seconds as 0:42 */
export function formatIslandTime(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

const ROOM = 360
const PANEL = 340
const PILL_H = 36
const ROWS = 3
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import IslandMark from './IslandMark.vue'
import IslandState from './IslandState.vue'

export interface AgentIslandProps {
  /** The steps so far, in order – the last one is the step the agent is on */
  steps: IslandStep[]
  agent: IslandAgent
  status?: IslandStatus
  /** How far the run is, 0 to 1 – fills the ring; without it the ring spins */
  progress?: number
  /** How long the run has taken, in seconds */
  elapsed?: number
  /** What the pill says once the run is done */
  summary?: string
  open?: boolean
  defaultOpen?: boolean
  /** Presence shows Pause / Resume – true for Pause, false for Resume */
  onPauseChange?: (paused: boolean) => void
  /** Presence shows Stop */
  onStop?: () => void
  /** The word screen readers put before the agent's name */
  label?: string
}

const props = withDefaults(defineProps<AgentIslandProps>(), {
  status: 'working',
  summary: 'Done',
  open: undefined,
  defaultOpen: false,
  label: 'Agent',
})
const emit = defineEmits<{
  'update:open': [open: boolean]
  'openChange': [open: boolean]
}>()

defineSlots<{
  /** Overrides a step's glyph in the panel */
  glyph?: (props: { step: IslandStep, now: boolean, done: boolean }) => unknown
}>()

const uid = useId()
const panelId = `${uid}-panel`

const internalOpen = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? internalOpen.value)

const root = ref<HTMLElement>()
const pill = ref<HTMLButtonElement>()
const head = ref<HTMLButtonElement>()
const measure = ref<HTMLElement>()
const panel = ref<HTMLElement>()

const room = ref(ROOM)
const natural = ref(0)
const panelH = ref(0)
// Transitions wait for the first measurement, so the shell doesn't slide in on load
const ready = ref(false)

const current = computed(() => props.steps.at(-1))
const working = computed(() => props.status === 'working')
const agentId = computed(() => props.agent.id ?? props.agent.name)

const say = computed(() => {
  if (props.status === 'done') return props.summary
  return current.value?.label ?? 'Ready'
})
const word = computed(() => ({ idle: 'Ready', working: 'Working', paused: 'Paused', done: 'Done' })[props.status])
// Idle shows neither clock nor state mark, as in the original
const time = computed(() => (props.elapsed == null || props.status === 'idle' ? undefined : formatIslandTime(props.elapsed)))

const announce = computed(() => {
  const name = props.agent.name
  if (props.status === 'paused') return `${name}: Paused`
  return `${name}: ${say.value}`
})

// The last three steps, padded with empty rows so the panel keeps its height
const rows = computed(() => {
  const last = props.steps.slice(-ROWS)
  return Array.from({ length: ROWS }, (_, i) => last[i])
})

const shellW = computed(() => (isOpen.value ? Math.min(PANEL, room.value) : Math.min(natural.value, room.value)))
// Until the panel has been measured, its height follows from the fixed rows
// Pause and Stop only mean something while the run is going
const running = computed(() => props.status === 'working' || props.status === 'paused')
const showPause = computed(() => !!props.onPauseChange && running.value)
const showStop = computed(() => !!props.onStop && running.value)
const panelEstimate = computed(() => 150 + (showPause.value || showStop.value ? 44 : 0))
const shellH = computed(() => (isOpen.value ? panelH.value || panelEstimate.value : PILL_H))
// The pill keeps its own width and stays centred; the shell springs around it and clips
const pillStyle = computed(() => (natural.value ? { width: `${Math.min(natural.value, room.value)}px` } : undefined))
const shellStyle = computed(() => {
  if (!natural.value) return undefined
  return {
    width: `${shellW.value}px`,
    height: `${shellH.value}px`,
    left: `${Math.round((room.value - shellW.value) / 2)}px`,
    translate: 'none',
  }
})

function setOpen(open: boolean) {
  if (open === isOpen.value) return
  internalOpen.value = open
  emit('update:open', open)
  emit('openChange', open)
}

function openPanel() {
  setOpen(true)
  nextTick(() => head.value?.focus({ preventScroll: true }))
}
function closePanel(refocus = true) {
  setOpen(false)
  if (refocus) nextTick(() => pill.value?.focus({ preventScroll: true }))
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && isOpen.value) {
    e.preventDefault()
    closePanel()
  }
}

function onPointerDown(e: PointerEvent) {
  if (!isOpen.value || !root.value || root.value.contains(e.target as Node)) return
  closePanel(root.value.contains(document.activeElement))
}

let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const el = entry.target as HTMLElement
      if (el === root.value) room.value = Math.round(el.clientWidth) || ROOM
      else if (el === measure.value) {
        natural.value = Math.ceil(el.getBoundingClientRect().width)
        if (!ready.value) requestAnimationFrame(() => (ready.value = true))
      }
      // offsetHeight ignores the scale of the panel's entrance animation
      else if (el === panel.value) panelH.value = el.offsetHeight
    }
  })
  if (root.value) ro.observe(root.value)
  if (measure.value) ro.observe(measure.value)
  if (panel.value) ro.observe(panel.value)
  document.addEventListener('pointerdown', onPointerDown)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  document.removeEventListener('pointerdown', onPointerDown)
})
watch(panel, (el, old) => {
  if (old) ro?.unobserve(old)
  if (el) ro?.observe(el)
})
</script>

<template>
  <div
    ref="root"
    class="aisl"
    :data-status="status"
    :data-open="isOpen || undefined"
    :data-ready="ready || undefined"
    :style="{ '--aisl-panel': `${Math.min(PANEL, room)}px` }"
    @keydown="onKeydown"
  >
    <span class="aisl-sr" aria-live="polite">{{ announce }}</span>

    <!-- Lays out the pill's words off-screen, so the shell can spring to their width -->
    <span ref="measure" class="aisl-pill aisl-measure" aria-hidden="true">
      <span class="aisl-gap" />
      <span class="aisl-now">{{ say }}</span>
      <span v-if="time" class="aisl-time">{{ time }}</span>
      <span class="aisl-gap" />
    </span>

    <div class="aisl-shell" :style="shellStyle">
      <button
        v-if="!isOpen"
        ref="pill"
        type="button"
        class="aisl-body aisl-pill"
        :style="pillStyle"
        aria-expanded="false"
        :aria-controls="panelId"
        :aria-label="`${label} ${agent.name}: ${say}. Show details`"
        @click="openPanel"
      >
        <IslandMark :id="agentId" :color="agent.color" :working="working" />
        <span class="aisl-say" dir="auto">
          <Transition name="aisl-say">
            <span :key="say" class="aisl-now">{{ say }}</span>
          </Transition>
        </span>
        <span v-if="time" class="aisl-time" dir="ltr">{{ time }}</span>
        <IslandState v-if="status !== 'idle'" :status="status" :progress="progress" />
      </button>

      <div
        v-else
        :id="panelId"
        ref="panel"
        class="aisl-body aisl-panel"
        role="group"
        :aria-label="`${label} ${agent.name}`"
      >
        <button ref="head" type="button" class="aisl-head" aria-expanded="true" :aria-controls="panelId" @click="closePanel()">
          <IslandMark :id="agentId" :color="agent.color" :working="working" />
          <span class="aisl-name" dir="auto">{{ agent.name }}</span>
          <span class="aisl-word">{{ word }}</span>
          <span v-if="time" class="aisl-status" dir="ltr">{{ time }}</span>
          <IslandState v-if="status !== 'idle'" :status="status" :progress="progress" />
        </button>

        <ol class="aisl-steps">
          <template v-for="(step, i) in rows" :key="step?.id ?? `empty-${i}`">
            <li
              v-if="step"
              class="aisl-step"
              :data-kind="step === current && status !== 'done' ? step.kind ?? 'tool' : undefined"
              :data-now="step === current && status !== 'done' ? '' : undefined"
              :data-live="step === current && working ? '' : undefined"
            >
              <span class="aisl-glyph">
                <slot name="glyph" :step="step" :now="step === current" :done="step !== current || status === 'done'">
                  <UIcon
                    :name="step === current && status !== 'done' ? ISLAND_KIND_ICON[step.kind ?? 'tool'] : 'i-lucide-check'"
                    class="size-4"
                  />
                </slot>
              </span>
              <span class="aisl-label" dir="auto">{{ step.label }}</span>
              <span v-if="step.detail" class="aisl-detail" dir="auto">{{ step.detail }}</span>
            </li>
            <li v-else-if="i === 0 && !steps.length" class="aisl-step aisl-none" data-empty>No steps yet</li>
            <li v-else class="aisl-step" data-empty aria-hidden="true" />
          </template>
        </ol>

        <div v-if="showPause || showStop" class="aisl-acts" :data-single="!(showPause && showStop) || undefined">
          <button v-if="showPause" type="button" class="aisl-act" @click="onPauseChange?.(status !== 'paused')">
            {{ status === 'paused' ? 'Resume' : 'Pause' }}
          </button>
          <button v-if="showStop" type="button" class="aisl-act" data-stop @click="onStop?.()">
            Stop
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.aisl {
  --aisl-bg: #fff;
  --aisl-fg: rgb(0 0 0 / 0.88);
  --aisl-text: rgb(0 0 0 / 0.61);
  --aisl-dim: rgb(0 0 0 / 0.45);
  --aisl-faint: rgb(0 0 0 / 0.22);
  --aisl-mark: #3c83f6;
  --aisl-ring: rgb(0 96 226 / 0.77);
  --aisl-green: #22a55b;
  --aisl-red: #d93025;
  --aisl-act: rgb(0 0 0 / 0.04);
  --aisl-act-hover: rgb(0 0 0 / 0.08);
  --aisl-stop: rgb(217 48 37 / 0.09);
  --aisl-stop-hover: rgb(217 48 37 / 0.15);
  --aisl-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --aisl-shadow-open: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 4px 10px -4px rgb(0 0 0 / 0.08);
  --aisl-k-think: #a651f0;
  --aisl-k-search: #0190fe;
  --aisl-k-read: #13b3a0;
  --aisl-k-edit: #f28a2e;
  --aisl-k-run: #ee3e9e;
  --aisl-k-write: #5b5bd6;
  --aisl-k-tool: rgb(0 0 0 / 0.61);
  position: relative;
  width: min(360px, 100%);
  height: 36px;
  margin-inline: auto;
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  font-size: 13px;
  line-height: 20px;
  letter-spacing: -0.15px;
  color: var(--aisl-fg);
}
.dark .aisl, [data-theme="dark"] .aisl {
  --aisl-bg: #000;
  --aisl-fg: rgb(255 255 255 / 0.94);
  --aisl-text: rgb(255 255 255 / 0.62);
  --aisl-dim: rgb(255 255 255 / 0.42);
  --aisl-faint: rgb(255 255 255 / 0.4);
  --aisl-mark: #609cff;
  --aisl-ring: rgb(77 141 255 / 0.9);
  --aisl-green: #7dcf9f;
  --aisl-red: #ff8a80;
  --aisl-act: rgb(255 255 255 / 0.1);
  --aisl-act-hover: rgb(255 255 255 / 0.16);
  --aisl-stop: rgb(255 138 128 / 0.15);
  --aisl-stop-hover: rgb(255 138 128 / 0.22);
  --aisl-shadow: 0 0 0 1px rgb(255 255 255 / 0.1), 0 8px 20px -10px rgb(0 0 0 / 0.8);
  --aisl-shadow-open: 0 0 0 1px rgb(255 255 255 / 0.1), 0 24px 48px -16px rgb(0 0 0 / 0.9);
  --aisl-k-think: #b98af0;
  --aisl-k-search: #4fb0fe;
  --aisl-k-read: #3cc9b6;
  --aisl-k-edit: #f2a15c;
  --aisl-k-run: #f06db5;
  --aisl-k-write: #9e9ef5;
  --aisl-k-tool: rgb(255 255 255 / 0.62);
}

.aisl-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.aisl-shell {
  position: absolute;
  z-index: 10;
  top: 0;
  left: 50%;
  translate: -50% 0;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  overflow: hidden;
  border-radius: 18px;
  background: var(--aisl-bg);
  box-shadow: var(--aisl-shadow);
}
.aisl[data-ready] .aisl-shell {
  transition:
    width 0.56s cubic-bezier(0.34, 1.26, 0.64, 1),
    height 0.56s cubic-bezier(0.34, 1.26, 0.64, 1),
    left 0.56s cubic-bezier(0.34, 1.26, 0.64, 1),
    border-radius 0.56s cubic-bezier(0.32, 0.72, 0, 1),
    box-shadow 0.4s;
}
.aisl[data-open] .aisl-shell {
  border-radius: 26px;
  box-shadow: var(--aisl-shadow-open);
}

.aisl-pill {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 36px;
  flex-shrink: 0;
  padding: 0 10px;
  border-radius: 18px;
  white-space: nowrap;
  cursor: pointer;
}
.aisl-measure {
  position: absolute;
  top: 0;
  left: 0;
  width: max-content;
  max-width: none;
  visibility: hidden;
  pointer-events: none;
}
.aisl-gap { width: 16px; flex-shrink: 0; }

.aisl-body { animation: aisl-in 0.36s cubic-bezier(0.32, 0.72, 0, 1) backwards; }
.aisl-panel {
  display: grid;
  flex-shrink: 0;
  gap: 12px;
  width: var(--aisl-panel);
  padding: 14px 16px 16px;
  animation-duration: 0.42s;
  animation-delay: 0.06s;
}

.aisl-say {
  position: relative;
  display: block;
  flex: 1 1 auto;
  min-width: 0;
}
.aisl-now {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}
.aisl-say-enter-active { animation: aisl-say 0.36s cubic-bezier(0.32, 0.72, 0, 1) backwards; }
.aisl-say-leave-active {
  position: absolute;
  inset: 0 auto auto 0;
  width: max-content;
  animation: aisl-unsay 0.3s cubic-bezier(0.32, 0.72, 0, 1) forwards;
}
.aisl-time, .aisl-status {
  flex-shrink: 0;
  color: var(--aisl-dim);
  font-variant-numeric: tabular-nums;
}

.aisl-state {
  display: block;
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  color: var(--aisl-ring);
}
.aisl-state[data-done] { color: var(--aisl-green); }
.aisl-state[data-paused] { color: var(--aisl-fg); }
.aisl-state[data-idle] { color: var(--aisl-dim); }
.aisl-state[data-spin] { animation: aisl-spin 0.9s linear infinite; }
.aisl-arc { transition: stroke-dasharray 0.4s cubic-bezier(0.32, 0.72, 0, 1); }
.aisl-tick {
  stroke-dasharray: 1;
  animation: aisl-tick 0.4s 0.1s cubic-bezier(0.32, 0.72, 0, 1) backwards;
}

.aisl-head {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 24px;
  border-radius: 8px;
  text-align: start;
  cursor: pointer;
}
.aisl-name { font-weight: 500; white-space: nowrap; }
.aisl-word { flex: 1 1 auto; min-width: 0; color: var(--aisl-dim); white-space: nowrap; }

.aisl-steps {
  display: grid;
  grid-template-rows: repeat(3, 28px);
  margin: 0;
  padding: 0;
  list-style: none;
}
.aisl-step {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  height: 28px;
  color: var(--aisl-dim);
  animation: aisl-row 0.42s cubic-bezier(0.32, 0.72, 0, 1) backwards;
}
.aisl-step[data-empty] { animation: none; }
.aisl-none { color: var(--aisl-text); }
.aisl-glyph {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 16px;
  height: 16px;
  transition: color 0.3s;
}
.aisl-step[data-now] { color: var(--aisl-fg); }
.aisl-step[data-kind="think"] .aisl-glyph { color: var(--aisl-k-think); }
.aisl-step[data-kind="search"] .aisl-glyph { color: var(--aisl-k-search); }
.aisl-step[data-kind="read"] .aisl-glyph { color: var(--aisl-k-read); }
.aisl-step[data-kind="edit"] .aisl-glyph { color: var(--aisl-k-edit); }
.aisl-step[data-kind="run"] .aisl-glyph { color: var(--aisl-k-run); }
.aisl-step[data-kind="write"] .aisl-glyph { color: var(--aisl-k-write); }
.aisl-step[data-kind="tool"] .aisl-glyph { color: var(--aisl-k-tool); }
.aisl-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--aisl-text);
}
.aisl-step[data-now] .aisl-label { color: var(--aisl-fg); }
.aisl-step[data-live] .aisl-label {
  background-image: linear-gradient(90deg, var(--aisl-fg) 0%, var(--aisl-fg) 38%, var(--aisl-faint) 50%, var(--aisl-fg) 62%, var(--aisl-fg) 100%);
  background-size: 250% 100%;
  background-clip: text;
  -webkit-background-clip: text;
  color: transparent;
  animation: aisl-shimmer 2.2s linear infinite;
}
.aisl-detail { flex-shrink: 0; color: var(--aisl-dim); white-space: nowrap; }

.aisl-acts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
.aisl-acts[data-single] { grid-template-columns: 1fr; }
.aisl-act {
  height: 32px;
  border-radius: 16px;
  background: var(--aisl-act);
  font-weight: 500;
  color: var(--aisl-fg);
  cursor: pointer;
  transition: background-color 0.16s;
}
.aisl-act:hover { background: var(--aisl-act-hover); }
.aisl-act[data-stop] { background: var(--aisl-stop); color: var(--aisl-red); }
.aisl-act[data-stop]:hover { background: var(--aisl-stop-hover); }

/* Buttons keep the browser's normal tracking, as in the original */
.aisl button, .aisl-pill { letter-spacing: normal; }
.aisl button:focus { outline: none; }
.aisl button:focus-visible { outline: 2px solid var(--aisl-ring); outline-offset: -2px; }

@keyframes aisl-in {
  from { opacity: 0; filter: blur(6px); scale: 0.96; }
}
@keyframes aisl-say {
  from { opacity: 0; filter: blur(4px); translate: 0 7px; }
}
@keyframes aisl-unsay {
  to { opacity: 0; filter: blur(4px); translate: 0 -7px; }
}
@keyframes aisl-row {
  from { opacity: 0; translate: 0 6px; }
}
@keyframes aisl-tick {
  from { stroke-dashoffset: 1; }
}
@keyframes aisl-spin {
  to { rotate: 360deg; }
}
@keyframes aisl-shimmer {
  from { background-position: 100% 0; }
  to { background-position: 0 0; }
}

@media (prefers-reduced-motion: reduce) {
  .aisl[data-ready] .aisl-shell, .aisl-arc, .aisl-glyph { transition: none; }
  .aisl-body, .aisl-step, .aisl-tick, .aisl-state[data-spin], .aisl-say-enter-active { animation: none; }
  .aisl-say-leave-active { display: none; }
  .aisl-step[data-live] .aisl-label { animation: none; background: none; color: var(--aisl-fg); }
}
</style>

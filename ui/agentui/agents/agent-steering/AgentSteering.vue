<script lang="ts">
export interface SteerNote {
  id: string
  text: string
  /** Set once the agent took the note in: "next" from the queue, "now" by interrupting */
  picked?: 'next' | 'now'
}

export interface SteerStep {
  id: string
  title: string
  status?: 'done' | 'active' | 'pending'
  /** ms the step took */
  duration?: number
  /** When the step became active – its clock ticks from here */
  startedAt?: number | Date
  notes?: SteerNote[]
}

function clock(ms: number, tenths: boolean) {
  const s = Math.max(0, ms) / 1000
  if (s < 60) return tenths ? `${(Math.floor(s * 10) / 10).toFixed(1)}s` : `${Math.floor(s)}s`
  const whole = Math.floor(s)
  if (whole < 3600) return `${Math.floor(whole / 60)}m ${String(whole % 60).padStart(2, '0')}s`
  return `${Math.floor(whole / 3600)}h ${String(Math.floor(whole / 60) % 60).padStart(2, '0')}m`
}

const toMs = (t?: number | Date) => (t instanceof Date ? t.getTime() : t)
const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
const EASE = 'cubic-bezier(0.32, 0.72, 0.24, 1)'
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onBeforeUpdate, onMounted, onUpdated, ref, useId, watch } from 'vue'
import { vAutosize } from '../../../autosize'

export interface AgentSteeringProps {
  title: string
  agent?: string
  steps: SteerStep[]
  queue?: SteerNote[]
  status?: 'running' | 'paused' | 'done'
  startedAt?: number | Date
  /** Controlled field text, for v-model:draft */
  draft?: string
  placeholder?: string
  /** ⌘↵ in the field or "Now" on a queued note – listening shows the hint and the Now buttons */
  onInterrupt?: (text: string, queuedId?: string) => void
  /** ✕ on a queued note – listening shows the button */
  onRemove?: (id: string) => void
  /** Listening shows Pause while running */
  onPause?: () => void
  /** Listening shows Resume while paused */
  onResume?: () => void
}

const props = withDefaults(defineProps<AgentSteeringProps>(), {
  queue: () => [],
  status: 'running',
  draft: undefined,
  placeholder: 'Steer the agent…',
})
const emit = defineEmits<{
  'queue': [text: string]
  'update:draft': [text: string]
}>()

const uid = useId()
const draftState = ref('')
const text = computed(() => props.draft ?? draftState.value)
function setText(value: string) {
  if (props.draft === undefined) draftState.value = value
  emit('update:draft', value)
}

// Clocks only tick on the client, so the first render matches the server
const now = ref<number | null>(null)
let timer: ReturnType<typeof setInterval> | undefined
function tick() {
  clearInterval(timer)
  now.value = Date.now()
  if (props.status === 'running') timer = setInterval(() => (now.value = Date.now()), 100)
}
onMounted(() => watch(() => props.status, tick, { immediate: true }))
onBeforeUnmount(() => clearInterval(timer))

const runClock = computed(() => {
  const start = toMs(props.startedAt)
  if (start === undefined || now.value === null) return ''
  return clock(now.value - start, false)
})

const activeIndex = computed(() => props.steps.findIndex(s => s.status === 'active'))
const stepLabel = computed(() => {
  const n = props.steps.length
  if (!n) return ''
  if (props.status === 'done' || props.steps.every(s => s.status === 'done')) return `${n} steps`
  const at = activeIndex.value >= 0 ? activeIndex.value : props.steps.filter(s => s.status === 'done').length
  return `Step ${Math.min(at + 1, n)} of ${n}`
})

function stepTime(step: SteerStep) {
  if (step.status === 'active') {
    const start = toMs(step.startedAt)
    if (start !== undefined && now.value !== null) return clock(now.value - start, true)
    return step.duration !== undefined ? clock(step.duration, true) : ''
  }
  return step.status === 'done' && step.duration !== undefined ? clock(step.duration, true) : ''
}

const stateLabel = computed(() => {
  if (props.status === 'done') return runClock.value ? `Done in ${runClock.value}` : 'Done'
  const label = props.status === 'running' ? 'Running' : 'Paused'
  return runClock.value ? `${label} · ${runClock.value}` : label
})

// Live region: queuing, interrupting and notes the agent picks up
const announcement = ref('')
const knownPicked = new Set<string>()
props.steps.forEach(s => s.notes?.forEach(n => knownPicked.add(n.id)))
watch(() => props.steps, (steps) => {
  for (const step of steps) {
    for (const note of step.notes ?? []) {
      if (knownPicked.has(note.id)) continue
      knownPicked.add(note.id)
      announcement.value = `${props.agent ?? 'The agent'} picked up: ${note.text}`
    }
  }
}, { deep: true })

function submit(interrupt: boolean) {
  const value = text.value.trim()
  if (!value || props.status === 'done') return
  if (interrupt && props.onInterrupt) {
    props.onInterrupt(value)
    announcement.value = `Interrupting with: ${value}`
  }
  else {
    emit('queue', value)
    announcement.value = `Queued for the next step: ${value}`
  }
  setText('')
}

function onKeydown(e: KeyboardEvent) {
  if (e.isComposing) return
  if (e.key === 'Escape') {
    if (text.value) {
      e.preventDefault()
      setText('')
    }
    return
  }
  if (e.key !== 'Enter' || e.shiftKey) return
  e.preventDefault()
  submit((e.metaKey || e.ctrlKey) && !!props.onInterrupt)
}

const modKey = ref('Ctrl')
onMounted(() => (modKey.value = isMac() ? '⌘' : 'Ctrl'))

// Layout moves glide (FLIP): rows and the composer shift, a note picked from the queue travels from its chip
const root = ref<HTMLElement>()
let before = new Map<string, DOMRect>()
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
onBeforeUpdate(() => {
  before = new Map()
  root.value?.querySelectorAll<HTMLElement>('[data-flip]').forEach(el => before.set(el.dataset.flip!, el.getBoundingClientRect()))
})
onUpdated(() => {
  const el0 = root.value
  if (!before.size || !el0 || reduced()) return
  el0.querySelectorAll<HTMLElement>('[data-flip]').forEach((el) => {
    const key = el.dataset.flip!
    const note = key.startsWith('n:')
    const from = before.get(note ? `q:${key.slice(2)}` : key)
    if (!from) {
      // The queue and its chips rise in
      if (!note && !key.startsWith('s:')) el.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: EASE })
      return
    }
    const to = el.getBoundingClientRect()
    const dx = from.left - to.left
    const dy = from.top - to.top
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return
    el.animate([
      { transform: `translate(${dx}px, ${dy}px)`, zIndex: 2 },
      { transform: 'none', zIndex: 2 },
    ], { duration: note ? 620 : 480, easing: EASE })
  })
  before.clear()
})

// The card's height follows its content
const inner = ref<HTMLElement>()
const height = ref<string>()
let ro: ResizeObserver | undefined
onMounted(() => {
  if (!inner.value || typeof ResizeObserver === 'undefined') return
  ro = new ResizeObserver(() => {
    height.value = `${inner.value!.offsetHeight}px`
  })
  ro.observe(inner.value)
})
onBeforeUnmount(() => ro?.disconnect())

// Notes there on mount don't flash as freshly landed
const mountedNotes = new Set(props.steps.flatMap(s => (s.notes ?? []).map(n => n.id)))

const field = ref<HTMLTextAreaElement>()
watch(() => props.status, async (s) => {
  if (s === 'done') {
    await nextTick()
    if (document.activeElement === field.value) root.value?.focus()
  }
})
</script>

<template>
  <section
    ref="root"
    class="ast w-full max-w-115 outline-none"
    :aria-label="title"
    tabindex="-1"
    :data-status="status"
  >
    <span class="sr-only" role="status" aria-live="polite">{{ announcement }}</span>
    <div class="ast-card" :style="{ height }">
      <div ref="inner">
        <header class="ast-head">
          <span class="ast-spark" aria-hidden="true">
            <svg viewBox="0 0 14 14"><path d="M7 1.2C7.4 4.1 8.9 5.6 11.8 6 8.9 6.4 7.4 7.9 7 10.8 6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z" fill="currentColor" /><circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity=".55" /></svg>
          </span>
          <div class="ast-heading">
            <h3 class="ast-title">{{ title }}</h3>
            <p class="ast-sub">
              <template v-if="agent"><span class="truncate">{{ agent }}</span><span class="ast-sep" aria-hidden="true">·</span></template><span class="truncate">{{ stepLabel }}</span>
            </p>
          </div>
          <span class="ast-state"><span class="ast-pulse" aria-hidden="true" />{{ stateLabel }}</span>
          <button v-if="status === 'running' && onPause" type="button" class="ast-btn" aria-label="Pause" @click="onPause()">
            <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4.2" y="3.4" width="2.6" height="9.2" rx=".9" fill="currentColor" /><rect x="9.2" y="3.4" width="2.6" height="9.2" rx=".9" fill="currentColor" /></svg>
          </button>
          <button v-else-if="status === 'paused' && onResume" type="button" class="ast-btn" aria-label="Resume" @click="onResume()">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.6v8.8a.8.8 0 0 0 1.2.7l6.9-4.4a.8.8 0 0 0 0-1.4L6.2 2.9A.8.8 0 0 0 5 3.6Z" fill="currentColor" /></svg>
          </button>
        </header>

        <ol class="ast-plan" aria-label="Plan">
          <li
            v-for="step in steps"
            :key="step.id"
            class="ast-step"
            :data-flip="`s:${step.id}`"
            :data-status="step.status ?? 'pending'"
            :aria-current="step.status === 'active' ? 'step' : undefined"
          >
            <div class="ast-row">
              <Transition enter-active-class="ast-pop" leave-active-class="ast-gone">
              <span :key="step.status ?? 'pending'" class="ast-icon" aria-hidden="true">
                <svg v-if="step.status === 'done'" viewBox="0 0 16 16">
                  <circle cx="8" cy="8" r="6.5" fill="currentColor" />
                  <path d="M5.4 8.2 7.2 10l3.4-3.7" fill="none" stroke="var(--ast-card-bg)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                <svg v-else-if="step.status === 'active'" class="ast-spin" viewBox="0 0 16 16">
                  <circle cx="8" cy="8" r="5.8" fill="none" stroke="currentColor" stroke-opacity=".2" stroke-width="1.6" />
                  <path d="M8 2.2A5.8 5.8 0 0 1 13.8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
                </svg>
                <svg v-else viewBox="0 0 16 16">
                  <circle cx="8" cy="8" r="5.8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2 2.2" />
                </svg>
              </span>
              </Transition>
              <span class="ast-step-title" :title="step.title">{{ step.title }}</span>
              <span class="ast-time">{{ stepTime(step) }}</span>
            </div>
            <div v-for="note in step.notes" :key="note.id" class="ast-note" :class="{ 'ast-land': !mountedNotes.has(note.id) }" :data-flip="`n:${note.id}`">
              <svg class="ast-note-icon" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 2.4v3.4C3 6.7 3.7 7.4 4.6 7.4h4.6M7.6 5.6l1.8 1.8-1.8 1.8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" /></svg>
              <span class="ast-note-text" :title="note.text">{{ note.text }}</span>
              <span class="ast-tag">
                <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.8 6.2 4.8 8.2 9.2 3.6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
                {{ note.picked === 'now' ? 'Interrupted' : 'Picked up' }}
              </span>
            </div>
          </li>
        </ol>

        <div v-if="queue.length" class="ast-queue" data-flip="queue">
          <div class="ast-label">
            Queued for the next step
            <span class="ast-count">{{ queue.length }}</span>
          </div>
          <ul class="ast-chips">
            <li v-for="note in queue" :key="note.id" class="ast-chip" :data-flip="`q:${note.id}`">
              <span class="ast-chip-text" :title="note.text">{{ note.text }}</span>
              <button v-if="onInterrupt" type="button" class="ast-now" :aria-label="`Apply “${note.text}” now`" @click="onInterrupt(note.text, note.id)">
                <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6.9 1 2.6 6.6h3L5.1 11l4.3-5.6h-3L6.9 1Z" fill="currentColor" /></svg>
                Now
              </button>
              <button v-if="onRemove" type="button" class="ast-x" :aria-label="`Remove “${note.text}”`" @click="onRemove(note.id)">
                <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3.4 3.4 8.6 8.6M8.6 3.4 3.4 8.6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" /></svg>
              </button>
            </li>
          </ul>
        </div>

        <div class="ast-compose" data-flip="compose">
          <div class="ast-field" :class="{ 'ast-field-off': status === 'done' }" @click="field?.focus()">
            <textarea
              ref="field"
              v-autosize
              :value="text"
              rows="1"
              :disabled="status === 'done'"
              :placeholder="status === 'done' ? 'The run has finished' : placeholder"
              aria-label="Steer the agent"
              :aria-describedby="`${uid}-hint`"
              @input="setText(($event.target as HTMLTextAreaElement).value)"
              @keydown="onKeydown"
            />
            <button type="button" class="ast-send" aria-label="Queue for the next step" :disabled="!text.trim() || status === 'done'" @click="submit(false)">
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 12.6V3.6M4.2 7.2 8 3.4l3.8 3.8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
          </div>
          <p :id="`${uid}-hint`" class="ast-hint">
            <span v-if="status === 'done'">Notes still in the queue were not used</span>
            <template v-else>
              <span><kbd>↵</kbd><span class="sr-only">Enter:</span>next step</span>
              <span v-if="onInterrupt"><kbd>{{ modKey }}</kbd><kbd>↵</kbd>interrupt now</span>
            </template>
          </p>
        </div>
      </div>
    </div>
  </section>
</template>

<style>
.ast {
  --ast-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  --ast-accent: #0060e2c3;
  --ast-ok: #1e8a4f;
  --ast-strong: rgb(0 0 0 / 0.88);
  --ast-text: rgb(0 0 0 / 0.61);
  --ast-icon: rgb(0 0 0 / 0.447);
  --ast-muted: rgb(0 0 0 / 0.45);
  --ast-faint: rgb(0 0 0 / 0.27);
  --ast-rail: rgb(0 0 0 / 0.15);
  --ast-fill: rgb(0 0 0 / 0.06);
  --ast-line: rgb(0 0 0 / 0.06);
  --ast-wash: rgb(0 0 0 / 0.03);
  --ast-card-bg: #fff;
  --ast-solid: rgb(0 0 0 / 0.88);
  --ast-on-solid: #fcfcfc;
  --ast-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.05);
  position: relative;
  font-size: 13px;
  line-height: 20px;
  color: var(--ast-text);
}
.dark .ast, [data-theme='dark'] .ast {
  --ast-accent: #4fb0fe;
  --ast-ok: #5fc88a;
  --ast-strong: rgb(255 255 255 / 0.9);
  --ast-text: rgb(255 255 255 / 0.62);
  --ast-icon: rgb(255 255 255 / 0.5);
  --ast-muted: rgb(255 255 255 / 0.45);
  --ast-faint: rgb(255 255 255 / 0.28);
  --ast-rail: rgb(255 255 255 / 0.16);
  --ast-fill: rgb(255 255 255 / 0.08);
  --ast-line: rgb(255 255 255 / 0.08);
  --ast-wash: rgb(255 255 255 / 0.04);
  --ast-card-bg: #1c1c1f;
  --ast-solid: rgb(255 255 255 / 0.92);
  --ast-on-solid: #141416;
  --ast-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.4);
}
.ast button { appearance: none; margin: 0; padding: 0; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; }
.ast button:focus-visible { outline: 2px solid var(--ast-accent); outline-offset: 2px; }
.ast svg { display: block; flex: none; }
.ast-card {
  overflow: hidden;
  border-radius: 10px;
  background: var(--ast-card-bg);
  box-shadow: var(--ast-shadow);
  transition: height 480ms var(--ast-ease);
}

.ast-head { display: flex; align-items: center; gap: 10px; padding: 12px 12px 12px 14px; }
.ast-spark { display: grid; place-items: center; width: 16px; height: 14px; flex: none; color: var(--ast-accent); }
.ast-spark svg { width: 14px; height: 14px; }
.ast[data-status='done'] .ast-spark { color: var(--ast-ok); }
.ast-heading { display: grid; flex: 1; min-width: 0; }
.ast-title { margin: 0; overflow: hidden; font-size: 13px; font-weight: 500; line-height: 20px; color: var(--ui-text-highlighted); white-space: nowrap; text-overflow: ellipsis; }
.ast-sub { display: flex; min-width: 0; margin: 0; font-size: 12px; line-height: 16px; color: var(--ast-muted); white-space: nowrap; }
.ast-sep { margin: 0 6px; color: var(--ast-faint); }
.ast-state { display: flex; flex: none; align-items: center; gap: 7px; font-size: 12px; line-height: 16px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.ast-pulse { position: relative; width: 6px; height: 6px; border-radius: 50%; background: var(--ast-accent); }
.ast-pulse::after { content: ''; position: absolute; inset: -3px; border-radius: 50%; background: var(--ast-accent); opacity: 0; }
.ast[data-status='running'] .ast-pulse::after { animation: ast-pulse 1600ms linear infinite; }
.ast[data-status='paused'] .ast-pulse { background: var(--ast-faint); }
.ast[data-status='done'] .ast-pulse { background: var(--ast-ok); }
.ast-btn { display: grid; place-items: center; flex: none; width: 28px; height: 28px; border-radius: 6px; color: var(--ast-icon); background: var(--ast-card-bg); box-shadow: var(--ast-shadow); }
.ast-btn svg { width: 16px; height: 16px; }

.ast-plan { display: grid; margin: 0; padding: 10px 14px 12px; list-style: none; border-top: 1px solid var(--ast-line); }
.ast-step { position: relative; padding: 5px 0; }
.ast-step:not(:last-child)::after { content: ''; position: absolute; top: 25px; bottom: -3px; left: 7.5px; width: 0.5px; background: var(--ast-rail); }
.ast-row { display: flex; align-items: center; gap: 10px; height: 20px; }
.ast-icon { display: grid; place-items: center; flex: none; width: 16px; height: 16px; color: var(--ast-accent); }
.ast-icon svg { width: 16px; height: 16px; }
.ast-step[data-status='pending'] .ast-icon { color: var(--ast-faint); }
.ast-pop { animation: ast-pop 360ms var(--ast-ease); }
.ast-gone { display: none !important; }
.ast-spin { animation: ast-spin 900ms linear infinite; }
.ast:not([data-status='running']) .ast-spin { animation-play-state: paused; }
.ast-step-title { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: var(--ast-text); transition: color 240ms ease; }
.ast-step[data-status='pending'] .ast-step-title { color: var(--ast-muted); }
.ast-step[data-status='active'] .ast-step-title { font-weight: 500; color: var(--ast-strong); }
.ast[data-status='running'] .ast-step[data-status='active'] .ast-step-title {
  color: transparent;
  background: linear-gradient(90deg, var(--ast-strong) 0 40%, var(--ast-faint) 50%, var(--ast-strong) 60% 100%) 100% 0 / 300% 100%;
  background-clip: text;
  animation: ast-shimmer 2200ms linear infinite;
}
.ast-time { flex: none; font-size: 12px; color: var(--ast-faint); font-variant-numeric: tabular-nums; }

.ast-note { position: relative; display: flex; align-items: flex-start; gap: 6px; margin: 4px 0 2px 26px; padding: 4px 8px 4px 6px; border-radius: 6px; font-size: 12px; line-height: 16px; color: var(--ast-strong); background: var(--ast-wash); box-shadow: inset 0 0 0 0.5px var(--ast-line); }
.ast-note-icon { width: 12px; height: 12px; margin-top: 2px; color: var(--ast-muted); }
.ast-note-text { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.ast-tag { display: flex; flex: none; align-items: center; gap: 3px; font-weight: 500; color: var(--ast-accent); }
.ast-tag svg { width: 12px; height: 12px; }
.ast-land { animation: ast-land 1400ms linear; }

.ast-queue { padding: 10px 12px 2px 14px; border-top: 1px solid var(--ast-line); }
.ast-label { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; font-size: 10px; font-weight: 500; line-height: 16px; letter-spacing: 0.5px; text-transform: uppercase; color: var(--ast-muted); }
.ast-count { display: grid; place-items: center; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 4px; color: var(--ast-text); background: var(--ast-fill); font-variant-numeric: tabular-nums; }
.ast-chips { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.ast-chip { position: relative; display: flex; align-items: center; gap: 6px; padding: 4px 4px 4px 10px; border-radius: 8px; color: var(--ast-strong); background: var(--ast-card-bg); box-shadow: var(--ast-shadow); }
.ast-chip::before { content: ''; position: absolute; top: 8px; bottom: 8px; left: 0; width: 2px; border-radius: 0 2px 2px 0; background: var(--ast-accent); }
.ast-chip-text { flex: 1; min-width: 0; overflow: hidden; font-size: 12.5px; line-height: 18px; white-space: nowrap; text-overflow: ellipsis; }
.ast .ast-now { display: flex; flex: none; align-items: center; gap: 4px; height: 24px; padding: 0 8px 0 6px; border-radius: 6px; font-size: 12px; font-weight: 500; color: var(--ast-text); transition: color 150ms ease, background-color 150ms ease; }
.ast .ast-now:hover { color: var(--ast-accent); background: color-mix(in srgb, var(--ast-accent) 10%, transparent); }
.ast-now svg { width: 12px; height: 12px; }
.ast .ast-x { display: grid; place-items: center; flex: none; width: 24px; height: 24px; border-radius: 6px; color: var(--ast-faint); transition: color 150ms ease, background-color 150ms ease; }
.ast .ast-x:hover { color: var(--ast-text); background: var(--ast-fill); }
.ast-x svg { width: 12px; height: 12px; }

.ast-compose { padding: 10px 12px 10px 14px; border-top: 1px solid var(--ast-line); }
.ast-field { display: flex; align-items: flex-end; gap: 8px; padding: 4px 4px 4px 10px; border-radius: 8px; background: var(--ast-wash); box-shadow: inset 0 0 0 0.5px var(--ast-line); cursor: text; transition: opacity 240ms ease, box-shadow 150ms ease; }
.ast-field:focus-within { box-shadow: inset 0 0 0 0.5px var(--ast-faint); }
.ast-field-off { opacity: 0.6; cursor: default; }
.ast-field textarea { flex: 1; min-width: 0; max-height: 8lh; margin: 4px 0; padding: 0; border: 0; outline: none; resize: none; font: inherit; color: var(--ui-text-highlighted); background: transparent; field-sizing: content; }
.ast-field textarea::placeholder { color: var(--ast-muted); opacity: 1; }
.ast-field textarea:disabled { cursor: default; }
.ast .ast-send { display: grid; place-items: center; flex: none; width: 28px; height: 28px; border-radius: 6px; color: var(--ast-on-solid); background: var(--ast-solid); transition: opacity 160ms ease; }
.ast .ast-send:disabled { opacity: 0.18; cursor: default; }
.ast-send svg { width: 16px; height: 16px; }
.ast-hint { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; margin: 8px 0 0; font-size: 12px; line-height: 16px; color: var(--ast-muted); }
.ast-hint > span { display: inline-flex; align-items: center; gap: 3px; }
.ast-hint kbd { display: grid; place-items: center; min-width: 16px; height: 16px; padding: 0 3px; border-radius: 4px; font: inherit; font-size: 10px; line-height: 16px; color: var(--ast-text); background: var(--ast-card-bg); box-shadow: var(--ast-shadow); }

@media (pointer: coarse) {
  .ast-btn, .ast .ast-send { width: 40px; height: 40px; }
}
@keyframes ast-spin { to { transform: rotate(360deg); } }
@keyframes ast-pop { from { opacity: 0; transform: scale(0.6); } }
@keyframes ast-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes ast-pulse {
  from { opacity: 0.45; transform: scale(0.6); animation-timing-function: ease-out; }
  to { opacity: 0; transform: scale(1.8); }
}
@keyframes ast-land {
  0%, 30% {
    background-color: color-mix(in srgb, var(--ast-accent) 12%, transparent);
    box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--ast-accent) 45%, transparent);
    animation-timing-function: ease;
  }
}
@media (prefers-reduced-motion: reduce) {
  .ast-card { transition: none; }
  .ast *, .ast *::before, .ast *::after { animation: none !important; transition: none !important; }
}
</style>

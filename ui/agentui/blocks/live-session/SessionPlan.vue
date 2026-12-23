<script lang="ts">
import type { SteerStep } from '../../agents/agent-steering/AgentSteering.vue'

export interface SessionStep extends SteerStep {
  /** Id of whoever works on it – "you" for a step that's yours */
  agent?: string
}

export type SessionStatus = 'running' | 'paused' | 'done'

function clock(ms: number, tenths: boolean) {
  const s = Math.max(0, ms) / 1000
  if (s < 60) return tenths ? `${(Math.floor(s * 10) / 10).toFixed(1)}s` : `${Math.floor(s)}s`
  const whole = Math.floor(s)
  if (whole < 3600) return `${Math.floor(whole / 60)}m ${String(whole % 60).padStart(2, '0')}s`
  return `${Math.floor(whole / 3600)}h ${String(Math.floor(whole / 60) % 60).padStart(2, '0')}m`
}
const toMs = (t?: number | Date) => (t instanceof Date ? t.getTime() : t)
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = withDefaults(defineProps<{
  steps: SessionStep[]
  title?: string
  /** "4 agents" – the first part of the line under the title */
  meta?: string
  status?: SessionStatus
  startedAt?: number | Date
  /** Steps of other agents fade */
  focusAgent?: string | null
  onPause?: () => void
  onResume?: () => void
}>(), {
  title: 'Team plan',
  meta: undefined,
  status: 'running',
  startedAt: undefined,
  focusAgent: null,
  onPause: undefined,
  onResume: undefined,
})

// The server renders the clocks too; the client corrects them (data-allow-mismatch)
const now = ref<number | null>(Date.now())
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
const stepLabel = computed(() => {
  const n = props.steps.length
  if (!n) return ''
  if (props.status === 'done' || props.steps.every(s => s.status === 'done')) return `${n} steps`
  const active = props.steps.findIndex(s => s.status === 'active')
  const at = active >= 0 ? active : props.steps.filter(s => s.status === 'done').length
  return `Step ${Math.min(at + 1, n)} of ${n}`
})
const stateLabel = computed(() => {
  if (props.status === 'done') return runClock.value ? `Done in ${runClock.value}` : 'Done'
  const label = props.status === 'running' ? 'Running' : 'Paused'
  return runClock.value ? `${label} · ${runClock.value}` : label
})
function stepTime(step: SessionStep) {
  if (step.status === 'active') {
    const start = toMs(step.startedAt)
    if (start !== undefined && now.value !== null) return clock(now.value - start, true)
    return step.duration !== undefined ? clock(step.duration, true) : ''
  }
  return step.status === 'done' && step.duration !== undefined ? clock(step.duration, true) : ''
}
const faded = (step: SessionStep) => !!props.focusAgent && step.agent !== props.focusAgent
</script>

<template>
  <div class="lsp" :data-status="status">
    <header class="lsp-head">
      <span class="lsp-spark" aria-hidden="true">
        <svg viewBox="0 0 14 14"><path d="M7 1.2C7.4 4.1 8.9 5.6 11.8 6 8.9 6.4 7.4 7.9 7 10.8 6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z" fill="currentColor" /><circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity=".55" /></svg>
      </span>
      <div class="lsp-heading">
        <h3 class="lsp-title">{{ title }}</h3>
        <p class="lsp-sub">
          <template v-if="meta"><span class="truncate">{{ meta }}</span><span class="lsp-sep" aria-hidden="true">·</span></template><span class="truncate">{{ stepLabel }}</span>
        </p>
        <span class="lsp-state" role="timer" aria-live="off" data-allow-mismatch="text"><span class="lsp-pulse" aria-hidden="true" />{{ stateLabel }}</span>
      </div>
      <button v-if="status === 'running' && onPause" type="button" class="lsp-btn" aria-label="Pause" @click="onPause()">
        <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4.2" y="3.4" width="2.6" height="9.2" rx=".9" fill="currentColor" /><rect x="9.2" y="3.4" width="2.6" height="9.2" rx=".9" fill="currentColor" /></svg>
      </button>
      <button v-else-if="status === 'paused' && onResume" type="button" class="lsp-btn" aria-label="Resume" @click="onResume()">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.6v8.8a.8.8 0 0 0 1.2.7l6.9-4.4a.8.8 0 0 0 0-1.4L6.2 2.9A.8.8 0 0 0 5 3.6Z" fill="currentColor" /></svg>
      </button>
    </header>

    <ol class="lsp-plan" aria-label="Plan">
      <li
        v-for="step in steps"
        :key="step.id"
        class="lsp-step"
        :data-status="step.status ?? 'pending'"
        :data-faded="faded(step) || undefined"
        :aria-current="step.status === 'active' ? 'step' : undefined"
      >
        <div class="lsp-row">
          <Transition enter-active-class="lsp-pop" leave-active-class="lsp-gone">
            <span :key="step.status ?? 'pending'" class="lsp-icon" aria-hidden="true">
              <svg v-if="step.status === 'done'" viewBox="0 0 16 16">
                <circle cx="8" cy="8" r="6.5" fill="currentColor" />
                <path d="M5.4 8.2 7.2 10l3.4-3.7" fill="none" stroke="var(--lsp-card)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <svg v-else-if="step.status === 'active'" class="lsp-spin" viewBox="0 0 16 16">
                <circle cx="8" cy="8" r="5.8" fill="none" stroke="currentColor" stroke-opacity=".2" stroke-width="1.6" />
                <path d="M8 2.2A5.8 5.8 0 0 1 13.8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
              </svg>
              <svg v-else viewBox="0 0 16 16">
                <circle cx="8" cy="8" r="5.8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2 2.2" />
              </svg>
            </span>
          </Transition>
          <span class="lsp-step-title" :title="step.title">{{ step.title }}</span>
          <span class="lsp-time" data-allow-mismatch :aria-label="step.status === 'active' ? `running for ${stepTime(step)}` : undefined">{{ stepTime(step) }}</span>
        </div>
      </li>
    </ol>
  </div>
</template>

<style>
.lsp {
  --lsp-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  --lsp-accent: #0060e2c3;
  --lsp-ok: #1e8a4f;
  --lsp-strong: rgb(0 0 0 / 0.88);
  --lsp-text: rgb(0 0 0 / 0.61);
  --lsp-icon: rgb(0 0 0 / 0.447);
  --lsp-muted: rgb(0 0 0 / 0.45);
  --lsp-faint: rgb(0 0 0 / 0.27);
  --lsp-rail: rgb(0 0 0 / 0.15);
  --lsp-line: rgb(0 0 0 / 0.06);
  --lsp-card: var(--ui-bg);
  --lsp-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.05);
  overflow: hidden;
  border-radius: 10px;
  font-size: 13px;
  line-height: 17px;
  color: var(--lsp-text);
  background: var(--lsp-card);
  box-shadow: var(--lsp-shadow);
}
.dark .lsp, [data-theme='dark'] .lsp {
  --lsp-accent: #4fb0fe;
  --lsp-ok: #5fc88a;
  --lsp-strong: rgb(255 255 255 / 0.9);
  --lsp-text: rgb(255 255 255 / 0.62);
  --lsp-icon: rgb(255 255 255 / 0.5);
  --lsp-muted: rgb(255 255 255 / 0.45);
  --lsp-faint: rgb(255 255 255 / 0.28);
  --lsp-rail: rgb(255 255 255 / 0.16);
  --lsp-line: rgb(255 255 255 / 0.08);
  --lsp-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --lsp-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.4);
}
.lsp button { appearance: none; margin: 0; padding: 0; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; }
.lsp button:focus-visible { outline: 2px solid var(--lsp-accent); outline-offset: 2px; }
.lsp svg { display: block; flex: none; }

.lsp-head { display: flex; align-items: flex-start; gap: 10px; padding: 12px 12px 12px 10px; }
.lsp-spark { display: grid; place-items: center; width: 16px; height: 17px; margin-top: 2px; flex: none; color: var(--lsp-accent); }
.lsp-spark svg { width: 12px; height: 12px; }
.lsp[data-status='done'] .lsp-spark { color: var(--lsp-ok); }
.lsp-heading { display: grid; flex: 1; min-width: 0; }
.lsp-title { margin: 0; overflow: hidden; font-size: 13px; font-weight: 500; line-height: 17px; color: var(--ui-text-highlighted); white-space: nowrap; text-overflow: ellipsis; }
.lsp-sub { display: flex; min-width: 0; margin: 0; font-size: 12px; line-height: 13px; color: var(--lsp-muted); white-space: nowrap; }
.lsp-sep { margin: 0 6px; color: var(--lsp-faint); }
.lsp-state { display: flex; align-items: center; gap: 7px; margin-top: 7px; font-size: 12px; line-height: 13px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.lsp-pulse { position: relative; width: 5px; height: 5px; border-radius: 50%; background: var(--lsp-accent); }
.lsp-pulse::after { content: ''; position: absolute; inset: -3px; border-radius: 50%; background: var(--lsp-accent); opacity: 0; }
.lsp[data-status='running'] .lsp-pulse::after { animation: lsp-pulse 1600ms linear infinite; }
.lsp[data-status='paused'] .lsp-pulse { background: var(--lsp-faint); }
.lsp[data-status='done'] .lsp-pulse { background: var(--lsp-ok); }
.lsp-btn { display: grid; place-items: center; flex: none; width: 28px; height: 28px; border-radius: 6px; color: var(--lsp-icon); background: var(--lsp-card); box-shadow: var(--lsp-shadow); }
.lsp-btn svg { width: 16px; height: 16px; }

.lsp-plan { display: grid; margin: 0; padding: 10px 12px 12px; list-style: none; border-top: 1px solid var(--lsp-line); }
.lsp-step { position: relative; padding: 4px 0; transition: opacity 240ms ease; }
.lsp-step[data-faded] { opacity: 0.4; }
.lsp-step:not(:last-child)::after { content: ''; position: absolute; top: 21px; bottom: -4px; left: 6.25px; width: 0.5px; background: var(--lsp-rail); }
.lsp-row { display: flex; align-items: center; gap: 10px; height: 17px; }
.lsp-icon { display: grid; place-items: center; flex: none; width: 13px; height: 13px; color: var(--lsp-accent); }
.lsp-icon svg { width: 13px; height: 13px; }
.lsp-step[data-status='pending'] .lsp-icon { color: var(--lsp-faint); }
.lsp-pop { animation: lsp-pop 360ms var(--lsp-ease); }
.lsp-gone { display: none !important; }
.lsp-spin { animation: lsp-spin 900ms linear infinite; }
.lsp:not([data-status='running']) .lsp-spin { animation-play-state: paused; }
.lsp-step-title { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: var(--lsp-text); transition: color 240ms ease; }
.lsp-step[data-status='pending'] .lsp-step-title { color: var(--lsp-muted); }
.lsp-step[data-status='active'] .lsp-step-title { font-weight: 500; color: var(--lsp-strong); }
.lsp[data-status='running'] .lsp-step[data-status='active'] .lsp-step-title {
  color: transparent;
  background: linear-gradient(90deg, var(--lsp-strong) 0 40%, var(--lsp-faint) 50%, var(--lsp-strong) 60% 100%) 100% 0 / 300% 100%;
  background-clip: text;
  animation: lsp-shimmer 2200ms linear infinite;
}
.lsp-time { flex: none; margin-left: -2px; font-size: 12px; color: var(--lsp-faint); }

@keyframes lsp-spin { to { transform: rotate(360deg); } }
@keyframes lsp-pop { from { opacity: 0; transform: scale(0.6); } }
@keyframes lsp-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes lsp-pulse {
  from { opacity: 0.45; transform: scale(0.6); animation-timing-function: ease-out; }
  to { opacity: 0; transform: scale(1.8); }
}
@media (prefers-reduced-motion: reduce) {
  .lsp *, .lsp *::before, .lsp *::after { animation: none !important; transition: none !important; }
}
</style>

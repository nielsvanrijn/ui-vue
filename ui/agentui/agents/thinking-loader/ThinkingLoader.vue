<script lang="ts">
// Outside <script setup>, so the prop defaults below can use them
const DEFAULT_PHASES = ['Thinking', 'Searching the web', 'Reading sources', 'Writing response']
const RAYS = Array.from({ length: 8 }, (_, i) => i)

// 75s reads "1m 15s", a long run "2h 05m" or "3d 4h"
function took(s: number) {
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${s % 60}s`
  const h = Math.floor(m / 60)
  return h < 24 ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${Math.floor(h / 24)}d ${h % 24}h`
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

export interface ThinkingLoaderProps {
  /** Labels to walk through, one after another */
  phases?: string[]
  /** Time per phase in ms when the phase isn't controlled */
  interval?: number
  /** Controlled index into phases – the timer stops and the loader shows this phase */
  phase?: number
  /** Start over after the last phase instead of holding it */
  loop?: boolean
  /** Spinner turns into a check and the label into doneLabel; back to false starts over */
  done?: boolean
  /** Label once done – a function gets the seconds since the loader started */
  doneLabel?: string | ((seconds: number) => string)
  size?: 'sm' | 'md'
  /** "pill" = a white chip with hairline shadows, "plain" = just the spinner and the label */
  variant?: 'pill' | 'plain'
}

const props = withDefaults(defineProps<ThinkingLoaderProps>(), {
  phases: () => DEFAULT_PHASES,
  interval: 2200,
  loop: false,
  done: false,
  doneLabel: () => (s: number) => `Thought for ${took(s)}`,
  size: 'md',
  variant: 'pill',
})

// An empty list still says something; 0 or NaN never spins the timer every frame
const phaseList = computed(() => {
  const given = Array.isArray(props.phases) ? props.phases.map(p => String(p ?? '')) : []
  return given.length ? given : DEFAULT_PHASES.slice(0, 1)
})
const intervalMs = computed(() => (Number.isFinite(props.interval) && props.interval > 0 ? Math.max(props.interval, 200) : 2200))
const controlled = computed(() => props.phase !== undefined && Number.isFinite(props.phase))

const step = ref(0)
const started = ref(Date.now())
const seconds = ref<number | null>(props.done ? 1 : null)

watch(() => props.done, (done) => {
  if (done) {
    seconds.value = Math.max(1, Math.round((Date.now() - started.value) / 1000))
  }
  else {
    seconds.value = null
    started.value = Date.now()
    step.value = 0
  }
})

// Advance through the phases on a timer – unless the phase is controlled
let timer: ReturnType<typeof setInterval> | undefined
function schedule() {
  clearInterval(timer)
  if (props.done || controlled.value || phaseList.value.length < 2) return
  timer = setInterval(() => {
    const next = step.value + 1
    step.value = next < phaseList.value.length ? next : props.loop ? 0 : step.value
  }, intervalMs.value)
}
onMounted(() => watch([() => props.done, controlled, () => phaseList.value.length, intervalMs, () => props.loop], schedule, { immediate: true }))
onBeforeUnmount(() => clearInterval(timer))

const label = computed(() => {
  if (props.done) {
    const s = seconds.value ?? 1
    return typeof props.doneLabel === 'function' ? props.doneLabel(s) : props.doneLabel
  }
  const wanted = controlled.value ? Math.floor(props.phase!) : step.value
  const index = Math.min(Math.max(wanted, 0), phaseList.value.length - 1)
  return phaseList.value[index] ?? ''
})

// The label on screen and the one rolling out, so both animate in the same frame
const shown = ref({ key: 0, text: label.value })
const leaving = ref<{ key: number, text: string } | null>(null)
watch(label, (text) => {
  if (text === shown.value.text) return
  leaving.value = shown.value
  shown.value = { key: shown.value.key + 1, text }
}, { flush: 'sync' })

// Finished from the first render (a "Thought for 12s" line in a chat's history): CSS sizes it, nothing is measured
const doneAtMount = props.done
const still = computed(() => doneAtMount && props.done && shown.value.key === 0)

const root = ref<HTMLElement>()
const box = ref<HTMLElement>()
const current = ref<HTMLElement>()
let measured = false

// Width of the label, capped by the room next to the spinner – a label that doesn't fit ends in "…"
function fit() {
  const r = root.value
  const b = box.value
  const c = current.value
  if (!r || !b || !c) return
  // Layout pixels, so it stays right inside a CSS zoom or transform (+1 covers rounding)
  const full = c.scrollWidth + 1
  const parent = r.parentElement
  const was = { width: b.style.width, transition: b.style.transition }
  b.style.transition = 'none'
  b.style.width = `${full}px`
  const pad = parent ? getComputedStyle(parent) : null
  const inner = parent && pad ? parent.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight) : 0
  const room = parent ? Math.floor(inner - (r.offsetWidth - b.offsetWidth)) : full
  b.style.width = was.width
  void b.getBoundingClientRect()
  b.style.transition = was.transition
  const cut = room > 0 && full > room
  r.toggleAttribute('data-cut', cut)
  b.style.width = `${cut ? room : full}px`
}

function measure() {
  const b = box.value
  if (!b || still.value) return
  if (!measured) b.style.transition = 'none'
  fit()
  if (!measured) {
    void b.getBoundingClientRect()
    b.style.transition = ''
    measured = true
  }
}

let ro: ResizeObserver | undefined
onMounted(() => {
  measure()
  watch(() => shown.value.key, measure, { flush: 'post' })
  // A container that narrows or widens gets the label fitted again
  watch(still, (isStill) => {
    ro?.disconnect()
    const parent = root.value?.parentElement
    if (isStill || !parent || typeof ResizeObserver === 'undefined') return
    ro = new ResizeObserver(fit)
    ro.observe(parent)
  }, { immediate: true })
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <span
    ref="root"
    class="tl"
    :data-size="size"
    :data-variant="variant"
    :data-done="done || undefined"
    :data-still="still || undefined"
    role="status"
    aria-live="polite"
  >
    <span class="tl-icon" aria-hidden="true">
      <svg class="tl-spinner" viewBox="0 0 16 16">
        <line
          v-for="i in RAYS"
          :key="i"
          x1="8"
          y1="1.75"
          x2="8"
          y2="4.75"
          :transform="`rotate(${i * 45} 8 8)`"
          :style="{ animationDelay: `${(i - 8) * 100}ms` }"
        />
      </svg>
      <svg class="tl-check" viewBox="0 0 16 16">
        <path d="M3.5 8.4 6.6 11.3 12.5 4.9" pathLength="1" />
      </svg>
    </span>

    <span ref="box" class="tl-text">
      <span
        v-if="leaving"
        :key="leaving.key"
        class="tl-label tl-label--out"
        aria-hidden="true"
        dir="auto"
        @animationend="leaving = null"
      >{{ leaving.text }}</span>
      <span
        :key="shown.key"
        ref="current"
        class="tl-label"
        :class="[shown.key > 0 && 'tl-label--in', !done && 'tl-shine']"
        :data-text="shown.text"
        :title="shown.text"
        dir="auto"
      >{{ shown.text }}</span>
    </span>
  </span>
</template>

<style>
.tl {
  --tl-ink: rgba(0, 0, 0, 0.88);
  --tl-text: rgba(0, 0, 0, 0.61);
  --tl-accent: rgba(0, 96, 226, 0.765);
  --tl-bg: #ffffff;
  --tl-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --tl-shine: rgba(255, 255, 255, 0.82);
  --tl-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --tl-h: 32px;
  --tl-font: 13px;
  --tl-lh: 20px;
  --tl-icon: 16px;

  display: inline-flex;
  align-items: center;
  gap: 6px;
  box-sizing: border-box;
  height: var(--tl-h);
  padding: 0 10px 0 8px;
  border-radius: 8px;
  background: var(--tl-bg);
  box-shadow: var(--tl-shadow);
  color: var(--tl-text);
  font-size: var(--tl-font);
  font-weight: 500;
  line-height: var(--tl-lh);
  letter-spacing: -0.003em;
  max-width: 100%;
  vertical-align: middle;
  -webkit-font-smoothing: antialiased;
}
.dark .tl {
  --tl-ink: rgba(255, 255, 255, 0.9);
  --tl-text: rgba(255, 255, 255, 0.62);
  --tl-accent: #4fb0fe;
  --tl-bg: #1c1c1e;
  --tl-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --tl-shine: #ffffff;
}
.tl[data-size="sm"] {
  --tl-h: 26px;
  --tl-font: 12px;
  --tl-lh: 16px;
  --tl-icon: 14px;
  gap: 5px;
  padding: 0 8px 0 6px;
  border-radius: 6px;
}
.tl[data-variant="plain"] {
  height: auto;
  padding: 0;
  background: none;
  box-shadow: none;
}

.tl-icon {
  position: relative;
  flex: none;
  width: var(--tl-icon);
  height: var(--tl-icon);
}

/* Spinner and check share one square and swap with a little scale */
.tl-icon svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  transition: opacity 240ms ease, transform 420ms var(--tl-ease);
}
.tl-spinner line {
  stroke: var(--tl-accent);
  stroke-width: 1.1;
  stroke-linecap: round;
  opacity: 0.2;
  animation: tl-ray 800ms linear infinite;
}
.tl-check {
  opacity: 0;
  transform: scale(0.6);
  fill: none;
  stroke: var(--tl-accent);
  stroke-width: 1.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.tl-check path {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
}
.tl[data-done] .tl-spinner {
  opacity: 0;
  transform: scale(0.6) rotate(-45deg);
}
.tl[data-done] .tl-check {
  opacity: 1;
  transform: none;
}
.tl[data-done] .tl-check path {
  animation: tl-draw 360ms var(--tl-ease) 120ms forwards;
}

/* The text box glides to the width of the incoming label; labels roll through it */
.tl-text {
  position: relative;
  display: block;
  min-width: 0;
  height: var(--tl-lh);
  overflow: hidden;
  transition: width 460ms var(--tl-ease);
}
.tl-label {
  position: absolute;
  top: 0;
  left: 0;
  line-height: var(--tl-lh);
  white-space: nowrap;
}
.tl[data-still] .tl-text {
  width: auto;
  transition: none;
}
.tl[data-still] .tl-label {
  position: static;
  display: block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tl[data-cut] .tl-label {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tl[data-done] .tl-label {
  color: var(--tl-ink);
}
.tl-label--in {
  animation: tl-in 460ms var(--tl-ease) backwards;
}
.tl-label--out {
  animation: tl-out 320ms var(--tl-ease) both;
}

/* A band sweeping through the gray label while it works */
.tl-shine::after {
  content: attr(data-text);
  content: attr(data-text) / "";
  position: absolute;
  inset: 0;
  white-space: nowrap;
  color: transparent;
  background: linear-gradient(90deg, transparent 38%, var(--tl-shine) 50%, transparent 62%) 100% 0 / 300% 100% no-repeat;
  background-clip: text;
  animation: tl-sweep 1.6s linear infinite;
  pointer-events: none;
}

@keyframes tl-ray {
  0% { opacity: 1; }
  100% { opacity: 0.2; }
}
@keyframes tl-in {
  from { opacity: 0; transform: translateY(70%); filter: blur(3px); }
  to { opacity: 1; transform: none; filter: none; }
}
@keyframes tl-out {
  from { opacity: 1; transform: none; filter: none; }
  to { opacity: 0; transform: translateY(-70%); filter: blur(3px); }
}
@keyframes tl-draw {
  to { stroke-dashoffset: 0; }
}
@keyframes tl-sweep {
  from { background-position: 100% 0; }
  to { background-position: 0% 0; }
}

@media (prefers-reduced-motion: reduce) {
  .tl *,
  .tl *::after {
    animation-duration: 1ms !important;
    animation-delay: 0ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 1ms !important;
  }
  .tl-spinner line { opacity: 0.6; }
  .tl-shine::after { display: none; }
  .tl-check path { stroke-dashoffset: 0; }
}
</style>

<script lang="ts">
const DEFAULT_STEPS = ['Read 24 sources', 'Pull the numbers', 'Draft the report']
const TICK = 250
/** Ticks each step takes to fill at the default hold, cycled for longer lists (as measured on the original) */
const PACE = [6, 13, 11]

/** The agent's 3 × 3 pixel pattern, derived from its id */
export function pixelPattern(id: string): boolean[] {
  let h = 2166217281
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0
  const on: boolean[] = []
  for (let i = 0; i < 9; i++) {
    h = Math.imul(h ^ (h >>> 13), 0x5BD1E995) >>> 0
    on.push((h & 1) === 1)
  }
  // Keep the centre lit so even a sparse pattern reads as a mark
  if (on.filter(Boolean).length < 3) on[4] = true
  return on
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useOnScreen } from '../../../motion'

export interface ProgressPillProps {
  /** What the agent is making */
  title?: string
  /** The agent's name, shown before the step it's on */
  name?: string
  /** The steps the agent goes through; the bar fills one part per step */
  steps?: string[]
  /** The agent's id; its pixel pattern comes from it */
  agent?: string
  /** Goes from step to step and starts over; `false` holds it on `step` */
  playing?: boolean
  /** The step it shows when not playing, counted from 0 like the original */
  step?: number
  /** How long it stays on a step, in ms */
  hold?: number
}

const props = withDefaults(defineProps<ProgressPillProps>(), {
  title: 'Q3 revenue report',
  name: 'Analyst',
  steps: () => DEFAULT_STEPS,
  agent: 'analyst',
  playing: true,
  step: 1,
  hold: 2600,
})

const list = computed(() => (props.steps.length ? props.steps : DEFAULT_STEPS))
const pixels = computed(() => pixelPattern(props.agent))
const animated = () => props.playing && !window.matchMedia('(prefers-reduced-motion: reduce)').matches

function stillStep() {
  return Math.min(Math.max(0, Math.round(props.step)), list.value.length - 1)
}
const pace = (i: number) => Math.max(1, Math.round((PACE[i % PACE.length]! * props.hold) / 2600))
// The still frame sits a little past the middle of its step
function stillProgress() {
  const i = stillStep()
  return (i + Math.round(pace(i) * 0.6) / pace(i)) / list.value.length
}

// Index into the steps; `list.length` means the report is ready. Playing starts on the first step,
// so the server renders that frame and nothing jumps on mount
const at = ref(props.playing ? 0 : stillStep())
const progress = ref(props.playing ? 0 : stillProgress())
const done = computed(() => at.value >= list.value.length)
const label = computed(() => (done.value ? 'Report ready' : list.value[at.value]))
const pct = computed(() => Math.round(progress.value * 100))

const root = ref<HTMLElement>()
const onScreen = useOnScreen(root)
let ticker: ReturnType<typeof setInterval> | undefined
let timer: ReturnType<typeof setTimeout> | undefined
let ticks = 0

function stop() {
  clearInterval(ticker)
  clearTimeout(timer)
  ticker = timer = undefined
}

function next() {
  const n = list.value.length
  if (done.value) {
    at.value = 0
    progress.value = 0
  }
  else {
    at.value += 1
    progress.value = at.value >= n ? 1 : Math.max(progress.value, at.value / n)
  }
  ticks = 0
  timer = setTimeout(next, done.value ? props.hold * 0.8 : props.hold)
}

function tick() {
  if (done.value) return
  const n = list.value.length
  const p = pace(at.value)
  // The last step stops one tick short, so 100% only shows with "Report ready"
  ticks = Math.min(ticks + 1, at.value === n - 1 ? p - 1 : p)
  progress.value = Math.max(progress.value, (at.value + ticks / p) / n)
}

function play() {
  stop()
  if (!onScreen.value || !animated()) return
  ticker = setInterval(tick, TICK)
  timer = setTimeout(next, props.hold)
}

function run() {
  stop()
  if (!animated()) {
    at.value = stillStep()
    progress.value = stillProgress()
    return
  }
  at.value = 0
  progress.value = 0
  ticks = 0
  play()
}

onMounted(run)
watch(onScreen, play)
watch(() => [props.playing, props.step, props.hold, list.value.length], run)
onBeforeUnmount(stop)
</script>

<template>
  <div ref="root" class="ui-ppl" aria-hidden="true">
    <div class="ui-ppl__stack">
      <span class="ui-ppl__under">
        <span class="ui-ppl__glow" />
      </span>
      <div class="ui-ppl__card">
        <span class="ui-ppl__tile">
          <span class="ui-ppl__mark" :data-busy="!done || undefined">
            <i v-for="(on, i) in pixels" :key="i" :data-on="on || undefined" :style="{ animationDelay: `${(Math.floor(i / 3) + (i % 3)) * 120}ms` }" />
          </span>
        </span>
        <span class="ui-ppl__body">
          <span class="ui-ppl__top">
            <span class="ui-ppl__title">{{ title }}</span>
            <span class="ui-ppl__pct">{{ pct }}%</span>
          </span>
          <span class="ui-ppl__now">{{ name }} · <span :key="label" class="ui-ppl__label">{{ label }}</span></span>
          <span class="ui-ppl__track">
            <span class="ui-ppl__bar" :style="{ clipPath: `inset(0 ${100 - progress * 100}% 0 0 round 999px)` }" />
          </span>
        </span>
      </div>
    </div>
  </div>
</template>

<style>
.ui-ppl {
  --ui-ppl-ink: rgba(0, 0, 0, 0.84);
  --ui-ppl-quiet: rgba(0, 0, 0, 0.62);
  --ui-ppl-faint: rgba(0, 0, 0, 0.4);
  --ui-ppl-card: #fff;
  --ui-ppl-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.04), 0 12px 32px -14px rgba(0, 0, 0, 0.12);
  --ui-ppl-tile: rgba(0, 0, 0, 0.035);
  --ui-ppl-mark: rgba(0, 96, 226, 0.78);
  --ui-ppl-track: rgba(0, 0, 0, 0.06);
  --ui-ppl-fill: rgba(0, 0, 0, 0.78);
  --ui-ppl-track-sheen: rgba(0, 0, 0, 0.12);
  --ui-ppl-fill-sheen: rgba(255, 255, 255, 0.7);
  --ui-ppl-blue: #0190fe;
  --ui-ppl-purple: #a651f0;
  --ui-ppl-pink: #ee3e9e;
  --ui-ppl-glow: 0.5;
  --ui-ppl-ease: cubic-bezier(0.22, 1, 0.36, 1);
  position: relative;
  box-sizing: border-box;
  width: 420px;
  padding: 28px 0 76px 32px;
  overflow: hidden;
  color: var(--ui-ppl-ink);
  font-size: 13px;
  line-height: 18px;
  pointer-events: none;
  user-select: none;
  -webkit-font-smoothing: antialiased;
  /* The pill runs out into the page on the right */
  mask-image: linear-gradient(90deg, #000 calc(100% - 110px), transparent);
}
.ui-ppl *, .ui-ppl *::before, .ui-ppl *::after { box-sizing: border-box; }
.ui-ppl__stack { position: relative; width: 470px; }
.ui-ppl__under {
  position: absolute;
  inset: 55% -24px -68px;
  z-index: 0;
  mask-image: linear-gradient(transparent, #000 35%);
}
.ui-ppl__glow {
  position: absolute;
  inset: 16px 36px 44px;
  border-radius: 40px;
  background:
    radial-gradient(40% 70% at 18% 50%, var(--ui-ppl-blue), transparent 70%),
    radial-gradient(40% 70% at 52% 45%, var(--ui-ppl-purple), transparent 70%),
    radial-gradient(40% 70% at 86% 40%, var(--ui-ppl-pink), transparent 70%);
  opacity: var(--ui-ppl-glow);
  filter: blur(28px);
  animation: ui-ppl-drift 9s ease-in-out infinite alternate;
}
.ui-ppl__card {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 12px;
  height: 68px;
  padding: 0 20px 0 10px;
  border-radius: 999px;
  background: var(--ui-ppl-card);
  box-shadow: var(--ui-ppl-shadow);
}
.ui-ppl__tile {
  display: grid;
  place-items: center;
  flex: none;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: var(--ui-ppl-tile);
}
.ui-ppl__mark {
  display: grid;
  grid-template-columns: repeat(3, 3px);
  grid-auto-rows: 3px;
  gap: 1.5px;
  place-content: center;
  width: 16px;
  height: 16px;
  transform: scale(1.25);
}
.ui-ppl__mark i {
  display: block;
  border-radius: 0.75px;
  background: var(--ui-ppl-mark);
  opacity: 0;
  transition: opacity 240ms;
}
.ui-ppl__mark i[data-on] { opacity: 1; }
.ui-ppl__mark[data-busy] i { animation: ui-ppl-pixel 1.2s ease-in-out infinite both; }
.ui-ppl__body { display: grid; width: 210px; min-width: 0; }
.ui-ppl__top { display: flex; align-items: baseline; gap: 12px; }
.ui-ppl__title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ui-ppl__pct {
  color: var(--ui-ppl-quiet);
  font-size: 11.5px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.ui-ppl__now {
  overflow: hidden;
  color: var(--ui-ppl-faint);
  font-size: 11.5px;
  line-height: 16px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* The step comes in from below with a slight blur, then a soft shimmer runs across it */
.ui-ppl__label {
  display: inline-block;
  background: linear-gradient(90deg, var(--ui-ppl-quiet) 0, var(--ui-ppl-quiet) 40%, var(--ui-ppl-shine, rgba(0, 0, 0, 0.3)) 50%, var(--ui-ppl-quiet) 60%, var(--ui-ppl-quiet) 100%);
  background-size: 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: ui-ppl-in 420ms var(--ui-ppl-ease) both, ui-ppl-shimmer 2.4s linear infinite;
}
.ui-ppl__track {
  position: relative;
  height: 4px;
  margin-top: 7px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--ui-ppl-track);
}
.ui-ppl__bar {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: 999px;
  background: var(--ui-ppl-fill);
  transition: clip-path 600ms var(--ui-ppl-ease);
}
/* One sheen runs over the whole bar: over the fill and the empty track alike */
.ui-ppl__track::after,
.ui-ppl__bar::before {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: -80px;
  width: 80px;
  background: linear-gradient(90deg, transparent, var(--ui-ppl-track-sheen), transparent);
  animation: ui-ppl-sheen 1.8s ease-in-out infinite;
}
.ui-ppl__bar::before { background: linear-gradient(90deg, transparent, var(--ui-ppl-fill-sheen), transparent); }

@keyframes ui-ppl-pixel { 0%, 100% { opacity: 1; } 50% { opacity: 0.2; } }
@keyframes ui-ppl-in { from { opacity: 0; transform: translateY(5px); filter: blur(2px); } }
@keyframes ui-ppl-shimmer { from { background-position: 100% 0; } to { background-position: -50% 0; } }
@keyframes ui-ppl-sheen { to { left: 100%; } }
@keyframes ui-ppl-drift { to { transform: translateX(12px) scale(1.04); } }

@media (prefers-reduced-motion: reduce) {
  .ui-ppl__glow, .ui-ppl__label, .ui-ppl__mark[data-busy] i, .ui-ppl__track::after, .ui-ppl__bar::before { animation: none; }
  .ui-ppl__mark[data-busy] i:not([data-on]) { opacity: 0.16; }
  .ui-ppl__bar { transition: none; }
}

.dark .ui-ppl {
  --ui-ppl-ink: rgba(255, 255, 255, 0.88);
  --ui-ppl-quiet: rgba(255, 255, 255, 0.64);
  --ui-ppl-faint: rgba(255, 255, 255, 0.4);
  --ui-ppl-shine: rgba(255, 255, 255, 0.3);
  --ui-ppl-card: #161618;
  --ui-ppl-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4), 0 12px 32px -14px rgba(0, 0, 0, 0.5);
  --ui-ppl-tile: rgba(255, 255, 255, 0.05);
  --ui-ppl-mark: rgba(77, 141, 255, 0.85);
  --ui-ppl-track: rgba(255, 255, 255, 0.08);
  --ui-ppl-fill: rgba(255, 255, 255, 0.82);
  --ui-ppl-track-sheen: rgba(255, 255, 255, 0.16);
  --ui-ppl-fill-sheen: rgba(0, 0, 0, 0.45);
  --ui-ppl-blue: #4fb0fe;
  --ui-ppl-purple: #b98af0;
  --ui-ppl-pink: #f06db5;
  --ui-ppl-glow: 0.36;
}
</style>

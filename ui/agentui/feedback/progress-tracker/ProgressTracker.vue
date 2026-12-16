<script lang="ts">
export interface ProgressStep {
  id: string
  label: string
  done?: boolean
  /** Iconify name for a small icon on the right, e.g. the app the step belongs to */
  icon?: string
}

const num = new Intl.NumberFormat('en')
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

export interface ProgressTrackerProps {
  title?: string
  steps: ProgressStep[]
  /** Ticks the open steps one after another, then starts over – stops as soon as someone interacts */
  autoPlay?: boolean
  /** Pause between two automatic steps, in ms */
  interval?: number
}

const props = withDefaults(defineProps<ProgressTrackerProps>(), {
  title: 'Getting started',
  autoPlay: false,
  interval: 2200,
})
const emit = defineEmits<{ change: [steps: ProgressStep[]] }>()
defineSlots<{ icon?: (p: { step: ProgressStep, done: boolean }) => unknown }>()

const done = ref(new Set(props.steps.filter(s => s.done).map(s => s.id)))
const playing = ref(false)

// Steps added later bring their own done state; steps that go away no longer count
const seen = new Set(props.steps.map(s => s.id))
watch(() => props.steps.map(s => s.id).join('|'), () => {
  const fresh = props.steps.filter(s => !seen.has(s.id))
  fresh.forEach(s => seen.add(s.id))
  if (fresh.some(s => s.done)) done.value = new Set([...done.value, ...fresh.filter(s => s.done).map(s => s.id)])
})

const total = computed(() => props.steps.length)
const count = computed(() => props.steps.filter(s => done.value.has(s.id)).length)
const progress = computed(() => (total.value ? count.value / total.value : 0))

function toggle(id: string) {
  const next = new Set(done.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  done.value = next
  emit('change', props.steps.map(s => ({ ...s, done: next.has(s.id) })))
}

// Auto play: tick the next open step; when all are done, start over
let timer: ReturnType<typeof setTimeout> | undefined
function schedule() {
  clearTimeout(timer)
  if (!playing.value) return
  const open = props.steps.find(s => !done.value.has(s.id))
  timer = setTimeout(() => {
    if (open) toggle(open.id)
    else done.value = new Set(props.steps.filter(s => s.done).map(s => s.id))
  }, open ? props.interval : props.interval * 2)
}
watch([playing, done], schedule)
onMounted(() => (playing.value = props.autoPlay))
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div
    class="pgc"
    :data-complete="count === total || undefined"
    @pointerdown="playing = false"
    @keydown="playing = false"
  >
    <div class="pgc-head">
      <h3 class="pgc-title" dir="auto" :title="title">
        {{ title }}
      </h3>
      <span class="pgc-count" aria-hidden="true"><span :key="count" class="pgc-digit">{{ num.format(count) }}</span>/{{ num.format(total) }}</span>
    </div>

    <div
      class="pgc-bar"
      role="progressbar"
      :aria-label="title"
      aria-valuemin="0"
      :aria-valuemax="total"
      :aria-valuenow="count"
      :aria-valuetext="`${num.format(count)} of ${num.format(total)} done`"
    >
      <span class="pgc-fill" :style="{ transform: `scaleX(${progress})` }">
        <!-- A new key replays the shine each time progress changes -->
        <span :key="count" class="pgc-shine" />
      </span>
    </div>

    <ul class="pgc-list">
      <li v-for="(step, index) in steps" :key="step.id" :style="{ animationDelay: `${180 + Math.min(index, 12) * 90}ms` }">
        <button type="button" role="checkbox" :aria-checked="done.has(step.id)" class="pgc-step" @click="toggle(step.id)">
          <span class="pgc-check" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M6.5 12.5l3.5 3.5 7.5-8" pathLength="1" /></svg>
          </span>
          <span class="pgc-label" :title="step.label || undefined">
            <span dir="auto">{{ step.label || ' ' }}</span>
          </span>
          <span v-if="step.icon || $slots.icon" class="pgc-icon" aria-hidden="true">
            <slot name="icon" :step="step" :done="done.has(step.id)">
              <UIcon :name="step.icon!" />
            </slot>
          </span>
        </button>
      </li>
    </ul>
  </div>
</template>

<style>
.pgc {
  --pgc-card: #ffffff;
  --pgc-strong: #000000;
  --pgc-ink: rgba(0, 0, 0, 0.88);
  --pgc-muted: rgba(0, 0, 0, 0.45);
  --pgc-faint: rgba(0, 0, 0, 0.27);
  --pgc-icon-c: rgba(0, 0, 0, 0.447);
  --pgc-ring: rgba(0, 0, 0, 0.2);
  --pgc-track: rgba(0, 0, 0, 0.06);
  --pgc-hover: rgba(0, 0, 0, 0.03);
  --pgc-accent: rgba(0, 96, 226, 0.765);
  --pgc-on-accent: #ffffff;
  --pgc-shine-c: rgba(255, 255, 255, 0.82);
  --pgc-focus: rgba(0, 96, 226, 0.7);
  --pgc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --pgc-ease: cubic-bezier(0.22, 1, 0.36, 1);

  container-type: inline-size;
  box-sizing: border-box;
  width: 100%;
  max-width: 340px;
  padding: 14px 6px 6px;
  background: var(--pgc-card);
  border-radius: 10px;
  box-shadow: var(--pgc-shadow);
  font-size: 13px;
  font-weight: 400;
  line-height: 20px;
  color: var(--pgc-ink);
  text-align: left;
  -webkit-font-smoothing: antialiased;
  /* On mount the card settles in, then the rows fade up one after another.
     Backwards fill drops the layer afterwards, so a parent that moves later can't leave rows on a half pixel. */
  animation: pgc-in 520ms var(--pgc-ease) backwards;
}
.dark .pgc {
  --pgc-card: #1c1c1e;
  --pgc-strong: #ffffff;
  --pgc-ink: rgba(255, 255, 255, 0.9);
  --pgc-muted: rgba(255, 255, 255, 0.46);
  --pgc-faint: rgba(255, 255, 255, 0.3);
  --pgc-icon-c: rgba(255, 255, 255, 0.5);
  --pgc-ring: rgba(255, 255, 255, 0.24);
  --pgc-track: rgba(255, 255, 255, 0.08);
  --pgc-hover: rgba(255, 255, 255, 0.04);
  --pgc-accent: #4fb0fe;
  --pgc-shine-c: #ffffff;
  --pgc-focus: rgba(77, 141, 255, 0.8);
  --pgc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
}
.pgc *, .pgc *::before, .pgc *::after { box-sizing: border-box; }

.pgc-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 0 10px; }
.pgc-title { margin: 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--pgc-strong); font-size: 15px; font-weight: 500; line-height: 24px; }
.pgc-count { font-size: 12px; line-height: 16px; color: var(--pgc-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
/* The number rolls in from below whenever it changes */
.pgc-digit { display: inline-block; color: var(--pgc-ink); animation: pgc-roll 560ms var(--pgc-ease); }

.pgc-bar { position: relative; height: 4px; margin: 10px 10px 8px; border-radius: 2px; background: var(--pgc-track); overflow: hidden; }
.pgc-fill { position: absolute; inset: 0; border-radius: inherit; background: var(--pgc-accent); transform-origin: 0 50%; overflow: hidden; transition: transform 1100ms var(--pgc-ease); }
/* A light band sweeps across */
.pgc-shine {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent 30%, var(--pgc-shine-c) 50%, transparent 70%) 0 0 / 220% 100% no-repeat;
  animation: pgc-shine 1400ms ease-out both;
}

/* One column that never grows past the card, so long labels shorten */
.pgc-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0; margin: 0; padding: 0; list-style: none; }
.pgc-list > li { position: relative; animation: pgc-row-in 640ms var(--pgc-ease) backwards; }

.pgc .pgc-step {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  margin: 0;
  padding: 6px 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  letter-spacing: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 90ms ease-out;
}
.pgc .pgc-step:hover { background: var(--pgc-hover); }
.pgc .pgc-step:focus-visible { outline: 2px solid var(--pgc-focus); outline-offset: -2px; }

/* A hairline ring that fills and pops, then the tick draws itself */
.pgc-check {
  position: relative;
  flex: none;
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: transparent;
  box-shadow: inset 0 0 0 1px var(--pgc-ring);
  transition: background-color 220ms var(--pgc-ease), box-shadow 220ms var(--pgc-ease);
}
.pgc-check svg {
  width: 12px;
  height: 12px;
  fill: none;
  stroke: var(--pgc-on-accent);
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  transition: stroke-dashoffset 120ms ease-in;
}
.pgc-step[aria-checked="true"] .pgc-check { background: var(--pgc-accent); box-shadow: inset 0 0 0 1px transparent; animation: pgc-pop 560ms var(--pgc-ease); }
.pgc-step[aria-checked="true"] .pgc-check svg { stroke-dashoffset: 0; transition: stroke-dashoffset 420ms var(--pgc-ease) 160ms; }

/* The label grays out while a thin line strikes through it */
.pgc-label { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; transition: color 300ms ease; }
.pgc-label > span { background: linear-gradient(var(--pgc-faint), var(--pgc-faint)) 0 60% / 0% 1px no-repeat; transition: background-size 380ms var(--pgc-ease); }
.pgc-step[aria-checked="true"] .pgc-label { color: var(--pgc-muted); }
.pgc-step[aria-checked="true"] .pgc-label > span { background-size: 100% 1px; transition: background-size 620ms var(--pgc-ease) 220ms; }

.pgc-icon { flex: none; display: grid; place-items: center; width: 16px; height: 16px; overflow: hidden; color: var(--pgc-icon-c); transition: opacity 300ms ease; }
.pgc-icon > * { width: 100%; height: 100%; object-fit: contain; }
.pgc-step[aria-checked="true"] .pgc-icon { opacity: 0.45; }

@media (pointer: coarse) {
  .pgc .pgc-step { padding-top: 10px; padding-bottom: 10px; }
}
@container (max-width: 300px) {
  .pgc-head { padding: 0 8px; }
  .pgc-bar { margin-left: 8px; margin-right: 8px; }
  .pgc .pgc-step { padding-left: 8px; padding-right: 8px; }
}

@keyframes pgc-pop { 0% { transform: scale(0.9); } 60% { transform: scale(1.08); } 100% { transform: scale(1); } }
@keyframes pgc-in { from { opacity: 0; transform: translateY(8px); } }
@keyframes pgc-row-in { from { opacity: 0; filter: blur(3px); transform: translateY(8px); } }
@keyframes pgc-roll { from { opacity: 0; transform: translateY(60%); } to { opacity: 1; transform: none; } }
@keyframes pgc-shine { from { background-position: 120% 0; opacity: 1; } to { background-position: -20% 0; opacity: 0; } }

@media (prefers-reduced-motion: reduce) {
  .pgc, .pgc *, .pgc *::before, .pgc *::after {
    animation: none !important;
    transition-duration: 1ms !important;
    transition-delay: 0ms !important;
  }
}
</style>

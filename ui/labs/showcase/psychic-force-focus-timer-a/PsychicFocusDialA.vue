<script lang="ts">
const TICKS = 60
const SIZE = 256
const RING = 112
/** Knob's distance from the middle, as a share of the dial's size */
const REACH = (RING - 5) / SIZE
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import PsychicForce from '../../effects/psychic-force/PsychicForce.vue'

const props = withDefaults(defineProps<{
  /** What the session is for */
  label?: string
  /** Shown when the time is up */
  doneLabel?: string
  min?: number
  /** Minutes in a full turn of the dial */
  max?: number
  step?: number
  /** Any CSS colour for the force and the dial */
  color?: string
  /** Seconds that pass per real second, to preview a session */
  speed?: number
}>(), {
  label: 'Deep work',
  doneLabel: 'Well done',
  min: 5,
  max: 60,
  step: 5,
  color: '#8b5cf6',
  speed: 1,
})

const minutes = defineModel<number>('minutes', { default: 25 })
const running = defineModel<boolean>('running', { default: false })

const emit = defineEmits<{
  start: []
  pause: [remaining: number]
  complete: []
  reset: []
}>()

const force = useTemplateRef<InstanceType<typeof PsychicForce>>('force')
const dial = useTemplateRef<HTMLElement>('dial')

/** Seconds of the session behind us */
const elapsed = ref(0)
const done = ref(false)
const total = computed(() => minutes.value * 60)
const left = computed(() => Math.max(0, total.value - elapsed.value))
const progress = computed(() => total.value ? Math.min(1, elapsed.value / total.value) : 0)
const idle = computed(() => !running.value && !done.value && elapsed.value === 0)

const clock = computed(() => {
  const s = Math.ceil(left.value - 0.001)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
})
const line = computed(() => done.value ? props.doneLabel : idle.value ? props.label : running.value ? props.label : 'Paused')

/** The aura grows with the session, in steps the eye can't see */
const aura = computed(() => done.value ? 0 : running.value ? Math.round((0.26 + 0.7 * progress.value ** 0.8) * 50) / 50 : elapsed.value ? 0.1 : 0)

/** Share of the dial that is lit: the time that is left */
const share = computed(() => left.value / (props.max * 60))
const lit = computed(() => Math.ceil(share.value * TICKS - 0.001))
const ticks = Array.from({ length: TICKS }, (_, i) => ({ i, turn: i * 360 / TICKS, long: i % 5 === 0 }))
const angle = computed(() => share.value * 360)

let timer: ReturnType<typeof setInterval> | undefined
let last = 0
let ready = false

function tick() {
  const now = performance.now()
  elapsed.value = Math.min(total.value, elapsed.value + (now - last) / 1000 * props.speed)
  last = now
  if (elapsed.value >= total.value) finish()
}

function finish() {
  done.value = true
  running.value = false
  force.value?.trigger(centre(), { preset: 'lift', intensity: 1.6 })
  force.value?.trigger(centre(), { preset: 'pulse', intensity: 1.6 })
  emit('complete')
}

function centre() {
  const r = dial.value?.getBoundingClientRect()
  return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

function toggle() {
  if (done.value) return reset()
  running.value = !running.value
}

function reset() {
  running.value = false
  done.value = false
  elapsed.value = 0
  emit('reset')
}

watch(running, (on) => {
  clearInterval(timer)
  if (!ready) return
  if (on) {
    if (done.value) {
      done.value = false
      elapsed.value = 0
    }
    last = performance.now()
    timer = setInterval(tick, 200)
    // The first start draws everything in; going on is only a nudge
    if (elapsed.value === 0) force.value?.trigger(centre(), { preset: 'focus', intensity: 1.4 })
    else force.value?.trigger(undefined, { preset: 'pulse', intensity: 0.7 })
    emit('start')
  }
  else if (!done.value && elapsed.value) emit('pause', left.value)
})

onMounted(() => {
  ready = true
  if (!running.value) return
  last = performance.now()
  timer = setInterval(tick, 200)
})
onBeforeUnmount(() => clearInterval(timer))

function set(value: number) {
  minutes.value = Math.max(props.min, Math.min(props.max, Math.round(value / props.step) * props.step))
}

let turning = false
function turn(e: PointerEvent) {
  const c = centre()
  if (!c) return
  const a = (Math.atan2(e.clientX - c.x, c.y - e.clientY) / (Math.PI * 2) + 1) % 1
  let value = a * props.max
  // Don't jump from full to empty when passing the top
  if (turning && Math.abs(value - minutes.value) > props.max / 2) value = value < props.max / 2 ? props.max : props.min
  set(value)
}

function onDown(e: PointerEvent) {
  const c = centre()
  if (!idle.value || e.button !== 0 || !c || !dial.value) return
  // Only the ring turns
  if (Math.hypot(e.clientX - c.x, e.clientY - c.y) < dial.value.offsetWidth * (RING - 26) / SIZE) return
  e.preventDefault()
  dial.value.setPointerCapture(e.pointerId)
  dial.value.querySelector<HTMLElement>('[role=slider]')?.focus({ preventScroll: true })
  turn(e)
  turning = true
}

function onKey(e: KeyboardEvent) {
  const by: Record<string, number> = { ArrowUp: props.step, ArrowRight: props.step, ArrowDown: -props.step, ArrowLeft: -props.step, PageUp: props.step * 3, PageDown: -props.step * 3 }
  if (e.key === 'Home') set(props.min)
  else if (e.key === 'End') set(props.max)
  else if (by[e.key]) set(minutes.value + by[e.key]!)
  else return
  e.preventDefault()
}

defineExpose({ reset })
</script>

<template>
  <PsychicForce ref="force" :aura="aura" :color="color" target="[data-dial]">
    <div
      ref="dial"
      data-dial
      role="group"
      :aria-label="label"
      class="fd relative size-52 rounded-full min-[641px]:size-64"
      :class="{ 'fd-idle': idle }"
      :style="{ '--fd-color': color }"
      @pointerdown="onDown"
      @pointermove="turning && turn($event)"
      @pointerup="turning = false"
      @pointercancel="turning = false"
    >
      <svg :viewBox="`${-SIZE / 2} ${-SIZE / 2} ${SIZE} ${SIZE}`" class="absolute inset-0 size-full" aria-hidden="true">
        <circle :r="RING - 5" class="fd-ring" />
        <line
          v-for="t in ticks"
          :key="t.i"
          :y1="-RING"
          :y2="-RING + (t.long ? 11 : 7)"
          :transform="`rotate(${t.turn})`"
          class="fd-tick"
          :class="{ 'fd-lit': t.i < lit }"
        />
      </svg>

      <div
        v-show="idle"
        role="slider"
        tabindex="0"
        aria-label="Session length"
        :aria-valuemin="min"
        :aria-valuemax="max"
        :aria-valuenow="minutes"
        :aria-valuetext="`${minutes} minutes`"
        class="pointer-events-none absolute inset-0 outline-none"
        :style="{ transform: `rotate(${angle}deg)` }"
        @keydown="onKey"
      >
        <span class="fd-knob pointer-events-auto absolute left-1/2" :style="{ top: `${(0.5 - REACH) * 100}%` }" />
      </div>

      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-1">
        <span class="text-xs text-muted">{{ line }}</span>
        <span role="timer" class="fd-time mt-1 text-[42px]/12 min-[641px]:text-[52px]/14 font-medium tracking-[-0.04em] text-highlighted tabular-nums">{{ clock }}</span>
        <span class="pointer-events-auto mt-2 flex min-[641px]:mt-3 items-center gap-1.5">
          <UButton
            :icon="done ? 'i-lucide-rotate-ccw' : running ? 'i-lucide-pause' : 'i-lucide-play'"
            :aria-label="done ? 'New session' : running ? 'Pause' : 'Start'"
            color="neutral"
            size="lg"
            class="rounded-full"
            @click="toggle"
          />
          <UButton
            v-if="!running && !done && elapsed"
            icon="i-lucide-rotate-ccw"
            aria-label="Reset"
            color="neutral"
            variant="soft"
            size="lg"
            class="rounded-full"
            @click="reset"
          />
        </span>
      </div>
      <span class="sr-only" aria-live="polite">{{ done ? `Time is up. ${doneLabel}` : '' }}</span>
    </div>
  </PsychicForce>
</template>

<style>
.fd {
  background: radial-gradient(circle at 50% 20%, var(--ui-bg), color-mix(in oklab, var(--ui-bg-elevated) 70%, var(--ui-bg)));
  box-shadow: 0 0 0 1px var(--ui-border), inset 0 1px 0 rgb(255 255 255 / 0.6), 0 18px 36px -20px rgb(0 0 0 / 0.25);
}

.dark .fd {
  background: radial-gradient(circle at 50% 10%, var(--ui-bg-elevated), color-mix(in oklab, var(--ui-bg) 85%, transparent) 75%);
  box-shadow: 0 0 0 1px var(--ui-border), inset 0 1px 0 rgb(255 255 255 / 0.06), 0 18px 36px -20px rgb(0 0 0 / 0.6);
}

.fd-ring {
  fill: none;
  stroke: transparent;
  stroke-width: 36;
}

/* Only the ring takes the finger; the middle still scrolls the page */
.fd-idle .fd-ring {
  cursor: pointer;
  pointer-events: stroke;
  touch-action: none;
}

.fd-tick {
  stroke: var(--ui-border-accented);
  stroke-width: 2;
  stroke-linecap: round;
  transition: stroke 0.3s;
}

.fd-lit {
  stroke: var(--fd-color);
}

.fd-knob {
  width: 20px;
  height: 20px;
  margin: -10px;
  border-radius: 50%;
  cursor: grab;
  touch-action: none;
  background: #fff;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.08), 0 0 0 5px color-mix(in oklab, var(--fd-color) 22%, transparent), 0 2px 6px rgb(0 0 0 / 0.25);
  transition: box-shadow 0.2s;
}

:focus-visible > .fd-knob {
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.08), 0 0 0 4px var(--fd-color);
}

@media (prefers-reduced-motion: reduce) {
  .fd-tick,
  .fd-knob {
    transition: none;
  }
}
</style>

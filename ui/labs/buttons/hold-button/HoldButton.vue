<script lang="ts">
type ButtonColor = 'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'error' | 'neutral'

/** CSS colour behind a Nuxt UI colour name */
function cssColor(color: ButtonColor) {
  return color === 'neutral' ? 'var(--ui-text-highlighted)' : `var(--ui-${color})`
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, useTemplateRef } from 'vue'
import { SPARKS_ENGINES, useElectric, type SparksEngine } from '../../effects/electric-sparks/useElectric'

const props = withDefaults(defineProps<{
  label?: string
  /** Label once confirmed */
  confirmedLabel?: string
  /** Read to assistive tech as the button's description */
  description?: string
  /** Announced on completion */
  confirmedText?: string
  icon?: string
  confirmedIcon?: string
  /**
   * - `line`: a calm outline grows round the button while held, then a big discharge
   * - `storm`: a face fill with arcs and sparks that build up the whole way, and a fizzle on an early release
   */
  charge?: 'line' | 'storm'
  /** Hold time in ms */
  duration?: number
  /** Back to idle this many ms after confirming; 0 keeps the confirmed state until reset() */
  resetAfter?: number
  color?: ButtonColor
  variant?: 'solid' | 'outline' | 'soft' | 'subtle' | 'ghost'
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  /** Any CSS colour for the charge and sparks; defaults to the button's colour */
  sparkColor?: string
  /** Room in px around the button for sparks; defaults to each engine's own */
  spread?: number
  /** Electric engine; `random` picks another one for every hold */
  engine?: SparksEngine | 'random'
  block?: boolean
  disabled?: boolean
}>(), {
  label: 'Confirm',
  confirmedLabel: 'Confirmed',
  description: 'Hold to confirm',
  confirmedText: 'Confirmed',
  icon: 'i-lucide-zap',
  confirmedIcon: 'i-lucide-check',
  charge: 'line',
  duration: 1400,
  resetAfter: 2000,
  color: 'primary',
  variant: 'outline',
  size: 'md',
  sparkColor: undefined,
  spread: undefined,
  engine: 'random',
  block: false,
  disabled: false,
})

const emit = defineEmits<{
  /** A hold began */
  start: []
  /** Let go before the end; `level` is how far it got, 0–1 */
  cancel: [level: number]
  confirm: []
}>()

defineSlots<{
  default?: (props: { level: number, done: boolean }) => unknown
}>()

const descId = useId()
const spark = computed(() => props.sparkColor ?? cssColor(props.color))

const root = useTemplateRef<HTMLElement>('root')
const buttonEl = () => root.value?.querySelector('button') ?? null
const { trigger, setCharge, setProgress, next, canvasRef, room } = useElectric(
  buttonEl,
  computed(() => ({ color: spark.value })),
  computed(() => ({ engine: props.engine, spread: props.spread })),
)

type Phase = 'idle' | 'charging' | 'draining' | 'done'
const phase = ref<Phase>('idle')
const level = ref(0)
const announcement = ref('')
const done = computed(() => phase.value === 'done')

const storm = computed(() => props.charge === 'storm')
/** Seconds to drain a full charge */
const drain = computed(() => storm.value ? 0.35 : 0.25)

/** Feeds the level to the effect of the current mode */
function show(value: number) {
  if (storm.value) setCharge(value)
  else setProgress(value)
}
let raf = 0
let last = 0
let resetTimer: ReturnType<typeof setTimeout> | undefined
// Draining after a confirmation stays calm
let quiet = false

function loop(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  if (phase.value === 'charging') {
    level.value = Math.min(1, level.value + dt / (props.duration / 1000))
    if (level.value >= 1) return complete()
    // Storm effects lag the fill a little, so the end is the loudest part
    show(storm.value ? level.value ** 1.15 : level.value)
  }
  else if (phase.value === 'draining') {
    level.value = Math.max(0, level.value - dt / drain.value)
    show(!storm.value ? level.value : quiet ? 0 : level.value * 0.4)
    if (level.value <= 0) {
      phase.value = 'idle'
      show(0)
      raf = 0
      return
    }
  }
  else {
    raf = 0
    return
  }
  raf = requestAnimationFrame(loop)
}

function run() {
  if (raf) return
  last = performance.now()
  raf = requestAnimationFrame(loop)
}

function start() {
  if (props.disabled || phase.value === 'done' || phase.value === 'charging') return
  // One engine for the whole hold, its release and its discharge
  next()
  phase.value = 'charging'
  announcement.value = ''
  if (!storm.value) trigger(undefined, { preset: 'trace', intensity: 0.5 })
  emit('start')
  run()
}

function release() {
  if (phase.value !== 'charging') return
  emit('cancel', level.value)
  phase.value = 'draining'
  quiet = false
  if (storm.value && level.value > 0.12) trigger(undefined, { preset: 'fizzle', intensity: 0.4 + level.value })
  run()
}

function complete() {
  level.value = 1
  phase.value = 'done'
  raf = 0
  show(0)
  // Measure the button once its confirmed label is in
  void nextTick(() => {
    trigger(undefined, { preset: 'trace', intensity: 1.8 })
    trigger(undefined, { preset: 'burst', intensity: 2 })
  })
  announcement.value = props.confirmedText
  emit('confirm')
  if (props.resetAfter > 0) resetTimer = setTimeout(drainAfterDone, props.resetAfter)
}

function drainAfterDone() {
  if (phase.value !== 'done') return
  phase.value = 'draining'
  quiet = true
  announcement.value = ''
  run()
}

function reset() {
  clearTimeout(resetTimer)
  if (raf) cancelAnimationFrame(raf)
  raf = 0
  phase.value = 'idle'
  level.value = 0
  announcement.value = ''
  show(0)
}

function onPointerDown(e: PointerEvent) {
  if (e.button !== 0) return
  const btn = buttonEl()
  if (!btn || !btn.contains(e.target as Node)) return
  btn.setPointerCapture(e.pointerId)
  start()
}

const HOLD_KEYS = [' ', 'Enter']
function onKeyDown(e: KeyboardEvent) {
  if (!HOLD_KEYS.includes(e.key)) return
  // The button's own click on Space/Enter would skip the hold
  e.preventDefault()
  if (!e.repeat) start()
}

function onKeyUp(e: KeyboardEvent) {
  if (!HOLD_KEYS.includes(e.key)) return
  e.preventDefault()
  release()
}

onBeforeUnmount(() => {
  clearTimeout(resetTimer)
  if (raf) cancelAnimationFrame(raf)
})

defineExpose({ reset })
</script>

<template>
  <span
    ref="root"
    class="relative inline-flex"
    :class="{ 'w-full': block }"
    @pointerdown="onPointerDown"
    @pointerup="release"
    @pointercancel="release"
    @lostpointercapture="release"
    @keydown="onKeyDown"
    @keyup="onKeyUp"
    @focusout="release"
    @contextmenu.prevent
  >
    <UButton
      :icon="done ? confirmedIcon : icon"
      :color="color"
      :variant="done ? 'solid' : variant"
      :size="size"
      :block="block"
      :disabled="disabled"
      :aria-describedby="descId"
      class="hb relative isolate touch-none overflow-hidden select-none"
      :class="{ 'hb-held': phase === 'charging', 'hb-tremble': storm && phase === 'charging' && level > 0.7 }"
      :style="{ '--hb-color': spark }"
    >
      <span
        v-if="storm"
        class="hb-fill pointer-events-none absolute inset-0 -z-10"
        aria-hidden="true"
        :style="{ clipPath: `inset(0 ${(1 - level) * 100}% 0 0)` }"
      />
      <span
        v-if="storm && level > 0 && level < 1"
        class="hb-edge pointer-events-none absolute inset-y-0 -z-10 w-0.5"
        aria-hidden="true"
        :style="{ left: `calc(${level * 100}% - 1px)` }"
      />
      <slot :level="level" :done="done">
        {{ done ? confirmedLabel : label }}
      </slot>
    </UButton>
    <span :id="descId" class="sr-only">{{ description }}</span>
    <span class="sr-only" aria-live="polite">{{ announcement }}</span>
    <canvas
      v-for="name in SPARKS_ENGINES"
      :key="name"
      :ref="canvasRef(name)"
      :data-engine="name"
      width="0"
      height="0"
      aria-hidden="true"
      class="pointer-events-none absolute z-10"
      :style="room(name)"
    />
  </span>
</template>

<style>
.hb {
  -webkit-touch-callout: none;
  transition: scale 0.25s cubic-bezier(0.3, 1.6, 0.5, 1);
}

.hb-held {
  scale: 0.97;
  transition-duration: 0.12s;
}

.hb-fill {
  background: color-mix(in oklab, var(--hb-color) 28%, transparent);
}

.hb-edge {
  background: var(--hb-color);
  box-shadow: 0 0 8px var(--hb-color);
}

.hb-tremble {
  animation: hb-tremble 0.09s steps(2) infinite;
}

@keyframes hb-tremble {
  0% { translate: -0.7px 0.3px; }
  50% { translate: 0.6px -0.4px; }
  100% { translate: 0.3px 0.5px; }
}

@media (prefers-reduced-motion: reduce) {
  .hb,
  .hb-held {
    transition: none;
    scale: none;
  }

  .hb-tremble {
    animation: none;
  }
}
</style>

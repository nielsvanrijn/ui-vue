<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import SandDust from '../../effects/sand-dust/SandDust.vue'
import { BULB, GLASS, GLINT, levelOf, sandBody } from './glass'

const props = withDefaults(defineProps<{
  /** Length in seconds */
  duration?: number
  label?: string
  doneLabel?: string
  /** Any CSS colour for the sand */
  color?: string
  /** Seconds that pass per real second, to preview a timer */
  speed?: number
}>(), {
  duration: 180,
  label: 'Timer',
  doneLabel: 'Time is up',
  color: '#d6b47a',
  speed: 1,
})

const running = defineModel<boolean>('running', { default: false })

const emit = defineEmits<{
  start: []
  pause: [remaining: number]
  complete: []
  reset: []
}>()

/** Px from the neck to where the stream is handed over to the effect, which lets sand fall 74 px */
const MOUTH = 12
const TURN = 1100

const digits = useTemplateRef<InstanceType<typeof SandDust>>('digits')
const uid = useId()
const elapsed = ref(0)
const done = ref(false)
/** Turn of the glass in radians while it is flipped over */
const angle = ref(0)
const turning = ref(false)
/** Share of the sand still in the upper bulb */
const upper = ref(1)
const grit = ref('')

const left = computed(() => Math.max(0, props.duration - elapsed.value))
const clock = computed(() => {
  const s = Math.ceil(left.value - 0.001)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
})
const fresh = computed(() => !done.value && elapsed.value === 0)

const flowing = computed(() => running.value && !turning.value && upper.value > 0)
/** Heaps and funnels form as the sand runs and lie flat while the glass turns */
const upright = computed(() => Math.max(0, Math.cos(angle.value * 2)) * (turning.value ? Math.abs(Math.cos(angle.value)) : 1))

const top = computed(() => levelOf('top', upper.value, angle.value))
const bottom = computed(() => levelOf('bottom', 1 - upper.value, angle.value))
const ground = computed(() => Math.min(BULB, bottom.value))
const funnel = computed(() => 13 * Math.min(1, (1 - upper.value) * 9) * Math.min(1, upper.value * 5) * upright.value)
const heap = computed(() => Math.min(17, (ground.value - MOUTH) * 0.3) * Math.min(1, (1 - upper.value) * 7) * upright.value)

const upperSand = computed(() => sandBody(top.value, -funnel.value))
const lowerSand = computed(() => sandBody(bottom.value + 2, heap.value))
/** The level sand in front of the heap, which hides the foot of the effect's pile */
const bed = computed(() => sandBody(bottom.value + 2, 0))
const back = computed(() => `rotate(${-angle.value * 180 / Math.PI})`)

let raf = 0
let last = 0

function frame(now: number) {
  const dt = (now - last) / 1000
  last = now
  elapsed.value = Math.min(props.duration, elapsed.value + dt * props.speed)
  upper.value = 1 - elapsed.value / props.duration
  if (elapsed.value >= props.duration) return finish()
  raf = requestAnimationFrame(frame)
}

function run() {
  cancelAnimationFrame(raf)
  last = performance.now()
  raf = requestAnimationFrame(frame)
}

function finish() {
  done.value = true
  running.value = false
  // The grains are taken from the DOM, which has to show the last time first
  nextTick(() => digits.value?.trigger(undefined, { preset: 'dissolve' }))
  emit('complete')
}

/** Turns the glass over; all the sand is back in the upper bulb by the time it stands */
function turn(then?: () => void) {
  cancelAnimationFrame(raf)
  const away = done.value
  done.value = false
  elapsed.value = 0
  if (away) nextTick(() => digits.value?.trigger(undefined, { preset: 'restore' }))
  const from = upper.value
  const settle = () => {
    angle.value = 0
    upper.value = 1
    turning.value = false
    then?.()
  }
  if (from === 1 || matchMedia('(prefers-reduced-motion: reduce)').matches) return settle()
  turning.value = true
  const start = performance.now()
  const step = (now: number) => {
    const t = Math.min(1, Math.max(0, now - start) / TURN)
    const eased = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2
    angle.value = Math.PI * eased
    // What was still on top runs over to the other bulb on the way round
    upper.value = from * (1 - eased)
    if (t < 1) raf = requestAnimationFrame(step)
    else settle()
  }
  raf = requestAnimationFrame(step)
}

function toggle() {
  if (turning.value) return
  running.value = !running.value
}

/** Turning a glass that has run starts it again, like a real one */
function flip() {
  if (turning.value) return
  if (fresh.value || done.value) return toggle()
  turn(() => {
    if (running.value) run()
    else running.value = true
  })
}

function reset() {
  if (turning.value) return
  running.value = false
  emit('reset')
  turn()
}

let ready = false
watch(running, (on) => {
  if (!ready) return
  if (on) {
    emit('start')
    if (done.value) turn(() => running.value && run())
    else if (!turning.value) run()
  }
  else if (!turning.value) {
    cancelAnimationFrame(raf)
    if (!done.value && elapsed.value) emit('pause', left.value)
  }
})

watch(() => props.duration, () => {
  running.value = false
  turn()
})

/** A tile of light and dark grains, laid over the sand's colour */
function makeGrit() {
  const size = 128
  const cv = document.createElement('canvas')
  cv.width = cv.height = size
  const ctx = cv.getContext('2d')
  if (!ctx) return
  const img = ctx.createImageData(size, size)
  for (let i = 0; i < size * size; i++) {
    const v = Math.random()
    const light = v > 0.72
    img.data.set(light ? [255, 244, 220, (v > 0.985 ? 0.6 : (v - 0.72) * 0.9) * 255] : [50, 30, 5, (0.72 - v) * 0.62 * 255], i * 4)
  }
  ctx.putImageData(img, 0, 0)
  grit.value = cv.toDataURL()
}

onMounted(() => {
  ready = true
  makeGrit()
  if (running.value) run()
})
onBeforeUnmount(() => cancelAnimationFrame(raf))

defineExpose({ reset })
</script>

<template>
  <section class="shb flex flex-col items-center gap-9 min-[641px]:flex-row min-[641px]:gap-14" :style="{ '--shb-sand': color }" :aria-label="label">
    <button
      type="button"
      class="shb-glass relative h-58 w-36 shrink-0 rounded-3xl outline-none"
      :aria-label="fresh ? 'Start' : 'Turn the hourglass over'"
      @click="flip"
    >
      <span class="absolute inset-0" :style="{ transform: `rotate(${angle}rad)` }">
        <svg class="absolute inset-0 size-full overflow-visible" viewBox="-72 -116 144 232" fill="none" aria-hidden="true">
          <defs>
            <clipPath :id="`${uid}-glass`"><path :d="GLASS" /></clipPath>
            <clipPath :id="`${uid}-top`"><rect x="-72" y="-116" width="144" height="116" /></clipPath>
            <clipPath :id="`${uid}-bottom`"><rect x="-72" y="0" width="144" height="116" /></clipPath>
            <pattern :id="`${uid}-grit`" width="64" height="64" patternUnits="userSpaceOnUse">
              <image v-if="grit" :href="grit" width="64" height="64" class="shb-grit" />
            </pattern>
            <linearGradient :id="`${uid}-shade`" x1="0" x2="1">
              <stop stop-color="#fff" stop-opacity="0.16" />
              <stop offset="0.45" stop-color="#fff" stop-opacity="0" />
              <stop offset="1" stop-color="#1c0f00" stop-opacity="0.3" />
            </linearGradient>
          </defs>
          <path :d="GLASS" class="shb-body" />
          <g :clip-path="`url(#${uid}-glass)`">
            <g :clip-path="`url(#${uid}-top)`">
              <g :transform="back">
                <path :d="upperSand" class="shb-sand" />
                <path :d="upperSand" :fill="`url(#${uid}-grit)`" />
              </g>
            </g>
            <g :clip-path="`url(#${uid}-bottom)`">
              <g :transform="back">
                <path :d="lowerSand" class="shb-sand" />
                <path :d="lowerSand" :fill="`url(#${uid}-grit)`" />
              </g>
            </g>
            <g v-if="flowing">
              <rect x="-1.2" y="-4" width="2.4" :height="MOUTH + 5" class="shb-sand" />
              <rect x="-1.2" y="-4" width="2.4" :height="MOUTH + 5" :fill="`url(#${uid}-grit)`" />
            </g>
          </g>
        </svg>

        <!-- The effect lands its sand 12 px above the nearest clipping edge, so this box lifts the ground as the bulb fills -->
        <span class="absolute inset-0 transition-opacity duration-150" :class="turning && 'opacity-0'" :style="{ clipPath: `path('${GLASS}')`, transform: 'translate(72px, 116px)' }">
          <span class="absolute -left-25 w-50 overflow-clip" :style="{ top: '0px', height: `${Math.max(MOUTH + 16, ground + 17)}px` }">
            <SandDust :pour="flowing ? 0.3 : 0" :spread="98" :color="color" class="absolute! left-24" :style="{ top: `${MOUTH - 2}px` }">
              <span class="block h-0.5 w-2" />
            </SandDust>
          </span>
        </span>

        <svg class="absolute inset-0 size-full overflow-visible" viewBox="-72 -116 144 232" fill="none" aria-hidden="true">
          <g :clip-path="`url(#${uid}-glass)`">
            <g :clip-path="`url(#${uid}-bottom)`">
              <g :transform="back">
                <path :d="bed" class="shb-sand" />
                <path :d="bed" :fill="`url(#${uid}-grit)`" />
              </g>
            </g>
          </g>
          <path :d="GLASS" :fill="`url(#${uid}-shade)`" class="shb-gloss" />
          <path :d="GLASS" class="shb-rim" />
          <path :d="GLINT" class="shb-glint" />
          <rect v-for="y in [-108, 94]" :key="y" x="-56" :y="y" width="112" height="14" rx="5" class="shb-cap" />
        </svg>
      </span>
    </button>

    <div class="flex w-56 flex-col items-center min-[641px]:items-start">
      <span class="text-sm text-muted">{{ label }}</span>
      <div class="relative mt-1">
        <SandDust ref="digits" :spread="110" :color="color">
          <span role="timer" class="block text-[84px]/22 font-medium tracking-[-0.05em] text-highlighted tabular-nums">{{ clock }}</span>
        </SandDust>
        <Transition name="shb-done">
          <span v-if="done" class="absolute inset-0 flex items-center justify-center text-3xl font-medium tracking-[-0.02em] whitespace-nowrap text-highlighted min-[641px]:justify-start">{{ doneLabel }}</span>
        </Transition>
      </div>
      <div class="mt-5 flex items-center gap-2">
        <UButton
          class="min-w-26 justify-center rounded-full"
          size="lg"
          color="neutral"
          :icon="done ? 'i-lucide-rotate-ccw' : running ? 'i-lucide-pause' : 'i-lucide-play'"
          :label="done ? 'Again' : running ? 'Pause' : fresh ? 'Start' : 'Resume'"
          @click="toggle"
        />
        <UButton
          class="rounded-full transition-opacity"
          :class="(fresh || done) && 'invisible opacity-0'"
          size="lg"
          color="neutral"
          variant="ghost"
          icon="i-lucide-rotate-ccw"
          aria-label="Reset"
          @click="reset"
        />
      </div>
    </div>
    <p class="sr-only" role="status">
      {{ done ? doneLabel : '' }}
    </p>
  </section>
</template>

<style>
.shb {
  --shb-fill: oklch(from var(--shb-sand) calc(l * 0.88) calc(c * 1.2) calc(h - 5));
}

.dark .shb {
  --shb-fill: var(--shb-sand);
}

.shb-glass:focus-visible {
  outline: 2px solid var(--shb-fill);
  outline-offset: 4px;
}

.shb-sand {
  fill: var(--shb-fill);
}

.shb-grit {
  image-rendering: pixelated;
}

.shb-body {
  fill: color-mix(in oklab, var(--ui-bg), transparent 45%);
}

.dark .shb-body {
  fill: rgb(255 255 255 / 0.035);
}

.shb-gloss {
  opacity: 0.55;
}

.shb-rim {
  stroke: var(--ui-border-accented);
  stroke-width: 1.5;
}

.shb-glint {
  stroke: rgb(255 255 255 / 0.85);
  stroke-width: 2.5;
  stroke-linecap: round;
}

.dark .shb-glint {
  stroke: rgb(255 255 255 / 0.22);
}

.shb-cap {
  fill: var(--ui-bg-inverted);
}

.dark .shb-cap {
  fill: color-mix(in oklab, var(--ui-bg-accented), var(--ui-bg-inverted) 14%);
}

.shb-done-enter-active {
  transition: opacity 0.6s 1.1s, translate 0.6s 1.1s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.shb-done-leave-active {
  transition: opacity 0.2s;
}

.shb-done-enter-from {
  opacity: 0;
  translate: 0 8px;
}

.shb-done-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .shb-done-enter-active {
    transition: opacity 0.3s 0.3s;
  }

  .shb-done-enter-from {
    translate: none;
  }
}
</style>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import Nebula from '../../effects/nebula/Nebula.vue'

const props = withDefaults(defineProps<{
  /** Name of the setting, shown on the card and read as the switch's name */
  label?: string
  dayLabel?: string
  nightLabel?: string
  /** Clock at noon and at night, as hours; the time runs along with the sky */
  hours?: [number, number]
  /** Hide the clock */
  hideClock?: boolean
  /** Any CSS colour for the gas; defaults to violet, rose, teal and gold */
  color?: string
  /** Brightness of the gas, 0–2 */
  intensity?: number
  /** How much nebula keeps drifting round the moon at night, 0–1 */
  drift?: number
  disabled?: boolean
}>(), {
  label: 'Appearance',
  dayLabel: 'Light',
  nightLabel: 'Dark',
  hours: () => [13, 23.5],
  hideClock: false,
  color: undefined,
  intensity: 1.2,
  drift: 0.7,
  disabled: false,
})

const on = defineModel<boolean>({ default: false })

const emit = defineEmits<{ change: [on: boolean] }>()

defineSlots<{
  /** Bottom left, on the hills */
  default?: (props: { on: boolean, progress: number }) => unknown
}>()

const root = useTemplateRef<HTMLElement>('root')
const nebula = useTemplateRef<InstanceType<typeof Nebula>>('nebula')

/** Where the sky is: 0 noon, 1 night */
const sky = ref(on.value ? 1 : 0)
const dragging = ref(false)
let raf = 0

const clamp = (v: number) => Math.min(1, Math.max(0, v))

function travel(to: number) {
  cancelAnimationFrame(raf)
  const from = sky.value
  const night = to === 1
  let lit = false
  const ignite = () => {
    if (lit) return
    lit = true
    // The galaxy keeps the centre it starts with, so let the moon reach its place in the DOM first
    void nextTick(() => {
      if (on.value) nebula.value?.trigger(undefined, { preset: 'galaxy' })
    })
  }
  if (!night && from > 0.6) nebula.value?.trigger(undefined, { preset: 'collapse' })
  if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    sky.value = to
    if (night) raf = requestAnimationFrame(ignite)
    return
  }
  // Dawn takes as long as the collapse, so the sun arrives with its flash
  const duration = (night ? 950 : 1500) * (0.4 + 0.6 * Math.abs(to - from))
  const start = performance.now()
  const step = (now: number) => {
    const t = clamp((now - start) / duration)
    const eased = night ? 1 - (1 - t) ** 3 : t * t * (3 - 2 * t)
    sky.value = from + (to - from) * eased
    if (night && sky.value > 0.995) ignite()
    if (t < 1) raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
}

watch(on, v => travel(v ? 1 : 0))

function set(v: boolean) {
  if (v === on.value) return travel(v ? 1 : 0)
  on.value = v
  emit('change', v)
}

let press: { id: number, x: number, sky: number } | undefined
let dragged = false

function onDown(e: PointerEvent) {
  if (props.disabled || e.button !== 0) return
  dragged = false
  press = { id: e.pointerId, x: e.clientX, sky: sky.value }
}

function onMove(e: PointerEvent) {
  if (!press || e.pointerId !== press.id) return
  const dx = e.clientX - press.x
  if (!dragging.value) {
    if (Math.abs(dx) < 6) return
    dragging.value = dragged = true
    cancelAnimationFrame(raf)
    root.value?.setPointerCapture(e.pointerId)
  }
  sky.value = clamp(press.sky + dx / ((root.value?.offsetWidth ?? 320) * 0.7))
}

function onUp() {
  press = undefined
  if (!dragging.value) return
  dragging.value = false
  // A short drag past a third is enough to commit
  set(on.value ? sky.value > 0.65 : sky.value > 0.35)
}

function onClick() {
  // The click that ends a drag
  if (dragged) dragged = false
  else if (!props.disabled) set(!on.value)
}

onBeforeUnmount(() => cancelAnimationFrame(raf))

// In steps, so scrubbing doesn't restart the drift every frame
const haze = computed(() => Math.round(clamp((sky.value - 0.4) / 0.55) * 8) / 8 * props.drift)
const clock = computed(() => {
  const [day, night] = props.hours
  const minutes = Math.round((day + (night - day) * sky.value) * 60 / 5) * 5
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
})
</script>

<template>
  <button
    ref="root"
    type="button"
    role="switch"
    :aria-checked="on"
    :aria-label="label"
    :disabled="disabled"
    class="nsb relative isolate block h-72 w-full max-w-104 cursor-grab touch-pan-y overflow-hidden rounded-3xl text-left outline-offset-4 outline-(--ui-text-highlighted) select-none focus-visible:outline-2 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-60"
    :style="{ '--nsb-p': sky, '--nsb-dusk': Math.sin(Math.PI * sky) }"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onUp"
    @click="onClick"
  >
    <span class="nsb-day absolute inset-0" aria-hidden="true" />
    <span class="nsb-night absolute inset-0" aria-hidden="true" />
    <span class="nsb-stars absolute inset-0" aria-hidden="true" />
    <span class="nsb-dusk absolute inset-0" aria-hidden="true" />

    <!-- The scene has its own sky, so the gas always glows as on a dark page -->
    <span class="dark absolute inset-0" aria-hidden="true">
      <Nebula ref="nebula" class="size-full" target=".nsb-moon" :spread="0" :drift="haze" :color="color" :intensity="intensity" :disabled="disabled">
        <span class="nsb-wheel">
          <span class="nsb-orbit nsb-orbit-sun"><span class="nsb-sun" /></span>
          <span class="nsb-orbit nsb-orbit-moon"><span class="nsb-moon" /></span>
        </span>
      </Nebula>
    </span>

    <svg class="nsb-hills absolute inset-x-0 bottom-0 z-20 h-28 w-full" viewBox="0 0 416 112" preserveAspectRatio="none" aria-hidden="true">
      <path class="nsb-hill-far" d="M0 44C44 20 84 14 128 32s78 26 124 8 98-34 164-8v80H0Z" />
      <path class="nsb-hill-mid" d="M0 62c52-20 102-14 150 2s104 14 150-6 80-16 116-6v60H0Z" />
      <path class="nsb-hill-near" d="M0 78c70-14 128-8 198 2s146 4 218-10v42H0Z" />
    </svg>

    <span class="absolute inset-x-6 bottom-5 z-30 flex items-end justify-between gap-4 text-white">
      <slot :on="on" :progress="sky">
        <span class="flex flex-col">
          <span class="text-xs text-white/75">{{ label }}</span>
          <span class="text-base font-semibold">{{ sky > 0.5 ? nightLabel : dayLabel }}</span>
        </span>
      </slot>
      <span v-if="!hideClock" class="text-base font-medium tabular-nums" aria-hidden="true">{{ clock }}</span>
    </span>
    <span class="nsb-rim pointer-events-none absolute inset-0 z-30 rounded-3xl" aria-hidden="true" />
  </button>
</template>

<style>
.nsb-day {
  background: linear-gradient(180deg, #2f86d6 0%, #7cc0f0 48%, #d6eefb 78%);
}

.nsb-night {
  background:
    radial-gradient(90% 80% at 50% 42%, rgb(70 48 140 / 0.55), transparent 70%),
    linear-gradient(180deg, #05050f 0%, #100d2b 50%, #2a1f55 82%);
  opacity: var(--nsb-p);
}

.nsb-dusk {
  background: linear-gradient(180deg, rgb(70 40 130 / 0.35) 10%, rgb(236 104 120 / 0.75) 52%, #ffc27a 76%);
  opacity: calc(var(--nsb-dusk) * 0.9);
}

.nsb-stars {
  background:
    radial-gradient(circle at 8% 18%, #fff 0 0.8px, transparent 1.4px),
    radial-gradient(circle at 17% 44%, #ffd9a8 0 1px, transparent 1.7px),
    radial-gradient(circle at 24% 12%, #cfc4ff 0 0.7px, transparent 1.3px),
    radial-gradient(circle at 31% 30%, #fff 0 0.6px, transparent 1.2px),
    radial-gradient(circle at 12% 58%, #a9ecf5 0 0.8px, transparent 1.4px),
    radial-gradient(circle at 41% 9%, #fff 0 0.6px, transparent 1.2px),
    radial-gradient(circle at 62% 14%, #ffd9a8 0 0.7px, transparent 1.3px),
    radial-gradient(circle at 71% 34%, #fff 0 0.9px, transparent 1.5px),
    radial-gradient(circle at 79% 11%, #a9ecf5 0 0.7px, transparent 1.3px),
    radial-gradient(circle at 86% 47%, #fff 0 0.7px, transparent 1.3px),
    radial-gradient(circle at 93% 22%, #cfc4ff 0 1px, transparent 1.7px),
    radial-gradient(circle at 67% 56%, #fff 0 0.6px, transparent 1.2px);
  opacity: calc((var(--nsb-p) - 0.45) * 1.8);
}

/* The sun and moon ride one wheel whose hub lies below the hills */
.nsb-wheel {
  --nsb-r: 208px;
  position: absolute;
  top: calc(112px + var(--nsb-r));
  left: 50%;
  width: 0;
  height: 0;
  rotate: calc(var(--nsb-p) * 104deg);
}

.nsb-orbit {
  position: absolute;
  width: 0;
  height: 0;
}

.nsb-orbit-moon {
  rotate: -104deg;
}

.nsb-sun,
.nsb-moon {
  position: absolute;
  top: calc(var(--nsb-r) * -1 - 28px);
  left: -28px;
  width: 56px;
  height: 56px;
  border-radius: 999px;
}

.nsb-sun {
  background: radial-gradient(circle at 40% 34%, #fffbe6, #ffe28a 50%, #ffc04a);
  box-shadow: 0 0 24px rgb(255 236 170 / 0.9), 0 0 90px 18px rgb(255 226 140 / 0.5);
}

.nsb-moon {
  background:
    radial-gradient(circle at 62% 30%, rgb(120 112 160 / 0.5) 0 10%, transparent 11%),
    radial-gradient(circle at 34% 56%, rgb(120 112 160 / 0.42) 0 14%, transparent 15%),
    radial-gradient(circle at 64% 70%, rgb(120 112 160 / 0.36) 0 8%, transparent 9%),
    radial-gradient(circle at 36% 28%, #fff, #dcd6f2 55%, #a79fce);
  box-shadow: 0 0 26px rgb(196 180 255 / 0.5);
  /* Upright, so its measured box stays the size of the disc */
  rotate: calc((1 - var(--nsb-p)) * 104deg);
}

.nsb-hill-far { fill: color-mix(in oklab, #221b48 calc(var(--nsb-p) * 100%), #6fa7b8); }
.nsb-hill-mid { fill: color-mix(in oklab, #161232 calc(var(--nsb-p) * 100%), #3f7f86); }
.nsb-hill-near { fill: color-mix(in oklab, #0c0a1f calc(var(--nsb-p) * 100%), #1f5a5f); }

.nsb-rim {
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.12), inset 0 1px 0 rgb(255 255 255 / 0.18);
}
</style>

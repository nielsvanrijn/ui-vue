<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useTopographyOpus2, type TopographyBurst, type TopographyOrigin, type TopographyPreset } from './useTopographyOpus2'

const props = withDefaults(defineProps<{
  /** Fires `preset` whenever this value changes */
  triggerOn?: unknown
  /** Preset fired by `triggerOn` and by trigger() without one */
  preset?: TopographyPreset
  /** Any CSS colour; follows the text colour by default */
  color?: string
  /** Number of contour levels between the lowest and the highest ground */
  density?: number
  /** Speed of the drift; 0 keeps the map still until something touches it */
  speed?: number
  /** Width of the lines in px */
  lineWidth?: number
  /** The pointer lifts the terrain and a press sends a ripple through it */
  interactive?: boolean
  /** Strength of the pointer, ripples and peaks, 0–2 */
  intensity?: number
  /** A risen peak stays until release(), or until this turns false */
  hold?: boolean
  /** Selector for content in the slot that lines keep clear of, e.g. a heading */
  clear?: string
  /** Fixes the terrain; a random one by default */
  seed?: number
  /** Ignores triggers and the pointer; the map keeps drifting */
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  preset: 'rise',
  color: undefined,
  density: 12,
  speed: 1,
  lineWidth: 1.25,
  interactive: true,
  intensity: 1,
  hold: false,
  clear: undefined,
  seed: undefined,
  disabled: false,
})

const emit = defineEmits<{ start: [], end: [] }>()

const canvas = ref<HTMLCanvasElement | null>(null)

const { trigger: fire, release, point, active } = useTopographyOpus2(canvas, computed(() => ({
  color: props.color,
  density: props.density,
  speed: props.speed,
  lineWidth: props.lineWidth,
  intensity: props.intensity,
  hold: props.hold,
  clear: props.clear,
  seed: props.seed,
})))

const open = computed(() => props.interactive && !props.disabled)
const CONTROLS = 'a, button, input, select, textarea, label, [role="slider"], [role="switch"], [contenteditable]'

let press: (TopographyOrigin & { at: number }) | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
  // Controls on the map answer for themselves, through trigger()
  if (!open.value || (e.target as Element).closest(CONTROLS)) return
  fire(press, { preset: 'ripple' })
}
function onPointerMove(e: PointerEvent) {
  if (open.value) point({ x: e.clientX, y: e.clientY })
}

function trigger(origin?: TopographyOrigin, burst?: TopographyBurst) {
  if (props.disabled) return
  const recent = press && performance.now() - press.at < 800 ? press : undefined
  fire(origin ?? recent, { preset: props.preset, ...burst })
}

watch(open, on => on || point())
watch(() => props.hold, on => on || release())
watch(() => props.triggerOn, () => trigger())
watch(active, (on) => {
  if (on) emit('start')
  else emit('end')
})

defineExpose({ trigger, release })
</script>

<template>
  <div
    class="tpo2"
    @pointerdown.capture="onPointerDown"
    @pointermove="onPointerMove"
    @pointerleave="point()"
    @pointercancel="point()"
  >
    <canvas
      ref="canvas"
      width="0"
      height="0"
      aria-hidden="true"
      class="pointer-events-none absolute inset-0 -z-10 size-full max-w-none rounded-[inherit]"
    />
    <slot />
  </div>
</template>

<style>
/* In a layer below the utilities, so `absolute inset-0` on the component wins */
@layer components {
  .tpo2 { position: relative; isolation: isolate; }
}
</style>

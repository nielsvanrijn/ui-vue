<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useTopography, type TopographyBurst, type TopographyOrigin, type TopographyPreset } from './useTopography'

const props = withDefaults(defineProps<{
  /** Fires `preset` whenever this value changes */
  triggerOn?: unknown
  /** Preset fired by `triggerOn` and by trigger() without one */
  preset?: TopographyPreset
  /** Any CSS colour; follows the text colour by default */
  color?: string
  /** Number of contour levels between the lowest and the highest ground */
  density?: number
  /** Speed of the drift; 0 keeps the map still */
  speed?: number
  /** Width of the lines in px */
  lineWidth?: number
  /** A survey map: every fifth line heavier and labelled with its elevation, and a height for every pin */
  survey?: boolean
  /** Strength of the peaks and surges, 0–2 */
  intensity?: number
  /** A risen peak stays until release(), or until this turns false */
  hold?: boolean
  /** Selector for content in the slot that lines keep clear of, e.g. a heading */
  clear?: string
  /** Fixes the terrain; a random one by default */
  seed?: number
  /** Ignores triggers; the map keeps drifting */
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  preset: 'rise',
  color: undefined,
  density: 12,
  speed: 1,
  lineWidth: 1.25,
  survey: false,
  intensity: 1,
  hold: false,
  clear: undefined,
  seed: undefined,
  disabled: false,
})

const emit = defineEmits<{ start: [], end: [] }>()

const canvas = ref<HTMLCanvasElement | null>(null)

const { trigger: fire, release, active } = useTopography(canvas, computed(() => ({
  color: props.color,
  density: props.density,
  speed: props.speed,
  lineWidth: props.lineWidth,
  survey: props.survey,
  intensity: props.intensity,
  hold: props.hold,
  clear: props.clear,
  seed: props.seed,
})))

function trigger(origin?: TopographyOrigin, burst?: TopographyBurst) {
  if (props.disabled) return
  fire(origin, { preset: props.preset, ...burst })
}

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
    class="tpg"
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
  .tpg { position: relative; isolation: isolate; }
}
</style>

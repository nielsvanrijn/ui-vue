<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useWaterSplash, type WaterSplashBurst, type WaterSplashOrigin, type WaterSplashPreset } from './useWaterSplash'

const props = withDefaults(defineProps<{
  /** Fires the effect whenever this value changes, e.g. the value bound to the child's v-model */
  triggerOn?: unknown
  /** Preset for `triggerOn` and for `trigger()` without one */
  preset?: WaterSplashPreset
  /** Any CSS colour; defaults to the theme's info colour */
  color?: string
  /** Amount of water, 0–2 */
  intensity?: number
  /** Radius in px a ripple grows to; by default it follows the element's size */
  radius?: number
  /** Room in px around the element for drops to fly into */
  spread?: number
  /** Selector inside the slot whose outline carries the effect; defaults to the first element */
  target?: string
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  preset: 'splash',
  color: 'var(--ui-info)',
  intensity: 1,
  radius: undefined,
  spread: 64,
  target: undefined,
  disabled: false,
})

const emit = defineEmits<{ start: [], end: [] }>()

const root = useTemplateRef<HTMLElement>('root')
const canvas = ref<HTMLCanvasElement | null>(null)

function targetEl() {
  const el = root.value
  if (!el) return null
  const found = props.target ? el.querySelector<HTMLElement>(props.target) : null
  return found ?? (el.firstElementChild instanceof HTMLElement ? el.firstElementChild : el)
}

const { trigger: fire, active } = useWaterSplash(canvas, targetEl, computed(() => ({
  color: props.color,
  intensity: props.intensity,
  radius: props.radius,
})))

// Where the last press landed, so a v-model change splashes from under the pointer
let press: (WaterSplashOrigin & { at: number }) | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
}

function trigger(origin?: WaterSplashOrigin, burst?: WaterSplashBurst) {
  if (props.disabled) return
  const recent = press && performance.now() - press.at < 800 ? press : undefined
  fire(origin ?? recent, { preset: props.preset, ...burst })
}

watch(() => props.triggerOn, () => trigger())
watch(active, (on) => {
  if (on) emit('start')
  else emit('end')
})

defineExpose({ trigger })
</script>

<template>
  <span ref="root" class="relative inline-flex" @pointerdown.capture="onPointerDown">
    <slot />
    <canvas
      ref="canvas"
      width="0"
      height="0"
      aria-hidden="true"
      class="pointer-events-none absolute z-10"
      :style="{ inset: `-${spread}px`, width: `calc(100% + ${spread * 2}px)`, height: `calc(100% + ${spread * 2}px)` }"
    />
  </span>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import type { StarlightBurst, StarlightOrigin, StarlightPreset } from './starlight'
import { useStarlight } from './useStarlight'

const props = withDefaults(defineProps<{
  /** Fires `preset` whenever this value changes, e.g. the value bound to the child's v-model */
  triggerOn?: unknown
  /** Preset for `triggerOn` and for `trigger()` without one */
  preset?: StarlightPreset
  /** Any CSS colour; defaults to starlight gold with pale blue and lilac */
  color?: string
  /** Amount and brightness of the dust, 0–2 */
  intensity?: number
  /** Room in px around the element for the stars and their dust */
  spread?: number
  /** Selector inside the slot whose outline carries the effect; defaults to the first element */
  target?: string
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  preset: 'wish',
  color: undefined,
  intensity: 1,
  spread: 96,
  target: undefined,
  disabled: false,
})

const emit = defineEmits<{
  start: []
  end: []
  /** The star of a `wish` came down on the top edge of `target`, the element it was aimed at */
  land: [target: HTMLElement]
}>()

const root = useTemplateRef<HTMLElement>('root')
const canvas = ref<HTMLCanvasElement | null>(null)

function targetEl() {
  const el = root.value
  if (!el) return null
  const found = props.target ? el.querySelector<HTMLElement>(props.target) : null
  return found ?? (el.firstElementChild instanceof HTMLElement ? el.firstElementChild : el)
}

const { trigger: fire, sweep, active } = useStarlight(canvas, targetEl, computed(() => ({
  color: props.color,
  intensity: props.intensity,
  onLand: (el: HTMLElement) => emit('land', el),
})))

// Where the last press landed, so a v-model change starts under the pointer
let press: (StarlightOrigin & { at: number }) | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
}

function trigger(origin?: StarlightOrigin, burst?: StarlightBurst) {
  if (props.disabled) return
  const recent = press && performance.now() - press.at < 800 ? press : undefined
  fire(origin ?? recent, { preset: props.preset, ...burst })
}

/** Blows settled dust away now, e.g. when the element it lies on closes; without `target` everywhere */
function clear(target?: HTMLElement) {
  sweep(target)
}

watch(() => props.triggerOn, () => trigger())
watch(active, (on) => {
  if (on) emit('start')
  else emit('end')
})

defineExpose({ trigger, clear })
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

<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useSoapBubbles, type SoapBubblesBurst, type SoapBubblesOrigin, type SoapBubblesPreset } from './useSoapBubbles'

const props = withDefaults(defineProps<{
  /** Fires `preset` whenever this value changes */
  triggerOn?: unknown
  /** Preset fired by `triggerOn` and by trigger() without one */
  preset?: SoapBubblesPreset
  /** One CSS colour as a tint of the film; without one it keeps its own colours */
  color?: string
  /** Several tints, one per bubble; goes before `color` */
  colors?: string[]
  /** Strength of the film, 0–2 */
  intensity?: number
  /** Number of bubbles, up to 16; the preset's by default */
  count?: number
  /** Width in px of the largest bubble; the preset's by default */
  size?: number
  /** Repeats the same bubbles every time */
  seed?: number
  /** Room in px above the element for the bubbles to rise in */
  spread?: number
  /** Keeps blowing after a trigger, until it is released or this turns false */
  hold?: boolean
  /** Selector inside the slot of the element they come from; defaults to the first element */
  target?: string
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  preset: 'soft',
  color: undefined,
  colors: undefined,
  intensity: 1,
  count: undefined,
  size: undefined,
  seed: undefined,
  spread: 280,
  hold: false,
  target: undefined,
  disabled: false,
})

const emit = defineEmits<{ start: [], end: [], pop: [] }>()

const root = useTemplateRef<HTMLElement>('root')
const canvas = ref<HTMLCanvasElement | null>(null)

function targetEl() {
  const el = root.value
  if (!el) return null
  const found = props.target ? el.querySelector<HTMLElement>(props.target) : null
  return found ?? (el.firstElementChild instanceof HTMLElement ? el.firstElementChild : el)
}

const { trigger: fire, release, pop, active } = useSoapBubbles(canvas, targetEl, computed(() => ({
  color: props.color,
  colors: props.colors,
  intensity: props.intensity,
  count: props.count,
  size: props.size,
  seed: props.seed,
  spread: props.spread,
  hold: props.hold,
})), () => emit('pop'))

// Where the last press landed, so the bubbles start above the pointer
let press: (SoapBubblesOrigin & { at: number }) | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
}

function trigger(origin?: SoapBubblesOrigin, burst?: SoapBubblesBurst) {
  if (props.disabled) return
  const recent = press && performance.now() - press.at < 800 ? press : undefined
  fire(origin ?? recent, { preset: props.preset, ...burst })
}

watch(() => props.triggerOn, () => trigger())
watch(() => props.hold, on => on || release())
watch(active, (on) => {
  if (on) emit('start')
  else emit('end')
})

defineExpose({ trigger, release, pop })
</script>

<template>
  <span ref="root" class="relative inline-flex" @pointerdown.capture="onPointerDown">
    <slot />
    <canvas ref="canvas" width="0" height="0" aria-hidden="true" class="pointer-events-none absolute z-10 max-w-none" />
  </span>
</template>

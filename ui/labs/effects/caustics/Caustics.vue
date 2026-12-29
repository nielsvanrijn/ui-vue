<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useCaustics, type CausticsBurst, type CausticsOrigin, type CausticsPreset } from './useCaustics'

const props = withDefaults(defineProps<{
  /** Fires `preset` whenever this value changes */
  triggerOn?: unknown
  /** Preset fired by `triggerOn`, by `hold` and by trigger() without one */
  preset?: CausticsPreset
  /** Any CSS colour for the water */
  color?: string
  /** Strength of the light, 0–2 */
  intensity?: number
  /** Room in px around the element over which the light fades; 0 keeps it on the element */
  spread?: number
  /** The same seed gives the same water */
  seed?: number
  /** Pace of the water */
  speed?: number
  /** Size of the pattern */
  scale?: number
  /** Plays from the start and keeps playing until this turns false, or until release() */
  hold?: boolean
  /** A click on the element sends a ring through the water from that point */
  rings?: boolean
  /** Selector inside the slot for the element under water; defaults to the first element */
  target?: string
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  preset: 'calm',
  color: '#56cfe1',
  intensity: 1,
  spread: 0,
  seed: 1,
  speed: 1,
  scale: 1,
  hold: false,
  rings: true,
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

const { trigger: fire, release, refresh, active } = useCaustics(canvas, targetEl, computed(() => ({
  color: props.color,
  intensity: props.intensity,
  spread: props.spread,
  seed: props.seed,
  speed: props.speed,
  scale: props.scale,
  hold: props.hold,
})))

// Where the last press landed, so a ripple starts under the pointer
let press: (CausticsOrigin & { at: number }) | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
}

function trigger(origin?: CausticsOrigin, burst?: CausticsBurst) {
  if (props.disabled) return
  const recent = press && performance.now() - press.at < 800 ? press : undefined
  fire(origin ?? recent, { preset: props.preset, ...burst })
}

function onClick(e: MouseEvent) {
  if (!props.rings) return
  let at = { x: e.clientX, y: e.clientY }
  // From the keyboard a click has no place, so it starts at the control
  if (!e.detail && e.target instanceof Element) {
    const r = e.target.getBoundingClientRect()
    at = { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }
  trigger(at, { preset: 'ripple' })
}

onMounted(() => props.hold && trigger())
watch(() => [props.hold, props.disabled] as const, ([hold, disabled]) => hold && !disabled ? trigger() : release(), { flush: 'post' })
watch(() => props.preset, () => props.hold && trigger())
watch(() => [props.color, props.intensity, props.spread, props.seed, props.scale], refresh)
watch(() => props.triggerOn, () => trigger())
watch(active, (on) => {
  if (on) emit('start')
  else emit('end')
})

defineExpose({ trigger, release })
</script>

<template>
  <span
    ref="root"
    class="relative inline-flex"
    @pointerdown.capture="onPointerDown"
    @keydown.capture="press = undefined"
    @click.capture="onClick"
  >
    <slot />
    <canvas ref="canvas" width="0" height="0" aria-hidden="true" class="pointer-events-none absolute z-10 max-w-none" />
  </span>
</template>

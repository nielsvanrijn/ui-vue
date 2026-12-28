<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { WARM } from './colour'
import { useLasers, type LasersBurst, type LasersOrigin, type LasersPreset } from './useLasers'

const props = withDefaults(defineProps<{
  /** Fires `preset` whenever this value changes, e.g. the value bound to the child's v-model. A click then no longer fires by itself */
  triggerOn?: unknown
  /** Preset fired by a click, by `triggerOn` and by trigger() without one */
  preset?: LasersPreset
  /** Any CSS colour for the light */
  color?: string
  /** Brightness, 0–2 */
  intensity?: number
  /** Direction the light travels in without a point to aim at, in degrees: 0 is to the right, negative rises */
  angle?: number
  /** A `refract` beam stays lit until release(), or until this turns false */
  hold?: boolean
  /** Selector inside the slot whose outline is the glass; defaults to the first element */
  target?: string
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  preset: 'refract',
  color: WARM,
  intensity: 1,
  angle: -12,
  hold: false,
  target: undefined,
  disabled: false,
})

const emit = defineEmits<{ start: [], end: [] }>()

const CONTROLS = 'a, button, input, select, textarea, label, summary, [role="button"], [role="switch"], [role="slider"], [contenteditable]'

const root = useTemplateRef<HTMLElement>('root')
const canvas = ref<HTMLCanvasElement | null>(null)

function targetEl() {
  const el = root.value
  if (!el) return null
  const found = props.target ? el.querySelector<HTMLElement>(props.target) : null
  return found ?? (el.firstElementChild instanceof HTMLElement ? el.firstElementChild : el)
}

const { trigger: fire, aim, release, refresh, active } = useLasers(canvas, targetEl, computed(() => ({
  color: props.color,
  intensity: props.intensity,
  angle: props.angle,
  hold: props.hold,
})))

// Where the last press landed, so a v-model change sends the light through that point
let press: (LasersOrigin & { at: number }) | undefined
let fired = 0
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
}

function trigger(origin?: LasersOrigin, burst?: LasersBurst) {
  if (props.disabled) return
  const recent = press && performance.now() - press.at < 800 ? press : undefined
  fired = performance.now()
  fire(origin ?? recent, { preset: props.preset, ...burst })
}

function onClick(e: MouseEvent) {
  const el = targetEl()
  const from = e.target as Element
  if (props.triggerOn !== undefined || !el?.contains(from)) return
  // Controls inside the element answer for themselves
  const control = from.closest(CONTROLS)
  if (control && control !== el && el.contains(control)) return
  // The page's own click handler already fired it
  if (fired >= e.timeStamp) return
  // A click from the keyboard has no point to aim at
  trigger(e.detail ? { x: e.clientX, y: e.clientY } : undefined)
}

watch(() => [props.angle, props.color], refresh)
watch(() => props.hold, on => on || release())
watch(() => props.disabled, off => off && release())
watch(() => props.triggerOn, () => trigger())
watch(active, (on) => {
  if (on) emit('start')
  else emit('end')
})

defineExpose({ trigger, aim, release })
</script>

<template>
  <span
    ref="root"
    class="relative inline-flex"
    @pointerdown.capture="onPointerDown"
    @keydown.capture="press = undefined"
    @click="onClick"
  >
    <slot />
    <canvas ref="canvas" width="0" height="0" aria-hidden="true" class="pointer-events-none absolute z-10 max-w-none" />
  </span>
</template>

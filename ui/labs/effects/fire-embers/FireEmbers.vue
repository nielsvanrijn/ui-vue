<script lang="ts">
/** A continuous fire on one of several elements inside the slot */
export interface FireSpot {
  target: () => HTMLElement | null | undefined
  /** 0–1, as `smoulder` */
  smoulder: number
  /** Defaults to the `color` prop */
  color?: string
  /** Gives this fire air of its own, round this element, so it doesn't lean towards its neighbours */
  room?: () => HTMLElement | null | undefined
}
</script>

<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useFireEmbers, type FireBurst, type FireOrigin, type FirePreset } from './useFireEmbers'

const props = withDefaults(defineProps<{
  /** Fires `preset` whenever this value changes, e.g. the value bound to the child's v-model */
  triggerOn?: unknown
  /** Preset fired by `triggerOn` and by trigger() without one */
  preset?: FirePreset
  /** Any CSS colour to tint the fire; defaults to a fire palette */
  color?: string
  /** Size and density of flames and embers, 0–2 */
  intensity?: number
  /** Room in px around the element for the fire; the top gets twice as much */
  spread?: number
  /** A continuous fire on the outline while above 0, up to 1: a glowing edge and embers, then small flames */
  smoulder?: number
  /** Several continuous fires that share this canvas and one simulation, instead of `smoulder` */
  spots?: FireSpot[]
  /** Selector inside the slot whose outline carries the effect; defaults to the first element */
  target?: string
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  preset: 'blaze',
  color: undefined,
  intensity: 1,
  spread: 48,
  smoulder: 0,
  spots: undefined,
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

const { trigger: fire, setSmoulder, setSmoulders, active } = useFireEmbers(canvas, targetEl, computed(() => ({
  color: props.color,
  intensity: props.intensity,
})))

// Where the last press landed, so a v-model change starts under the pointer
let press: (FireOrigin & { at: number }) | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
}

function trigger(origin?: FireOrigin, burst?: FireBurst) {
  if (props.disabled) return
  const recent = press && performance.now() - press.at < 800 ? press : undefined
  fire(origin ?? recent, { preset: props.preset, ...burst })
}

function smoulderNow() {
  if (!props.spots) return setSmoulder(props.disabled ? 0 : props.smoulder)
  setSmoulders(props.spots.flatMap(({ target, smoulder, color, room }) => {
    const el = target()
    return el ? [{ target: el, level: props.disabled ? 0 : smoulder, color, room: room?.() ?? undefined }] : []
  }))
}
onMounted(smoulderNow)
// The elements of new spots are there only after the update
watch(() => [props.smoulder, props.disabled, props.color, props.spots], smoulderNow, { flush: 'post' })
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
      :style="{
        top: `-${spread * 2}px`,
        left: `-${spread}px`,
        width: `calc(100% + ${spread * 2}px)`,
        height: `calc(100% + ${spread * 3}px)`,
      }"
    />
  </span>
</template>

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

const { trigger: fire, setSmoulder, active } = useFireEmbers(canvas, targetEl, computed(() => ({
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

const smoulderNow = () => setSmoulder(props.disabled ? 0 : props.smoulder)
onMounted(smoulderNow)
watch(() => [props.smoulder, props.disabled, props.color], smoulderNow)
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

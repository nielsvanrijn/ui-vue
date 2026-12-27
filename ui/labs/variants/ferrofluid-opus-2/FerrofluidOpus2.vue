<script setup lang="ts">
import { computed, onMounted, useTemplateRef, watch } from 'vue'
import { useFerrofluidOpus2, type FerrofluidBurst, type FerrofluidOrigin, type FerrofluidPreset } from './useFerrofluidOpus2'

const props = withDefaults(defineProps<{
  /** Fires `preset` whenever this value changes, e.g. the value bound to the child's v-model */
  triggerOn?: unknown
  /** Preset fired by `triggerOn` and by trigger() without one */
  preset?: FerrofluidPreset
  /** Any CSS colour; tints the sheen on the black fluid */
  color?: string
  /** Strength of the field and amount of fluid, 0–2 */
  intensity?: number
  /** Strength of the pointer as a magnet while it is on the element, 0–1 */
  magnet?: number
  /** Room in px around the element for the fluid */
  spread?: number
  /** Selector inside the slot whose outline carries the fluid; defaults to the first element */
  target?: string
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  preset: 'spike',
  color: '#7c9cff',
  intensity: 1,
  magnet: 0,
  spread: 72,
  target: undefined,
  disabled: false,
})

const emit = defineEmits<{ start: [], end: [] }>()

const root = useTemplateRef<HTMLElement>('root')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')

function targetEl() {
  const el = root.value
  if (!el) return null
  const found = props.target ? el.querySelector<HTMLElement>(props.target) : null
  return found ?? (el.firstElementChild instanceof HTMLElement ? el.firstElementChild : el)
}

const { trigger: fire, setMagnet, active } = useFerrofluidOpus2(
  canvas,
  targetEl,
  computed(() => ({ color: props.color, intensity: props.intensity })),
)

// Where the last press landed, so a v-model change acts from under the pointer
let press: (FerrofluidOrigin & { at: number }) | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
}

function trigger(origin?: FerrofluidOrigin, burst?: FerrofluidBurst) {
  if (props.disabled) return
  const recent = press && performance.now() - press.at < 800 ? press : undefined
  fire(origin ?? recent, { ...burst, preset: burst?.preset ?? props.preset })
}

const pull = () => setMagnet(props.disabled ? 0 : props.magnet)
onMounted(pull)
watch(() => [props.magnet, props.disabled], pull)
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

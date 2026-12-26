<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useFireworksGpt2, type FireworksGpt2Burst, type FireworksGpt2Origin, type FireworksGpt2Preset } from './useFireworksGpt2'

const props = withDefaults(defineProps<{
  /** Fires whenever this value changes, e.g. the value bound to the child's v-model */
  triggerOn?: unknown
  /** Preset for `triggerOn` and for `trigger()` calls without one */
  preset?: FireworksGpt2Preset
  /** Any CSS colour; defaults to the theme's primary */
  color?: string
  /** Colours for the celebrate preset's bursts; defaults to `color` and the theme's warning, success and error */
  palette?: string[]
  /** Number of stars and size of the bursts, 0–2 */
  intensity?: number
  /** Room in px around the element for the fireworks; they burst in the room above it */
  spread?: number
  /** Selector inside the slot to launch from; defaults to the first element */
  target?: string
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  preset: 'rocket',
  color: 'var(--ui-primary)',
  palette: undefined,
  intensity: 1,
  spread: 120,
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

const { trigger: fire, active } = useFireworksGpt2(canvas, targetEl, computed(() => ({
  color: props.color,
  palette: props.palette,
  intensity: props.intensity,
})))

// Where the last press landed, so a v-model change launches from under the pointer
let press: (FireworksGpt2Origin & { at: number }) | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
}

function trigger(origin?: FireworksGpt2Origin, burst?: FireworksGpt2Burst) {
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

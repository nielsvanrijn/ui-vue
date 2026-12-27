<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'
import { useGlitchOpus1, type GlitchBurst, type GlitchOrigin, type GlitchPreset } from './useGlitchOpus1'

const props = withDefaults(defineProps<{
  triggerOn?: unknown
  preset?: GlitchPreset
  color?: string
  intensity?: number
  spread?: number
  target?: string
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  preset: 'glitch',
  color: '#22d3ee',
  intensity: 1,
  spread: 40,
  target: undefined,
  disabled: false,
})

const emit = defineEmits<{ start: [], end: [] }>()
const root = useTemplateRef<HTMLElement>('root')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')

function targetEl() {
  const host = root.value
  const match = props.target && host?.querySelector<HTMLElement>(props.target)
  if (match) return match
  const child = host?.firstElementChild
  return child instanceof HTMLElement && child !== canvas.value ? child : null
}

const { trigger: play, stop, prepare, active } = useGlitchOpus1(canvas, targetEl, props)
let press: (GlitchOrigin & { time: number }) | undefined

function remember(event: PointerEvent) {
  press = { x: event.clientX, y: event.clientY, time: performance.now() }
}

function trigger(origin?: GlitchOrigin, burst?: GlitchBurst) {
  if (props.disabled) return
  const recent = press && performance.now() - press.time < 800 ? press : undefined
  play(origin ?? recent, burst)
}

watch(() => props.triggerOn, () => trigger(), { flush: 'post' })
watch(() => props.disabled, disabled => { if (disabled) stop() })
watch(active, (playing) => {
  if (playing) emit('start')
  else emit('end')
})

defineExpose({ trigger })
</script>

<template>
  <span
    ref="root"
    class="relative inline-flex"
    @pointerdown.capture="remember"
    @pointerenter="prepare"
    @focusin="prepare"
  >
    <slot />
    <canvas
      ref="canvas"
      width="0"
      height="0"
      aria-hidden="true"
      class="pointer-events-none absolute z-10"
      :style="{ inset: `-${spread}px`, width: `calc(100% + ${2 * spread}px)`, height: `calc(100% + ${2 * spread}px)` }"
    />
  </span>
</template>

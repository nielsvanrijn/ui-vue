<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { usePsychicForceGpt3, type PsychicBurst, type PsychicOrigin, type PsychicPreset } from './usePsychicForceGpt3'

const props = withDefaults(defineProps<{
  triggerOn?: unknown
  preset?: PsychicPreset
  color?: string
  intensity?: number
  spread?: number
  target?: string
  aura?: number
  disabled?: boolean
}>(), {
  preset: 'pulse',
  color: '#8b5cf6',
  intensity: 1,
  spread: 64,
  aura: 0,
})

const emit = defineEmits<{ start: [], end: [] }>()
const root = useTemplateRef<HTMLElement>('root')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const visible = ref(false)

function target() {
  const host = root.value
  if (!host) return
  const match = props.target && host.querySelector<HTMLElement>(props.target)
  return match || (host.firstElementChild instanceof HTMLElement ? host.firstElementChild : host)
}

const { trigger: fire, setAura, active, stop } = usePsychicForceGpt3(canvas, target, () => ({
  color: props.color, intensity: props.intensity, wrapper: root.value,
}))

let press: (PsychicOrigin & { time: number }) | undefined
function remember(event: PointerEvent) {
  press = { x: event.clientX, y: event.clientY, time: performance.now() }
}

function trigger(origin?: PsychicOrigin, burst?: PsychicBurst) {
  if (props.disabled) return
  const recent = press && performance.now() - press.time < 800 ? press : undefined
  fire(origin ?? recent, { preset: props.preset, ...burst })
  press = undefined
}

let observer: IntersectionObserver | undefined
onMounted(() => {
  observer = new IntersectionObserver(([entry]) => { visible.value = !!entry?.isIntersecting })
  observer.observe(root.value!)
})
onBeforeUnmount(() => observer?.disconnect())

watch([visible, () => props.disabled, () => props.aura, () => props.color, () => props.target], () => {
  if (props.disabled) stop()
  else setAura(visible.value ? props.aura : 0)
}, { flush: 'post' })
watch(() => props.triggerOn, () => trigger(), { flush: 'post' })
watch(active, (on) => {
  if (on) emit('start')
  else emit('end')
})

defineExpose({ trigger })
</script>

<template>
  <span ref="root" class="relative inline-flex" @pointerdown.capture="remember">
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

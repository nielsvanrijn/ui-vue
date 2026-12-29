<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { warm as prepare } from './fluid'
import type { InkBurst, InkOrigin, InkPreset } from './host'
import { useInkSmoke } from './useInkSmoke'

const props = withDefaults(defineProps<{
  /** Fires `preset` whenever this value changes, e.g. the value bound to the child's v-model */
  triggerOn?: unknown
  /** Preset fired by `triggerOn` and by trigger() without one */
  preset?: InkPreset
  /** Any CSS colour to tint the ink; defaults to the text colour */
  color?: string
  /** Amount of ink, 0–2 */
  intensity?: number
  /** Room in px around the element for the ink to spread into */
  spread?: number
  /** A slow, continuous wisp of smoke while above 0, up to 1 */
  drift?: number
  /** Selector inside the slot whose outline carries the effect; defaults to the first element */
  target?: string
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  preset: 'drop',
  color: 'currentcolor',
  intensity: 1,
  spread: 88,
  drift: 0,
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

const { trigger: fire, setDrift, end: restore, stop, active } = useInkSmoke(canvas, targetEl, computed(() => ({
  color: props.color,
  intensity: props.intensity,
})))

// Where the last press landed, so a v-model change starts under the pointer
let press: (InkOrigin & { at: number }) | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
  warm()
}

/** Gets the shaders ready before they are needed; worth calling a moment before a trigger from elsewhere */
function warm() {
  if (!props.disabled && !matchMedia('(prefers-reduced-motion: reduce)').matches) prepare()
}

function trigger(origin?: InkOrigin, burst?: InkBurst) {
  if (props.disabled) return
  const recent = press && performance.now() - press.at < 800 ? press : undefined
  fire(origin ?? recent, { preset: props.preset, ...burst })
}

/** Brings an element back after a `vanish`: the default target, or the one that was given to trigger() */
function end(target?: HTMLElement) {
  restore(target instanceof HTMLElement ? target : undefined)
}

// The wisp only drifts while the element is on screen
const visible = ref(false)
let observer: IntersectionObserver | undefined
onMounted(() => {
  observer = new IntersectionObserver(([entry]) => {
    visible.value = !!entry?.isIntersecting
  })
  if (root.value) observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())

watch(() => [props.drift, props.disabled, visible.value, props.color] as const, ([level, disabled, shown]) => {
  setDrift(disabled || !shown ? 0 : level)
})
watch(() => props.triggerOn, () => trigger())
watch(active, (on) => {
  if (on) emit('start')
  else emit('end')
})

defineExpose({ trigger, end, stop, warm })
</script>

<template>
  <span ref="root" class="relative inline-flex" @pointerenter="warm" @focusin="warm" @pointerdown.capture="onPointerDown">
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

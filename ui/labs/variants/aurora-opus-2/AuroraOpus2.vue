<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useAuroraOpus2, type AuroraBurst, type AuroraOrigin, type AuroraPreset } from './useAuroraOpus2'

const props = withDefaults(defineProps<{
  /** Fires `preset` whenever this value changes, e.g. the value bound to the child's v-model */
  triggerOn?: unknown
  /** Preset fired by `triggerOn` and by trigger() without one */
  preset?: AuroraPreset
  /** Any CSS colour for the foot of the light; the higher tones follow from it. Green to teal and violet by default */
  color?: string
  /** Strength of the light, 0–2 */
  intensity?: number
  /** Room in px above the element for the light; it takes about half as much on each side */
  spread?: number
  /** A faint aurora that stays while above 0, up to 1 */
  glow?: number
  /** A risen aurora stays until it fades or is released, or until this turns false */
  hold?: boolean
  /** Selector inside the slot whose top edge carries the effect; defaults to the first element */
  target?: string
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  preset: 'rise',
  color: undefined,
  intensity: 1,
  spread: 136,
  glow: 0,
  hold: false,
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

const { trigger: fire, release, setGlow, active } = useAuroraOpus2(canvas, targetEl, computed(() => ({
  color: props.color,
  intensity: props.intensity,
  hold: props.hold,
})))

// Where the last press landed, so a v-model change starts under the pointer
let press: (AuroraOrigin & { at: number }) | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
}

function trigger(origin?: AuroraOrigin, burst?: AuroraBurst) {
  if (props.disabled) return
  const recent = press && performance.now() - press.at < 800 ? press : undefined
  fire(origin ?? recent, { preset: props.preset, ...burst })
}

const room = computed(() => {
  const side = Math.round(props.spread * 0.55)
  return { top: `-${props.spread}px`, left: `-${side}px`, width: `calc(100% + ${side * 2}px)`, height: `calc(100% + ${props.spread + 16}px)` }
})

// The glow only lives while the element is on screen
const visible = ref(false)
let observer: IntersectionObserver | undefined
onMounted(() => {
  observer = new IntersectionObserver(([entry]) => {
    visible.value = !!entry?.isIntersecting
  })
  if (root.value) observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())

watch(() => [props.glow, props.disabled, visible.value, props.color] as const, ([level, disabled, shown]) => {
  setGlow(disabled || !shown ? 0 : level)
})
watch(() => props.hold, on => on || release())
watch(() => props.triggerOn, () => trigger())
watch(active, (on) => {
  if (on) emit('start')
  else emit('end')
})

defineExpose({ trigger, release })
</script>

<template>
  <span ref="root" class="relative inline-flex" @pointerdown.capture="onPointerDown">
    <slot />
    <canvas
      ref="canvas"
      width="0"
      height="0"
      aria-hidden="true"
      class="pointer-events-none absolute z-10 max-w-none"
      :style="room"
    />
  </span>
</template>

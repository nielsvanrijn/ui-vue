<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useFrost, type FrostBurst, type FrostOrigin, type FrostPreset } from './useFrost'

const props = withDefaults(defineProps<{
  /** Fires `preset` whenever this value changes, e.g. the value bound to the child's v-model */
  triggerOn?: unknown
  /** Preset fired by `triggerOn` and by trigger() without one */
  preset?: FrostPreset
  /** Any CSS colour */
  color?: string
  /** Amount of ice, 0–2 */
  intensity?: number
  /** Room in px around the element for the ice and its pieces */
  spread?: number
  /** A light frost that stays while above 0, up to 1 */
  chill?: number
  /** A freeze stays closed until it is thawed, shattered or released, or until this turns false */
  hold?: boolean
  /** Selector inside the slot whose outline carries the effect; defaults to the first element */
  target?: string
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  preset: 'freeze',
  color: '#7dd3fc',
  intensity: 1,
  spread: 84,
  chill: 0,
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

const { trigger: fire, release, setChill, active } = useFrost(canvas, targetEl, computed(() => ({
  color: props.color,
  intensity: props.intensity,
  hold: props.hold,
})))

// Where the last press landed, so a v-model change starts under the pointer
let press: (FrostOrigin & { at: number }) | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
}

function trigger(origin?: FrostOrigin, burst?: FrostBurst) {
  if (props.disabled) return
  const recent = press && performance.now() - press.at < 800 ? press : undefined
  fire(origin ?? recent, { preset: props.preset, ...burst })
}

// The chill only lives while the element is on screen
const visible = ref(false)
let observer: IntersectionObserver | undefined
onMounted(() => {
  observer = new IntersectionObserver(([entry]) => {
    visible.value = !!entry?.isIntersecting
  })
  if (root.value) observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())

watch(() => [props.chill, props.disabled, visible.value, props.color] as const, ([level, disabled, shown]) => {
  setChill(disabled || !shown ? 0 : level)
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
      class="pointer-events-none absolute z-10"
      :style="{ inset: `-${spread}px`, width: `calc(100% + ${spread * 2}px)`, height: `calc(100% + ${spread * 2}px)` }"
    />
  </span>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { FALL, prime } from './stage'
import { useSandDust, type SandBurst, type SandOrigin, type SandPreset } from './useSandDust'

const props = withDefaults(defineProps<{
  /** Fires `preset` whenever this value changes, e.g. the value bound to the child's v-model */
  triggerOn?: unknown
  /** Preset fired by `triggerOn` and by trigger() without one */
  preset?: SandPreset
  /** Any CSS colour; without one an element crumbles in its own colours and loose sand is #d6b47a */
  color?: string
  /** Amount of sand and strength of the wind, 0–2 */
  intensity?: number
  /** Room in px around the element for the sand */
  spread?: number
  /** Sand trickling down and piling up at the element's base while above 0, up to 1 */
  pour?: number
  /** How far that sand falls, in px; 74 by default. The canvas grows along */
  fall?: number
  /** Selector inside the slot that turns to sand; defaults to the first element */
  target?: string
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  preset: 'dissolve',
  color: undefined,
  intensity: 1,
  spread: 96,
  pour: 0,
  fall: undefined,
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

const { trigger: fire, setPour, active } = useSandDust(canvas, targetEl, computed(() => ({
  color: props.color,
  intensity: props.intensity,
})))

// Where the last press landed, so a v-model change starts under the pointer
let press: (SandOrigin & { at: number }) | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
  const el = targetEl()
  if (el) prime(el)
}

function trigger(origin?: SandOrigin, burst?: SandBurst) {
  if (props.disabled) return
  const recent = press && performance.now() - press.at < 800 ? press : undefined
  fire(origin ?? recent, { preset: props.preset, ...burst })
}

// The sand only pours while the element is on screen
const visible = ref(false)
let observer: IntersectionObserver | undefined
onMounted(() => {
  observer = new IntersectionObserver(([entry]) => {
    visible.value = !!entry?.isIntersecting
  })
  if (root.value) observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())

watch(() => [props.pour, props.disabled, visible.value, props.color, props.fall] as const, ([level, disabled, shown, , fall]) => {
  setPour(disabled || !shown ? 0 : level, { fall })
})

const inset = computed(() => {
  const { spread, fall = FALL } = props
  // Room for the ground and what lies on it
  const below = props.fall === undefined ? spread : Math.max(spread, fall + 22)
  return { inset: `-${spread}px -${spread}px -${below}px`, width: `calc(100% + ${spread * 2}px)`, height: `calc(100% + ${spread + below}px)` }
})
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
      :style="inset"
    />
  </span>
</template>

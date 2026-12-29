<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useConfetti, type ConfettiBurst, type ConfettiKind, type ConfettiOrigin, type ConfettiPreset } from './useConfetti'

const props = withDefaults(defineProps<{
  /** Fires `preset` whenever this value changes, e.g. the value bound to the child's v-model */
  triggerOn?: unknown
  /** A burst from the press, a shower from above, or a pop with streamers */
  kind?: ConfettiKind
  /** Preset fired by `triggerOn` and by trigger() without one */
  preset?: ConfettiPreset
  /** One CSS colour: paper in tints of it */
  color?: string
  /** The papers, as CSS colours; goes before `color` */
  colors?: string[]
  /** Amount of paper, 0–2 */
  intensity?: number
  /** Direction in degrees: 0 is to the right, -90 straight up. Rain only takes the sideways part, as a drift. */
  angle?: number
  /** Repeats the same pattern every time */
  seed?: number
  /** Room in px around the element; as much as it needs by default */
  spread?: number
  /** Selector inside the slot of the element the paper falls round and lands on; defaults to the first element */
  target?: string
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  kind: 'cannon',
  preset: 'burst',
  color: undefined,
  colors: undefined,
  intensity: 1,
  angle: undefined,
  seed: undefined,
  spread: undefined,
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

const { trigger: fire, stop, active } = useConfetti(canvas, targetEl, computed(() => ({
  kind: props.kind,
  color: props.color,
  colors: props.colors,
  intensity: props.intensity,
  angle: props.angle,
  seed: props.seed,
  spread: props.spread,
})))

let press: (ConfettiOrigin & { at: number }) | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
}
/** From the keyboard it starts at the control that has the focus */
function onKeydown() {
  const el = document.activeElement
  if (!el || el === root.value || !root.value?.contains(el)) return
  const r = el.getBoundingClientRect()
  press = { x: r.left + r.width / 2, y: r.top + r.height / 2, at: performance.now() }
}

function trigger(origin?: ConfettiOrigin, burst?: ConfettiBurst) {
  if (props.disabled) return
  const recent = press && performance.now() - press.at < 800 ? press : undefined
  fire(origin ?? recent, { preset: props.preset, ...burst })
}

watch(() => props.triggerOn, () => trigger())
watch(active, (on) => {
  if (on) emit('start')
  else emit('end')
})

defineExpose({ trigger, stop })
</script>

<template>
  <span ref="root" class="relative inline-flex" @pointerdown.capture="onPointerDown" @keydown.capture="onKeydown">
    <slot />
    <canvas ref="canvas" width="0" height="0" aria-hidden="true" class="pointer-events-none absolute z-10 max-w-none" />
  </span>
</template>

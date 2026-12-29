<script setup lang="ts">
import { computed, ref, useSlots, useTemplateRef, watch } from 'vue'
import { useBubbleButton, type BubbleButtonBurst, type BubbleButtonOrigin, type BubbleButtonPreset } from './useBubbleButton'

const props = withDefaults(defineProps<{
  label?: string
  /** Iconify name; without a label or slot the button is round, and needs an `aria-label` */
  icon?: string
  /** Height in px */
  size?: number
  /** Pops whenever this value changes */
  triggerOn?: unknown
  preset?: BubbleButtonPreset
  /** One CSS colour as a tint of the film; without one it keeps its own colours */
  color?: string
  /** Strength of the film, 0–2 */
  intensity?: number
  /** Repeats the same film */
  seed?: number
  /** Room in px around the button for the mist */
  spread?: number
  type?: 'button' | 'submit' | 'reset'
  disabled?: boolean
}>(), {
  label: undefined,
  icon: undefined,
  size: 52,
  triggerOn: undefined,
  preset: 'soft',
  color: undefined,
  intensity: 1,
  seed: undefined,
  spread: 56,
  type: 'button',
  disabled: false,
})

const emit = defineEmits<{ start: [], end: [], pop: [] }>()

const slots = useSlots()
const root = useTemplateRef<HTMLButtonElement>('root')
const canvas = ref<HTMLCanvasElement | null>(null)
const round = computed(() => !props.label && !slots.default)

const { trigger: fire, press, lift, enliven, active, drawn } = useBubbleButton(canvas, computed(() => ({
  preset: props.preset,
  color: props.color,
  intensity: props.intensity,
  seed: props.seed,
  spread: props.spread,
  disabled: props.disabled,
})), () => emit('pop'))

let over = false
let focused = false
function stir(next: { over?: boolean, focused?: boolean }) {
  over = next.over ?? over
  focused = next.focused ?? focused
  enliven(over || focused)
}

function onPointerdown(e: PointerEvent) {
  if (!e.button) press({ x: e.clientX, y: e.clientY })
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === ' ' && !e.repeat) press()
}

/** A click from the keyboard has no place of its own */
function onClick(e: MouseEvent) {
  fire(e.detail ? { x: e.clientX, y: e.clientY } : undefined)
}

function trigger(origin?: BubbleButtonOrigin, burst?: BubbleButtonBurst) {
  fire(origin, burst)
}

watch(() => props.triggerOn, () => trigger())
watch(active, (on) => {
  if (on) emit('start')
  else emit('end')
})

defineExpose({ trigger, pop: () => trigger(), focus: () => root.value?.focus() })
</script>

<template>
  <button
    ref="root"
    :type="type"
    :disabled="disabled"
    class="sbb relative isolate inline-flex shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-full font-medium whitespace-nowrap text-highlighted outline-offset-4 outline-inverted select-none focus-visible:outline-2 disabled:cursor-not-allowed disabled:text-dimmed"
    :class="!drawn && 'ring ring-inset ring-accented'"
    :style="{ height: `${size}px`, width: round ? `${size}px` : undefined, padding: round ? 0 : `0 ${size * 0.52}px`, fontSize: `${Math.min(18, Math.max(13, size * 0.29))}px` }"
    @click="onClick"
    @pointerdown="onPointerdown"
    @pointerup="lift"
    @pointercancel="lift"
    @pointerenter="$event.pointerType === 'mouse' && stir({ over: true })"
    @pointerleave="lift(), stir({ over: false })"
    @keydown="onKeydown"
    @keyup="lift"
    @focus="stir({ focused: !!root?.matches(':focus-visible') })"
    @blur="lift(), stir({ focused: false })"
  >
    <canvas ref="canvas" width="0" height="0" aria-hidden="true" class="pointer-events-none absolute -z-10 max-w-none" />
    <span class="sbb-label inline-flex items-center gap-[0.5em]">
      <slot name="icon">
        <UIcon v-if="icon" :name="icon" class="shrink-0" :style="{ fontSize: `${round ? size * 0.38 : size * 0.35}px` }" />
      </slot>
      <slot>{{ label }}</slot>
    </span>
  </button>
</template>

<style>
.sbb-label { transition: scale .16s ease-out; }
.sbb:active:not(:disabled) .sbb-label { scale: .965; }
@media (prefers-reduced-motion: reduce) {
  .sbb:active:not(:disabled) .sbb-label { scale: none; }
}
</style>

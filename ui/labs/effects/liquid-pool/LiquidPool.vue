<script setup lang="ts">
import { computed, onUpdated, ref, useTemplateRef, watch } from 'vue'
import type { LiquidName } from './liquids'
import { useLiquidPool, type LiquidPoolOrigin, type LiquidPoolPreset } from './useLiquidPool'

const props = withDefaults(defineProps<{
  /** Whether the pool starts out full, when `filled` is not bound */
  defaultFilled?: boolean
  /** 0–1: the pool lies along the bottom up to this level, instead of filling the control */
  level?: number
  /** 0–1 from the left: where liquid runs in or out when the level changes; defaults to a press inside, or somewhere on the left */
  inlet?: number
  liquid?: LiquidName
  /** Any CSS colour, instead of `liquid` */
  color?: string
  /** Two CSS colours: where light comes from above, and from below */
  colors?: [string, string]
  preset?: LiquidPoolPreset
  /** Strength of relief and waves, 0–2 */
  intensity?: number
  /** Speed of the drifting reflections at rest: 1 is slow, 0 stands still; a change takes about a second */
  drift?: number
  /** Switches between full and empty whenever this value changes; with a level it sends a wave */
  triggerOn?: unknown
  /** Selector inside the slot for the element that is filled; defaults to the first element */
  target?: string
  /** The same seed gives the same puddles */
  seed?: number
  /** Ignores triggers and presses, and keeps the metal still */
  disabled?: boolean
}>(), {
  defaultFilled: false,
  level: undefined,
  inlet: undefined,
  liquid: 'mercury',
  color: undefined,
  colors: undefined,
  preset: 'calm',
  intensity: 1,
  drift: 1,
  triggerOn: undefined,
  target: undefined,
  seed: undefined,
  disabled: false,
})

const emit = defineEmits<{
  start: []
  /** The liquid is at rest again */
  end: []
  /** The pool covers the control, or has drained away; the moment to change a label */
  done: [filled: boolean]
}>()
const filled = defineModel<boolean | undefined>('filled', { default: undefined })

defineSlots<{
  /** The control. It is drawn a second time in the liquid's own text colour, cut to the pool; `liquid` is true there */
  default?: (props: { liquid: boolean }) => unknown
}>()

const own = ref(props.defaultFilled)
const full = computed(() => filled.value ?? own.value)

const root = useTemplateRef<HTMLElement>('root')
const canvas = ref<HTMLCanvasElement | null>(null)
const copy = ref<HTMLElement | null>(null)

function targetEl() {
  const el = root.value
  if (!el) return null
  const found = props.target ? el.querySelector<HTMLElement>(props.target) : null
  return found ?? (el.firstElementChild instanceof HTMLElement && el.firstElementChild !== canvas.value ? el.firstElementChild : el)
}

const burst = ref<{ preset?: LiquidPoolPreset, intensity?: number }>({})
const { run, poke, refresh, active, fallback } = useLiquidPool({ root, canvas, copy, target: targetEl }, () => ({
  filled: full.value,
  level: props.level,
  inlet: props.inlet,
  liquid: props.liquid,
  color: props.color,
  colors: props.colors,
  preset: burst.value.preset ?? props.preset,
  intensity: burst.value.intensity ?? props.intensity,
  drift: props.drift,
  seed: props.seed,
  disabled: props.disabled,
}), on => emit('done', on))

let from: LiquidPoolOrigin | undefined
watch([full, () => props.level], () => {
  run(from)
  from = undefined
}, { flush: 'post' })

/** Fills the control, or drains it when it is full. With a level, or when nothing has to change, a wave runs through the pool. */
function trigger(origin?: LiquidPoolOrigin, options: { filled?: boolean, preset?: LiquidPoolPreset, intensity?: number } = {}) {
  if (props.disabled) return
  burst.value = { preset: options.preset, intensity: options.intensity }
  const next = options.filled ?? !full.value
  if (props.level !== undefined || next === full.value) return poke(origin, 1.4)
  from = origin
  own.value = next
  filled.value = next
}

function onPointerdown(e: PointerEvent) {
  if (!e.button) poke({ x: e.clientX, y: e.clientY })
}

function onPointerenter(e: PointerEvent) {
  if (e.pointerType === 'mouse') poke({ x: e.clientX, y: e.clientY }, 0.3)
}

onUpdated(refresh)
watch(() => props.triggerOn, () => trigger())
watch(active, (on) => {
  if (on) return emit('start')
  burst.value = {}
  emit('end')
})

defineExpose({ trigger })
</script>

<template>
  <span
    ref="root"
    class="relative isolate inline-flex"
    @pointerdown="onPointerdown"
    @pointerenter="onPointerenter"
  >
    <slot :liquid="false" />
    <canvas ref="canvas" width="0" height="0" aria-hidden="true" class="pointer-events-none absolute z-10 max-w-none" />
    <span ref="copy" aria-hidden="true" inert class="lpl-copy pointer-events-none invisible absolute inset-0 z-10 flex select-none">
      <span v-if="fallback" class="lpl-plain" :style="{ background: fallback }" />
      <slot :liquid="true" />
    </span>
  </span>
</template>

<style>
.lpl-copy, .lpl-copy *:not([data-own-colour]) { color: var(--lpl-ink, #0a0a0a); }
.lpl-copy *:not(.iconify, .lpl-plain, [data-own-colour]) {
  background: none;
  border-color: transparent;
  box-shadow: none;
  outline: none;
  transition: none;
}
.lpl-copy > * { position: relative; }
.lpl-copy > .lpl-plain {
  position: absolute;
  left: var(--lpl-x);
  top: var(--lpl-y);
  width: var(--lpl-w);
  height: var(--lpl-h);
  border-radius: var(--lpl-r);
  box-shadow: inset 0 1px 1px #ffffff80, inset 0 -2px 4px #00000059;
}
</style>

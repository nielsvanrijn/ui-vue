<script setup lang="ts">
import { computed, onMounted, onUpdated, ref, useTemplateRef, watch } from 'vue'
import type { LiquidName } from './liquids'
import { useMercuryBeads, type MercuryBeadsBurst, type MercuryBeadsOrigin, type MercuryBeadsPreset } from './useMercuryBeads'

const props = withDefaults(defineProps<{
  liquid?: LiquidName
  /** Any CSS colour; goes before `liquid` */
  color?: string
  /** Two CSS colours, for the upper and the lower light; goes before `color` */
  colors?: string[]
  preset?: MercuryBeadsPreset
  /** Contrast of the reflections, 0–2 */
  intensity?: number
  /** Breaks whenever this value changes */
  triggerOn?: unknown
  /** Breaks on a click on the control; `dent` only gives way under the finger, for a break that waits for an answer */
  press?: boolean | 'dent'
  /** Forms out of loose beads when it first comes into view */
  appear?: boolean
  /** Number of beads on a control of ordinary size; the preset's by default */
  count?: number
  /** Room in px around the control for the beads; the preset's by default */
  spread?: number
  /** Repeats the same beads */
  seed?: number
  /** Selector inside the slot of the element that gets the skin; defaults to the first element */
  target?: string
  disabled?: boolean
}>(), {
  liquid: 'mercury',
  color: undefined,
  colors: undefined,
  preset: 'calm',
  intensity: 1,
  triggerOn: undefined,
  press: true,
  appear: false,
  count: undefined,
  spread: undefined,
  seed: undefined,
  target: undefined,
  disabled: false,
})

const emit = defineEmits<{ start: [], end: [] }>()

const root = useTemplateRef<HTMLElement>('root')
const canvas = ref<HTMLCanvasElement | null>(null)

function targetEl() {
  const el = root.value
  if (!el) return null
  const found = props.target ? el.querySelector<HTMLElement>(props.target) : el.firstElementChild
  return found instanceof HTMLElement && found !== canvas.value ? found : null
}

const { trigger: fire, gather, press: dent, lift, touch, follow, active, drawn, shown, ink, plain } = useMercuryBeads(canvas, targetEl, computed(() => ({
  liquid: props.liquid,
  color: props.color,
  colors: props.colors,
  preset: props.preset,
  intensity: props.intensity,
  appear: props.appear,
  count: props.count,
  spread: props.spread,
  seed: props.seed,
  disabled: props.disabled,
})))

let last: (MercuryBeadsOrigin & { at: number }) | undefined
const on = (e: Event) => e.target instanceof Node && !!targetEl()?.contains(e.target)

function onPointerdown(e: PointerEvent) {
  if (e.button || !on(e)) return
  last = { x: e.clientX, y: e.clientY, at: performance.now() }
  if (props.press) dent(last)
}

function onPointerover(e: PointerEvent) {
  const from = e.relatedTarget
  if (e.pointerType !== 'mouse' || !on(e) || (from instanceof Node && targetEl()?.contains(from))) return
  touch({ x: e.clientX, y: e.clientY })
}

/** A click from the keyboard has no place of its own, so the skin breaks in the middle */
function onClick(e: MouseEvent) {
  if (!props.press || props.press === 'dent' || !on(e)) return
  fire(e.detail ? { x: e.clientX, y: e.clientY } : undefined)
}

function trigger(origin?: MercuryBeadsOrigin, burst?: MercuryBeadsBurst) {
  const recent = last && performance.now() - last.at < 800 ? last : undefined
  fire(origin ?? recent, burst)
}

let dressed: HTMLElement | null = null
/** An attribute instead of a class, which the target's own component would overwrite */
function mark() {
  const el = targetEl()
  if (el === dressed) return
  dressed?.removeAttribute('data-mbd')
  el?.setAttribute('data-mbd', '')
  dressed = el
  follow()
}
onMounted(mark)
onUpdated(mark)
watch(() => props.target, mark, { flush: 'post' })

watch(() => props.triggerOn, () => trigger())
watch(active, (now) => {
  if (now) emit('start')
  else emit('end')
})

defineExpose({ trigger, gather })
</script>

<template>
  <span
    ref="root"
    class="mbd relative isolate inline-flex"
    :class="[active && 'z-10', drawn && 'mbd-drawn', !target && 'mbd-first', disabled && 'mbd-off']"
    :style="{ '--mbd-plain': plain, '--mbd-ink': ink === 'dark' ? '#050506' : '#fff', '--mbd-shown': shown }"
    @pointerdown="onPointerdown"
    @pointerup="lift"
    @pointercancel="lift"
    @pointerleave="lift"
    @pointerover="onPointerover"
    @click="onClick"
  >
    <slot />
    <canvas ref="canvas" width="0" height="0" aria-hidden="true" class="pointer-events-none absolute -z-10 max-w-none" />
  </span>
</template>

<style>
.mbd [data-mbd],
.mbd-first > :not(canvas) {
  --ui-text: var(--mbd-ink);
  --ui-text-muted: var(--mbd-ink);
  --ui-text-toned: var(--mbd-ink);
  --ui-text-highlighted: var(--mbd-ink);
  color: var(--mbd-ink) !important;
  background: var(--mbd-plain) !important;
  border-color: transparent !important;
  opacity: var(--mbd-shown);
}
.mbd [data-mbd]:not(:focus-visible),
.mbd-first > :not(canvas, :focus-visible) { box-shadow: none !important; }
.mbd [data-mbd]:focus-visible,
.mbd-first > :focus-visible {
  outline: 2px solid var(--ui-bg-inverted, currentColor) !important;
  outline-offset: 3px !important;
  box-shadow: none !important;
}
.mbd-drawn [data-mbd] { background: none !important; }
.mbd:not(.mbd-drawn) [data-mbd]:active { filter: brightness(1.12); }
.mbd-off [data-mbd] { cursor: not-allowed; }
</style>

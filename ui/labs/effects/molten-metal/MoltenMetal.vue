<script setup lang="ts">
import { computed, onUpdated, ref, useTemplateRef, watch } from 'vue'
import { useMoltenMetal, type MoltenMetalBurst, type MoltenMetalOrigin, type MoltenMetalPreset } from './useMoltenMetal'
import type { LiquidName } from './liquids'

const props = withDefaults(defineProps<{
  liquid?: LiquidName
  /** One CSS colour instead of a named liquid */
  color?: string
  /** Two CSS colours: what it mirrors from above and from below; goes before `color` */
  colors?: string[]
  /** CSS colour of what it lies on, which the rim mirrors; defaults to `--ui-bg` */
  page?: string
  /** How deep a press goes and how long the waves run */
  preset?: MoltenMetalPreset
  /** Depth of the press and height of the waves, 0–2 */
  intensity?: number
  /** Sends a ring through it whenever this value changes */
  triggerOn?: unknown
  /** Selector inside the slot of the element that becomes liquid; defaults to the first element */
  target?: string
  /** Repeats the same drift of the reflections */
  seed?: number
  disabled?: boolean
}>(), {
  liquid: 'mercury',
  color: undefined,
  colors: undefined,
  page: undefined,
  preset: 'calm',
  intensity: 1,
  triggerOn: undefined,
  target: undefined,
  seed: undefined,
  disabled: false,
})

const emit = defineEmits<{ start: [], end: [] }>()

const root = useTemplateRef<HTMLElement>('root')
const canvas = ref<HTMLCanvasElement | null>(null)

function targetEl() {
  const el = root.value
  if (!el) return null
  const found = props.target ? el.querySelector<HTMLElement>(props.target) : null
  const first = el.firstElementChild
  return found ?? (first instanceof HTMLElement && first !== canvas.value ? first : null)
}

const { trigger: fire, press, lift, stir, refit, active } = useMoltenMetal(canvas, targetEl, computed(() => ({
  liquid: props.liquid,
  color: props.color,
  colors: props.colors,
  page: props.page,
  preset: props.preset,
  intensity: props.intensity,
  seed: props.seed,
  disabled: props.disabled,
})))

const on = (e: Event) => !!targetEl()?.contains(e.target as Node)

function onPointerdown(e: PointerEvent) {
  if (!e.button && on(e)) press({ x: e.clientX, y: e.clientY })
}

function onPointerover(e: PointerEvent) {
  const from = e.relatedTarget as Node | null
  if (e.pointerType === 'mouse' && on(e) && !targetEl()?.contains(from)) stir({ x: e.clientX, y: e.clientY })
}

function onKeydown(e: KeyboardEvent) {
  if (!e.repeat && e.target === targetEl() && (e.key === ' ' || e.key === 'Enter')) press()
}

function trigger(origin?: MoltenMetalOrigin, burst?: MoltenMetalBurst) {
  fire(origin, burst)
}

watch(() => props.triggerOn, () => trigger())
watch(() => props.target, refit, { flush: 'post' })
watch(active, (now) => {
  if (now) emit('start')
  else emit('end')
})
onUpdated(refit)

defineExpose({ trigger })
</script>

<template>
  <span
    ref="root"
    class="mmt relative isolate inline-flex"
    :class="disabled && 'mmt-off'"
    @pointerdown.capture="onPointerdown"
    @pointerup="lift"
    @pointercancel="lift"
    @pointerleave="lift"
    @pointerover="onPointerover"
    @keydown.capture="onKeydown"
    @keyup="lift"
    @focusout="lift"
  >
    <slot />
    <canvas ref="canvas" width="0" height="0" aria-hidden="true" class="pointer-events-none absolute -z-10 max-w-none" />
  </span>
</template>

<style>
.mmt [data-mmt] {
  background: none !important;
  border-color: transparent !important;
  box-shadow: none !important;
  color: var(--mmt-ink, #0d0f12) !important;
  /* The text turns at once, at the moment the surface suits both its colours */
  transition-property: opacity, scale, rotate, translate, transform;
}
.mmt [data-mmt]:focus-visible { outline: 2px solid var(--ui-bg-inverted, currentColor); outline-offset: 4px; }
.mmt [data-mmt="plain"] {
  background: linear-gradient(#0000 2%, #fff7 9% 20%, #0000 30% 72%, #0004 84%, #0000 95%), var(--mmt-plain) !important;
  box-shadow: inset 0 0 0 1px #0004, 0 3px 8px #0003 !important;
}
.mmt [data-mmt="plain"]:active { filter: brightness(.94); }
.mmt-off canvas { opacity: .6; filter: saturate(.5); }
</style>

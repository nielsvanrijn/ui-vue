<script lang="ts">
import { useChrysanthemumFireworks } from './engine-chrysanthemum'
import { useColourWaveFireworks } from './engine-colour-wave'
import { useWillowFireworks } from './engine-willow'
import { useFireworks } from './useFireworks'

/** The engines, each with the room around the element it was designed for */
const ENGINES = {
  'peony': { use: useFireworks, spread: 120 },
  'chrysanthemum': { use: useChrysanthemumFireworks, spread: 120 },
  'willow': { use: useWillowFireworks, spread: 160 },
  'colour-wave': { use: useColourWaveFireworks, spread: 160 },
}

export type FireworksEngine = keyof typeof ENGINES
const NAMES = Object.keys(ENGINES) as FireworksEngine[]
</script>

<script setup lang="ts">
import { computed, ref, useTemplateRef, watch, type Ref, type VNodeRef } from 'vue'
import type { FireworksBurst, FireworksOrigin, FireworksPreset } from './useFireworks'

const props = withDefaults(defineProps<{
  /** Fires whenever this value changes, e.g. the value bound to the child's v-model */
  triggerOn?: unknown
  /** Preset for `triggerOn` and for `trigger()` calls without one */
  preset?: FireworksPreset
  /** Any CSS colour; defaults to the theme's primary */
  color?: string
  /** Colours for the celebrate preset's bursts; defaults to `color` and the theme's warning, success and error */
  palette?: string[]
  /** Number of stars and size of the bursts, 0–2 */
  intensity?: number
  /** Room in px around the element for the fireworks; they burst in the room above it. Defaults to each engine's own */
  spread?: number
  /** Engine that draws the fireworks; `random` picks another one for every trigger */
  engine?: FireworksEngine | 'random'
  /** Selector inside the slot to launch from; defaults to the first element */
  target?: string
  /**
   * Selector of an SVG path in the slot that is the element's real shape, for the light `colour-wave` throws on it.
   * Without one that follows the element's box; `false` keeps the element unlit
   */
  outline?: string | false
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  preset: 'rocket',
  color: 'var(--ui-primary)',
  palette: undefined,
  intensity: 1,
  spread: undefined,
  engine: 'random',
  target: undefined,
  outline: undefined,
  disabled: false,
})

const emit = defineEmits<{ start: [], end: [] }>()

const root = useTemplateRef<HTMLElement>('root')

function targetEl() {
  const el = root.value
  if (!el) return null
  const found = props.target ? el.querySelector<HTMLElement>(props.target) : null
  return found ?? (el.firstElementChild instanceof HTMLElement ? el.firstElementChild : el)
}

function outlineEl() {
  if (!props.outline) return props.outline === false ? false : undefined
  return root.value?.querySelector<SVGPathElement>(props.outline) ?? undefined
}

const options = computed(() => ({ color: props.color, palette: props.palette, intensity: props.intensity }))

// One canvas per engine, stacked in the same box; an idle canvas is 0×0
const canvases = Object.fromEntries(NAMES.map(name => [name, ref<HTMLCanvasElement | null>(null)])) as Record<FireworksEngine, Ref<HTMLCanvasElement | null>>
const engines = Object.fromEntries(NAMES.map(name => [name, ENGINES[name].use(canvases[name], targetEl, options)])) as Record<FireworksEngine, ReturnType<typeof useFireworks>>
const active = computed(() => NAMES.some(name => engines[name].active.value))

const canvasRef = (name: FireworksEngine): VNodeRef => (el) => {
  canvases[name].value = el instanceof HTMLCanvasElement ? el : null
}

function room(name: FireworksEngine) {
  const s = props.spread ?? ENGINES[name].spread
  return { inset: `-${s}px`, width: `calc(100% + ${s * 2}px)`, height: `calc(100% + ${s * 2}px)` }
}

let last: FireworksEngine | undefined
function pick(): FireworksEngine {
  if (props.engine !== 'random') return props.engine
  const pool = NAMES.filter(name => name !== last)
  last = pool[Math.floor(Math.random() * pool.length)]!
  return last
}

// Where the last press landed, so a v-model change launches from under the pointer
let press: (FireworksOrigin & { at: number }) | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
}

function trigger(origin?: FireworksOrigin, burst?: FireworksBurst) {
  if (props.disabled) return
  const recent = press && performance.now() - press.at < 800 ? press : undefined
  engines[pick()].trigger(origin ?? recent, { preset: props.preset, outline: outlineEl(), ...burst })
}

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
      v-for="name in NAMES"
      :key="name"
      :ref="canvasRef(name)"
      :data-engine="name"
      width="0"
      height="0"
      aria-hidden="true"
      class="pointer-events-none absolute z-10"
      :style="room(name)"
    />
  </span>
</template>

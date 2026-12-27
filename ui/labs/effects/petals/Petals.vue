<script lang="ts">
import { useBlossomPetals } from './engine-blossom'
import { useRosePetals } from './engine-rose'

const ENGINES = {
  blossom: useBlossomPetals,
  rose: useRosePetals,
}

export type PetalsEngine = keyof typeof ENGINES
const NAMES = Object.keys(ENGINES) as PetalsEngine[]
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch, type Ref, type VNodeRef } from 'vue'
import type { PetalsBurst, PetalsOrigin, PetalsPreset } from './stage'

const props = withDefaults(defineProps<{
  /** Fires `preset` whenever this value changes, e.g. the value bound to the child's v-model */
  triggerOn?: unknown
  /** Preset fired by `triggerOn` and by trigger() without one */
  preset?: PetalsPreset
  /** Any CSS colour */
  color?: string
  /** Amount of flowers, 0–2 */
  intensity?: number
  /** Room in px around the element for what drifts away */
  spread?: number
  /** A loose piece on the wind now and then while on screen, 0–1 */
  breeze?: number
  /** A bloom stays open until it is scattered or released, or until this turns false */
  hold?: boolean
  /** What grows: cherry `blossom` or a climbing `rose`; `random` picks another one for every bloom */
  engine?: PetalsEngine | 'random'
  /** Selector inside the slot whose outline carries the effect; defaults to the first element */
  target?: string
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  preset: 'bloom',
  color: undefined,
  intensity: 1,
  spread: 130,
  breeze: 0,
  hold: false,
  engine: 'random',
  target: undefined,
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

const options = computed(() => ({ color: props.color, intensity: props.intensity, hold: props.hold }))

// One canvas per engine, stacked in the same box; an idle canvas is 0×0
const canvases = Object.fromEntries(NAMES.map(name => [name, ref<HTMLCanvasElement | null>(null)])) as Record<PetalsEngine, Ref<HTMLCanvasElement | null>>
const engines = Object.fromEntries(NAMES.map(name => [name, ENGINES[name](canvases[name], targetEl, options)])) as Record<PetalsEngine, ReturnType<typeof useBlossomPetals>>
const active = computed(() => NAMES.some(name => engines[name].active.value))

const canvasRef = (name: PetalsEngine): VNodeRef => (el) => {
  canvases[name].value = el instanceof HTMLCanvasElement ? el : null
}

// The engine of the last pick; a held or still open bloom keeps it until it is scattered or released
const last = ref<PetalsEngine>(NAMES[0]!)
let held = false
function pick(preset: PetalsPreset): PetalsEngine {
  if (props.engine !== 'random') return props.engine
  if (held || (preset === 'scatter' && engines[last.value].active.value)) return last.value
  const pool = NAMES.filter(name => name !== last.value)
  last.value = pool[Math.floor(Math.random() * pool.length)]!
  return last.value
}

// Where the last press landed, so a v-model change starts under the pointer
let press: (PetalsOrigin & { at: number }) | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
}

function trigger(origin?: PetalsOrigin, burst?: PetalsBurst) {
  if (props.disabled) return
  const recent = press && performance.now() - press.at < 800 ? press : undefined
  const preset = burst?.preset ?? props.preset
  const name = pick(preset)
  if (preset === 'bloom') held = !!(burst?.hold ?? props.hold)
  else if (preset === 'scatter') held = false
  engines[name].trigger(origin ?? recent, { preset: props.preset, ...burst })
}

function release() {
  held = false
  for (const name of NAMES) engines[name].release()
}

const visible = ref(false)
let observer: IntersectionObserver | undefined
onMounted(() => {
  // Random starts anywhere, and the breeze goes with the last pick
  if (props.engine === 'random') last.value = NAMES[Math.floor(Math.random() * NAMES.length)]!
  observer = new IntersectionObserver(([entry]) => {
    visible.value = !!entry?.isIntersecting
  })
  if (root.value) observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())

const breezer = computed(() => props.engine === 'random' ? last.value : props.engine)
watch(() => [props.breeze, props.disabled, visible.value, props.color, breezer.value] as const, ([level, disabled, shown, , on]) => {
  for (const name of NAMES) engines[name].setBreeze(name === on && !disabled && shown ? level : 0)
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
      v-for="name in NAMES"
      :key="name"
      :ref="canvasRef(name)"
      :data-engine="name"
      width="0"
      height="0"
      aria-hidden="true"
      class="pointer-events-none absolute z-10"
      :style="{ inset: `-${spread}px`, width: `calc(100% + ${spread * 2}px)`, height: `calc(100% + ${spread * 2}px)` }"
    />
  </span>
</template>

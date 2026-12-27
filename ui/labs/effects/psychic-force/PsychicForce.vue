<script lang="ts">
import { useDustPsychicForce } from './engine-dust'
import { useLensPsychicForce } from './engine-lens'
import type { PsychicPreset } from './field'

const ENGINES = { lens: useLensPsychicForce, dust: useDustPsychicForce }

export type PsychicEngine = keyof typeof ENGINES
const NAMES = Object.keys(ENGINES) as PsychicEngine[]

/** The engine each preset looks best in; the aura is drawn by `dust` */
const BY_PRESET: Record<PsychicPreset, PsychicEngine> = { focus: 'lens', lift: 'dust', pulse: 'dust' }
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch, type Ref, type VNodeRef } from 'vue'
import type { PsychicBurst, PsychicOrigin } from './field'

const props = withDefaults(defineProps<{
  /** Fires `preset` whenever this value changes, e.g. the value bound to the child's v-model */
  triggerOn?: unknown
  /** Preset fired by `triggerOn` and by trigger() without one */
  preset?: PsychicPreset
  /** Any CSS colour */
  color?: string
  /** Strength of the force and amount of light, 0–2 */
  intensity?: number
  /** Room in px around the element for the force */
  spread?: number
  /** A living aura on the outline while above 0, up to 1 */
  aura?: number
  /** Engine that draws the force; `auto` picks the one made for each preset */
  engine?: PsychicEngine | 'auto'
  /** Selector inside the slot whose outline carries the effect; defaults to the first element */
  target?: string
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  preset: 'pulse',
  color: '#8b5cf6',
  intensity: 1,
  spread: 84,
  aura: 0,
  engine: 'auto',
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

const options = computed(() => ({ color: props.color, intensity: props.intensity }))

// One canvas per engine, stacked in the same box; an idle canvas is 0×0
const canvases = Object.fromEntries(NAMES.map(name => [name, ref<HTMLCanvasElement | null>(null)])) as Record<PsychicEngine, Ref<HTMLCanvasElement | null>>
const engines = Object.fromEntries(NAMES.map(name => [name, ENGINES[name](canvases[name], targetEl, options)])) as Record<PsychicEngine, ReturnType<typeof useLensPsychicForce>>
const active = computed(() => NAMES.some(name => engines[name].active.value))

const canvasRef = (name: PsychicEngine): VNodeRef => (el) => {
  canvases[name].value = el instanceof HTMLCanvasElement ? el : null
}

const pick = (preset: PsychicPreset) => props.engine === 'auto' ? BY_PRESET[preset] : props.engine

// Where the last press landed, so a v-model change acts from under the pointer
let press: (PsychicOrigin & { at: number }) | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
}

function trigger(origin?: PsychicOrigin, burst?: PsychicBurst) {
  if (props.disabled) return
  const recent = press && performance.now() - press.at < 800 ? press : undefined
  const preset = burst?.preset ?? props.preset
  engines[pick(preset)].trigger(origin ?? recent, { ...burst, preset })
}

function release() {
  for (const name of NAMES) engines[name].release()
}

// The aura only lives while the element is on screen
const visible = ref(false)
let observer: IntersectionObserver | undefined
onMounted(() => {
  observer = new IntersectionObserver(([entry]) => {
    visible.value = !!entry?.isIntersecting
  })
  if (root.value) observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())

watch(() => [props.aura, props.disabled, visible.value, props.color, props.engine] as const, ([level, disabled, shown, , engine]) => {
  const owner = engine === 'auto' ? 'dust' : engine
  for (const name of NAMES) engines[name].setAura(name === owner && !disabled && shown ? level : 0)
})
watch(() => props.triggerOn, () => trigger())
watch(() => props.disabled, off => off && release())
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

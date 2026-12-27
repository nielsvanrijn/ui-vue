<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { SPARKS_ENGINES, useElectric, type SparksEngine } from './useElectric'
import type { SparksBurst, SparksOrigin } from './useSparks'

const props = withDefaults(defineProps<{
  /** Fires a burst whenever this value changes, e.g. the value bound to the child's v-model */
  triggerOn?: unknown
  /** Any CSS colour; defaults to the theme's primary */
  color?: string
  /** Number of sparks and arcs, 0–2 */
  intensity?: number
  /** Room in px around the element for sparks to fly into; defaults to each engine's own */
  spread?: number
  /** Selector inside the slot whose outline carries the effect; defaults to the first element */
  target?: string
  /** Engine that draws the bursts; `random` picks another one for every trigger */
  engine?: SparksEngine | 'random'
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  color: 'var(--ui-primary)',
  intensity: 1,
  spread: undefined,
  target: undefined,
  engine: 'random',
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

const { trigger: fire, next, canvasRef, room, active } = useElectric(
  targetEl,
  computed(() => ({ color: props.color, intensity: props.intensity })),
  computed(() => ({ engine: props.engine, spread: props.spread })),
)

// Where the last press landed, so a v-model change bursts from under the pointer
let press: (SparksOrigin & { at: number }) | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
}

function trigger(origin?: SparksOrigin, burst?: SparksBurst) {
  if (props.disabled) return
  const recent = press && performance.now() - press.at < 800 ? press : undefined
  next()
  fire(origin ?? recent, burst)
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
      v-for="name in SPARKS_ENGINES"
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

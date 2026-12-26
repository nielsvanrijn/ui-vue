<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useSparks, type SparksOrigin } from './useSparks'

const props = withDefaults(defineProps<{
  /** Fires a burst whenever this value changes, e.g. the value bound to the child's v-model */
  triggerOn?: unknown
  /** Any CSS colour; defaults to the theme's primary */
  color?: string
  /** Number of sparks and arcs, 0–2 */
  intensity?: number
  /** Room in px around the element for sparks to fly into */
  spread?: number
  /** Selector inside the slot whose outline carries the effect; defaults to the first element */
  target?: string
  /** Play a short crackle (only after the user has interacted with the page) */
  sound?: boolean
  disabled?: boolean
}>(), {
  triggerOn: undefined,
  color: 'var(--ui-primary)',
  intensity: 1,
  spread: 56,
  target: undefined,
  sound: false,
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

const { trigger: fire, active } = useSparks(canvas, targetEl, computed(() => ({
  color: props.color,
  intensity: props.intensity,
  sound: props.sound,
})))

// Where the last press landed, so a v-model change bursts from under the pointer
let press: (SparksOrigin & { at: number }) | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
}

function trigger(origin?: SparksOrigin) {
  if (props.disabled) return
  const recent = press && performance.now() - press.at < 800 ? press : undefined
  fire(origin ?? recent)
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
      ref="canvas"
      width="0"
      height="0"
      aria-hidden="true"
      class="pointer-events-none absolute z-10"
      :style="{ inset: `-${spread}px`, width: `calc(100% + ${spread * 2}px)`, height: `calc(100% + ${spread * 2}px)` }"
    />
  </span>
</template>

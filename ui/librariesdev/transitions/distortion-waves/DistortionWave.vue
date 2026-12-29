<script lang="ts">
import type { ComponentPublicInstance, CSSProperties } from 'vue'
import type { PlayOptions, SourceLike, WaveOptions } from './controller'

/** An element, a component, a rectangle in the wave's own CSS pixels, or a function that returns one of these */
export type WaveSource = SourceLike | ComponentPublicInstance | (() => SourceLike | ComponentPublicInstance)

export interface WavePlayOptions extends Omit<PlayOptions, 'source'> { source?: WaveSource }

export interface DistortionWaveProps extends Omit<WaveOptions, 'source' | 'onFinish'> { source?: WaveSource }

// The objects keep their identity, so Vue never writes over what the controller sets on the layers
const LAYER: CSSProperties = { gridArea: '1 / 1', minWidth: 0, minHeight: 0, isolation: 'isolate' }
const LAYER_HIDDEN: CSSProperties = { ...LAYER, opacity: 0, pointerEvents: 'none' }

function resolveSource(given: WaveSource): SourceLike {
  const source = typeof given === 'function' ? given() : given
  return source && '$el' in source ? source.$el as Element : source
}
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue'
import { WaveController } from './controller'

const props = withDefaults(defineProps<DistortionWaveProps>(), {
  revealed: undefined,
  type: undefined,
  source: undefined,
  focus: undefined,
  waveStyle: undefined,
  palette: undefined,
  appearance: undefined,
  scale: undefined,
  cornerRadius: undefined,
  scrub: undefined,
  capture: undefined,
  live: undefined,
  prewarm: undefined,
  resolution: undefined,
  reducedMotion: undefined,
})

const emit = defineEmits<{
  /** A wave has ended, with the view now showing; not for one that was turned around */
  finish: [revealed: boolean]
}>()

const slots = defineSlots<{
  /** The view that shows first; give it an opaque background */
  default?: () => unknown
  /** The view the wave leaves behind; without it the wave passes over the first view */
  revealed?: () => unknown
  /** Stays live and unbent above the wave, over both views */
  overlay?: () => unknown
}>()

const root = useTemplateRef<HTMLDivElement>('root')
const first = useTemplateRef<HTMLDivElement>('first')
const second = useTemplateRef<HTMLDivElement>('second')
const controller = shallowRef<WaveController | null>(null)
const startRevealed = !!props.revealed

function update() {
  const c = controller.value
  if (!c) return
  c.setRevealedLayer(second.value)
  c.update({
    ...props,
    source: resolveSource(props.source),
    onFinish: revealed => emit('finish', revealed),
  })
}

onMounted(() => {
  controller.value = new WaveController(root.value!, first.value!, second.value)
  update()
})
watch([() => ({ ...props }), second], update, { flush: 'post' })
onBeforeUnmount(() => {
  controller.value?.destroy()
  controller.value = null
})

defineExpose({
  /** Runs the wave from the start */
  play(options?: WavePlayOptions) {
    controller.value?.play(options && 'source' in options ? { ...options, source: resolveSource(options.source) } : options as PlayOptions | undefined)
  },
  /** Runs it back to the first view */
  reverse: () => controller.value?.reverse(),
  /** Straight back to the first view, with no wave */
  reset: () => controller.value?.reset(),
  /** Pictures the element now, so the next wave starts with its lens */
  prepare: () => controller.value?.prepare() ?? Promise.resolve(),
  element: root,
  controller,
})
</script>

<template>
  <div ref="root" class="grid isolate" data-distortion-wave="">
    <div ref="first" data-dw-layer="content" :style="slots.revealed && startRevealed ? LAYER_HIDDEN : LAYER">
      <slot />
    </div>
    <div v-if="slots.revealed" ref="second" data-dw-layer="revealed" :style="startRevealed ? LAYER : LAYER_HIDDEN">
      <slot name="revealed" />
    </div>
    <div v-if="slots.overlay" data-dw-layer="overlay" data-dw-skip="" class="ldw-overlay">
      <slot name="overlay" />
    </div>
  </div>
</template>

<style>
/* Above the canvas (z-index 1); only what is put in it takes clicks */
.ldw-overlay { position: relative; z-index: 2; grid-area: 1 / 1; min-width: 0; min-height: 0; pointer-events: none; }
:where(.ldw-overlay) > * { pointer-events: auto; }
</style>

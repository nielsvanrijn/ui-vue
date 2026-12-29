<script lang="ts">
import type { MetalFxPreset, MetalFxReflectionTarget, MetalFxTheme } from './types'
import { drawInnerShadow, FIGMA_INNER_SHADOW, METAL_TEXT_DEFAULTS } from './engine/textRim'
import type { TextInnerShadow } from './engine/textRim'

export interface MetalTextProps {
  /** CSS `font` shorthand, such as `500 24px/1.2 Inter`; without it the classes on the text decide */
  font?: string
  /** Colour under the metal; without it the classes on the text decide */
  color?: string
  /** 0–1 */
  strength?: number
  theme?: MetalFxTheme
  preset?: MetalFxPreset
  paused?: boolean
  reflectionTargets?: ReadonlyArray<MetalFxReflectionTarget>
  /** Light rim along the top inside edge of the glyphs; `null` leaves it out */
  innerShadow?: TextInnerShadow | null
  /** Halo on the glyphs */
  glow?: boolean
  /** Multiplies the glow when `glow` is on */
  glowGain?: number
  /** How much metal shows over the colour, times `strength` */
  metalOpacity?: number
  /** Zoom of the metal inside the glyphs */
  shaderScale?: number
}
</script>

<script setup lang="ts">
import { computed, onMounted, useTemplateRef, watch } from 'vue'
import { paintTextRun } from './engine/textMask'
import type { MaskFn } from './engine/renderer/core'
import MetalFx from './MetalFx.vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<MetalTextProps>(), {
  font: undefined,
  color: undefined,
  strength: 1,
  theme: 'auto',
  preset: 'chromatic',
  paused: false,
  reflectionTargets: undefined,
  innerShadow: () => FIGMA_INNER_SHADOW,
  glow: false,
  glowGain: METAL_TEXT_DEFAULTS.glowGain,
  metalOpacity: METAL_TEXT_DEFAULTS.metalOpacity,
  shaderScale: METAL_TEXT_DEFAULTS.shaderScale,
})

defineSlots<{
  /** Plain text on one line */
  default?: () => unknown
}>()

const fx = useTemplateRef<InstanceType<typeof MetalFx>>('fx')
const text = useTemplateRef<HTMLSpanElement>('text')
const root = computed(() => fx.value?.element ?? null)

const mask: MaskFn = (ctx, _w, _h, dpr) => {
  if (root.value && text.value) paintTextRun(ctx, root.value, text.value, dpr)
}

/** A canvas over the metal and the glow, drawn again when the fonts land or the text changes */
function attachRim(host: HTMLElement, el: HTMLElement, shadow: TextInnerShadow) {
  const canvas = document.createElement('canvas')
  canvas.className = 'metal-fx-text-rim'
  canvas.setAttribute('aria-hidden', 'true')
  host.append(canvas)

  let alive = true
  const draw = () => {
    if (alive) drawInnerShadow(canvas, host, el, shadow)
  }
  draw()
  document.fonts?.ready.then(draw)
  const resize = new ResizeObserver(draw)
  resize.observe(host)
  const changes = new MutationObserver(draw)
  changes.observe(el, { childList: true, characterData: true, subtree: true, attributes: true })

  let density: MediaQueryList | undefined
  const watchDensity = () => {
    density?.removeEventListener('change', onDensity)
    density = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`)
    density.addEventListener('change', onDensity)
  }
  const onDensity = () => {
    draw()
    watchDensity()
  }
  watchDensity()

  return () => {
    alive = false
    resize.disconnect()
    changes.disconnect()
    density?.removeEventListener('change', onDensity)
    canvas.remove()
  }
}

onMounted(() => {
  watch([root, text, () => fx.value?.supported, () => props.innerShadow], ([host, el, supported, shadow], _, onCleanup) => {
    if (host && el && supported && shadow) onCleanup(attachRim(host, el, shadow))
  }, { immediate: true, flush: 'post' })
})

defineExpose({ element: root })
</script>

<template>
  <MetalFx
    ref="fx"
    v-bind="{ ...$attrs, class: undefined }"
    data-mfx-bare=""
    :theme="theme"
    :preset="preset"
    :paused="paused"
    :strength="strength * metalOpacity"
    :glow-gain="glowGain"
    :disable-glow="!glow"
    :mask="mask"
    :reflection-targets="reflectionTargets"
    :shader-scale="shaderScale"
    :border-radius="4"
  >
    <span ref="text" class="metal-fx-text" :class="$attrs.class" :style="{ font, color }"><slot /></span>
  </MetalFx>
</template>

<style>
/* The metal is painted glyph for glyph on the live text, so the text keeps the canvas's own spacing */
.metal-fx-text { letter-spacing: 0; white-space: nowrap; }
.metal-fx-text-rim { position: absolute; top: 0; left: 0; z-index: 8; pointer-events: none; }
</style>

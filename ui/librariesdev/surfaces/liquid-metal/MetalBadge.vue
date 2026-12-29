<script lang="ts">
import type { MetalFxPreset, MetalFxReflectionTarget, MetalFxTheme } from './types'

/** The white core under the label: solid radius, ramp and ellipse size in %, opacity 0–1 */
export interface MetalBadgeCore { r: number, blur: number, a: number, size: number }

export interface MetalBadgeProps {
  /** 0–1 */
  strength?: number
  theme?: MetalFxTheme
  preset?: MetalFxPreset
  paused?: boolean
  /** Multiplies the size: 45×25 px at 1 */
  scale?: number
  reflectionTargets?: ReadonlyArray<MetalFxReflectionTarget>
  /** How much metal shows over the white fill, times `strength` */
  metalOpacity?: number
  /** Zoom of the metal */
  shaderScale?: number
  core?: MetalBadgeCore
  /** White wash from the top, 0–1 */
  gradient?: number
  /** White glow along the inside, 0–1 */
  glow?: number
  textColor?: string
}

export const METAL_BADGE_DEFAULTS = Object.freeze({
  metalOpacity: 0.8,
  shaderScale: 1.6,
  core: Object.freeze({ r: 46, blur: 100, a: 0.94, size: 49 }),
  gradient: 0,
  glow: 0.41,
})

const RADIUS = 55.556
const W = 45
const H = 25
</script>

<script setup lang="ts">
import { computed } from 'vue'
import type { CSSProperties } from 'vue'
import type { MaskFn } from './engine/renderer/core'
import MetalFx from './MetalFx.vue'

const props = withDefaults(defineProps<MetalBadgeProps>(), {
  strength: 1,
  theme: 'auto',
  preset: 'chromatic',
  paused: false,
  scale: 1,
  reflectionTargets: undefined,
  metalOpacity: METAL_BADGE_DEFAULTS.metalOpacity,
  shaderScale: METAL_BADGE_DEFAULTS.shaderScale,
  core: () => METAL_BADGE_DEFAULTS.core,
  gradient: METAL_BADGE_DEFAULTS.gradient,
  glow: METAL_BADGE_DEFAULTS.glow,
  textColor: '#323232',
})

defineSlots<{
  /** The label; "New" when left out */
  default?: () => unknown
}>()

// The metal covers the whole pill, not only a ring
const mask: MaskFn = (ctx, w, h, dpr) => {
  ctx.beginPath()
  ctx.roundRect(0, 0, w, h, RADIUS * dpr)
  ctx.fill()
}

const px = (n: number) => `${n * props.scale}px`
const box = computed<CSSProperties>(() => ({ minWidth: px(W), height: px(H), borderRadius: px(RADIUS) }))
const coreStyle = computed<CSSProperties>(() => {
  const { r, blur, a, size } = props.core
  return {
    background: `radial-gradient(ellipse ${size}% ${size}% at 50% 50%, #fff ${r}%, rgba(255,255,255,0) ${Math.min(100, r + blur)}%)`,
    opacity: a,
  }
})
const shine = computed<CSSProperties>(() => {
  const inner = `inset 0 0 ${px(8.333)} rgba(255,255,255,${props.glow})`
  return {
    background: `linear-gradient(rgba(255,255,255,${props.gradient}), rgba(255,255,255,0))`,
    boxShadow: `${inner}, ${inner}, inset 0 0 0 ${px(0.833)} rgba(255,255,255,0.5), inset 0 ${px(0.833)} rgba(255,255,255,0.78)`,
  }
})
const label = computed<CSSProperties>(() => ({
  height: px(H),
  padding: `0 ${px(8)}`,
  font: `600 ${px(12.222)}/1.4 Inter, sans-serif`,
  color: props.textColor,
}))
</script>

<template>
  <MetalFx
    :theme="theme"
    :preset="preset"
    :paused="paused"
    :strength="strength * metalOpacity"
    :shader-scale="shaderScale"
    :mask="mask"
    glow-mode="ring"
    :reflection-targets="reflectionTargets"
    :border-radius="RADIUS * scale"
    class="metal-fx-badge"
  >
    <span class="metal-fx-badge-box" :style="box">
      <span class="metal-fx-badge-layer" aria-hidden="true" :style="coreStyle" />
      <span class="metal-fx-badge-layer" aria-hidden="true" :style="shine" />
      <span class="metal-fx-badge-label" :style="label"><slot>New</slot></span>
    </span>
  </MetalFx>
</template>

<style>
.metal-fx-root.metal-fx-badge { background: #fff; }
.metal-fx-badge-box { position: relative; display: block; }
/* Without WebGL 2 there is no root to paint the pill */
.metal-fx-fallback .metal-fx-badge-box { background: #fff; }
.metal-fx-badge-layer { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; }
.metal-fx-badge-label { position: relative; display: flex; align-items: center; justify-content: center; box-sizing: border-box; letter-spacing: 0; white-space: nowrap; }
</style>

<script lang="ts">
import type { CSSProperties } from 'vue'
import type { GlowHandles, GlowOptions } from './engine/glow/glow'
import type { MetalFxInstance } from './engine/renderer/core'
import type { RimHandles } from './engine/rim'
import type { MetalFxProps } from './types'
import { attachCursorLight, detachCursorLight } from './engine/cursor/light'
import { subscribeGlowConfig } from './engine/glow/config'
import { carryGlowState, injectGlow, updateGlow, updateGlowMask } from './engine/glow/glow'
import { addReflectionTarget, paintReflections, removeReflectionTarget } from './engine/reflection/paint'
import { scheduleReflectionPaint } from './engine/reflection/reflectionScheduler'
import { CIRCLE_SHADER_SCALE, isMetalFxSupported, PILL_SHADER_SCALE } from './engine/renderer/core'
import {
  createInstance,
  destroyInstance,
  redrawInstance,
  refreshInstanceDpr,
  registerGlowInstance,
  setGlowCallback,
  setInstanceVisible,
  setSharedPreset,
  unregisterGlowInstance,
  updateInstance,
} from './engine/renderer/loop'
import { injectRim, removeRim, RIM_DEFAULTS, updateRim } from './engine/rim'
import { resolveReflectionTargets } from './types'

type Mode = 'dark' | 'light'
interface Box { cssWidth: number, cssHeight: number, cornerRadius: number }

// The shared loop asks for one glow update per instance through this map
const glows = new Map<MetalFxInstance, { handles: GlowHandles, mode: () => Mode }>()
setGlowCallback((inst, now) => {
  const glow = glows.get(inst)
  return glow ? updateGlow(glow.handles, inst, now, inst.opacityMul * inst.glowGain, glow.mode()) : false
})

const DARK = '(prefers-color-scheme: dark)'
const clamp = (n: number) => Math.min(1, Math.max(0, n))
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<MetalFxProps>(), {
  variant: 'button',
  preset: 'chromatic',
  theme: 'auto',
  strength: 1,
  glowGain: 1,
  paused: false,
  borderRadius: undefined,
  normalizeHostStyles: true,
  reflectionTargets: undefined,
  disableGlow: false,
  innerShadow: undefined,
  shaderScale: undefined,
  ringCssPx: undefined,
  scale: 1,
  mask: undefined,
  glowMode: 'mask',
})

defineSlots<{
  /** One element: the button, link or icon that gets the ring */
  default?: () => unknown
}>()

const root = useTemplateRef<HTMLDivElement>('root')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const glowHost = useTemplateRef<HTMLDivElement>('glowHost')
const rimHost = useTemplateRef<HTMLDivElement>('rimHost')
const content = useTemplateRef<HTMLDivElement>('content')

const supported = ref(true)
const ready = ref(false)
const radius = ref<number>()
const autoMode = ref<Mode>('dark')
const mode = computed<Mode>(() => props.theme === 'auto' ? autoMode.value : props.theme)
const shape = computed(() => props.variant === 'circle' ? 'circle' : 'pill')

const rootStyle = computed<CSSProperties>(() => supported.value
  ? {
      '--mfx-strength': String(clamp(props.strength)),
      'opacity': ready.value ? 1 : 0,
      'visibility': ready.value ? 'visible' : 'hidden',
      'transition': ready.value ? 'opacity 0.15s ease-out' : 'none',
      ...(radius.value !== undefined && { '--mfx-radius': `${radius.value}px`, 'borderRadius': `${radius.value}px` }),
    }
  : {})

let inst: MetalFxInstance | null = null
let glow: GlowHandles | null = null
let rim: RimHandles | null = null
let ownRadius = 0
let stopObserving: (() => void) | undefined
let stopAuto: (() => void) | undefined
let showTimer: ReturnType<typeof setTimeout> | undefined

// ─── Measuring ───────────────────────────────────────────────────────────

function cornerRadius(w: number, h: number) {
  if (shape.value === 'circle') return Math.min(w, h) / 2
  const child = content.value?.firstElementChild
  const own = props.borderRadius ?? ((child && parseFloat(getComputedStyle(child).borderTopLeftRadius)) || ownRadius)
  return Math.min(own, w / 2, h / 2)
}

function measure(): Box {
  const rect = root.value!.getBoundingClientRect()
  const cssWidth = Math.max(1, Math.round(rect.width)), cssHeight = Math.max(1, Math.round(rect.height))
  return { cssWidth, cssHeight, cornerRadius: cornerRadius(cssWidth, cssHeight) }
}

// ─── Layers ──────────────────────────────────────────────────────────────

const metalScale = () => ({
  scale: props.scale,
  shaderScale: props.shaderScale ?? (shape.value === 'circle' ? CIRCLE_SHADER_SCALE : PILL_SHADER_SCALE) * props.scale,
  ringCssPx: props.ringCssPx ?? (shape.value === 'circle' ? 2 : 1) * props.scale,
})
const metalAlpha = () => ({ opacityMul: clamp(props.strength), glowGain: Math.max(0, props.glowGain) })

/** With a mask the glow gets points inside it and the mask as an image, so the halo sits on the metal */
function glowMask({ cssWidth: w, cssHeight: h }: Box): Pick<GlowOptions, 'samplePoints' | 'maskDataUrl'> {
  if (!props.mask || props.glowMode === 'ring') return {}
  const dpr = window.devicePixelRatio || 1
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w * dpr))
  c.height = Math.max(1, Math.round(h * dpr))
  const g = c.getContext('2d')
  if (!g) return {}
  g.fillStyle = '#fff'
  props.mask(g, c.width, c.height, dpr)
  const { data } = g.getImageData(0, 0, c.width, c.height)
  const samplePoints: { x: number, y: number }[] = []
  const step = Math.max(1, Math.round(2 * dpr))
  for (let y = step >> 1; y < c.height; y += step) {
    for (let x = step >> 1; x < c.width; x += step) {
      if (data[(y * c.width + x) * 4 + 3]! > 128) samplePoints.push({ x: x / dpr, y: y / dpr })
    }
  }
  return { samplePoints, maskDataUrl: c.toDataURL('image/png') }
}

function buildGlow(box: Box) {
  if (!inst || !glowHost.value) return
  const before = glow
  glowHost.value.replaceChildren()
  glow = injectGlow(glowHost.value, {
    width: box.cssWidth,
    height: box.cssHeight,
    cornerRadius: box.cornerRadius,
    kind: shape.value,
    scale: props.scale,
    ...glowMask(box),
  })
  if (before) carryGlowState(before, glow)
  glows.set(inst, { handles: glow, mode: () => mode.value })
}

function buildRim(box: Box) {
  removeRim(rim)
  rim = null
  if (!inst || !rimHost.value || !props.innerShadow) return
  rim = injectRim(
    rimHost.value,
    { width: box.cssWidth, height: box.cssHeight, cornerRadius: box.cornerRadius, kind: shape.value, ring: inst.ringCssPx },
    props.innerShadow === true ? RIM_DEFAULTS : { ...RIM_DEFAULTS, ...props.innerShadow },
  )
}

function rebuild() {
  if (!inst) return
  const box = measure()
  buildGlow(box)
  buildRim(box)
}

/** The loop leaves a paused instance alone, so a change has to be drawn by hand */
function redrawPaused() {
  if (inst?.paused && inst.everCopied && canvas.value) redrawInstance(canvas.value)
}

// ─── Reflections ─────────────────────────────────────────────────────────

let lit: { el: HTMLElement, strength: number }[] = []
let litObserver: MutationObserver | undefined

function unlight() {
  litObserver?.disconnect()
  for (const { el } of lit) removeReflectionTarget(el)
  lit = []
  if (inst) inst.onAfterFrame = undefined
}

function light() {
  const next = inst && mode.value === 'dark' ? resolveReflectionTargets(props.reflectionTargets) : []
  if (next.length === lit.length && next.every((t, i) => t.el === lit[i]!.el && t.strength === lit[i]!.strength)) return
  unlight()
  if (!inst || !root.value || !next.length) return
  const anchor = inst, host = root.value
  lit = next
  // Vue sets an element's only text through textContent, which also drops the reflection inside it
  litObserver ??= new MutationObserver(() => {
    const lost = lit.filter(({ el }) => !el.querySelector(':scope > [data-metal-fx-reflection]'))
    for (const { el, strength } of lost) {
      removeReflectionTarget(el)
      addReflectionTarget(el, anchor, host, strength)
    }
    if (lost.length) paintReflections()
  })
  for (const { el, strength } of lit) {
    if (addReflectionTarget(el, anchor, host, strength)) litObserver.observe(el, { childList: true })
  }
  anchor.onAfterFrame = scheduleReflectionPaint
}

// ─── Lifecycle ───────────────────────────────────────────────────────────

function followMode() {
  const query = window.matchMedia(DARK)
  const update = () => {
    const scope = root.value?.closest('.dark, .light')
    autoMode.value = (scope ? scope.classList.contains('dark') : query.matches) ? 'dark' : 'light'
  }
  update()
  query.addEventListener('change', update)
  const classes = new MutationObserver(update)
  classes.observe(document.documentElement, { attributeFilter: ['class'] })
  return () => {
    query.removeEventListener('change', update)
    classes.disconnect()
  }
}

function observe(built: Box) {
  const el = root.value!

  let frame = 0
  const resize = new ResizeObserver(() => {
    frame ||= requestAnimationFrame(() => {
      frame = 0
      if (!inst) return
      const next = measure()
      if ((Object.keys(next) as (keyof Box)[]).every(k => Math.abs(next[k] - built[k]) < 0.5)) return
      built = next
      updateInstance(inst, next)
      radius.value = next.cornerRadius
      buildGlow(next)
      buildRim(next)
      redrawPaused()
    })
  })
  resize.observe(el)

  // Browser zoom changes the pixel ratio but not the box, and a resolution query fires once per change
  let density: MediaQueryList | undefined
  const onDensity = () => {
    if (inst && refreshInstanceDpr(inst)) rebuild()
    watchDensity()
  }
  const watchDensity = () => {
    density?.removeEventListener('change', onDensity)
    density = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`)
    density.addEventListener('change', onDensity)
  }
  watchDensity()

  const visible = new IntersectionObserver((entries) => {
    if (inst) for (const entry of entries) setInstanceVisible(inst, entry.isIntersecting)
  }, { rootMargin: '64px' })
  visible.observe(el)

  const unsubscribe = subscribeGlowConfig((markupChanged) => {
    if (markupChanged) buildGlow(measure())
  })

  return () => {
    cancelAnimationFrame(frame)
    resize.disconnect()
    density?.removeEventListener('change', onDensity)
    visible.disconnect()
    unsubscribe()
  }
}

function start() {
  const box = measure()
  inst = createInstance({
    hostCanvas: canvas.value!,
    ...box,
    kind: shape.value,
    paused: props.paused,
    mask: props.mask ?? null,
    ...metalScale(),
    ...metalAlpha(),
    onComposite: () => {
      if (inst && glow) updateGlowMask(glow, inst.deform)
      if (inst && rim) updateRim(rim, inst.deform)
    },
    onFirstCopy: () => { ready.value = true },
  })
  setSharedPreset(props.preset, mode.value)
  radius.value = box.cornerRadius
  buildGlow(box)
  buildRim(box)
  registerGlowInstance(inst)
  stopObserving = observe(box)
  attachCursorLight()
  light()
  // A context that is lost before the first frame must not keep the element hidden
  showTimer = setTimeout(() => { ready.value = true }, 600)
}

function stop() {
  clearTimeout(showTimer)
  if (!inst) return
  unlight()
  if (stopObserving) detachCursorLight()
  stopObserving?.()
  stopObserving = undefined
  glows.delete(inst)
  unregisterGlowInstance(inst)
  destroyInstance(inst)
  inst = glow = null
}

onMounted(() => {
  if (!isMetalFxSupported()) {
    supported.value = false
    return
  }
  stopAuto = followMode()
  ownRadius = parseFloat(getComputedStyle(root.value!).borderTopLeftRadius) || 0
  try {
    start()
  }
  catch (error) {
    // Too many WebGL contexts, a driver that refuses the shader: the plain element is better than none
    console.warn('MetalFx: shown without the metal,', error)
    stop()
    supported.value = false
  }
})

onBeforeUnmount(() => {
  stopAuto?.()
  stop()
})

watch(shape, () => {
  if (!inst) return
  stop()
  start()
}, { flush: 'post' })

watch([() => props.preset, mode], () => {
  if (!inst) return
  setSharedPreset(props.preset, mode.value)
  if (inst.paused) {
    // Let go of the held frame, so the loop draws one in the new material
    inst.frozen = null
    inst.everCopied = false
    setInstanceVisible(inst, inst.visible)
  }
}, { flush: 'post' })

watch([() => props.borderRadius, mode], () => {
  if (!inst) return
  const next = cornerRadius(inst.cssWidth, inst.cssHeight)
  if (next === inst.cornerRadius) return
  updateInstance(inst, { cornerRadius: next })
  radius.value = next
  rebuild()
  redrawPaused()
}, { flush: 'post' })

watch(() => props.paused, (paused) => {
  if (!inst) return
  updateInstance(inst, { paused })
  // Before the first frame there is nothing to hold yet; the loop draws one and holds that
  if (!inst.everCopied) inst.frozen = null
})

watch([() => props.strength, () => props.glowGain], () => {
  if (!inst) return
  updateInstance(inst, metalAlpha())
  redrawPaused()
})

watch([() => props.shaderScale, () => props.ringCssPx, () => props.scale, () => props.mask, () => props.glowMode], () => {
  if (!inst) return
  updateInstance(inst, { ...metalScale(), mask: props.mask ?? null })
  rebuild()
  redrawPaused()
}, { flush: 'post' })

watch(() => props.innerShadow, () => buildRim(measure()), { deep: true, flush: 'post' })

watch([() => resolveReflectionTargets(props.reflectionTargets), mode], light, { flush: 'post' })

defineExpose({
  element: root,
  /** False without WebGL 2, when only the wrapped element shows */
  supported,
})
</script>

<template>
  <div
    ref="root"
    v-bind="$attrs"
    :class="supported ? 'metal-fx-root' : 'metal-fx-fallback'"
    :style="rootStyle"
    :data-metal-fx-unsupported="supported ? undefined : ''"
    :data-variant="variant"
    :data-shape="shape"
    :data-theme="mode"
    :data-paused="paused || undefined"
    :data-normalize="normalizeHostStyles"
  >
    <template v-if="supported">
      <canvas ref="canvas" class="metal-fx-canvas" aria-hidden="true" />
      <div class="metal-fx-inner" aria-hidden="true" />
      <div v-show="!disableGlow" ref="glowHost" class="metal-fx-glow" aria-hidden="true" />
      <div v-if="innerShadow" ref="rimHost" class="metal-fx-rim" aria-hidden="true" />
    </template>
    <div ref="content" class="metal-fx-content">
      <slot />
    </div>
  </div>
</template>

<style>
.metal-fx-root {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  isolation: isolate;
  overflow: visible;
  background: #272727;
  color: #f8f8f8;
}
.metal-fx-root[data-theme='light'] { background: #fff; color: #1d1d1d; }

/* Inner sheen and outer rim, over the metal and under the content */
.metal-fx-root::before,
.metal-fx-root::after { content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; }
.metal-fx-root::before { z-index: 2; box-shadow: inset 0 0 50px 0 rgba(255, 255, 255, 0.02); }
.metal-fx-root::after { z-index: 4; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.1); }
.metal-fx-root[data-variant='circle']::after { box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.1); }
.metal-fx-root[data-theme='light']::before { box-shadow: inset 0 0 50px 0 rgba(0, 0, 0, 0.02); }
.metal-fx-root[data-theme='light']::after { box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.06); }
.metal-fx-root[data-theme='light'][data-variant='circle']::after { box-shadow: inset 0 0 0 2px rgba(0, 0, 0, 0.06); }

.metal-fx-canvas {
  position: absolute;
  inset: 0;
  z-index: 0;
  display: block;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  pointer-events: none;
}

/* The edge of the hole in the ring; the circle has a dark hairline there */
.metal-fx-inner { position: absolute; inset: 3px; z-index: 1; border-radius: calc(var(--mfx-radius, 20px) - 3px); pointer-events: none; }
.metal-fx-root[data-variant='circle'] .metal-fx-inner { border-radius: var(--mfx-radius, 16px); box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.45); }
.metal-fx-root[data-theme='light'][data-variant='circle'] .metal-fx-inner { box-shadow: 0 0 0 1px rgba(0, 0, 0, 0); }

.metal-fx-glow { position: absolute; inset: 0; z-index: 3; border-radius: inherit; pointer-events: none; }
.metal-fx-rim { position: absolute; inset: 0; z-index: 4; pointer-events: none; }
.metal-fx-glow-svg { position: absolute; inset: 0; z-index: 3; overflow: visible; opacity: 0.7; pointer-events: none; }
/* In light the glow darkens instead, one px outside the box */
.metal-fx-root[data-theme='light'] .metal-fx-glow-svg { inset: -1px; opacity: 0.2746; mix-blend-mode: multiply; filter: saturate(5.355) brightness(0.78); }
.metal-fx-root[data-theme='light'][data-variant='circle'] .metal-fx-glow-svg { filter: saturate(7.5) brightness(0.6); }

.metal-fx-content { position: relative; z-index: 5; display: inline-flex; align-items: center; justify-content: center; width: 100%; pointer-events: none; }
.metal-fx-content > * { pointer-events: auto; }
.metal-fx-root[data-normalize='true'] .metal-fx-content > * {
  background: transparent !important;
  border: 0 !important;
  outline: 0 !important;
  box-shadow: none !important;
}
/* The outline goes with the child's own look, so keyboard focus shows on the ring instead */
.metal-fx-root[data-normalize='true']:has(> .metal-fx-content > :focus-visible) { outline: 2px solid currentColor; outline-offset: 2px; }

/* The bend draws the fill and the rims on the canvas while it runs */
.metal-fx-root[data-mfx-bend] { background: transparent !important; }
.metal-fx-root[data-mfx-bend]::before,
.metal-fx-root[data-mfx-bend]::after { box-shadow: none !important; }

/* Metal text: only the glyphs, with the metal over the live text */
.metal-fx-root[data-mfx-bare] { background: transparent !important; }
.metal-fx-root[data-mfx-bare]::before,
.metal-fx-root[data-mfx-bare]::after { box-shadow: none !important; }
.metal-fx-root[data-mfx-bare] .metal-fx-inner { display: none; }
.metal-fx-root[data-mfx-bare] .metal-fx-canvas { z-index: 6; }
.metal-fx-root[data-mfx-bare] .metal-fx-glow { z-index: 7; }

/* Without WebGL 2: the wrapped element with its own look */
.metal-fx-fallback { display: inline-flex; }
.metal-fx-fallback .metal-fx-content { display: contents; }

[data-metal-fx-reflect-host] { isolation: isolate; }
[data-metal-fx-reflection] { position: absolute; inset: 0; z-index: 0; border-radius: inherit; overflow: hidden; isolation: isolate; pointer-events: none; }
.metal-fx-reflection-canvas,
.metal-fx-reflection-stroke-canvas { position: absolute; inset: 0; display: block; width: 100%; height: 100%; }
.metal-fx-reflection-canvas { filter: blur(4px) saturate(1.2) brightness(1.58); }
.metal-fx-reflection-stroke-canvas { filter: saturate(1.35) brightness(1.75); }
</style>

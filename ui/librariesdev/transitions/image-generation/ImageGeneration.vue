<script lang="ts">
import type { CycleEvent } from './cycle'
import type { PresetName } from './presets'

/** `auto` reads `data-theme`, the class or the `color-scheme` of `<html>`, then the system's preference */
export type ImageGenerationTheme = 'auto' | 'dark' | 'light'

export interface ImageGenerationProps {
  /** `pixels-organic` (chrome ridges), `pixels-mechanic` (nebula) or `sweep-gradient` (a diagonal sweep) */
  preset?: PresetName
  theme?: ImageGenerationTheme
  /** 0 to 1 is the effect's opacity; up to 2 also deepens its colours */
  strength?: number
  /** Tempo of the whole effect, on top of the preset's */
  speed?: number
  /** Size of the cells: 0.5 is a finer grid, 2 a coarser one */
  pixelScale?: number
  /** Surface behind the effect, any CSS colour; the preset's own by default */
  cardBg?: string
  /** Up to seven CSS colours, one per palette slot; an empty slot keeps the preset's */
  colors?: (string | null | undefined)[]
  /** The pictures to reveal; picked at random, never the same twice in a row */
  images?: string | string[]
  /** Reveals, holds and hides a picture on repeat */
  autoReveal?: boolean
  /** Seconds between two reveals, picked from this range */
  revealDelayRange?: [number, number]
  /** Seconds before the first reveal, or a range; read once */
  revealInitialDelay?: number | [number, number]
  /** Milliseconds a picture stays, or a range */
  revealHoldMs?: number | [number, number]
  /** Milliseconds of the fade back to the effect */
  revealFadeOutMs?: number
  /** Corner radius in pixels; read from the wrapped element by default */
  borderRadius?: number
  /** Freezes the effect and the reveals */
  paused?: boolean
  /** Replaces the fragment shader (GLSL 1.00) of every instance on the page while it is set */
  fragmentShader?: string
  /** Called before each pick; returns pictures to skip this time */
  excludeSrcs?: () => string[] | Set<string> | null | undefined
}

export interface RegenerateOptions {
  /** Length of the churn before the next picture comes in. Default 4000 */
  durationMs?: number
  /** Takes the churn's colours from the outgoing picture. Default true */
  tintFromImage?: boolean
  /** `false` keeps churning until `triggerReveal()`. Default true */
  autoReveal?: boolean
}

// While a picture is regenerated the effect is always one of these
const CHURN: PresetName[] = ['pixels-mechanic', 'pixels-organic']

function detectTheme(): 'dark' | 'light' {
  const html = document.documentElement
  const known = (value: string | null) => (value === 'dark' || value === 'light' ? value : undefined)
  return known(html.getAttribute('data-theme'))
    ?? (html.classList.contains('dark') ? 'dark' : html.classList.contains('light') ? 'light' : undefined)
    ?? known(html.style.colorScheme || getComputedStyle(html).colorScheme)
    ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
}

function initialDelay(given: number | [number, number] | undefined) {
  if (given === undefined) return undefined
  const [a, b] = typeof given === 'number' ? [given, given] : given
  const low = Math.max(0, Math.min(a, b))
  return (low + Math.random() * (Math.max(0, a, b) - low)) * 1000
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import { createCycle, type Cycle } from './cycle'
import { samplePaletteFromCanvas, type SampledPalette } from './palette'
import { PRESETS } from './presets'
import {
  createInstance, destroyInstance, renderInstanceOnce, setInstanceCardBg, setInstanceColors, setInstancePaused, setInstancePixelScale,
  setInstancePreset, setInstanceSpeed, setInstanceStrength, setInstanceVisible, setSharedFragmentShader, updateInstanceSize, type Instance,
} from './renderer'
import { createReveal } from './reveal'

const props = withDefaults(defineProps<ImageGenerationProps>(), {
  preset: 'pixels-organic',
  theme: 'auto',
  strength: 1,
  speed: 1,
  pixelScale: 1,
  cardBg: undefined,
  colors: undefined,
  images: () => [],
  autoReveal: false,
  revealDelayRange: () => [2, 4],
  revealInitialDelay: undefined,
  revealHoldMs: 2000,
  revealFadeOutMs: 300,
  borderRadius: undefined,
  paused: false,
  fragmentShader: undefined,
  excludeSrcs: undefined,
})

const emit = defineEmits<{
  /** The phase changed: `idle`, `reveal`, `visible` or `hide`, with the picture it is about */
  cycle: [event: CycleEvent]
}>()

defineSlots<{
  /** One element: the card gets its size and its corners */
  default?: () => unknown
}>()

const root = useTemplateRef<HTMLDivElement>('root')
const shader = useTemplateRef<HTMLCanvasElement>('shader')
const overlay = useTemplateRef<HTMLCanvasElement>('overlay')
const content = useTemplateRef<HTMLDivElement>('content')

// Unknown until mounted, so a server-rendered card does not show the wrong surface first
const detected = ref<'dark' | 'light'>()
const resolvedTheme = computed(() => (props.theme === 'auto' ? detected.value : props.theme))

// Worn by the churn of a regenerate, until the next picture is fully visible
const tint = shallowRef<SampledPalette | null>(null)
const churnPreset = ref<PresetName | null>(null)

const mode = computed(() => PRESETS[churnPreset.value ?? props.preset].modes[resolvedTheme.value ?? 'dark'])
const surface = computed(() => tint.value?.cardBg ?? props.cardBg ?? (resolvedTheme.value && PRESETS[props.preset].modes[resolvedTheme.value].cardBg))
const imageList = computed(() => (typeof props.images === 'string' ? [props.images] : [...props.images]).filter(Boolean))

const onScreen = useOnScreen(root)
let instance: Instance | null = null
let cycle: Cycle | null = null
let stops: (() => void)[] = []

function radius() {
  if (props.borderRadius !== undefined) return props.borderRadius
  for (const el of [content.value!.firstElementChild, root.value!]) {
    const r = el ? Number.parseFloat(getComputedStyle(el).borderTopLeftRadius) : 0
    if (r > 0) return r
  }
  return 0
}

function measure() {
  const el = root.value
  if (!el) return
  const { width, height } = el.getBoundingClientRect()
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  if (instance && (w !== instance.cssWidth || h !== instance.cssHeight)) {
    updateInstanceSize(instance, w, h)
    if (instance.paused) renderInstanceOnce(instance)
  }
  el.style.borderRadius = `${radius()}px`
  return { cssWidth: w, cssHeight: h }
}

function applyStrength() {
  if (!instance) return
  setInstanceStrength(instance, props.strength)
  instance.canvas.style.opacity = String(Math.max(0, Math.min(1, props.strength)))
  renderInstanceOnce(instance)
}

function applyLook() {
  if (!instance) return
  setInstancePreset(instance, mode.value)
  setInstanceCardBg(instance, tint.value?.cardBg ?? props.cardBg ?? null)
  setInstanceColors(instance, tint.value?.colors ?? props.colors ?? null)
  setInstancePixelScale(instance, props.pixelScale)
  renderInstanceOnce(instance)
}

/** Starting also resumes a cycle, so the pause is put back after it */
function applyAuto() {
  if (props.autoReveal) cycle?.start()
  else cycle?.stop()
  cycle?.setPaused(props.paused)
}

onMounted(() => {
  const el = root.value!
  detected.value = detectTheme()
  const scheme = matchMedia('(prefers-color-scheme: dark)')
  const onTheme = () => { detected.value = detectTheme() }
  scheme.addEventListener('change', onTheme)
  const themes = new MutationObserver(onTheme)
  themes.observe(document.documentElement, { attributeFilter: ['class', 'style', 'data-theme'] })
  stops.push(() => scheme.removeEventListener('change', onTheme), () => themes.disconnect())

  const size = measure()!
  try {
    instance = createInstance({ canvas: shader.value!, ...size, preset: mode.value, speed: props.speed })
  }
  catch (error) {
    console.warn('ImageGeneration: the effect is off.', error)
    return
  }
  if (props.fragmentShader) setSharedFragmentShader(props.fragmentShader)
  setInstancePaused(instance, props.paused)

  const reveal = createReveal({ canvas: overlay.value!, ...size, shaderCanvas: shader.value! })
  instance.reveal = reveal
  cycle = createCycle({
    reveal,
    images: imageList.value,
    delayRange: props.revealDelayRange,
    holdMs: props.revealHoldMs,
    fadeOutMs: props.revealFadeOutMs,
    initialDelayMs: initialDelay(props.revealInitialDelay),
    onPhase(event) {
      if (event.phase === 'visible') {
        tint.value = null
        churnPreset.value = null
      }
      emit('cycle', event)
    },
    excludeSrcs: () => props.excludeSrcs?.(),
  })
  cycle.setResting(!onScreen.value)
  applyAuto()
  applyLook()
  applyStrength()

  let frame = 0
  const schedule = () => {
    frame ||= requestAnimationFrame(() => {
      frame = 0
      measure()
    })
  }
  const sizes = new ResizeObserver(schedule)
  const styles = new MutationObserver(schedule)
  const child = content.value!.firstElementChild
  sizes.observe(el)
  if (child) {
    sizes.observe(child)
    styles.observe(child, { attributeFilter: ['class', 'style'] })
  }
  const views = new IntersectionObserver((entries) => {
    for (const e of entries) if (instance) setInstanceVisible(instance, e.isIntersecting)
  }, { rootMargin: '64px' })
  views.observe(el)
  stops.push(() => sizes.disconnect(), () => styles.disconnect(), () => views.disconnect(), () => cancelAnimationFrame(frame))
})

watch([mode, tint, () => props.cardBg, () => props.colors, () => props.pixelScale], applyLook)
watch(() => props.strength, applyStrength)
watch(() => props.speed, speed => instance && setInstanceSpeed(instance, speed))
watch(() => props.paused, (paused) => {
  if (instance) setInstancePaused(instance, paused)
  cycle?.setPaused(paused)
})
watch(onScreen, on => cycle?.setResting(!on))
watch(() => props.autoReveal, applyAuto)
watch(() => props.borderRadius, measure)
watch(imageList, list => cycle?.setImages(list))
watch([() => props.revealDelayRange, () => props.revealHoldMs, () => props.revealFadeOutMs], ([delayRange, holdMs, fadeOutMs]) => {
  cycle?.setOptions({ delayRange, holdMs, fadeOutMs })
})
watch(() => props.fragmentShader, source => instance && setSharedFragmentShader(source || null))

onBeforeUnmount(() => {
  for (const stop of stops) stop()
  stops = []
  cycle?.dispose()
  cycle = null
  // Before the instance goes: the last one takes the shared renderer with it
  if (instance && props.fragmentShader) setSharedFragmentShader(null)
  if (instance) destroyInstance(instance)
  instance = null
})

defineExpose({
  element: root,
  /** Reveals a picture now; with `hold: 'manual'` it stays until `triggerHide()` */
  triggerReveal: (options?: { hold?: 'auto' | 'manual' }) => cycle?.triggerOnce(options),
  /** Fades the picture back to the effect */
  triggerHide: () => cycle?.triggerHide(),
  /** Breaks the visible picture into churning cells, from which the next one appears */
  triggerRegenerate(options: RegenerateOptions = {}) {
    if (!cycle || props.paused || !['reveal', 'visible'].includes(cycle.getPhase())) return
    const next = CHURN.includes(props.preset) ? null : CHURN[Math.floor(Math.random() * CHURN.length)]!
    if (options.tintFromImage ?? true) {
      const { colors } = PRESETS[next ?? props.preset].modes[resolvedTheme.value ?? 'dark']
      const sampled = samplePaletteFromCanvas(overlay.value!, colors)
      if (sampled) tint.value = sampled
    }
    if (next) churnPreset.value = next
    cycle.triggerBoil(options.autoReveal ?? true ? { autoRevealAfterMs: options.durationMs ?? 4000 } : undefined)
  },
  /** Whether a picture is over the effect, coming in or going out */
  isImageActive: () => !!cycle && cycle.getPhase() !== 'idle',
})
</script>

<template>
  <div
    ref="root"
    class="lig-root"
    :data-preset="preset"
    :data-theme="resolvedTheme"
    :data-paused="paused || undefined"
    :style="{ background: surface }"
  >
    <canvas ref="shader" class="lig-shader" aria-hidden="true" />
    <canvas ref="overlay" class="lig-overlay" aria-hidden="true" />
    <div ref="content" class="lig-content">
      <slot />
    </div>
  </div>
</template>

<style>
/* In a layer below the utilities, so a class on the component wins */
@layer components {
  .lig-root { position: relative; display: inline-block; isolation: isolate; overflow: hidden; vertical-align: top; line-height: 0; flex: 0 0 auto; }
  .lig-shader, .lig-overlay { position: absolute; inset: 0; z-index: 1; width: 100%; height: 100%; border-radius: inherit; pointer-events: none; }
  .lig-overlay { z-index: 2; }
  .lig-content { position: relative; z-index: 0; line-height: normal; }
}
</style>

<script lang="ts">
import type { VoiceBeamColorVariant, VoiceBeamProps } from './types'
import { voicePalettes, themePresets } from './styles'

// Band colour defaults per theme, as `r, g, b` triples
const BAND_COLORS = {
  dark: { core: '255, 255, 255', above: '255, 70, 80', mid: '90, 255, 150', below: '80, 140, 255' },
  light: { core: '197, 139, 255', above: '255, 122, 182', mid: '126, 196, 255', below: '45, 255, 171' },
} as const

const BORDER_WIDTH = 1
const DEFAULT_RADIUS = 16
const ARRIVE_MS = 1200

// Safari runs SVG filters on the CPU at every paint, so the warp is off there on hosts larger than this (px²)
const WEBKIT_WARP_MAX_AREA = 60_000
const isWebKit = () => /AppleWebKit/.test(navigator.userAgent) && !/Chrome\/|Chromium\/|Edg\/|OPR\//.test(navigator.userAgent)
// Safari's 2D canvas has no `filter`: the band is then blurred in CSS, on two canvases
const hasCanvasFilter = () => typeof (document.createElement('canvas').getContext('2d') as { filter?: unknown } | null)?.filter === 'string'

const warnedLooks = new Set<string>()
function warnLook(name: string) {
  if (warnedLooks.has(name)) return
  warnedLooks.add(name)
  console.warn(`VoiceBeam: look="${name}" is not built in; drawing the glow. Built in: "glow", "dither". Other looks plug in as objects (VoiceLook).`)
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, onUpdated, ref, toRaw, useId, useTemplateRef, watch } from 'vue'
import { useLevel, watchPace } from '../../../device'
import { parseRgb, toTriple } from './color'
import { pixelDomeDefault, pixelDustDefault, pixelGlowDefault, resolveVoiceDefaults, resolveVoiceStyle } from './presets'
import { generateVoiceBeamCSS } from './styles'
import { GLOW_SUPPORT } from './support'
import { useReducedMotion, useResolvedTheme } from './theme'
import { registerVoiceInstance, releaseVoicePixels, resetVoiceLevel, summonVoicePixels } from './voiceDriver'
import type { VoiceDriverConfig } from './voiceDriver'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<VoiceBeamProps>(), {
  type: 'default',
  look: 'glow',
  dotSize: 1,
  dotGap: 1,
  dotShape: 'round',
  lineWidth: 1,
  lineGap: 1,
  linePattern: 'rows',
  seeThrough: false,
  texture: 0.6,
  gravity: 1,
  surfaceHeight: 1,
  surfaceCurve: 1,
  surfaceTail: 0,
  surfaceTailPosition: 0.6,
  surfaceTailCurve: 2.4,
  surfaceFade: 0.2,
  stream: null,
  level: 0,
  sensitivity: 3.1,
  threshold: 0.015,
  attack: 0.325,
  release: 0.86,
  breatheDuration: 5.2,
  bands: true,
  motion: null,
  colorVariant: 'colorful',
  tintAmount: 1,
  theme: 'dark',
  staticColors: false,
  active: true,
  paused: false,
})

const emit = defineEmits<{
  /** Every frame, with the smoothed level (0–1) the beam is showing */
  level: [level: number]
  /** The fade-in has completed */
  activate: []
  /** The fade-out has completed */
  deactivate: []
}>()

defineSlots<{
  /** The element that gets the glow; its border radius is read from the first child */
  default?: () => unknown
}>()

const id = useId().replace(/[^\w-]/g, '-')
const root = useTemplateRef<HTMLDivElement>('root')
const theme = useResolvedTheme(() => props.theme, root)
const reducedMotion = useReducedMotion()
const level = useLevel(() => GLOW_SUPPORT)
const light = computed(() => level.value !== 'full')

const mounted = ref(false)
const canvasFilter = ref(true)
const hostArea = ref(0)
const detectedRadius = ref<number | null>(null)
const isVisible = ref(true)
const isActive = ref(props.active)
const isFading = ref(false)

// Compared by value, so a new array literal in the parent's template does not restart the driver
const colors = computed<string[] | undefined>(old => old?.join('|') === props.colors?.join('|') ? old : props.colors && [...props.colors])

const lookPlugin = computed(() => typeof props.look === 'object' && props.look !== null ? toRaw(props.look) : null)
const look = computed(() => lookPlugin.value ? lookPlugin.value.name : props.look === 'dither' ? 'dither' : 'glow')
watch(() => props.look, (given) => {
  if (!lookPlugin.value && given !== look.value) warnLook(String(given))
}, { immediate: true })

const isSurface = computed(() => lookPlugin.value?.kind === 'surface')
const isPixel = computed(() => look.value === 'dither' || lookPlugin.value?.kind === 'pixel')
const onCanvas = computed(() => isSurface.value || isPixel.value)
const colorVariant = computed<VoiceBeamColorVariant>(() => props.colorVariant in voicePalettes ? props.colorVariant : 'colorful')

// The type preset supplies the geometry, an explicit prop wins, and `scale` multiplies every pixel dimension
const geometry = computed(() => {
  const d = resolveVoiceDefaults(props.type, theme.value, lookPlugin.value ?? look.value)
  const sc = Math.max(0.05, props.scale ?? d.scale)
  return {
    sc,
    glowSize: props.glowSize ?? d.glowSize,
    pixelSize: props.pixelSize ?? d.pixelSize,
    strokeOpacity: props.strokeOpacity ?? d.strokeOpacity,
    innerOpacity: props.innerOpacity ?? d.innerOpacity,
    bloomOpacity: props.bloomOpacity ?? d.bloomOpacity,
    idle: props.idle ?? d.idle,
    reach: props.reach ?? d.reach,
    spread: props.spread ?? d.spread,
    flow: (props.flow ?? d.flow) * sc,
    bend: (props.bend ?? d.bend) * sc,
    bandStrength: props.bandStrength ?? d.bandStrength,
    bandWidth: (props.bandWidth ?? d.bandWidth) * sc,
    bandPosition: props.bandPosition ?? d.bandPosition,
    bandCurve: props.bandCurve ?? d.bandCurve,
    bandSpread: props.bandSpread ?? d.bandSpread,
    bandSkew: props.bandSkew ?? d.bandSkew,
    bandOffset: (props.bandOffset ?? d.bandOffset) * sc,
    bandTail: props.bandTail ?? d.bandTail,
    bandTailPosition: props.bandTailPosition ?? d.bandTailPosition,
    bandTailCurve: props.bandTailCurve ?? d.bandTailCurve,
    bandTailOverflow: (props.bandTailOverflow ?? d.bandTailOverflow) * sc,
    bandAberration: props.bandAberration ?? d.bandAberration,
    distortion: props.distortion ?? d.distortion,
    distortionDetail: (props.distortionDetail ?? d.distortionDetail) / sc,
    glowWidth: (props.glowWidth ?? d.glowWidth) * sc,
    glowHeight: (props.glowHeight ?? d.glowHeight) * sc,
    lobeSpacing: (props.lobeSpacing ?? d.lobeSpacing) * sc,
    rangeWidth: (props.rangeWidth ?? d.rangeWidth) * sc,
    rangeHeight: (props.rangeHeight ?? d.rangeHeight) * sc,
    softness: props.softness ?? d.softness,
    coreSize: (props.coreSize ?? d.coreSize) * sc,
    coreLight: clamp(props.coreLight ?? d.coreLight, 0, 3),
    coreLightWidth: props.coreLightWidth ?? d.coreLightWidth,
    coreLightHeight: props.coreLightHeight ?? d.coreLightHeight,
    strokeScale: props.strokeScale ?? d.strokeScale,
    innerScale: props.innerScale ?? d.innerScale,
    innerHeight: props.innerHeight ?? d.innerHeight,
    bloomScale: props.bloomScale ?? d.bloomScale,
    bloomHeight: props.bloomHeight ?? d.bloomHeight,
  }
})

const distortion = computed(() => onCanvas.value || light.value || hostArea.value > WEBKIT_WARP_MAX_AREA ? 0 : geometry.value.distortion)

const tone = computed(() => {
  const preset = themePresets[theme.value]
  const own = resolveVoiceStyle(props.type, theme.value)
  return {
    preset,
    radius: props.borderRadius ?? detectedRadius.value ?? DEFAULT_RADIUS,
    strength: clamp(props.strength ?? own.strength ?? preset.strength ?? 1, 0, 1),
    hueRange: props.hueRange ?? preset.hueRange ?? 24,
    hueDuration: props.hueDuration ?? preset.hueDuration ?? 12,
    brightness: props.brightness ?? own.brightness ?? preset.brightness,
    saturation: props.saturation ?? own.saturation ?? preset.saturation,
  }
})

const css = computed(() => {
  const g = geometry.value
  const { preset, radius, brightness, saturation } = tone.value
  const sheet = generateVoiceBeamCSS({
    id,
    borderRadius: radius,
    borderWidth: BORDER_WIDTH,
    strokeOpacity: preset.strokeOpacity * g.strokeOpacity,
    innerOpacity: preset.innerOpacity * g.innerOpacity,
    bloomOpacity: preset.bloomOpacity * g.bloomOpacity,
    innerShadow: preset.innerShadow,
    colorVariant: colorVariant.value,
    colors: colors.value,
    brightness,
    saturation,
    theme: theme.value,
    hueBase: preset.hueBase ?? 0,
    glowSize: g.glowSize * g.sc,
    glowWidth: g.glowWidth,
    glowHeight: g.glowHeight,
    strokeScale: g.strokeScale,
    innerScale: g.innerScale,
    innerHeight: g.innerHeight,
    bloomScale: g.bloomScale,
    bloomHeight: g.bloomHeight,
    coreSize: g.coreSize,
    coreLight: g.coreLight,
    coreLightWidth: g.coreLightWidth,
    coreLightHeight: g.coreLightHeight,
    rangeWidth: g.rangeWidth,
    rangeHeight: g.rangeHeight,
    softness: g.softness,
    distortion: distortion.value > 0,
    scale: g.sc,
    look: isPixel.value ? 'pixel' : isSurface.value ? 'surface' : 'glow',
  })
  return props.css ? `${sheet}\n${props.css.split('{id}').join(id)}` : sheet
})

const config = computed<VoiceDriverConfig>(() => {
  const g = geometry.value
  const { preset, radius, hueRange, hueDuration, brightness, saturation } = tone.value
  const band = BAND_COLORS[theme.value]
  const own = props.bandColors
  return {
    id,
    sensitivity: Math.max(0, props.sensitivity),
    threshold: clamp(props.threshold, 0, 0.95),
    attack: Math.max(0, props.attack),
    release: Math.max(0, props.release),
    idle: clamp(g.idle, 0, 1),
    breatheDuration: Math.max(0.2, props.breatheDuration),
    reach: Math.max(0, g.reach),
    spread: Math.max(0, g.spread),
    bands: props.bands,
    flow: g.flow,
    lobeSpacing: Math.max(0.1, g.lobeSpacing),
    bend: Math.max(0, g.bend),
    bandStrength: Math.max(0, g.bandStrength),
    bandWidth: Math.max(0, g.bandWidth),
    bandPosition: Math.max(0, g.bandPosition),
    bandCurve: Math.max(0.3, g.bandCurve),
    bandSpread: Math.max(0.05, g.bandSpread),
    bandSkew: clamp(g.bandSkew, -0.9, 0.9),
    bandOffset: g.bandOffset,
    bandTail: clamp(g.bandTail, 0, 1.5),
    bandTailPosition: clamp(g.bandTailPosition, 0, 0.98),
    bandTailCurve: Math.max(0.5, g.bandTailCurve),
    bandTailOverflow: Math.max(0, g.bandTailOverflow),
    bandAberration: clamp(g.bandAberration, 0, 1),
    rangeWidth: g.rangeWidth,
    rangeHeight: g.rangeHeight,
    theme: theme.value,
    tint: (props.tint && parseRgb(props.tint)) || null,
    tintAmount: clamp(props.tintAmount, 0, 1),
    bandColors: {
      core: (own?.core && toTriple(own.core)) || band.core,
      above: (own?.above && toTriple(own.above)) || band.above,
      mid: (own?.mid && toTriple(own.mid)) || band.mid,
      below: (own?.below && toTriple(own.below)) || band.below,
    },
    distortion: clamp(distortion.value, 0, 1),
    coreLight: g.coreLight,
    scale: g.sc,
    radius,
    hueRange: Math.max(0, hueRange),
    hueDuration: Math.max(0.5, hueDuration),
    staticColors: colorVariant.value === 'mono' || props.staticColors,
    reducedMotion: reducedMotion.value,
    light: light.value,
    paused: props.paused,
    look: look.value,
    lookPlugin: lookPlugin.value,
    // The pixel looks paint the palette themselves: the variant's colours with the custom ones in their slots
    palette: voicePalettes[colorVariant.value][theme.value].map((c, i) => {
      const custom = colors.value?.[i]
      return (custom && parseRgb(custom)) || parseRgb(c) || [255, 255, 255]
    }),
    saturation,
    hueBase: preset.hueBase ?? 0,
    pixelSize: Math.max(0.3, g.pixelSize),
    pixelGlow: clamp(props.pixelGlow ?? pixelGlowDefault(props.type, look.value), 0, 1),
    pixelDust: Math.max(0, props.pixelDust ?? pixelDustDefault(props.type)),
    pixelDome: Math.max(0, props.pixelDome ?? pixelDomeDefault(props.type)),
    pixelMagnet: clamp(props.pixelMagnet ?? (lookPlugin.value?.kind === 'pixel' ? lookPlugin.value.magnet : undefined) ?? 0.7, 0, 1),
    dotSize: Math.max(0.1, props.dotSize),
    dotGap: Math.max(0.3, props.dotGap),
    dotShape: props.dotShape === 'square' ? 'square' : 'round',
    lineWidth: Math.max(0.05, props.lineWidth),
    lineGap: Math.max(0.3, props.lineGap),
    linePattern: props.linePattern === 'columns' || props.linePattern === 'grid' ? props.linePattern : 'rows',
    seeThrough: props.seeThrough,
    texture: clamp(props.texture, 0, 1),
    gravity: Math.max(0.05, props.gravity),
    surfaceHeight: Math.max(0.1, props.surfaceHeight),
    surfaceCurve: clamp(props.surfaceCurve, -3, 5),
    surfaceTail: clamp(props.surfaceTail, -2, 3),
    surfaceTailPosition: clamp(props.surfaceTailPosition, 0, 0.98),
    surfaceTailCurve: Math.max(0.5, props.surfaceTailCurve),
    surfaceFade: clamp(props.surfaceFade, 0, 1),
    layers: {
      glowWidth: g.glowWidth,
      glowHeight: g.glowHeight,
      innerScale: g.innerScale,
      innerHeight: g.innerHeight,
      bloomScale: g.bloomScale,
      bloomHeight: g.bloomHeight,
      strokeScale: g.strokeScale,
      softness: g.softness,
      coreSize: g.coreSize,
      innerOpacity: g.innerOpacity,
      bloomOpacity: g.bloomOpacity,
      strokeOpacity: g.strokeOpacity,
      brightness,
    },
  }
})

// A change of `active` during the fade-out waits until the fade has ended
watch([() => props.active, isActive, isFading], ([active, shown, fading]) => {
  if (fading) return
  if (active && !shown) isActive.value = true
  else if (!active && shown) isFading.value = true
})

function onAnimationEnd(e: AnimationEvent) {
  // Animations inside the slot bubble up too
  if (e.target !== root.value) return
  if (e.animationName.includes('fade-out')) {
    isActive.value = false
    isFading.value = false
    emit('deactivate')
  } else if (e.animationName.includes('fade-in')) {
    emit('activate')
  }
}

// The pixel looks: some pixels fly into the exit target as the effect closes, and out of it as it opens
let arriving: ReturnType<typeof setTimeout> | undefined
watch(() => props.active, (active) => {
  const el = root.value
  if (!el) return
  if (active) resetVoiceLevel(el)
  const given = props.pixelExitTarget
  const target = given && '$el' in given ? given.$el as Element : given
  if (!isPixel.value || !target) return
  const host = el.getBoundingClientRect()
  const t = target.getBoundingClientRect()
  const point = { x: t.left + t.width / 2 - host.left, y: t.top + t.height / 2 - host.top, w: t.width, h: t.height }
  if (!active) {
    releaseVoicePixels(el, point)
  } else if (!reducedMotion.value) {
    summonVoicePixels(el, point)
    // The wave holds back a beat, so the pixels lead (see the stylesheet)
    el.setAttribute('data-arriving', '')
    clearTimeout(arriving)
    arriving = setTimeout(() => el.removeAttribute('data-arriving'), ARRIVE_MS)
  }
}, { flush: 'post' })

let release: (() => void) | undefined
const running = computed(() => mounted.value && (isActive.value || isFading.value) && isVisible.value)
watch([running, config, () => props.stream, canvasFilter], () => {
  release?.()
  release = undefined
  if (!running.value || !root.value) return
  release = registerVoiceInstance(root.value, config.value, {
    stream: props.stream,
    getLevel: () => typeof props.level === 'function' ? props.level() : props.level,
    getMotion: () => typeof props.motion === 'function' ? props.motion() : props.motion,
  }, level => emit('level', level))
}, { flush: 'post' })

watch(() => running.value && !props.paused && !light.value, (on, _, onCleanup) => {
  if (on) onCleanup(watchPace())
})

function detectRadius() {
  const child = root.value?.firstElementChild
  if (props.borderRadius != null || !child || child.hasAttribute('data-voice-beam-layer')) return
  const radius = Number.parseFloat(getComputedStyle(child).borderTopLeftRadius)
  if (radius > 0) detectedRadius.value = radius
}

const observers: { disconnect: () => void }[] = []
onMounted(() => {
  const el = root.value!
  canvasFilter.value = hasCanvasFilter()
  detectRadius()
  const children = new MutationObserver(detectRadius)
  children.observe(el, { childList: true })
  observers.push(children)
  if (typeof IntersectionObserver !== 'undefined') {
    const seen = new IntersectionObserver((entries) => {
      for (const entry of entries) isVisible.value = entry.isIntersecting
    }, { rootMargin: '256px' })
    seen.observe(el)
    observers.push(seen)
  }
  if (isWebKit()) {
    const measure = () => { hostArea.value = el.clientWidth * el.clientHeight }
    const size = new ResizeObserver(measure)
    size.observe(el)
    observers.push(size)
    measure()
  }
  mounted.value = true
})
onUpdated(detectRadius)
onBeforeUnmount(() => {
  mounted.value = false
  release?.()
  release = undefined
  clearTimeout(arriving)
  for (const o of observers) o.disconnect()
})

defineExpose({ element: root })
</script>

<template>
  <div
    v-bind="$attrs"
    ref="root"
    :data-voice-beam="id"
    :data-voice-type="type"
    :data-voice-look="look"
    data-voice-halfres=""
    :data-active="isActive && !isFading ? '' : undefined"
    :data-fading="isFading ? '' : undefined"
    :data-paused="isActive && !isFading && (!isVisible || paused) ? '' : undefined"
    :data-listening="stream ? '' : undefined"
    :style="{ '--voice-strength': tone.strength }"
    @animationend="onAnimationEnd"
  >
    <slot />
    <canvas v-if="isPixel" key="pixel-glow" data-voice-beam-layer="" data-voice-beam-pixel-glow="" aria-hidden="true" />
    <canvas v-if="onCanvas" key="surface" data-voice-beam-layer="" data-voice-beam-surface="" aria-hidden="true" />
    <canvas v-if="isPixel" key="flyers" data-voice-beam-layer="" data-voice-beam-flyers="" aria-hidden="true" />
    <template v-if="!onCanvas">
      <div data-voice-beam-layer="" data-voice-beam-bloom="" />
      <!-- Mirrors of the inner light and the bloom, clipped to below the band line, that carry the warp -->
      <template v-if="distortion > 0">
        <div data-voice-beam-warp="inner" />
        <div data-voice-beam-warp="bloom" />
      </template>
      <canvas v-if="!canvasFilter" data-voice-beam-band-halo="" aria-hidden="true" />
      <canvas data-voice-beam-band="" aria-hidden="true" />
      <div v-if="geometry.coreLight > 0" data-voice-beam-core="">
        <div />
      </div>
      <!-- Drifting noise with green pinned to 0.5, so only x moves; the driver writes its scale and offset -->
      <svg v-if="distortion > 0" aria-hidden="true" width="0" height="0" style="position: absolute; pointer-events: none">
        <filter :id="`vb-distort-${id}`" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
          <feTurbulence
            type="fractalNoise"
            :baseFrequency="`${(0.012 * geometry.distortionDetail).toFixed(4)} ${(0.05 * geometry.distortionDetail).toFixed(4)}`"
            numOctaves="2"
            seed="7"
            result="noise"
          />
          <feOffset in="noise" dx="0" dy="0" result="moved" />
          <feColorMatrix in="moved" type="matrix" values="1 0 0 0 0  0 0 0 0 0.5  0 0 0 0 0  0 0 0 0 1" result="map" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale="0" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
    </template>
    <component :is="'style'" data-voice-beam-layer="" :innerHTML="css" />
  </div>
</template>

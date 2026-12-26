<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createFolded, type FoldedColors, type FoldedRenderer } from './folded'

export interface FoldedGradientProps {
  /** Class prefix of the theme, e.g. "apg": its colours come from --apg-paper, --apg-light, … */
  prefix: string
  /** Own colours: paper, light, mid, deep, accent. Paper should match the background */
  colors?: FoldedColors
  /** Seconds per loop; 0 keeps a still frame */
  speed?: number
  /** How strongly the colour fades into the paper towards the top, 0–1 */
  fade?: number
  /** How strong the colour is, 0–1 */
  intensity?: number
  /** Picks another part of the noise, so each theme has its own shapes */
  seed?: number
}

const props = withDefaults(defineProps<FoldedGradientProps>(), {
  colors: undefined,
  speed: 20,
  fade: 1,
  intensity: 0.75,
  seed: 0,
})
defineSlots<{ default?: () => unknown }>()

const NAMES = ['paper', 'light', 'mid', 'deep', 'accent'] as const
const root = ref<HTMLElement>()
const canvas = ref<HTMLCanvasElement>()
const ready = ref(false)
let renderer: FoldedRenderer | undefined
let io: IntersectionObserver | undefined
let ro: ResizeObserver | undefined
let mo: MutationObserver | undefined
let scheme: MediaQueryList | undefined
let reduce: MediaQueryList | undefined
let visible = false

function readColors(): FoldedColors {
  if (props.colors) return props.colors
  const cs = getComputedStyle(root.value!)
  return NAMES.map(n => cs.getPropertyValue(`--${props.prefix}-${n}`)) as FoldedColors
}

// The fallback and the background read the same colours as the shader
const vars = computed(() => Object.fromEntries(NAMES.map((n, i) => [`--fdg-${n}`, props.colors?.[i] ?? `var(--${props.prefix}-${n})`])))

const update = () => renderer?.play(visible && !reduce?.matches && props.speed > 0)
const refresh = () => renderer?.refresh()

onMounted(() => {
  if (!canvas.value || !root.value) return
  reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
  renderer = createFolded(canvas.value, {
    colors: readColors,
    speed: () => props.speed,
    fade: () => props.fade,
    intensity: () => props.intensity,
    seed: () => props.seed,
  }, () => (ready.value = false))
  if (!renderer) return
  ready.value = true

  ro = new ResizeObserver(() => renderer?.resize())
  ro.observe(root.value)
  // Runs only while on screen
  io = new IntersectionObserver(([e]) => {
    visible = !!e?.isIntersecting
    update()
  })
  io.observe(root.value)
  // The colours follow the theme: a class on <html> or the system scheme
  mo = new MutationObserver(refresh)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] })
  scheme = window.matchMedia('(prefers-color-scheme: dark)')
  scheme.addEventListener('change', refresh)
  reduce.addEventListener('change', update)
})

watch(() => props.colors, refresh, { deep: true })
watch(() => [props.fade, props.intensity, props.seed], refresh)
watch(() => props.speed, update)

onBeforeUnmount(() => {
  io?.disconnect()
  ro?.disconnect()
  mo?.disconnect()
  scheme?.removeEventListener('change', refresh)
  reduce?.removeEventListener('change', update)
  renderer?.destroy()
  renderer = undefined
})
</script>

<template>
  <div ref="root" class="fdg" :class="prefix" :style="vars" :data-ready="ready || undefined">
    <div class="fdg-fallback" aria-hidden="true" />
    <canvas ref="canvas" class="fdg-canvas" aria-hidden="true" />
    <div class="fdg-content">
      <slot />
    </div>
  </div>
</template>

<style>
.fdg {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  container-type: inline-size;
  background: var(--fdg-paper);
}
/* Without WebGL: three soft glows from the bottom edge */
.fdg-fallback {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(72% 80% at 14% 100%, color-mix(in srgb, var(--fdg-mid) 70%, transparent), transparent 72%),
    radial-gradient(60% 72% at 86% 100%, color-mix(in srgb, var(--fdg-accent) 55%, transparent), transparent 74%),
    radial-gradient(40% 50% at 50% 100%, color-mix(in srgb, var(--fdg-deep) 35%, transparent), transparent 70%);
}
/* Larger than the box, so the blur never shows a hard edge; the blur grows with the width */
.fdg-canvas {
  position: absolute;
  top: -8%;
  left: -8%;
  width: 116%;
  height: 116%;
  filter: blur(1.7cqw);
  opacity: 0;
  transition: opacity 0.4s ease-out;
}
.fdg[data-ready] .fdg-canvas { opacity: 1; }
.fdg-content {
  position: relative;
  z-index: 1;
  height: 100%;
}
</style>

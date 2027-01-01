<script lang="ts">
export const SILK_COLORS = ['#e8b4dc', '#a3b0ea', '#9a6a3a', '#25401b', '#0c1428', '#410d26', '#4fab76', '#dcc4a0']

export const randomSeed = () => 1 + Math.floor(Math.random() * 99999)
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useLevel, watchPace } from '../../../device'
import { useTicker } from '../../../motion'
import { createStrip } from './colours'
import { createSilk } from './silk'
import { MARBLED_SILK_SUPPORT } from './support'

const props = withDefaults(defineProps<{
  /** Any CSS colours, in the order in which they run into each other; the last runs back into the first */
  colors?: string[]
  /** Pace of the flow; 0 stands still */
  speed?: number
  /** Size of the shapes; higher is larger */
  scale?: number
  /** How far the streams are drawn out: 0 gives soft waves, 1 sharp creases */
  folds?: number
  /** How often the colours return */
  bands?: number
  /** The same seed gives the same pattern. Without one it is different on every visit */
  seed?: number
}>(), { colors: () => SILK_COLORS, speed: 1, scale: 1, folds: 1, bands: 1, seed: undefined })

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const level = useLevel(() => MARBLED_SILK_SUPPORT)
const gradient = computed(() => `linear-gradient(115deg, ${[...props.colors, props.colors[0]].join(', ')})`)
const drawn = ref(false)
/** Off while the picture stands still */
const moving = ref(true)

let silk: ReturnType<typeof createSilk>
let time = 0
const ownSeed = randomSeed()
/** The colours on screen, on their way to the chosen ones */
let strip: Float32Array | undefined
let goal: Float32Array | undefined

function paint() {
  if (!silk || !strip) return
  silk.draw({
    time,
    scale: 7.5 / Math.max(0.1, props.scale),
    folds: props.folds,
    bands: props.bands,
    seed: props.seed ?? ownSeed,
    steps: level.value === 'full' ? 24 : 16,
  })
}

function blend(dt: number) {
  if (!silk || !strip || !goal) return
  const k = 1 - Math.exp(-dt / 180)
  let left = 0
  for (let i = 0; i < strip.length; i++) {
    const d = goal[i]! - strip[i]!
    left = Math.max(left, Math.abs(d))
    strip[i]! += d * k
  }
  if (left < 0.6) {
    strip = goal
    goal = undefined
  }
  silk.setStrip(strip)
}

useTicker(canvas, (dt) => {
  time += (Math.min(dt, 100) / 1000) * props.speed
  blend(dt)
  paint()
}, { fps: () => level.value === 'full' ? 60 : 30, active: moving })

const stops: (() => void)[] = []
onMounted(() => {
  const el = canvas.value!
  silk = createSilk(el)
  if (!silk) return
  strip = createStrip(props.colors)
  silk.setStrip(strip)

  const resize = () => {
    const sharp = Math.min(window.devicePixelRatio || 1, 2) * (level.value === 'full' ? 1 : 0.5)
    // Large screens get no more than about 3 million pixels
    const fit = Math.min(sharp, Math.sqrt(3e6 / Math.max(1, el.clientWidth * el.clientHeight)))
    el.width = Math.max(1, Math.round(el.clientWidth * fit))
    el.height = Math.max(1, Math.round(el.clientHeight * fit))
    paint()
  }
  const sizes = new ResizeObserver(resize)
  sizes.observe(el)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const rest = () => (moving.value = !reduced.matches && props.speed > 0)
  reduced.addEventListener('change', rest)
  const lost = () => (drawn.value = false)
  el.addEventListener('webglcontextlost', lost)
  stops.push(() => sizes.disconnect(), () => reduced.removeEventListener('change', rest), () => el.removeEventListener('webglcontextlost', lost))

  watch(() => props.speed, rest, { immediate: true })
  watch(level, resize)
  watch(() => [...props.colors], (colors) => {
    goal = createStrip(colors)
    if (!moving.value) blend(Infinity)
    paint()
  })
  watch(() => [props.scale, props.folds, props.bands, props.seed], paint)
  watch(moving, (on, _, clean) => {
    if (on) clean(watchPace())
  }, { immediate: true })
  resize()
  drawn.value = true
})
onBeforeUnmount(() => {
  stops.forEach(stop => stop())
  silk?.destroy()
})
</script>

<template>
  <div class="relative isolate overflow-hidden" :style="{ background: gradient }">
    <canvas ref="canvas" aria-hidden="true" class="absolute inset-0 -z-10 size-full transition-opacity duration-500" :class="!drawn && 'opacity-0'" />
    <slot />
  </div>
</template>

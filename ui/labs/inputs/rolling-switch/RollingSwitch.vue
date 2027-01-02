<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { levelOf, watchPace } from '../../../device'
import { useTicker } from '../../../motion'
import { DURATION, follow, poseAt, springsAt, turnBack } from './motion'
import type { Way } from './motion'
import { createScene } from './scene'
import type { Tone } from './scene'
import { ROLLING_SWITCH_SUPPORT } from './support'

const props = withDefaults(defineProps<{
  /** Name for screen readers */
  label: string
  /** Width in px; the height follows */
  size?: number
  /** Any CSS colours for the three materials */
  wood?: string
  stone?: string
  metal?: string
  /** Rolls to one side and back again by itself, changing the value each time */
  loop?: boolean
  disabled?: boolean
}>(), { size: 420, wood: '#e0ad69', stone: '#eceae5', metal: '#ffbf3f' })

const on = defineModel<boolean>({ default: false })

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const button = useTemplateRef<HTMLButtonElement>('button')
const plain = ref(false)
const moving = ref(false)
const still = ref(false)

let scene: ReturnType<typeof createScene>
let tones: Record<'wood' | 'stone' | 'metal', Tone>
/** The trip under way or just made, and how far along it is */
let way: Way = on.value ? 1 : -1
let progress = 1
let springs = springsAt(poseAt(progress, way))
let drag: { id: number, x: number, from: number, moved: boolean } | undefined
/** Dark surroundings take a darker shadow */
let night = false
let dragged = false
/** Seconds at rest, for the loop */
let rested = 0
const PAUSE = 0.8

function paint(looks: number) {
  scene?.draw(springs, tones, night, looks)
}

function head(to: Way) {
  if (way === to) return
  way = to
  progress = turnBack(progress)
}

function readTones() {
  const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!
  const read = (css: string): Tone => {
    c.fillStyle = css
    c.fillRect(0, 0, 1, 1)
    return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => (v / 255) ** 2.2) as Tone
  }
  night = read(getComputedStyle(canvas.value!).color)[1] > 0.4
  tones = { wood: read(props.wood), stone: read(props.stone), metal: read(props.metal) }
}

useTicker(button, (ms) => {
  const dt = Math.min(ms, 50) / 1000
  if (!moving.value) {
    rested += dt
    if (rested > PAUSE) on.value = !on.value
    return
  }
  rested = 0
  if (!drag?.moved) {
    head(on.value ? 1 : -1)
    progress = Math.min(1, progress + dt / DURATION)
  }
  const busy = follow(springs, poseAt(progress, way), dt) || !!drag || progress < 1
  // At rest one last, finer picture
  paint(busy ? 1 : 2)
  moving.value = busy
}, { active: () => moving.value || (props.loop && !props.disabled && !still.value && !plain.value) })

function press(e: PointerEvent) {
  dragged = false
  if (props.disabled || e.button) return
  drag = { id: e.pointerId, x: e.clientX, from: 0, moved: false }
}
function move(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  const by = e.clientX - drag.x
  if (!drag.moved && Math.abs(by) < 6) return
  if (!drag.moved) {
    button.value!.setPointerCapture(e.pointerId)
    // From here the ball is carried to the other side
    head(on.value ? -1 : 1)
    drag.from = progress
  }
  drag.moved = moving.value = true
  progress = Math.min(1, Math.max(0, drag.from + (way * by) / (canvas.value!.clientWidth * 0.5)))
}
function release(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  dragged = drag.moved
  drag = undefined
  if (dragged && progress > 0.4) on.value = way > 0
}
function toggle() {
  // The click that ends a drag has been dealt with
  if (!dragged) on.value = !on.value
  dragged = false
}

const stops: (() => void)[] = []
onMounted(() => {
  const el = canvas.value!
  const level = levelOf(ROLLING_SWITCH_SUPPORT)
  scene = createScene(el)
  if (!scene) {
    plain.value = true
    return
  }
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const readCalm = () => (still.value = calm.matches)
  readCalm()
  calm.addEventListener('change', readCalm)
  readTones()
  watch(() => props.size, () => {
    const sharp = Math.min(window.devicePixelRatio || 1, 2) * (level === 'full' ? 1 : 0.6)
    el.width = Math.round(props.size * sharp)
    el.height = Math.round(props.size * 0.78 * sharp)
    paint(2)
  }, { immediate: true, flush: 'post' })
  watch(() => [props.wood, props.stone, props.metal], () => {
    readTones()
    paint(2)
  })
  watch(on, (value) => {
    if (still.value) {
      way = value ? 1 : -1
      progress = 1
      springs = springsAt(poseAt(progress, way))
      paint(2)
    }
    else {
      moving.value = true
    }
  })
  watch(moving, (busy, _, clean) => {
    if (busy) clean(watchPace())
  })
  const themes = new MutationObserver(() => {
    readTones()
    paint(2)
  })
  themes.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] })
  const lost = () => (plain.value = true)
  el.addEventListener('webglcontextlost', lost)
  stops.push(() => calm.removeEventListener('change', readCalm), () => themes.disconnect(), () => el.removeEventListener('webglcontextlost', lost))
})
onBeforeUnmount(() => {
  stops.forEach(stop => stop())
  scene?.destroy()
})
</script>

<template>
  <USwitch v-if="plain" v-model="on" size="xl" :disabled="disabled" :aria-label="label" />
  <button
    v-else
    ref="button"
    type="button"
    role="switch"
    class="block max-w-full cursor-pointer touch-pan-y rounded-3xl text-highlighted select-none focus-visible:outline-2 focus-visible:outline-inverted disabled:cursor-not-allowed disabled:opacity-60"
    :aria-checked="on"
    :aria-label="label"
    :disabled="disabled"
    @click="toggle"
    @pointerdown="press"
    @pointermove="move"
    @pointerup="release"
    @pointercancel="release"
  >
    <canvas ref="canvas" aria-hidden="true" class="block aspect-[1/0.78] max-w-full" :style="{ width: `${size}px` }" />
  </button>
</template>

<script lang="ts">
import { LOOKS } from './looks'
import type { Look } from './looks'

const all = () => Object.values(LOOKS)
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { levelOf, watchPace } from '../../../device'
import { useTicker } from '../../../motion'
import { ROUND, SHUTTER, ballAt, wayAt } from './motion'
import { createScene } from './scene'
import type { Paint, Tone } from './scene'
import { ROLLING_ARCH_SUPPORT } from './support'

const props = withDefaults(defineProps<{
  /** Materials of the arch and the ball; with several, every round takes the next */
  looks?: Look[]
  /** Width in px, at most the room there is; the height follows */
  size?: number
  /** 1 is one round in about two seconds */
  speed?: number
  paused?: boolean
  /** Name for screen readers; without it the arch is decoration */
  label?: string
}>(), { looks: all, size: 520, speed: 1 })

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const still = ref(false)
const ready = ref(false)
/** The picture of the arch still gets finer */
const rough = ref(true)
const running = computed(() => ready.value && !still.value && !props.paused)

let scene: ReturnType<typeof createScene>
let paints: Paint[] = []
let night = false
let round = 0
// The first picture, and the one that stays without motion, has the ball near the top
let time = 1.36

function paint() {
  const current = paints[round % paints.length]
  const blur = running.value ? SHUTTER * Math.min(props.speed, 2) : 0
  if (current) scene?.draw(ballAt(wayAt(time - blur)), ballAt(wayAt(time)), current, night)
}

function readTones() {
  const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!
  const read = (css: string): Tone => {
    c.fillStyle = css
    c.fillRect(0, 0, 1, 1)
    return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => (v / 255) ** 2.2) as Tone
  }
  night = read(getComputedStyle(canvas.value!).color)[1] > 0.4
  paints = props.looks.map(l => ({ arch: l.arch, colour: read(l.colour), ball: l.ball.map(h => ({ finish: h.finish, colour: read(h.colour) })) }))
}

useTicker(canvas, (ms) => {
  if (running.value) time += (Math.min(ms, 50) / 1000) * props.speed
  if (time >= ROUND) {
    time %= ROUND
    round++
  }
  paint()
  const current = paints[round % paints.length]
  if (!current || !scene?.done(current)) return
  const next = paints.find(p => !scene!.done(p))
  rough.value = !!next
  if (next && running.value) scene.ahead(next, night)
  else if (next) rough.value = false
}, { active: () => ready.value && (running.value || rough.value) })

const stops: (() => void)[] = []
onMounted(() => {
  const el = canvas.value!
  const level = levelOf(ROLLING_ARCH_SUPPORT)
  scene = level === 'off' ? undefined : createScene(el)
  if (!scene) return
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const readCalm = () => (still.value = calm.matches)
  readCalm()
  calm.addEventListener('change', readCalm)
  ready.value = true
  const redraw = () => {
    readTones()
    scene?.forget()
    rough.value = true
    paint()
  }
  watch(() => props.size, () => {
    const sharp = Math.min(window.devicePixelRatio || 1, 2) * (level === 'full' ? 1 : 0.65)
    el.width = Math.round(props.size * sharp)
    el.height = Math.round(props.size * 0.82 * sharp)
    redraw()
  }, { immediate: true, flush: 'post' })
  watch(() => props.looks, () => {
    round = 0
    redraw()
  })
  watch(running, (on, _, clean) => {
    if (on) clean(watchPace())
    else paint()
  }, { immediate: true })
  const themes = new MutationObserver(redraw)
  themes.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] })
  stops.push(() => calm.removeEventListener('change', readCalm), () => themes.disconnect())
})
onBeforeUnmount(() => {
  stops.forEach(stop => stop())
  scene?.destroy()
})
</script>

<template>
  <canvas
    ref="canvas"
    class="block aspect-[1/0.82] max-w-full text-highlighted"
    :style="{ width: `${size}px` }"
    :role="label ? 'img' : undefined"
    :aria-label="label"
    :aria-hidden="label ? undefined : true"
  />
</template>

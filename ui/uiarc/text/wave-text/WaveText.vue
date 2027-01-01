<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { body, hit, liftOf, move, poseOf, wordsOf } from './wave'
import type { Body, Kick, WaveTextVariant } from './wave'

const props = withDefaults(defineProps<{
  text: string
  as?: 'h1' | 'h2' | 'h3' | 'h4' | 'p' | 'span' | 'div'
  /** `wave` rises and settles, `bounce` hops and lands with a squash, `scatter` knocks letters loose and pulls them home */
  variant?: WaveTextVariant
  /** What starts the motion; `both` sweeps once in view and ripples on hover, `manual` only runs `play()` */
  trigger?: 'hover' | 'in-view' | 'both' | 'manual'
  /** Peak lift as a fraction of the font size */
  amplitude?: number
  /** Seconds between neighbouring letters */
  stagger?: number
  /** Colour of a letter at the top of its travel; `currentColor` keeps one colour. The default is the accent */
  color?: string
}>(), { as: 'span', variant: 'wave', trigger: 'both', amplitude: 0.4, stagger: 0.032, color: undefined })

const root = useTemplateRef<HTMLElement>('root')
const letters: (HTMLElement | null)[] = []
const words = computed(() => wordsOf(props.text))
const count = computed(() => words.value.reduce((sum, w) => sum + w.letters.length, 0))

let bodies: Body[] = []
let queue: Kick[] = []
let clock = 0
let kicks = 0
const awake = ref(false)

function paint(i: number, b: Body) {
  const el = letters[i]
  if (!el) return
  el.style.transform = b.active ? poseOf(b, props.variant) : ''
  el.style.setProperty('--wave-lift', liftOf(b, props.amplitude))
}

useTicker(root, (ms) => {
  clock += ms
  const due = queue.filter(kick => kick.at <= clock)
  if (due.length) queue = queue.filter(kick => kick.at > clock)
  for (const kick of due) {
    const b = bodies[kick.i]
    if (b) hit(b, kick, props.variant, props.amplitude, kicks++)
  }
  let busy = queue.length > 0
  bodies.forEach((b, i) => {
    if (!b.active) return
    move(b, props.variant, Math.min(32, ms) / 1000)
    busy ||= b.active
    paint(i, b)
  })
  awake.value = busy
}, { active: awake })

/** Kicks the letters up to `reach` away from `from`, each a little later and, with `falloff`, weaker */
function ripple(from: number, reach: number, falloff: number) {
  if (!count.value || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  while (bodies.length < count.value) bodies.push(body())
  queue = queue.filter(kick => Math.abs(kick.i - from) > reach)
  for (let i = 0; i < count.value; i++) {
    const distance = Math.abs(i - from)
    if (distance > reach) continue
    queue.push({ at: clock + distance * props.stagger * 1000, i, strength: Math.max(0.25, 1 - distance * falloff), dir: Math.sign(i - from) })
  }
  awake.value = true
}
/** Sends a wave outward from a letter */
function play(from = 0) {
  ripple(Math.max(0, Math.min(count.value - 1, from)), Infinity, 0)
}
defineExpose({ play })

watch(() => props.text, () => {
  bodies = []
  queue = []
  letters.slice(0, count.value).forEach((_, i) => paint(i, body()))
}, { flush: 'post' })

const hover = computed(() => props.trigger === 'hover' || props.trigger === 'both')
let hovered = -1
function follow(e: PointerEvent) {
  if (!hover.value) return
  // A finger keeps its first letter as target, wherever it goes
  const under = e.pointerType === 'mouse' ? e.target as Element : document.elementFromPoint(e.clientX, e.clientY)
  const letter = under?.closest<HTMLElement>('[data-wave-index]')
  if (!letter || !root.value?.contains(letter)) return
  const index = Number(letter.dataset.waveIndex)
  if (index === hovered) return
  // The first letter sends a ripple through the whole line, the next ones a short swell
  if (hovered < 0) ripple(index, Infinity, 0.06)
  else ripple(index, 2, 0.38)
  hovered = index
}

let sight: IntersectionObserver | undefined
onMounted(() => watch(() => props.trigger, (trigger) => {
  sight?.disconnect()
  if (trigger !== 'in-view' && trigger !== 'both') return
  sight = new IntersectionObserver((entries) => {
    if (!entries.some(e => e.isIntersecting)) return
    sight?.disconnect()
    play()
  }, { threshold: 0.6 })
  sight.observe(root.value!)
}, { immediate: true }))
onBeforeUnmount(() => sight?.disconnect())
</script>

<template>
  <component
    :is="as"
    ref="root"
    class="arc-wvt"
    :class="[hover && 'touch-pan-y touch-pinch-zoom', awake && 'arc-wvt-on']"
    :style="color && { '--wave-text-color': color }"
    :data-variant="variant"
    @pointermove="follow"
    @pointerleave="hovered = -1"
  >
    <span class="sr-only select-none">{{ text }}</span>
    <span aria-hidden="true"><template v-for="(word, w) in words" :key="w"><span v-if="word.space">{{ word.space }}</span><span v-else class="inline-block whitespace-nowrap"><span v-for="l in word.letters" :key="l.index" :ref="el => { letters[l.index] = el as HTMLElement | null }" class="arc-wvt-letter" :data-wave-index="l.index">{{ l.char }}</span></span></template></span>
  </component>
</template>

<style>
@layer components {
  .arc-wvt { --wave-text-color: var(--arc-accent); position: relative; display: inline-block; }
}
.arc-wvt-letter { display: inline-block; color: color-mix(in oklab, var(--wave-text-color) calc(var(--wave-lift, 0) * 100%), currentColor); transform-origin: 50% 88%; }
.arc-wvt-on .arc-wvt-letter { will-change: transform; }
</style>

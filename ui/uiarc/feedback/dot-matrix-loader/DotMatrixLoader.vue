<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull } from '../../spring'
import { GLYPHS, lightOf, PLACES, rankOf, smooth } from './patterns'
import type { DotMatrixState, DotMatrixVariant } from './patterns'

const props = withDefaults(defineProps<{
  /** Pattern while loading, and the order in which the dots fill */
  variant?: DotMatrixVariant
  state?: DotMatrixState
  /** From 0 to 1; leave it out while the amount of work is unknown */
  progress?: number
  /** Width and height in px */
  size?: number
  /** Any CSS colour for the dots while loading */
  accent?: string
  /** Accessible name while loading */
  label?: string
  /** Announced, and the accessible name, on success */
  successLabel?: string
  /** Announced, and the accessible name, on an error */
  errorLabel?: string
  /** Hides the loader from assistive technology */
  decorative?: boolean
}>(), {
  variant: 'wave',
  state: 'loading',
  progress: undefined,
  size: 48,
  accent: 'var(--arc-accent)',
  label: 'Loading',
  successLabel: 'Done',
  errorLabel: 'Failed',
  decorative: false,
})

const COUNT = PLACES.length
/** Opacity of a dark dot, of a filled one and of the one that fills last */
const DARK = 0.14
const FULL = 0.78
const LEAD = 0.97
/** How much of the pattern still shows in dots that are not filled yet */
const TRACE = 0.3
/** Dots it takes the leading one to calm down */
const CALM = 1.58
/** Stiffness of the hand-off between pattern and fill, of the progress and of the glyphs */
const BLEND = 90
const SWEEP = 120
const GLYPH = 900

const root = useTemplateRef<HTMLElement>('root')
const circles = useTemplateRef<SVGCircleElement[]>('circles')

const known = computed(() => props.progress !== undefined && Number.isFinite(props.progress))
const part = computed(() => Math.min(1, Math.max(0, known.value ? props.progress! : 0)))
const done = computed(() => props.state !== 'loading')
const name = computed(() => props.state === 'success' ? props.successLabel : props.state === 'error' ? props.errorLabel : props.label)
const color = computed(() => props.state === 'success'
  ? 'var(--dot-matrix-success, var(--arc-success))'
  : props.state === 'error' ? 'var(--dot-matrix-error, var(--arc-danger))' : props.accent)
const a11y = computed(() => {
  if (props.decorative) return {}
  if (done.value) return { 'role': 'img', 'aria-label': name.value }
  const range = known.value ? { 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(part.value * 100) } : {}
  return { 'role': 'progressbar', 'aria-label': name.value, ...range }
})

interface Spring { at: number, speed: number, to: number, stiffness: number }
const spring = (at: number, stiffness: number): Spring => ({ at, speed: 0, to: at, stiffness })
/** Moves the spring and says whether it is still under way */
function step(s: Spring, dt: number) {
  if (s.at === s.to) return false;
  [s.at, s.speed] = pull(s.at, s.speed, s.to, still.value ? Math.max(s.stiffness, 900) : s.stiffness, dt)
  if (Math.abs(s.to - s.at) < 0.0005 && Math.abs(s.speed) < 0.01) {
    s.at = s.to
    s.speed = 0
  }
  return s.at !== s.to
}

/** Reduced motion: one pose that breathes */
const still = ref(false)
const awake = ref(true)
let clock = 0
let rank = rankOf(props.variant)
/** 0 plays the pattern, 1 shows the fill */
const fill = spring(known.value ? 1 : 0, BLEND)
const amount = spring(part.value, SWEEP)
/** 0 shows the loader, 1 the check or the cross */
const result = spring(done.value ? 1 : 0, GLYPH)
const marks = GLYPHS[props.state === 'error' ? 'error' : 'success'].map(v => spring(v, GLYPH))
/** The dots without the glyph as last drawn, and as they were when the variant changed */
let latest: number[] = []
let before: number[] | undefined
/** How far the new variant has taken over */
const change = spring(1, BLEND)

const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Opacity of every dot without the glyph */
function loader() {
  const light = lightOf(props.variant, clock)
  const from = before
  // Half a dot ahead, so that the leading one is lit and not on its way
  const reach = amount.at > 0 ? amount.at * COUNT + 0.5 : 0
  return light.map((l, i) => {
    const playing = DARK + (1 - DARK) * l
    if (!fill.at) return from ? mix(from[i]!, playing, change.at) : playing
    const ahead = reach - rank[i]!
    const trace = DARK + (1 - DARK) * TRACE * l
    const filled = ahead < 1
      ? mix(trace, LEAD, smooth(ahead))
      : FULL + (LEAD - FULL) * Math.max(0, 1 - (ahead - 1) / CALM)
    const now = mix(playing, filled, fill.at)
    return from ? mix(from[i]!, now, change.at) : now
  })
}
function look() {
  if (result.at < 1 || !latest.length) latest = loader()
  return latest.map((l, i) => mix(l, DARK + (1 - DARK) * marks[i]!.at, result.at).toFixed(3))
}

/** Before the first tick, also on the server */
const first = look()
const drawn = [...first]
function draw() {
  look().forEach((v, i) => {
    if (v === drawn[i]) return
    drawn[i] = v
    circles.value?.[i]?.setAttribute('fill-opacity', v)
  })
}

useTicker(root, (ms) => {
  const dt = Math.min(ms, 64)
  if (!still.value) clock += dt
  const under = [fill, amount, change].map(s => step(s, dt)).some(Boolean)
  const over = [result, ...marks].map(s => step(s, dt)).some(Boolean)
  if (change.at === 1) before = undefined
  draw()
  // A check or cross covers whatever still moves below it
  if (!over && (done.value || (still.value && !under))) awake.value = false
}, { active: awake })

watch(() => [props.state, known.value, part.value] as const, ([state, knows, share]) => {
  fill.to = knows ? 1 : 0
  if (knows) {
    // Nothing of an earlier fill is on screen: start empty
    if (!fill.at) amount.at = amount.speed = 0
    amount.to = share
  }
  result.to = state === 'loading' ? 0 : 1
  if (state !== 'loading') GLYPHS[state].forEach((v, i) => {
    marks[i]!.to = v
    if (!result.at) marks[i]!.at = v
  })
  awake.value = true
})
watch(() => props.variant, (variant) => {
  before = latest
  change.at = change.speed = 0
  rank = rankOf(variant)
  awake.value = true
})

onMounted(() => {
  still.value = matchMedia('(prefers-reduced-motion: reduce)').matches
})
</script>

<template>
  <span ref="root" class="dmx relative inline-block shrink-0 align-middle" :style="{ width: `${size}px`, height: `${size}px`, color }" :aria-hidden="decorative || undefined">
    <svg class="block size-full" :class="still && !done && 'dmx-still'" viewBox="0 0 50 50" fill="currentColor" v-bind="a11y">
      <circle v-for="(p, i) in PLACES" :key="i" ref="circles" :cx="p.x" :cy="p.y" r="3.1" :fill-opacity="first[i]" />
    </svg>
    <span v-if="!decorative" class="sr-only" role="status">{{ done ? name : '' }}</span>
  </span>
</template>

<style>
.dmx { transition: color 0.18s var(--arc-ease-standard); }
.dmx-still { animation: dmx-breathe 2.8s ease-in-out infinite; }
@keyframes dmx-breathe { 50% { opacity: 0.55; } }
</style>

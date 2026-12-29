<script lang="ts">
export interface RecordTrack {
  title: string
  /** In seconds; shown until the sound itself says how long it is */
  length: number
  /** Address of the sound, or a function that fetches one on the first play */
  src: string | (() => Promise<string>)
}

type RecordStatus = 'paused' | 'loading' | 'playing' | 'error'

/** Speed of the film while it plays */
const FLOW = 4
/** Seconds the sound takes to come up and to die away, about as long as the film takes */
const RISE = 0.35
const FALL = 0.7
/** Milliseconds a turn of the label takes: half the speed of an LP, which looks calmer */
const TURN = 3600

/** The radii below are percentages of the record's */
const LABEL = 33
const FIRST = 94
const LAST = 41
/** Grooves lie slightly unevenly, so that they read as cut and not as a pattern */
const GROOVES = Array.from({ length: 30 }, (_, i) => ({
  r: LAST + (FIRST - LAST) * (i + 0.3 * Math.sin(i * 2.4)) / 29,
  depth: 0.6 + 0.4 * Math.sin(i * 1.7),
}))

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import LiquidPool from '../../effects/liquid-pool/LiquidPool.vue'
import type { LiquidName } from '../../effects/liquid-pool/liquids'

const props = withDefaults(defineProps<{
  title: string
  artist: string
  /** Under the artist, e.g. the year and the side */
  note?: string
  tracks: RecordTrack[]
  liquid?: LiquidName
  /** 0–1 */
  volume?: number
  playLabel?: string
  pauseLabel?: string
  seekLabel?: string
  loadingText?: string
  errorText?: string
  disabled?: boolean
}>(), {
  note: undefined,
  liquid: 'petrol',
  volume: 1,
  playLabel: 'Play',
  pauseLabel: 'Pause',
  seekLabel: 'Position',
  loadingText: 'Loading',
  errorText: 'This track does not play right now. Try again.',
  disabled: false,
})

/** Index of the track on the needle */
const track = defineModel<number>('track', { default: 0 })

const emit = defineEmits<{
  play: [track: RecordTrack]
  pause: [track: RecordTrack]
  /** The last track is over */
  ended: []
  error: [track: RecordTrack, reason: unknown]
}>()

const id = useId()
const audio = useTemplateRef<HTMLAudioElement>('audio')
const status = ref<RecordStatus>('paused')
const at = ref(0)
const lengths = ref<Record<number, number>>({})
const said = ref('')

const current = computed(() => props.tracks[track.value])
const length = computed(() => lengths.value[track.value] ?? current.value?.length ?? 0)
const on = computed(() => status.value === 'playing' || status.value === 'loading')
/** The smooth rings between the tracks, from the rim inwards */
const gaps = computed(() => {
  const all = props.tracks.reduce((sum, t) => sum + t.length, 0) || 1
  let sum = 0
  return props.tracks.slice(0, -1).map(t => FIRST - (FIRST - LAST) * (sum += t.length) / all)
})
/** What is printed on the label, and its size so that a long name fits on its arc */
const print = computed(() => [props.title, props.note ? `${props.artist}, ${props.note}` : props.artist]
  .map((text, i) => ({ text, size: Math.min(i ? 4.6 : 5.2, 118 / text.length) })))

/** The track whose sound is in the player, and the latest order to it */
let loaded: number | undefined
let turn = 0
let fade = 0
let gone = false

/** False where only the buttons on the device set the volume, as on iOS */
let fades = true

/** Brings the volume to `to`; the clock is a timer, as frames stop in a tab out of sight */
function ramp(to: number, seconds: number, then?: () => void) {
  clearInterval(fade)
  const el = audio.value
  if (!el) return
  if (!fades) return then?.()
  const from = el.volume
  const start = performance.now()
  fade = window.setInterval(() => {
    const t = Math.min(1, (performance.now() - start) / 1000 / seconds)
    el.volume = Math.min(1, Math.max(0, from + (to - from) * t))
    if (t < 1) return
    clearInterval(fade)
    then?.()
  }, 30)
}

async function play() {
  const el = audio.value
  const chosen = current.value
  if (!el || !chosen || props.disabled) return
  const mine = ++turn
  const index = track.value
  status.value = 'loading'
  said.value = ''
  // A pause still dying away must not stop the sound that starts now
  clearInterval(fade)
  try {
    if (loaded !== index) {
      el.pause()
      loaded = undefined
      // Loading inside the press itself lets iOS play a sound that is only fetched after it
      if (typeof chosen.src !== 'string') el.load()
      const src = typeof chosen.src === 'string' ? chosen.src : await chosen.src()
      if (gone || mine !== turn) return
      const from = at.value
      el.src = src
      loaded = index
      if (from) el.currentTime = from
      el.volume = 0
    }
    await el.play()
  }
  catch (reason) {
    if (gone || mine !== turn) return
    fail(reason)
    return
  }
  if (gone || mine !== turn) return
  status.value = 'playing'
  ramp(props.volume, RISE)
  emit('play', chosen)
}

function pause() {
  if (!on.value) return
  const was = status.value
  turn++
  status.value = 'paused'
  ramp(0, FALL, () => audio.value?.pause())
  if (was === 'playing' && current.value) emit('pause', current.value)
}

function fail(reason: unknown) {
  turn++
  clearInterval(fade)
  audio.value?.pause()
  loaded = undefined
  status.value = 'error'
  said.value = `${current.value?.title}: ${props.errorText}`
  if (current.value) emit('error', current.value, reason)
}

const toggle = () => on.value ? pause() : play()

function choose(index: number) {
  if (index === track.value) return toggle()
  track.value = index
  start(index)
}

function start(index: number) {
  at.value = 0
  said.value = props.tracks[index]?.title ?? ''
  // The model reads as the old value until the parent has rendered
  Promise.resolve().then(play)
}

function onEnded() {
  if (track.value < props.tracks.length - 1) {
    const next = track.value + 1
    track.value = next
    start(next)
    return
  }
  turn++
  status.value = 'paused'
  at.value = 0
  track.value = 0
  emit('ended')
}

function onTime() {
  const el = audio.value
  if (el && loaded === track.value) at.value = el.currentTime
}

function onLength() {
  const el = audio.value
  if (el && loaded !== undefined && Number.isFinite(el.duration)) lengths.value[loaded] = el.duration
}

/** The sound broke off on the way; what goes wrong at the start comes in through `play` */
function onError() {
  if (status.value === 'playing') fail(audio.value?.error)
}

function onSeek(e: Event) {
  const to = Number((e.target as HTMLInputElement).value)
  at.value = to
  if (audio.value && loaded === track.value) audio.value.currentTime = to
}

watch(() => props.volume, (to) => {
  if (status.value === 'playing') ramp(to, 0.1)
})
watch(() => props.disabled, (now) => {
  if (now) pause()
})

const label = useTemplateRef<SVGElement>('label')
let spin: Animation | undefined
let easing = 0

/** Brings the label up to speed, or to a stop, along with the film */
function turnTo(speed: number, now?: number) {
  cancelAnimationFrame(easing)
  if (!spin || matchMedia('(prefers-reduced-motion: reduce)').matches) return spin?.pause()
  const from = now ?? (spin.playState === 'running' ? spin.playbackRate : 0)
  const start = performance.now()
  spin.playbackRate = from
  spin.play()
  const ease = (now: number) => {
    const t = Math.min(1, Math.max(0, (now - start) / 1000))
    if (!spin) return
    spin.playbackRate = from + (speed - from) * t * (2 - t)
    if (t < 1) easing = requestAnimationFrame(ease)
    else if (!speed) spin.pause()
  }
  easing = requestAnimationFrame(ease)
}

onMounted(() => {
  spin = label.value?.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: TURN, iterations: Infinity })
  spin?.pause()
  // iOS takes a new volume at first and puts it back a moment later
  const probe = new Audio()
  probe.volume = 0
  setTimeout(() => (fades = probe.volume === 0), 100)
})
const onScreen = useOnScreen(label)
watch([() => status.value === 'playing', onScreen] as const, ([playing, seen], [, saw]) => {
  if (seen && saw) return turnTo(playing ? 1 : 0)
  cancelAnimationFrame(easing)
  spin?.pause()
  // Back in view it turns as if it had never stopped
  if (seen && playing) turnTo(1, 1)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(easing)
  spin?.cancel()
  spin = undefined
  gone = true
  clearInterval(fade)
  audio.value?.pause()
})

defineExpose({ play, pause })
</script>

<template>
  <section class="lrb @container w-full" :aria-labelledby="`${id}-title`">
    <div class="flex flex-col items-center gap-9 @2xl:flex-row @2xl:gap-14">
      <div class="relative shrink-0 rounded-full">
        <LiquidPool class="block!" default-filled :liquid="liquid" :drift="status === 'playing' ? FLOW : 0" :disabled="disabled">
          <button
            type="button"
            class="lrb-disc block size-74 cursor-pointer rounded-full select-none disabled:cursor-not-allowed @2xl:size-84"
            :aria-label="`${on ? pauseLabel : playLabel} ${title}`"
            :disabled="disabled"
            @click="toggle"
          />
        </LiquidPool>

        <!-- What makes the disc a record: grooves in the film, and a paper label that turns -->
        <div class="lrb-record pointer-events-none absolute inset-0 z-20 grid place-items-center" aria-hidden="true">
          <svg viewBox="-100 -100 200 200" class="lrb-cut">
            <circle v-for="g in GROOVES" :key="g.r" :r="g.r" :opacity="g.depth" />
            <circle v-for="r in gaps" :key="r" :r="r" class="lrb-gap" />
          </svg>
          <svg viewBox="-100 -100 200 200" class="lrb-shine">
            <circle v-for="g in GROOVES" :key="g.r" :r="g.r + 0.6" :opacity="g.depth" />
          </svg>
          <svg ref="label" viewBox="-100 -100 200 200">
            <circle :r="LABEL" class="lrb-paper" />
            <circle :r="LABEL - 2" class="lrb-line" />
            <path :id="`${id}-over`" d="M-24,0A24,24 0 0 1 24,0" fill="none" />
            <path :id="`${id}-under`" d="M-27.5,0A27.5,27.5 0 0 0 27.5,0" fill="none" />
            <text v-for="(line, i) in print" :key="i" :font-size="line.size" :font-weight="i ? 450 : 650">
              <textPath :href="`#${id}-${i ? 'under' : 'over'}`" startOffset="50%" text-anchor="middle">{{ line.text }}</textPath>
            </text>
          </svg>
          <UIcon :name="on ? 'i-lucide-pause' : 'i-lucide-play'" class="lrb-glyph size-9" />
        </div>
      </div>

      <div class="w-full min-w-0 @2xl:flex-1">
        <h3 :id="`${id}-title`" class="text-[28px]/8 font-semibold tracking-[-0.02em] text-highlighted">{{ title }}</h3>
        <p class="mt-1.5 text-[15px]/6 text-muted">{{ artist }}<template v-if="note">, {{ note }}</template></p>

        <ol class="mt-6">
          <li v-for="(t, i) in tracks" :key="t.title" class="relative border-t border-default">
            <button
              type="button"
              class="lrb-track flex w-full cursor-pointer items-baseline gap-4 rounded-sm py-3.5 text-left text-[15px]/6 disabled:cursor-not-allowed"
              :class="i === track ? 'font-medium text-highlighted' : 'text-muted'"
              :aria-current="i === track || undefined"
              :disabled="disabled"
              @click="choose(i)"
            >
              <span class="min-w-0 flex-1 truncate">{{ t.title }}</span>
              <span class="shrink-0 text-sm/6 font-normal text-muted tabular-nums">
                <template v-if="i === track && status === 'loading'">{{ loadingText }}</template>
                <template v-else-if="i === track && (at || on)">{{ clock(at) }} / {{ clock(length) }}</template>
                <template v-else>{{ clock(lengths[i] ?? t.length) }}</template>
              </span>
            </button>
            <input
              v-if="i === track"
              type="range"
              class="lrb-seek"
              min="0"
              :max="length"
              step="any"
              :value="at"
              :style="{ '--lrb-at': length ? at / length : 0 }"
              :aria-label="`${seekLabel}, ${t.title}`"
              :aria-valuetext="`${clock(at)} of ${clock(length)}`"
              :disabled="disabled"
              @input="onSeek"
            >
          </li>
        </ol>
        <p class="mt-3 min-h-5 text-[13px]/5 text-error">{{ status === 'error' ? errorText : '' }}</p>
      </div>
    </div>
    <audio ref="audio" preload="none" @timeupdate="onTime" @durationchange="onLength" @ended="onEnded" @error="onError" />
    <p class="sr-only" role="status">{{ said }}</p>
  </section>
</template>

<style>
.lrb-disc {
  background: var(--ui-bg-elevated);
  outline: none;
  -webkit-tap-highlight-color: transparent;
}

.lrb-disc:focus-visible,
.lrb-track:focus-visible {
  outline: 2px solid var(--ui-text-highlighted);
  outline-offset: 4px;
}

.lrb-track {
  outline: none;
  transition: color 0.15s;
}

.lrb-track:not(:disabled):hover {
  color: var(--ui-text-highlighted);
}

.lrb-glyph {
  --icon-stroke: 1.75;
  position: relative;
  z-index: 1;
  color: #1d1b18;
}

.lrb-record > * {
  grid-area: 1 / 1;
}

.lrb-record circle {
  fill: none;
}

.lrb-cut {
  stroke: #05070c;
  stroke-width: 0.55;
  opacity: 0.45;
}

.lrb-cut .lrb-gap {
  stroke-width: 1.5;
}

/* Grooves catch the light in two opposite wedges, which stay put while the record turns */
.lrb-shine {
  stroke: #fff;
  stroke-width: 0.45;
  opacity: 0.42;
  mask-image: conic-gradient(from -45deg, #000, transparent 12% 38%, #000 50%, transparent 62% 88%, #000);
}

.lrb-record .lrb-paper {
  fill: #ece7db;
}

.lrb-record .lrb-line {
  stroke: #1d1b18;
  stroke-width: 0.35;
  opacity: 0.45;
}

.lrb-record text {
  fill: #1d1b18;
  letter-spacing: 0.02em;
}

/* The line under the current track fills up as it plays */
.lrb-seek {
  --lrb-line: 2px;
  position: absolute;
  inset: auto 0 -11px;
  z-index: 1;
  width: 100%;
  height: 21px;
  cursor: pointer;
  appearance: none;
  outline: none;
  background: linear-gradient(var(--ui-text-highlighted) 0 0) 0 50% / calc(var(--lrb-at) * 100%) var(--lrb-line) no-repeat;
}

.lrb-seek::-webkit-slider-thumb {
  width: 12px;
  height: 12px;
  appearance: none;
  border-radius: 50%;
  background: var(--ui-text-highlighted);
  opacity: 0;
  transition: opacity 0.15s;
}

.lrb-seek::-moz-range-thumb {
  width: 12px;
  height: 12px;
  border: 0;
  border-radius: 50%;
  background: var(--ui-text-highlighted);
  opacity: 0;
  transition: opacity 0.15s;
}

.lrb-seek:is(:hover, :active, :focus-visible)::-webkit-slider-thumb {
  opacity: 1;
}

.lrb-seek:is(:hover, :active, :focus-visible)::-moz-range-thumb {
  opacity: 1;
}

.lrb-seek:focus-visible::-webkit-slider-thumb {
  outline: 2px solid var(--ui-text-highlighted);
  outline-offset: 3px;
}

.lrb-seek:focus-visible::-moz-range-thumb {
  outline: 2px solid var(--ui-text-highlighted);
  outline-offset: 3px;
}

.lrb-seek:disabled {
  cursor: not-allowed;
}
</style>

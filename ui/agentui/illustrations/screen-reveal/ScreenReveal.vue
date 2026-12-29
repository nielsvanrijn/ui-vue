<script lang="ts">
export type ScreenRevealPart = 'rail' | 'title' | 'rise' | 'after'

/** The film's length the timings below are written for, in ms */
const LENGTH = 2800

/** When a kind of part starts, how far apart its parts follow and how long each takes */
const CUES: Record<ScreenRevealPart, { at: number, step: number, take: number }> = {
  rail: { at: 250, step: 50, take: 600 },
  title: { at: 380, step: 80, take: 340 },
  rise: { at: 560, step: 130, take: 460 },
  after: { at: 2320, step: 50, take: 440 },
}
const OUT = 'cubic-bezier(0.22, 1, 0.36, 1)'

/** What is left of the way at time t (0–1): a spring that goes a tenth past its place and comes back */
function spring(t: number) {
  const s = t * 0.6
  return Math.exp(-13.4 * s) * (Math.cos(18 * s) + (13.4 / 18) * Math.sin(18 * s))
}

/** Out of its own slot: the clip moves against the slide, so the part never shows beside the slot */
function railFrames(el: HTMLElement, dir: 1 | -1): Keyframe[] {
  // An SVG element has no offsetWidth
  const way = (el.offsetWidth || el.getBoundingClientRect().width) + 4
  return Array.from({ length: 31 }, (_, i) => {
    const t = i / 30
    const x = i === 30 ? 0 : -way * spring(t)
    const cut = Math.max(0, -x)
    return {
      offset: t,
      translate: `${(x * dir).toFixed(2)}px`,
      clipPath: dir === 1 ? `inset(-4px -6px -4px ${cut.toFixed(2)}px)` : `inset(-4px ${cut.toFixed(2)}px -4px -6px)`,
      opacity: Math.min(1, t * 6),
      filter: `blur(${(4 * Math.max(0, 1 - t * 4)).toFixed(2)}px)`,
    }
  })
}

function framesFor(part: ScreenRevealPart, el: HTMLElement, dir: 1 | -1): { frames: Keyframe[], easing: string } {
  if (part === 'rail') return { frames: railFrames(el, dir), easing: 'linear' }
  if (part === 'title') {
    return {
      frames: [
        { clipPath: dir === 1 ? 'inset(-4px 100% -4px -4px)' : 'inset(-4px -4px -4px 100%)', filter: 'blur(3px)' },
        { clipPath: 'inset(-4px)', filter: 'blur(0px)' },
      ],
      easing: OUT,
    }
  }
  return { frames: [{ opacity: 0, translate: '0 14px', filter: 'blur(6px)' }, { translate: '0 0', filter: 'blur(0px)' }], easing: OUT }
}
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'

const props = withDefaults(defineProps<{
  /** The point the camera zooms on, in px from the screen's top left */
  focus?: { x: number, y: number }
  /** How close the camera starts; 1 is the whole screen */
  zoom?: number
  /** Length of the whole film in ms; every part's timing scales with it */
  duration?: number
  /** Play when the screen first scrolls into view, or right away */
  trigger?: 'view' | 'mount'
  /** Change it to play the film again */
  replayKey?: string | number
}>(), {
  focus: () => ({ x: 0, y: 0 }),
  zoom: 1.75,
  duration: LENGTH,
  trigger: 'view',
  replayKey: undefined,
})

const emit = defineEmits<{
  /** The film has ended, or was skipped for reduced motion */
  done: []
}>()

defineSlots<{
  /** The screen; mark its parts with data-reveal: rail, title, rise or after */
  default?: () => unknown
}>()

const frame = useTemplateRef<HTMLElement>('frame')
const camera = useTemplateRef<HTMLElement>('camera')
/** idle: waiting to be seen · playing · done: the screen as it is */
const state = ref<'idle' | 'playing' | 'done'>('idle')

let running: Animation[] = []
let io: IntersectionObserver | undefined
let motion: MediaQueryList | undefined

// Cancelled, not held: nothing of the film stays behind on the screen's own styles
function stop() {
  const list = running
  running = []
  for (const a of list) {
    a.onfinish = null
    a.cancel()
  }
}
function end() {
  stop()
  state.value = 'done'
  emit('done')
}

function partsOf(root: HTMLElement) {
  const parts: Record<ScreenRevealPart, HTMLElement[]> = { rail: [], title: [], rise: [], after: [] }
  for (const el of root.querySelectorAll<HTMLElement>('[data-reveal]')) {
    // A screen reveal inside this one directs its own parts
    if (el.closest('.ui-srv') !== frame.value) continue
    parts[el.dataset.reveal as ScreenRevealPart]?.push(el)
  }
  return parts
}

function play() {
  io?.disconnect()
  stop()
  const cam = camera.value
  if (!cam) return
  if (motion?.matches || typeof cam.animate !== 'function') return end()

  const length = Number.isFinite(props.duration) && props.duration > 0 ? props.duration : LENGTH
  const k = length / LENGTH
  const zoom = Number.isFinite(props.zoom) ? Math.max(1, props.zoom) : 1.75
  const dir = getComputedStyle(cam).direction === 'rtl' ? -1 : 1
  const origin = `${props.focus.x || 0}px ${props.focus.y || 0}px`

  const film = cam.animate([
    { offset: 0, transform: `scale(${zoom})`, transformOrigin: origin, easing: 'cubic-bezier(0.3, 0.2, 0.5, 1)' },
    { offset: 0.8, transform: `scale(${Math.max(1, zoom * 0.945)})`, transformOrigin: origin, easing: 'cubic-bezier(0.7, 0, 0.2, 1)' },
    { offset: 1, transform: 'scale(1)', transformOrigin: origin },
  ], { duration: length, fill: 'both' })
  running.push(
    film,
    cam.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400 * k, fill: 'both' }),
    cam.animate([
      { offset: 0, filter: 'blur(18px)' },
      { offset: 0.2, filter: 'blur(17px)', easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
      { offset: 1, filter: 'blur(0px)' },
    ], { duration: 950 * k }),
  )

  for (const [part, els] of Object.entries(partsOf(cam)) as [ScreenRevealPart, HTMLElement[]][]) {
    const { at, step, take } = CUES[part]
    // Many parts follow each other closer, so the last one lands before the film ends
    const gap = els.length > 1 ? Math.min(step, (LENGTH - at - take) / (els.length - 1)) : 0
    els.forEach((el, i) => {
      const { frames, easing } = framesFor(part, el, dir)
      running.push(el.animate(frames, { delay: (at + gap * i) * k, duration: take * k, easing, fill: 'backwards' }))
    })
  }
  film.onfinish = end
  state.value = 'playing'
}

function onMotion() {
  if (motion?.matches && state.value !== 'done') end()
}

function watchView() {
  const el = frame.value
  if (!el || typeof IntersectionObserver === 'undefined') return play()
  io = new IntersectionObserver((entries) => {
    const e = entries.at(-1)
    // A third of the frame, or for a frame taller than the window a third of the window
    if (e?.isIntersecting && (e.intersectionRatio >= 0.33 || e.intersectionRect.height >= (e.rootBounds?.height ?? innerHeight) * 0.33)) play()
  }, { threshold: [0, 0.1, 0.2, 0.33, 0.5] })
  io.observe(el)
}

onMounted(() => {
  motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  motion.addEventListener('change', onMotion)
  if (motion.matches) end()
  else if (props.trigger === 'mount') play()
  else watchView()
})
watch(() => props.replayKey, play, { flush: 'post' })
onBeforeUnmount(() => {
  io?.disconnect()
  motion?.removeEventListener('change', onMotion)
  stop()
})
</script>

<template>
  <div ref="frame" class="ui-srv" :data-state="state">
    <div ref="camera" class="srv-camera">
      <slot />
    </div>
  </div>
</template>

<style>
.ui-srv { position: relative; overflow: hidden; }
.srv-camera { height: 100%; }
/* The first frame until the film starts. Without scripts or with reduced motion the screen just shows */
@media (scripting: enabled) and (prefers-reduced-motion: no-preference) {
  .ui-srv[data-state="idle"] > .srv-camera { opacity: 0; }
}
</style>

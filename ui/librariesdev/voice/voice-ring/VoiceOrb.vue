<script lang="ts">
import type { OrbBounds, VoiceOrbProps } from './types'
import type { OrbTint } from './engine/paint'

const LABELS: Record<string, string> = {
  idle: 'Waiting',
  listening: 'Listening',
  speaking: 'Speaking',
  processing: 'Thinking',
}
// The hover bend's strength when it is simply on
const HOVER_BEND = 0.55
// Capped near 60 fps: a 120 Hz display would double the paint work for no visible gain
const FRAME_MS = 1000 / 62
const MEASURE_MS = 500

/** A CSS colour as an RGB triple: #rgb, #rrggbb and rgb()/rgba(); anything else gives no tint */
function parseTint(color: string | undefined): OrbTint | undefined {
  const c = color?.trim() ?? ''
  const hex = c.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1]
  if (hex) {
    const n = Number.parseInt(hex.length === 3 ? hex.replace(/./g, d => d + d) : hex, 16)
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
  }
  const fn = c.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i)
  return fn ? { r: Number(fn[1]), g: Number(fn[2]), b: Number(fn[3]) } : undefined
}

function boundsElement(given: VoiceOrbProps['directionBounds']): Element | null {
  const bounds: OrbBounds | undefined = typeof given === 'function' ? given() : given
  return (bounds && '$el' in bounds ? bounds.$el as Element : bounds) ?? null
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { acquireAnalyser } from './audio'
import { ACCENT_COLORS, EMOTION_COLORS, GlowFollower } from './emotion'
import { bendFrame, bendRadius, bendReach } from './engine/bend'
import { EdgeBounce, LEAN_DEFAULTS, leanFrame, leanReach } from './engine/lean'
import { paintFrame } from './engine/paint'
import type { OrbGlow } from './engine/paint'
import type { VoiceInput } from './engine/types'
import { PRESETS, resolvePreset } from './presets'
import { useReducedMotion, useResolvedTheme } from './theme'
import { VoiceFollower } from './voice'

const props = withDefaults(defineProps<VoiceOrbProps>(), {
  type: 'orbit',
  state: 'listening',
  size: 160,
  sensitivity: 0.85,
  threshold: 0.04,
  release: 0.32,
  idle: 0.1,
  calm: 0.4,
  emotion: null,
  saturation: 2,
  accent: null,
  gradientAngle: 99,
  gradientSpin: 12,
  neutral: 1,
  colorBrightness: 1.02,
  colorHue: 0,
  gradientStart: 0.1,
  gradientWidth: 0.6,
  hoverBend: false,
  theme: 'auto',
  speed: 1,
  paused: false,
  dots: 1,
})

const emit = defineEmits<{
  /** Every frame, with the shaped level (0–1) */
  level: [level: number]
}>()

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const theme = useResolvedTheme(() => props.theme, canvas)
const reduced = useReducedMotion()
const mounted = ref(false)

// They outlive every prop change, so the envelope never drops to silence mid-sentence
const follower = new VoiceFollower()
const glower = new GlowFollower()

const preset = computed(() => PRESETS[props.type in PRESETS ? props.type : 'orbit'])
const dotSize = computed(() => props.dotSize ?? preset.value.dotSize ?? 1)
// How far short of the edge the lean stops: the prop, else the type's own
const margin = computed(() => props.directionMargin ?? preset.value.margin ?? 32)
const lean = computed(() => {
  const own = { ...LEAN_DEFAULTS, ...preset.value.lean }
  return {
    move: props.directionMove ?? own.move,
    pull: props.directionPull ?? own.pull,
    deform: props.directionDeform ?? own.deform,
    squash: props.directionSquash ?? own.squash,
    lens: props.directionLens ?? own.lens,
    stretch: props.directionStretch ?? own.stretch,
    split: props.directionSplit ?? own.split,
    blur: props.directionBlur ?? own.blur,
    bounce: props.directionBounce ?? own.bounce,
  }
})
const bendStrength = computed(() => props.hoverBend === true ? HOVER_BEND : Math.max(0, Math.min(1, Number(props.hoverBend))))
const emotionTint = computed(() => props.emotion ? props.emotionColors?.[props.emotion] ?? EMOTION_COLORS[props.emotion] : null)
// Saturation past 1 is vividness: the colour itself purer and deeper
const colors = computed(() => ({
  saturation: Math.min(1, props.saturation),
  vivid: Math.max(0, Math.min(1, props.saturation - 1)),
  brightness: props.colorBrightness,
  hue: props.colorHue,
  start: props.gradientStart,
  width: props.gradientWidth,
  accent: props.accent ? ACCENT_COLORS[props.accent] : null,
  angle: props.gradientAngle,
  spin: props.gradientSpin,
  neutral: props.neutral,
  size: props.size,
}))

// The canvas reaches past the orb's box by as far as the lean can carry it, but no further than the
// edge it leans up to; negative margins keep the layout at `size`
const reach = computed(() => props.direction == null ? 0 : leanReach(lean.value, props.size))
const room = shallowRef<[number, number]>([Infinity, Infinity])
const left = computed(() => Math.min(reach.value, room.value[0]))
const right = computed(() => Math.min(reach.value, room.value[1]))
const padL = computed(() => reach.value ? left.value + margin.value : 0)
const padR = computed(() => reach.value ? right.value + margin.value : 0)

const node = shallowRef<AnalyserNode | null>(null)
// Processing moves on its own, so it needs the loop even with no source
const hasSource = computed(() => !!props.stream || !!props.analyser || props.level != null || props.state === 'processing')
const still = computed(() => props.paused || reduced.value)

const pointer = { x: 0, y: 0, over: false }
function onPointerMove(e: PointerEvent) {
  if (e.pointerType === 'touch' || !canvas.value) return
  const r = canvas.value.getBoundingClientRect()
  // An ancestor's transform may scale the canvas
  const k = (props.size + padL.value + padR.value) / (r.width || 1)
  pointer.x = (e.clientX - r.left) * k - padL.value
  pointer.y = (e.clientY - r.top) * k
  pointer.over = true
}
function onPointerLeave() {
  pointer.over = false
}

/** Sizes the canvas, paints a first frame and runs the loop; returns what stops it */
function run(el: HTMLCanvasElement): (() => void) | undefined {
  const { size, speed } = props
  const [l, r, pl, pr] = [left.value, right.value, padL.value, padR.value]
  const dpr = Math.min(2, devicePixelRatio || 1)
  el.width = Math.round((size + pl + pr) * dpr)
  el.height = Math.round(size * dpr)
  const ctx = el.getContext('2d')
  if (!ctx) return

  const resolved = resolvePreset(props.type, size, props.dots, dotSize.value)
  const opts = props.opts ? { ...resolved.opts, ...props.opts } : resolved.opts
  const frameFn = props.frame ?? resolved.frame
  const tint = parseTint(props.color)
  const dark = theme.value === 'dark'

  // The bounce off the edge chases how hard the last frame pressed on it
  const bounce = new EdgeBounce()
  let press = 0
  let bend = 0
  let bx = size / 2
  let by = size / 2

  function draw(voice: VoiceInput, glow: OrbGlow, dt: number) {
    ctx!.setTransform(dpr, 0, 0, dpr, pl * dpr, 0)
    ctx!.clearRect(-pl, 0, size + pl + pr, size)
    const hit = still.value ? 0 : bounce.step(press, dt)
    let frame = leanFrame(frameFn(size, follower.t, voice, opts), voice.pan, size, lean.value, [l, r], hit)
    press = frame.contact?.press ?? 0
    // Bends toward the pointer only while no voice moves the orb
    const strength = bendStrength.value
    if (strength > 0) {
      const radius = bendRadius(frame, size)
      const quiet = props.state === 'idle' || props.state === 'processing'
      const near = pointer.over && quiet && !still.value ? bendReach(Math.hypot(pointer.x - size / 2, pointer.y - size / 2) - radius, radius) : 0
      bend += (near - bend) * (1 - Math.exp(-dt / 0.14))
      // A fresh approach starts where the pointer is, not from the middle
      const follow = bend < 0.01 ? 1 : 1 - Math.exp(-dt / 0.05)
      bx += (pointer.x - bx) * follow
      by += (pointer.y - by) * follow
      if (bend > 0.002) frame = bendFrame(frame, size, { x: bx, y: by, amount: bend * strength })
    }
    // On the ink types the emotion is the colour of the gradient, over a fixed accent if there is one
    const c = colors.value
    const e = glow.amount
    const base = c.accent
    const accent = base
      ? { r: base.r + (glow.r - base.r) * e, g: base.g + (glow.g - base.g) * e, b: base.b + (glow.b - base.b) * e }
      : { r: glow.r, g: glow.g, b: glow.b }
    // Luminous frames take the emotion as a shift of their own spectrum, tubes as a wash over their greys
    paintFrame(ctx!, frame, dark, tint, frame.light || frame.tube ? glow : undefined, {
      ...c,
      accent,
      saturation: c.saturation * (base ? 1 : e),
      angle: c.angle + c.spin * follower.clock,
    })
  }

  // The room from the orb's box to the edges it leans up to; a change resizes the canvas
  let lastMeasure = -Infinity
  function measure(now: number) {
    if (!reach.value || now - lastMeasure < MEASURE_MS) return
    lastMeasure = now
    const box = el.getBoundingClientRect().left + pl
    const within = boundsElement(props.directionBounds)?.getBoundingClientRect()
    const next: [number, number] = [
      Math.max(0, Math.floor(box - (within?.left ?? 0) - margin.value)),
      Math.max(0, Math.floor((within?.right ?? document.documentElement.clientWidth) - box - size - margin.value)),
    ]
    const was = room.value
    if (Math.abs(was[0] - next[0]) > 1 || Math.abs(was[1] - next[1]) > 1) room.value = next
  }

  let lastStep = 0
  function step(now: number) {
    measure(now)
    const dt = lastStep ? Math.min(0.05, (now - lastStep) / 1000) : 1 / 60
    lastStep = now
    const gain = props.sensitivity * resolved.gain
    const analyser = node.value ?? props.analyser
    // Waiting and processing do not listen, whatever is attached
    if (props.state !== 'listening' && props.state !== 'speaking') follower.readSilence()
    else if (analyser) follower.readAnalyser(analyser, gain, dt)
    else if (props.level != null) follower.readLevel(typeof props.level === 'function' ? props.level() : props.level, gain)
    else follower.readSilence()
    const voice = follower.step(dt, {
      sensitivity: props.sensitivity,
      threshold: props.threshold,
      attack: props.attack ?? preset.value.attack ?? 0.06,
      release: props.release,
      idle: props.idle,
      driveGain: resolved.driveGain * (props.voiceSpeed ?? preset.value.voiceSpeed ?? 1),
      calm: props.calm,
      rate: resolved.speed * speed,
      processing: props.state === 'processing',
      direction: typeof props.direction === 'function' ? props.direction() : props.direction ?? 0,
    }, reduced.value)
    emit('level', voice.level)
    // A still orb shows the emotion at once
    draw(voice, glower.step(dt, emotionTint.value, follower.clock, size, still.value), dt)
  }

  step(performance.now())
  if (props.paused || (reduced.value && !hasSource.value)) return

  let raf = 0
  let running = false
  let visible = true
  let lastPaint = 0
  function loop(now: number) {
    if (!running) return
    raf = requestAnimationFrame(loop)
    if (now - lastPaint < FRAME_MS) return
    lastPaint = now
    step(now)
  }
  function start() {
    if (running) return
    running = true
    // The gap while stopped is not time the orb lived through
    lastStep = 0
    raf = requestAnimationFrame(loop)
  }
  function stop() {
    running = false
    cancelAnimationFrame(raf)
  }
  function onVisibility() {
    if (visible && document.visibilityState !== 'hidden') start()
    else stop()
  }
  const io = new IntersectionObserver((entries) => {
    visible = entries.at(-1)!.isIntersecting
    onVisibility()
  })
  io.observe(el)
  document.addEventListener('visibilitychange', onVisibility)
  return () => {
    stop()
    io.disconnect()
    document.removeEventListener('visibilitychange', onVisibility)
  }
}

// The loop reads its live inputs from the props; only these start it again. A still orb also repaints
// with its colours
let stopLoop: (() => void) | undefined
watch([
  mounted,
  () => props.type,
  () => props.size,
  reach,
  left,
  right,
  margin,
  theme,
  () => props.speed,
  () => props.paused,
  reduced,
  hasSource,
  () => props.color,
  () => props.dots,
  dotSize,
  () => props.opts ? JSON.stringify(props.opts) : '',
  () => props.frame,
  () => still.value ? JSON.stringify([emotionTint.value, colors.value]) : '',
], () => {
  stopLoop?.()
  stopLoop = mounted.value && canvas.value ? run(canvas.value) : undefined
}, { flush: 'post' })

let releaseNode: (() => void) | undefined
watch([mounted, () => props.stream], () => {
  releaseNode?.()
  const lease = mounted.value && props.stream ? acquireAnalyser(props.stream) : null
  node.value = lease?.analyser ?? null
  releaseNode = lease?.release
}, { flush: 'post' })

function stopPointer() {
  window.removeEventListener('pointermove', onPointerMove)
  document.documentElement.removeEventListener('pointerleave', onPointerLeave)
  pointer.over = false
}
watch(() => mounted.value && bendStrength.value > 0 && !reduced.value, (on) => {
  stopPointer()
  if (!on || !matchMedia('(hover: hover) and (pointer: fine)').matches) return
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  document.documentElement.addEventListener('pointerleave', onPointerLeave)
})

onMounted(() => { mounted.value = true })
onBeforeUnmount(() => {
  mounted.value = false
  stopLoop?.()
  releaseNode?.()
  stopPointer()
})

defineExpose({ element: canvas })
</script>

<template>
  <canvas
    ref="canvas"
    role="img"
    :aria-label="LABELS[state]"
    :style="{ display: 'block', width: `${size + padL + padR}px`, height: `${size}px`, marginLeft: `${-padL}px`, marginRight: `${-padR}px` }"
  />
</template>

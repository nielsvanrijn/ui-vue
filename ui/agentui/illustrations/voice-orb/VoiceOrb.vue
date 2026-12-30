<script lang="ts">
export type VoiceOrbState = 'idle' | 'listening' | 'thinking' | 'speaking'

const STATES: VoiceOrbState[] = ['idle', 'listening', 'thinking', 'speaking']
const RING_ROWS = 6

const TEXTS: Record<VoiceOrbState, string> = {
  idle: 'Tap to speak',
  listening: 'Listening',
  thinking: 'Thinking',
  speaking: 'Speaking',
}

/** Resolves any CSS colour to RGB by painting it on a 1×1 canvas */
function toRgb(color: string, probe: CanvasRenderingContext2D): [number, number, number] {
  probe.clearRect(0, 0, 1, 1)
  probe.fillStyle = '#000'
  probe.fillStyle = color
  probe.fillRect(0, 0, 1, 1)
  const [r = 0, g = 0, b = 0] = probe.getImageData(0, 0, 1, 1).data
  return [r, g, b]
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useTicker } from '../../../motion'

export interface VoiceOrbProps {
  /** What the assistant is doing; the orb melts from one state into the next */
  state?: VoiceOrbState
  /** Loudness from 0 to 1 while listening or speaking; without it the orb makes one up */
  level?: number
  /** Edge length in px */
  size?: number
  /** Number of dots */
  dots?: number
  /** Colour the moving dots take on; defaults to the theme's blue */
  accent?: string
  /** The line under the orb: `false` hides it, an object replaces single texts */
  label?: boolean | Partial<Record<VoiceOrbState, string>>
  /** Dots give way to the mouse pointer */
  interactive?: boolean
  /** Makes the orb a button (listen with `@press`) */
  onPress?: () => void
}

const props = withDefaults(defineProps<VoiceOrbProps>(), {
  state: 'idle',
  level: undefined,
  size: 220,
  dots: 520,
  accent: undefined,
  label: true,
  interactive: true,
  onPress: undefined,
})

const canvas = ref<HTMLCanvasElement>()
const accentProbe = ref<HTMLSpanElement>()

// "Tap to speak" only invites a tap when there is something to tap: without @press idle shows no line
const texts = computed(() => ({ ...TEXTS, ...(props.onPress ? {} : { idle: '' }), ...(typeof props.label === 'object' ? props.label : {}) }))
const text = computed(() => texts.value[props.state])
const busy = computed(() => props.state !== 'idle')

// --- Geometry -------------------------------------------------------------

let n = 0
let home = new Float32Array(0) // unit sphere, xyz per dot
let seed = new Float32Array(0)
let lon = new Float32Array(0) // longitude on the sphere, where the dot lands on the ring
let band = new Uint8Array(0) // ring row, from the dot's latitude
let push = new Float32Array(0) // pointer offset, xy per dot
let order = new Uint16Array(0) // back to front
// Where each dot is in this frame and how much it is accented or lit
let xs = new Float32Array(0)
let ys = new Float32Array(0)
let zs = new Float32Array(0)
let acc = new Float32Array(0)
let lit = new Float32Array(0)

function build() {
  n = Math.max(24, Math.round(props.dots))
  home = new Float32Array(n * 3)
  seed = new Float32Array(n)
  push = new Float32Array(n * 2)
  lon = new Float32Array(n)
  band = new Uint8Array(n)
  const golden = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n
    const r = Math.sqrt(1 - y * y)
    const a = golden * i
    home[i * 3] = Math.cos(a) * r
    home[i * 3 + 1] = y
    home[i * 3 + 2] = Math.sin(a) * r
    seed[i] = (Math.sin(i * 12.9898) * 43758.5453) % 1
    lon[i] = Math.atan2(home[i * 3 + 2]!, home[i * 3]!)
    band[i] = Math.min(RING_ROWS - 1, Math.floor(((y + 1) / 2) * RING_ROWS))
  }
  order = Uint16Array.from({ length: n }, (_, i) => i)
  xs = new Float32Array(n)
  ys = new Float32Array(n)
  zs = new Float32Array(n)
  acc = new Float32Array(n)
  lit = new Float32Array(n)
}

// --- Animation state ------------------------------------------------------

const weights: Record<VoiceOrbState, number> = { idle: 1, listening: 0, thinking: 0, speaking: 0 }
let level = 0
let glow = 0.04
let time = 0
let spin = 0
let ringTurn = 0
const still = ref(false)
/** Resting: idle has settled and no pointer pushes the dots, so the slow turn needs fewer frames */
const calm = ref(false)
let quiet = 0
let pointer: { x: number, y: number } | null = null
let ink: [number, number, number] = [23, 23, 23]
let accentRgb: [number, number, number] = [47, 107, 255]
let probe: CanvasRenderingContext2D | null = null
let colorTick = 0

function readColors() {
  if (!probe || !canvas.value) return
  ink = toRgb(getComputedStyle(canvas.value).color, probe)
  if (accentProbe.value) accentRgb = toRgb(getComputedStyle(accentProbe.value).color, probe)
}

/** A made-up loudness: a few slow sines with short bursts */
function fakeLevel(t: number) {
  const v = 0.45 + 0.28 * Math.sin(t * 2.1) * Math.sin(t * 0.73 + 1) + 0.18 * Math.sin(t * 5.3 + 0.4) * Math.max(0, Math.sin(t * 1.3))
  return Math.min(1, Math.max(0, v))
}

function step(dt: number) {
  time += dt
  const settle = 1 - Math.exp(-dt / 0.11)
  for (const s of STATES) weights[s] += ((s === props.state ? 1 : 0) - weights[s]) * settle
  const target = props.level ?? fakeLevel(time)
  level += (Math.min(1, Math.max(0, target)) - level) * (1 - Math.exp(-dt / 0.08))
  const g = 0.03 + weights.listening * (0.03 + 0.1 * level) + weights.thinking * 0.06 + weights.speaking * (0.03 + 0.08 * level)
  glow += (g - glow) * settle
  // The sphere turns slowly; the ring spins fast
  spin += dt * (0.18 + weights.thinking * 0.1)
  ringTurn += dt * 2.6 * weights.thinking
}

function draw() {
  const el = canvas.value
  const ctx = el?.getContext('2d')
  if (!el || !ctx) return
  const size = props.size
  const dpr = el.width / size
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, size, size)

  const c = size / 2
  const R = size * 0.325
  const k = size / 220
  const [ar, ag, ab] = accentRgb
  const [ir, ig, ib] = ink

  // Soft glow that follows the loudness
  const grad = ctx.createRadialGradient(c, c, 0, c, c, R * 1.35)
  grad.addColorStop(0, `rgba(${ar},${ag},${ab},${glow})`)
  grad.addColorStop(1, `rgba(${ar},${ag},${ab},0)`)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)

  const t = time
  const wI = weights.idle, wL = weights.listening, wT = weights.thinking, wS = weights.speaking
  const breathe = 1 + 0.025 * Math.sin(t * 1.7)
  const cosY = Math.cos(spin), sinY = Math.sin(spin)
  const tilt = 0.32, cosT = Math.cos(tilt), sinT = Math.sin(tilt)
  // Ring: lies in the xz-plane, seen from slightly above and tipped sideways
  const rows = RING_ROWS
  // Clockwise on screen, like the light running around it
  const lightAt = -t * 2.5
  const rx = 1.05, cosR = Math.cos(rx), sinR = Math.sin(rx)
  const rz = 0.16, cosZ = Math.cos(rz), sinZ = Math.sin(rz)

  lit.fill(0)
  for (let i = 0; i < n; i++) {
    const hx = home[i * 3]!, hy = home[i * 3 + 1]!, hz = home[i * 3 + 2]!
    // Turn the sphere around y, then tip it towards the viewer
    const x1 = hx * cosY + hz * sinY
    const z1 = -hx * sinY + hz * cosY
    const y2 = hy * cosT - z1 * sinT
    const z2 = hy * sinT + z1 * cosT

    // Listening: patches of dots jump outwards with the level
    const wave = Math.sin(hx * 2.6 + t * 3.1) * Math.sin(hy * 2.2 - t * 2.3) + 0.35 * Math.sin(hz * 3 + t * 2.7 + seed[i]! * 0.6)
    const jump = Math.max(0, wave) ** 2 * level * 0.18
    // Speaking: waves travel from pole to pole
    const ripple = Math.sin(hy * 8 - t * 6.5)
    const swell = ripple * level * 0.14

    // Normalised without the ring weight, so the sphere doesn't shrink while it blends into the ring
    const r = (breathe * (wI + wL * (1 + jump) + wS * (1 + swell))) / Math.max(0.001, wI + wL + wS)
    let x = x1 * r, y = y2 * r, z = z2 * r
    acc[i] = wL * Math.min(1, jump * 9) + wS * (0.35 + 0.65 * level) * (0.55 + 0.45 * (ripple * 0.5 + 0.5))

    if (wT > 0.001) {
      // Each dot collapses straight onto the ring at its own longitude
      const a = lon[i]! - spin - ringTurn
      const py = (band[i]! - (rows - 1) / 2) * 0.07 + Math.sin(a * 5 + t * 2.2) * 0.09
      const rr = 1.04 + Math.sin(a * 5 - t * 3) * 0.02
      const px = Math.cos(a) * rr, pz = Math.sin(a) * rr
      const qy = py * cosR - pz * sinR
      const qz = py * sinR + pz * cosR
      const qx = px * cosZ - qy * sinZ
      const qy2 = px * sinZ + qy * cosZ
      x = x * (1 - wT) + qx * wT
      y = y * (1 - wT) + qy2 * wT
      z = z * (1 - wT) + qz * wT
      // A light runs around the ring
      let d = Math.abs(((a - lightAt) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI)
      d = Math.max(0, 1 - d / 0.9)
      lit[i] = d * d * wT
      acc[i] = acc[i]! * (1 - wT) + lit[i]! * 0.9
    }
    xs[i] = x; ys[i] = y; zs[i] = z
  }

  // The order hardly changes between frames, which is where sorting by insertion is quickest
  for (let i = 1; i < n; i++) {
    const dot = order[i]!
    const z = zs[dot]!
    let j = i - 1
    while (j >= 0 && zs[order[j]!]! > z) order[j + 1] = order[j--]!
    order[j + 1] = dot
  }
  let paint = -1
  for (const i of order) {
    const z = zs[i]!
    const p = 3.2 / (3.2 - z)
    let sx = c + xs[i]! * R * p
    let sy = c + ys[i]! * R * p
    // Dots give way to the pointer
    let ox = 0, oy = 0
    if (pointer) {
      const dx = sx - pointer.x, dy = sy - pointer.y
      const dist = Math.hypot(dx, dy)
      const reach = 46 * k
      if (dist < reach && dist > 0.01) {
        const f = (1 - dist / reach) ** 2 * 16 * k
        ox = (dx / dist) * f
        oy = (dy / dist) * f
      }
    }
    push[i * 2] = push[i * 2]! + (ox - push[i * 2]!) * 0.2
    push[i * 2 + 1] = push[i * 2 + 1]! + (oy - push[i * 2 + 1]!) * 0.2
    sx += push[i * 2]!
    sy += push[i * 2 + 1]!

    const depth = Math.min(1, Math.max(0, (z + 1.1) / 2.2))
    const m = Math.min(1, acc[i]!)
    const rad = k * (0.5 + 1.3 * depth ** 1.5) * (1 + 0.4 * m + lit[i]! * 0.4)
    ctx.globalAlpha = Math.min(1, 0.18 + 0.82 * depth ** 1.3 + lit[i]! * 0.3)
    const mix = Math.round(m * 128)
    if (mix !== paint) {
      paint = mix
      const f = mix / 128
      ctx.fillStyle = `rgb(${Math.round(ir + (ar - ir) * f)},${Math.round(ig + (ag - ig) * f)},${Math.round(ib + (ab - ib) * f)})`
    }
    ctx.beginPath()
    ctx.arc(sx, sy, rad, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

useTicker(canvas, (ms) => {
  const dt = Math.min(0.05, ms / 1000)
  if ((colorTick += ms) > 500) {
    colorTick = 0
    readColors()
  }
  step(dt)
  draw()
  quiet = pointer || weights.idle < 0.995 ? 0 : quiet + dt
  calm.value = quiet > 0.6
}, { fps: () => (calm.value && props.state === 'idle' ? 30 : 60), active: () => !still.value })

// Reduced motion: one settled frame per state (sphere, raised dots, ring, waves)
function stillFrame() {
  for (const s of STATES) weights[s] = s === props.state ? 1 : 0
  time = 1.3
  spin = 0.6
  level = props.level ?? 0.7
  glow = 0.035 + (props.state === 'idle' ? 0 : 0.12)
  readColors()
  draw()
}

function resize() {
  const el = canvas.value
  if (!el) return
  const dpr = Math.min(3, window.devicePixelRatio || 1)
  el.width = Math.round(props.size * dpr)
  el.height = Math.round(props.size * dpr)
  build()
  if (still.value) stillFrame()
  else draw()
}

function onMove(event: PointerEvent) {
  if (!props.interactive || event.pointerType !== 'mouse' || !canvas.value) return
  const box = canvas.value.getBoundingClientRect()
  calm.value = false
  pointer = { x: ((event.clientX - box.left) / box.width) * props.size, y: ((event.clientY - box.top) / box.height) * props.size }
}

let motion: MediaQueryList | undefined
let themeObserver: MutationObserver | undefined
const onMotion = () => {
  still.value = !!motion?.matches
  if (still.value) stillFrame()
}

onMounted(() => {
  probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  still.value = motion.matches
  motion.addEventListener('change', onMotion)
  readColors()
  resize()
  // Re-read the ink when the theme flips, so a still frame follows too
  themeObserver = new MutationObserver(() => (still.value ? stillFrame() : readColors()))
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] })
})

onBeforeUnmount(() => {
  themeObserver?.disconnect()
  motion?.removeEventListener('change', onMotion)
})

watch(() => [props.size, props.dots], resize)
watch(() => [props.state, props.level, props.accent], () => {
  if (still.value) {
    readColors()
    stillFrame()
  }
}, { flush: 'post' })

function press() {
  props.onPress?.()
}
</script>

<template>
  <component
    :is="onPress ? 'button' : 'div'"
    :type="onPress ? 'button' : undefined"
    class="ui-vo"
    :data-state="state"
    :role="onPress ? undefined : 'img'"
    :aria-label="onPress && label !== false ? undefined : text || 'Idle'"
    :style="{ '--ui-vo-size': `${size}px` }"
    @click="press"
    @pointermove="onMove"
    @pointerleave="pointer = null"
  >
    <canvas ref="canvas" class="ui-vo__canvas" aria-hidden="true" />
    <span v-if="label !== false" class="ui-vo__label" aria-live="polite">
      <span :key="state">{{ text }}<span v-if="busy" class="ui-vo__dots" aria-hidden="true"><i /><i /><i /></span></span>
    </span>
    <span ref="accentProbe" hidden :style="{ color: accent ?? 'var(--ui-vo-accent)' }" />
  </component>
</template>

<style>
.ui-vo {
  --ui-vo-ink: #171717;
  --ui-vo-muted: #8f8f8f;
  --ui-vo-accent: #2f6bff;
  --ui-vo-focus: rgba(23, 23, 23, 0.22);
  display: inline-grid;
  justify-items: center;
  gap: 2px;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  font-family: inherit;
  color: var(--ui-vo-ink);
  -webkit-font-smoothing: antialiased;
  -webkit-tap-highlight-color: transparent;
}
button.ui-vo {
  border-radius: 24px;
  cursor: pointer;
}
button.ui-vo:focus-visible {
  outline: 2px solid var(--ui-vo-focus);
  outline-offset: 4px;
}
.ui-vo__canvas {
  display: block;
  width: var(--ui-vo-size);
  height: var(--ui-vo-size);
  transition: transform 500ms cubic-bezier(0.32, 0.72, 0.24, 1);
}
button.ui-vo:active .ui-vo__canvas {
  transform: scale(0.97);
}
.ui-vo__label {
  max-width: max(var(--ui-vo-size), 120px);
  height: 20px;
  overflow: hidden;
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  color: var(--ui-vo-muted);
  white-space: nowrap;
}
.ui-vo__label > span {
  display: inline-flex;
  align-items: baseline;
  gap: 1px;
  max-width: 100%;
  animation: ui-vo-in 360ms cubic-bezier(0.32, 0.72, 0.24, 1) both;
}
.ui-vo[data-state='listening'] .ui-vo__label,
.ui-vo[data-state='speaking'] .ui-vo__label {
  color: var(--ui-vo-ink);
}
.ui-vo__dots {
  display: inline-flex;
  gap: 2px;
  margin-left: 2px;
}
.ui-vo__dots i {
  width: 2.5px;
  height: 2.5px;
  border-radius: 50%;
  background: currentColor;
  animation: ui-vo-blink 1.2s ease-in-out infinite;
}
.ui-vo__dots i:nth-child(2) {
  animation-delay: 0.16s;
}
.ui-vo__dots i:nth-child(3) {
  animation-delay: 0.32s;
}
@keyframes ui-vo-in {
  from {
    opacity: 0;
    transform: translateY(5px);
    filter: blur(3px);
  }
}
@keyframes ui-vo-blink {
  0%,
  100% {
    opacity: 0.25;
  }
  40% {
    opacity: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .ui-vo *,
  .ui-vo ::before,
  .ui-vo ::after {
    animation: none !important;
    transition: none !important;
  }
}
:where(.dark, [data-theme='dark']) .ui-vo {
  --ui-vo-ink: #ededed;
  --ui-vo-muted: #8b8b92;
  --ui-vo-accent: #6f9bff;
  --ui-vo-focus: rgba(255, 255, 255, 0.3);
}
</style>

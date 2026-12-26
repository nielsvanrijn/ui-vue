<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

export interface TiltCardProps {
  /** Maximum tilt in degrees */
  maxTilt?: number
  /** Show a soft glare that follows the pointer */
  glare?: boolean
  /** Scale while the pointer is over the card */
  scale?: number
  /** Perspective distance in px; smaller is more dramatic */
  perspective?: number
  /** On touch devices, tilt with the phone's motion sensor (iOS asks permission on the first tap) */
  gyro?: boolean
}

const props = withDefaults(defineProps<TiltCardProps>(), {
  maxTilt: 10,
  glare: true,
  scale: 1.02,
  perspective: 900,
  gyro: false,
})
defineSlots<{ default?: () => unknown }>()

const root = ref<HTMLElement>()
const card = ref<HTMLElement>()
const active = ref(false)
let raf = 0
let point: { x: number, y: number } | undefined
let reduce: MediaQueryList | undefined

// Degrees of phone tilt, away from the resting angle, for a full card tilt
const GYRO_RANGE = 20
let listening = false
let rest: { b: number, g: number } | undefined

type PermissionRequest = () => Promise<'granted' | 'denied'>
const requestPermission = () =>
  (globalThis.DeviceOrientationEvent as unknown as { requestPermission?: PermissionRequest } | undefined)?.requestPermission

function gyroAllowed() {
  return props.gyro && !reduce?.matches && 'DeviceOrientationEvent' in window && window.matchMedia('(hover: none)').matches
}

function listen() {
  if (listening) return
  listening = true
  window.addEventListener('deviceorientation', onOrientation)
}

function onOrientation(e: DeviceOrientationEvent) {
  if (e.beta == null || e.gamma == null) return
  // Map the sensor's axes to the screen's when the phone is turned sideways
  const angle = screen.orientation?.angle ?? 0
  const [b, g] = angle === 90 ? [-e.gamma, e.beta] : angle === 270 ? [e.gamma, -e.beta] : angle === 180 ? [-e.beta, -e.gamma] : [e.beta, e.gamma]
  if (!rest) rest = { b, g }
  // The resting angle drifts along slowly, so the card settles flat however the phone is held
  rest.b += (b - rest.b) * 0.02
  rest.g += (g - rest.g) * 0.02
  const clamp = (v: number) => Math.min(1, Math.max(0, v))
  point = { x: clamp(0.5 + (g - rest.g) / (2 * GYRO_RANGE)), y: clamp(0.5 + (b - rest.b) / (2 * GYRO_RANGE)) }
  active.value = true
  if (!raf) raf = requestAnimationFrame(write)
}

// iOS only hands out motion data after a tap
async function onTap() {
  const ask = requestPermission()
  if (listening || !ask || !gyroAllowed()) return
  if (await ask().catch(() => 'denied') === 'granted') listen()
}

onMounted(() => {
  reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
  if (gyroAllowed() && !requestPermission()) listen()
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  window.removeEventListener('deviceorientation', onOrientation)
})

// Pointer moves are batched to one write per frame
function write() {
  raf = 0
  const el = card.value
  if (!el || !point) return
  const { x, y } = point
  el.style.setProperty('--tc-rx', `${(0.5 - y) * 2 * props.maxTilt}deg`)
  el.style.setProperty('--tc-ry', `${(x - 0.5) * 2 * props.maxTilt}deg`)
  el.style.setProperty('--tc-gx', `${x * 100}%`)
  el.style.setProperty('--tc-gy', `${y * 100}%`)
}

function onMove(e: PointerEvent) {
  if (e.pointerType === 'touch') return
  active.value = true
  if (reduce?.matches || !root.value) return
  // The wrapper doesn't tilt, so its box maps the pointer without feedback from the tilt itself
  const r = root.value.getBoundingClientRect()
  point = {
    x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
    y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
  }
  if (!raf) raf = requestAnimationFrame(write)
}

function onLeave(e?: PointerEvent) {
  if (listening && e?.pointerType === 'touch') return
  cancelAnimationFrame(raf)
  raf = 0
  point = undefined
  active.value = false
  card.value?.style.setProperty('--tc-rx', '0deg')
  card.value?.style.setProperty('--tc-ry', '0deg')
}
</script>

<template>
  <div
    ref="root"
    class="tc"
    :style="{ '--tc-perspective': `${perspective}px`, '--tc-scale': scale }"
    @pointermove="onMove"
    @pointerleave="onLeave"
    @click="onTap"
  >
    <div ref="card" class="tc-card" :data-active="active || undefined">
      <slot />
      <span v-if="glare" class="tc-glare" aria-hidden="true" />
    </div>
  </div>
</template>

<style>
.tc {
  --tc-radius: 20px;
  --tc-shadow: 0 1px 2px rgba(0, 0, 0, 0.06), 0 8px 24px -12px rgba(0, 0, 0, 0.18);
  --tc-shadow-active: 0 2px 4px rgba(0, 0, 0, 0.05), 0 24px 48px -16px rgba(0, 0, 0, 0.3);
  --tc-glare: rgba(255, 255, 255, 0.32);
  max-width: 100%;
  perspective: var(--tc-perspective);
}
.dark .tc {
  --tc-shadow: 0 1px 2px rgba(0, 0, 0, 0.4), 0 8px 24px -12px rgba(0, 0, 0, 0.6);
  --tc-shadow-active: 0 2px 4px rgba(0, 0, 0, 0.4), 0 28px 56px -16px rgba(0, 0, 0, 0.75);
  --tc-glare: rgba(255, 255, 255, 0.24);
}
.tc-card {
  --tc-rx: 0deg;
  --tc-ry: 0deg;
  position: relative;
  overflow: hidden;
  border-radius: var(--tc-radius);
  box-shadow: var(--tc-shadow);
  transform: translateY(0) rotateX(0deg) rotateY(0deg) scale(1);
  will-change: transform;
  /* Springs back with a soft overshoot */
  transition: transform 0.7s cubic-bezier(0.34, 1.36, 0.64, 1), box-shadow 0.5s;
}
.tc-card[data-active] {
  box-shadow: var(--tc-shadow-active);
  transform: translateY(-2px) rotateX(var(--tc-rx)) rotateY(var(--tc-ry)) scale(var(--tc-scale));
  transition: transform 0.14s ease-out, box-shadow 0.3s;
}
.tc-card:not([data-active]):focus-within {
  box-shadow: var(--tc-shadow-active);
  transform: translateY(-2px);
}
.tc-glare {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: radial-gradient(circle at var(--tc-gx, 50%) var(--tc-gy, 50%), var(--tc-glare), transparent 55%);
  mix-blend-mode: soft-light;
  opacity: 0;
  transition: opacity 0.4s;
}
.tc-card[data-active] .tc-glare { opacity: 1; }

@media (prefers-reduced-motion: reduce) {
  .tc-card,
  .tc-card[data-active],
  .tc-card:focus-within { transform: none; transition: box-shadow 0.3s; }
  .tc-glare { display: none; }
}
</style>

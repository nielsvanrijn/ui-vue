<script lang="ts">
// Floor outline in a 3447 × 1514 box: a raised left edge, three flat plateaus and a raised right edge.
// Each height rises and falls on one shared beat, at its own offset: [mean, amplitude, phase]
const WAVE = {
  left: [291.3, 110, 1.3],
  plateauL: [565.8, 80, -Math.PI],
  plateauM: [428.8, 110, -1.34],
  plateauR: [565.8, 80, 0.48],
  right: [361.3, 110, 2.3],
} as const

function outline(t: number) {
  const y = (k: keyof typeof WAVE) => { const [m, a, p] = WAVE[k]; return (m + a * Math.sin(t + p)).toFixed(1) }
  const l = y('left'), pl = y('plateauL'), pm = y('plateauM'), pr = y('plateauR')
  return `M926.8 ${pl}C926.8 ${pl} 302.1 ${(+l + 6).toFixed(1)} 291.3 ${l}V1222.8H3155.8V${y('right')}L2493.8 ${pr}H2189.3L1898.8 ${pm}H1510.8L1230.8 ${pl}Z`
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue'

export interface GradientFloorProps {
  /** Gradient from the crest down */
  colors?: [string, string, string]
  /** Seconds per morph loop; 0 keeps the shape still */
  speed?: number
}

const props = withDefaults(defineProps<GradientFloorProps>(), {
  colors: () => ['#FF7700', '#FF0055', '#0073FF'],
  speed: 3,
})
defineSlots<{ default?: () => unknown }>()

const gid = `gfl${useId().replace(/[^\w-]/g, '')}`
const root = ref<HTMLElement>()
const phase = ref(0)
// Both layers draw the same outline; the light layer is a smaller, lower copy
const path = computed(() => outline(phase.value))
const animated = ref(false)

let raf = 0
let io: IntersectionObserver | undefined
const visible = ref(false)
let last = 0

function frame(now: number) {
  raf = 0
  if (!visible.value || props.speed <= 0) return
  if (last) phase.value = (phase.value + ((now - last) / 1000) * ((Math.PI * 2) / props.speed)) % (Math.PI * 2)
  last = now
  raf = requestAnimationFrame(frame)
}

onMounted(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduce || props.speed <= 0 || !root.value || typeof IntersectionObserver === 'undefined') return
  animated.value = true
  // Runs only while on screen
  io = new IntersectionObserver(([e]) => {
    visible.value = !!e?.isIntersecting
    last = 0
    if (visible.value && !raf) raf = requestAnimationFrame(frame)
  })
  io.observe(root.value)
})
onBeforeUnmount(() => {
  io?.disconnect()
  cancelAnimationFrame(raf)
})
</script>

<template>
  <div ref="root" class="gfl" :data-animated="animated || undefined" :data-visible="visible || undefined" :style="{ '--gfl-speed': `${speed}s` }">
    <div class="gfl-layer gfl-color" aria-hidden="true">
      <div class="gfl-bleed">
        <svg viewBox="0 0 3447.1 1514.1" preserveAspectRatio="none">
          <defs>
            <linearGradient :id="gid" x1="1723.8" y1="423.3" x2="1723.8" y2="894.3" gradientUnits="userSpaceOnUse">
              <stop :stop-color="colors[0]" />
              <stop offset="0.303" :stop-color="colors[1]" />
              <stop offset="0.673" :stop-color="colors[2]" />
            </linearGradient>
          </defs>
          <path :d="path" :fill="`url(#${gid})`" />
        </svg>
      </div>
    </div>
    <div class="gfl-layer gfl-light" aria-hidden="true">
      <div class="gfl-bleed">
        <svg viewBox="0 0 3447.1 1514.1" preserveAspectRatio="none">
          <path :d="path" fill="#fff" fill-opacity="0.8" />
        </svg>
      </div>
    </div>
    <div class="gfl-content">
      <slot />
    </div>
  </div>
</template>

<style>
.gfl {
  --gfl-bg: #fafafa;
  position: relative;
  isolation: isolate;
  overflow: hidden;
  container-type: inline-size;
  background: var(--ui-gf-bg, var(--gfl-bg));
}
.dark .gfl { --gfl-bg: #111113; }

.gfl-layer {
  position: absolute;
  pointer-events: none;
}
/* Sized in container widths and anchored to the bottom edge, so the floor keeps its shape at any height */
.gfl-color { left: -13.18cqw; right: -17.02cqw; bottom: -22.02cqw; height: 42.34cqw; }
/* The light layer adds up with the colour below it, so the base glows white */
.gfl-light { left: -2.954cqw; right: -6.775cqw; bottom: -23.045cqw; height: 35.68cqw; mix-blend-mode: plus-lighter; }

/* Room around the shape, so the blur never meets an edge */
.gfl-bleed { position: absolute; inset: -13.236cqw; }
.gfl-light .gfl-bleed { inset: -11.155cqw; }

/* Drawn at a quarter size and scaled up: the wide blur stays cheap */
.gfl-bleed svg {
  position: absolute;
  top: 0;
  left: 0;
  width: 25%;
  height: 25%;
  overflow: visible;
  transform: scale(4);
  transform-origin: 0 0;
}
.gfl-color svg { filter: blur(1.655cqw); }
.gfl-light svg { filter: blur(1.395cqw); }

/* The sideways drift runs on a slightly shorter beat than the morph */
.gfl[data-animated] .gfl-color .gfl-bleed { animation: gfl-drift calc(var(--gfl-speed) * 5 / 6) linear infinite; }
.gfl[data-animated] .gfl-light .gfl-bleed { animation: gfl-drift-light calc(var(--gfl-speed) * 5 / 6) linear infinite; }

.gfl:not([data-visible]) .gfl-layer .gfl-bleed { animation-play-state: paused; }

.gfl-content {
  position: relative;
  z-index: 1;
  height: 100%;
}

@keyframes gfl-drift {
  0%, 33%, 66% { animation-timing-function: ease-in-out; }
  0%, 100% { transform: none; }
  33% { transform: translate(-5.455cqw, -0.909cqw) scale(1.05, 1.08); }
  66% { transform: translate(4.545cqw, 0.545cqw) scale(0.98, 0.96); }
}
@keyframes gfl-drift-light {
  0%, 33%, 66% { animation-timing-function: ease-in-out; }
  0%, 100% { transform: none; }
  33% { transform: translate(-4.545cqw, -0.455cqw) scale(1.03, 1); }
  66% { transform: translate(3.864cqw, 0.455cqw) scale(0.98, 0.94); }
}
</style>

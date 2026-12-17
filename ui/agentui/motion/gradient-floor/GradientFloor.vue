<script lang="ts">
type Pt = [x: number, y: number]

// Crest outlines in a 1000 × 440 box: raised edges, low shoulders and a raised middle
const SHAPE: Pt[] = [[85, 116], [269, 161], [357, 161], [438, 95], [551, 95], [635, 178], [724, 178], [916, 125]]
const BOTTOM = 355
// Each point rises and falls on its own phase; the light layer runs in antiphase
const PHASE = [0, 1.7, 0.6, 2.4, 3.9, 1.1, 4.6, 2.9]
const AMP = 55

function outline(pts: Pt[], t: number, sign: number) {
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${(y + sign * AMP * Math.sin(t + PHASE[i]!)).toFixed(1)}`)
  return `${d.join(' ')} V${BOTTOM} H${pts[0]![0]} Z`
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
const colorPath = computed(() => outline(SHAPE, phase.value, 1))
const lightPath = computed(() => outline(SHAPE, phase.value, -1))
const animated = ref(false)

let raf = 0
let io: IntersectionObserver | undefined
const visible = ref(false)
let last = 0

function frame(now: number) {
  raf = 0
  if (!visible.value || props.speed <= 0) return
  if (last) phase.value += ((now - last) / 1000) * ((Math.PI * 2) / props.speed)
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
      <svg viewBox="0 0 1000 440" preserveAspectRatio="none">
        <defs>
          <linearGradient :id="gid" x1="0" y1="123" x2="0" y2="260" gradientUnits="userSpaceOnUse">
            <stop :stop-color="colors[0]" />
            <stop offset="0.3" :stop-color="colors[1]" />
            <stop offset="0.67" :stop-color="colors[2]" />
          </linearGradient>
        </defs>
        <path :d="colorPath" :fill="`url(#${gid})`" />
      </svg>
    </div>
    <div class="gfl-layer gfl-light" aria-hidden="true">
      <svg viewBox="0 0 1000 440" preserveAspectRatio="none">
        <path :d="lightPath" fill="#fff" fill-opacity="0.8" />
      </svg>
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
  background: var(--gfl-bg);
}
.dark .gfl { --gfl-bg: #111113; }

.gfl-layer {
  position: absolute;
  pointer-events: none;
}
.gfl-color { inset: 14.7% -28.7% -80.6% -35.7%; }
/* The light layer adds up with the colour below it, so the base glows white */
.gfl-light { inset: 45.8% -15.4% -75.3% -20.5%; mix-blend-mode: plus-lighter; }

/* Drawn at a quarter size and scaled up: the wide blur stays cheap */
.gfl-layer svg {
  position: absolute;
  top: 0;
  left: 0;
  width: 25%;
  height: 25%;
  overflow: visible;
  transform: scale(4);
  transform-origin: 0 0;
}
.gfl-color svg { filter: blur(1.65cqw); }
.gfl-light svg { filter: blur(1.4cqw); }

.gfl[data-animated] .gfl-color { animation: gfl-drift var(--gfl-speed) ease-in-out infinite alternate; }
.gfl[data-animated] .gfl-light { animation: gfl-drift-light var(--gfl-speed) ease-in-out infinite alternate; }

.gfl:not([data-visible]) .gfl-layer { animation-play-state: paused; }

.gfl-content {
  position: relative;
  z-index: 1;
  height: 100%;
}

@keyframes gfl-drift {
  from { transform: translateX(-4%) scaleY(1.02); }
  to { transform: translateX(4%) scaleY(1.08); }
}
@keyframes gfl-drift-light {
  from { transform: translateX(-2.5%); }
  to { transform: translateX(2.5%); }
}
</style>

<script setup lang="ts">
import { computed, useId } from 'vue'

// Seen from above, a little tilted: straight furrows, and rings raked round each stone
defineProps<{ title: string, text?: string }>()
defineSlots<{ default?: () => unknown }>()

const id = useId()
const W = 800
const H = 800
const TILT = 0.56
const GAP = 11
const STONES = [
  { x: 520, y: 520, r: 74, rings: 8, seed: 1.3 },
  { x: 610, y: 588, r: 30, rings: 5, seed: 4.1 },
  { x: 236, y: 640, r: 42, rings: 6, seed: 2.6 },
]

/** A closed, slightly uneven outline at `d` px from a stone; further rings are rounder */
function ring(s: typeof STONES[number], d: number) {
  const r = s.r + d
  const rough = 0.1 * s.r / r
  let path = ''
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * Math.PI * 2
    const k = r * (1 + rough * Math.sin(a * 2 + s.seed) + rough * 0.6 * Math.sin(a * 3 - s.seed * 2))
    path += `${i ? 'L' : 'M'}${(s.x + Math.cos(a) * k).toFixed(1)} ${(s.y + Math.sin(a) * k * TILT).toFixed(1)}`
  }
  return `${path}Z`
}

/** Furrows run on a long swell; far ones lie closer together */
const furrows = computed(() => {
  const out: string[] = []
  for (let y = 300, n = 0; y < H + 30; n++) {
    let path = ''
    for (let x = -10; x <= W + 10; x += 20) {
      const swell = 16 * Math.sin(x / 210 + y / 260) + 5 * Math.sin(x / 90 - y / 140)
      path += `${x < 0 ? 'M' : 'L'}${x} ${(y + swell).toFixed(1)}`
    }
    out.push(path)
    y += GAP * TILT * (0.75 + ((y - 300) / (H - 300)) * 0.75)
  }
  return out
})

const stones = STONES.map(s => ({
  ...s,
  bed: ring(s, s.rings * GAP + 3),
  lines: Array.from({ length: s.rings }, (_, i) => ring(s, (i + 0.7) * GAP)),
  // The stone stands up from its footprint
  body: `M${s.x - s.r} ${s.y}C${s.x - s.r * 1.06} ${s.y - s.r * 0.72} ${s.x - s.r * 0.5} ${s.y - s.r * 1.06} ${s.x + s.r * 0.06} ${s.y - s.r * 0.98}C${s.x + s.r * 0.72} ${s.y - s.r * 0.9} ${s.x + s.r * 1.08} ${s.y - s.r * 0.42} ${s.x + s.r} ${s.y + s.r * 0.06}C${s.x + s.r * 0.86} ${s.y + s.r * 0.5} ${s.x - s.r * 0.82} ${s.y + s.r * 0.56} ${s.x - s.r} ${s.y}Z`,
}))
</script>

<template>
  <div class="marram-garden relative flex h-full flex-col items-center overflow-hidden">
    <svg class="marram-garden-art absolute inset-0 size-full" :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="xMidYMax slice" fill="none" aria-hidden="true">
      <defs>
        <radialGradient :id="`${id}-stone`" cx="0.34" cy="0.2" r="0.95">
          <stop offset="0" stop-color="var(--mg-stone-hi)" /><stop offset="0.5" stop-color="var(--mg-stone)" /><stop offset="1" stop-color="var(--mg-stone-lo)" />
        </radialGradient>
        <filter :id="`${id}-soft`" x="-40%" y="-60%" width="180%" height="220%"><feGaussianBlur stdDeviation="9" /></filter>
        <filter :id="`${id}-grain`" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" />
          <feColorMatrix values="0 0 0 0 0.35  0 0 0 0 0.26  0 0 0 0 0.12  0 0 0 1.1 -0.42" />
        </filter>
      </defs>
      <rect :width="W" :height="H" fill="var(--mg-sand)" />
      <g v-for="(d, i) in furrows" :key="i" class="marram-garden-rake" :style="{ animationDelay: `${Math.floor(i / 6) * 0.13}s` }">
        <path :d="d" pathLength="1" stroke="var(--mg-lo)" stroke-width="2.6" />
        <path :d="d" pathLength="1" stroke="var(--mg-hi)" stroke-width="1.6" transform="translate(0 2.2)" />
      </g>
      <g v-for="(s, i) in stones" :key="`s${i}`">
        <g class="marram-garden-bed" :style="{ animationDelay: `${1.1 + i * 0.25}s` }">
          <path :d="s.bed" fill="var(--mg-sand)" />
          <g v-for="(d, n) in s.lines" :key="n" class="marram-garden-rake" :style="{ animationDelay: `${1.25 + i * 0.25 + n * 0.07}s` }">
            <path :d="d" pathLength="1" stroke="var(--mg-lo)" stroke-width="2.8" />
            <path :d="d" pathLength="1" stroke="var(--mg-hi)" stroke-width="1.6" transform="translate(0 2.2)" />
          </g>
        </g>
      </g>
      <g v-for="(s, i) in stones" :key="`b${i}`">
        <ellipse :cx="s.x + s.r * 0.62" :cy="s.y + s.r * 0.22" :rx="s.r * 1.15" :ry="s.r * 0.36" fill="var(--mg-shade)" :filter="`url(#${id}-soft)`" />
        <path :d="s.body" :fill="`url(#${id}-stone)`" />
      </g>
      <rect :width="W" :height="H" :filter="`url(#${id}-grain)`" opacity="0.35" />
    </svg>

    <div class="marram-garden-text relative flex flex-col items-center px-10 pt-[17%] text-center">
      <h2 class="text-[26px]/8 font-semibold tracking-[-0.02em] text-highlighted">
        {{ title }}
      </h2>
      <p v-if="text" class="mt-2 max-w-80 text-sm/6 text-muted">
        {{ text }}
      </p>
      <div class="mt-5 flex gap-2">
        <slot />
      </div>
    </div>
  </div>
</template>

<style>
.marram-garden {
  --mg-sand: #e9dcc3;
  --mg-lo: rgb(142 108 58 / 0.34);
  --mg-hi: rgb(255 250 238 / 0.85);
  --mg-shade: rgb(88 62 28 / 0.45);
  --mg-stone-hi: #a5a49e;
  --mg-stone: #6f706d;
  --mg-stone-lo: #3d3f40;
}

.dark .marram-garden {
  --mg-sand: #37302a;
  --mg-lo: rgb(12 9 6 / 0.62);
  --mg-hi: rgb(226 202 160 / 0.26);
  --mg-shade: rgb(0 0 0 / 0.7);
  --mg-stone-hi: #75787a;
  --mg-stone: #3d4042;
  --mg-stone-lo: #17191a;
}

/* The sand runs out into the pane towards the top, where the text is */
.marram-garden-art {
  mask-image: linear-gradient(to bottom, transparent 36%, rgb(0 0 0 / 0.5) 50%, #000 68%);
  animation: marram-garden-in 1.2s ease-out both;
}

.marram-garden-rake path {
  stroke-dasharray: 1 1;
  animation: marram-garden-rake 1.5s cubic-bezier(0.45, 0.1, 0.3, 1) both;
  animation-delay: inherit;
}

.marram-garden-bed {
  animation: marram-garden-in 0.7s ease-out both;
}

.marram-garden-text {
  animation: marram-garden-in 0.9s 0.35s ease-out both;
}

@keyframes marram-garden-rake {
  from { stroke-dashoffset: 1; }
}

@keyframes marram-garden-in {
  from { opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .marram-garden-rake path,
  .marram-garden-bed {
    animation: none;
  }
}
</style>

<script setup lang="ts">
import { useId } from 'vue'

export type Product = 'vase' | 'lamp' | 'cushion' | 'bottle' | 'print'

defineProps<{
  kind: Product
  /** What the picture shows, for screen readers */
  alt: string
}>()

const u = `ucp${useId().replace(/\W/g, '')}`

/** Wall from and to, then the surface from and to */
const ROOM: Record<Product, [string, string, string, string]> = {
  vase: ['#cfc4b4', '#a5988a', '#b98f63', '#8a6442'],
  lamp: ['#0f5a4c', '#06312b', '#8a4a26', '#4c2412'],
  cushion: ['#d6d0c6', '#aca496', '#9b958b', '#77716a'],
  bottle: ['#d98f6c', '#b0603f', '#e2cdb4', '#bba184'],
  print: ['#c9cdd0', '#9aa1a6', '#b89a78', '#8d7052'],
}
</script>

<template>
  <svg viewBox="0 0 256 256" role="img" :aria-label="alt" class="size-full">
    <defs>
      <linearGradient :id="`${u}wall`" x1="0" y1="0" x2="1" y2="1">
        <stop :stop-color="ROOM[kind][0]" />
        <stop offset="1" :stop-color="ROOM[kind][1]" />
      </linearGradient>
      <linearGradient :id="`${u}top`" x1="0" y1="0" x2="0" y2="1">
        <stop :stop-color="ROOM[kind][2]" />
        <stop offset="1" :stop-color="ROOM[kind][3]" />
      </linearGradient>
      <!-- Light from the upper left, over any shape -->
      <linearGradient :id="`${u}round`" x1="0" y1="0" x2="1" y2="0">
        <stop stop-color="#000" stop-opacity=".12" />
        <stop offset=".28" stop-color="#fff" stop-opacity=".34" />
        <stop offset=".6" stop-color="#000" stop-opacity=".08" />
        <stop offset="1" stop-color="#000" stop-opacity=".5" />
      </linearGradient>
      <radialGradient :id="`${u}glow`" cx=".42" cy=".4" r=".62">
        <stop stop-color="#fffaf0" />
        <stop offset=".5" stop-color="#ffe7c2" />
        <stop offset="1" stop-color="#f2b877" />
      </radialGradient>
      <radialGradient :id="`${u}halo`">
        <stop stop-color="#ffd9a0" stop-opacity=".6" />
        <stop offset="1" stop-color="#ffd9a0" stop-opacity="0" />
      </radialGradient>
      <linearGradient :id="`${u}sky`" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="#8fb0cf" />
        <stop offset=".55" stop-color="#f3cfae" />
        <stop offset="1" stop-color="#eaa27c" />
      </linearGradient>
      <filter :id="`${u}soft`" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="6" /></filter>
      <filter :id="`${u}near`" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.5" /></filter>
      <filter :id="`${u}grain`"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" /><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 .9 -.3" /></filter>
    </defs>

    <rect width="256" height="256" :fill="`url(#${u}wall)`" />
    <!-- Window light across the wall -->
    <g :filter="`url(#${u}soft)`" fill="#fff" :opacity="kind === 'lamp' ? 0.07 : 0.2">
      <path d="M-20 60 120-40h46L-20 110z" />
      <path d="M-20 140 210-40h50L-20 196z" />
      <path d="M90 190 280 40v44L130 196z" />
    </g>
    <rect y="196" width="256" height="60" :fill="`url(#${u}top)`" />
    <rect y="196" width="256" height="1.5" fill="#fff" opacity=".22" />

    <g v-if="kind === 'vase'">
      <ellipse cx="156" cy="221" rx="74" ry="9" fill="#2c1a0c" opacity=".5" :filter="`url(#${u}soft)`" />
      <!-- Dry stems -->
      <g fill="none" stroke="#7c6238" stroke-width="1.8" stroke-linecap="round">
        <path d="M126 92C122 62 104 42 92 22" /><path d="M129 92C131 60 136 36 148 12" /><path d="M132 92C140 68 160 52 176 44" />
      </g>
      <g fill="#c9a263">
        <ellipse cx="90" cy="24" rx="6" ry="17" transform="rotate(-32 90 24)" /><ellipse cx="149" cy="16" rx="6" ry="18" transform="rotate(22 149 16)" /><ellipse cx="178" cy="43" rx="5.5" ry="16" transform="rotate(62 178 43)" />
      </g>
      <g v-for="fill in ['#b5583a', `url(#${u}round)`]" :key="fill" :fill="fill">
        <path d="M113 90h32c-2 14 2 22 14 34 16 15 22 32 18 52-4 22-18 42-24 44h-48c-6-2-20-22-24-44-4-20 2-37 18-52 12-12 16-20 14-34z" />
      </g>
      <ellipse cx="129" cy="90" rx="16" ry="3.6" fill="#5d2917" />
    </g>

    <g v-else-if="kind === 'lamp'">
      <circle cx="128" cy="108" r="124" :fill="`url(#${u}halo)`" />
      <ellipse cx="128" cy="222" rx="70" ry="8" fill="#ffc98a" opacity=".42" :filter="`url(#${u}soft)`" />
      <ellipse cx="128" cy="219" rx="40" ry="5" fill="#1c0b04" opacity=".7" :filter="`url(#${u}near)`" />
      <g v-for="fill in ['#c39a55', `url(#${u}round)`]" :key="fill" :fill="fill">
        <path d="M122 160h12v44h-12z" /><path d="M92 214c0-7 14-12 36-12s36 5 36 12v4H92z" />
      </g>
      <circle cx="128" cy="104" r="64" :fill="`url(#${u}glow)`" />
      <path d="M80 86c8-22 26-34 46-35" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".75" :filter="`url(#${u}near)`" />
      <path d="M108 163h40l-4 8h-32z" fill="#8b6a34" />
    </g>

    <g v-else-if="kind === 'cushion'">
      <ellipse cx="134" cy="219" rx="98" ry="9" fill="#1d1a16" opacity=".55" :filter="`url(#${u}soft)`" />
      <g v-for="fill in ['#c4572f', `url(#${u}round)`]" :key="fill" :fill="fill">
        <path d="M46 66c30 10 134 8 164-4 8-2 12 2 10 9-12 38-10 92 2 134 2 9-3 13-11 11-40-8-122-8-164 1-8 1-12-3-10-11 12-44 12-90 0-131-2-7 2-11 9-9z" />
      </g>
      <g fill="none" stroke="#7a2c12" stroke-opacity=".4" stroke-width="2.4">
        <path d="M66 74c6 44 6 92-2 138M92 77c4 44 4 90-1 132M118 78c2 44 2 88 0 130M144 78c0 44 0 88 2 130M170 76c-4 44-2 90 4 132M194 72c-8 46-4 94 6 138" />
      </g>
      <path d="M112 132c12 8 22 8 34 0-8 12-8 20 0 32-12-8-22-8-34 0 8-12 8-20 0-32z" fill="#5c1f0b" opacity=".32" :filter="`url(#${u}near)`" />
    </g>

    <g v-else-if="kind === 'bottle'">
      <path d="M150 218 244 200v12l-80 14z" fill="#8f5a1c" opacity=".5" :filter="`url(#${u}soft)`" />
      <g v-for="(fill, i) in ['#8d5414', `url(#${u}round)`]" :key="fill" :fill="fill" :opacity="i ? 1 : 0.86">
        <path d="M117 46h22v44c0 14 28 20 28 48v72c0 7-4 10-11 10h-56c-7 0-11-3-11-10v-72c0-28 28-34 28-48z" />
      </g>
      <path d="M93 150h70v58c0 5-3 8-8 8h-54c-5 0-8-3-8-8z" fill="#5a2f06" opacity=".5" />
      <path d="M99 206v-64c0-16 14-22 21-32" fill="none" stroke="#ffe3b0" stroke-width="4" stroke-linecap="round" opacity=".7" />
      <rect x="114" y="32" width="28" height="17" rx="3" fill="#d9bb8c" /><rect x="114" y="32" width="28" height="17" rx="3" :fill="`url(#${u}round)`" opacity=".6" />
    </g>

    <g v-else>
      <path d="M66 26h136v184H66z" fill="#20262b" opacity=".5" :filter="`url(#${u}soft)`" />
      <path d="M58 20h140v184H58z" fill="#8a6540" /><path d="M58 20h140l-6 6H64z" fill="#c79b6b" /><path d="M58 20v184l6-6V26z" fill="#a87f53" />
      <path d="M64 26h128v172H64z" fill="#f5f1e8" />
      <path d="M80 42h96v140H80z" :fill="`url(#${u}sky)`" />
      <circle cx="146" cy="96" r="13" fill="#fff3dc" />
      <path d="M80 122c20-14 34-16 50-4s30 6 46-6v70H80z" fill="#b87a72" />
      <path d="M80 142c26-16 44-6 58 2s26 4 38-4v42H80z" fill="#6d5568" /><path d="M80 164c22-12 60-8 96 2v16H80z" fill="#34364d" />
      <path d="M64 26h70L64 130z" fill="#fff" opacity=".12" />
      <path d="M54 204h148v5H54z" fill="#1c140c" opacity=".45" :filter="`url(#${u}near)`" />
    </g>

    <rect width="256" height="256" :filter="`url(#${u}grain)`" opacity=".16" style="mix-blend-mode: overlay" />
  </svg>
</template>

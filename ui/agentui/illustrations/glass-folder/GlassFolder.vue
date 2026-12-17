<script lang="ts">
const FOLDER = 'M38 0H176Q196 0 204 14L218 30Q224 38 246 38H562Q600 38 600 76V462Q600 500 562 500H38Q0 500 0 462V38Q0 0 38 0Z'
const LINES = [[87, 78], [115, 180], [143, 140], [171, 175], [199, 126], [227, 168], [255, 110]] as const
</script>

<script setup lang="ts">
import { useId } from 'vue'

export interface GlassFolderProps {
  /** Accessible description of the illustration */
  label?: string
}

withDefaults(defineProps<GlassFolderProps>(), {
  label: 'Blue folder holding three documents behind a frosted front pocket',
})

const id = `gfd${useId().replace(/[^\w-]/g, '')}`
</script>

<template>
  <div class="gfd" role="img" :aria-label="label">
    <div class="gfd-icon" aria-hidden="true">
      <svg class="gfd-layer gfd-back" viewBox="0 0 600 500">
        <defs>
          <!-- A light inner edge along the top of the folder -->
          <filter :id="`${id}-hl`" x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur in="SourceAlpha" stdDeviation="4" result="blur" />
            <feOffset in="blur" dy="3" result="offset" />
            <feComposite in="blur" in2="offset" operator="arithmetic" k2="1" k3="-1" result="diff" />
            <feFlood flood-color="#fff" flood-opacity="0.65" />
            <feComposite in2="diff" operator="in" result="light" />
            <feComposite in="light" in2="SourceAlpha" operator="in" />
          </filter>
        </defs>
        <path class="gfd-back-fill" :d="FOLDER" />
        <path :d="FOLDER" fill="#000" :filter="`url(#${id}-hl)`" />
      </svg>
      <svg class="gfd-layer" viewBox="0 0 600 500">
        <defs>
          <linearGradient :id="`${id}-paper`" x1="0" y1="0" x2="0" y2="1">
            <stop class="gfd-paper-top" offset="0%" />
            <stop class="gfd-paper-bottom" offset="100%" />
          </linearGradient>
          <symbol :id="`${id}-doc`" overflow="visible">
            <rect class="gfd-paper" x="0.6" y="0.6" width="278.8" height="348.8" rx="19.4" :fill="`url(#${id}-paper)`" stroke-width="1.2" />
            <rect v-for="[y, w] in LINES" :key="y" class="gfd-line" x="30" :y="y" :width="w" height="9" rx="4.5" />
          </symbol>
        </defs>
        <use class="gfd-doc gfd-doc-left" :href="`#${id}-doc`" />
        <use class="gfd-doc gfd-doc-right" :href="`#${id}-doc`" />
        <use class="gfd-doc gfd-doc-middle" :href="`#${id}-doc`" />
      </svg>
      <div class="gfd-front" />
    </div>
  </div>
</template>

<style>
.gfd {
  /* 1 unit of the folder's 600 × 500 drawing; the folder is 40% of the frame wide */
  --u: calc(40cqw / 600);
  --gfd-ease: cubic-bezier(0.2, 0.85, 0.25, 1);
  --gfd-folder: #5bb7ea;
  --gfd-folder-shadow: drop-shadow(0 calc(24 * var(--u)) calc(27.6 * var(--u)) rgba(60, 130, 180, 0.28)) drop-shadow(0 calc(7.8 * var(--u)) calc(12 * var(--u)) rgba(60, 130, 180, 0.16)) drop-shadow(0 calc(1.8 * var(--u)) calc(4.2 * var(--u)) rgba(60, 130, 180, 0.1));
  --gfd-paper-top: #fff;
  --gfd-paper-bottom: #eaf2f8;
  --gfd-paper-edge: rgba(0, 0, 0, 0.12);
  --gfd-line: rgba(0, 0, 0, 0.12);
  --gfd-doc-shadow: rgba(0, 30, 60, 0.18);
  --gfd-front: linear-gradient(rgba(0, 40, 75, 0) 74%, rgba(0, 40, 75, 0.28) 100%), linear-gradient(rgba(132, 214, 248, 0.45), rgba(69, 170, 220, 0.45));
  --gfd-front-ring: rgba(255, 255, 255, 0.3);
  --gfd-front-shine: rgba(255, 255, 255, 0.55);
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 2;
  overflow: hidden;
  container-type: inline-size;
}

.gfd-icon {
  position: absolute;
  left: 50%;
  top: 50%;
  width: calc(600 * var(--u));
  aspect-ratio: 6 / 5;
  transform: translate(-50%, -48%);
  perspective: calc(3300 * var(--u));
  perspective-origin: 50% 60%;
  transition: transform 0.6s var(--gfd-ease);
}
.gfd-icon:hover { transform: translate(-50%, -48%) scale(1.03); }

.gfd-layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.gfd-back { filter: var(--gfd-folder-shadow); }
.gfd-back-fill { fill: var(--gfd-folder); }

.gfd-paper-top { stop-color: var(--gfd-paper-top); }
.gfd-paper-bottom { stop-color: var(--gfd-paper-bottom); }
.gfd-paper { stroke: var(--gfd-paper-edge); }
.gfd-line { fill: var(--gfd-line); }

/* Documents: each shifts and turns on its own when the folder is hovered */
.gfd-doc {
  transform-box: fill-box;
  transform-origin: center;
  filter: drop-shadow(0 3px 4px var(--gfd-doc-shadow));
  transition: transform 0.55s var(--gfd-ease);
}
.gfd-doc-left { transform: translate(40px, 80px) rotate(6deg); }
.gfd-doc-right { transform: translate(280px, 80px) rotate(6deg); }
.gfd-doc-middle { transform: translate(160px, 66px) rotate(-4deg); }
.gfd-icon:hover .gfd-doc-left { transform: translate(32px, 70px) rotate(9deg); }
.gfd-icon:hover .gfd-doc-right { transform: translate(286px, 76px) rotate(5deg); }
.gfd-icon:hover .gfd-doc-middle { transform: translate(166px, 52px) rotate(-7deg); }

/* The frosted pocket: tips forward around its bottom edge on hover */
.gfd-front {
  position: absolute;
  inset: calc(108 * var(--u)) 0 0;
  border-radius: calc(38 * var(--u));
  background: var(--gfd-front);
  -webkit-backdrop-filter: blur(calc(19.8 * var(--u))) saturate(1.1);
  backdrop-filter: blur(calc(19.8 * var(--u))) saturate(1.1);
  box-shadow: inset 0 0 0 calc(4 * var(--u)) var(--gfd-front-ring), inset 0 calc(1.5 * var(--u)) 0 var(--gfd-front-shine);
  transform-origin: 50% 100%;
  transition: top 0.6s var(--gfd-ease), border-radius 0.6s var(--gfd-ease), transform 0.6s var(--gfd-ease);
}
.gfd-icon:hover .gfd-front {
  top: calc(124 * var(--u));
  border-radius: calc(18 * var(--u)) calc(18 * var(--u)) calc(38 * var(--u)) calc(38 * var(--u));
  transform: translateZ(calc(14 * var(--u))) rotateX(-9deg);
}

@media (prefers-reduced-motion: reduce) {
  .gfd-icon, .gfd-doc, .gfd-front { transition: none; }
}

.dark .gfd {
  --gfd-folder: #3d8fc6;
  --gfd-folder-shadow: drop-shadow(0 calc(24 * var(--u)) calc(27.6 * var(--u)) rgba(0, 0, 0, 0.45)) drop-shadow(0 calc(7.8 * var(--u)) calc(12 * var(--u)) rgba(0, 0, 0, 0.3));
  --gfd-paper-top: #34363c;
  --gfd-paper-bottom: #26292f;
  --gfd-paper-edge: rgba(255, 255, 255, 0.1);
  --gfd-line: rgba(255, 255, 255, 0.16);
  --gfd-doc-shadow: rgba(0, 0, 0, 0.45);
  --gfd-front: linear-gradient(rgba(0, 20, 40, 0) 70%, rgba(0, 20, 40, 0.4) 100%), linear-gradient(rgba(100, 190, 235, 0.42), rgba(45, 130, 190, 0.5));
  --gfd-front-ring: rgba(255, 255, 255, 0.14);
  --gfd-front-shine: rgba(255, 255, 255, 0.3);
}
</style>

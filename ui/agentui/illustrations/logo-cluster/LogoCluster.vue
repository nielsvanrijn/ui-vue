<script lang="ts">
export interface ClusterLogo {
  /** Brand name, used as the key */
  name: string
  /** Iconify name of the mark */
  icon: string
  /** Mark colour; leave out for the text colour (dark marks like Notion or GitHub) */
  color?: string
  /** Offset of the bubble's centre from the middle, in a 320 × 320 frame */
  x: number
  y: number
  /** Bubble diameter in the same frame */
  size: number
}

// Bubbles of mixed sizes close around the middle, partly tucked under it
export const defaultClusterLogos: ClusterLogo[] = [
  { name: 'Notion', icon: 'i-simple-icons-notion', x: -29, y: -97, size: 56 },
  { name: 'Spotify', icon: 'i-simple-icons-spotify', color: '#1ED760', x: 82, y: -67, size: 48 },
  { name: 'Stripe', icon: 'i-simple-icons-stripe', color: '#635BFF', x: 96, y: -14, size: 72 },
  { name: 'Google Calendar', icon: 'i-simple-icons-googlecalendar', color: '#4285F4', x: 53, y: 86, size: 60 },
  { name: 'Linear', icon: 'i-simple-icons-linear', color: '#5E6AD2', x: -63, y: 70, size: 42 },
  { name: 'GitHub', icon: 'i-simple-icons-github', x: -88, y: 64, size: 20 },
  { name: 'Figma', icon: 'i-simple-icons-figma', color: '#F24E1E', x: -93, y: -1, size: 72 },
]

/** The default middle mark: a 3 × 3 pixel grid, mirrored left to right */
const PIXELS = [1, 0, 1, 1, 1, 1, 1, 0, 1]
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

export interface LogoClusterProps {
  /** Bubbles around the middle, nearest first */
  logos?: ClusterLogo[]
  /** Accessible description of the scene */
  label?: string
}

withDefaults(defineProps<LogoClusterProps>(), {
  logos: () => defaultClusterLogos,
  label: 'A product mark with company logos bouncing out around it',
})

defineSlots<{
  /** The mark in the middle disc */
  mark?: () => unknown
}>()

const root = ref<HTMLElement>()
const shown = ref(false)
let io: IntersectionObserver | undefined

onMounted(() => {
  const el = root.value
  if (!el) return
  if (typeof IntersectionObserver === 'undefined') {
    shown.value = true
    return
  }
  // Plays the entrance once; the turning ring pauses whenever the cluster is off screen
  io = new IntersectionObserver(([e]) => {
    el.toggleAttribute('data-paused', !e?.isIntersecting)
    if (e?.isIntersecting) shown.value = true
  }, { threshold: 0.35 })
  io.observe(el)
})
onBeforeUnmount(() => io?.disconnect())
</script>

<template>
  <div ref="root" class="lgc" :data-shown="shown || undefined" role="img" :aria-label="label">
    <div class="lgc-frame" aria-hidden="true">
      <div class="lgc-orbit">
        <span
          v-for="(logo, i) in logos"
          :key="logo.name"
          class="lgc-bubble"
          :style="{
            '--x': logo.x,
            '--y': logo.y,
            '--s': logo.size,
            // Out one after another, closest to the middle first
            '--delay': `${0.18 + i * 0.045}s`,
            'color': logo.color,
          }"
        >
          <span class="lgc-face">
            <UIcon :name="logo.icon" class="lgc-logo" />
          </span>
        </span>
      </div>
      <span class="lgc-mid">
        <slot name="mark">
          <svg class="lgc-mark" viewBox="0 0 19 19">
            <template v-for="(on, k) in PIXELS" :key="k">
              <rect v-if="on" :x="(k % 3) * 7" :y="Math.floor(k / 3) * 7" width="5" height="5" rx="1" fill="currentColor" />
            </template>
          </svg>
        </slot>
      </span>
    </div>
  </div>
</template>

<style>
.lgc {
  --lgc-bubble: #ffffff;
  --lgc-mid: #ffffff;
  --lgc-ring: rgba(0, 0, 0, 0.06);
  --lgc-shadow: 0 1px 2px rgba(0, 0, 0, 0.05), 0 8px 20px -8px rgba(0, 0, 0, 0.12);
  --lgc-shadow-hover: 0 2px 4px rgba(0, 0, 0, 0.06), 0 14px 28px -10px rgba(0, 0, 0, 0.18);
  --lgc-ink: #171717;
  --lgc-ease-out: cubic-bezier(0.34, 1.56, 0.64, 1);
  --lgc-spin: 48s;
  container-type: inline-size;
  width: 100%;
  max-width: 420px;
  aspect-ratio: 1;
}
.dark .lgc, [data-theme="dark"] .lgc {
  --lgc-bubble: #232326;
  --lgc-mid: #2a2a2e;
  --lgc-ring: rgba(255, 255, 255, 0.08);
  --lgc-shadow: 0 1px 2px rgba(0, 0, 0, 0.4), 0 8px 20px -8px rgba(0, 0, 0, 0.6);
  --lgc-shadow-hover: 0 2px 4px rgba(0, 0, 0, 0.45), 0 14px 28px -10px rgba(0, 0, 0, 0.7);
  --lgc-ink: #ededed;
}
.lgc-frame {
  /* 1 unit of the 320 × 320 frame */
  --lgc-u: calc(100cqw / 320);
  position: relative;
  width: 100%;
  height: 100%;
}

/* The middle: a disc that appears first */
.lgc-mid {
  position: absolute;
  left: 50%;
  top: 50%;
  z-index: 1;
  display: grid;
  place-items: center;
  width: calc(132 * var(--lgc-u));
  height: calc(132 * var(--lgc-u));
  translate: -50% -50%;
  border-radius: 50%;
  background: var(--lgc-mid);
  box-shadow: 0 0 0 1px var(--lgc-ring), var(--lgc-shadow);
  color: var(--lgc-ink);
  opacity: 0;
  scale: 0.6;
}
.lgc-mark { width: 30%; height: auto; }
.lgc[data-shown] .lgc-mid { animation: lgc-mid 420ms var(--lgc-ease-out) both; }

/* Bubbles start hidden behind the middle and bounce out to their spot */
.lgc-bubble {
  position: absolute;
  left: 50%;
  top: 50%;
  width: calc(var(--lgc-u) * var(--s));
  height: calc(var(--lgc-u) * var(--s));
  margin: calc(var(--lgc-u) * -0.5 * var(--s)) 0 0 calc(var(--lgc-u) * -0.5 * var(--s));
  color: var(--lgc-ink);
  opacity: 0;
  translate: 0 0;
  scale: 0.3;
}
.lgc[data-shown] .lgc-bubble { animation: lgc-out 520ms var(--lgc-ease-out) var(--delay) both; }
/* After the last bubble has landed, the whole ring turns slowly clockwise */
.lgc-orbit { position: absolute; inset: 0; }
.lgc[data-shown] .lgc-orbit { animation: lgc-spin var(--lgc-spin) linear 0.8s infinite; }
.lgc-face {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: var(--lgc-bubble);
  box-shadow: 0 0 0 1px var(--lgc-ring), var(--lgc-shadow);
  color: inherit;
  transition: scale 260ms var(--lgc-ease-out), box-shadow 260ms ease;
}
/* Each logo turns back at the same pace, so it stays upright while the ring turns */
.lgc[data-shown] .lgc-face { animation: lgc-spin var(--lgc-spin) linear 0.8s infinite reverse; }
.lgc-logo { width: 50%; height: 50%; }
@media (hover: hover) {
  .lgc-face:hover { scale: 1.12; box-shadow: 0 0 0 1px var(--lgc-ring), var(--lgc-shadow-hover); }
}
.lgc[data-paused] .lgc-orbit, .lgc[data-paused] .lgc-face { animation-play-state: paused; }

@keyframes lgc-mid {
  to { opacity: 1; scale: 1; }
}
@keyframes lgc-out {
  0% { opacity: 0; translate: 0 0; scale: 0.3; }
  25% { opacity: 1; }
  100% { opacity: 1; translate: calc(var(--lgc-u) * var(--x)) calc(var(--lgc-u) * var(--y)); scale: 1; }
}
@keyframes lgc-spin {
  to { rotate: 360deg; }
}

@media (prefers-reduced-motion: reduce) {
  .lgc .lgc-mid, .lgc .lgc-bubble, .lgc .lgc-face, .lgc .lgc-orbit { animation: none !important; opacity: 1; scale: 1; }
  .lgc .lgc-face { transition: none; }
  .lgc .lgc-bubble { translate: calc(var(--lgc-u) * var(--x)) calc(var(--lgc-u) * var(--y)); }
}
</style>

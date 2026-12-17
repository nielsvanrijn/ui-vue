<script lang="ts">
export interface IntegrationGridLogo {
  /** Name for the accessible description */
  name: string
  /** Iconify name of a single-colour mark, e.g. "i-simple-icons-stripe" */
  icon: string
  /** Mark colour – leave it out for black marks that follow the ink colour (and turn light in dark mode) */
  color?: string
  /** Optional colour in dark mode, for brand colours that are too dark on a dark tile */
  darkColor?: string
}

export const DEFAULT_LOGOS: IntegrationGridLogo[] = [
  { name: 'Notion', icon: 'i-simple-icons-notion' },
  { name: 'Stripe', icon: 'i-simple-icons-stripe', color: '#635BFF' },
  { name: 'Figma', icon: 'i-simple-icons-figma', color: '#F24E1E' },
  { name: 'Linear', icon: 'i-simple-icons-linear', color: '#5E6AD2' },
  { name: 'HubSpot', icon: 'i-simple-icons-hubspot', color: '#FF7A59' },
  { name: 'Dropbox', icon: 'i-simple-icons-dropbox', color: '#0061FF' },
  { name: 'Jira', icon: 'i-simple-icons-jira', color: '#0052CC' },
  { name: 'Shopify', icon: 'i-simple-icons-shopify', color: '#7AB55C' },
  { name: 'Zapier', icon: 'i-simple-icons-zapier', color: '#FF4F00' },
  { name: 'Airtable', icon: 'i-simple-icons-airtable', color: '#18BFFF' },
  { name: 'Slack', icon: 'i-simple-icons-slack', color: '#4A154B', darkColor: 'var(--igr-ink)' },
  { name: 'GitHub', icon: 'i-simple-icons-github' },
  { name: 'Google Drive', icon: 'i-simple-icons-googledrive', color: '#4285F4' },
  { name: 'Gmail', icon: 'i-simple-icons-gmail', color: '#EA4335' },
  { name: 'Asana', icon: 'i-simple-icons-asana', color: '#F06A6A' },
  { name: 'Trello', icon: 'i-simple-icons-trello', color: '#0052CC' },
  { name: 'Discord', icon: 'i-simple-icons-discord', color: '#5865F2' },
  { name: 'Salesforce', icon: 'i-simple-icons-salesforce', color: '#00A1E0' },
  { name: 'Loom', icon: 'i-simple-icons-loom', color: '#625DF5' },
  { name: 'Intercom', icon: 'i-simple-icons-intercom' },
  { name: 'Webflow', icon: 'i-simple-icons-webflow', color: '#146EF5' },
  { name: 'Calendly', icon: 'i-simple-icons-calendly', color: '#006BFF' },
]

/* Layout in grid units: tile 140, gap 20, centre tile 168 – 80 units of air around the outer tiles */
const STEP = 160
const MID_Y = 280

interface Slot { x: number, y: number, center: boolean, d: number }

/** Width of the layout for a number of columns: 9 columns → 1520 units */
const widthFor = (columns: number) => columns * STEP + 80

function slotsFor(columns: number): Slot[] {
  const midX = widthFor(columns) / 2
  return [columns - 2, columns, columns - 2].flatMap((count, row) =>
    Array.from({ length: count }, (_, i) => {
      const x = midX + (i - (count - 1) / 2) * STEP
      const y = MID_Y + (row - 1) * STEP
      const d = Math.hypot((x - midX) / STEP, (y - MID_Y) / STEP)
      return { x, y, center: row === 1 && i === (count - 1) / 2, d }
    }),
  )
}

const PETAL = 'M24 24C17.6 19.6 16.4 9.4 24 3.5C31.6 9.4 30.4 19.6 24 24Z'
</script>

<script setup lang="ts">
import { computed } from 'vue'

export interface IntegrationGridProps {
  /** Logos filled row by row around the centre tile; they repeat when there are fewer than the slots */
  logos?: IntegrationGridLogo[]
  /** Tiles in the middle row; the rows above and below get two fewer. Fewer columns make the tiles larger */
  columns?: 5 | 7 | 9
  /** Accessible description – lists the integrations by default */
  label?: string
}

const props = withDefaults(defineProps<IntegrationGridProps>(), {
  logos: () => DEFAULT_LOGOS,
  columns: 9,
  label: undefined,
})
defineSlots<{
  /** Content of the larger centre tile – usually your product logo */
  mark?: () => unknown
}>()

const list = computed(() => (props.logos.length ? props.logos : DEFAULT_LOGOS))

const tiles = computed(() => {
  let n = 0
  return slotsFor(props.columns).map((s) => {
    if (s.center) return { ...s, logo: undefined, style: { '--x': s.x, '--y': s.y } }
    const logo = list.value[n++ % list.value.length]!
    // The fill fades from ~55% next to the centre to ~25% at the far edges; border and shadow follow
    const fill = Math.max(0.22, 0.64 - 0.095 * s.d)
    const k = Math.max(0.35, 1 - 0.16 * s.d)
    return {
      ...s,
      logo,
      style: {
        '--x': s.x,
        '--y': s.y,
        '--igr-a': fill.toFixed(3),
        '--igr-k': k.toFixed(3),
        ...(logo.color ? { '--igr-c': logo.color } : {}),
        ...(logo.darkColor ? { '--igr-cd': logo.darkColor } : {}),
      },
    }
  })
})

const ariaLabel = computed(() => {
  if (props.label) return props.label
  const outer = slotsFor(props.columns).length - 1
  return `Integrates with ${list.value.slice(0, outer).map(l => l.name).join(', ')}`
})
</script>

<template>
  <div
    class="igr"
    :style="columns === 9 ? undefined : { '--igr-w': widthFor(columns) }"
    role="img"
    :aria-label="ariaLabel"
  >
    <template v-for="(t, i) in tiles" :key="i">
      <span v-if="t.center" class="igr-tile igr-tile-center" :style="t.style" aria-hidden="true">
        <slot name="mark">
          <!-- A neutral four-petal flower in the ink colour, with fainter diagonal petals -->
          <svg class="igr-mark" viewBox="0 0 48 48" aria-hidden="true">
            <g class="igr-mark-soft">
              <path v-for="r in [45, 135, 225, 315]" :key="r" :d="PETAL" :transform="`rotate(${r} 24 24)`" />
            </g>
            <path v-for="r in [0, 90, 180, 270]" :key="r" :d="PETAL" :transform="`rotate(${r} 24 24)`" />
            <circle class="igr-mark-core" cx="24" cy="24" r="3.4" />
          </svg>
        </slot>
      </span>
      <span v-else class="igr-tile" :style="t.style" aria-hidden="true">
        <UIcon :name="t.logo?.icon ?? ''" class="igr-logo" />
      </span>
    </template>
  </div>
</template>

<style>
.igr {
  /* 1 unit of the layout grid – 1520 × 560 with 9 columns, narrower with fewer */
  --u: calc(100cqw / var(--igr-w, 1520));
  --igr-ink: #0a0a0a;
  /* Tile fill as RGB channels, so each tile can set its own opacity */
  --igr-tile: 255 255 255;
  --igr-border: 0 0 0;
  --igr-border-a: 0.15;
  --igr-shadow-a: 1;
  --igr-center: #ffffff;
  --igr-center-border: rgba(0, 0, 0, 0.14);
  --igr-center-shadow: 0 calc(16 * var(--u)) calc(18 * var(--u)) calc(-12 * var(--u)) rgba(0, 0, 0, 0.14);
  --igr-ease: cubic-bezier(0.22, 1, 0.36, 1);
  position: relative;
  width: 100%;
  aspect-ratio: var(--igr-w, 1520) / 560;
  container-type: inline-size;
}
.igr *, .igr *::before, .igr *::after { box-sizing: border-box; }

.igr-tile {
  --s: 140;
  position: absolute;
  left: calc((var(--x) - var(--s) / 2) * var(--u));
  top: calc((var(--y) - var(--s) / 2) * var(--u));
  width: calc(var(--s) * var(--u));
  height: calc(var(--s) * var(--u));
  display: grid;
  place-items: center;
  border-radius: calc(22 * var(--u));
  background: rgb(var(--igr-tile) / var(--igr-a));
  box-shadow:
    inset 0 0 0 calc(1 * var(--u)) rgb(var(--igr-border) / calc(var(--igr-border-a) * (0.7 + 0.3 * var(--igr-k)))),
    /* Only below the tile: a negative spread keeps it from showing left, right and above */
    0 calc(12 * var(--u)) calc(14 * var(--u)) calc(-10 * var(--u)) rgb(0 0 0 / calc(0.06 * (0.65 + 0.35 * var(--igr-k)) * var(--igr-shadow-a)));
  transition: transform 0.35s var(--igr-ease), background-color 0.35s var(--igr-ease), box-shadow 0.35s var(--igr-ease);
}
/* Hover: the tile stays put and turns fully white, its logo grows a little from the centre */
.igr-tile:not(.igr-tile-center):hover { background: rgb(var(--igr-tile)); }
.igr-tile:hover .igr-logo { transform: scale(1.18); }

.igr-logo {
  width: calc(52 * var(--u));
  height: calc(52 * var(--u));
  color: var(--igr-c, var(--igr-ink));
  transition: transform 0.35s var(--igr-ease);
}

.igr-tile-center {
  --s: 168;
  z-index: 1;
  border-radius: calc(28 * var(--u));
  background: var(--igr-center);
  box-shadow: inset 0 0 0 calc(1 * var(--u)) var(--igr-center-border), var(--igr-center-shadow);
  color: var(--igr-ink);
}
.igr-mark {
  width: calc(68 * var(--u));
  height: calc(68 * var(--u));
  fill: var(--igr-ink);
}
.igr-mark-soft { opacity: 0.32; }
.igr-mark-core { fill: var(--igr-center); }

@media (prefers-reduced-motion: reduce) {
  .igr-tile { transition: none; }
  .igr-logo { transition: none; }
}

.dark .igr {
  --igr-ink: #ededed;
  --igr-tile: 35 35 38;
  --igr-border: 255 255 255;
  --igr-border-a: 0.1;
  --igr-shadow-a: 4;
  --igr-center: #2a2a2d;
  --igr-center-border: rgba(255, 255, 255, 0.16);
  --igr-center-shadow: 0 calc(16 * var(--u)) calc(18 * var(--u)) calc(-12 * var(--u)) rgba(0, 0, 0, 0.5);
}
.dark .igr-logo { color: var(--igr-cd, var(--igr-c, var(--igr-ink))); }
</style>

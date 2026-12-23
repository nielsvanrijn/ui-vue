<script lang="ts">
import type { Region } from './maps'
import type { RegionOption } from './RegionDachSwitcher.vue'

export type { Region }

const OPTIONS: RegionOption[] = [
  { value: 'dach', name: 'DACH', label: 'Map of the DACH region: Germany, Austria and Switzerland' },
  { value: 'us', name: 'United States', label: 'Map of the United States' },
  { value: 'cn', name: 'China', label: 'Map of China' },
  { value: 'in', name: 'India', label: 'Map of India' },
  { value: 'br', name: 'Brazil', label: 'Map of Brazil' },
  { value: 'jp', name: 'Japan', label: 'Map of Japan' },
]

type Phase = 'idle' | 'enter' | 'exit'
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { MAPS } from './maps'
import RegionDachSwitcher from './RegionDachSwitcher.vue'

export interface RegionDachProps {
  /** Shown region (controlled, `v-model:region`) */
  region?: Region
  /** Region shown first when `region` is not set */
  defaultRegion?: Region
  /** Show the region menu in the top-left corner */
  showSwitcher?: boolean
  /** Accessible description of the map; a function receives the current region */
  label?: string | ((region: Region) => string)
}

const props = withDefaults(defineProps<RegionDachProps>(), {
  region: undefined,
  defaultRegion: 'dach',
  showSwitcher: true,
  label: undefined,
})
const emit = defineEmits<{ 'update:region': [region: Region] }>()

const id = `ui-rd${useId().replace(/[^\w-]/g, '')}`
const root = ref<HTMLDivElement>()
const own = ref<Region>(props.defaultRegion)
const current = computed(() => props.region ?? own.value)
const option = computed(() => OPTIONS.find(o => o.value === current.value) ?? OPTIONS[0]!)
const ariaLabel = computed(() => (typeof props.label === 'function' ? props.label(current.value) : (props.label ?? option.value.label)))

function select(next: Region) {
  if (props.region === undefined) own.value = next
  if (next !== current.value) emit('update:region', next)
}

// The shown map plus any map that is still fading out
const layers = ref<{ key: number, region: Region, phase: Phase }[]>([{ key: 0, region: current.value, phase: 'idle' }])
let exitTimer: ReturnType<typeof setTimeout> | undefined
watch(current, (next) => {
  const top = layers.value[layers.value.length - 1]!
  if (top.region === next) return
  layers.value = [
    ...layers.value.map(l => ({ ...l, phase: 'exit' as Phase })),
    { key: top.key + 1, region: next, phase: 'enter' },
  ]
  clearTimeout(exitTimer)
  exitTimer = setTimeout(() => (layers.value = layers.value.filter(l => l.phase !== 'exit')), 480)
})

// The menu scales with the illustration, so it still fits in small previews
const scale = ref(1)
let observer: ResizeObserver | undefined
onMounted(() => {
  const el = root.value
  if (!el) return
  const fit = () => (scale.value = Math.min(1, Math.max(0.62, el.clientWidth / 540)))
  fit()
  observer = new ResizeObserver(fit)
  observer.observe(el)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  clearTimeout(exitTimer)
})
</script>

<template>
  <div ref="root" class="ui-rd" :style="{ '--ui-rd-s': scale }">
    <div class="ui-rd-map" role="img" :aria-label="ariaLabel">
      <svg class="ui-rd-art" viewBox="0 0 540 440" aria-hidden="true">
        <defs>
          <filter :id="`${id}-shadow`" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow class="ui-rd-drop" dx="0" dy="3" stdDeviation="3.5" flood-color="#1F2128" flood-opacity="0.07" />
          </filter>
          <!-- Colours of the band that travels along the outer border -->
          <linearGradient :id="`${id}-shine`" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="540" y2="220">
            <stop offset="0%" stop-color="#FFA0AB" />
            <stop offset="33%" stop-color="#FFB89E" />
            <stop offset="66%" stop-color="#C8A8E5" />
            <stop offset="100%" stop-color="#A8B5FF" />
          </linearGradient>
          <filter :id="`${id}-blur`" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>
        <g v-for="l in layers" :key="l.key" class="ui-rd-layer" :data-phase="l.phase">
          <defs>
            <!-- Hides the glow inside the countries, so it only spreads outwards from the border -->
            <mask :id="`${id}-${l.key}-outside`" maskUnits="userSpaceOnUse" x="0" y="0" width="540" height="440">
              <rect x="0" y="0" width="540" height="440" fill="#FFFFFF" />
              <path v-for="(d, i) in MAPS[l.region].land" :key="i" :d="d" fill="#000000" />
            </mask>
            <!-- Neighbouring countries are visible near the map and fade out towards the edges -->
            <radialGradient
              :id="`${id}-${l.key}-fade`"
              :cx="MAPS[l.region].fade[0]"
              :cy="MAPS[l.region].fade[1]"
              :r="MAPS[l.region].fade[2]"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.9" />
              <stop offset="65%" stop-color="#FFFFFF" stop-opacity="0.6" />
              <stop offset="90%" stop-color="#FFFFFF" stop-opacity="0.18" />
              <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0" />
            </radialGradient>
            <mask :id="`${id}-${l.key}-neighbors`" maskUnits="userSpaceOnUse" x="0" y="0" width="540" height="440">
              <rect x="0" y="0" width="540" height="440" :fill="`url(#${id}-${l.key}-fade)`" />
            </mask>
          </defs>

          <g
            :mask="`url(#${id}-${l.key}-neighbors)`"
            class="ui-rd-neighbors"
            fill="none"
            stroke="#A6ABB3"
            stroke-width="0.7"
            stroke-linejoin="round"
            stroke-linecap="round"
          >
            <path v-for="(d, i) in MAPS[l.region].neighbors" :key="i" :d="d" />
          </g>

          <g class="ui-rd-land" :filter="`url(#${id}-shadow)`" fill="#F8F8F8" stroke="#D6D9DE" stroke-width="0.9" stroke-linejoin="round">
            <path v-for="(d, i) in MAPS[l.region].land" :key="i" :d="d" />
          </g>

          <!-- Band on the outer border: a blurred glow underneath, three sharp layers with shorter dashes on top -->
          <g fill="none" :stroke="`url(#${id}-shine)`" stroke-linecap="round" stroke-linejoin="round">
            <path
              class="ui-rd-band"
              :d="MAPS[l.region].perimeter"
              pathLength="1000"
              stroke-width="6"
              stroke-dasharray="180 820"
              :filter="`url(#${id}-blur)`"
              :mask="`url(#${id}-${l.key}-outside)`"
              opacity="0.45"
            />
            <path class="ui-rd-band" :d="MAPS[l.region].perimeter" pathLength="1000" stroke-width="1.4" stroke-dasharray="200 800" opacity="0.32" />
            <path
              class="ui-rd-band ui-rd-band--1"
              :d="MAPS[l.region].perimeter"
              pathLength="1000"
              stroke-width="1.4"
              stroke-dasharray="140 860"
              stroke-dashoffset="-30"
              opacity="0.55"
            />
            <path
              class="ui-rd-band ui-rd-band--2"
              :d="MAPS[l.region].perimeter"
              pathLength="1000"
              stroke-width="1.4"
              stroke-dasharray="80 920"
              stroke-dashoffset="-60"
            />
          </g>
        </g>
      </svg>
    </div>
    <RegionDachSwitcher v-if="showSwitcher" :value="current" :options="OPTIONS" @change="select" />
  </div>
</template>

<style>
.ui-rd {
  --ui-rd-ease: cubic-bezier(0.22, 1, 0.36, 1);
  position: relative;
  width: 100%;
  aspect-ratio: 540 / 440;
}
.ui-rd-map,
.ui-rd-art {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}

/* One full loop around the border every 14 seconds; the offsets keep the layers slightly staggered */
.ui-rd-band {
  animation: ui-rd-travel 14s linear infinite;
}
.ui-rd-band--1 {
  animation-delay: -0.42s;
}
.ui-rd-band--2 {
  animation-delay: -0.84s;
}
@keyframes ui-rd-travel {
  from {
    stroke-dashoffset: 0;
  }
  to {
    stroke-dashoffset: -1000;
  }
}

/* Switching: the old map fades and grows away, the new one settles in from slightly smaller */
.ui-rd-layer {
  transform-box: view-box;
  transform-origin: 270px 220px;
}
.ui-rd-layer[data-phase='enter'] {
  animation: ui-rd-in 520ms var(--ui-rd-ease) both;
}
.ui-rd-layer[data-phase='exit'] {
  animation: ui-rd-out 320ms cubic-bezier(0.4, 0, 1, 1) both;
}
@keyframes ui-rd-in {
  from {
    opacity: 0;
    transform: scale(0.94);
  }
}
@keyframes ui-rd-out {
  to {
    opacity: 0;
    transform: scale(1.04);
  }
}

/* Region menu */
.ui-rd-switch {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 1;
  padding: 12px;
  transform: scale(var(--ui-rd-s, 1));
  transform-origin: 0 0;
  font-family: inherit;
  -webkit-font-smoothing: antialiased;
}
.ui-rd-trigger {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  margin: 0;
  padding: 0 8px 0 12px;
  border: 1px solid #e5e5e5;
  border-radius: 999px;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
  color: #171717;
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: transform 160ms var(--ui-rd-ease);
}
.ui-rd-trigger:active {
  transform: scale(0.96);
}
.ui-rd-trigger:focus-visible {
  outline: 2px solid #a8b5ff;
  outline-offset: 2px;
}
.ui-rd-chevron {
  width: 14px;
  height: 14px;
  transition: transform 220ms var(--ui-rd-ease);
}
.ui-rd-trigger[aria-expanded='true'] .ui-rd-chevron {
  transform: rotate(180deg);
}

/* Opening morphs the panel out of a trigger-sized pill in its top-left corner */
.ui-rd-menu {
  --morph: 420ms cubic-bezier(0.32, 0.72, 0, 1);
  position: absolute;
  top: calc(12px + 28px + 6px);
  left: 12px;
  width: 172px;
  /* the shadow sits on the wrapper, so it follows the morphing shape */
  filter: drop-shadow(0 6px 12px rgba(0, 0, 0, 0.08)) drop-shadow(0 1px 2.5px rgba(0, 0, 0, 0.05));
  transition: visibility 0s linear 0s;
}
.ui-rd-menu[data-open='false'] {
  visibility: hidden;
  pointer-events: none;
  transition: visibility 0s linear 300ms;
}
.ui-rd-panel {
  position: relative;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  padding: 5px;
  background: #ffffff;
  border: 1px solid #e5e5e5;
  border-radius: 16px;
  outline: none;
  clip-path: inset(0 0 0 0 round 16px);
  transition: clip-path var(--morph);
}
.ui-rd-menu[data-open='false'] .ui-rd-panel {
  clip-path: inset(0 calc(100% - var(--from-w)) calc(100% - var(--from-h)) 0 round calc(var(--from-h) / 2));
  transition: clip-path 300ms cubic-bezier(0.4, 0, 0.2, 1);
}
/* The rows fade in once the shape has opened up, and out first when closing */
.ui-rd-panel > * {
  transition:
    opacity 220ms ease-out 110ms,
    transform 380ms var(--ui-rd-ease) 60ms;
}
.ui-rd-menu[data-open='false'] .ui-rd-panel > * {
  opacity: 0;
  transition: opacity 120ms ease-in;
}
.ui-rd-menu[data-open='false'] .ui-rd-option {
  transform: translateY(-4px);
}
.ui-rd-fill {
  position: absolute;
  top: 0;
  left: 5px;
  right: 5px;
  border-radius: 10px;
  background: #f5f5f5;
  pointer-events: none;
  transition:
    transform 190ms cubic-bezier(0.25, 1, 0.3, 1),
    height 190ms cubic-bezier(0.25, 1, 0.3, 1),
    opacity 160ms ease-out;
}
.ui-rd-fill[data-glide='false'] {
  transition: opacity 160ms ease-out;
}
.ui-rd-option {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 8px 7px 10px;
  border-radius: 10px;
  color: #171717;
  font-size: 13px;
  font-weight: 500;
  line-height: 18px;
  cursor: pointer;
}
.ui-rd-option-name {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
}
.ui-rd-check {
  flex: none;
  width: 15px;
  height: 15px;
  opacity: 0;
  transform: scale(0.6);
  transition:
    opacity 160ms ease-out,
    transform 260ms cubic-bezier(0.34, 1.5, 0.64, 1);
}
.ui-rd-check svg {
  display: block;
  width: 100%;
  height: 100%;
}
.ui-rd-option[aria-selected='true'] .ui-rd-check {
  opacity: 1;
  transform: none;
}

@media (prefers-reduced-motion: reduce) {
  .ui-rd-band,
  .ui-rd-layer {
    animation: none !important;
  }
  .ui-rd-layer[data-phase='exit'] {
    display: none;
  }
  .ui-rd-panel,
  .ui-rd-panel > *,
  .ui-rd-fill,
  .ui-rd-check,
  .ui-rd-chevron {
    transition: none !important;
  }
}

.dark .ui-rd-neighbors, [data-theme="dark"] .ui-rd-neighbors { stroke: #5c5c63; }
.dark .ui-rd-land, [data-theme="dark"] .ui-rd-land { fill: #2c2c30; stroke: #4a4a50; }
.dark .ui-rd-drop, [data-theme="dark"] .ui-rd-drop { flood-color: #000000; flood-opacity: 0.45; }
.dark .ui-rd-trigger, [data-theme="dark"] .ui-rd-trigger {
  border-color: rgba(255, 255, 255, 0.08);
  background: #232326;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
  color: #ededed;
}
.dark .ui-rd-chevron-ink, [data-theme="dark"] .ui-rd-chevron-ink { stroke: #8f8f8f; }
.dark .ui-rd-menu, [data-theme="dark"] .ui-rd-menu {
  filter: drop-shadow(0 6px 12px rgba(0, 0, 0, 0.4)) drop-shadow(0 1px 2.5px rgba(0, 0, 0, 0.35));
}
.dark .ui-rd-panel, [data-theme="dark"] .ui-rd-panel { background: #232326; border-color: rgba(255, 255, 255, 0.08); }
.dark .ui-rd-fill, [data-theme="dark"] .ui-rd-fill { background: #2a2a2d; }
.dark .ui-rd-option, [data-theme="dark"] .ui-rd-option { color: #ededed; }
</style>

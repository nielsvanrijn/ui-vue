<script lang="ts">
import type { Continent } from './continents'
import type { ContinentOption } from './WorldMapSwitcher.vue'

export type { Continent }

const OPTIONS: ContinentOption[] = [
  { value: 'north-america', name: 'North America', label: 'World map with North America highlighted' },
  { value: 'south-america', name: 'South America', label: 'World map with South America highlighted' },
  { value: 'europe', name: 'Europe', label: 'World map with Europe highlighted' },
  { value: 'africa', name: 'Africa', label: 'World map with Africa highlighted' },
  { value: 'asia', name: 'Asia', label: 'World map with Asia highlighted' },
  { value: 'oceania', name: 'Oceania', label: 'World map with Oceania highlighted' },
]

type Phase = 'idle' | 'enter' | 'exit'
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { CONTINENTS } from './continents'
import WorldMapSwitcher from './WorldMapSwitcher.vue'

export interface WorldMapProps {
  /** Highlighted continent (controlled, `v-model:continent`) */
  continent?: Continent
  /** Continent highlighted first when `continent` is not set */
  defaultContinent?: Continent
  /** Show the continent menu in the top-left corner */
  showSwitcher?: boolean
  /** Accessible description of the map; a function receives the current continent */
  label?: string | ((continent: Continent) => string)
}

const props = withDefaults(defineProps<WorldMapProps>(), {
  continent: undefined,
  defaultContinent: 'europe',
  showSwitcher: true,
  label: undefined,
})
const emit = defineEmits<{ 'update:continent': [continent: Continent] }>()

const WORLD = Object.values(CONTINENTS).map(c => c.d)

const id = `ui-wm${useId().replace(/[^\w-]/g, '')}`
const root = ref<HTMLDivElement>()
const own = ref<Continent>(props.defaultContinent)
const current = computed(() => props.continent ?? own.value)
const option = computed(() => OPTIONS.find(o => o.value === current.value) ?? OPTIONS[2]!)
const ariaLabel = computed(() => (typeof props.label === 'function' ? props.label(current.value) : (props.label ?? option.value.label)))

function select(next: Continent) {
  if (props.continent === undefined) own.value = next
  if (next !== current.value) emit('update:continent', next)
}

// The highlighted continent plus any that is still fading back into the world
const layers = ref<{ key: number, continent: Continent, phase: Phase }[]>([{ key: 0, continent: current.value, phase: 'idle' }])
let exitTimer: ReturnType<typeof setTimeout> | undefined
watch(current, (next) => {
  const top = layers.value[layers.value.length - 1]!
  if (top.continent === next) return
  layers.value = [
    ...layers.value.map(l => ({ ...l, phase: 'exit' as Phase })),
    { key: top.key + 1, continent: next, phase: 'enter' },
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
  const fit = () => (scale.value = Math.min(1, Math.max(0.6, el.clientWidth / 580)))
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
  <div ref="root" class="ui-wm" :style="{ '--ui-wm-s': scale }">
    <div class="ui-wm-map" role="img" :aria-label="ariaLabel">
      <svg class="ui-wm-art" viewBox="0 0 540 242" aria-hidden="true">
        <defs>
          <filter :id="`${id}-shadow`" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow class="ui-wm-drop" dx="0" dy="2" stdDeviation="2.5" flood-color="#1F2128" flood-opacity="0.1" />
          </filter>
          <linearGradient :id="`${id}-shine`" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="540" y2="242">
            <stop offset="0%" stop-color="#FFA0AB" />
            <stop offset="33%" stop-color="#FFB89E" />
            <stop offset="66%" stop-color="#C8A8E5" />
            <stop offset="100%" stop-color="#A8B5FF" />
          </linearGradient>
          <filter :id="`${id}-blur`" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>

        <g class="ui-wm-land" fill="#E8E8E8" stroke="#E8E8E8" stroke-width="0.5" stroke-linejoin="round">
          <path v-for="(d, i) in WORLD" :key="i" :d="d" />
        </g>

        <g
          v-for="l in layers"
          :key="l.key"
          class="ui-wm-layer"
          :data-phase="l.phase"
          :style="{ transformOrigin: `${CONTINENTS[l.continent].origin[0]}px ${CONTINENTS[l.continent].origin[1]}px` }"
        >
          <defs>
            <!-- Hides the glow on the land, so it only spreads outwards from the coast -->
            <mask :id="`${id}-${l.key}-outside`" maskUnits="userSpaceOnUse" x="0" y="0" width="540" height="242">
              <rect x="0" y="0" width="540" height="242" fill="#FFFFFF" />
              <path :d="CONTINENTS[l.continent].d" fill="#000000" />
            </mask>
          </defs>
          <path
            :d="CONTINENTS[l.continent].d"
            :filter="`url(#${id}-shadow)`"
            class="ui-wm-focus"
            fill="#FFFFFF"
            stroke="#E2E2E2"
            stroke-width="0.5"
            stroke-linejoin="round"
          />
          <!-- Band on the coastline: a blurred glow underneath, three sharp layers with shorter dashes on top -->
          <g fill="none" :stroke="`url(#${id}-shine)`" stroke-linecap="round" stroke-linejoin="round">
            <path
              class="ui-wm-band"
              :d="CONTINENTS[l.continent].main"
              pathLength="1000"
              stroke-width="6"
              stroke-dasharray="180 820"
              :filter="`url(#${id}-blur)`"
              :mask="`url(#${id}-${l.key}-outside)`"
              opacity="0.45"
            />
            <path class="ui-wm-band" :d="CONTINENTS[l.continent].main" pathLength="1000" stroke-width="1.4" stroke-dasharray="200 800" opacity="0.32" />
            <path
              class="ui-wm-band ui-wm-band--1"
              :d="CONTINENTS[l.continent].main"
              pathLength="1000"
              stroke-width="1.4"
              stroke-dasharray="140 860"
              stroke-dashoffset="-30"
              opacity="0.55"
            />
            <path
              class="ui-wm-band ui-wm-band--2"
              :d="CONTINENTS[l.continent].main"
              pathLength="1000"
              stroke-width="1.4"
              stroke-dasharray="80 920"
              stroke-dashoffset="-60"
            />
          </g>
        </g>
      </svg>
    </div>
    <WorldMapSwitcher v-if="showSwitcher" :value="current" :options="OPTIONS" @change="select" />
  </div>
</template>

<style>
.ui-wm {
  --ui-wm-ease: cubic-bezier(0.22, 1, 0.36, 1);
  position: relative;
  width: 100%;
  aspect-ratio: 540 / 242;
}
.ui-wm-map,
.ui-wm-art {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}

/* One full loop around the coast every 14 seconds; the offsets keep the layers slightly staggered */
.ui-wm-band {
  animation: ui-wm-travel 14s linear infinite;
}
.ui-wm-band--1 {
  animation-delay: -0.42s;
}
.ui-wm-band--2 {
  animation-delay: -0.84s;
}
@keyframes ui-wm-travel {
  from {
    stroke-dashoffset: 0;
  }
  to {
    stroke-dashoffset: -1000;
  }
}

/* Switching: the old highlight fades back into the world, the new one settles in from slightly smaller */
.ui-wm-layer {
  transform-box: view-box;
}
.ui-wm-layer[data-phase='enter'] {
  animation: ui-wm-in 520ms var(--ui-wm-ease) both;
}
.ui-wm-layer[data-phase='exit'] {
  animation: ui-wm-out 320ms cubic-bezier(0.4, 0, 1, 1) both;
}
@keyframes ui-wm-in {
  from {
    opacity: 0;
    transform: scale(0.94);
  }
}
@keyframes ui-wm-out {
  to {
    opacity: 0;
  }
}

/* Continent menu */
.ui-wm-switch {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 1;
  padding: 12px;
  transform: scale(var(--ui-wm-s, 1));
  transform-origin: 0 0;
  font-family: inherit;
  -webkit-font-smoothing: antialiased;
}
.ui-wm-trigger {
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
  transition: transform 160ms var(--ui-wm-ease);
}
.ui-wm-trigger:active {
  transform: scale(0.96);
}
.ui-wm-trigger:focus-visible {
  outline: 2px solid #a8b5ff;
  outline-offset: 2px;
}
.ui-wm-chevron {
  width: 14px;
  height: 14px;
  transition: transform 220ms var(--ui-wm-ease);
}
.ui-wm-trigger[aria-expanded='true'] .ui-wm-chevron {
  transform: rotate(180deg);
}

/* Opening morphs the panel out of a trigger-sized pill in its top-left corner */
.ui-wm-menu {
  --morph: 420ms cubic-bezier(0.32, 0.72, 0, 1);
  position: absolute;
  top: calc(12px + 28px + 6px);
  left: 12px;
  width: 172px;
  filter: drop-shadow(0 6px 12px rgba(0, 0, 0, 0.08)) drop-shadow(0 1px 2.5px rgba(0, 0, 0, 0.05));
  transition: visibility 0s linear 0s;
}
.ui-wm-menu[data-open='false'] {
  visibility: hidden;
  pointer-events: none;
  transition: visibility 0s linear 300ms;
}
.ui-wm-panel {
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
.ui-wm-menu[data-open='false'] .ui-wm-panel {
  clip-path: inset(0 calc(100% - var(--from-w)) calc(100% - var(--from-h)) 0 round calc(var(--from-h) / 2));
  transition: clip-path 300ms cubic-bezier(0.4, 0, 0.2, 1);
}
.ui-wm-panel > * {
  transition:
    opacity 220ms ease-out 110ms,
    transform 380ms var(--ui-wm-ease) 60ms;
}
.ui-wm-menu[data-open='false'] .ui-wm-panel > * {
  opacity: 0;
  transition: opacity 120ms ease-in;
}
.ui-wm-menu[data-open='false'] .ui-wm-option {
  transform: translateY(-4px);
}
.ui-wm-fill {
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
.ui-wm-fill[data-glide='false'] {
  transition: opacity 160ms ease-out;
}
.ui-wm-option {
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
.ui-wm-option-name {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
}
.ui-wm-check {
  flex: none;
  width: 15px;
  height: 15px;
  opacity: 0;
  transform: scale(0.6);
  transition:
    opacity 160ms ease-out,
    transform 260ms cubic-bezier(0.34, 1.5, 0.64, 1);
}
.ui-wm-check svg {
  display: block;
  width: 100%;
  height: 100%;
}
.ui-wm-option[aria-selected='true'] .ui-wm-check {
  opacity: 1;
  transform: none;
}

@media (prefers-reduced-motion: reduce) {
  .ui-wm-band,
  .ui-wm-layer {
    animation: none !important;
  }
  .ui-wm-layer[data-phase='exit'] {
    display: none;
  }
  .ui-wm-panel,
  .ui-wm-panel > *,
  .ui-wm-fill,
  .ui-wm-check,
  .ui-wm-chevron {
    transition: none !important;
  }
}

:where(.dark, [data-theme='dark']) .ui-wm-land { fill: #2a2a2d; stroke: #2a2a2d; }
:where(.dark, [data-theme='dark']) .ui-wm-focus { fill: #46464c; stroke: rgba(255, 255, 255, 0.12); }
:where(.dark, [data-theme='dark']) .ui-wm-drop { flood-color: #000000; flood-opacity: 0.45; }
:where(.dark, [data-theme='dark']) .ui-wm-trigger {
  border-color: rgba(255, 255, 255, 0.08);
  background: #232326;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
  color: #ededed;
}
:where(.dark, [data-theme='dark']) .ui-wm-chevron-ink { stroke: #8f8f8f; }
:where(.dark, [data-theme='dark']) .ui-wm-menu {
  filter: drop-shadow(0 6px 12px rgba(0, 0, 0, 0.4)) drop-shadow(0 1px 2.5px rgba(0, 0, 0, 0.35));
}
:where(.dark, [data-theme='dark']) .ui-wm-panel { background: #232326; border-color: rgba(255, 255, 255, 0.08); }
:where(.dark, [data-theme='dark']) .ui-wm-fill { background: #2a2a2d; }
:where(.dark, [data-theme='dark']) .ui-wm-option { color: #ededed; }
</style>

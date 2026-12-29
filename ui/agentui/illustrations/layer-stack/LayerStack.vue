<script lang="ts">
export type LayerIcon = 'bolt' | 'database' | 'plug' | 'spark' | 'pulse'

export interface LayerStackItem {
  /** Main line of the entry */
  title: string
  /** Short muted hint on the right */
  hint?: string
  /** Icon drawn onto the layer */
  icon?: LayerIcon
}

export const defaultLayerItems: LayerStackItem[] = [
  { title: 'Triggered by events', hint: 'Webhooks', icon: 'bolt' },
  { title: 'Grounded in your data', hint: 'Context', icon: 'database' },
  { title: 'Connected to your apps', hint: 'APIs', icon: 'plug' },
  { title: 'Works with any model', hint: 'Routing', icon: 'spark' },
  { title: 'Traced at every step', hint: 'Logs', icon: 'pulse' },
]

// Drawn on a 24 grid and laid onto the layer
const ICONS: Record<LayerIcon, string[]> = {
  bolt: ['M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z'],
  database: ['M5 6a7 3 0 1 0 14 0a7 3 0 1 0-14 0Z', 'M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3'],
  plug: ['M9 3v5M15 3v5M6.5 8h11v3a5.5 5.5 0 0 1-11 0V8ZM12 16.5V21'],
  spark: ['M12 3c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7ZM18.5 15.5c.2 1.5.8 2.1 2.3 2.3-1.5.2-2.1.8-2.3 2.3-.2-1.5-.8-2.1-2.3-2.3 1.5-.2 2.1-.8 2.3-2.3Z'],
  pulse: ['M3 12h4l2.5-6 5 12 2.5-6h4'],
}

/* Layer geometry on the 600 × 400 grid */
const SIZE = 104
const STEP = 26
const GAP = 34
const ABOVE = 24
const THICK = 9
const CX = 168
const TOP = 109
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useOnScreen } from '../../../motion'

export interface LayerStackProps {
  /** Up to five entries, top layer first */
  items?: LayerStackItem[]
  /** Entry to start on */
  defaultIndex?: number
  /** Time per entry while it plays on its own, in ms */
  interval?: number
}

const props = withDefaults(defineProps<LayerStackProps>(), {
  items: () => defaultLayerItems,
  defaultIndex: 0,
  interval: 2600,
})

const emit = defineEmits<{
  /** An entry was picked by the user */
  change: [index: number]
}>()

const id = `lyr${useId().replace(/[^\w-]/g, '')}`
// No items: the defaults rather than an empty highlighted row
const list = computed(() => (props.items.length ? props.items : defaultLayerItems).slice(0, 5))
const active = ref(Math.max(0, Math.min(props.defaultIndex, list.value.length - 1)))
const paused = ref(false)
const touched = ref(false)
const menu = ref<HTMLElement>()
const onScreen = useOnScreen(menu)

let timer: ReturnType<typeof setInterval> | undefined
let mounted = false

function sync() {
  clearInterval(timer)
  timer = undefined
  if (!mounted || !onScreen.value || paused.value || touched.value || list.value.length < 2) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  timer = setInterval(() => { active.value = (active.value + 1) % list.value.length }, props.interval)
}

onMounted(() => {
  mounted = true
  sync()
})
onBeforeUnmount(() => clearInterval(timer))
watch([paused, onScreen, () => props.interval, () => list.value.length], sync)

function pick(i: number) {
  touched.value = true
  active.value = i
  sync()
  emit('change', i)
}

function onKey(e: KeyboardEvent, i: number) {
  const next = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : null
  if (next === null) return
  e.preventDefault()
  const n = (next + list.value.length) % list.value.length
  pick(n)
  menu.value?.querySelectorAll<HTMLElement>('[role="tab"]')[n]?.focus()
}

// Gaps open below and above the chosen layer; the bottom one has nothing below it, so it stays put
function yOf(i: number) {
  const last = list.value.length - 1
  const a = active.value
  return TOP + i * STEP - (i < a ? GAP + ABOVE : i === a && a < last ? GAP : 0)
}

// Bottom layer first, so the upper ones overlap it
const layers = computed(() => list.value.map((item, i) => ({ item, i })).reverse())
</script>

<template>
  <div
    class="lyr"
    @mouseenter="paused = true"
    @mouseleave="paused = false"
    @focusin="paused = true"
    @focusout="paused = false"
  >
    <svg class="lyr-stack" viewBox="0 0 600 400" aria-hidden="true">
      <defs>
        <filter :id="`${id}-glow`" x="-60%" y="-120%" width="220%" height="340%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
      </defs>
      <g
        v-for="{ item, i } in layers"
        :key="i"
        class="lyr-layer"
        :data-active="i === active ? '' : undefined"
        :data-above="i < active ? '' : undefined"
        :style="{ transform: `translate(${CX}px, ${yOf(i)}px)` }"
      >
        <ellipse class="lyr-glow" cx="0" :cy="SIZE / 2 + THICK + 18" rx="70" ry="24" :filter="`url(#${id}-glow)`" />
        <!-- Thickness: the same rhombus, shifted down, peeks out below the top face -->
        <g :transform="`translate(0 ${THICK}) matrix(1 0.5 -1 0.5 0 0)`">
          <rect class="lyr-side" :width="SIZE" :height="SIZE" rx="9" />
          <rect class="lyr-side-on" :width="SIZE" :height="SIZE" rx="9" />
        </g>
        <g transform="matrix(1 0.5 -1 0.5 0 0)">
          <rect class="lyr-face" :width="SIZE" :height="SIZE" rx="9" />
          <rect class="lyr-face-on" :width="SIZE" :height="SIZE" rx="9" />
          <g class="lyr-icon" :transform="`translate(${SIZE / 2 - 18} ${SIZE / 2 - 18}) scale(1.5)`">
            <path v-for="(d, k) in ICONS[item.icon ?? 'bolt']" :key="k" :d="d" />
          </g>
        </g>
      </g>
    </svg>

    <div ref="menu" class="lyr-menu" role="tablist" aria-label="Layers" aria-orientation="vertical">
      <span class="lyr-pill" aria-hidden="true" :style="{ transform: `translateY(calc(${active} * var(--lyr-row)))` }" />
      <button
        v-for="(item, i) in list"
        :key="i"
        type="button"
        role="tab"
        :aria-selected="i === active"
        :tabindex="i === active ? 0 : -1"
        class="lyr-row"
        @click="pick(i)"
        @keydown="onKey($event, i)"
      >
        <span class="lyr-title">{{ item.title }}</span>
        <span v-if="item.hint" class="lyr-hint">{{ item.hint }}</span>
      </button>
    </div>
  </div>
</template>

<style>
.lyr {
  /* 1 unit of the 600 × 400 layout grid */
  --lyr-u: calc(100cqw / 600);
  --lyr-row: calc(52 * var(--lyr-u));
  --lyr-accent: #2f6bff;
  --lyr-accent-deep: #2557d9;
  --lyr-tint: #e9f0ff;
  --lyr-glow: rgba(47, 107, 255, 0.28);
  --lyr-face: rgba(255, 255, 255, 0.6);
  --lyr-edge: rgba(10, 10, 10, 0.11);
  --lyr-side: #ececef;
  --lyr-face-above: rgba(255, 255, 255, 0.3);
  --lyr-side-above: rgba(236, 236, 239, 0.55);
  --lyr-panel: #f5f5f5;
  --lyr-pill: #ffffff;
  --lyr-pill-ring: #e5e5e5;
  --lyr-text: #171717;
  --lyr-muted: #8f8f8f;
  --lyr-ease: cubic-bezier(0.65, 0, 0.25, 1);
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 2;
  container-type: inline-size;
  -webkit-font-smoothing: antialiased;
}
.dark .lyr, [data-theme="dark"] .lyr {
  --lyr-accent: #6b95ff;
  --lyr-accent-deep: #2f6bff;
  --lyr-tint: #1f2c4d;
  --lyr-glow: rgba(47, 107, 255, 0.3);
  --lyr-face: rgba(255, 255, 255, 0.04);
  --lyr-edge: rgba(255, 255, 255, 0.13);
  --lyr-side: #26262a;
  --lyr-face-above: rgba(255, 255, 255, 0.025);
  --lyr-side-above: rgba(38, 38, 42, 0.5);
  --lyr-panel: #161618;
  --lyr-pill: #232326;
  --lyr-pill-ring: rgba(255, 255, 255, 0.08);
  --lyr-text: #ededed;
  --lyr-muted: #8f8f8f;
}
.lyr *, .lyr *::before, .lyr *::after { box-sizing: border-box; }

.lyr-stack { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.lyr-layer { transition: transform 560ms var(--lyr-ease); }
.lyr-glow { fill: var(--lyr-glow); opacity: 0; transition: opacity 420ms ease; }
.lyr-layer[data-active] .lyr-glow { opacity: 1; }
.lyr-side-on { fill: var(--lyr-accent-deep); opacity: 0; transition: opacity 360ms ease; }
.lyr-side, .lyr-face {
  stroke: var(--lyr-edge);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
  transition: fill 360ms ease, stroke 360ms ease;
}
.lyr-side { fill: var(--lyr-side); }
.lyr-face { fill: var(--lyr-face); }
.lyr-face-on {
  fill: var(--lyr-tint);
  stroke: var(--lyr-accent);
  opacity: 0;
  stroke-width: 1.6;
  vector-effect: non-scaling-stroke;
  transition: opacity 360ms ease;
}
.lyr-icon {
  fill: none;
  stroke: var(--lyr-accent);
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0;
  transition: opacity 300ms ease;
}
/* Layers above the chosen one turn more glassy, so its colour shows through */
.lyr-layer[data-above] .lyr-face { fill: var(--lyr-face-above); }
.lyr-layer[data-above] .lyr-side { fill: var(--lyr-side-above); }
.lyr-layer[data-active] .lyr-side-on,
.lyr-layer[data-active] .lyr-face-on { opacity: 1; }
.lyr-layer[data-active] .lyr-icon { opacity: 1; transition-delay: 120ms; }

.lyr-menu {
  position: absolute;
  left: calc(326 * var(--lyr-u));
  top: 50%;
  width: calc(248 * var(--lyr-u));
  padding: calc(8 * var(--lyr-u));
  transform: translateY(-50%);
  border-radius: calc(18 * var(--lyr-u));
  background: var(--lyr-panel);
}
/* Card that glides behind the chosen row */
.lyr-pill {
  position: absolute;
  left: calc(8 * var(--lyr-u));
  right: calc(8 * var(--lyr-u));
  top: calc(8 * var(--lyr-u));
  height: var(--lyr-row);
  border-radius: calc(12 * var(--lyr-u));
  background: var(--lyr-pill);
  box-shadow: 0 0 0 1px var(--lyr-pill-ring), 0 1px 2px rgba(0, 0, 0, 0.05);
  transition: transform 460ms var(--lyr-ease);
}
.lyr-row {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: calc(10 * var(--lyr-u));
  width: 100%;
  height: var(--lyr-row);
  margin: 0;
  padding: 0 calc(14 * var(--lyr-u));
  border: 0;
  border-radius: calc(12 * var(--lyr-u));
  background: transparent;
  font: inherit;
  text-align: left;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.lyr-row:focus-visible { outline: 2px solid var(--lyr-accent); outline-offset: -2px; }
.lyr-title {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  font-size: calc(14 * var(--lyr-u));
  font-weight: 500;
  line-height: 1.3;
  letter-spacing: -0.01em;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--lyr-text);
  transition: color 300ms ease;
}
/* The title comes first: the hint gives way and ends in … */
.lyr-hint {
  flex: 0 10000 auto;
  min-width: 0;
  max-width: 45%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: calc(12 * var(--lyr-u));
  line-height: 1.3;
  color: var(--lyr-muted);
}
.lyr-row[aria-selected="true"] .lyr-title { color: var(--lyr-accent); }

@media (prefers-reduced-motion: reduce) {
  .lyr-layer, .lyr-glow, .lyr-pill { transition: none; }
}
</style>

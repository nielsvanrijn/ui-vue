<script lang="ts">
export interface IntegrationFlowItem {
  /** Shown as the pill's subtitle */
  name: string
  /** Iconify name, drawn in a 64 × 64 box */
  icon: string
  /** Pill title, 'API Integration' by default */
  title?: string
  /** One-colour logo: drawn black (white in dark mode) when it lands in the centre */
  mono?: boolean
}

export interface IntegrationFlowHub {
  title: string
  sub: string
  /** Iconify name */
  icon: string
}

const DEFAULT_ITEMS: IntegrationFlowItem[] = [
  { name: 'Okta', icon: 'i-simple-icons-okta', mono: true },
  { name: 'Snowflake', icon: 'i-logos-snowflake-icon' },
  { name: 'Slack', icon: 'i-logos-slack-icon' },
  { name: 'ClickUp', icon: 'i-logos-clickup-icon' },
  { name: 'Zendesk', icon: 'i-simple-icons-zendesk', mono: true },
]

const W = 2400
const SLOTS = 7
const CENTER = 3
/* Choreography, in ms after a pill lands in the centre; the first cycle starts START after mount */
const START = 380
const STEP = 900
const CHARGE = 330
const SWEEP = 940
const HUB_ON = 1540
const HUB_OFF = 2190
const NEXT = 2300

// Soft coral blobs: position and size on the 1800 × 1200 artboard, colour, peak alpha and drift
const BLOBS = [
  [311, 264.6, 1931.3, 2152.1, -19.45, 237, -187, 16, -3, 0.82, 1, 16, -2, '255 155 74', 0.533],
  [220.8, 437.4, 1277.4, 1421.8, -19.45, -204, 253, -19, -5, 0.8, 0.98, 16, -4, '255 155 74', 0.835],
  [1461.9, 542.4, 2011.2, 1925, -19.45, 270, 204, 14, -8, 0.84, 1, 16, -6, '255 155 74', 0.467],
  [194, -179.4, 1931.3, 2152.1, -19.45, -248, -165, -15, -6, 0.86, 1, 16, -3, '255 155 74', 0.533],
  [-163, -179.4, 1931.3, 2152.1, -19.45, 187, 264, 18, -11, 0.82, 1, 16, -8, '255 134 134', 0.533],
  [551, -182.4, 1931.3, 2152.1, -19.45, -280, 182, -17, -9, 0.84, 1, 16, -5, '255 98 98', 0.533],
  [737.5, 384.6, 1913.4, 2152.1, -39.83, 209, -258, 20, -2, 0.86, 1, 16, -7, '255 80 72', 0.52],
  [977.3, 245.8, 1913.4, 2152.1, -39.83, -226, 220, -13, -7, 0.8, 1, 8, -3, '255 255 255', 0.52],
  [1662.3, -188.5, 1790.4, 2279.7, -19.45, 258, -204, 16, -4, 0.82, 0.98, 16, -4, '255 153 151', 0.443],
  [1122.1, -196, 1876.8, 2311.5, -19.45, -182, -242, -18, -10, 0.86, 1, 16, -9, '245 89 86', 0.537],
  [835.8, -412, 1596.4, 2186.1, -84.58, 292, 165, 12, -5, 0.84, 1, 16, -3, '245 89 86', 0.765],
  [144.7, 959.3, 1596.4, 2186.1, 37.72, -215, -226, -21, -7, 0.82, 1, 8, -6, '245 89 86', 0.765],
  [1553.2, 914.1, 1596.4, 2186.1, -63.15, 242, 198, 14, -12, 0.8, 0.98, 16, -11, '223 43 43', 0.765],
  [539.4, 719, 1596.4, 2515.3, 37.72, -264, 176, -16, -8, 0.86, 1, 16, -5, '251 112 56', 0.77],
] as const

const FALLOFF = [1, 0.97, 0.87, 0.72, 0.56, 0.405, 0.272, 0.169, 0.094, 0.05, 0]

// The white blob is left out in dark mode
const blobs = BLOBS.map(([left, top, w, h, rot, dx, dy, r1, delay, lo, hi, fdur, fdelay, rgb, a]) => ({
  light: rgb === '255 255 255',
  style: {
    'left': `${left}px`,
    'top': `${top}px`,
    'width': `${w}px`,
    'height': `${h}px`,
    '--rot': `${rot}deg`,
    '--dx': `${dx}px`,
    '--dy': `${dy}px`,
    '--r1': `${r1}deg`,
    '--delay': `${delay}s`,
    '--o-lo': lo,
    '--o-hi': hi,
    '--fdur': `${fdur}s`,
    '--fdelay': `${fdelay}s`,
    'background': `radial-gradient(closest-side, ${FALLOFF.map((f, i) => `rgb(${rgb} / ${+(a * f).toFixed(3)}) ${i * 10}%`).join(', ')})`,
  },
}))
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { useOnScreen } from '../../../motion'

export interface IntegrationFlowProps {
  /** Integrations that rotate through the pills; 5 or more look best */
  items?: IntegrationFlowItem[]
  /** The analysis card the beam runs into */
  hub?: IntegrationFlowHub
  /** Accessible description of the scene */
  label?: string
}

const props = withDefaults(defineProps<IntegrationFlowProps>(), {
  items: () => DEFAULT_ITEMS,
  hub: () => ({ title: 'Data Analysis', sub: 'Centralized Data Processing', icon: 'i-hugeicons-loader-pinwheel' }),
  label: 'Integrations like Slack, Okta and Snowflake sending data into a central data analysis hub',
})

const orbitId = `if${useId().replace(/[^\w-]/g, '')}-orbit`
const root = useTemplateRef<HTMLElement>('root')
const scale = ref(0)
const tick = ref(0)
const wrapping = ref(false)
const pillCharged = ref(false)
const hubCharged = ref(false)
const sweep = ref(0)
const still = ref(false)
const onScreen = useOnScreen(root)

const mod = (a: number, n: number) => ((a % n) + n) % n

// Six pills share seven slots: the one that leaves at the bottom (slot 6) jumps back to slot 0 after the step
const pills = computed(() => {
  const n = props.items.length
  return Array.from({ length: SLOTS - 1 }, (_, i) => {
    const rest = mod(i + tick.value, SLOTS - 1)
    const phase = rest === 0 && wrapping.value ? SLOTS - 1 : rest
    const item = n ? props.items[mod(phase - 1 - tick.value, n)]! : undefined
    return { key: i, phase, item }
  })
})

let resize: ResizeObserver | undefined
interface Step { left: number, due: number, fn: () => void, timer?: ReturnType<typeof setTimeout> }
const ahead = new Set<Step>()

function arm(s: Step) {
  s.due = performance.now() + s.left
  s.timer = setTimeout(() => {
    ahead.delete(s)
    s.fn()
  }, s.left)
}
function at(ms: number, fn: () => void) {
  const s: Step = { left: ms, due: 0, fn }
  ahead.add(s)
  if (onScreen.value) arm(s)
}
// Out of view the cycle stands still; back in view it goes on from there
watch(onScreen, on => ahead.forEach((s) => {
  if (on) return arm(s)
  clearTimeout(s.timer)
  s.left = Math.max(0, s.due - performance.now())
}))

function cycle() {
  at(CHARGE, () => { pillCharged.value = true })
  at(SWEEP, () => {
    pillCharged.value = false
    sweep.value++
  })
  at(HUB_ON, () => { hubCharged.value = true })
  at(HUB_OFF, () => { hubCharged.value = false })
  at(NEXT, () => {
    tick.value++
    wrapping.value = true
    at(STEP, () => {
      wrapping.value = false
      cycle()
    })
  })
}

onMounted(() => {
  if (!root.value) return
  resize = new ResizeObserver(([entry]) => {
    if (entry) scale.value = entry.contentRect.width / W
  })
  resize.observe(root.value)
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) still.value = true
  else at(START, cycle)
})
onBeforeUnmount(() => {
  resize?.disconnect()
  ahead.forEach(s => clearTimeout(s.timer))
})
</script>

<template>
  <div
    ref="root"
    class="ui-if"
    :class="{ 'ui-if-still': still }"
    role="img"
    :aria-label="label"
  >
    <div class="ui-if-stage" aria-hidden="true" :style="{ transform: `scale(${scale})`, visibility: scale ? undefined : 'hidden' }">
      <div class="ui-if-artboard">
        <div class="ui-if-blobs">
          <div v-for="(b, i) in blobs" :key="i" class="ui-if-blob" :class="{ 'ui-if-blob--light': b.light }" :style="b.style" />
        </div>

        <svg class="ui-if-orbit" viewBox="0 0 4052 4154" preserveAspectRatio="none" fill="none">
          <defs>
            <radialGradient :id="orbitId" cx="0" cy="2077" r="1733" gradientUnits="userSpaceOnUse">
              <stop v-for="[o, a] in [[0, 0.6], [0.2, 0.576], [0.4, 0.504], [0.6, 0.384], [0.8, 0.216], [0.9, 0.114], [1, 0]]" :key="o" class="ui-if-orbit-stop" :offset="o" :stop-opacity="a" />
            </radialGradient>
          </defs>
          <g :stroke="`url(#${orbitId})`" stroke-width="12" stroke-dasharray="40 40" stroke-dashoffset="20">
            <path d="M6 2077A2020 2071 0 0 1 2026 6" />
            <path d="M6 2077A2020 2071 0 0 0 2026 4148" />
          </g>
        </svg>

        <div class="ui-if-glow ui-if-glow--out" :class="{ 'ui-if-on': pillCharged }" />
        <div class="ui-if-glow ui-if-glow--in" :class="{ 'ui-if-on': hubCharged }" />
        <div :key="sweep" class="ui-if-link" :class="{ 'ui-if-sweeping': sweep > 0 }">
          <span class="ui-if-beam ui-if-beam--glow" />
          <span class="ui-if-beam ui-if-beam--core" />
        </div>

        <div class="ui-if-card ui-if-card--light ui-if-hub" :class="{ 'ui-if-charged': hubCharged }">
          <span class="ui-if-bg ui-if-bg--charge ui-if-bg--charge-in" />
          <span class="ui-if-label ui-if-label--right">
            <span class="ui-if-title">{{ hub.title }}</span>
            <span class="ui-if-sub">{{ hub.sub }}</span>
          </span>
          <span class="ui-if-badge">
            <span class="ui-if-ring ui-if-ring--light" />
            <span class="ui-if-icon ui-if-hub-icon"><UIcon :name="hub.icon" /></span>
          </span>
        </div>

        <div class="ui-if-pills" :class="{ 'ui-if-charged': pillCharged }">
          <div
            v-for="p in pills"
            :key="p.key"
            class="ui-if-card ui-if-pill"
            :data-phase="p.phase"
            :data-fill="p.item?.mono ? 'black' : 'color'"
          >
            <span class="ui-if-bg ui-if-bg--ghost" />
            <span class="ui-if-bg ui-if-bg--light" />
            <span class="ui-if-bg ui-if-bg--charge ui-if-bg--charge-out" />
            <span class="ui-if-badge">
              <span class="ui-if-ring ui-if-ring--ghost" />
              <span class="ui-if-ring ui-if-ring--light" />
              <span class="ui-if-icon"><UIcon v-if="p.item" :name="p.item.icon" /></span>
            </span>
            <span class="ui-if-labels">
              <span v-for="look in ['off', 'on']" :key="look" class="ui-if-label" :data-look="look">
                <span class="ui-if-title">{{ p.item?.title ?? 'API Integration' }}</span>
                <span class="ui-if-sub">{{ p.item?.name }}</span>
              </span>
            </span>
          </div>
        </div>
      </div>
      <div class="ui-if-fade" />
    </div>
  </div>
</template>

<style>
.ui-if {
  --ui-if-step: 0.9s;
  --ui-if-sweep: 1.1s;
  --ui-if-step-ease: cubic-bezier(0.65, 0.02, 0.25, 1);
  --ui-if-sweep-ease: cubic-bezier(0.55, 0.06, 0.25, 1);
  --if-orbit: #fff;
  --if-ring-dark: rgb(0 0 0 / 0.15);
  --if-ring-rim: rgb(255 255 255 / 1);
  --if-ring-a: rgb(255 255 255 / 0.4);
  --if-ring-b: rgb(255 255 255 / 0.8);
  --if-card: linear-gradient(rgb(255 255 255 / 0.8), rgb(255 255 255 / 0.4));
  --if-card-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.1), 0 16px 36px rgb(0 0 0 / 0.06);
  --if-ghost: linear-gradient(rgb(255 255 255 / 0.16), rgb(255 255 255 / 0.08));
  --if-ghost-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.1);
  --if-charge: rgb(255 255 255 / 0.4);
  --if-on-title: rgb(0 0 0 / 0.8);
  --if-on-sub: rgb(0 0 0 / 0.4);
  --if-mono: brightness(0) invert(0);
  position: relative;
  width: 100%;
  aspect-ratio: 2400 / 1490;
  overflow: hidden;
  background: var(--ui-if-bg, var(--ui-bg));
  font-family: inherit;
  -webkit-font-smoothing: antialiased;
}
:where(.dark) .ui-if {
  --if-orbit: rgb(255 217 204);
  --if-ring-dark: rgb(0 0 0 / 0.35);
  --if-ring-rim: rgb(255 255 255 / 0.16);
  --if-ring-a: rgb(255 255 255 / 0.06);
  --if-ring-b: rgb(255 255 255 / 0.14);
  --if-card: linear-gradient(rgb(38 38 41 / 0.86), rgb(38 38 41 / 0.62));
  --if-card-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.08), 0 16px 36px rgb(0 0 0 / 0.28);
  --if-ghost: linear-gradient(rgb(255 255 255 / 0.1), rgb(255 255 255 / 0.04));
  --if-ghost-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.08);
  --if-charge: rgb(255 255 255 / 0.14);
  --if-on-title: rgb(255 255 255 / 0.92);
  --if-on-sub: rgb(255 255 255 / 0.5);
  --if-mono: brightness(0) invert(1);
}

.ui-if-stage {
  position: absolute;
  left: 0;
  top: 0;
  width: 2400px;
  height: 1490px;
  overflow: hidden;
  transform-origin: 0 0;
}
.ui-if-artboard {
  position: absolute;
  left: 0;
  top: -55px;
  width: 1800px;
  height: 1200px;
  transform: scale(1.33333);
  transform-origin: 0 0;
}

.ui-if-blobs { position: absolute; left: -886.536px; top: -811.238px; width: 3316.08px; height: 2907.21px; }
.ui-if-blob {
  position: absolute;
  transform: rotate(var(--rot));
  animation: ui-if-drift 16s var(--delay) infinite linear, ui-if-breathe var(--fdur) var(--fdelay) infinite ease-in-out;
}
:where(.dark) .ui-if-blobs { opacity: 0.8; }
:where(.dark) .ui-if-blob--light { display: none; }

.ui-if-orbit {
  position: absolute;
  left: 1100.25px;
  top: -178.5px;
  width: 1519.5px;
  height: 1557.75px;
  display: block;
  overflow: visible;
  pointer-events: none;
}
.ui-if-orbit-stop { stop-color: var(--if-orbit); }

.ui-if-fade {
  position: absolute;
  left: 0;
  bottom: -12px;
  width: 2400px;
  height: 612px;
  background: linear-gradient(transparent, var(--ui-if-fade, var(--ui-bg)) 94%);
  pointer-events: none;
}

/* Glow behind the charging pill and the hub */
.ui-if-glow {
  position: absolute;
  top: 520.68px;
  height: 158.639px;
  border-radius: 3600px;
  filter: blur(21.94px);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.55s ease-out;
}
.ui-if-glow.ui-if-on { opacity: 1; transition: opacity 0.5s ease-in; }
.ui-if-glow--out { left: 1020px; width: 492.639px; background: linear-gradient(90deg, #fff, transparent); }
.ui-if-glow--in { left: 137px; width: 642.639px; background: linear-gradient(270deg, #fff, transparent); }
:where(.dark) .ui-if-glow { filter: blur(21.94px) opacity(0.45); }

/* Beam from the centre pill to the hub */
.ui-if-link { position: absolute; left: 779.639px; top: 597px; width: 240.361px; height: 3px; clip-path: inset(-80px 0); }
.ui-if-beam {
  position: absolute;
  left: 0;
  width: 150px;
  opacity: 0;
  transform: translateX(240px);
  background: linear-gradient(90deg, rgb(255 255 255 / 0), #fff 40%, #fff 55%, rgb(255 255 255 / 0.08));
}
.ui-if-beam--core { top: 0; height: 3px; }
.ui-if-beam--glow { top: -2px; height: 5px; filter: blur(3px); }
.ui-if-sweeping .ui-if-beam--core { animation: ui-if-sweep var(--ui-if-sweep) var(--ui-if-sweep-ease) both; }
.ui-if-sweeping .ui-if-beam--glow { animation: ui-if-sweep-glow var(--ui-if-sweep) var(--ui-if-sweep-ease) both; }

.ui-if-card {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 20px;
  border-radius: 3600px;
  backdrop-filter: blur(26.55px);
}
.ui-if-card--light { background: var(--if-card); box-shadow: var(--if-card-shadow); }
.ui-if-hub { left: 137px; top: 520.68px; padding: 20px 20px 20px 60px; }
.ui-if-bg {
  position: absolute;
  inset: 0;
  z-index: 0;
  border-radius: inherit;
  transition: opacity var(--ui-if-step) var(--ui-if-step-ease);
}
.ui-if-bg--charge { opacity: 0; transition: opacity 0.55s ease-out; }
.ui-if-bg--charge-out { background: linear-gradient(90deg, var(--if-charge), transparent); }
.ui-if-bg--charge-in { background: linear-gradient(270deg, var(--if-charge), transparent); }
.ui-if-pills.ui-if-charged .ui-if-pill[data-phase="3"] .ui-if-bg--charge,
.ui-if-hub.ui-if-charged .ui-if-bg--charge { opacity: 1; transition: opacity 0.5s ease-in; }

/* Round logo badge with a soft inner rim */
.ui-if-badge { position: relative; z-index: 1; flex: none; width: 118.639px; height: 118.639px; }
.ui-if-ring {
  position: absolute;
  inset: 0;
  border-radius: 9999px;
  background: radial-gradient(circle 113.818px at 59.32px 4.82px, var(--if-ring-a), var(--if-ring-b));
  box-shadow: inset 0 4px 2px var(--if-ring-dark), inset 0 -2px 4px var(--if-ring-rim);
}
.ui-if-ring--ghost {
  background: radial-gradient(circle 113.818px at 59.32px 4.82px, rgb(255 255 255 / 0.08), rgb(255 255 255 / 0.16));
  box-shadow: inset 0 4px 2px rgb(0 0 0 / 0.05), inset 0 -2px 4px rgb(255 255 255 / 0.3);
}
.ui-if-icon {
  position: absolute;
  left: 27.32px;
  top: 27.32px;
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
}
.ui-if-icon > * { width: 58px; height: 58px; }
.ui-if-hub-icon { color: #000; }
:where(.dark) .ui-if-hub-icon { color: rgb(255 255 255 / 0.92); }

.ui-if-label {
  position: relative;
  z-index: 1;
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  width: 254px;
  white-space: nowrap;
}
.ui-if-label--right { align-items: flex-end; justify-content: center; width: 424px; text-align: right; }
.ui-if-label > * { max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.ui-if-title { display: block; font-size: 37px; line-height: 40px; letter-spacing: -0.02em; font-weight: 400; }
.ui-if-sub { display: block; font-size: 33.5px; line-height: 36px; letter-spacing: -0.02em; font-weight: 380; }
.ui-if-hub .ui-if-title { color: var(--if-on-title); }
.ui-if-hub .ui-if-sub { color: var(--if-on-sub); }

/* Pills on the arc; slot 3 is the centre */
.ui-if-pill {
  left: 1020px;
  top: 520.68px;
  padding: 20px 80px 20px 20px;
  will-change: transform;
  transition: transform var(--ui-if-step) var(--ui-if-step-ease), opacity var(--ui-if-step) var(--ui-if-step-ease);
}
.ui-if-pill[data-phase="0"] { transform: translate(480px, -845.68px); opacity: 0; transition: none; }
.ui-if-pill[data-phase="1"] { transform: translate(240px, -562.68px); }
.ui-if-pill[data-phase="2"] { transform: translate(80px, -279.68px); }
.ui-if-pill[data-phase="3"] { transform: none; }
.ui-if-pill[data-phase="4"] { transform: translate(80px, 279.32px); }
.ui-if-pill[data-phase="5"] { transform: translate(240px, 558.32px); }
.ui-if-pill[data-phase="6"] { transform: translate(480px, 838.32px); opacity: 0; }
.ui-if-bg--ghost { background: var(--if-ghost); box-shadow: var(--if-ghost-shadow); }
.ui-if-bg--light { opacity: 0; background: var(--if-card); box-shadow: var(--if-card-shadow); }
.ui-if-pill[data-phase="3"] .ui-if-bg--ghost { opacity: 0; }
.ui-if-pill[data-phase="3"] .ui-if-bg--light { opacity: 1; }
.ui-if-pill .ui-if-ring { transition: opacity var(--ui-if-step) var(--ui-if-step-ease); }
.ui-if-pill .ui-if-ring--light { opacity: 0; }
.ui-if-pill[data-phase="3"] .ui-if-ring--ghost { opacity: 0; }
.ui-if-pill[data-phase="3"] .ui-if-ring--light { opacity: 1; }
/* Both colours lie on top of each other and add up, so the change is a crossfade that needs no repaint */
.ui-if-labels { position: relative; z-index: 1; display: grid; flex: none; isolation: isolate; }
.ui-if-labels > * { grid-area: 1 / 1; transition: opacity var(--ui-if-step) var(--ui-if-step-ease); }
.ui-if-labels > [data-look="on"] { opacity: 0; mix-blend-mode: plus-lighter; }
.ui-if-pill[data-phase="3"] [data-look="on"] { opacity: 1; }
.ui-if-pill[data-phase="3"] [data-look="off"] { opacity: 0; }
.ui-if-pill .ui-if-title { color: rgb(255 255 255 / 0.8); }
.ui-if-pill .ui-if-sub { color: rgb(255 255 255 / 0.4); }
.ui-if-pill [data-look="on"] .ui-if-title { color: var(--if-on-title); }
.ui-if-pill [data-look="on"] .ui-if-sub { color: var(--if-on-sub); }
.ui-if-pill .ui-if-icon { filter: brightness(0) invert(1); transition: filter var(--ui-if-step) var(--ui-if-step-ease); }
.ui-if-pill[data-phase="3"] .ui-if-icon { filter: brightness(1) invert(0); }
.ui-if-pill[data-phase="3"][data-fill="black"] .ui-if-icon { filter: var(--if-mono); }

/* Reduced motion: the centre state, beam drawn in */
.ui-if-still .ui-if-blob { animation: none; }
.ui-if-still .ui-if-beam { opacity: 1; transform: translateX(45px); }

@keyframes ui-if-drift {
  0%, 100% { transform: rotate(var(--rot)) translate(0, 0); }
  25% { transform: rotate(calc(var(--rot) + var(--r1))) translate(var(--dx), var(--dy)); }
  50% { transform: rotate(var(--rot)) translate(calc(var(--dx) - var(--dy)), calc(var(--dy) + var(--dx))); }
  75% { transform: rotate(calc(var(--rot) - var(--r1))) translate(calc(var(--dy) * -1), var(--dx)); }
}
@keyframes ui-if-breathe {
  0%, 100% { opacity: var(--o-lo); }
  50% { opacity: var(--o-hi); }
}
@keyframes ui-if-sweep {
  0% { transform: translateX(241px); opacity: 0; }
  18%, 72% { opacity: 1; }
  100% { transform: translateX(-155px); opacity: 0; }
}
@keyframes ui-if-sweep-glow {
  0% { transform: translateX(241px); opacity: 0; filter: blur(3px); }
  18%, 72% { opacity: 0.9; filter: blur(7.1px); }
  100% { transform: translateX(-155px); opacity: 0; filter: blur(3px); }
}

@media (prefers-reduced-motion: reduce) {
  .ui-if-pill, .ui-if-bg, .ui-if-ring, .ui-if-icon, .ui-if-labels > * { transition: none; }
  .ui-if-blob { animation: none; }
}
</style>

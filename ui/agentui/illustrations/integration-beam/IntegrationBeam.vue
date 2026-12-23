<script lang="ts">
export interface BeamTool {
  /** Shown in the tooltip and read to screen readers, e.g. "Slack" */
  name: string
  /** Iconify name of the logo, drawn into a 28 × 28 box */
  icon: string
  /** Extra classes on the logo, e.g. a size or brand colour */
  class?: string
}

export interface BeamCenter {
  /** Your product's name, used in the accessible description */
  name: string
  /** Iconify name of your mark, drawn white into a 36 × 36 box; a neutral flower when left out */
  icon?: string
}

const DEFAULT_CENTER: BeamCenter = { name: 'Acme' }
const DEFAULT_LEFT: BeamTool[] = [
  { name: 'Slack', icon: 'i-logos-slack-icon', class: 'size-[23.3px]' },
  { name: 'Notion', icon: 'i-simple-icons-notion' },
  { name: 'Gmail', icon: 'i-logos-google-gmail', class: 'w-[23.3px] h-[18.2px]' },
]
const DEFAULT_RIGHT: BeamTool[] = [
  { name: 'HubSpot', icon: 'i-simple-icons-hubspot', class: 'text-[#FF7A59]' },
  { name: 'Linear', icon: 'i-simple-icons-linear', class: 'text-[#5E6AD2]' },
  { name: 'Google Drive', icon: 'i-logos-google-drive', class: 'w-[25.7px] h-[23.9px]' },
]

/* Choreography, in ms */
const TRAVEL = 1500 // one pulse, end to end
const STAGGER = 280 // between the pulses of one wave
const REST = 1500 // quiet time between two sync cycles
const MORPH = 460 // tiles and curves gliding to a new layout
const FLASH = 1400 // tooltip shown after a tap
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
/** The same curve as EASE (easeOutQuint), so curves and tiles move together */
const easeOut = (t: number) => 1 - (1 - t) ** 5
/** Pulses glide in and out softly instead of shooting off */
const easeInOut = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2

interface Point { x: number, y: number }
/** A cubic curve as 8 numbers: start, two control points, end, so any two can be blended */
type Curve = number[]

const PETAL = 'M24 24C17.6 19.6 16.4 9.4 24 3.5C31.6 9.4 30.4 19.6 24 24Z'
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface IntegrationBeamProps {
  /** Tools that send data in (left, or above on narrow widths); three look best */
  left?: BeamTool[]
  /** Tools that receive data (right, or below on narrow widths); three look best */
  right?: BeamTool[]
  /** The product in the middle */
  center?: BeamCenter
  /** Accessible description of the scene */
  label?: string
}

const props = withDefaults(defineProps<IntegrationBeamProps>(), {
  left: () => DEFAULT_LEFT,
  right: () => DEFAULT_RIGHT,
  center: () => DEFAULT_CENTER,
  label: undefined,
})

defineSlots<{
  logo?: (props: { tool: BeamTool, index: number, off: boolean }) => unknown
  center?: (props: { center: BeamCenter }) => unknown
}>()

// No tools on either side: the defaults rather than a lone centre tile
const sides = computed(() => (!props.left.length && !props.right.length ? { left: DEFAULT_LEFT, right: DEFAULT_RIGHT } : { left: props.left, right: props.right }))
const tools = computed(() => [...sides.value.left, ...sides.value.right])
const n = computed(() => tools.value.length)
const nLeft = computed(() => sides.value.left.length)

const uid = `ui-ibm${useId().replace(/[^\w-]/g, '')}`
const off = ref<ReadonlySet<number>>(new Set())
const focus = ref<number | null>(null)
const flash = ref<number | null>(null)
const syncing = ref(false)
const announce = ref('')

const rootRef = ref<HTMLDivElement>()
const sceneRef = ref<HTMLDivElement>()
const svgRef = ref<SVGSVGElement>()
// The hub sits inside the groups loop, where string refs would turn into arrays
const hubEls: { center?: HTMLDivElement, ring?: HTMLSpanElement, chip?: HTMLSpanElement, chipInner?: HTMLSpanElement } = {}
const toolEls: (HTMLButtonElement | null)[] = []
const ringEls: (HTMLSpanElement | null)[] = []
const lineEls: (SVGPathElement | null)[] = []
const pulseEls: (SVGGElement | null)[] = []
const gradEls: (SVGLinearGradientElement | null)[] = []
let flashTimer: ReturnType<typeof setTimeout> | undefined

const connected = computed(() => n.value - off.value.size)
const status = computed(() => (connected.value === 0 ? 'All paused' : syncing.value ? 'Syncing…' : `${connected.value} connected`))
const ariaLabel = computed(() => props.label ?? `${props.center.name} connected to ${tools.value.map(t => t.name).join(', ')}`)

/* Beams: measure, morph, pulses */
let stop: (() => void) | undefined

function start() {
  const root = rootRef.value
  const scene = sceneRef.value
  const svg = svgRef.value
  const hub = hubEls.center
  if (!root || !scene || !svg || !hub) return
  const count = n.value
  const lefts = nLeft.value
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  let shown: Curve[] = []
  let from: Curve[] = []
  let to: Curve[] = []
  let morphStart = 0
  let lastPos: Point[] | null = null
  let lastStack: boolean | null = null
  const lengths: number[] = []

  // Tiles are positioned, the scene and groups are not, so offsets are relative to the root and ignore transforms
  const centerOf = (el: HTMLElement): Point => ({ x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + el.offsetHeight / 2 })

  // Horizontal tangents side by side, vertical ones when stacked: the S-curve leaves and enters each tile straight
  const curve = (a: Point, b: Point, stack: boolean): Curve => {
    if (stack) {
      const my = (a.y + b.y) / 2
      return [a.x, a.y, a.x, my, b.x, my, b.x, b.y]
    }
    const mx = (a.x + b.x) / 2
    return [a.x, a.y, mx, a.y, mx, b.y, b.x, b.y]
  }

  const draw = (curves: Curve[]) => {
    shown = curves
    curves.forEach((c, i) => {
      const d = `M${c[0]} ${c[1]}C${c[2]} ${c[3]} ${c[4]} ${c[5]} ${c[6]} ${c[7]}`
      const line = lineEls[i]
      if (!line) return
      line.setAttribute('d', d)
      pulseEls[i]?.querySelectorAll('path').forEach(p => p.setAttribute('d', d))
      lengths[i] = line.getTotalLength()
    })
  }

  const measure = () => {
    svg.setAttribute('viewBox', `0 0 ${root.clientWidth} ${root.clientHeight}`)
    const stack = getComputedStyle(scene).getPropertyValue('--ui-ibm-stack').trim() === '1'
    const els = [...toolEls.slice(0, count), hub]
    if (els.some(el => !el)) return
    const pos = els.map(el => centerOf(el!))
    const c = pos[count]!
    // Left tools send into the centre, the centre sends out to the right: paths run in the pulse's direction
    const target = pos.slice(0, count).map((p, i) => (i < lefts ? curve(p, c, stack) : curve(c, p, stack)))

    if (lastPos && lastStack !== null && stack !== lastStack && !reduce) {
      // The layout flipped: tiles glide from their old spots (FLIP), the curves blend along with them
      els.forEach((el, i) => {
        const dx = lastPos![i]!.x - pos[i]!.x
        const dy = lastPos![i]!.y - pos[i]!.y
        if (dx || dy) el!.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: MORPH, easing: EASE })
      })
      from = shown.length === count ? shown : target
      to = target
      morphStart = performance.now()
      kick()
    }
    else if (morphStart) {
      // Resizing while a morph runs: keep gliding, just towards the new spots
      to = target
    }
    else {
      draw(target)
    }
    lastPos = pos
    lastStack = stack
  }

  /* Pulses: one per beam at a time, started from a schedule that's rebuilt every sync cycle */
  const pulseStart: (number | null)[] = Array.from({ length: count }, () => null)
  let queue: { beam: number, at: number }[] = []
  let nextCycle = 0
  let syncFrom = 0
  let syncTo = 0
  let wasSyncing = false
  let visible = false
  let raf = 0

  const hide = (i: number) => {
    pulseStart[i] = null
    const g = pulseEls[i]
    if (g) g.style.opacity = '0'
  }

  const ring = (el: HTMLElement | null | undefined) =>
    el?.animate(
      [
        { opacity: 0, transform: 'scale(0.96)' },
        { opacity: 1, transform: 'scale(1)', offset: 0.3 },
        { opacity: 0, transform: 'scale(1.14)' },
      ],
      { duration: 760, easing: 'ease-out' },
    )

  const planCycle = (now: number) => {
    const ins = Array.from({ length: lefts }, (_, i) => i).filter(i => !off.value.has(i))
    const outs = Array.from({ length: count - lefts }, (_, i) => lefts + i).filter(i => !off.value.has(i))
    if (!ins.length && !outs.length) {
      nextCycle = now + REST
      return
    }
    const t0 = now
    // The outgoing wave leaves as the first incoming pulse lands
    const tOut = ins.length ? t0 + TRAVEL : t0
    queue = [...ins.map((beam, k) => ({ beam, at: t0 + k * STAGGER })), ...outs.map((beam, k) => ({ beam, at: tOut + k * STAGGER }))]
    const end = Math.max(...queue.map(q => q.at)) + TRAVEL
    syncFrom = ins.length ? tOut : t0
    syncTo = end
    nextCycle = end + REST
  }

  const paint = (i: number, t: number) => {
    const line = lineEls[i]
    const g = pulseEls[i]
    const grad = gradEls[i]
    if (!line || !g || !grad) return
    const L = lengths[i] || 0
    const seg = Math.min(84, L * 0.42)
    const head = easeInOut(t) * (L + seg)
    // One dash, `seg` long, ending at the head
    g.querySelectorAll('path').forEach((p) => {
      p.style.strokeDasharray = `${seg} ${L + seg}`
      p.style.strokeDashoffset = `${seg - head}`
    })
    // The gradient runs from tail (clear) to head (bright) along the dash
    const a = line.getPointAtLength(Math.max(0, Math.min(L, head - seg)))
    const b = line.getPointAtLength(Math.max(0, Math.min(L, head)))
    grad.setAttribute('x1', `${a.x}`)
    grad.setAttribute('y1', `${a.y}`)
    grad.setAttribute('x2', `${b.x + (b.x === a.x && b.y === a.y ? 0.01 : 0)}`)
    grad.setAttribute('y2', `${b.y}`)
    g.style.opacity = '1'
  }

  const frame = (now: number) => {
    raf = 0
    if (morphStart) {
      const t = Math.min(1, (now - morphStart) / MORPH)
      const e = easeOut(t)
      draw(to.map((c, i) => c.map((v, k) => (from[i]?.[k] ?? v) + (v - (from[i]?.[k] ?? v)) * e)))
      if (t >= 1) morphStart = 0
    }
    if (visible && !reduce) {
      if (now >= nextCycle) planCycle(now)
      queue = queue.filter((q) => {
        if (q.at > now) return true
        if (!off.value.has(q.beam) && pulseStart[q.beam] === null) pulseStart[q.beam] = q.at
        return false
      })
      for (let i = 0; i < count; i++) {
        const begin = pulseStart[i]
        if (begin == null) continue
        // Paused mid-flight: the pulse fades out where it is
        if (off.value.has(i)) {
          hide(i)
          continue
        }
        const t = (now - begin) / TRAVEL
        if (t >= 1) {
          hide(i)
          ring(i < lefts ? hubEls.ring : ringEls[i])
          continue
        }
        paint(i, t)
      }
      const isSyncing = now >= syncFrom && now < syncTo
      if (isSyncing !== wasSyncing) {
        wasSyncing = isSyncing
        syncing.value = isSyncing
      }
    }
    if (morphStart || (visible && !reduce)) raf = requestAnimationFrame(frame)
  }
  function kick() {
    if (!raf) raf = requestAnimationFrame(frame)
  }

  measure()
  const ro = new ResizeObserver(measure)
  ro.observe(root)

  // Runs only while the scene is on screen
  const io = typeof IntersectionObserver === 'undefined'
    ? null
    : new IntersectionObserver(([e]) => {
        visible = !!e?.isIntersecting
        if (visible) {
          nextCycle = performance.now() + 400
          kick()
        }
        else {
          queue = []
          for (let i = 0; i < count; i++) hide(i)
          syncTo = 0
          if (wasSyncing) syncing.value = wasSyncing = false
        }
      })
  io?.observe(root)

  stop = () => {
    ro.disconnect()
    io?.disconnect()
    cancelAnimationFrame(raf)
  }
}

onMounted(start)
watch([n, nLeft], () => {
  stop?.()
  requestAnimationFrame(start)
}, { flush: 'post' })

/* The status chip glides to the width of its new text */
watch(status, () => {
  const chip = hubEls.chip
  const inner = hubEls.chipInner
  if (chip && inner) chip.style.width = `${inner.offsetWidth}px`
}, { flush: 'post' })
onMounted(() => {
  if (hubEls.chip && hubEls.chipInner) hubEls.chip.style.width = `${hubEls.chipInner.offsetWidth}px`
})

onBeforeUnmount(() => {
  stop?.()
  clearTimeout(flashTimer)
})

function toggle(i: number) {
  const pausing = !off.value.has(i)
  const next = new Set(off.value)
  if (pausing) next.add(i)
  else next.delete(i)
  off.value = next
  announce.value = `${tools.value[i]!.name} ${pausing ? 'paused' : 'connected'}. ${n.value - next.size} of ${n.value} connected.`
  // On touch there's no hover: show the tooltip for a moment so the tap says what it did
  flash.value = i
  clearTimeout(flashTimer)
  flashTimer = setTimeout(() => (flash.value = null), FLASH)
}

function onEnter(i: number, e: PointerEvent) {
  if (e.pointerType === 'mouse') focus.value = i
}
function onFocus(i: number, e: FocusEvent) {
  if ((e.currentTarget as HTMLElement).matches(':focus-visible')) focus.value = i
}

const groups = computed(() => [
  { key: 'in', items: sides.value.left.map((tool, k) => ({ tool, index: k })) },
  { key: 'out', items: sides.value.right.map((tool, k) => ({ tool, index: nLeft.value + k })) },
])
</script>

<template>
  <div
    ref="rootRef"
    class="ui-ibm"
    role="group"
    :aria-label="ariaLabel"
    :data-focus="focus !== null || undefined"
  >
    <svg ref="svgRef" class="ui-ibm__beams" aria-hidden="true">
      <defs>
        <!-- User-space region: a straight, flat beam has a zero-height box and would lose its glow otherwise -->
        <filter :id="`${uid}-blur`" filterUnits="userSpaceOnUse" x="-100" y="-100" width="10000" height="10000">
          <feGaussianBlur stdDeviation="3" />
        </filter>
        <linearGradient
          v-for="(_, i) in tools"
          :id="`${uid}-g${i}`"
          :key="i"
          :ref="el => { gradEls[i] = el as SVGLinearGradientElement | null }"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" class="ui-ibm__stop-tail" />
          <stop offset="0.6" class="ui-ibm__stop-mid" />
          <stop offset="1" class="ui-ibm__stop-head" />
        </linearGradient>
      </defs>
      <path
        v-for="(_, i) in tools"
        :key="i"
        :ref="el => { lineEls[i] = el as SVGPathElement | null }"
        class="ui-ibm__line"
        :data-off="off.has(i) || undefined"
        :data-focus="focus === i || undefined"
      />
      <g
        v-for="(_, i) in tools"
        :key="i"
        :ref="el => { pulseEls[i] = el as SVGGElement | null }"
        class="ui-ibm__pulse"
        :data-focus="focus === i || undefined"
      >
        <path class="ui-ibm__glow" :stroke="`url(#${uid}-g${i})`" :filter="`url(#${uid}-blur)`" />
        <path class="ui-ibm__core" :stroke="`url(#${uid}-g${i})`" />
      </g>
    </svg>

    <div ref="sceneRef" class="ui-ibm__scene">
      <template v-for="group in groups" :key="group.key">
        <div :class="['ui-ibm__group', `ui-ibm__group--${group.key}`]">
          <button
            v-for="{ tool, index: i } in group.items"
            :key="i"
            :ref="el => { toolEls[i] = el as HTMLButtonElement | null }"
            type="button"
            class="ui-ibm__tool"
            :aria-pressed="!off.has(i)"
            :aria-label="`${tool.name}, ${off.has(i) ? 'paused' : 'connected'}`"
            :data-off="off.has(i) || undefined"
            :data-tip="focus === i || flash === i || undefined"
            @click="toggle(i)"
            @pointerenter="onEnter(i, $event)"
            @pointerleave="focus = null"
            @focus="onFocus(i, $event)"
            @blur="focus = null"
          >
            <span :ref="el => { ringEls[i] = el as HTMLSpanElement | null }" class="ui-ibm__ring" />
            <span class="ui-ibm__logo" aria-hidden="true">
              <slot name="logo" :tool="tool" :index="i" :off="off.has(i)">
                <UIcon :name="tool.icon" :class="['size-7', tool.class]" />
              </slot>
            </span>
            <span class="ui-ibm__tip" aria-hidden="true">
              {{ tool.name }}<span v-if="off.has(i)" class="ui-ibm__tip-state"> · Paused</span>
            </span>
          </button>
        </div>

        <div v-if="group.key === 'in'" :ref="el => { hubEls.center = el as HTMLDivElement }" class="ui-ibm__center" :data-syncing="(syncing && connected > 0) || undefined">
          <span :ref="el => { hubEls.ring = el as HTMLSpanElement }" class="ui-ibm__ring ui-ibm__ring--center" />
          <span class="ui-ibm__mark" aria-hidden="true">
            <slot name="center" :center="center">
              <UIcon v-if="center.icon" :name="center.icon" class="size-9" />
              <svg v-else viewBox="0 0 48 48" aria-hidden="true">
                <g opacity="0.36">
                  <path v-for="r in [45, 135, 225, 315]" :key="r" :d="PETAL" :transform="`rotate(${r} 24 24)`" />
                </g>
                <path v-for="r in [0, 90, 180, 270]" :key="r" :d="PETAL" :transform="`rotate(${r} 24 24)`" />
              </svg>
            </slot>
          </span>
          <span :ref="el => { hubEls.chip = el as HTMLSpanElement }" class="ui-ibm__chip">
            <span :ref="el => { hubEls.chipInner = el as HTMLSpanElement }" class="ui-ibm__chip-inner">
              <span class="ui-ibm__dot" :data-idle="connected === 0 || undefined" />
              <span :key="status" class="ui-ibm__status">{{ status }}</span>
            </span>
          </span>
        </div>
      </template>
    </div>

    <span class="ui-ibm__sr" aria-live="polite">{{ announce }}</span>
  </div>
</template>

<style>
.ui-ibm {
  --ui-ibm-ink: #171717;
  --ui-ibm-text: #404040;
  --ui-ibm-muted: #8f8f8f;
  --ui-ibm-faint: #b5b5b5;
  --ui-ibm-line: #e2e2e2;
  --ui-ibm-line-hi: #a9c0ff;
  --ui-ibm-card: #ffffff;
  --ui-ibm-tray: #f0f0f0;
  --ui-ibm-accent: #2f6bff;
  /* Pulse: clear tail, accent body, a pale tip that reads as light */
  --ui-ibm-pulse: #2f6bff;
  --ui-ibm-tip-color: #b9cdff;
  --ui-ibm-ring: rgba(47, 107, 255, 0.2);
  --ui-ibm-glow: rgba(47, 107, 255, 0.26);
  --ui-ibm-hub: #171717;
  --ui-ibm-hub-mark: #ffffff;
  --ui-ibm-hub-edge: rgba(0, 0, 0, 0.9);
  --ui-ibm-tooltip: #171717;
  --ui-ibm-tooltip-text: #ffffff;
  --ui-ibm-shadow: 0 0 0 1px rgba(0, 0, 0, 0.07), 0 1px 2px rgba(0, 0, 0, 0.04), 0 8px 18px -10px rgba(0, 0, 0, 0.18);
  --ui-ibm-focus: rgba(23, 23, 23, 0.22);
  --ui-ibm-ease: cubic-bezier(0.22, 1, 0.36, 1);
  position: relative;
  width: 100%;
  container-type: inline-size;
  font-size: 13px;
  color: var(--ui-ibm-text);
  -webkit-tap-highlight-color: transparent;
}
.ui-ibm *, .ui-ibm *::before, .ui-ibm *::after { box-sizing: border-box; }

/* Absolute, so it paints below the (positioned) tiles */
.ui-ibm__beams {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}
.ui-ibm__line {
  fill: none;
  stroke: var(--ui-ibm-line);
  stroke-width: 1.5;
  stroke-linecap: round;
  transition: stroke 300ms var(--ui-ibm-ease), opacity 300ms var(--ui-ibm-ease);
}
.ui-ibm__line[data-off] { stroke: var(--ui-ibm-faint); stroke-dasharray: 2 5; opacity: 0.75; }
.ui-ibm[data-focus] .ui-ibm__line:not([data-focus]) { opacity: 0.35; }
.ui-ibm__line[data-focus]:not([data-off]) { stroke: var(--ui-ibm-line-hi); }

.ui-ibm__pulse { opacity: 0; transition: opacity 240ms ease; }
.ui-ibm__pulse path { fill: none; stroke-linecap: round; transition: opacity 300ms var(--ui-ibm-ease); }
.ui-ibm__core { stroke-width: 2; }
.ui-ibm__glow { stroke-width: 6; opacity: 0.45; }
.ui-ibm[data-focus] .ui-ibm__pulse:not([data-focus]) path { opacity: 0.25; }
.ui-ibm__pulse[data-focus] .ui-ibm__glow { opacity: 0.7; }
.ui-ibm__stop-tail { stop-color: var(--ui-ibm-pulse); stop-opacity: 0; }
.ui-ibm__stop-mid { stop-color: var(--ui-ibm-pulse); stop-opacity: 0.9; }
.ui-ibm__stop-head { stop-color: var(--ui-ibm-tip-color); stop-opacity: 1; }

/* Layout: side by side, stacked on narrow widths */
.ui-ibm__scene {
  --ui-ibm-stack: 0;
  display: grid;
  grid-template-columns: auto minmax(40px, 1fr) auto minmax(40px, 1fr) auto;
  grid-template-areas: "in . hub . out";
  align-items: center;
  padding: 6px 0;
}
.ui-ibm__group { display: flex; flex-direction: column; gap: 26px; }
.ui-ibm__group--in { grid-area: in; }
.ui-ibm__group--out { grid-area: out; }

.ui-ibm__tool {
  position: relative;
  display: grid;
  place-items: center;
  width: 60px;
  height: 60px;
  padding: 0;
  border: 0;
  border-radius: 18px;
  background: var(--ui-ibm-card);
  box-shadow: var(--ui-ibm-shadow);
  color: var(--ui-ibm-ink);
  font: inherit;
  cursor: pointer;
  transition: background-color 300ms var(--ui-ibm-ease), box-shadow 300ms var(--ui-ibm-ease);
}
.ui-ibm__tool:focus-visible { outline: 2px solid var(--ui-ibm-focus); outline-offset: 3px; }
.ui-ibm__logo {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  transition: transform 300ms var(--ui-ibm-ease), filter 300ms var(--ui-ibm-ease), opacity 300ms var(--ui-ibm-ease);
}
:where(.ui-ibm__logo > svg:not(.iconify)) { width: 100%; height: 100%; }
@media (hover: hover) {
  .ui-ibm__tool:hover .ui-ibm__logo { transform: scale(1.08); }
}
.ui-ibm__tool[data-off] { background: var(--ui-ibm-tray); }
.ui-ibm__tool[data-off] .ui-ibm__logo { filter: grayscale(1); opacity: 0.4; }

/* Arrival glow, played with the Web Animations API */
.ui-ibm__ring {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: 0 0 0 3px var(--ui-ibm-ring), 0 0 22px 2px var(--ui-ibm-glow);
  opacity: 0;
  pointer-events: none;
}

/* Tooltip: points toward the centre, so it never leaves the scene */
.ui-ibm__tip {
  --ui-ibm-tip-from: translate(-4px, -50%);
  position: absolute;
  z-index: 3;
  top: 50%;
  left: calc(100% + 10px);
  padding: 5px 9px;
  border-radius: 8px;
  background: var(--ui-ibm-tooltip);
  color: var(--ui-ibm-tooltip-text);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  transform: var(--ui-ibm-tip-from);
  transition: opacity 180ms ease, transform 260ms var(--ui-ibm-ease);
}
.ui-ibm__group--out .ui-ibm__tip { --ui-ibm-tip-from: translate(4px, -50%); left: auto; right: calc(100% + 10px); }
.ui-ibm__tip-state { opacity: 0.6; font-weight: 400; }
.ui-ibm__tool[data-tip] .ui-ibm__tip { opacity: 1; transform: translate(0, -50%); }

.ui-ibm__center {
  grid-area: hub;
  position: relative;
  display: grid;
  place-items: center;
  width: 80px;
  height: 80px;
  border-radius: 24px;
  background: var(--ui-ibm-hub);
  box-shadow: 0 0 0 1px var(--ui-ibm-hub-edge), inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 14px 28px -12px rgba(0, 0, 0, 0.38);
  color: var(--ui-ibm-hub-mark);
}
.ui-ibm__mark { display: grid; place-items: center; width: 36px; height: 36px; fill: currentColor; }
:where(.ui-ibm__mark > svg:not(.iconify)) { width: 100%; height: 100%; }
.ui-ibm__ring--center { inset: -1px; }

/* Status chip under the hub; absolute, so the hub itself stays centred on the beams */
.ui-ibm__chip {
  position: absolute;
  top: calc(100% + 12px);
  left: 50%;
  translate: -50% 0;
  display: block;
  height: 26px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--ui-ibm-card);
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.07), 0 1px 2px rgba(0, 0, 0, 0.04);
  transition: width 320ms var(--ui-ibm-ease);
}
.ui-ibm__chip-inner {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  width: max-content;
  height: 26px;
  padding: 0 11px 0 10px;
  font-size: 12px;
  font-weight: 500;
  color: var(--ui-ibm-text);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.ui-ibm__status { display: inline-block; animation: ui-ibm-in 320ms var(--ui-ibm-ease) both; }
.ui-ibm__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--ui-ibm-accent);
  transition: background-color 300ms ease;
}
.ui-ibm__dot[data-idle] { background: var(--ui-ibm-faint); }
.ui-ibm__center[data-syncing] .ui-ibm__dot { animation: ui-ibm-breathe 1.1s ease-in-out infinite; }

.ui-ibm__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

@keyframes ui-ibm-in { from { opacity: 0; transform: translateY(6px); filter: blur(2px); } to { opacity: 1; transform: none; filter: none; } }
@keyframes ui-ibm-breathe { 50% { box-shadow: 0 0 0 3px var(--ui-ibm-ring); } }

/* Narrow: senders above, receivers below, vertical beams */
@container (max-width: 459px) {
  .ui-ibm__scene {
    --ui-ibm-stack: 1;
    grid-template-columns: 1fr;
    grid-template-areas: "in" "hub" "out";
    justify-items: center;
    row-gap: 78px;
    padding: 0 0 4px;
  }
  /* Many tools in a row: the tiles get smaller (down to 36px) instead of running past the edge */
  .ui-ibm__group { flex-direction: row; justify-content: center; width: 100%; gap: clamp(8px, 4cqw, 34px); }
  .ui-ibm__tool { flex: 0 1 56px; width: auto; min-width: 36px; height: auto; aspect-ratio: 1; border-radius: 17px; }
  .ui-ibm__center { width: 76px; height: 76px; border-radius: 23px; }
  /* Tooltips sit between the rows; the outer tools align theirs to their edge */
  .ui-ibm__tip,
  .ui-ibm__group--out .ui-ibm__tip {
    --ui-ibm-tip-from: translate(-50%, -4px);
    top: calc(100% + 8px);
    right: auto;
    left: 50%;
  }
  .ui-ibm__group--out .ui-ibm__tip { --ui-ibm-tip-from: translate(-50%, 4px); top: auto; bottom: calc(100% + 8px); }
  .ui-ibm__tool[data-tip] .ui-ibm__tip { transform: translate(-50%, 0); }
  .ui-ibm__tool:first-child .ui-ibm__tip { left: 0; translate: 50% 0; }
  .ui-ibm__tool:last-child .ui-ibm__tip { left: 100%; translate: -50% 0; }
}

/* Touch: tooltips are shown after a tap instead of on hover */
@media (hover: none) and (pointer: coarse) {
  .ui-ibm__tool { min-width: 44px; min-height: 44px; }
}

@media (prefers-reduced-motion: reduce) {
  .ui-ibm__line, .ui-ibm__tool, .ui-ibm__logo, .ui-ibm__tip, .ui-ibm__chip, .ui-ibm__dot { transition: none; }
  .ui-ibm__status, .ui-ibm__center[data-syncing] .ui-ibm__dot { animation: none; }
}

.dark .ui-ibm, [data-theme="dark"] .ui-ibm {
  --ui-ibm-ink: #ededed;
  --ui-ibm-text: #c8c8cc;
  --ui-ibm-muted: #8b8b92;
  --ui-ibm-faint: #5c5c63;
  --ui-ibm-line: #2e2e33;
  --ui-ibm-line-hi: #4b5f9e;
  --ui-ibm-card: #19191b;
  --ui-ibm-tray: #111113;
  --ui-ibm-accent: #6d8bff;
  --ui-ibm-pulse: #6d8bff;
  --ui-ibm-tip-color: #ffffff;
  --ui-ibm-ring: rgba(109, 139, 255, 0.24);
  --ui-ibm-glow: rgba(109, 139, 255, 0.3);
  --ui-ibm-hub: #26262a;
  --ui-ibm-hub-mark: #ffffff;
  --ui-ibm-hub-edge: rgba(255, 255, 255, 0.12);
  --ui-ibm-tooltip: #ededed;
  --ui-ibm-tooltip-text: #111113;
  --ui-ibm-shadow: 0 0 0 1px #2a2a2e, 0 1px 2px rgba(0, 0, 0, 0.3), 0 8px 18px -10px rgba(0, 0, 0, 0.6);
  --ui-ibm-focus: rgba(255, 255, 255, 0.3);
}
.dark .ui-ibm__chip, [data-theme="dark"] .ui-ibm__chip { box-shadow: 0 0 0 1px #2a2a2e, 0 1px 2px rgba(0, 0, 0, 0.3); }
</style>

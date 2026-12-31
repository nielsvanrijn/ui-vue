<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import HandoffGlyph from './HandoffGlyph.vue'
import { PANEL, chance, clock, layBands, startsOf, tokens } from './handoffs'
import type { Band, Handoff, HandoffAgent } from './handoffs'

const props = withDefaults(defineProps<{
  /** From left to right */
  agents: HandoffAgent[]
  /** In order, at least one */
  handoffs: Handoff[]
  /** Position at first render, in seconds */
  defaultTime?: number
  /** Seconds of the job per real second while playing */
  speed?: number
  /** Text in the head and accessible name */
  title?: string
}>(), {
  defaultTime: 0,
  speed: 14,
  title: 'Handoffs',
})
defineSlots<{ mark?: (p: { agent: HandoffAgent }) => unknown }>()
/** Position in the job in seconds. Reported while the rail is dragged, on every key, and once per handoff while playing */
const model = defineModel<number | undefined>('time', { default: undefined })

/** Part of a handoff's time in which its front crosses */
const CROSSING = 0.3
/** Packets: dots between two heads, dots in a tail, dots per second of the job */
const GAP = 11
const TAIL = 7
const SMEAR = 9
const PACE = 3
/** The light that passes over the bands at rest, in ms */
const SWEEP = 2100
const PAUSE = 3400
const INTRO = 450
const SETTLE = 160

const root = useTemplateRef<HTMLElement>('root')
const panel = useTemplateRef<HTMLElement>('panel')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const probe = useTemplateRef<HTMLElement>('probe')
const rail = useTemplateRef<HTMLElement>('rail')
const thumb = useTemplateRef<HTMLElement>('thumb')
const now = useTemplateRef<HTMLElement>('now')

const plan = computed(() => startsOf(props.handoffs))
const clamp = (v: number) => Math.min(plan.value.total, Math.max(0, v))
const indexAt = (at: number) => Math.max(0, plan.value.starts.findLastIndex(s => at >= s - 1e-6))

let t = clamp(model.value ?? props.defaultTime)
const index = ref(indexAt(t))
const ended = ref(t >= plan.value.total)
const playing = ref(false)
/** Whole seconds, for the slider */
const second = ref(Math.floor(t))
const place = computed(() => new Map(props.agents.map((a, i) => [a.id, i])))
const current = computed(() => props.handoffs[index.value])
const forward = (h: Handoff) => (place.value.get(h.to) ?? 0) > (place.value.get(h.from) ?? 0)
const met = computed(() => new Set(props.handoffs.slice(0, index.value + 1).flatMap(h => [h.from, h.to])))
const firstClock = clock(t)
const firstAt = plan.value.total ? t / plan.value.total : 0

/* Drawing */
const intro = ref(true)
const sweeping = ref(false)
let since = 0
let sweep = -1
/** 0 at rest, 1 while playing: packets in motion are softer */
let flow = 0
let still = false
let small = false
let width = 0
let bands: Band[] = []
let ctx: CanvasRenderingContext2D | null = null
let paint = { idle: '', on: '', back: '', head: '', headBack: '', light: '', dark: false }

function colours() {
  const kids = probe.value?.children
  if (!kids) return
  const [idle, on, back, head, headBack] = [...kids].map(k => getComputedStyle(k).color)
  paint = { idle: idle!, on: on!, back: back!, head: head!, headBack: headBack!, light: idle!, dark: !!root.value?.closest('.dark') }
}

/** About one packet in four is left out, so the stream is not a pattern */
const sent = (band: number, lane: number, packet: number) => chance(band + 11, lane, packet) > 0.26

function draw() {
  if (!ctx || !width) return
  const c = ctx
  const size = small ? 0.77 : 1
  const at = index.value
  const { starts, total } = plan.value
  const over = t >= total
  // The light leans: lower dots get it a little later
  const lightAt = sweep < 0 ? -1e4 : -130 + (width + 330) * sweep
  c.clearRect(0, 0, width, PANEL)

  const dot = (x: number, y: number, r: number, colour: string, alpha: number) => {
    const shown = intro.value ? Math.min(1, Math.max(0, since / INTRO * 2 - x / width)) : 1
    if (!shown) return
    c.globalAlpha = alpha * shown
    c.fillStyle = colour
    c.beginPath()
    c.arc(x, y, r * size, 0, 7)
    c.fill()
    if (sweep < 0) return
    const d = (x - y * 0.5 - lightAt) / 62
    if (d < -2 || d > 2) return
    c.globalAlpha = Math.exp(-d * d * 1.4) * (paint.dark ? 0.22 : 0.12) * shown
    c.fillStyle = paint.light
    c.fill()
  }

  bands.forEach((band, i) => {
    const tone = band.up ? paint.on : paint.back
    const head = band.up ? paint.head : paint.headBack
    const h = props.handoffs[i]!
    // Still to come: one faint lane
    if (i > at) {
      band.lanes[Math.floor(band.lanes.length / 2)]?.dots.forEach(d => dot(d.x, d.y, 1.1, paint.idle, 0.1))
      return
    }
    if (i < at || over) {
      const bright = i === at
      for (const lane of band.lanes) {
        for (const d of lane.dots) dot(d.x, d.y, 1.5, tone, bright ? 0.42 + d.chance * 0.28 : 0.19 + d.chance * 0.09)
      }
      return
    }
    const spent = t - starts[i]!
    const mix = (a: number, b: number) => a + (b - a) * flow
    band.lanes.forEach((lane, l) => {
      const front = (spent / (h.seconds * CROSSING || 1)) * (lane.dots.length + 1) + lane.jitter * Math.min(1, spent)
      const lead = lane.phase + spent * PACE
      lane.dots.forEach((d, k) => {
        const reached = Math.min(1, front - k)
        if (reached <= 0) return dot(d.x, d.y, 1.1, paint.idle, 0.1)
        const packet = Math.floor((lead - k) / GAP)
        const behind = lead - k - packet * GAP
        const near = behind > GAP - 1 ? behind - GAP + 1 : 0
        const here = sent(i, l, packet)
        const next = near && sent(i, l, packet + 1) ? near : 0
        const crisp = here ? Math.max(0, 1 - behind / TAIL) : 0
        const soft = here ? 0.58 * Math.max(0, 1 - (behind / SMEAR) ** 1.5) : 0
        const tip = Math.max(here && behind < 1 ? 1 - behind : 0, next)
        const glow = Math.max(here ? 0.27 * Math.max(0, 1 - behind / 2) : 0, next * 0.27)
        const lit = mix(Math.max(crisp, next), Math.max(soft, next * 0.58))
        const white = mix(tip, glow)
        dot(d.x, d.y, 1.5 + lit * 0.5, tone, (0.4 + lit * 0.6) * (0.4 + reached * 0.6))
        if (white > 0.02) dot(d.x, d.y, 1.5 + lit * 0.5, head, white * reached)
      })
    })
  })
  c.globalAlpha = 1
}

/** Writes the position to the rail and the clock without rendering */
function show() {
  const { total } = plan.value
  if (thumb.value) thumb.value.style.left = `${total ? (t / total) * 100 : 0}%`
  if (now.value) now.value.textContent = clock(t)
  index.value = indexAt(t)
  ended.value = t >= total
  draw()
}

const settling = ref(false)
const running = computed(() => playing.value || settling.value || sweeping.value || intro.value)
const seen = useTicker(root, (dt) => {
  if (intro.value) {
    since += Math.min(dt, 32)
    if (since >= INTRO) intro.value = false
  }
  if (sweeping.value) {
    sweep += dt / SWEEP
    if (sweep >= 1) {
      sweep = -1
      sweeping.value = false
    }
  }
  flow = still ? 0 : Math.min(1, Math.max(0, flow + (playing.value ? dt : -dt) / SETTLE))
  settling.value = flow > 0
  if (!playing.value) return draw()
  const was = index.value
  t = clamp(t + (Math.min(dt, 100) / 1000) * props.speed)
  show()
  if (index.value !== was || ended.value) tell()
  if (ended.value) playing.value = false
}, { active: running })

let timer: ReturnType<typeof setTimeout> | undefined
/** The light sleeps in between, and out of view */
function rest() {
  clearTimeout(timer)
  if (still || !seen.value || sweeping.value) return
  timer = setTimeout(() => {
    sweep = 0
    sweeping.value = true
  }, PAUSE)
}

function tell() {
  second.value = Math.floor(t)
  model.value = t
}
function go(to: number, stop = true) {
  if (stop) playing.value = false
  t = clamp(to)
  show()
  tell()
}
function toggle() {
  if (!playing.value && t >= plan.value.total) go(0)
  playing.value = !playing.value
  if (!playing.value) second.value = Math.floor(t)
}

function key(e: KeyboardEvent) {
  const { starts, total } = plan.value
  if (e.key === 'ArrowRight' || e.key === 'ArrowUp') go(starts.find(s => s > t + 1e-6) ?? total)
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') go(starts.findLast(s => s < t - 1e-6) ?? 0)
  else if (e.key === 'Home') go(0)
  else if (e.key === 'End') go(total)
  else return
  e.preventDefault()
}
let dragging = false
const pointed = (e: PointerEvent) => {
  const r = rail.value!.getBoundingClientRect()
  return ((e.clientX - r.left) / (r.width || 1)) * plan.value.total
}
function down(e: PointerEvent) {
  if (e.button) return
  rail.value!.setPointerCapture(e.pointerId)
  dragging = true
  go(pointed(e))
}
function drag(e: PointerEvent) {
  if (dragging) go(pointed(e))
}

function measure() {
  const el = canvas.value
  if (!el || !panel.value) return
  width = panel.value.clientWidth
  small = (root.value?.clientWidth ?? 480) < 480
  const scale = Math.min(3, window.devicePixelRatio || 1)
  el.width = Math.round(width * scale)
  el.height = Math.round(PANEL * scale)
  ctx = el.getContext('2d')
  ctx?.setTransform(scale, 0, 0, scale, 0, 0)
  bands = layBands(props.agents, props.handoffs, width, small)
  draw()
}
watch(() => [props.agents, props.handoffs], () => {
  t = clamp(t)
  measure()
  show()
}, { flush: 'post' })
watch(model, (v) => {
  if (v === undefined || Math.abs(v - t) < 1e-6) return
  t = clamp(v)
  second.value = Math.floor(t)
  show()
})

let sizes: ResizeObserver | undefined
let theme: MutationObserver | undefined
onMounted(() => {
  still = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (still) intro.value = false
  colours()
  measure()
  sizes = new ResizeObserver(measure)
  sizes.observe(panel.value!)
  theme = new MutationObserver(() => {
    colours()
    draw()
  })
  theme.observe(document.documentElement, { attributeFilter: ['class', 'style', 'data-theme'] })
  watch([seen, sweeping], rest, { immediate: true })
})
onBeforeUnmount(() => {
  sizes?.disconnect()
  theme?.disconnect()
  clearTimeout(timer)
})
</script>

<template>
  <section ref="root" class="ahx @container w-full rounded-[22px] bg-default p-1.5 ring ring-default ring-inset" :aria-label="title" :data-playing="playing || undefined">
    <header class="flex h-11.5 items-center justify-between gap-3 pr-2 pl-3">
      <span class="flex min-w-0 items-center gap-2.5 text-sm font-medium text-highlighted">
        <HandoffGlyph name="split" class="size-5 shrink-0 text-(--arc-accent)" />
        <span class="truncate">{{ title }}</span>
      </span>
      <span class="flex shrink-0 items-center gap-2 text-[13px]/4.5 text-muted tabular-nums">
        <span><span ref="now">{{ firstClock }}</span> / {{ clock(plan.total) }}</span>
        <button
          type="button"
          class="ahx-key grid size-7 cursor-pointer place-items-center rounded-[9px] text-highlighted"
          :aria-label="playing ? 'Pause' : 'Play'"
          @click="toggle"
        >
          <UIcon :name="playing ? 'i-hugeicons-pause' : 'i-hugeicons-play'" class="size-4" />
        </button>
      </span>
    </header>

    <div ref="panel" class="ahx-panel relative overflow-hidden rounded-2xl" :style="{ height: `${PANEL}px` }">
      <canvas ref="canvas" class="absolute inset-0 size-full" aria-hidden="true" />
      <span
        v-for="(agent, i) in agents"
        :key="agent.id"
        class="ahx-agent"
        :data-new="!met.has(agent.id) || undefined"
        :data-on="(!ended && current?.to === agent.id) || undefined"
        :style="{ left: agents.length === 1 ? '50%' : `calc(62px + (100% - 124px) * ${i / (agents.length - 1)})` }"
      >
        <span v-if="$slots.mark || agent.icon || agent.glyph" class="ahx-mark">
          <slot name="mark" :agent="agent">
            <UIcon v-if="agent.icon" :name="agent.icon" class="size-3.75" />
            <HandoffGlyph v-else-if="agent.glyph" :name="agent.glyph" class="size-3.75 text-(--arc-accent)" />
          </slot>
        </span>
        <span v-else class="ahx-letter" aria-hidden="true">{{ agent.name[0] }}</span>
        <b class="ahx-name">{{ agent.name }}</b>
        <span class="ahx-work" aria-hidden="true" />
      </span>
      <span ref="probe" class="ahx-probe hidden" aria-hidden="true"><i /><i /><i /><i /><i /></span>
    </div>

    <div
      ref="rail"
      class="ahx-rail relative mx-3 mt-2 flex h-6.5 cursor-pointer touch-pan-y items-center gap-0.75 rounded-lg"
      role="slider"
      tabindex="0"
      aria-label="Time in the job"
      aria-valuemin="0"
      :aria-valuemax="plan.total"
      :aria-valuenow="second"
      :aria-valuetext="`${clock(second)}, ${current?.note}`"
      @keydown="key"
      @pointerdown="down"
      @pointermove="drag"
      @pointerup="dragging = false"
      @pointercancel="dragging = false"
    >
      <span
        v-for="(h, i) in handoffs"
        :key="i"
        class="ahx-part"
        :data-when="i < index ? 'past' : i === index ? 'now' : undefined"
        :style="{ 'flexGrow': h.seconds, '--tone': forward(h) ? 'var(--arc-accent)' : 'var(--ahx-back)' }"
      />
      <span ref="thumb" class="ahx-thumb" :style="{ '--at': `${firstAt * 100}%` }" />
    </div>

    <div class="flex items-start justify-between gap-4 px-3 pt-1 pb-3 text-[13px]/5">
      <span class="grid min-w-0 font-medium text-highlighted" aria-live="polite">
        <Transition name="ahx-swap">
          <span :key="index" class="col-start-1 row-start-1">{{ current?.note }}</span>
        </Transition>
      </span>
      <span class="shrink-0 text-muted tabular-nums">{{ current ? tokens(current.tokens) : '' }}</span>
    </div>
  </section>
</template>

<style>
:where(:root) {
  --ahx-back: oklch(0.69 0.165 52);
  --ahx-chip: var(--ui-bg);
  --ahx-edge: color-mix(in oklab, var(--ui-bg), var(--ui-text-highlighted) 12%);
  --ahx-tip: 34%;
}
:where(.dark) {
  --ahx-back: oklch(0.79 0.135 62);
  --ahx-chip: color-mix(in oklab, var(--ui-bg), var(--ui-text-highlighted) 10%);
  --ahx-edge: color-mix(in oklab, var(--ui-bg), var(--ui-text-highlighted) 21%);
  --ahx-tip: 78%;
}

.ahx-panel { background: color-mix(in oklab, var(--ui-bg), var(--ui-text-highlighted) 3%); box-shadow: inset 0 0 0 1px var(--ui-border); }
.ahx-key, .ahx-agent { background: var(--ahx-chip); box-shadow: inset 0 0 0 1px var(--ahx-edge), 0 1px 2px rgb(0 0 0 / 0.06); }
.ahx-key, .ahx-rail { outline: 2px solid transparent; outline-offset: 2px; }
.ahx-rail { outline-offset: 1px; }
:is(.ahx-key, .ahx-rail):focus-visible { outline-color: var(--arc-accent); }
.ahx-key { transition: background-color 0.18s; }
@media (hover: hover) {
  .ahx-key:hover { background: color-mix(in oklab, var(--ahx-chip), var(--ui-text-highlighted) 5%); }
}

.ahx-agent {
  position: absolute;
  top: 57%;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 10px 0 9px;
  border-radius: 9px;
  transform: translate(-50%, -50%);
  transition: background-color 0.18s, box-shadow 0.18s;
}
.ahx-mark { display: grid; place-items: center; width: 16px; height: 16px; }
.ahx-letter { display: none; font-size: 12px; line-height: 12px; font-weight: 500; color: var(--ui-text-highlighted); }
.ahx-name { font-size: 12px; line-height: 12px; font-weight: 500; white-space: nowrap; color: var(--ui-text-highlighted); }
.ahx-mark, .ahx-name { transition: transform 0.24s var(--arc-ease-spring), opacity 0.18s, color 0.18s; }
.ahx-agent[data-new] .ahx-mark { opacity: 0.5; }
.ahx-agent[data-new] .ahx-name { color: var(--ui-text-muted); }
.ahx-agent[data-on] {
  background: color-mix(in oklab, var(--ahx-chip), var(--arc-accent) 9%);
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--ahx-edge), var(--arc-accent) 62%);
}
.ahx-agent[data-on] :is(.ahx-mark, .ahx-name) { transform: translateY(-3px); }
/* A row of dashes with a light passing over it while the receiver works */
.ahx-work {
  position: absolute;
  inset: auto 9px 5px;
  height: 3px;
  background: linear-gradient(90deg, var(--arc-accent) 3px, transparent 3px) 0 0 / 6px 3px;
  mask: linear-gradient(90deg, rgb(0 0 0 / 0.28) 30%, #000 50%, rgb(0 0 0 / 0.28) 70%) 50% 0 / 300% 100%;
  opacity: 0;
  transition: opacity 0.18s var(--arc-ease-standard);
}
.ahx-agent[data-on] .ahx-work { opacity: 1; }
.ahx[data-playing] .ahx-agent[data-on] .ahx-work { animation: ahx-work 1.5s linear infinite; }
@keyframes ahx-work { from { mask-position: 100% 0; } to { mask-position: 0 0; } }
@container (width < 480px) {
  .ahx-agent { width: 36px; justify-content: center; padding: 0; }
  .ahx-name { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .ahx-letter { display: block; }
  .ahx-work { inset-inline: 10.5px; }
}

.ahx-part { flex: 1 1 0; min-width: 0; height: 6px; border-radius: 3px; background: var(--ui-border-accented); transition: background-color 0.18s; }
.ahx-part[data-when='past'] { background: color-mix(in oklab, var(--tone) 38%, var(--ui-bg)); }
.ahx-part[data-when='now'] { background: var(--tone); }
.ahx-thumb {
  position: absolute;
  top: 5px;
  left: var(--at);
  width: 3px;
  height: 16px;
  margin-left: -1.5px;
  border-radius: 2px;
  background: var(--ui-text-highlighted);
  box-shadow: 0 0 0 2.5px var(--ui-bg);
}

/* Colours for the canvas */
.ahx-probe i:nth-child(1) { color: var(--ui-text-highlighted); }
.ahx-probe i:nth-child(2) { color: var(--arc-accent); }
.ahx-probe i:nth-child(3) { color: var(--ahx-back); }
.ahx-probe i:nth-child(4) { color: color-mix(in oklab, var(--arc-accent), var(--ui-text-highlighted) var(--ahx-tip)); }
.ahx-probe i:nth-child(5) { color: color-mix(in oklab, var(--ahx-back), var(--ui-text-highlighted) var(--ahx-tip)); }

.ahx-swap-enter-active, .ahx-swap-leave-active { transition: opacity 0.2s, transform 0.24s var(--arc-ease-standard); }
.ahx-swap-enter-from { opacity: 0; transform: translateY(6px); }
.ahx-swap-leave-to { opacity: 0; transform: translateY(-6px); }
@media (prefers-reduced-motion: reduce) {
  .ahx-swap-enter-active, .ahx-swap-leave-active, .ahx-mark, .ahx-name { transition: none; }
  .ahx .ahx-work { animation: none !important; }
}
</style>

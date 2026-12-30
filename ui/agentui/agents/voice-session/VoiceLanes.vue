<script lang="ts">
import type { VoiceLatency, VoiceLevels, VoiceStatus, VoiceTurn } from './voice-session'

interface Sample { p: number, a: number, t: number, think: boolean }
interface Pause { id: number, start: number, end?: number, turnId?: string }

const PITCH = 4.5
const BAR = 2
const MAX_H = 26
const PERSON_Y = 16.5
const AGENT_Y = 68.5
const HEIGHT = 84
const FADE = 36
const QUIET = 0.05
const GROW_MS = 250

const easeOut = (x: number) => 1 - (1 - x) ** 3
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useTicker } from '../../../motion'
import { SAMPLE_MS, fmtMs, partColor, shares } from './voice-session'

const props = defineProps<{
  status?: VoiceStatus
  levels?: VoiceLevels
  initialLevels?: VoiceLevels[]
  turns: VoiceTurn[]
  paused: boolean
  budgetMs: number
  /** ms since the agent started thinking – the live label */
  liveMs: number
  reduced: boolean
}>()

const wrap = ref<HTMLElement>()
const canvas = ref<HTMLCanvasElement>()
const overlay = ref<HTMLElement>()
const width = ref(0)

// Sample history: absolute index = base + position
let samples: Sample[] = []
let base = 0
// The lanes' own time in ms: it stands still while paused, ended or out of view
let time = 0
let lastT = 0
const count = () => base + samples.length

const pauses = reactive<Pause[]>([])
let pauseSeq = 0
const live = computed(() => pauses.find(p => p.end == null))

function trim() {
  const keep = Math.ceil(width.value / PITCH) + 8
  if (samples.length > keep) {
    const drop = samples.length - keep
    samples.splice(0, drop)
    base += drop
  }
  for (let i = pauses.length - 1; i >= 0; i--) {
    const p = pauses[i]!
    if (p.end != null && p.end < base - 40) pauses.splice(i, 1)
  }
}

// Samples follow the clock, so a busy main thread doesn't slow the lanes down
function tick(dt: number) {
  time += dt
  if (time - lastT > SAMPLE_MS * 8) lastT = time - SAMPLE_MS
  while (time - lastT >= SAMPLE_MS) {
    lastT += SAMPLE_MS
    samples.push({
      p: props.levels?.person ?? 0,
      a: props.levels?.agent ?? 0,
      t: lastT,
      think: props.status === 'thinking',
    })
  }
  trim()
  draw()
}

const still = computed(() => props.paused || props.status === 'ended')
const onScreen = useTicker(wrap, tick, { active: () => !still.value, fps: () => (props.reduced ? 12 : 60) })

watch(() => props.status, (s, prev) => {
  if (s === 'thinking' && prev !== 'thinking') {
    // Out of view the lanes stand still, so there is no pause to mark
    if (!onScreen.value) return
    // The pause starts where the person last made a sound
    let start = count()
    for (let i = samples.length - 1; i >= Math.max(0, samples.length - 30); i--) {
      if (samples[i]!.p >= QUIET) {
        start = base + i + 1
        break
      }
    }
    pauses.push({ id: ++pauseSeq, start })
  }
  else if (prev === 'thinking') {
    const p = live.value
    if (!p) return
    if (s === 'speaking') {
      p.end = count()
      p.turnId = [...props.turns].reverse().find(t => t.speaker === 'agent')?.id
    }
    else {
      pauses.splice(pauses.indexOf(p), 1)
    }
  }
})

const turnById = computed(() => new Map(props.turns.map(t => [t.id, t])))

interface Label { id: number, ms: number, latency?: VoiceLatency, over: boolean, name: string }
const labels = computed<Label[]>(() => pauses.filter(p => p.end != null).map((p) => {
  const turn = p.turnId ? turnById.value.get(p.turnId) : undefined
  const ms = turn?.responseMs ?? (p.end! - p.start) * SAMPLE_MS
  const parts = turn?.latency ? shares(turn.latency) : []
  return {
    id: p.id,
    ms,
    latency: turn?.latency,
    over: ms > props.budgetMs,
    name: `Answered in ${fmtMs(ms)}${parts.length ? ` – ${parts.map(s => `${s.label} ${s.pct}%`).join(', ')}` : ''}`,
  }
}))

const labelEls = new Map<number, HTMLElement>()
function setLabelEl(id: number, el: unknown) {
  if (el instanceof HTMLElement) labelEls.set(id, el)
  else labelEls.delete(id)
}
const liveEl = ref<HTMLElement>()

let colors = { person: '#000', agent: '#06f', dots: '#ccc' }
function readColors() {
  if (!canvas.value) return
  const cs = getComputedStyle(canvas.value)
  colors = {
    person: cs.getPropertyValue('--vsn-person-bar').trim() || '#555',
    agent: cs.getPropertyValue('--vsn-voice').trim() || '#06f',
    dots: cs.getPropertyValue('--vsn-dots').trim() || '#ddd',
  }
}

let fade: CanvasGradient | undefined
function draw() {
  const cv = canvas.value
  const ctx = cv?.getContext('2d')
  if (!cv || !ctx || !width.value) return
  const W = width.value
  const dpr = window.devicePixelRatio || 1
  if (cv.width !== Math.round(W * dpr)) {
    cv.width = Math.round(W * dpr)
    cv.height = HEIGHT * dpr
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, W, HEIGHT)

  const frac = props.reduced ? 0 : Math.min(1, Math.max(0, (time - lastT) / SAMPLE_MS))
  const n = count()
  const xOf = (k: number) => W - BAR - (n - 1 - k) * PITCH - frac * PITCH

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]!
    const x = xOf(base + i)
    if (x < -PITCH) continue
    const grow = props.reduced ? 1 : easeOut(Math.min(1, (time - s.t) / GROW_MS))
    for (const [lv, y, color, a0, a1] of [[s.p, PERSON_Y, colors.person, 0.3, 0.5], [s.a, AGENT_Y, colors.agent, 0.3, 0.52]] as const) {
      if (lv >= QUIET) {
        const h = Math.max(2, Math.min(1, lv) * MAX_H * grow)
        ctx.globalAlpha = Math.max(0.48, a0 + a1 * Math.min(1, lv))
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.roundRect(x, y - h / 2, BAR, h, 1)
        ctx.fill()
      }
      else {
        const thinking = s.think && y === AGENT_Y
        // A breath inside speech shows as a dot in the speaker's colour
        ctx.fillStyle = thinking || lv > 0 ? color : colors.dots
        ctx.globalAlpha = thinking
          ? (props.reduced ? 0.7 : 0.45 + 0.4 * (0.5 + 0.5 * Math.sin(x / 9 - time / 130)))
          : lv > 0 ? 0.45 : 1
        ctx.fillRect(x + 0.25, y - 1, 1.5, 2)
      }
    }
  }
  ctx.globalAlpha = 1

  // Older audio fades out at the left edge
  ctx.globalCompositeOperation = 'destination-out'
  if (!fade) {
    fade = ctx.createLinearGradient(0, 0, FADE, 0)
    fade.addColorStop(0, 'rgba(0,0,0,1)')
    fade.addColorStop(1, 'rgba(0,0,0,0)')
  }
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, FADE, HEIGHT)
  ctx.globalCompositeOperation = 'source-over'

  for (const p of pauses) {
    const el = p.end == null ? liveEl.value : labelEls.get(p.id)
    if (!el) continue
    const x = p.end == null ? Math.min(W - 2, xOf(n - 1) + BAR) : (xOf(p.start) + xOf(p.end - 1) + BAR) / 2
    el.style.transform = `translateX(${x.toFixed(1)}px)`
    el.style.opacity = String(Math.max(0, Math.min(1, (x - 40) / 30)))
  }
}

let ro: ResizeObserver | undefined
let mo: MutationObserver | undefined
function onTheme() {
  readColors()
  draw()
}
// Standing still, it only draws what changes
watch([still, width, () => props.reduced], draw, { flush: 'post' })
onMounted(() => {
  if (props.initialLevels?.length) {
    samples = props.initialLevels.map(l => ({ p: l.person ?? 0, a: l.agent ?? 0, t: -GROW_MS, think: false }))
  }
  ro = new ResizeObserver(() => {
    width.value = wrap.value?.clientWidth ?? 0
    trim()
  })
  if (wrap.value) ro.observe(wrap.value)
  width.value = wrap.value?.clientWidth ?? 0
  readColors()
  mo = new MutationObserver(onTheme)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] })
  const card = wrap.value?.closest('.vsn')
  if (card) mo.observe(card, { attributes: true, attributeFilter: ['class', 'style'] })
})
onBeforeUnmount(() => {
  ro?.disconnect()
  mo?.disconnect()
})
</script>

<template>
  <div ref="wrap" class="vsn-lanes relative h-[84px] min-w-0 flex-1">
    <canvas ref="canvas" class="absolute inset-0 h-full w-full" aria-hidden="true" />
    <div ref="overlay" class="pointer-events-none absolute inset-x-0 top-[33px] h-[18px]">
      <span v-for="l in labels" :key="l.id" :ref="el => setLabelEl(l.id, el)" class="absolute top-0 left-0 will-change-transform">
        <button
          type="button"
          class="vsn-pause group pointer-events-auto absolute top-0 left-0 inline-flex h-[18px] -translate-x-1/2 items-center rounded-[5px] px-[5px] text-[13px]/5 font-medium whitespace-nowrap tabular-nums"
          :data-over="l.over || undefined"
          :aria-label="l.name"
        >
          {{ fmtMs(l.ms) }}
          <span v-if="l.latency" class="vsn-tip pointer-events-none absolute bottom-[calc(100%+6px)] left-1/2 w-[184px] -translate-x-1/2 rounded-lg px-2.5 pt-[7px] pb-2 text-left text-[11px]/4 font-normal" aria-hidden="true">
            <span class="flex items-baseline gap-1.5"><b class="font-medium">{{ fmtMs(l.ms) }}</b><span class="opacity-65">voice to voice</span></span>
            <span class="vsn-tip-rows mt-1.5 grid gap-[3px] pt-1.5">
              <span v-for="s in shares(l.latency)" :key="s.key" class="flex items-center gap-2">
                <i class="size-1.5 shrink-0 rounded-[1.5px]" :style="{ background: partColor(s.key, true) }" />
                <span class="flex-1 opacity-70">{{ s.label }}</span>
                <span class="font-medium tabular-nums">{{ s.pct }}%</span>
              </span>
            </span>
          </span>
        </button>
      </span>
      <span v-if="live" ref="liveEl" class="absolute top-0 left-0 will-change-transform" aria-hidden="true">
        <span class="vsn-live absolute top-0 right-0 text-[11px]/[18px] font-medium whitespace-nowrap tabular-nums">{{ fmtMs(liveMs) }}</span>
      </span>
    </div>
  </div>
</template>

<style>
.vsn-pause { color: var(--vsn-ink); transition: background-color 160ms; cursor: default; }
.vsn-pause[data-over] { color: var(--vsn-red); background: var(--vsn-red-bg); }
.vsn-pause:focus-visible { outline: 2px solid var(--vsn-focus); outline-offset: 2px; }
.vsn-live { color: var(--vsn-blue); }
.vsn-tip {
  background: var(--vsn-tip-bg);
  color: var(--vsn-tip-ink);
  box-shadow: 0 8px 24px -6px rgb(0 0 0 / 0.25);
  opacity: 0;
  transform: translate(-50%, 3px);
  transition: opacity 140ms, transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
  z-index: 5;
}
.vsn-tip-rows { border-top: 1px solid var(--vsn-tip-line); }
.vsn-pause:hover .vsn-tip,
.vsn-pause:focus-visible .vsn-tip { opacity: 1; transform: translate(-50%, 0); }
@media (prefers-reduced-motion: reduce) {
  .vsn-tip { transition: none; }
}
</style>

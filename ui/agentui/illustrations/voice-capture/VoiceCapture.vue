<script lang="ts">
/** Peak height of each bar in px; 0 is a pause, drawn as a dot */
export const VOICE = [
  0, 10, 0, 15, 8, 20, 0, 0, 0, 8, 13, 18, 10, 25, 17, 8, 0, 0, 0, 0, 13, 22, 30, 20, 13, 28, 18, 8, 0, 0, 0, 10, 15, 10,
  20, 13, 0, 0, 0, 0, 0, 8, 17, 25, 33, 22, 15, 10, 18, 13, 0, 0, 0, 8, 13, 8, 0, 0, 10, 22, 17, 25, 18, 10, 0, 0, 0, 0,
]
const START_X = 20
const PITCH = 5
const BAR = 1.6

function clock(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

export interface VoiceCaptureProps {
  /** Runs the voice, the glow and the time; `false` holds a still frame */
  playing?: boolean
  /** The time it starts from, in seconds */
  start?: number
}

const props = withDefaults(defineProps<VoiceCaptureProps>(), { playing: true, start: 7 })

const canvas = ref<HTMLCanvasElement>()
const seconds = ref(props.start)
const time = computed(() => clock(Math.max(0, Math.floor(seconds.value))))
const still = ref(!props.playing)

let raf = 0
let ticker: ReturnType<typeof setInterval> | undefined
let observer: ResizeObserver | undefined
let t0 = 0

// Each bar rises and falls with the loudness, neighbours a little out of step
function level(t: number, i: number) {
  return 0.5 + 0.28 * Math.sin(t * 6.3 + i * 0.9) + 0.22 * Math.sin(t * 3.7 + i * 0.37 + 1.3)
}

function draw(t: number) {
  const el = canvas.value
  if (!el) return
  const w = el.offsetWidth
  const h = el.offsetHeight
  if (!w || !h) return
  // Whole device pixels at any zoom: the scale includes CSS zoom and transforms
  const s = (el.getBoundingClientRect().width / w) * (window.devicePixelRatio || 1)
  const W = Math.round(w * s)
  const H = Math.round(h * s)
  if (el.width !== W || el.height !== H) {
    el.width = W
    el.height = H
  }
  const g = el.getContext('2d')
  if (!g) return
  g.clearRect(0, 0, W, H)
  const color = getComputedStyle(el).color
  g.fillStyle = color
  const bw = Math.max(1, Math.round(BAR * s))
  const pitch = Math.round(PITCH * s)
  const x0 = Math.round(START_X * s)
  const mid = Math.round(H / 2)
  const dot = 0.62 + 0.13 * Math.sin(t * 2.4)
  VOICE.forEach((peak, i) => {
    const x = x0 + i * pitch
    if (x + bw > W) return
    let bh = bw
    if (peak > 0) {
      const v = still.value ? 0.65 : Math.min(1, Math.max(0, level(t, i)))
      bh = Math.max(bw * 2, 2 * Math.round((peak * (0.3 + 0.7 * v) * s) / 2))
      g.globalAlpha = 1
    }
    else {
      g.globalAlpha = dot
    }
    g.fillRect(x, mid - Math.round(bh / 2), bw, bh)
  })
  g.globalAlpha = 1
}

function frame(now: number) {
  draw((now - t0) / 1000)
  raf = requestAnimationFrame(frame)
}

function stop() {
  cancelAnimationFrame(raf)
  clearInterval(ticker)
  raf = 0
  ticker = undefined
}

function run() {
  stop()
  seconds.value = props.start
  still.value = !props.playing || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (still.value) return draw(0)
  t0 = performance.now()
  raf = requestAnimationFrame(frame)
  ticker = setInterval(() => (seconds.value += 1), 1000)
}

onMounted(() => {
  run()
  observer = new ResizeObserver(() => still.value && draw(0))
  if (canvas.value) observer.observe(canvas.value)
})
watch(() => [props.playing, props.start], run)
onBeforeUnmount(() => {
  stop()
  observer?.disconnect()
})
</script>

<template>
  <div class="ui-vcp" :data-still="still || undefined" aria-hidden="true">
    <div class="ui-vcp__stack">
      <span class="ui-vcp__under">
        <span class="ui-vcp__glow" />
      </span>
      <div class="ui-vcp__panel">
        <div class="ui-vcp__well">
          <canvas ref="canvas" class="ui-vcp__voice" />
        </div>
        <div class="ui-vcp__foot">
          <span class="ui-vcp__rec"><span class="ui-vcp__dot" />{{ time }}</span>
          <span class="ui-vcp__sep" />
          <span class="ui-vcp__act">Done <kbd>⌥</kbd><kbd>Space</kbd></span>
          <span class="ui-vcp__act ui-vcp__act--quiet">Cancel <kbd>Esc</kbd></span>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.ui-vcp {
  --ui-vcp-ink: rgba(0, 0, 0, 0.82);
  --ui-vcp-faint: rgba(0, 0, 0, 0.4);
  --ui-vcp-card: #fff;
  --ui-vcp-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.04), 0 12px 32px -14px rgba(0, 0, 0, 0.12);
  --ui-vcp-well: rgba(0, 0, 0, 0.03);
  --ui-vcp-key: rgba(0, 0, 0, 0.043);
  --ui-vcp-line: rgba(0, 0, 0, 0.08);
  --ui-vcp-bar: rgba(0, 0, 0, 0.72);
  --ui-vcp-rec: #e5484d;
  --ui-vcp-blue: #0190fe;
  --ui-vcp-purple: #a651f0;
  --ui-vcp-pink: #ee3e9e;
  --ui-vcp-glow: 0.5;
  position: relative;
  box-sizing: border-box;
  width: 420px;
  padding: 32px 0 76px 32px;
  overflow: hidden;
  color: var(--ui-vcp-ink);
  font-size: 12px;
  line-height: 16px;
  pointer-events: none;
  user-select: none;
  -webkit-font-smoothing: antialiased;
  /* The panel runs out into the page on the right */
  mask-image: linear-gradient(90deg, #000 calc(100% - 110px), transparent);
}
.ui-vcp *, .ui-vcp *::before, .ui-vcp *::after { box-sizing: border-box; }
.ui-vcp__stack { position: relative; width: 480px; }
.ui-vcp__under {
  position: absolute;
  inset: 55% -24px -68px;
  z-index: 0;
  mask-image: linear-gradient(transparent, #000 35%);
}
.ui-vcp__glow {
  position: absolute;
  inset: 16px 36px 44px;
  border-radius: 40px;
  background:
    radial-gradient(40% 70% at 18% 50%, var(--ui-vcp-blue), transparent 70%),
    radial-gradient(40% 70% at 52% 45%, var(--ui-vcp-purple), transparent 70%),
    radial-gradient(40% 70% at 86% 40%, var(--ui-vcp-pink), transparent 70%);
  opacity: var(--ui-vcp-glow);
  filter: blur(28px);
  animation: ui-vcp-drift 9s ease-in-out infinite alternate;
}
.ui-vcp__panel {
  position: relative;
  z-index: 1;
  display: grid;
  gap: 2px;
  padding: 6px 6px 2px;
  border-radius: 20px;
  background: var(--ui-vcp-card);
  box-shadow: var(--ui-vcp-shadow);
}
.ui-vcp__well {
  position: relative;
  height: 80px;
  overflow: hidden;
  border-radius: 14px;
  background: var(--ui-vcp-well);
}
.ui-vcp__voice {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  color: var(--ui-vcp-bar);
}
.ui-vcp__foot {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 36px;
  padding: 0 10px;
  white-space: nowrap;
}
.ui-vcp__rec {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 40px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.ui-vcp__dot {
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 50%;
  background: var(--ui-vcp-rec);
  animation: ui-vcp-blink 1.6s ease-in-out infinite;
}
.ui-vcp__sep { width: 1px; height: 12px; background: var(--ui-vcp-line); }
.ui-vcp__act { display: flex; align-items: center; gap: 4px; font-weight: 450; }
.ui-vcp__act--quiet { color: var(--ui-vcp-faint); }
.ui-vcp kbd {
  display: grid;
  place-items: center;
  height: 16px;
  padding: 0 4px;
  border-radius: 4px;
  background: var(--ui-vcp-key);
  color: var(--ui-vcp-faint);
  font: inherit;
  font-size: 10.5px;
}
.ui-vcp kbd:first-of-type { margin-left: 2px; }
.ui-vcp[data-still] .ui-vcp__glow,
.ui-vcp[data-still] .ui-vcp__dot { animation: none; }

@keyframes ui-vcp-blink { 50% { opacity: 0.35; } }
@keyframes ui-vcp-drift { to { transform: translateX(12px) scale(1.04); } }

@media (prefers-reduced-motion: reduce) {
  .ui-vcp__glow, .ui-vcp__dot { animation: none; }
}

.dark .ui-vcp {
  --ui-vcp-ink: rgba(255, 255, 255, 0.86);
  --ui-vcp-faint: rgba(255, 255, 255, 0.4);
  --ui-vcp-card: #161618;
  --ui-vcp-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4), 0 12px 32px -14px rgba(0, 0, 0, 0.5);
  --ui-vcp-well: rgba(255, 255, 255, 0.035);
  --ui-vcp-key: rgba(255, 255, 255, 0.06);
  --ui-vcp-line: rgba(255, 255, 255, 0.1);
  --ui-vcp-bar: rgba(255, 255, 255, 0.8);
  --ui-vcp-blue: #4fb0fe;
  --ui-vcp-purple: #b98af0;
  --ui-vcp-pink: #f06db5;
  --ui-vcp-glow: 0.36;
}
</style>

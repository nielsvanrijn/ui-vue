<script lang="ts">
export type ReviewPhase = 'writing' | 'reviewing' | 'done'

export interface ReviewRound {
  id: string
  /** What the writer did – shown on hover and read to screen readers */
  draft: string
  /** What the critic found, once the round is done */
  critique?: string
  /** The critic's score, 0–100 */
  score?: number
  phase?: ReviewPhase
}

export interface ReviewAgent {
  id: string
  name: string
  color?: string
}

// Spiral geometry in the 200×200 viewBox
const OUTER = 92
const INNER = 38
const RING_PAD = 6
const CORE = 29
const SEGMENTS = 48
const TRAIL = 10
// Length of one spark dot along the path; the trail runs fully off the end
const SPARK = 0.042
// Widths of the loading bars, as a share of the row
const SKELETON = [0.6, 0.64, 0.78, 0.58, 0.68, 0.72]

/** Half k of the spiral: k even is the writer on the right, k odd the critic on the left. `t0` to `t1` is the stretch of it */
function half(k: number, step: number, t0 = 0, t1 = 1) {
  const r0 = OUTER - (k * step) / 2
  const pts: string[] = []
  for (let i = 0; i <= SEGMENTS; i++) {
    const t = t0 + (t1 - t0) * i / SEGMENTS
    const a = (k + t) * Math.PI
    const r = r0 - (t * step) / 2
    pts.push(`${(100 + r * Math.sin(a)).toFixed(2)} ${(100 - r * Math.cos(a)).toFixed(2)}`)
  }
  const end = pts[pts.length - 1]!.split(' ').map(Number) as [number, number]
  return { d: `M${pts.join('L')}`, end }
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import GlintText from '../_shared/GlintText.vue'
import SelfReviewMark from './SelfReviewMark.vue'

const props = withDefaults(defineProps<{
  /** Oldest first – pass them again whenever a round starts, moves on or gets its score */
  rounds: ReviewRound[]
  writer?: ReviewAgent
  critic?: ReviewAgent
  /** The score a round needs to pass */
  threshold?: number
  /** One turn of the spiral each, 1 to 12 */
  maxRounds?: number
  /** What the loop works on, next to the title */
  task?: string
  title?: string
}>(), {
  writer: () => ({ id: 'writer', name: 'Writer' }),
  critic: () => ({ id: 'critic', name: 'Critic' }),
  threshold: 85,
  maxRounds: 5,
  title: 'Self-review',
})

const uid = useId()
const max = computed(() => Math.min(12, Math.max(1, Math.round(props.maxRounds))))
const step = computed(() => (OUTER - INNER) / max.value)
const shown = computed(() => props.rounds.slice(0, max.value))

const phaseOf = (r: ReviewRound): ReviewPhase => r.phase ?? 'done'
const passes = (r: ReviewRound) => phaseOf(r) === 'done' && r.score != null && r.score >= props.threshold
const passedAt = computed(() => shown.value.findIndex(passes))
const rows = computed(() => (passedAt.value >= 0 ? shown.value.slice(0, passedAt.value + 1) : shown.value))
const last = computed(() => rows.value[rows.value.length - 1])
const passed = computed(() => passedAt.value >= 0)
const finished = computed(() => passed.value || (rows.value.length >= max.value && last.value != null && phaseOf(last.value) === 'done'))

const status = computed(() => {
  const n = rows.value.length
  if (!last.value) return 'Waiting to start'
  if (passed.value) return `Passed in ${n} ${n === 1 ? 'round' : 'rounds'}`
  if (finished.value) return `Stopped after ${n} ${n === 1 ? 'round' : 'rounds'}`
  const p = phaseOf(last.value)
  return `Round ${n} · ${p === 'writing' ? 'Writing' : p === 'reviewing' ? 'Reviewing' : 'Revising'}`
})

const writerColor = computed(() => props.writer.color ?? 'var(--srl-writer)')
const criticColor = computed(() => props.critic.color ?? 'var(--srl-critic)')

const scoreBefore = (i: number) => {
  for (let j = i - 1; j >= 0; j--) {
    const s = rows.value[j]!.score
    if (phaseOf(rows.value[j]!) === 'done' && s != null) return s
  }
  return null
}

/* ---------- Spiral ---------- */

const halves = computed(() => {
  const out: { key: string, d: string, end: [number, number], color: string, running: boolean }[] = []
  rows.value.forEach((r, i) => {
    const p = phaseOf(r)
    const w = half(2 * i, step.value)
    out.push({ key: `${r.id}-w`, ...w, color: writerColor.value, running: p === 'writing' })
    if (p === 'writing') return
    const c = half(2 * i + 1, step.value)
    out.push({ key: `${r.id}-c`, ...c, color: criticColor.value, running: p === 'reviewing' })
  })
  return out
})

const rings = computed(() => Array.from({ length: max.value }, (_, k) => OUTER + RING_PAD - k * step.value))
const doneCount = computed(() => rows.value.filter(r => phaseOf(r) === 'done').length)
const passLine = computed(() => {
  if (!passed.value) return null
  const end = half(2 * passedAt.value + 1, step.value).end
  return `M100 ${end[1].toFixed(2)}L100 ${100 - CORE}`
})

/**
 * The spark of the half at work is a still drawing just before its start, turned along the half: the spiral shrinks evenly,
 * so turning and scaling it keeps it on the line.
 */
const spark = computed(() => {
  const k = halves.value.findIndex(h => h.running)
  if (k < 0) return null
  const r = (t: number) => OUTER - ((k + t) * step.value) / 2
  return {
    key: halves.value[k]!.key,
    color: halves.value[k]!.color,
    left: k % 2 === 1,
    scale: r(1 + TRAIL * SPARK) / r(0),
    dots: Array.from({ length: TRAIL }, (_, i) => half(k, step.value, -(i + 1) * SPARK, -i * SPARK).d),
  }
})

/* ---------- Score in the middle ---------- */

const target = computed(() => {
  for (let i = rows.value.length - 1; i >= 0; i--) {
    const r = rows.value[i]!
    if (phaseOf(r) === 'done' && r.score != null) return Math.round(r.score)
  }
  return null
})
const display = ref<number | null>(target.value)
let raf = 0

watch(target, (to, from) => {
  cancelAnimationFrame(raf)
  if (to == null || typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    display.value = to
    return
  }
  const start = from ?? 0
  const t0 = performance.now()
  const tick = (now: number) => {
    const t = Math.min(1, (now - t0) / 700)
    display.value = Math.round(start + (to - start) * (1 - (1 - t) ** 3))
    if (t < 1) raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
})
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <section class="srl @container rounded-xl" :aria-label="title">
    <header class="flex items-start gap-2 px-4 pt-3">
      <span class="srl-strong shrink-0 text-[13px] leading-6 font-medium">{{ title }}</span>
      <span v-if="task" class="srl-muted srl-task min-w-0 flex-1 truncate text-[13px] leading-6">{{ task }}</span>
      <span v-else class="flex-1" />
      <span
        role="status"
        class="srl-status mt-px shrink-0 text-xs leading-6 tabular-nums"
        :data-tone="passed ? 'pass' : finished ? 'stop' : last ? 'run' : undefined"
      ><GlintText inline v-if="!passed && !finished && last">{{ status }}</GlintText><template v-else>{{ status }}</template></span>
    </header>

    <div class="srl-body flex items-center gap-6 px-4 pt-3 pb-4">
      <div class="srl-spiral relative size-[196px] shrink-0" aria-hidden="true">
        <svg viewBox="0 0 200 200" class="size-full overflow-visible">
          <defs>
            <linearGradient :id="`${uid}-plain`" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style="stop-color: var(--srl-disc-top)" />
              <stop offset="0.42" style="stop-color: var(--srl-bg)" />
            </linearGradient>
            <linearGradient :id="`${uid}-lit`" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style="stop-color: var(--srl-disc-lit)" />
              <stop offset="0.42" style="stop-color: var(--srl-bg)" />
            </linearGradient>
            <linearGradient :id="`${uid}-pass`" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style="stop-color: var(--srl-disc-pass)" />
              <stop offset="0.42" style="stop-color: var(--srl-disc-pass-low)" />
            </linearGradient>
            <linearGradient :id="`${uid}-edge`" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style="stop-color: var(--srl-edge)" />
              <stop offset="0.3" style="stop-color: var(--srl-edge); stop-opacity: 0" />
            </linearGradient>
          </defs>

          <g
            v-for="(r, k) in rings"
            :key="`ring-${k}`"
            class="srl-disc"
            :style="{ opacity: passed && k > passedAt ? 0.55 : 1 }"
          >
            <circle cx="100" cy="100" :r="r" :fill="`url(#${uid}-${k < doneCount ? 'lit' : 'plain'})`" class="srl-disc-rim" />
            <circle cx="100" cy="100" :r="r - 0.5" fill="none" :stroke="`url(#${uid}-edge)`" stroke-width="1" />
          </g>

          <template v-for="h in halves" :key="h.key">
            <path v-if="!h.running" :d="h.d" pathLength="1" class="srl-arc" :style="{ stroke: h.color }" />
          </template>
          <template v-for="h in halves" :key="`${h.key}-spark`">
            <g v-if="!h.running" class="srl-spark" :style="{ '--srl-glow': h.color }">
              <path
                v-for="i in TRAIL"
                :key="i"
                :d="h.d"
                pathLength="1"
                class="srl-spark-once"
                :style="{ stroke: h.color, strokeOpacity: 1 - (i - 1) / TRAIL, '--srl-from': i * SPARK, '--srl-to': -1 - (TRAIL - i) * SPARK }"
              />
            </g>
          </template>
        </svg>
        <div v-if="spark" :key="spark.key" class="srl-orbit absolute inset-0" :data-left="spark.left || undefined">
          <svg viewBox="0 0 200 200" class="srl-spark size-full overflow-visible" :style="{ '--srl-glow': spark.color, '--srl-scale': spark.scale.toFixed(4) }">
            <path v-for="(d, i) in spark.dots" :key="i" :d="d" :style="{ stroke: spark.color, strokeOpacity: 1 - i / TRAIL }" />
          </svg>
        </div>
        <svg viewBox="0 0 200 200" class="absolute inset-0 size-full overflow-visible">
          <path v-if="passLine" :d="passLine" pathLength="1" class="srl-arc srl-pass-line" />
          <template v-for="h in halves" :key="`${h.key}-dot`">
            <circle v-if="!h.running" :cx="h.end[0]" :cy="h.end[1]" r="3.5" class="srl-dot" :style="{ fill: h.color, transformOrigin: `${h.end[0]}px ${h.end[1]}px` }" />
          </template>

          <g class="srl-disc">
            <circle cx="100" cy="100" :r="CORE" :fill="`url(#${uid}-${passed ? 'pass' : 'plain'})`" class="srl-disc-rim" />
            <circle cx="100" cy="100" :r="CORE - 0.5" fill="none" :stroke="`url(#${uid}-edge)`" stroke-width="1" />
          </g>
        </svg>
        <div class="absolute inset-0 flex flex-col items-center justify-center" :data-pass="passed || undefined">
          <b class="srl-score text-[22px] leading-6 font-medium tabular-nums">{{ display ?? '–' }}</b>
          <small class="srl-score-label text-[9.5px] tabular-nums leading-[13px]">{{ passed ? 'Passed' : `Pass ${threshold}` }}</small>
        </div>
      </div>

      <div class="srl-layer min-w-0 flex-1 rounded-xl p-1">
        <p class="flex items-center gap-3.5 px-2 pt-0.5">
          <span class="flex items-center gap-[5px]">
            <SelfReviewMark :id="writer.id" :color="writerColor" :working="last && !finished && phaseOf(last) === 'writing'" />
            <span class="srl-text text-xs leading-5 font-medium">{{ writer.name }}</span>
          </span>
          <span class="flex items-center gap-[5px]">
            <SelfReviewMark :id="critic.id" :color="criticColor" :working="last && !finished && phaseOf(last) === 'reviewing'" />
            <span class="srl-text text-xs leading-5 font-medium">{{ critic.name }}</span>
          </span>
        </p>
        <ol aria-label="Rounds" class="mt-0.5 flex flex-col gap-px">
          <li
            v-for="(r, i) in rows"
            :key="r.id"
            class="srl-row srl-in flex h-[30px] items-center gap-2 rounded-lg px-[9px]"
            :data-current="i === rows.length - 1 || undefined"
            :title="r.draft"
          >
            <svg viewBox="0 0 16 16" class="size-[15px] shrink-0" :class="phaseOf(r) !== 'done' && 'srl-ring-turn'" aria-hidden="true">
              <circle cx="8" cy="8" r="6" fill="none" class="srl-ring-track" stroke-width="2" />
              <circle
                v-if="phaseOf(r) === 'done'"
                cx="8" cy="8" r="6" fill="none" stroke-width="2" pathLength="100" stroke-linecap="round"
                class="srl-ring-fill"
                :style="{ stroke: passes(r) ? 'var(--srl-pass-line)' : criticColor, strokeDashoffset: 100 - Math.max(0, Math.min(100, r.score ?? 0)) }"
              />
              <circle
                v-else
                cx="8" cy="8" r="6" fill="none" stroke-width="2" pathLength="100" stroke-linecap="round"
                stroke-dasharray="25 100"
                :style="{ stroke: phaseOf(r) === 'writing' ? writerColor : criticColor }"
              />
            </svg>
            <span class="sr-only">Round {{ i + 1 }}. {{ r.draft }}.</span>
            <template v-if="phaseOf(r) === 'done'">
              <span class="srl-text srl-in min-w-0 flex-1 truncate text-[13px] leading-5">{{ r.critique }}</span>
              <span class="srl-in flex shrink-0 items-baseline gap-1.5 tabular-nums">
                <small v-if="r.score != null && scoreBefore(i) != null" class="srl-delta text-[11.5px] leading-5" :data-down="r.score < scoreBefore(i)! || undefined">
                  {{ r.score >= scoreBefore(i)! ? '+' : '−' }}{{ Math.abs(Math.round(r.score - scoreBefore(i)!)) }}
                </small>
                <b class="srl-text min-w-[18px] text-right text-[13px] leading-5 font-medium" :data-pass="passes(r) || undefined">
                  {{ r.score != null ? Math.round(r.score) : '–' }}<span class="sr-only"> of 100{{ passes(r) ? ', passed' : '' }}</span>
                </b>
              </span>
            </template>
            <GlintText inline v-else class="srl-shine min-w-0 flex-1 text-[13px] leading-5">{{ phaseOf(r) === 'writing' ? 'Writing' : 'Reviewing' }} draft {{ i + 1 }}</GlintText>
          </li>
          <li
            v-for="k in max - rows.length"
            :key="`wait-${k}`"
            class="srl-row flex h-[30px] items-center rounded-lg px-[9px]"
            aria-hidden="true"
          >
            <span
              class="srl-skeleton ml-6 block max-w-[calc(100%-24px)] h-[7px] rounded"
              :data-still="finished || undefined"
              :style="{ width: `${SKELETON[(rows.length + k - 1) % SKELETON.length]! * 100}%` }"
            />
          </li>
        </ol>
      </div>
    </div>
  </section>
</template>

<style>
.srl {
  --srl-bg: #fff;
  --srl-ring: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --srl-strong: #000;
  --srl-text: rgba(0, 0, 0, 0.88);
  --srl-muted: rgba(0, 0, 0, 0.45);
  --srl-track: rgba(0, 0, 0, 0.07);
  --srl-sheen: rgba(255, 255, 255, 0.7);
  --srl-writer: rgba(0, 96, 226, 0.78);
  --srl-critic: #8b5cf6;
  --srl-layer: #f7f7f8;
  --srl-pass: rgb(31, 138, 59);
  --srl-pass-line: rgb(47, 178, 76);
  --srl-disc-top: #f2f2f2;
  --srl-disc-lit: rgba(234, 236, 253, 0.986);
  --srl-disc-pass: #d1eed8;
  --srl-disc-pass-low: #f0f9f2;
  --srl-disc-stroke: rgba(0, 0, 0, 0.05);
  --srl-disc-shadow: rgba(0, 0, 0, 0.04);
  --srl-edge: #fff;
  background: var(--srl-bg);
  box-shadow: var(--srl-ring);
  color: var(--srl-text);
}
.dark .srl, [data-theme='dark'] .srl {
  --srl-bg: #1c1c1f;
  --srl-ring: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --srl-strong: #fff;
  --srl-text: rgba(255, 255, 255, 0.9);
  --srl-muted: rgba(255, 255, 255, 0.45);
  --srl-track: rgba(255, 255, 255, 0.09);
  --srl-sheen: rgba(255, 255, 255, 0.06);
  --srl-writer: rgba(77, 141, 255, 0.85);
  --srl-layer: rgba(255, 255, 255, 0.04);
  --srl-pass: rgb(74, 222, 128);
  --srl-pass-line: rgb(74, 222, 128);
  --srl-disc-top: #2c2c2f;
  --srl-disc-lit: rgba(45, 46, 76, 0.984);
  --srl-disc-pass: #274a36;
  --srl-disc-pass-low: #202b27;
  --srl-disc-stroke: rgba(255, 255, 255, 0.06);
  --srl-disc-shadow: rgba(0, 0, 0, 0.3);
  --srl-edge: rgba(255, 255, 255, 0.14);
}
.srl-strong { color: var(--srl-strong); }
.srl-text { color: var(--srl-text); }
.srl-muted { color: var(--srl-muted); }
.srl-layer { background: var(--srl-layer); }

.srl-status { color: var(--srl-muted); }
.srl-status[data-tone='pass'] { color: var(--srl-pass); }
.srl .glint { --glint-band: 0.6; --glint-edge: 10%; --glint-ms: 1100ms; vertical-align: top; }
.srl-shine { color: var(--srl-muted); }

.srl-disc { filter: drop-shadow(0 -1px 2px var(--srl-disc-shadow)); transition: opacity 0.4s; }
.srl-disc-rim { stroke: var(--srl-disc-stroke); stroke-width: 0.5; }

.srl-arc {
  fill: none;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-dasharray: 1 1;
  animation: srl-draw 0.64s cubic-bezier(0.45, 0, 0.25, 1) backwards;
}
.srl-pass-line { stroke: var(--srl-pass-line); animation-duration: 0.42s; animation-delay: 0.12s; }
@keyframes srl-draw {
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
}
.srl-spark { filter: blur(0.4px) drop-shadow(0 0 2.5px var(--srl-glow)); }
.srl-spark path {
  fill: none;
  stroke-width: 2.5;
  stroke-linecap: round;
}
/* Shows the spark on its own side only, with room for its round end and glow */
.srl-orbit { clip-path: inset(-6px -6px -6px calc(50% - 2px)); }
.srl-orbit[data-left] { clip-path: inset(-6px calc(50% - 2px) -6px -6px); }
.srl-orbit > svg { animation: srl-orbit 1.5s cubic-bezier(0.45, 0, 0.55, 1) infinite; }
@keyframes srl-orbit { to { transform: rotate(255.6deg) scale(var(--srl-scale)); } }
.srl-spark .srl-spark-once { stroke-dasharray: 0.042 3; stroke-dashoffset: calc(var(--srl-from) * 1px); animation: srl-spark-once 0.864s cubic-bezier(0.45, 0, 0.25, 1) both; }
@keyframes srl-spark-once {
  from { stroke-dashoffset: calc(var(--srl-from) * 1px); }
  to { stroke-dashoffset: calc(var(--srl-to) * 1px); }
}
.srl-dot {
  stroke: var(--srl-bg);
  stroke-width: 2;
  animation: srl-pop 0.22s cubic-bezier(0.32, 0.72, 0.24, 1) 0.544s backwards;
}
@keyframes srl-pop {
  from { opacity: 0; transform: scale(0.3); }
  to { opacity: 1; transform: scale(1); }
}

.srl-score { color: var(--srl-strong); letter-spacing: -0.02em; }
.srl-score-label { color: var(--srl-muted); letter-spacing: 0.01em; }
[data-pass] > .srl-score, [data-pass] > .srl-score-label { color: var(--srl-pass); }

.srl-row { transition: background-color 0.2s, box-shadow 0.2s; }
.srl-row[data-current] { background: var(--srl-bg); box-shadow: var(--srl-ring); }
.srl-ring-track { stroke: var(--srl-track); }
.srl-ring-fill {
  stroke-dasharray: 100 100;
  transform: rotate(-90deg);
  transform-origin: 8px 8px;
  animation: srl-fill 0.7s cubic-bezier(0.32, 0.72, 0.24, 1) backwards;
}
@keyframes srl-fill { from { stroke-dashoffset: 100; } }
.srl-ring-turn { animation: srl-turn 0.9s linear infinite; }
@keyframes srl-turn {
  from { transform: rotate(-90deg); }
  to { transform: rotate(270deg); }
}
.srl-delta { color: var(--srl-pass); }
.srl-delta[data-down] { color: var(--srl-muted); }
b[data-pass].srl-text { color: var(--srl-pass); }
.srl-in { animation: srl-in 0.3s cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
@keyframes srl-in {
  from { opacity: 0; filter: blur(4px); transform: translateY(3px); }
}

.srl-skeleton {
  position: relative;
  overflow: hidden;
  background: var(--srl-track);
}
.srl-skeleton::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, var(--srl-sheen), transparent);
  translate: -100%;
  animation: srl-sweep 1.6s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}
.srl-skeleton[data-still] { opacity: 0.45; }
@keyframes srl-sweep {
  from { translate: -100%; }
  60%, to { translate: 100%; }
}

@container (max-width: 500px) {
  .srl-body { flex-direction: column; align-items: stretch; }
  .srl-spiral { align-self: center; }
  .srl-task { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .srl *, .srl *::after { animation: none !important; transition: none !important; }
  .srl-spark { display: none; }
}
</style>

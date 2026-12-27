<script lang="ts">
import type { FireworksEngine } from '../../effects/fireworks/Fireworks.vue'

type Point = [number, number]
const between = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

/** A rounded hexagon in a 200×200 box, drawn clockwise from its top so it can double as a progress track */
function hexagon(radius: number, corner: number) {
  const v = Array.from({ length: 6 }, (_, i): Point => {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2
    return [100 + radius * Math.cos(a), 100 + radius * Math.sin(a)]
  })
  const t = corner / radius
  const into = (i: number) => between(v[i]!, v[(i + 5) % 6]!, t)
  const out = (i: number) => between(v[i]!, v[(i + 1) % 6]!, t)
  const f = (p: Point) => p.map(n => n.toFixed(2)).join(' ')
  const top = between(between(into(0), v[0]!, 0.5), between(v[0]!, out(0), 0.5), 0.5)
  const sides = [1, 2, 3, 4, 5].map(i => `L${f(into(i))}Q${f(v[i]!)} ${f(out(i))}`).join('')
  return `M${f(top)}Q${f(between(v[0]!, out(0), 0.5))} ${f(out(0))}${sides}L${f(into(0))}Q${f(between(into(0), v[0]!, 0.5))} ${f(top)}Z`
}

/** Engines that leave the element alone; `colour-wave` lights its box, which a hexagon doesn't fill */
const ENGINES: FireworksEngine[] = ['peony', 'chrysanthemum', 'willow']

const TRACK = hexagon(92, 26)
const FACE = hexagon(76, 21)
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import Fireworks from '../../effects/fireworks/Fireworks.vue'
import type { FireworksBurst, FireworksOrigin } from '../../effects/fireworks/useFireworks'

const props = withDefaults(defineProps<{
  level: number
  /** Points earned within this level */
  xp: number
  /** Points this level takes */
  goal: number
  /** Name of the level */
  title?: string
  /** Word above the number */
  label?: string
  unit?: string
  /** Any CSS colour for the badge and the fireworks */
  color?: string
  /** Colours of the level-up shells; defaults to `color` with gold and white-hot neighbours */
  palette?: string[]
  /** `random` picks a new one per burst from those that suit the hexagon */
  engine?: FireworksEngine | 'random'
  /** Room in px around the badge for the fireworks */
  spread?: number
}>(), {
  title: undefined,
  label: 'Level',
  unit: 'XP',
  color: 'var(--ui-primary)',
  palette: undefined,
  engine: 'random',
  spread: 210,
})

const emit = defineEmits<{
  /** The new level is revealed, as the fireworks launch */
  levelup: [level: number]
}>()

defineSlots<{
  /** Under the badge once a level is reached, until the next gain, e.g. what it unlocked */
  reward?: (props: { level: number }) => unknown
}>()

// What is on screen; it runs after the props
const level = ref(props.level)
const title = ref(props.title)
const goal = ref(props.goal)
const xp = ref(props.xp)
const progress = ref(fraction())
const phase = ref<'idle' | 'filling' | 'up'>('idle')
const rewarded = ref(false)
const gain = ref<{ id: number, amount: number, left: string, top: string }>()
const announcement = ref('')

const palette = computed(() => props.palette ?? [props.color, 'var(--ui-warning)', 'var(--color-fuchsia-500, #d946ef)', 'var(--color-cyan-400, #22d3ee)'])
const number = new Intl.NumberFormat('en')

const fireworks = useTemplateRef<InstanceType<typeof Fireworks>>('fireworks')
const track = useTemplateRef<SVGPathElement>('track')
const pad = useTemplateRef<HTMLElement>('pad')

const engine = ref<FireworksEngine>(ENGINES[0]!)
async function fire(origin: FireworksOrigin | undefined, burst: FireworksBurst) {
  const pool = ENGINES.filter(name => name !== engine.value)
  engine.value = props.engine === 'random' ? pool[Math.floor(Math.random() * pool.length)]! : props.engine
  // The wrapper reads its engine prop when it fires
  await nextTick()
  fireworks.value?.trigger(origin, burst)
}

function fraction() {
  return props.goal > 0 ? Math.max(0, Math.min(1, props.xp / props.goal)) : 0
}

let run = 0
let raf = 0
let timer: ReturnType<typeof setTimeout> | undefined
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Moves the ring and the count together; the promise is left pending when a newer change takes over */
function tween(toProgress: number, toXp: number, ms: number) {
  cancelAnimationFrame(raf)
  const from = { progress: progress.value, xp: xp.value }
  return new Promise<void>((resolve) => {
    const start = performance.now()
    const step = (now: number) => {
      const t = ms ? Math.min(1, Math.max(0, now - start) / ms) : 1
      const e = 1 - (1 - t) ** 3
      progress.value = from.progress + (toProgress - from.progress) * e
      xp.value = Math.round(from.xp + (toXp - from.xp) * e)
      if (t < 1) raf = requestAnimationFrame(step)
      else resolve()
    }
    step(start)
  })
}

const wait = (ms: number) => new Promise<void>((resolve) => {
  clearTimeout(timer)
  timer = setTimeout(resolve, ms)
})

/** The leading end of the ring, in the 200×200 box and on screen */
function tip() {
  const path = track.value
  const matrix = path?.getScreenCTM()
  if (!path || !matrix) return
  const p = path.getPointAtLength(path.getTotalLength() * progress.value)
  return { box: p, screen: p.matrixTransform(matrix) }
}

async function levelUp(id: number) {
  phase.value = 'filling'
  rewarded.value = false
  await tween(1, goal.value, calm() ? 0 : 650)
  if (id !== run) return
  phase.value = 'up'
  level.value = props.level
  title.value = props.title
  announcement.value = `${props.label} ${props.level}${props.title ? `, ${props.title}` : ''}`
  void fire(undefined, { preset: 'celebrate', intensity: 1.4, target: pad.value ?? undefined })
  emit('levelup', props.level)
  await wait(1100)
  if (id !== run) return
  rewarded.value = true
  goal.value = props.goal
  xp.value = 0
  await tween(fraction(), props.xp, calm() ? 0 : 900)
  if (id === run) phase.value = 'idle'
}

async function earn(id: number, amount: number) {
  phase.value = 'idle'
  goal.value = props.goal
  title.value = props.title
  level.value = props.level
  if (amount > 0) rewarded.value = false
  await tween(fraction(), props.xp, calm() ? 0 : 600)
  if (id !== run || amount <= 0) return
  const at = tip()
  if (!at) return
  gain.value = { id, amount, left: `${at.box.x / 2}%`, top: `${at.box.y / 2}%` }
  void fire(at.screen, { preset: 'pop', intensity: 1.8 })
}

watch(() => [props.level, props.xp, props.goal] as const, async ([toLevel, toXp], [, fromXp, fromGoal]) => {
  const id = ++run
  await nextTick()
  if (toLevel > level.value) void levelUp(id)
  else void earn(id, toLevel === level.value && props.goal === fromGoal ? toXp - fromXp : 0)
})

onBeforeUnmount(() => {
  run++
  cancelAnimationFrame(raf)
  clearTimeout(timer)
})
</script>

<template>
  <div class="lbb flex flex-col items-center" :data-phase="phase" :style="{ '--lbb-color': color }">
    <Fireworks ref="fireworks" :color="color" :palette="palette" :spread="spread" :engine="engine">
      <div
        class="lbb-badge relative size-44"
        role="progressbar"
        aria-valuemin="0"
        :aria-valuemax="goal"
        :aria-valuenow="xp"
        :aria-label="`${label} ${level}`"
        :aria-valuetext="`${number.format(xp)} of ${number.format(goal)} ${unit}`"
      >
        <span class="lbb-halo absolute inset-0" aria-hidden="true" />
        <!-- Wider than the badge, so the shells have room side by side -->
        <span ref="pad" class="pointer-events-none absolute -inset-x-11 top-[12%] bottom-0" aria-hidden="true" />
        <svg viewBox="0 0 200 200" class="absolute inset-0 size-full overflow-visible" fill="none" aria-hidden="true">
          <path :d="FACE" class="lbb-face" />
          <path ref="track" :d="TRACK" class="lbb-track" stroke-width="9" />
          <path :d="TRACK" class="lbb-ring" stroke-width="9" stroke-linecap="round" pathLength="1" :stroke-dasharray="`${progress} 2`" :opacity="progress > 0.002 ? 1 : 0" />
        </svg>
        <div class="absolute inset-0 flex flex-col items-center justify-center pb-1" aria-hidden="true">
          <span class="text-[13px]/4 font-medium text-white/75">{{ label }}</span>
          <span class="lbb-window relative grid h-15 min-w-24 place-items-center overflow-hidden">
            <Transition name="lbb-roll">
              <span :key="level" class="col-start-1 row-start-1 text-[56px]/15 font-semibold tracking-tight tabular-nums text-white">{{ level }}</span>
            </Transition>
          </span>
        </div>
        <span
          v-if="gain"
          :key="gain.id"
          class="lbb-gain pointer-events-none absolute z-20 rounded-full bg-inverted px-2 py-0.5 text-xs font-semibold whitespace-nowrap tabular-nums text-inverted"
          :style="{ left: gain.left, top: gain.top }"
          aria-hidden="true"
        >+{{ number.format(gain.amount) }}</span>
      </div>
    </Fireworks>

    <p v-if="title" class="mt-5 text-xl font-semibold tracking-tight text-highlighted">{{ title }}</p>
    <p class="mt-1 text-sm tabular-nums text-muted">
      <span class="font-medium text-default">{{ number.format(xp) }}</span> / {{ number.format(goal) }} {{ unit }}
    </p>
    <div v-if="$slots.reward" class="mt-4 flex min-h-8 items-center justify-center">
      <Transition name="lbb-reward">
        <div v-if="rewarded">
          <slot name="reward" :level="level" />
        </div>
      </Transition>
    </div>
    <span class="sr-only" role="status">{{ announcement }}</span>
  </div>
</template>

<style>
.lbb-face {
  fill: color-mix(in oklab, var(--lbb-color), black 22%);
  stroke: color-mix(in oklab, var(--lbb-color), white 22%);
  stroke-width: 1.5;
}

.lbb-track {
  stroke: color-mix(in oklab, var(--lbb-color) 20%, transparent);
}

.lbb-ring {
  stroke: var(--lbb-color);
}

.dark .lbb-ring {
  stroke: color-mix(in oklab, var(--lbb-color), white 18%);
}

.lbb-halo {
  background: radial-gradient(closest-side, color-mix(in oklab, var(--lbb-color) 55%, transparent), transparent);
  scale: 1.1;
  opacity: 0.25;
  transition: scale 0.9s, opacity 0.9s;
}

.lbb[data-phase='filling'] .lbb-badge {
  animation: lbb-brace 0.65s ease-in forwards;
}

.lbb[data-phase='up'] .lbb-badge {
  animation: lbb-burst 0.8s cubic-bezier(0.2, 1.4, 0.4, 1);
}

.lbb[data-phase='up'] .lbb-halo {
  scale: 1.7;
  opacity: 0.6;
  transition-duration: 0.12s;
}

.lbb-window {
  mask-image: linear-gradient(transparent, black 14%, black 86%, transparent);
}

.lbb-roll-enter-active,
.lbb-roll-leave-active {
  transition: translate 0.7s cubic-bezier(0.25, 1.2, 0.4, 1), opacity 0.3s;
}

.lbb-roll-enter-from { translate: 0 100%; opacity: 0; }
.lbb-roll-leave-to { translate: 0 -100%; opacity: 0; }

.lbb-reward-enter-active { transition: translate 0.5s cubic-bezier(0.25, 1.3, 0.45, 1), opacity 0.3s; }
.lbb-reward-leave-active { transition: opacity 0.15s; }
.lbb-reward-enter-from { translate: 0 10px; opacity: 0; }
.lbb-reward-leave-to { opacity: 0; }

.lbb-gain {
  translate: -50% -50%;
  animation: lbb-gain 1.3s cubic-bezier(0.2, 0.8, 0.3, 1) forwards;
}

@keyframes lbb-brace {
  to { scale: 0.93; }
}

@keyframes lbb-burst {
  from { scale: 0.93; }
  35% { scale: 1.09; }
}

@keyframes lbb-gain {
  from { opacity: 0; translate: -50% -50%; scale: 0.6; }
  20% { opacity: 1; translate: -50% -190%; scale: 1; }
  70% { opacity: 1; translate: -50% -230%; }
  to { opacity: 0; translate: -50% -260%; }
}

@media (prefers-reduced-motion: reduce) {
  .lbb .lbb-badge { animation: none; }
  .lbb .lbb-halo { transition: opacity 0.3s; scale: 1.1; }
  .lbb-roll-enter-active, .lbb-roll-leave-active, .lbb-reward-enter-active { transition: opacity 0.2s; }
  .lbb-roll-enter-from, .lbb-roll-leave-to, .lbb-reward-enter-from { translate: none; }
  .lbb-gain { animation-name: lbb-gain-calm; }
}

@keyframes lbb-gain-calm {
  0%, 70% { opacity: 1; translate: -50% -190%; }
  to { opacity: 0; translate: -50% -190%; }
}
</style>

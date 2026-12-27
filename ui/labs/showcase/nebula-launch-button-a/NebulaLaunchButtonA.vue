<script lang="ts">
/** Reports how far the work is (0–1) and, optionally, what it is doing */
export type LaunchReport = (progress: number, step?: string) => void
export type LaunchStatus = 'idle' | 'running' | 'done' | 'error'

const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import Nebula from '../../effects/nebula/Nebula.vue'

const props = withDefaults(defineProps<{
  /** The work behind the button; resolve to launch, reject to fail */
  action?: (report: LaunchReport) => Promise<unknown>
  label?: string
  /** Shown while running until the action reports a step */
  runningLabel?: string
  doneLabel?: string
  errorLabel?: string
  icon?: string
  doneIcon?: string
  errorIcon?: string
  /** Shortest run in ms, so the first swirl can reach the button before it blows */
  minDuration?: number
  /** Back to idle this many ms after launching or failing; 0 keeps the state until reset() */
  resetAfter?: number
  /** Any CSS colour for the gas; defaults to violet, rose, teal and gold */
  color?: string
  /** Brightness of the gas, 0–2 */
  intensity?: number
  /** Room in px round the button for the supernova */
  spread?: number
  disabled?: boolean
}>(), {
  action: undefined,
  label: 'Deploy',
  runningLabel: 'Deploying',
  doneLabel: 'Live',
  errorLabel: 'Failed, try again',
  icon: 'i-lucide-rocket',
  doneIcon: 'i-lucide-check',
  errorIcon: 'i-lucide-rotate-ccw',
  minDuration: 1700,
  resetAfter: 4000,
  color: undefined,
  intensity: 1.3,
  spread: 170,
  disabled: false,
})

const emit = defineEmits<{
  start: []
  done: [result: unknown]
  error: [reason: unknown]
}>()

const nebula = useTemplateRef<InstanceType<typeof Nebula>>('nebula')
const root = useTemplateRef<HTMLElement>('root')
const status = ref<LaunchStatus>('idle')
const progress = ref(0)
const step = ref('')

const running = computed(() => status.value === 'running')
const text = computed(() => ({
  idle: props.label,
  running: step.value || props.runningLabel,
  done: props.doneLabel,
  error: props.errorLabel,
})[status.value])
const glyph = computed(() => ({ idle: props.icon, running: '', done: props.doneIcon, error: props.errorIcon })[status.value])
const announcement = computed(() => status.value === 'idle' ? '' : text.value)
// In steps, so frequent reports don't restart the drift
const drift = computed(() => running.value ? 0.25 + Math.round(progress.value * 5) / 5 * 0.75 : 0)

let run = 0
let swirl: ReturnType<typeof setInterval> | undefined
let back: ReturnType<typeof setTimeout> | undefined

const pull = (intensity: number) => nebula.value?.trigger(undefined, { preset: 'collapse', intensity })

async function launch() {
  if (props.disabled || running.value) return
  const id = ++run
  clearTimeout(back)
  status.value = 'running'
  progress.value = 0
  step.value = ''
  emit('start')
  pull(props.intensity)
  // Near the end no new swirl starts, so nothing still falls in once it blows
  swirl = setInterval(() => {
    if (progress.value < 0.7) pull(props.intensity * 0.8)
  }, 2100)
  const report: LaunchReport = (value, label) => {
    if (id !== run) return
    progress.value = Math.min(1, Math.max(progress.value, value))
    if (label) step.value = label
  }
  try {
    const [result] = await Promise.all([props.action?.(report), wait(props.minDuration)])
    if (id !== run) return
    progress.value = 1
    settle('done')
    nebula.value?.trigger(centre(), { preset: 'supernova', intensity: Math.min(2, props.intensity * 1.4) })
    emit('done', result)
  }
  catch (reason) {
    if (id !== run) return
    settle('error')
    emit('error', reason)
  }
}

/** Without an origin the supernova would start under the last press */
function centre() {
  const box = root.value?.getBoundingClientRect()
  return box && { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}

function settle(to: LaunchStatus) {
  clearInterval(swirl)
  status.value = to
  if (props.resetAfter > 0) back = setTimeout(reset, props.resetAfter)
}

function reset() {
  run++
  clearInterval(swirl)
  clearTimeout(back)
  status.value = 'idle'
  progress.value = 0
}

onBeforeUnmount(reset)
defineExpose({ launch, reset, status })
</script>

<template>
  <span class="relative inline-flex">
    <Nebula ref="nebula" target="button" :drift="drift" :spread="spread" :color="color" :intensity="intensity" :disabled="disabled">
      <button
        ref="root"
        type="button"
        :disabled="disabled"
        :aria-disabled="running || undefined"
        :aria-busy="running"
        class="nla relative z-20 isolate inline-flex h-13 min-w-52 cursor-pointer items-center justify-center rounded-full px-7 text-[15px] font-medium text-white outline-offset-4 outline-(--ui-text-highlighted) focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50"
        :data-status="status"
        :style="{ '--nla-p': progress }"
        @click="launch"
      >
        <span class="nla-body absolute inset-0 -z-10 rounded-full" aria-hidden="true" />
        <span class="nla-flare absolute inset-0 -z-10 rounded-full" aria-hidden="true" />
        <span class="nla-rim absolute inset-0 -z-10 rounded-full" aria-hidden="true" />
        <Transition name="nla-swap" mode="out-in">
          <span :key="text" class="flex items-center gap-2.5 whitespace-nowrap">
            <UIcon v-if="glyph" :name="glyph" class="size-4.5 shrink-0" />
            <span v-else class="nla-core size-2 shrink-0 rounded-full" aria-hidden="true" />
            {{ text }}
          </span>
        </Transition>
      </button>
    </Nebula>
    <span class="sr-only" aria-live="polite">{{ announcement }}</span>
  </span>
</template>

<style>
@property --nla-p {
  syntax: '<number>';
  inherits: true;
  initial-value: 0;
}

@property --nla-turn {
  syntax: '<angle>';
  inherits: true;
  initial-value: 0deg;
}

.nla {
  --icon-stroke: 1.75;
  transition: --nla-p 0.6s ease-out, scale 0.35s cubic-bezier(0.3, 1.5, 0.5, 1);
}

.nla-body {
  background: radial-gradient(120% 180% at 50% -40%, #37304f, #15131f 55%, #0b0a12);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.16),
    inset 0 0 0 1px rgb(255 255 255 / 0.1),
    0 1px 2px rgb(0 0 0 / 0.3),
    0 10px 24px -10px rgb(20 12 50 / 0.5);
}

/* The rim fills clockwise with the progress */
.nla-rim {
  padding: 1.5px;
  background: conic-gradient(from var(--nla-turn), #966cff, #f454a0, #face8c, #34c8dc, #966cff);
  mask-image:
    conic-gradient(#000 calc(var(--nla-p) * 1turn), transparent calc(var(--nla-p) * 1turn + 14deg)),
    linear-gradient(#000 0 0),
    linear-gradient(#000 0 0);
  mask-clip: border-box, content-box, border-box;
  mask-composite: intersect, exclude, add;
  opacity: 0;
  transition: opacity 0.4s ease;
}

.nla:hover:not(:disabled) .nla-rim,
.nla:focus-visible .nla-rim {
  opacity: 0.85;
}

.nla[data-status='idle'] {
  --nla-p: 1 !important;
}

.nla[data-status='idle'] .nla-rim,
.nla[data-status='running'] .nla-rim {
  animation: nla-turn 5s linear infinite;
}

.nla[data-status='running'] {
  cursor: progress;
  scale: 0.96;
}

.nla[data-status='running'] .nla-rim,
.nla[data-status='done'] .nla-rim {
  opacity: 1;
}

.nla-flare {
  background: linear-gradient(100deg, #7a4dff, #d6409a 52%, #e88a4a);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.35);
  opacity: 0;
  transition: opacity 0.7s ease;
}

.nla[data-status='done'] .nla-flare {
  opacity: 1;
  transition-duration: 0.08s;
}

.nla[data-status='done'] .nla-flare::after {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: #fff6e4;
  opacity: 0;
  content: '';
  animation: nla-flash 0.6s ease-out;
}

.nla[data-status='done'] {
  animation: nla-kick 0.7s cubic-bezier(0.2, 0.9, 0.3, 1);
}

.nla[data-status='error'] .nla-body {
  box-shadow: inset 0 0 0 1.5px var(--ui-error), 0 1px 2px rgb(0 0 0 / 0.3);
}

.nla-core {
  background: #ffe9c4;
  box-shadow: 0 0 8px 2px rgb(250 206 140 / 0.8), 0 0 18px 5px rgb(244 84 160 / 0.5);
  animation: nla-pulse 1.05s ease-in-out infinite alternate;
}

.nla-swap-enter-active,
.nla-swap-leave-active {
  transition: opacity 0.16s ease, translate 0.2s ease, filter 0.16s ease;
}

.nla-swap-enter-from {
  opacity: 0;
  translate: 0 8px;
  filter: blur(3px);
}

.nla-swap-leave-to {
  opacity: 0;
  translate: 0 -8px;
  filter: blur(3px);
}

@keyframes nla-turn {
  to { --nla-turn: 360deg; }
}

@keyframes nla-pulse {
  from { scale: 0.7; }
  to { scale: 1.15; }
}

@keyframes nla-flash {
  from { opacity: 1; }
  to { opacity: 0; }
}

@keyframes nla-kick {
  0% { scale: 0.9; }
  28% { scale: 1.09; }
  100% { scale: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .nla,
  .nla *,
  .nla[data-status] .nla-rim,
  .nla[data-status='done'],
  .nla[data-status='done'] .nla-flare::after {
    animation: none;
    scale: none;
    transition-duration: 0.01s;
  }
}
</style>

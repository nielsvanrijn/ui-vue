<script lang="ts">
export type VoiceState = 'idle' | 'listening' | 'thinking' | 'answered'
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import InkSmoke from '../../effects/ink-smoke/InkSmoke.vue'

const props = withDefaults(defineProps<{
  /** How loud the voice is, 0–1; the smoke follows it while listening */
  level?: number
  /** What was heard so far */
  question?: string
  /** Shown once the state is `answered` */
  answer?: string
  greeting?: string
  /** Any CSS colour for the smoke */
  color?: string
  /** Text under the button per state */
  labels?: Record<VoiceState, string>
  disabled?: boolean
}>(), {
  level: 0,
  question: '',
  answer: '',
  greeting: 'What would you like to know?',
  color: 'var(--ui-text-muted)',
  labels: () => ({ idle: 'Tap to talk', listening: 'Listening', thinking: 'Thinking', answered: 'Tap to ask more' }),
  disabled: false,
})

const state = defineModel<VoiceState>('state', { default: 'idle' })

const smoke = useTemplateRef<InstanceType<typeof InkSmoke>>('smoke')
const orb = useTemplateRef<HTMLButtonElement>('orb')
const cloud = useTemplateRef<HTMLElement>('cloud')
const onScreen = useOnScreen(orb)
/** Round shapes, so the smoke starts out as a cloud: x, y and size as a share of the width */
const PUFFS = [[0.5, 0.34, 0.42], [0.27, 0.24, 0.32], [0.72, 0.2, 0.34], [0.42, 0.1, 0.26], [0.62, 0.44, 0.24]] as const

const puffs = () => [...cloud.value?.children ?? []] as HTMLElement[]

const words = computed(() => props.answer.split(/\s+/).filter(Boolean))
const drift = computed(() => ({ idle: 0.3, listening: 0.45 + 0.55 * Math.min(1, props.level), thinking: 0.5, answered: 0.22 })[state.value])

const icon = computed(() => ({ idle: 'i-lucide-mic', listening: 'i-lucide-square', thinking: 'i-lucide-x', answered: 'i-lucide-mic' })[state.value])
const action = computed(() => ({ idle: 'Start talking', listening: 'Stop and ask', thinking: 'Cancel', answered: 'Ask something else' })[state.value])

function press() {
  state.value = ({ idle: 'listening', listening: 'thinking', thinking: 'idle', answered: 'listening' } as const)[state.value]
}

let turning: ReturnType<typeof setInterval> | undefined
let timer: ReturnType<typeof setTimeout> | undefined
function halt() {
  clearInterval(turning)
  clearTimeout(timer)
}
onBeforeUnmount(halt)

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const curl = (intensity: number) => orb.value && smoke.value?.trigger(undefined, { preset: 'swirl', target: orb.value, intensity })

function release() {
  for (const el of puffs()) smoke.value?.end(el)
}

function enter(now: VoiceState) {
  halt()
  release()
  if (still()) return
  if (now === 'listening') curl(0.5)
  if (now === 'thinking') {
    // The smoke keeps winding round the button until there is an answer
    curl(1.1)
    turning = setInterval(() => onScreen.value && curl(1.1), 850)
  }
  if (now === 'answered' && orb.value) {
    // Empty shapes go up in smoke where the answer will be, and the words settle out of that
    const r = orb.value.getBoundingClientRect()
    for (const target of puffs()) smoke.value?.trigger({ x: r.left + r.width / 2, y: r.top }, { preset: 'vanish', target, intensity: 0.7 })
    timer = setTimeout(release, 1500)
  }
}

watch(state, enter, { flush: 'post' })
onMounted(() => state.value === 'thinking' && enter('thinking'))
</script>

<template>
  <section class="isv w-full max-w-104" :data-state="state" aria-label="Voice assistant">
    <InkSmoke ref="smoke" :color="color" :drift="disabled ? 0 : drift" :disabled="disabled" :spread="40" target=".isv-orb" class="isv-smoke flex! w-full">
      <div class="relative flex h-104 w-full flex-col items-center justify-end">
        <div class="relative z-20 flex w-full flex-1 flex-col items-center px-4 pt-14 text-center">
          <div ref="cloud" class="pointer-events-none absolute inset-x-4 top-16" aria-hidden="true">
            <i v-for="([x, y, d], i) in PUFFS" :key="i" class="absolute aspect-square -translate-1/2 rounded-full" :style="{ left: `${x * 100}%`, top: `${y * 340}px`, width: `${d * 100}%` }" />
          </div>
          <p v-if="state === 'idle'" key="greeting" class="isv-in text-2xl/8 font-semibold tracking-tight text-balance text-highlighted">
            {{ greeting }}
          </p>
          <template v-else>
            <p class="text-balance transition-[font-size,line-height,color] duration-500" :class="state === 'answered' ? 'text-sm/5 text-default' : 'min-h-8 text-xl/7 font-medium tracking-tight text-highlighted'" aria-live="off">
              {{ question || '…' }}
            </p>
            <p v-if="state === 'answered'" class="mt-3 text-xl/7.5 font-medium tracking-tight text-pretty text-highlighted" role="status">
              <template v-for="(w, i) in words" :key="i">
                <span class="isv-word" :style="{ '--isv-n': i }">{{ w }}</span>{{ ' ' }}
              </template>
            </p>
          </template>
        </div>

        <button
          ref="orb"
          type="button"
          class="isv-orb grid size-18 shrink-0 cursor-pointer place-items-center rounded-full"
          :style="{ '--isv-level': state === 'listening' ? Math.min(1, level).toFixed(3) : 0 }"
          :aria-label="action"
          :disabled="disabled"
          @click="press"
        >
          <UIcon :key="icon" :name="icon" class="isv-icon size-6" />
        </button>
        <p class="relative z-20 mt-5 text-sm/5 text-muted" role="status">
          {{ labels[state] }}
        </p>
      </div>
    </InkSmoke>
  </section>
</template>

<style>
.isv-orb {
  color: var(--ui-bg);
  background: var(--ui-text-highlighted);
  box-shadow: 0 0 0 calc(var(--isv-level) * 7px) color-mix(in oklab, var(--ui-text-highlighted) 16%, transparent), 0 14px 30px -14px rgb(0 0 0 / 0.5);
  transition: box-shadow 0.12s linear, scale 0.2s;
}

.isv-orb:active {
  scale: 0.95;
}

.isv-orb:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.isv-orb:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 4px;
}

/* Behind the answer the smoke steps back */
.isv-smoke > canvas {
  transition: opacity 0.8s;
}

[data-state='answered'] > .isv-smoke > canvas {
  opacity: 0.75;
}

.isv-icon {
  animation: isv-pop 0.3s cubic-bezier(0.3, 1.4, 0.5, 1);
}

.isv-in {
  animation: isv-settle 0.7s both cubic-bezier(0.2, 0.6, 0.2, 1);
}

.isv-word {
  display: inline-block;
  animation: isv-settle 0.95s both cubic-bezier(0.2, 0.6, 0.2, 1);
  animation-delay: calc(0.55s + var(--isv-n) * 0.055s);
}

@keyframes isv-settle {
  from { opacity: 0; filter: blur(9px); transform: translateY(12px); }
  to { opacity: 1; filter: blur(0); transform: none; }
}

@keyframes isv-pop {
  from { opacity: 0; scale: 0.6; }
}

@media (prefers-reduced-motion: reduce) {
  .isv-orb {
    transition: none;
  }

  .isv-icon,
  .isv-in,
  .isv-word {
    animation: none;
  }
}
</style>

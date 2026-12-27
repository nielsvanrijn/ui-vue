<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import Nebula from '../../effects/nebula/Nebula.vue'

const props = withDefaults(defineProps<{
  label?: string
  launchedLabel?: string
  icon?: string
  launchedIcon?: string
  /** Back to the start this many ms after launching; 0 keeps the launched state until reset() */
  resetAfter?: number
  /** Any CSS colour for the gas; defaults to violet, rose, teal and gold */
  color?: string
  /** Brightness of the gas, 0–2 */
  intensity?: number
  /** Nebula round the handle at rest, 0–1 */
  ambient?: number
  /** Room in px round the track for the supernova */
  spread?: number
  disabled?: boolean
}>(), {
  label: 'Slide to launch',
  launchedLabel: 'Launched',
  icon: 'i-lucide-rocket',
  launchedIcon: 'i-lucide-check',
  resetAfter: 4000,
  color: undefined,
  intensity: 1.3,
  ambient: 0.35,
  spread: 170,
  disabled: false,
})

const emit = defineEmits<{
  launch: []
  /** Let go before the end; `progress` is how far it got, 0–1 */
  cancel: [progress: number]
}>()

type Phase = 'idle' | 'sliding' | 'returning' | 'imploding' | 'launched'
const phase = ref<Phase>('idle')
const progress = ref(0)
const nebula = useTemplateRef<InstanceType<typeof Nebula>>('nebula')
const track = useTemplateRef<HTMLElement>('track')

const HANDLE = 64
const IMPLODE = 420

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const launched = computed(() => phase.value === 'launched')
// In steps, so sliding doesn't restart the drift every frame
const drift = computed(() => {
  if (props.disabled || launched.value) return 0
  return props.ambient + (1 - props.ambient) * Math.round(progress.value * 8) / 8
})

let raf = 0
const timers: ReturnType<typeof setTimeout>[] = []

function glide(to: number, duration: number, ease: (t: number) => number, then: () => void) {
  cancelAnimationFrame(raf)
  const from = progress.value
  const start = performance.now()
  const move = (now: number) => {
    const t = calm() ? 1 : clamp((now - start) / duration)
    progress.value = clamp(from + (to - from) * ease(t))
    if (t < 1) raf = requestAnimationFrame(move)
    else then()
  }
  raf = requestAnimationFrame(move)
}

function giveBack() {
  phase.value = 'returning'
  glide(0, 200 + 320 * progress.value, t => 1 - (1 - t) ** 3, () => {
    phase.value = 'idle'
  })
}

/** The track falls in on itself, then blows */
function finish() {
  cancelAnimationFrame(raf)
  progress.value = 1
  phase.value = 'imploding'
  timers.push(setTimeout(() => {
    const box = track.value?.getBoundingClientRect()
    if (box) nebula.value?.trigger({ x: box.left + box.width / 2, y: box.top + box.height / 2 }, { preset: 'supernova', intensity: Math.min(2, props.intensity * 1.45) })
    phase.value = 'launched'
    emit('launch')
    if (props.resetAfter > 0) timers.push(setTimeout(reset, props.resetAfter))
  }, calm() ? 0 : IMPLODE))
}

function reset() {
  timers.splice(0).forEach(clearTimeout)
  cancelAnimationFrame(raf)
  phase.value = 'idle'
  progress.value = 0
}

let press: { id: number, x: number, from: number } | undefined

function onDown(e: PointerEvent) {
  if (props.disabled || e.button !== 0 || phase.value === 'imploding' || launched.value) return
  cancelAnimationFrame(raf)
  press = { id: e.pointerId, x: e.clientX, from: progress.value }
  phase.value = 'sliding'
  const handle = e.currentTarget as HTMLElement
  handle.setPointerCapture(e.pointerId)
}

function onMove(e: PointerEvent) {
  if (!press || e.pointerId !== press.id || !track.value) return
  progress.value = clamp(press.from + (e.clientX - press.x) / (track.value.offsetWidth - HANDLE))
  if (progress.value >= 0.985) {
    press = undefined
    finish()
  }
}

function onUp() {
  if (!press) return
  press = undefined
  emit('cancel', progress.value)
  giveBack()
}

// Keyboards and screen readers can't drag: their click slides the handle, and Escape stops it
function onClick(e: MouseEvent) {
  if (e.detail !== 0 || props.disabled || phase.value !== 'idle') return
  phase.value = 'sliding'
  glide(1, 900, t => t * t * (3 - 2 * t), finish)
}

function onEscape() {
  if (phase.value !== 'sliding') return
  press = undefined
  emit('cancel', progress.value)
  giveBack()
}

onBeforeUnmount(reset)
defineExpose({ reset })
</script>

<template>
  <div class="nlb w-full max-w-88" :data-phase="phase" :class="{ 'opacity-50': disabled }">
    <Nebula ref="nebula" class="w-full" target=".nlb-fill" :drift="drift" :spread="spread" :color="color" :intensity="intensity" :disabled="disabled">
      <div ref="track" class="nlb-track relative mx-auto h-16 rounded-full" :style="{ '--nlb-p': progress }">
        <span class="nlb-label pointer-events-none absolute inset-0 flex items-center justify-center pl-10 text-[15px] font-medium" aria-hidden="true">
          <span class="nlb-shine">{{ label }}</span>
        </span>
        <span class="nlb-fill absolute inset-y-0 left-0 rounded-full" aria-hidden="true" />
        <button
          type="button"
          :aria-label="label"
          :disabled="disabled"
          :aria-disabled="launched || undefined"
          class="nlb-handle absolute z-20 top-1.5 flex size-13 touch-none items-center justify-center rounded-full outline-offset-3 outline-(--ui-text-highlighted) focus-visible:outline-2 disabled:cursor-not-allowed"
          @pointerdown="onDown"
          @pointermove="onMove"
          @pointerup="onUp"
          @pointercancel="onUp"
          @click="onClick"
          @keydown.esc="onEscape"
        >
          <UIcon :name="icon" class="size-5.5 rotate-45" />
        </button>
        <span class="nlb-done pointer-events-none absolute inset-0 z-20 flex items-center justify-center gap-2.5 text-[15px] font-medium whitespace-nowrap text-white" aria-hidden="true">
          <UIcon :name="launchedIcon" class="size-4.5" />
          {{ launchedLabel }}
        </span>
      </div>
    </Nebula>
    <span class="sr-only" aria-live="polite">{{ launched ? launchedLabel : '' }}</span>
  </div>
</template>

<style>
.nlb-track {
  width: 100%;
  background: var(--ui-bg-elevated);
  box-shadow: inset 0 1px 3px rgb(0 0 0 / 0.12), inset 0 0 0 1px var(--ui-border);
  transition: width 0.6s cubic-bezier(0.3, 1.35, 0.5, 1);
}

.nlb-label {
  opacity: calc(1 - var(--nlb-p) * 2.2);
  translate: calc(var(--nlb-p) * 28px) 0;
}

.nlb-shine {
  color: transparent;
  background: linear-gradient(100deg, var(--ui-text-muted) 40%, var(--ui-text-highlighted) 50%, var(--ui-text-muted) 60%) 100% 0 / 260% 100%;
  background-clip: text;
  animation: nlb-shine 3.6s ease-in-out infinite;
}

/* The slid part opens onto deep space */
.nlb-fill {
  width: calc(64px + var(--nlb-p) * (100% - 64px));
  background:
    radial-gradient(circle at 22px 18px, #fff 0 0.8px, transparent 1.4px) 0 0 / 118px 64px,
    radial-gradient(circle at 74px 44px, #ffd9a8 0 1px, transparent 1.7px) 0 0 / 118px 64px,
    radial-gradient(circle at 96px 14px, #cfc4ff 0 0.8px, transparent 1.4px) 0 0 / 118px 64px,
    radial-gradient(circle at 48px 36px, #a9ecf5 0 0.6px, transparent 1.2px) 0 0 / 87px 64px,
    linear-gradient(90deg, #0d0b1c, #241a52 60%, #4a2a7c);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.14);
}

.nlb-handle {
  --icon-stroke: 1.75;
  left: calc(6px + var(--nlb-p) * (100% - 64px));
  cursor: grab;
  color: #1a1430;
  background: radial-gradient(circle at 36% 28%, #fff, #ece8fb 60%, #c9c0ea);
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.4), 0 0 16px rgb(190 165 255 / 0.35);
  transition: scale 0.3s cubic-bezier(0.3, 1.5, 0.5, 1), opacity 0.2s ease;
}

.nlb-handle:hover:not(:disabled) {
  scale: 1.04;
}

.nlb[data-phase='sliding'] .nlb-handle {
  cursor: grabbing;
  scale: 0.95;
}

.nlb-done {
  opacity: 0;
  scale: 0.8;
}

.nlb[data-phase='imploding'] .nlb-track {
  width: 64px;
  transition: width 0.4s cubic-bezier(0.7, 0, 0.9, 0.5);
}

.nlb[data-phase='imploding'] .nlb-handle {
  scale: 0.5;
  background: #fff6e0;
  color: transparent;
  box-shadow: 0 0 22px 8px rgb(250 206 140 / 0.8), 0 0 50px 18px rgb(244 84 160 / 0.45);
  transition: scale 0.4s ease-in, background 0.3s ease, box-shadow 0.4s ease-in, color 0.2s ease;
}

.nlb[data-phase='launched'] .nlb-track {
  width: 176px;
}

.nlb[data-phase='launched'] .nlb-handle {
  opacity: 0;
  pointer-events: none;
  scale: 0.5;
  transition: none;
}

.nlb[data-phase='launched'] .nlb-fill {
  background: linear-gradient(100deg, #7a4dff, #d6409a 52%, #e88a4a);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.35);
  /* In front of the gas, so the pill stays clean on a light page */
  z-index: 15;
}

.nlb[data-phase='launched'] .nlb-fill::after {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: #fff6e4;
  opacity: 0;
  content: '';
  animation: nlb-flash 0.7s ease-out;
}

.nlb[data-phase='idle'] .nlb-fill {
  transition: width 0.6s cubic-bezier(0.3, 1.35, 0.5, 1);
}

.nlb[data-phase='launched'] .nlb-done {
  opacity: 1;
  scale: 1;
  transition: opacity 0.3s ease 0.15s, scale 0.5s cubic-bezier(0.3, 1.5, 0.5, 1) 0.15s;
}

@keyframes nlb-flash {
  from { opacity: 1; }
  to { opacity: 0; }
}

@keyframes nlb-shine {
  0%, 30% { background-position: 100% 0; }
  80%, 100% { background-position: 0% 0; }
}

@media (prefers-reduced-motion: reduce) {
  .nlb .nlb-track,
  .nlb .nlb-fill,
  .nlb .nlb-handle,
  .nlb .nlb-done {
    transition: none;
  }

  .nlb .nlb-fill::after {
    animation: none;
  }

  .nlb-shine {
    animation: none;
    background-position: 100% 0;
  }
}
</style>

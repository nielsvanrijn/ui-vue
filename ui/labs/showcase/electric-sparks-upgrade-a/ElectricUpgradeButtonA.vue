<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { levelOf } from '../../../device'
import { SPARKS_SUPPORT } from '../../effects/electric-sparks/support'
import { SPARKS_ENGINES, useElectric, type SparksEngine } from '../../effects/electric-sparks/useElectric'
import type { SparksOrigin } from '../../effects/electric-sparks/useSparks'

const props = withDefaults(defineProps<{
  label?: string
  /** Second line, e.g. the price */
  description?: string
  chargingLabel?: string
  chargingDescription?: string
  upgradedLabel?: string
  upgradedDescription?: string
  errorLabel?: string
  errorDescription?: string
  icon?: string
  upgradedIcon?: string
  errorIcon?: string
  /** The upgrade itself, e.g. the payment call; the charge holds until it settles, and a rejection shorts out */
  action?: () => Promise<unknown>
  /** Shortest time to charge, in ms */
  duration?: number
  /** Any CSS colour for the charge, the sparks and the upgraded face */
  color?: string
  /** Any CSS colour for the short circuit */
  errorColor?: string
  /** Electric engine; `random` picks another one for every attempt */
  engine?: SparksEngine | 'random'
  /** Fill the container's width */
  block?: boolean
  disabled?: boolean
}>(), {
  label: 'Upgrade to Pro',
  description: undefined,
  chargingLabel: 'Upgrading…',
  chargingDescription: 'Confirming your payment',
  upgradedLabel: 'You’re on Pro',
  upgradedDescription: 'Everything is unlocked',
  errorLabel: 'Payment declined',
  errorDescription: 'Nothing was charged. Try again',
  icon: 'i-lucide-zap',
  upgradedIcon: 'i-lucide-check',
  errorIcon: 'i-lucide-rotate-ccw',
  action: undefined,
  duration: 1300,
  color: 'var(--ui-primary)',
  errorColor: 'var(--ui-error)',
  engine: 'random',
  block: false,
  disabled: false,
})

const upgraded = defineModel<boolean>('upgraded', { default: false })

const emit = defineEmits<{
  /** Pressed: the charge begins */
  start: []
  /** The action resolved and the charge went off */
  upgrade: []
  error: [reason: unknown]
}>()

defineSlots<{
  /** Right-hand side of the idle face; an arrow by default */
  trailing?: () => unknown
}>()

/** Where the charge waits for the action to settle */
const HOLD_AT = 0.82

type Phase = 'idle' | 'charging' | 'error' | 'done'
const phase = ref<Phase>(upgraded.value ? 'done' : 'idle')
const level = ref(upgraded.value ? 1 : 0)

const button = useTemplateRef<HTMLButtonElement>('button')
const { trigger, setCharge, next, canvasRef, room } = useElectric(
  () => button.value,
  computed(() => ({ color: props.color })),
  computed(() => ({ engine: props.engine })),
)

const face = computed(() => ({
  idle: { label: props.label, description: props.description },
  charging: { label: props.chargingLabel, description: props.chargingDescription },
  error: { label: props.errorLabel, description: props.errorDescription },
  done: { label: props.upgradedLabel, description: props.upgradedDescription },
})[phase.value])

let raf = 0
let attempt = 0

function halt() {
  cancelAnimationFrame(raf)
  raf = 0
  setCharge(0)
}

function onClick(e: MouseEvent) {
  if (props.disabled || phase.value === 'charging' || phase.value === 'done') return
  // Keyboard clicks carry no position
  void start(e.detail ? { x: e.clientX, y: e.clientY } : undefined)
}

async function start(origin?: SparksOrigin) {
  const id = ++attempt
  next()
  phase.value = 'charging'
  level.value = 0
  emit('start')
  trigger(origin, { preset: 'burst', intensity: 0.45 })

  let settled = !props.action
  let last = performance.now()
  // A slow device fills the button in fewer steps, as each one restyles its whole face
  const gap = levelOf(SPARKS_SUPPORT) === 'full' ? 0 : 28
  const loop = (now: number) => {
    if (now - last < gap) return void (raf = requestAnimationFrame(loop))
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const pace = dt / (props.duration / 1000)
    level.value = settled ? Math.min(1, level.value + pace) : Math.min(HOLD_AT, level.value + pace * HOLD_AT)
    if (level.value >= 1) return discharge()
    setCharge(level.value ** 1.4)
    raf = requestAnimationFrame(loop)
  }
  raf = requestAnimationFrame(loop)

  try {
    await props.action?.()
    settled = true
  }
  catch (reason) {
    if (id === attempt && phase.value === 'charging') shortOut(reason)
  }
}

function discharge() {
  halt()
  level.value = 1
  phase.value = 'done'
  upgraded.value = true
  emit('upgrade')
  void nextTick(() => {
    trigger(undefined, { preset: 'trace', intensity: 1.8 })
    trigger(undefined, { preset: 'burst', intensity: 2 })
  })
}

function shortOut(reason: unknown) {
  halt()
  level.value = 0
  phase.value = 'error'
  trigger(undefined, { preset: 'jolt', color: props.errorColor, intensity: 1.3 })
  emit('error', reason)
}

// Set from outside: follow without the show
watch(upgraded, (on) => {
  if (on === (phase.value === 'done')) return
  attempt++
  halt()
  phase.value = on ? 'done' : 'idle'
  level.value = on ? 1 : 0
})

onBeforeUnmount(() => {
  attempt++
  cancelAnimationFrame(raf)
})
</script>

<template>
  <div class="relative" :class="block ? 'w-full' : 'inline-flex w-76 max-w-full'">
    <button
      ref="button"
      type="button"
      class="eub relative isolate flex w-full items-center gap-3 overflow-hidden rounded-2xl p-2.5 pe-4 text-start select-none focus-visible:outline-2 focus-visible:outline-offset-3 disabled:opacity-50"
      :class="[`eub-${phase}`, { 'eub-tremble': phase === 'charging' && level > 0.6 }]"
      :style="{ '--eub-color': color, '--eub-error': errorColor, '--eub-level': level }"
      :disabled="disabled"
      :aria-disabled="phase === 'charging' || phase === 'done' || undefined"
      :aria-busy="phase === 'charging' || undefined"
      @click="onClick"
    >
      <span class="eub-wash absolute inset-0 -z-10" aria-hidden="true" />

      <span class="eub-cell relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-[10px]" aria-hidden="true">
        <span class="eub-fuel absolute inset-0" />
        <Transition name="eub-icon">
          <UIcon v-if="phase === 'done'" :name="upgradedIcon" class="absolute size-5" />
          <UIcon v-else-if="phase === 'error'" :name="errorIcon" class="absolute size-5" />
          <UIcon v-else :name="icon" class="absolute size-5" />
        </Transition>
      </span>

      <span class="grid min-w-0 flex-1">
        <Transition name="eub-text">
          <span :key="phase" class="col-start-1 row-start-1 flex min-w-0 flex-col justify-center">
            <span class="truncate text-[15px]/5 font-semibold tracking-[-0.01em]">{{ face.label }}</span>
            <span v-if="face.description" class="eub-sub truncate text-[13px]/4.5">{{ face.description }}</span>
          </span>
        </Transition>
      </span>

      <span v-if="phase === 'idle'" class="shrink-0">
        <slot name="trailing">
          <UIcon name="i-lucide-arrow-right" class="eub-arrow block size-4.5 opacity-60" />
        </slot>
      </span>
    </button>

    <span class="sr-only" aria-live="polite">{{ phase === 'idle' ? '' : `${face.label}. ${face.description ?? ''}` }}</span>

    <canvas
      v-for="name in SPARKS_ENGINES"
      :key="name"
      :ref="canvasRef(name)"
      :data-engine="name"
      width="0"
      height="0"
      aria-hidden="true"
      class="pointer-events-none absolute z-10"
      :style="room(name)"
    />
  </div>
</template>

<style>
.eub {
  --eub-face: #18181b;
  --eub-ink: #fff;
  color: var(--eub-ink);
  background: var(--eub-face);
  outline-color: var(--eub-color);
  box-shadow:
    inset 0 0 0 1px rgb(255 255 255 / 0.08),
    inset 0 1px 0 rgb(255 255 255 / 0.12),
    0 1px 2px rgb(0 0 0 / 0.16),
    0 10px 24px -10px rgb(0 0 0 / 0.35);
  transition: scale 0.3s cubic-bezier(0.3, 1.5, 0.5, 1), background-color 0.35s, color 0.25s;
}

.dark .eub {
  --eub-face: #2c2c30;
}

.eub-idle:active,
.eub-error:active,
.eub-charging {
  scale: 0.98;
}

.eub-done {
  color: var(--ui-text-inverted);
  background: var(--eub-color);
  transition-duration: 0.3s, 0.08s, 0.08s;
}

/* Colour rises through the whole face while it charges */
.eub-wash {
  background: linear-gradient(90deg, color-mix(in oklab, var(--eub-color) 50%, transparent), color-mix(in oklab, var(--eub-color) 28%, transparent) 70%, transparent);
  opacity: 0;
  transform: scaleX(var(--eub-level));
  transform-origin: left;
}

.eub-charging .eub-wash {
  opacity: 1;
}

.eub-cell {
  background: rgb(255 255 255 / 0.08);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.08);
  transition: background-color 0.3s, color 0.3s;
}

.eub-idle .eub-cell {
  color: color-mix(in oklab, var(--eub-color) 75%, white);
}

.eub-error .eub-cell {
  color: color-mix(in oklab, var(--eub-error) 70%, white);
  background: color-mix(in oklab, var(--eub-error) 22%, transparent);
}

.eub-done .eub-cell {
  background: color-mix(in oklab, currentcolor 16%, transparent);
}

.eub-fuel {
  background: var(--eub-color);
  transform: scaleY(var(--eub-level));
  transform-origin: bottom;
}

.eub-done .eub-fuel,
.eub-error .eub-fuel {
  opacity: 0;
}

.eub-sub {
  opacity: 0.66;
}

.eub-done .eub-sub {
  opacity: 0.8;
}

.eub-arrow {
  transition: translate 0.25s cubic-bezier(0.2, 0.8, 0.2, 1);
}

@media (hover: hover) {
  .eub:hover .eub-arrow {
    translate: 3px 0;
  }
}

.eub-tremble {
  animation: eub-tremble 0.09s steps(2) infinite;
}

@keyframes eub-tremble {
  0% { translate: -0.6px 0.3px; }
  50% { translate: 0.6px -0.4px; }
  100% { translate: 0.2px 0.5px; }
}

.eub-text-enter-active,
.eub-icon-enter-active {
  transition: opacity 0.25s 0.06s, translate 0.35s 0.06s cubic-bezier(0.2, 0.9, 0.3, 1), scale 0.35s 0.06s cubic-bezier(0.3, 1.6, 0.5, 1);
}

.eub-text-leave-active,
.eub-icon-leave-active {
  transition: opacity 0.12s, translate 0.12s;
}

.eub-text-enter-from { opacity: 0; translate: 0 8px; }
.eub-text-leave-to { opacity: 0; translate: 0 -6px; }
.eub-icon-enter-from { opacity: 0; scale: 0.4; }
.eub-icon-leave-to { opacity: 0; }

@media (prefers-reduced-motion: reduce) {
  .eub,
  .eub-arrow,
  .eub .eub-text-enter-active,
  .eub .eub-icon-enter-active {
    animation: none;
    transition: none;
  }

  .eub-charging {
    scale: none;
  }
}
</style>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue'
import { useLevel } from '../../../device'
import { useTicker } from '../../../motion'
import { SPARKS_SUPPORT } from '../../effects/electric-sparks/support'
import { SPARKS_ENGINES, useElectric, type SparksEngine } from '../../effects/electric-sparks/useElectric'

const props = withDefaults(defineProps<{
  /** Name of the service on the other end */
  name: string
  description?: string
  /** Iconify name of the service's logo */
  icon?: string
  /** Iconify name of your own app's logo */
  sourceIcon?: string
  connectingText?: string
  connectedText?: string
  errorText?: string
  /** The connection itself, e.g. an OAuth round trip; a rejection throws the plug back out */
  action?: () => Promise<unknown>
  /** Shortest time the plugs hang before contact, in ms */
  duration?: number
  /** Any CSS colour for the current and the sparks */
  color?: string
  /** Any CSS colour for a failed connection */
  errorColor?: string
  /** Electric engine; `random` picks another one for every connection */
  engine?: SparksEngine | 'random'
  disabled?: boolean
}>(), {
  description: undefined,
  icon: 'i-lucide-plug',
  sourceIcon: 'i-lucide-box',
  connectingText: 'Connecting…',
  connectedText: 'Connected',
  errorText: 'Couldn’t connect. Try again',
  action: undefined,
  duration: 650,
  color: 'var(--ui-primary)',
  errorColor: 'var(--ui-error)',
  engine: 'random',
  disabled: false,
})

const connected = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  /** Contact made */
  connect: []
  disconnect: []
  error: [reason: unknown]
}>()

defineSlots<{
  source?: () => unknown
  service?: () => unknown
}>()

type Phase = 'off' | 'connecting' | 'on' | 'error'
const phase = ref<Phase>(connected.value ? 'on' : 'off')
const nameId = useId()
const statusId = useId()

const status = computed(() => ({
  off: props.description,
  connecting: props.connectingText,
  on: props.connectedText,
  error: props.errorText,
})[phase.value])

const card = useTemplateRef<HTMLElement>('card')
const joint = useTemplateRef<HTMLElement>('joint')
const source = useTemplateRef<HTMLElement>('source')
const service = useTemplateRef<HTMLElement>('service')
const { trigger, setCharge, next, canvasRef, room } = useElectric(
  () => joint.value,
  computed(() => ({ color: props.color })),
  computed(() => ({ engine: props.engine })),
)

let attempt = 0
let timers: ReturnType<typeof setTimeout>[] = []
const after = (ms: number, run: () => void) => timers.push(setTimeout(run, ms))

function halt() {
  attempt++
  timers.forEach(clearTimeout)
  timers = []
  setCharge(0)
}

const level = useLevel(() => SPARKS_SUPPORT)
/** Ms the plugs have hung in front of each other, and when the next spark jumps */
let hung = 0
let spit = 0
let calm = false
// Current builds in the gap
useTicker(card, (dt) => {
  hung += dt
  setCharge(0.1 + 0.35 * Math.min(1, hung / 900))
  if (hung < spit || calm) return
  spit = hung + 110 + Math.random() * 200
  trigger(undefined, { preset: 'tick', intensity: 0.7 })
}, { fps: () => level.value === 'full' ? 60 : 30, active: () => phase.value === 'connecting' })

function toggle(on: boolean) {
  if (on) void connect()
  else disconnect()
}

async function connect() {
  halt()
  const id = attempt
  next()
  phase.value = 'connecting'

  calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  hung = 0
  spit = 260

  try {
    await Promise.all([props.action?.(), new Promise(resolve => after(props.duration, () => resolve(undefined)))])
    if (id === attempt) contact()
  }
  catch (reason) {
    if (id === attempt) fail(reason)
  }
}

function contact() {
  halt()
  phase.value = 'on'
  connected.value = true
  emit('connect')
  // The plugs take a moment to close; then the current runs on to both ends
  after(90, () => {
    trigger(undefined, { preset: 'burst', intensity: 1.7 })
    trigger(undefined, { preset: 'tick', intensity: 1.6 })
  })
  after(260, () => {
    for (const el of [source.value, service.value])
      if (el) trigger(undefined, { preset: 'trace', target: el, intensity: 0.8 })
  })
}

function fail(reason: unknown) {
  halt()
  phase.value = 'error'
  connected.value = false
  void nextTick(() => {
    trigger(undefined, { preset: 'burst', color: props.errorColor, intensity: 1 })
    if (card.value) trigger(undefined, { preset: 'jolt', target: card.value, color: props.errorColor, intensity: 0.7 })
  })
  emit('error', reason)
}

function disconnect() {
  const live = phase.value === 'on'
  halt()
  phase.value = 'off'
  connected.value = false
  if (!live) return
  void nextTick(() => trigger(undefined, { preset: 'fizzle', intensity: 1.2 }))
  emit('disconnect')
}

// Set from outside: follow without the show
watch(connected, (on) => {
  if (on === (phase.value === 'on') || (!on && phase.value === 'error')) return
  halt()
  phase.value = on ? 'on' : 'off'
})

onBeforeUnmount(() => {
  attempt++
  timers.forEach(clearTimeout)
})
</script>

<template>
  <div class="relative w-full max-w-92">
    <div
      ref="card"
      class="ecn overflow-hidden rounded-3xl border border-default bg-default shadow-xs"
      :class="`ecn-${phase}`"
      :style="{ '--ecn-color': color, '--ecn-error': errorColor }"
    >
      <div class="ecn-bench relative flex h-38 items-center justify-between px-7" aria-hidden="true">
        <span ref="source" class="ecn-tile relative z-2 grid size-15 place-items-center rounded-2xl">
          <slot name="source"><UIcon :name="sourceIcon" class="size-7 text-highlighted" /></slot>
        </span>

        <span class="absolute inset-x-14 inset-y-0 overflow-hidden">
          <span class="ecn-half ecn-left absolute top-1/2 right-1/2 flex w-full items-center">
            <span class="ecn-cable h-1 flex-1"><span class="ecn-flow" /></span>
            <span class="ecn-body h-7 w-8 rounded-s-[10px] rounded-e-[3px]" />
            <span class="ecn-prongs absolute top-1/2 left-full h-3.5 w-2.5" />
          </span>
          <span class="ecn-half ecn-right absolute top-1/2 left-1/2 flex w-full items-center">
            <span class="ecn-body h-7 w-8 rounded-s-[3px] rounded-e-[10px]" />
            <span class="ecn-cable h-1 flex-1"><span class="ecn-flow" /></span>
          </span>
        </span>
        <span ref="joint" class="ecn-joint absolute top-1/2 left-1/2 h-7 -translate-1/2 rounded-[10px]" />

        <span ref="service" class="ecn-tile relative z-2 grid size-15 place-items-center rounded-2xl">
          <slot name="service"><UIcon :name="icon" class="size-7" /></slot>
        </span>
      </div>

      <div class="flex items-center gap-4 border-t border-default px-5 py-4">
        <div class="min-w-0 flex-1">
          <p :id="nameId" class="text-sm/5 font-medium text-highlighted">
            {{ name }}
          </p>
          <p :id="statusId" class="ecn-status flex items-center gap-1.5 text-[13px]/5 text-muted" aria-live="polite">
            <span v-if="phase === 'on'" class="ecn-dot size-1.5 shrink-0 rounded-full" aria-hidden="true" />
            <span class="truncate">{{ status }}</span>
          </p>
        </div>
        <!-- Not `loading`: that disables the switch, which drops focus and blocks cancelling -->
        <USwitch
          :model-value="phase === 'on' || phase === 'connecting'"
          :checked-icon="phase === 'connecting' ? 'i-lucide-loader-circle' : undefined"
          :ui="{ icon: phase === 'connecting' ? 'motion-safe:animate-spin' : '' }"
          :aria-busy="phase === 'connecting' || undefined"
          :disabled="disabled"
          size="lg"
          :aria-labelledby="nameId"
          :aria-describedby="statusId"
          @update:model-value="toggle"
        />
      </div>
    </div>

    <canvas
      v-for="engineName in SPARKS_ENGINES"
      :key="engineName"
      :ref="canvasRef(engineName)"
      :data-engine="engineName"
      width="0"
      height="0"
      aria-hidden="true"
      class="pointer-events-none absolute z-10"
      :style="room(engineName)"
    />
  </div>
</template>

<style>
.ecn {
  --ecn-gap: 20px;
  --ecn-metal: #d4d4d8;
  --ecn-shell: #f4f4f5;
  --ecn-line: #d4d4d8;
}

.dark .ecn {
  --ecn-metal: #a1a1aa;
  --ecn-shell: #3f3f46;
  --ecn-line: #3f3f46;
}

.ecn-bench {
  background:
    radial-gradient(60% 80% at 50% 50%, color-mix(in oklab, var(--ecn-color) var(--ecn-glow, 0%), transparent), transparent),
    radial-gradient(circle, var(--ui-border) 1px, transparent 1px) 50% 50% / 16px 16px,
    var(--ui-bg-muted);
}

.ecn-connecting {
  --ecn-gap: 9px;
}

.ecn-on {
  --ecn-gap: 0px;
  --ecn-glow: 16%;
}

/* Outline round both plugs and the gap between them, for the sparks to follow */
.ecn-joint {
  width: calc(64px + 2 * var(--ecn-gap));
}

.ecn-tile {
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border-accented), 0 1px 2px rgb(0 0 0 / 0.08), 0 6px 14px -6px rgb(0 0 0 / 0.18);
  transition: box-shadow 0.3s 0.2s;
}

.ecn-on .ecn-tile {
  box-shadow: 0 0 0 1.5px var(--ecn-color), 0 0 22px -4px color-mix(in oklab, var(--ecn-color) 55%, transparent);
}

/* Each half slides as one piece with its cable; the far end stays hidden behind the tile */
.ecn-half {
  translate: calc(var(--ecn-side) * var(--ecn-gap)) -50%;
  transition: translate 0.5s cubic-bezier(0.3, 1.5, 0.5, 1);
}

.ecn-left { --ecn-side: -1; }
.ecn-right { --ecn-side: 1; }

.ecn-connecting .ecn-half {
  transition: translate 0.45s cubic-bezier(0.2, 0.8, 0.3, 1);
}

.ecn-on .ecn-half {
  transition: translate 0.11s cubic-bezier(0.6, 0, 1, 0.7);
}

.ecn-body {
  background: linear-gradient(rgb(255 255 255 / 0.28), transparent 45%, rgb(0 0 0 / 0.08)), var(--ecn-shell);
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--ui-text-highlighted) 16%, transparent), 0 2px 5px -1px rgb(0 0 0 / 0.2);
  transition: background-color 0.25s;
}

.dark .ecn-body {
  background: linear-gradient(rgb(255 255 255 / 0.12), transparent 45%, rgb(0 0 0 / 0.15)), var(--ecn-shell);
}

.ecn-on .ecn-body {
  background-color: var(--ecn-color);
}

.ecn-prongs {
  translate: 0 -50%;
  background:
    linear-gradient(var(--ecn-metal), var(--ecn-metal)) 0 0 / 100% 3px no-repeat,
    linear-gradient(var(--ecn-metal), var(--ecn-metal)) 0 100% / 100% 3px no-repeat;
  filter: brightness(0.85);
}

.ecn-on .ecn-prongs {
  opacity: 0;
}

.ecn-cable {
  position: relative;
  overflow: hidden;
  background: var(--ecn-line);
}

/* Live current spreads from the plug to the tiles, then keeps flowing.
   Opaque stops: Safari paints tiled translucent color-mix() gradients in the wrong hue. */
.ecn-flow {
  position: absolute;
  inset: 0;
  clip-path: inset(0 100% 0 0);
}

/* One tile longer than the cable, so it can slide without a repaint */
.ecn-flow::before {
  content: '';
  position: absolute;
  inset: 0 0 0 -48px;
  background: linear-gradient(90deg, var(--ecn-color), color-mix(in oklab, var(--ecn-color) 35%, white) 50%, var(--ecn-color)) 0 0 / 48px 100%;
}

.ecn-left .ecn-flow { clip-path: inset(0 0 0 100%); }

.ecn-on .ecn-flow {
  clip-path: inset(0);
  transition: clip-path 0.22s 0.1s linear;
}

.ecn-on .ecn-flow::before {
  animation: ecn-flow 0.9s linear infinite;
}

@keyframes ecn-flow {
  to { transform: translateX(48px); }
}

.ecn-dot {
  background: var(--ecn-color);
}

.ecn-on .ecn-status {
  color: var(--ui-text);
}

.ecn-error .ecn-status {
  color: var(--ecn-error);
}

@media (prefers-reduced-motion: reduce) {
  .ecn .ecn-half,
  .ecn .ecn-tile,
  .ecn .ecn-flow,
  .ecn .ecn-flow::before {
    transition: none;
    animation: none;
  }
}
</style>

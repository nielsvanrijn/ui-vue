<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import ElectricSparks from '../../effects/electric-sparks/ElectricSparks.vue'
import type { SparksEngine } from '../../effects/electric-sparks/useElectric'

const props = withDefaults(defineProps<{
  label: string
  /** 0–1; above `warnAt` the live breaker spits sparks, at 1 it trips */
  load?: number
  warnAt?: number
  onText?: string
  offText?: string
  trippedText?: string
  /** Any CSS colour for the live state and its sparks */
  color?: string
  /** Any CSS colour for the tripped state */
  tripColor?: string
  /** Electric engine; `random` picks another one for every flip */
  engine?: SparksEngine | 'random'
  disabled?: boolean
}>(), {
  load: 0,
  warnAt: 0.8,
  onText: 'Live',
  offText: 'Off',
  trippedText: 'Tripped',
  color: 'var(--ui-primary)',
  tripColor: 'var(--ui-error)',
  engine: 'random',
  disabled: false,
})

const on = defineModel<boolean>({ default: false })
const tripped = defineModel<boolean>('tripped', { default: false })

const emit = defineEmits<{
  /** Overloaded, or tripped with `trip()` */
  trip: []
  /** Switched back on after a trip */
  reset: []
}>()

const id = useId()
const sparks = useTemplateRef<InstanceType<typeof ElectricSparks>>('sparks')
const slot = useTemplateRef<HTMLElement>('slot')

/** A tripped lever has to go down before it can go up */
const rearming = ref(false)
let rearmTimer: ReturnType<typeof setTimeout> | undefined

const state = computed(() => rearming.value ? 'off' : tripped.value ? 'tripped' : on.value ? 'on' : 'off')
const stateText = computed(() => ({ on: props.onText, off: props.offText, tripped: props.trippedText })[state.value])
const hot = computed(() => state.value === 'on' && props.load >= props.warnAt)

/** Where the lever's contacts meet, at the top of the slot */
function contact() {
  const r = slot.value?.getBoundingClientRect()
  return r && { x: r.left + r.width / 2, y: r.top + 6 }
}

let landTimer: ReturnType<typeof setTimeout> | undefined
function switchOn() {
  on.value = true
  // Fire as the lever lands; with the overload still there it won't hold
  landTimer = setTimeout(() => {
    sparks.value?.trigger(contact(), { preset: 'burst', intensity: 1.5 })
    sparks.value?.trigger(contact(), { preset: 'tick', intensity: 1.4 })
    if (props.load >= 1) landTimer = setTimeout(trip, 350)
  }, 110)
}

function press() {
  if (rearming.value) return
  if (tripped.value) {
    rearming.value = true
    rearmTimer = setTimeout(() => {
      rearming.value = false
      tripped.value = false
      emit('reset')
      switchOn()
    }, 320)
  }
  else if (on.value) {
    clearTimeout(landTimer)
    on.value = false
    sparks.value?.trigger(contact(), { preset: 'fizzle', intensity: 0.9 })
  }
  else {
    switchOn()
  }
}

function trip() {
  if (!on.value) return
  clearTimeout(landTimer)
  on.value = false
  tripped.value = true
  sparks.value?.trigger(contact(), { preset: 'jolt', color: props.tripColor, intensity: 1.6 })
  sparks.value?.trigger(contact(), { preset: 'burst', color: props.tripColor, intensity: 1.4 })
  emit('trip')
}

watch(() => props.load, (load) => {
  if (load >= 1) trip()
})

// Stray sparks while it runs hot, faster towards the limit
const mounted = ref(false)
let zapTimer: ReturnType<typeof setTimeout> | undefined
function zapLater() {
  const near = Math.min(1, (props.load - props.warnAt) / Math.max(0.01, 1 - props.warnAt))
  zapTimer = setTimeout(() => {
    sparks.value?.trigger(undefined, { preset: 'zap', color: near > 0.5 ? props.tripColor : undefined })
    zapLater()
  }, (650 - 450 * near) * (0.6 + Math.random() * 0.8))
}
const onScreen = useOnScreen(slot)
watch([hot, mounted, onScreen], () => {
  clearTimeout(zapTimer)
  if (hot.value && mounted.value && onScreen.value) zapLater()
})

onMounted(() => {
  mounted.value = true
  if (props.load >= 1) trip()
})
onBeforeUnmount(() => {
  clearTimeout(rearmTimer)
  clearTimeout(landTimer)
  clearTimeout(zapTimer)
})

defineExpose({ trip })
</script>

<template>
  <ElectricSparks ref="sparks" :color="color" :engine="engine" target="button" class="w-24 min-w-0">
    <button
      type="button"
      role="switch"
      class="ebr relative flex w-full flex-col items-center rounded-2xl p-2.5 pb-3 select-none focus-visible:outline-2 focus-visible:outline-offset-3 disabled:opacity-50"
      :class="[`ebr-${state}`, { 'ebr-hot': hot }]"
      :style="{ '--ebr-color': color, '--ebr-trip': tripColor, '--ebr-load': Math.min(1, load) }"
      :aria-checked="on"
      :aria-labelledby="`${id}-label`"
      :aria-describedby="`${id}-state`"
      :disabled="disabled"
      @click="press"
    >
      <span ref="slot" class="ebr-slot relative block h-27 w-full rounded-xl" aria-hidden="true">
        <span class="ebr-mark absolute inset-x-0 top-3.5 mx-auto h-3 w-0.5 rounded-full" />
        <span class="ebr-mark ebr-o absolute inset-x-0 bottom-3.5 mx-auto size-3 rounded-full" />
        <span class="ebr-lever absolute inset-x-1.5 grid h-13 place-items-center rounded-lg">
          <span class="ebr-grip" />
        </span>
      </span>

      <span :id="`${id}-label`" class="mt-3 w-full truncate text-center text-[13px]/4.5 font-medium text-highlighted">{{ label }}</span>
      <span :id="`${id}-state`" class="ebr-state mt-0.5 flex items-center gap-1.5 text-xs/4 tabular-nums">
        <span class="ebr-lamp size-1.5 rounded-full" aria-hidden="true" />{{ stateText }}
      </span>

      <span class="ebr-meter relative mt-2.5 block h-1 w-full overflow-hidden rounded-full" aria-hidden="true">
        <span class="ebr-meter-fill absolute inset-0 rounded-full" />
      </span>
    </button>
    <span class="sr-only" aria-live="assertive">{{ state === 'tripped' ? `${label}: ${trippedText}` : '' }}</span>
  </ElectricSparks>
</template>

<style>
.ebr {
  --ebr-shell: #fff;
  --ebr-key: #fff;
  --ebr-well: #e9e9ec;
  background: var(--ebr-shell);
  outline-color: var(--ebr-color);
  box-shadow:
    inset 0 0 0 1px var(--ui-border-accented),
    inset 0 -2px 0 rgb(0 0 0 / 0.04),
    0 1px 2px rgb(0 0 0 / 0.06),
    0 8px 18px -10px rgb(0 0 0 / 0.22);
}

.dark .ebr {
  --ebr-shell: #29292d;
  --ebr-key: #52525b;
  --ebr-well: #131315;
  box-shadow:
    inset 0 0 0 1px rgb(255 255 255 / 0.08),
    inset 0 1px 0 rgb(255 255 255 / 0.08),
    0 1px 2px rgb(0 0 0 / 0.3),
    0 10px 20px -10px rgb(0 0 0 / 0.5);
}

.ebr-slot {
  background: var(--ebr-well);
  box-shadow: inset 0 1px 4px rgb(0 0 0 / 0.16), inset 0 0 0 1px rgb(0 0 0 / 0.05);
  transition: background-color 0.2s 0.08s;
}

.ebr-on .ebr-slot {
  background: color-mix(in oklab, var(--ebr-color) 80%, var(--ebr-well));
}

.ebr-tripped .ebr-slot {
  background: color-mix(in oklab, var(--ebr-trip) 65%, var(--ebr-well));
}

.ebr-mark {
  background: color-mix(in oklab, var(--ui-text-highlighted) 35%, transparent);
}

.ebr-o {
  background: none;
  box-shadow: inset 0 0 0 2px color-mix(in oklab, var(--ui-text-highlighted) 30%, transparent);
}

.ebr-tripped .ebr-o {
  opacity: 0;
}

/* Top is on, bottom is off, a trip leaves it hanging in between */
.ebr-lever {
  top: 6px;
  translate: 0 var(--ebr-y);
  background: linear-gradient(rgb(255 255 255 / 0.22), transparent 30%, transparent 70%, rgb(0 0 0 / 0.1)), var(--ebr-key);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.25), inset 0 0 0 1px rgb(0 0 0 / 0.08), 0 3px 7px -1px rgb(0 0 0 / 0.35);
  transition: translate 0.26s cubic-bezier(0.3, 1.45, 0.5, 1);
}

.ebr-on .ebr-lever {
  --ebr-y: 0px;
  transition: translate 0.13s cubic-bezier(0.6, 0, 0.9, 0.7);
}

.ebr-off .ebr-lever { --ebr-y: 44px; }
.ebr-tripped .ebr-lever { --ebr-y: 22px; }

.ebr-grip {
  width: 26px;
  height: 14px;
  background: repeating-linear-gradient(color-mix(in oklab, var(--ui-text-highlighted) 26%, transparent) 0 2px, transparent 2px 6px);
}

.ebr-state {
  color: var(--ui-text-muted);
}

.ebr-tripped .ebr-state {
  color: var(--ebr-trip);
}

.ebr-lamp {
  background: var(--ui-border-accented);
}

.ebr-on .ebr-lamp {
  background: var(--ebr-color);
  box-shadow: 0 0 6px var(--ebr-color);
}

.ebr-tripped .ebr-lamp {
  background: var(--ebr-trip);
  animation: ebr-blink 0.9s steps(2, jump-none) infinite;
}

@keyframes ebr-blink {
  to { opacity: 0.25; }
}

.ebr-meter {
  background: var(--ui-bg-accented);
}

.ebr-meter-fill {
  background: var(--ebr-color);
  transform: translateX(calc((var(--ebr-load) - 1) * 100%));
  transition: transform 0.3s linear, background-color 0.3s;
}

.ebr-off .ebr-meter-fill,
.ebr-tripped .ebr-meter-fill {
  transform: translateX(-100%);
}

.ebr-hot .ebr-meter-fill {
  background: var(--ebr-trip);
}

@media (prefers-reduced-motion: reduce) {
  .ebr .ebr-lever,
  .ebr .ebr-meter-fill {
    transition: none;
  }

  .ebr .ebr-lamp {
    animation: none;
  }
}
</style>

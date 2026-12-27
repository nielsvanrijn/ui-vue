<script setup lang="ts">
import { onBeforeUnmount, onMounted, useId, useTemplateRef, watch } from 'vue'
import Frost from '../../effects/frost/Frost.vue'
import type { FrostOrigin } from '../../effects/frost/useFrost'

const props = withDefaults(defineProps<{
  bank?: string
  holder?: string
  /** Last four digits */
  last4?: string
  expires?: string
  /** Iconify name of the network's mark */
  network?: string
  /** Any CSS colour for the card; its text is white */
  color?: string
  label?: string
  frozenLabel?: string
  hint?: string
  frozenHint?: string
  /** Any CSS colour for the ice */
  ice?: string
  disabled?: boolean
}>(), {
  bank: 'Bank',
  holder: undefined,
  last4: '0000',
  expires: undefined,
  network: 'i-logos-mastercard',
  color: '#d23b12',
  label: 'Freeze card',
  frozenLabel: 'Card frozen',
  hint: 'Blocks payments and withdrawals',
  frozenHint: 'Payments are blocked',
  ice: '#7dd3fc',
  disabled: false,
})

const frozen = defineModel<boolean>({ default: false })
defineSlots<{ default?: () => unknown }>()

const id = useId()
const frost = useTemplateRef<InstanceType<typeof Frost>>('frost')
const card = useTemplateRef<HTMLElement>('card')

let press: (FrostOrigin & { at: number }) | undefined
function onPointerDown(e: PointerEvent) {
  press = { x: e.clientX, y: e.clientY, at: performance.now() }
}

/** Reduced motion already gets a still picture, and off-screen ice may retreat */
function renewable(el?: HTMLElement | null) {
  const r = el?.getBoundingClientRect()
  return !!r && r.bottom > 0 && r.top < innerHeight && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches
}

// A freeze retreats by itself after a few seconds; renewing it keeps the block closed
let hold: ReturnType<typeof setInterval> | undefined
function keep() {
  clearInterval(hold)
  hold = setInterval(() => {
    if (renewable(card.value)) frost.value?.trigger(undefined, { preset: 'freeze' })
  }, 4000)
}

watch(frozen, (on) => {
  const origin = press && performance.now() - press.at < 800 ? press : undefined
  frost.value?.trigger(origin, { preset: on ? 'freeze' : 'shatter' })
  if (on) keep()
  else clearInterval(hold)
})

onMounted(() => {
  if (!frozen.value) return
  frost.value?.trigger(undefined, { preset: 'freeze' })
  keep()
})
onBeforeUnmount(() => clearInterval(hold))
</script>

<template>
  <div class="w-full" @pointerdown.capture="onPointerDown">
    <Frost ref="frost" :chill="frozen ? 1 : 0" :color="ice" class="flex! w-full">
      <div
        ref="card"
        class="fbc relative flex aspect-[1.586] w-full flex-col justify-between overflow-hidden rounded-2xl p-5 text-white sm:p-6"
        :class="{ 'fbc-frozen': frozen }"
        :style="{ '--fbc-color': props.color }"
        role="img"
        :aria-label="`${bank} card ending in ${last4}${frozen ? ', frozen' : ''}`"
      >
        <div class="relative flex items-start justify-between">
          <span class="text-lg/6 font-semibold tracking-tight">{{ bank }}</span>
          <UIcon name="i-lucide-nfc" class="size-6 opacity-90" />
        </div>
        <svg viewBox="0 0 44 32" class="relative h-8 w-11" aria-hidden="true">
          <rect width="44" height="32" rx="6" fill="#e9cf9a" />
          <path d="M0 11h14v10H0M44 11H30v10h14M14 0v32M30 0v32M14 16h16" fill="none" stroke="#8d6a2c" stroke-opacity=".6" />
        </svg>
        <div class="relative flex items-end justify-between gap-4">
          <div class="min-w-0">
            <p class="text-lg/6 font-medium tracking-wider tabular-nums">•••• {{ last4 }}</p>
            <p class="mt-1 flex gap-3 text-[13px]/5">
              <span v-if="holder" class="truncate">{{ holder }}</span>
              <span v-if="expires" class="shrink-0 tabular-nums">{{ expires }}</span>
            </p>
          </div>
          <span class="grid h-9 w-13 shrink-0 place-items-center rounded-lg bg-white">
            <UIcon :name="network" class="size-7" />
          </span>
        </div>
      </div>
    </Frost>

    <div class="mt-14 flex items-center gap-3.5">
      <span class="fbc-badge grid size-11 shrink-0 place-items-center rounded-full" :class="{ 'fbc-cold': frozen }">
        <UIcon name="i-lucide-snowflake" class="size-5" />
      </span>
      <span class="min-w-0 flex-1">
        <label :for="`${id}-switch`" class="block text-sm/5 font-medium text-highlighted">{{ frozen ? frozenLabel : label }}</label>
        <span :id="`${id}-hint`" class="block text-xs/4.5 text-muted">{{ frozen ? frozenHint : hint }}</span>
      </span>
      <USwitch :id="`${id}-switch`" v-model="frozen" color="info" size="xl" :aria-label="label" :aria-describedby="`${id}-hint`" :disabled="disabled" />
    </div>
    <slot />
  </div>
</template>

<style>
.fbc {
  background-color: var(--fbc-color);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.14), 0 18px 36px -20px rgb(0 0 0 / 0.45);
  transition: filter 1.2s 0.2s, background-color 1.2s 0.2s;
}

.fbc::before {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 104% 112%, rgb(0 0 0 / 0.26) 0 46%, rgb(0 0 0 / 0.13) 46.2% 68%, transparent 68.2%);
}

.fbc-frozen {
  background-color: color-mix(in oklab, var(--fbc-color) 6%, #2f6a8c);
  filter: saturate(0.75);
}

.fbc-badge {
  color: var(--ui-text-muted);
  background: var(--ui-bg-elevated);
  transition: background-color 0.4s, color 0.4s;
}

.fbc-badge.fbc-cold {
  color: #fff;
  background: #0369a1;
}

.fbc-badge .iconify {
  transition: rotate 0.9s cubic-bezier(0.3, 0, 0.2, 1);
}

.fbc-cold .iconify {
  rotate: 120deg;
}

@media (prefers-reduced-motion: reduce) {
  .fbc,
  .fbc-badge .iconify {
    transition: none;
  }
}
</style>

<script lang="ts">
import type { PetalsEngine } from '../../effects/petals/Petals.vue'

export interface TipCreator {
  name: string
  /** Second line, e.g. what they make */
  tagline?: string
  /** Image; without one the initials are shown */
  avatar?: string
}

type TipStatus = 'idle' | 'sending' | 'sent' | 'error'

/** From the press until the gust, so the flowers can open; a slow `send` holds them longer */
const FLOWERING = 2500
/** From the gust until petals come down on the creator, and until they lie there */
const CROSSING = 750
const LANDING = 1500
const THANKS = 3400
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, useTemplateRef } from 'vue'
import Petals from '../../effects/petals/Petals.vue'

const props = withDefaults(defineProps<{
  creator: TipCreator
  amounts?: number[]
  currency?: string
  locale?: string
  title?: string
  description?: string
  /** Text before the amount on the button */
  label?: string
  sentLabel?: string
  errorText?: string
  /** People who tipped so far; counts up when the petals land */
  supporters?: number
  /** Sends the tip: resolving lets the petals go, rejecting closes the flowers again */
  send?: (amount: number) => Promise<unknown>
  /** `random` grows the other flower with every tip */
  engine?: PetalsEngine | 'random'
  /** Any CSS colour for the flowers */
  color?: string
  disabled?: boolean
}>(), {
  amounts: () => [3, 5, 10, 25],
  currency: 'EUR',
  locale: 'en',
  title: 'Leave a tip',
  description: undefined,
  label: 'Send',
  sentLabel: 'Thank you',
  errorText: 'The tip was not sent. Please try again.',
  supporters: undefined,
  send: undefined,
  engine: 'random',
  color: undefined,
  disabled: false,
})

/** The chosen amount; starts at the second one */
const amount = defineModel<number>()

const emit = defineEmits<{
  /** The tip went through */
  sent: [amount: number]
  /** The petals lie on the creator's card */
  received: [amount: number]
  error: [reason: unknown]
}>()

const id = useId()
const button = useTemplateRef<InstanceType<typeof Petals>>('button')
const card = useTemplateRef<InstanceType<typeof Petals>>('card')

const status = ref<TipStatus>('idle')
const busy = computed(() => status.value === 'sending' || status.value === 'sent')
const extra = ref(0)
const got = ref<number>()
/** The button's flower, which the petals on the creator's card have to match */
const flower = ref<PetalsEngine>(props.engine === 'rose' ? 'rose' : 'blossom')

const chosen = computed(() => amount.value ?? props.amounts[1] ?? props.amounts[0] ?? 0)
const money = computed(() => new Intl.NumberFormat(props.locale, { style: 'currency', currency: props.currency, maximumFractionDigits: 2, trailingZeroDisplay: 'stripIfInteger' } as Intl.NumberFormatOptions))
const people = computed(() => new Intl.NumberFormat(props.locale).format((props.supporters ?? 0) + extra.value))
const initials = computed(() => props.creator.name.split(/\s+/).slice(0, 2).map(w => w[0]).join(''))

/** The larger the tip, the fuller the bloom */
const fullness = computed(() => {
  const i = props.amounts.indexOf(chosen.value)
  return 0.6 + 1.1 * (i < 0 ? 0.5 : i / Math.max(1, props.amounts.length - 1))
})

const timers = new Set<ReturnType<typeof setTimeout>>()
let mounted = true
const wait = (ms: number) => new Promise<void>((resolve) => {
  const t = setTimeout(() => {
    timers.delete(t)
    resolve()
  }, ms)
  timers.add(t)
})
onBeforeUnmount(() => {
  mounted = false
  timers.forEach(clearTimeout)
})

async function tip() {
  if (busy.value || props.disabled) return
  const value = chosen.value
  const intensity = fullness.value
  status.value = 'sending'
  got.value = undefined
  if (props.engine === 'random') flower.value = flower.value === 'rose' ? 'blossom' : 'rose'
  else flower.value = props.engine
  const flowered = wait(FLOWERING)
  // The engine prop reaches the effect after this tick
  await wait(0)
  button.value?.trigger(undefined, { preset: 'bloom', hold: true, intensity })
  try {
    await props.send?.(value)
  }
  catch (reason) {
    if (!mounted) return
    button.value?.release()
    status.value = 'error'
    emit('error', reason)
    return
  }
  if (!mounted) return
  status.value = 'sent'
  emit('sent', value)
  await flowered
  button.value?.trigger(undefined, { preset: 'scatter', intensity })
  await wait(CROSSING)
  card.value?.trigger(undefined, { preset: 'settle', intensity })
  await wait(LANDING)
  extra.value++
  got.value = value
  emit('received', value)
  await wait(THANKS)
  status.value = 'idle'
}
</script>

<template>
  <section class="pta w-full rounded-3xl border border-default p-5 sm:p-6" :aria-labelledby="`${id}-title`">
    <h3 :id="`${id}-title`" class="text-lg/6 font-semibold tracking-tight text-highlighted">{{ title }}</h3>
    <p v-if="description" class="mt-1 text-sm/5 text-muted">{{ description }}</p>

    <fieldset class="mt-5 grid auto-cols-fr grid-flow-col gap-2" :disabled="busy || disabled">
      <legend class="sr-only">Amount</legend>
      <label v-for="a in amounts" :key="a" class="pta-amount relative grid h-12 cursor-pointer place-items-center rounded-xl text-[15px] font-medium tabular-nums">
        <input type="radio" class="sr-only" :name="`${id}-amount`" :value="a" :checked="a === chosen" @change="amount = a">
        {{ money.format(a) }}
      </label>
    </fieldset>

    <Petals ref="button" :engine="flower" :color="color" :spread="190" class="mt-7 w-full">
      <button
        type="button"
        class="pta-send relative h-12 w-full overflow-hidden rounded-full bg-inverted text-[15px] font-medium text-inverted outline-offset-3 outline-(--ui-bg-inverted) select-none focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50"
        :disabled="disabled"
        :aria-disabled="busy || undefined"
        :aria-busy="status === 'sending'"
        @click="tip"
      >
        <Transition name="pta-swap">
          <span v-if="status === 'sent'" key="sent" class="absolute inset-0 flex items-center justify-center gap-2">
            <UIcon name="i-lucide-check" class="size-4.5" />{{ sentLabel }}
          </span>
          <span v-else-if="status === 'sending'" key="sending" class="absolute inset-0 flex items-center justify-center">Sending {{ money.format(chosen) }}</span>
          <span v-else key="idle" class="absolute inset-0 flex items-center justify-center tabular-nums">{{ label }} {{ money.format(chosen) }}</span>
        </Transition>
      </button>
    </Petals>

    <div class="flex h-16 items-center justify-center">
      <p v-if="status === 'error'" class="text-center text-[13px]/5 text-error" role="alert">{{ errorText }}</p>
    </div>

    <Petals ref="card" :engine="flower" :color="color" :spread="120" class="w-full">
      <div class="flex w-full items-center gap-3 rounded-2xl bg-elevated p-3.5">
        <img v-if="creator.avatar" :src="creator.avatar" alt="" class="size-11 shrink-0 rounded-full object-cover">
        <span v-else class="pta-face grid size-11 shrink-0 place-items-center rounded-full text-sm font-semibold" aria-hidden="true">{{ initials }}</span>
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm/5 font-medium text-highlighted">{{ creator.name }}</p>
          <div class="relative h-5 text-[13px]/5">
            <Transition name="pta-swap">
              <p v-if="got !== undefined" key="got" class="absolute inset-0 truncate text-default">Received {{ money.format(got) }}</p>
              <p v-else key="line" class="absolute inset-0 truncate text-muted">{{ creator.tagline }}</p>
            </Transition>
          </div>
        </div>
        <p v-if="supporters !== undefined" class="shrink-0 pr-1 text-right">
          <span :key="extra" class="block text-sm/5 font-medium text-highlighted tabular-nums" :class="{ 'pta-count': extra }">{{ people }}</span>
          <span class="block text-xs/5 text-muted">supporters</span>
        </p>
      </div>
    </Petals>
    <p class="sr-only" role="status">{{ got === undefined ? '' : `${creator.name} received ${money.format(got)} from you` }}</p>
  </section>
</template>

<style>
.pta {
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.04), 0 20px 44px -28px rgb(0 0 0 / 0.22);
}

.pta-amount {
  color: var(--ui-text);
  box-shadow: inset 0 0 0 1px var(--ui-border);
  transition: box-shadow 0.15s, background-color 0.15s, color 0.15s;
}

.pta-amount:hover {
  background: var(--ui-bg-elevated);
}

.pta-amount:has(:checked) {
  color: var(--ui-text-highlighted);
  background: var(--ui-bg-elevated);
  box-shadow: inset 0 0 0 1.5px var(--ui-text-highlighted);
}

.pta-amount:has(:focus-visible) {
  outline: 2px solid var(--ui-text-highlighted);
  outline-offset: 2px;
}

.pta-amount:has(:disabled) {
  cursor: default;
}

.pta-amount:has(:disabled:not(:checked)) {
  opacity: 0.5;
}

.pta-send {
  transition: scale 0.2s;
}

.pta-send:not([aria-disabled], :disabled):active {
  scale: 0.985;
}

.pta-send[aria-disabled] {
  cursor: default;
}

.pta-face {
  color: #7c2140;
  background: #f8d5df;
}

.pta-swap-enter-active,
.pta-swap-leave-active {
  transition: opacity 0.25s, translate 0.35s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.pta-swap-enter-from {
  opacity: 0;
  translate: 0 8px;
}

.pta-swap-leave-to {
  opacity: 0;
  translate: 0 -8px;
}

.pta-count {
  animation: pta-count 0.45s cubic-bezier(0.2, 0.8, 0.2, 1);
}

@keyframes pta-count {
  from { opacity: 0; translate: 0 8px; }
}

@media (prefers-reduced-motion: reduce) {
  .pta-send,
  .pta-count {
    transition: none;
    animation: none;
  }

  .pta-swap-enter-from,
  .pta-swap-leave-to {
    translate: none;
  }
}
</style>

<script lang="ts">
import type { LiquidName } from '../../effects/liquid-pool/liquids'

export interface SavingsMark {
  /** Part of the goal, e.g. "Flights" */
  label: string
  /** Saved amount from which it is covered */
  amount: number
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, useTemplateRef } from 'vue'
import LiquidPool from '../../effects/liquid-pool/LiquidPool.vue'

const props = withDefaults(defineProps<{
  title: string
  goal: number
  /** Parts of the goal, drawn on the tank at the height where they are covered */
  marks?: SavingsMark[]
  amounts?: number[]
  currency?: string
  locale?: string
  /** Moves the money, below zero for a withdrawal: resolving changes the level, rejecting leaves it */
  transfer?: (amount: number) => Promise<unknown>
  liquid?: LiquidName
  addLabel?: string
  takeLabel?: string
  busyLabel?: string
  reachedLabel?: string
  /** Under the amount once the goal is in */
  reachedText?: string
  errorText?: string
  disabled?: boolean
}>(), {
  marks: () => [],
  amounts: () => [25, 50, 100],
  currency: 'EUR',
  locale: 'en',
  transfer: undefined,
  liquid: 'gold',
  addLabel: 'Add',
  takeLabel: 'Take out',
  busyLabel: 'Moving',
  reachedLabel: 'Goal reached',
  reachedText: 'Everything is covered',
  errorText: 'The bank did not answer. Nothing was moved.',
  disabled: false,
})

/** What has been saved */
const saved = defineModel<number>({ default: 0 })

const emit = defineEmits<{
  deposit: [amount: number]
  withdraw: [amount: number]
  /** A deposit brought the goal in */
  reached: []
  error: [reason: unknown]
}>()

const id = useId()
const tank = ref<HTMLElement>()
const pool = useTemplateRef<InstanceType<typeof LiquidPool>>('pool')

const picked = ref(props.amounts[1] ?? props.amounts[0] ?? 0)
const busy = ref<'in' | 'out'>()
const failed = ref(false)
const said = ref('')
/** The deposit under way, as metal in the button */
const held = ref(false)
/** Metal runs into the tank right above where it left the button */
const inlet = ref(0.3)

const left = computed(() => Math.max(0, props.goal - saved.value))
const level = computed(() => props.goal > 0 ? Math.min(1, Math.max(0, saved.value / props.goal)) : 0)
const adding = computed(() => left.value ? Math.min(picked.value, left.value) : picked.value)
const taking = computed(() => Math.min(picked.value, saved.value))
const parts = computed(() => props.marks.filter(m => m.amount > 0 && m.amount < props.goal))
const format = computed(() => new Intl.NumberFormat(props.locale, { style: 'currency', currency: props.currency, trailingZeroDisplay: 'stripIfInteger' } as Intl.NumberFormatOptions))
const money = (v: number) => format.value.format(v)

let gone = false
onBeforeUnmount(() => {
  gone = true
})

async function move(way: 'in' | 'out', e: MouseEvent) {
  const amount = way === 'in' ? adding.value : taking.value
  if (busy.value || props.disabled || !amount || (way === 'in' && !left.value)) return
  const button = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const at = e.detail ? { x: e.clientX, y: e.clientY } : { x: button.left + button.width / 2, y: button.top + button.height / 2 }
  busy.value = way
  failed.value = false
  said.value = ''
  held.value = way === 'in'
  try {
    await props.transfer?.(way === 'in' ? amount : -amount)
  }
  catch (reason) {
    if (gone) return
    busy.value = undefined
    failed.value = true
    pool.value?.trigger(at, { filled: false })
    emit('error', reason)
    return
  }
  if (gone) return
  const box = tank.value?.getBoundingClientRect()
  if (box?.width) inlet.value = (at.x - box.left) / box.width
  busy.value = undefined
  pool.value?.trigger({ x: at.x, y: button.top }, { filled: false })
  const before = left.value
  // A bound model reads as the old value until the parent has rendered
  const total = saved.value + (way === 'in' ? amount : -amount)
  saved.value = total
  said.value = `${money(amount)} ${way === 'in' ? 'added' : 'taken out'}. ${money(total)} of ${money(props.goal)} saved.`
  if (way === 'out') return emit('withdraw', amount)
  emit('deposit', amount)
  if (amount >= before) emit('reached')
}
</script>

<template>
  <section class="w-full" :aria-labelledby="`${id}-title`">
    <LiquidPool class="w-full" :level="level" :inlet="inlet" :liquid="liquid">
      <template #default="{ liquid: wet }">
        <div :ref="el => { if (!wet) tank = el as HTMLElement ?? undefined }" class="lsa-tank relative flex h-80 w-full flex-col justify-between rounded-[28px] p-6">
          <div class="flex items-baseline justify-between gap-4">
            <h3 :id="wet ? undefined : `${id}-title`" class="truncate text-base/6 font-semibold text-highlighted">{{ title }}</h3>
            <p class="shrink-0 text-sm/6 text-toned tabular-nums">{{ money(goal) }}</p>
          </div>

          <ul class="absolute inset-0" aria-label="Parts of the goal">
            <li
              v-for="m in parts"
              :key="m.label"
              class="absolute right-0 flex translate-y-1/2 items-center gap-2.5 text-[13px]/5 text-muted"
              :style="{ bottom: `${m.amount / goal * 100}%` }"
            >
              <span class="flex items-center gap-1.5">
                <UIcon v-if="wet" name="i-lucide-check" class="size-3.5" />
                {{ m.label }}
                <span class="sr-only">{{ saved >= m.amount ? ', covered' : `, from ${money(m.amount)}` }}</span>
              </span>
              <span class="lsa-tick h-px w-6" data-own-colour :class="{ 'lsa-wet': wet }" />
            </li>
          </ul>

          <div>
            <p class="text-5xl/12 font-semibold tracking-tight text-highlighted tabular-nums">{{ money(saved) }}</p>
            <p class="mt-1 text-sm/5 text-toned tabular-nums">{{ left ? `${money(left)} to go` : reachedText }}</p>
          </div>
        </div>
      </template>
    </LiquidPool>

    <fieldset class="mt-5 grid auto-cols-fr grid-flow-col gap-2" :disabled="disabled">
      <legend class="sr-only">Amount</legend>
      <label v-for="a in amounts" :key="a" class="lsa-amount grid h-11 cursor-pointer place-items-center rounded-full text-[15px] font-medium tabular-nums">
        <input v-model="picked" type="radio" class="sr-only" :name="`${id}-amount`" :value="a">
        {{ money(a) }}
      </label>
    </fieldset>

    <div class="mt-3 flex gap-2">
      <LiquidPool ref="pool" v-model:filled="held" class="min-w-0 flex-1" :liquid="liquid">
        <button
          type="button"
          class="lsa-add flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-medium tabular-nums outline-offset-3 outline-inverted focus-visible:outline-2"
          :class="left ? 'bg-inverted text-inverted' : 'bg-elevated text-toned'"
          :disabled="disabled"
          :aria-disabled="!!busy || !left || undefined"
          :aria-busy="busy === 'in'"
          @click="move('in', $event)"
        >
          <template v-if="busy === 'in'">{{ busyLabel }} {{ money(adding) }}</template>
          <template v-else-if="left">{{ addLabel }} {{ money(adding) }}</template>
          <template v-else><UIcon name="i-lucide-check" class="size-4.5" />{{ reachedLabel }}</template>
        </button>
      </LiquidPool>
      <button
        type="button"
        class="lsa-take h-12 shrink-0 rounded-full px-5 text-[15px] font-medium text-highlighted outline-offset-3 outline-inverted focus-visible:outline-2"
        :disabled="disabled || !saved"
        :aria-disabled="!!busy || undefined"
        :aria-busy="busy === 'out'"
        :aria-label="`${takeLabel} ${money(taking)}`"
        @click="move('out', $event)"
      >
        {{ busy === 'out' ? busyLabel : takeLabel }}
      </button>
    </div>

    <p class="mt-3 h-5 text-center text-[13px]/5 text-error" role="alert">{{ failed ? errorText : '' }}</p>
    <p class="sr-only" role="status">{{ said }}</p>
  </section>
</template>

<style>
.lsa-tank {
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: inset 0 0 0 1px var(--ui-border), inset 0 14px 24px -18px rgb(0 0 0 / 0.16);
}

.dark .lsa-tank {
  box-shadow: inset 0 0 0 1px var(--ui-border), inset 0 18px 30px -18px rgb(0 0 0 / 0.7);
}

.lsa-tick {
  background: var(--ui-border-accented);
}

.lsa-tick.lsa-wet {
  background: var(--lpl-ink);
  opacity: 0.55;
}

.lsa-amount {
  color: var(--ui-text);
  box-shadow: inset 0 0 0 1px var(--ui-border);
  transition: box-shadow 0.15s, background-color 0.15s, color 0.15s;
}

.lsa-amount:hover {
  background: var(--ui-bg-elevated);
}

.lsa-amount:has(:checked) {
  color: var(--ui-text-highlighted);
  background: var(--ui-bg-elevated);
  box-shadow: inset 0 0 0 1.5px var(--ui-text-highlighted);
}

.lsa-amount:has(:focus-visible) {
  outline: 2px solid var(--ui-text-highlighted);
  outline-offset: 2px;
}

.lsa-amount:has(:disabled),
.lsa-add:disabled,
.lsa-take:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.lsa-add:not(:disabled, [aria-disabled]),
.lsa-take:not(:disabled, [aria-disabled]) {
  cursor: pointer;
}

.lsa-take {
  box-shadow: inset 0 0 0 1px var(--ui-border-accented);
  transition: background-color 0.15s;
}

.lsa-take:not(:disabled):hover {
  background: var(--ui-bg-elevated);
}
</style>

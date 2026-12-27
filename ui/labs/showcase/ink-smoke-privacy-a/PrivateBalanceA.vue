<script lang="ts">
export interface PrivateTransaction {
  name: string
  detail?: string
  /** Iconify name */
  icon?: string
  /** Negative for money out */
  amount: number
}
</script>

<script setup lang="ts">
import { computed, useId, useTemplateRef } from 'vue'
import InkSmoke from '../../effects/ink-smoke/InkSmoke.vue'
import SmokeValueA from './SmokeValueA.vue'

const props = withDefaults(defineProps<{
  title?: string
  /** Account number, hidden along with the amounts */
  account?: string
  balance: number
  balanceLabel?: string
  transactions?: PrivateTransaction[]
  transactionsLabel?: string
  currency?: string
  locale?: string
  /** Any CSS colour for the smoke; defaults to the text colour */
  color?: string
  /** Amount of smoke, 0–2 */
  intensity?: number
  hideLabel?: string
  showLabel?: string
}>(), {
  title: 'Account',
  account: undefined,
  balanceLabel: 'Balance',
  transactions: () => [],
  transactionsLabel: 'Recent',
  currency: 'EUR',
  locale: 'en',
  color: 'var(--ui-text-highlighted)',
  intensity: 1,
  hideLabel: 'Hide amounts',
  showLabel: 'Show amounts',
})

const hidden = defineModel<boolean>('hidden', { default: false })

const id = useId()
const toggle = useTemplateRef<HTMLElement>('toggle')
const ink = useTemplateRef<InstanceType<typeof InkSmoke>>('ink')
const money = computed(() => new Intl.NumberFormat(props.locale, { style: 'currency', currency: props.currency }))
const signed = computed(() => new Intl.NumberFormat(props.locale, { style: 'currency', currency: props.currency, signDisplay: 'exceptZero' }))

function flip() {
  hidden.value = !hidden.value
  // Opening the eye blows the last smoke away
  if (!hidden.value && toggle.value) ink.value?.trigger(undefined, { preset: 'swirl', target: toggle.value })
}

/** The smoke travels outwards from the button */
function from() {
  const r = toggle.value?.getBoundingClientRect()
  return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}
</script>

<template>
  <section class="ipa w-full max-w-92 rounded-2xl border border-default p-5" :aria-labelledby="`${id}-title`">
    <!-- One body of smoke for the whole card, so plumes from different values run into each other -->
    <InkSmoke ref="ink" :color="color" :intensity="intensity" class="flex! w-full">
      <div class="w-full">
        <header class="flex items-center justify-between gap-4">
          <div class="min-w-0">
            <h3 :id="`${id}-title`" class="text-sm/5 font-semibold text-highlighted">
              {{ title }}
            </h3>
            <SmokeValueA v-if="account" :hidden="hidden" :from="from" :ink="ink" :intensity="intensity" class="text-xs/5 text-muted tabular-nums">
              {{ account }}
            </SmokeValueA>
          </div>
          <button
            ref="toggle"
            type="button"
            class="ipa-eye grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-default outline-offset-2 outline-primary focus-visible:outline-2"
            :aria-label="hideLabel"
            :aria-pressed="hidden"
            :title="hidden ? showLabel : hideLabel"
            @click="flip"
          >
            <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <g class="ipa-open">
                <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" />
                <circle cx="12" cy="12" r="3" />
              </g>
              <path class="ipa-shut" d="M2 8a10.65 10.65 0 0 0 20 0M15 18l-.72-3.25M20 15l-1.73-2.05M4 15l1.73-2.05M9 18l.72-3.25" />
            </svg>
          </button>
        </header>

        <p class="mt-6 text-sm/5 text-muted">
          {{ balanceLabel }}
        </p>
        <SmokeValueA :hidden="hidden" :from="from" :ink="ink" :intensity="intensity * 1.2" :dots="5" class="text-4xl/11 font-semibold tracking-tight text-highlighted tabular-nums">
          {{ money.format(balance) }}
        </SmokeValueA>

        <template v-if="transactions.length">
          <h4 class="mt-6 border-t border-default pt-4 text-xs/5 font-medium text-muted">
            {{ transactionsLabel }}
          </h4>
          <ul class="mt-2 space-y-3">
            <li v-for="(t, i) in transactions" :key="i" class="flex items-center gap-3">
              <span v-if="t.icon" class="grid size-9 shrink-0 place-items-center rounded-full bg-elevated text-toned"><UIcon :name="t.icon" class="size-4" /></span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm/5 font-medium text-highlighted">{{ t.name }}</span>
                <span v-if="t.detail" class="block truncate text-xs/4 text-muted">{{ t.detail }}</span>
              </span>
              <SmokeValueA :hidden="hidden" :from="from" :ink="ink" :intensity="intensity" align="end" class="text-sm/5 font-medium tabular-nums" :class="t.amount > 0 ? 'text-success' : 'text-highlighted'">
                {{ signed.format(t.amount) }}
              </SmokeValueA>
            </li>
          </ul>
        </template>
      </div>
    </InkSmoke>
  </section>
</template>

<style>
.ipa {
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.04), 0 16px 40px -20px rgb(0 0 0 / 0.16);
}

.ipa-eye {
  background: var(--ui-bg-elevated);
  transition: background-color 0.2s, scale 0.2s;
}

.ipa-eye:hover {
  background: var(--ui-bg-accented);
}

.ipa-eye:active {
  scale: 0.93;
}

.ipa-open,
.ipa-shut {
  transform-origin: 12px 12px;
  transition: opacity 0.18s, transform 0.28s cubic-bezier(0.4, 0, 0.2, 1);
}

.ipa-eye[aria-pressed='true'] .ipa-open {
  opacity: 0;
  transform: scaleY(0.1);
}

.ipa-eye[aria-pressed='false'] .ipa-shut {
  opacity: 0;
  transform: translateY(-3px) scaleY(0.4);
}

@media (prefers-reduced-motion: reduce) {
  .ipa-eye,
  .ipa-open,
  .ipa-shut {
    transition: none;
  }
}
</style>

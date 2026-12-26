<script lang="ts">
export interface CardType {
  name: string
  card: 'visa' | 'mastercard' | 'amex' | 'discover' | 'unionpay' | 'unknown'
  pattern: RegExp
  /** Brand mark inside the card frame */
  icon: string
}

// Unknown numbers show the Mastercard mark, as in the original
const unknownCard: CardType = { name: 'Unknown', card: 'unknown', pattern: /.*/, icon: 'i-logos-mastercard' }

export const cardTypes: CardType[] = [
  { name: 'Visa', card: 'visa', pattern: /^4\d{3,}$/, icon: 'i-logos-visa' },
  { name: 'MasterCard', card: 'mastercard', pattern: /^5[1-5]\d{2,}$/, icon: 'i-logos-mastercard' },
  { name: 'American Express', card: 'amex', pattern: /^3[47]\d{2,}$/, icon: 'i-logos-amex' },
  { name: 'Discover', card: 'discover', pattern: /^6(?:011|5\d{2}|4[4-9]\d)\d{12}$/, icon: 'i-logos-discover' },
  { name: 'UnionPay', card: 'unionpay', pattern: /^(?:62|88)\d{14,17}$/, icon: 'i-logos-unionpay' },
  unknownCard,
]

export function detectCardType(number: string): CardType {
  const digits = number.replace(/\D/g, '')
  return cardTypes.find(c => c.pattern.test(digits)) ?? unknownCard
}

/** Groups of four digits: 1234 5678 9012 3456 */
export function formatCardNumber(number: string) {
  const digits = number.replace(/\D/g, '')
  return digits.match(/\d{1,4}/g)?.join(' ') ?? digits
}

const sizes = {
  sm: { base: 'py-2 pe-3 ps-12 text-sm md:text-sm', tooltip: 'pe-9', icon: 'ps-1.5', trailing: 'pe-3', hint: 'text-xs' },
  md: { base: 'py-2 pe-3 ps-12.5 text-base/6 md:text-base/6', tooltip: 'pe-9', icon: 'ps-2', trailing: 'pe-3', hint: 'text-sm' },
  lg: { base: 'py-2.5 pe-3.5 ps-13 text-base/6 md:text-base/6', tooltip: 'pe-9.5', icon: 'ps-2.5', trailing: 'pe-3.5', hint: 'text-sm' },
}
</script>

<script setup lang="ts">
import { computed, ref, useId } from 'vue'

export interface PaymentInputProps {
  label?: string
  /** Helper text below; shown in red when `invalid` */
  hint?: string
  /** Help icon at the end with this tooltip */
  tooltip?: string
  placeholder?: string
  size?: 'sm' | 'md' | 'lg'
  /** Initial digits when `v-model` is not bound */
  defaultValue?: string
  required?: boolean
  hideRequiredIndicator?: boolean
  disabled?: boolean
  invalid?: boolean
  /** Of the formatted text, spaces included */
  maxlength?: number
  id?: string
  name?: string
}

const props = withDefaults(defineProps<PaymentInputProps>(), {
  size: 'md',
  maxlength: 19,
  defaultValue: '',
  label: undefined,
  hint: undefined,
  tooltip: undefined,
  placeholder: undefined,
  id: undefined,
  name: undefined,
})
/** The card number as digits only */
const model = defineModel<string | undefined>({ default: undefined })
defineSlots<{ hint?: () => unknown }>()

const inner = ref(props.defaultValue)
const digits = computed(() => (model.value ?? inner.value).replace(/\D/g, ''))
const formatted = computed(() => formatCardNumber(digits.value))
const card = computed(() => detectCardType(digits.value))
const s = computed(() => sizes[props.size])

const autoId = useId()
const inputId = computed(() => props.id ?? autoId)
const hintId = computed(() => `${inputId.value}-hint`)

function onUpdate(value: string | number | null | undefined) {
  const next = String(value ?? '').replace(/\D/g, '')
  inner.value = next
  model.value = next
}
</script>

<template>
  <div class="upi flex h-max w-full flex-col items-start gap-1.5" :data-invalid="invalid || undefined" :data-size="size">
    <label v-if="label" :for="inputId" class="flex cursor-default items-center gap-0.5 text-sm font-medium text-toned">
      {{ label }}
      <span v-if="required && !hideRequiredIndicator" class="upi-required" aria-hidden="true">*</span>
    </label>

    <UInput
      :id="inputId"
      :model-value="formatted"
      :name="name"
      :placeholder="placeholder"
      :disabled="disabled"
      :required="required"
      :maxlength="maxlength"
      :aria-label="label ? undefined : placeholder"
      :aria-invalid="invalid || undefined"
      :aria-describedby="hint || $slots.hint ? hintId : undefined"
      inputmode="numeric"
      autocomplete="cc-number"
      variant="none"
      class="w-full"
      :ui="{
        root: [
          'upi-group w-full rounded-lg bg-default transition-shadow duration-100 ease-linear',
          disabled && 'cursor-not-allowed opacity-50',
        ],
        base: ['rounded-lg text-highlighted placeholder:text-dimmed disabled:opacity-100', s.base, (tooltip || invalid) && s.tooltip],
        leading: s.icon,
        trailing: s.trailing,
      }"
      @update:model-value="onUpdate"
    >
      <template #leading>
        <span class="pointer-events-none flex h-6 w-8.5 items-center justify-center rounded-[4px] bg-white ring-[0.75px] ring-inset ring-(--ui-border)" :data-card="card.card">
          <span class="upi-mark-box"><UIcon :name="card.icon" class="upi-mark" /></span>
        </span>
      </template>
      <template v-if="tooltip || invalid" #trailing>
        <UIcon v-if="invalid" name="i-lucide-info" class="upi-error pointer-events-none size-4 [--icon-stroke:2.25]" />
        <UTooltip v-else :text="tooltip" :content="{ side: 'top' }">
          <button type="button" class="upi-help flex cursor-pointer outline-none" :aria-label="tooltip">
            <UIcon name="i-lucide-circle-help" class="size-4 [--icon-stroke:2.25]" />
          </button>
        </UTooltip>
      </template>
    </UInput>

    <p v-if="hint || $slots.hint" :id="hintId" class="upi-hint text-muted" :class="s.hint">
      <slot name="hint">
        {{ hint }}
      </slot>
    </p>
  </div>
</template>

<style>
.upi-group { --upi-ring: var(--ui-border-accented); --upi-ring-w: 1px; box-shadow: inset 0 0 0 var(--upi-ring-w) var(--upi-ring), 0 1px 2px rgba(0, 0, 0, 0.05); }
.upi-group:focus-within { --upi-ring: var(--ui-color-primary-500); --upi-ring-w: 2px; }
.dark .upi-group:focus-within { --upi-ring: var(--ui-color-primary-400); }
.upi[data-invalid] .upi-group { --upi-ring: var(--ui-color-error-300); }
.dark .upi[data-invalid] .upi-group { --upi-ring: var(--ui-color-error-500); }
.upi[data-invalid] .upi-group:focus-within { --upi-ring: var(--ui-color-error-500); }
.dark .upi[data-invalid] .upi-group:focus-within { --upi-ring: var(--ui-color-error-400); }

/* Their text-brand-tertiary, fg-quaternary and fg-error-secondary */
.upi-required { color: var(--ui-color-primary-600); }
.dark .upi-required { color: var(--ui-color-neutral-400); }
.upi[data-invalid] .upi-required { color: var(--ui-color-error-600); }
.dark .upi[data-invalid] .upi-required { color: var(--ui-color-error-400); }
.upi-help { color: var(--ui-color-neutral-400); }
.upi-help:hover, .upi-help:focus-visible { color: var(--ui-color-neutral-500); }
.dark .upi-help { color: var(--ui-color-neutral-600); }
.upi-error { color: var(--ui-color-error-500); }
.dark .upi-error { color: var(--ui-color-error-400); }
.upi[data-invalid] .upi-hint { color: var(--ui-color-error-600); }
.dark .upi[data-invalid] .upi-hint { color: var(--ui-color-error-400); }

.upi-mark-box { display: flex; overflow: hidden; }
.upi-mark { display: block; width: 22px; height: 14px; }
/* Only the circles of the Mastercard mark, without its wordmark */
[data-card="mastercard"] .upi-mark-box,
[data-card="unknown"] .upi-mark-box { height: 13.5px; align-items: flex-start; }
[data-card="mastercard"] .upi-mark,
[data-card="unknown"] .upi-mark { height: 17.1px; }
[data-card="visa"] .upi-mark { height: 7.2px; }
[data-card="amex"] .upi-mark-box { border-radius: 4px; }
[data-card="amex"] .upi-mark { width: 24px; height: 24px; }
[data-card="discover"] .upi-mark { width: 28px; height: 4.7px; }
</style>

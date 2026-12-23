<script setup lang="ts">
import { computed, onMounted, ref, useId, useTemplateRef } from 'vue'
import OnboardingFrame from '../onboarding-website/OnboardingFrame.vue'
import ToneSegment from './ToneSegment.vue'
import {
  assistantName, brandFromDomain, cleanDomain, greetingFor, isEmail, LENGTHS, replyFor, TONES,
  type DashboardState, type OnboardingLayout, type OnboardingLength, type OnboardingTone,
} from '../onboarding-website/onboarding'

export interface OnboardingToneValues {
  name: string
  tone: OnboardingTone
  length: OnboardingLength
  handover: boolean
  email: string
}

const props = withDefaults(defineProps<{
  /** The website from the first step – the Knowledge table and the suggested handover address */
  domain?: string
  /** The name from the step before; derived from the domain when left out */
  brand?: string
  /** Short forms from the step before – tags on the assistant's card */
  aliases?: string[]
  /** The assistant's name – "<brand> Assistant" when left out */
  defaultName?: string
  defaultTone?: OnboardingTone
  defaultLength?: OnboardingLength
  /** Hand over to a person when unsure */
  defaultHandover?: boolean
  /** Where it hands over to – support@ the domain when left out */
  defaultEmail?: string
  email?: string
  product?: string
  layout?: OnboardingLayout
  autoFocus?: boolean
  step?: number
  steps?: number
  /** Shows Back in the top bar */
  onBack?: () => void
}>(), {
  domain: 'northwind.com',
  brand: undefined,
  aliases: () => ['Northwind Co.'],
  defaultName: undefined,
  defaultTone: 'neutral',
  defaultLength: 'balanced',
  defaultHandover: true,
  defaultEmail: undefined,
  email: 'alex@northwind.com',
  product: 'Lumen',
  layout: undefined,
  autoFocus: false,
  step: 3,
  steps: 4,
  onBack: undefined,
})
const emit = defineEmits<{ continue: [values: OnboardingToneValues], logout: [] }>()
defineSlots<{ logo?: () => unknown }>()

const id = useId()
const site = cleanDomain(props.domain)
const company = computed(() => props.brand ?? brandFromDomain(site) ?? 'Your company')

const name = ref(props.defaultName ?? assistantName(company.value))
const tone = ref<OnboardingTone>(props.defaultTone)
const length = ref<OnboardingLength>(props.defaultLength)
const handover = ref(props.defaultHandover)
const address = ref(props.defaultEmail ?? `support@${site}`)
const nameInput = useTemplateRef<HTMLInputElement>('nameInput')

const addressInvalid = computed(() => handover.value && !isEmail(address.value))
const canContinue = computed(() => !!name.value.trim() && !addressInvalid.value)

const dashboard = computed<DashboardState>(() => {
  const chosen = name.value.trim()
  return {
    focus: 'chat',
    brand: company.value,
    name: chosen || assistantName(company.value),
    greeting: greetingFor(tone.value, chosen || undefined, company.value),
    aliases: props.aliases,
    sources: site ? [{ domain: site, state: 'learning' }] : [],
    reply: replyFor(tone.value, length.value),
    handoverTo: handover.value ? address.value.trim() || 'a person' : '',
  }
})

function submit() {
  if (!canContinue.value) return
  emit('continue', { name: name.value.trim(), tone: tone.value, length: length.value, handover: handover.value, email: address.value.trim() })
}

onMounted(() => {
  if (props.autoFocus) nameInput.value?.focus({ preventScroll: true })
})
</script>

<template>
  <OnboardingFrame
    title="How should your assistant sound?"
    subtitle="Give it a name, a voice and someone to ask."
    :step="step"
    :steps="steps"
    :back="!!onBack"
    :email="email"
    :product="product"
    :layout="layout"
    :dashboard="dashboard"
    @back="onBack?.()"
    @logout="emit('logout')"
  >
    <template v-if="$slots.logo" #logo>
      <slot name="logo" />
    </template>
    <form class="obt-form" novalidate @submit.prevent="submit">
      <div class="obt-field">
        <label class="obt-label" :for="`${id}-name`">Name</label>
        <span class="obt-input obt-input-firm">
          <input :id="`${id}-name`" ref="nameInput" v-model="name" maxlength="40" spellcheck="false" autocomplete="off" :aria-invalid="!name.trim() || undefined">
        </span>
      </div>
      <div class="obt-field">
        <span :id="`${id}-tone`" class="obt-label">Tone</span>
        <ToneSegment v-model="tone" :options="TONES" :labelledby="`${id}-tone`" />
      </div>
      <div class="obt-field">
        <span :id="`${id}-length`" class="obt-label">Reply length</span>
        <ToneSegment v-model="length" :options="LENGTHS" :labelledby="`${id}-length`" />
      </div>
      <div class="obt-field">
        <div class="obt-switch-row">
          <span :id="`${id}-hand`" class="obt-label">
            Hand over to a person
            <span class="obt-note">When it can't answer for sure</span>
          </span>
          <button type="button" role="switch" class="obt-switch" :aria-checked="handover" :aria-labelledby="`${id}-hand`" @click="handover = !handover">
            <i />
          </button>
        </div>
        <span class="obt-input" :data-disabled="!handover || undefined">
          <input
            v-model="address"
            type="email"
            aria-label="Hand over to"
            autocomplete="email"
            spellcheck="false"
            :disabled="!handover"
            :aria-invalid="addressInvalid || undefined"
          >
        </span>
      </div>
      <button type="submit" class="ob-go obt-go" :disabled="!canContinue">
        Continue<UIcon name="i-hugeicons-arrow-right-02" class="size-3.5" />
      </button>
    </form>
  </OnboardingFrame>
</template>

<style>
.obt-form {
  display: grid;
  gap: 18px;
}
.obt-field {
  display: grid;
  gap: 8px;
}
.obt-label {
  display: grid;
  font-weight: 500;
}
.obt-note {
  color: var(--ob-faint);
  font-size: 12px;
  font-weight: 400;
  line-height: 16px;
}
.obt-input {
  display: flex;
  height: 36px;
  padding: 0 12px;
  border-radius: 8px;
  background: var(--ob-card);
  box-shadow: var(--ob-shadow);
  transition: box-shadow 0.16s, opacity 0.2s;
}
.obt-input-firm {
  box-shadow: var(--ob-shadow-firm);
}
.obt-input:has(input[aria-invalid]) {
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--ob-red) 60%, transparent);
}
.obt-input:focus-within {
  outline: 2px solid var(--ob-focus);
  outline-offset: 1px;
}
.obt-input[data-disabled] {
  opacity: 0.5;
}
.obt-input input {
  flex: 1;
  min-width: 0;
  background: transparent;
  outline: none;
}
.obt-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.obt-switch {
  position: relative;
  flex: none;
  width: 32px;
  height: 20px;
  border-radius: 10px;
  background: var(--ob-line);
  transition: background-color 0.2s;
}
.obt-switch i {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--ob-card);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
  transition: transform 0.24s cubic-bezier(0.23, 1, 0.32, 1);
}
.obt-switch[aria-checked="true"] {
  background: var(--ob-dark);
}
.obt-switch[aria-checked="true"] i {
  background: var(--ob-on-dark);
  transform: translateX(12px);
}
.obt-go {
  margin-top: 4px;
}
</style>

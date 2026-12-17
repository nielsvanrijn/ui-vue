<script setup lang="ts">
import { computed, ref } from 'vue'
import ChipField from './ChipField.vue'
import OnboardingFrame from './OnboardingFrame.vue'
import { assistantName, brandFromDomain, cleanDomain, greetingFor, isDomain, replyFor, type DashboardState, type OnboardingLayout } from './onboarding'

const props = withDefaults(defineProps<{
  /** Domains already known, e.g. from the sign-up email; the first one is the company's own */
  defaultDomains?: string[]
  /** The signed-in account, top right */
  email?: string
  /** Your product's name, for the logo label and the footer */
  product?: string
  /** The dashboard picture: inset panel on the grey page, or edge to edge */
  layout?: OnboardingLayout
  /** Focus the field when the step opens */
  autoFocus?: boolean
  step?: number
  steps?: number
  /** Types this into the field once on load, for demos; stops when someone types */
  autoType?: string
  /** Shows Back in the top bar – leave it out on the first step */
  onBack?: () => void
}>(), {
  defaultDomains: () => [],
  email: 'alex@northwind.com',
  product: 'Lumen',
  layout: undefined,
  autoFocus: false,
  step: 1,
  steps: 4,
  autoType: undefined,
  onBack: undefined,
})
const emit = defineEmits<{ continue: [domains: string[]], logout: [] }>()
defineSlots<{ logo?: () => unknown }>()

const domains = ref(props.defaultDomains.map(cleanDomain).filter(isDomain))
const draft = ref('')

function normalize(raw: string) {
  const value = cleanDomain(raw)
  return isDomain(value) ? { value } : { error: 'That doesn\'t look like a domain – try northwind.com' }
}

const typed = computed(() => {
  const d = cleanDomain(draft.value)
  return isDomain(d) && !domains.value.includes(d) ? d : undefined
})

const dashboard = computed<DashboardState>(() => {
  const brand = brandFromDomain(domains.value[0] ?? typed.value)
  return {
    focus: domains.value.length || draft.value ? 'table' : 'top',
    brand,
    name: brand ? assistantName(brand) : undefined,
    greeting: brand ? greetingFor('neutral', undefined, brand) : undefined,
    reply: brand ? replyFor() : undefined,
    handoverTo: brand ? '' : undefined,
    sources: [
      ...domains.value.map(domain => ({ domain, state: 'learning' as const })),
      ...(typed.value ? [{ domain: typed.value, state: 'queued' as const }] : []),
    ],
  }
})
</script>

<template>
  <OnboardingFrame
    title="What's your company's website?"
    subtitle="Your assistant learns from it. Add your docs or help center, too."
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
    <ChipField
      v-model="domains"
      :placeholder="domains.length ? 'Add another domain' : 'northwind.com'"
      input-label="Website or docs domain"
      add-label="Add domain"
      list-label="Added domains"
      :normalize="normalize"
      empty-error="That doesn't look like a domain – try northwind.com"
      mono
      space-adds
      inputmode="url"
      autocomplete="url"
      :auto-focus="autoFocus"
      :auto-type="autoType"
      @draft="draft = $event"
      @submit="emit('continue', $event)"
    />
  </OnboardingFrame>
</template>

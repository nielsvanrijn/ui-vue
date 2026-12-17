<script setup lang="ts">
import { computed, ref } from 'vue'
import ChipField from '../onboarding-website/ChipField.vue'
import OnboardingFrame from '../onboarding-website/OnboardingFrame.vue'
import { assistantName, brandFromDomain, cleanDomain, greetingFor, replyFor, type DashboardState, type OnboardingLayout } from '../onboarding-website/onboarding'

const props = withDefaults(defineProps<{
  /** The website from the step before – suggests the first name (northwind.com → Northwind) */
  domain?: string
  /** Names already known; replaces the suggestion. The first one is the name the assistant uses */
  defaultNames?: string[]
  email?: string
  product?: string
  layout?: OnboardingLayout
  autoFocus?: boolean
  step?: number
  steps?: number
  /** Types this into the field once on load, for demos; stops when someone types */
  autoType?: string
  /** Shows Back in the top bar */
  onBack?: () => void
}>(), {
  domain: 'northwind.com',
  defaultNames: undefined,
  email: 'alex@northwind.com',
  product: 'Lumen',
  layout: undefined,
  autoFocus: false,
  step: 2,
  steps: 4,
  autoType: undefined,
  onBack: undefined,
})
const emit = defineEmits<{ continue: [names: string[]], logout: [] }>()
defineSlots<{ logo?: () => unknown }>()

const suggested = brandFromDomain(props.domain)
const names = ref<string[]>(props.defaultNames?.length ? [...props.defaultNames] : suggested ? [suggested] : [])
const draft = ref('')

function normalize(raw: string) {
  const value = raw.replace(/\s+/g, ' ').trim()
  if (value.length > 40) return { error: 'Keep it under 40 characters' }
  return value ? { value } : { error: 'Type a name' }
}

const dashboard = computed<DashboardState>(() => {
  const brand = names.value[0] ?? (draft.value.trim() || suggested)
  const typed = draft.value.trim()
  const aliases = names.value.slice(1)
  return {
    focus: 'agent',
    brand,
    name: assistantName(brand),
    greeting: greetingFor('neutral', undefined, brand),
    aliases: typed && names.value.length ? [...aliases, typed] : aliases,
    sources: props.domain ? [{ domain: cleanDomain(props.domain), state: 'learning' }] : [],
    reply: replyFor(),
    handoverTo: '',
  }
})
</script>

<template>
  <OnboardingFrame
    title="What's your company called?"
    subtitle="Your assistant introduces itself with it. Add short forms, too."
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
      v-model="names"
      :placeholder="names.length ? 'Add a short form' : 'Northwind'"
      input-label="Company name"
      add-label="Add name"
      list-label="Company names"
      :normalize="normalize"
      hint="The first name is the one your assistant uses"
      empty-error="Add your company's name"
      autocomplete="organization"
      :auto-focus="autoFocus"
      :auto-type="autoType"
      @draft="draft = $event"
      @submit="emit('continue', $event)"
    />
    <p class="sr-only" aria-live="polite">{{ names.length }} {{ names.length === 1 ? 'name' : 'names' }}</p>
  </OnboardingFrame>
</template>

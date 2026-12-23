<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import AgentMark from '../onboarding-website/AgentMark.vue'
import OnboardingFrame from '../onboarding-website/OnboardingFrame.vue'
import {
  assistantName, brandFromDomain, cleanDomain, greetingFor, prefersReducedMotion, replyFor,
  type DashboardState, type OnboardingLayout, type OnboardingLength, type OnboardingTone,
} from '../onboarding-website/onboarding'

const props = withDefaults(defineProps<{
  /** From the first step – the summary and the Knowledge count */
  domains?: string[]
  /** From the second step; derived from the first domain when left out */
  brand?: string
  aliases?: string[]
  /** The assistant's name from the third step – "<brand> Assistant" when left out */
  name?: string
  tone?: OnboardingTone
  length?: OnboardingLength
  /** Who it hands over to; an empty string reads "Nobody – it answers itself" */
  handoverTo?: string
  email?: string
  product?: string
  layout?: OnboardingLayout
  /** Focus Open dashboard when the step opens */
  autoFocus?: boolean
  step?: number
  steps?: number
  /** Shows Edit on every row; called with the step that row came from */
  onEdit?: (step: 1 | 2 | 3) => void
  /** Shows Back in the top bar */
  onBack?: () => void
}>(), {
  domains: () => ['northwind.com'],
  brand: undefined,
  aliases: () => ['Northwind Co.'],
  name: undefined,
  tone: 'neutral',
  length: 'balanced',
  handoverTo: 'support@northwind.com',
  email: 'alex@northwind.com',
  product: 'Lumen',
  layout: undefined,
  autoFocus: false,
  step: 4,
  steps: 4,
  onEdit: undefined,
  onBack: undefined,
})
const emit = defineEmits<{ finish: [], logout: [] }>()
defineSlots<{ logo?: () => unknown }>()

const sites = computed(() => props.domains.map(cleanDomain))
const company = computed(() => props.brand ?? brandFromDomain(sites.value[0]) ?? 'Your company')
const assistant = computed(() => assistantName(company.value, props.name))
const voice = computed(() => `${props.tone.charAt(0).toUpperCase()}${props.tone.slice(1)}, ${props.length} replies`)

const rows = computed(() => [
  { label: 'Learns from', value: sites.value.join(', '), step: 1 as const },
  { label: 'Name', value: assistant.value, step: 3 as const, mark: true },
  { label: 'Voice', value: voice.value, step: 3 as const },
  { label: 'Hands over to', value: props.handoverTo || 'Nobody – it answers itself', step: 3 as const },
])

const live = ref(false)
const finish = useTemplateRef<HTMLButtonElement>('finish')
let timer: ReturnType<typeof setTimeout> | undefined

const dashboard = computed<DashboardState>(() => ({
  focus: 'top',
  live: live.value,
  brand: company.value,
  name: assistant.value,
  greeting: greetingFor(props.tone, assistant.value, company.value),
  aliases: props.aliases,
  sources: sites.value.map(domain => ({ domain, state: 'learning' })),
  reply: replyFor(props.tone, props.length),
  handoverTo: props.handoverTo,
}))

onMounted(() => {
  if (props.autoFocus) finish.value?.focus({ preventScroll: true })
  if (prefersReducedMotion()) live.value = true
  else timer = setTimeout(() => (live.value = true), 1300)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <OnboardingFrame
    title="Your assistant is ready"
    subtitle="Here's what it knows. You can change all of it later."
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
    <div class="onr">
      <dl class="onr-list">
        <div v-for="row in rows" :key="row.label" class="onr-row" :data-edit="onEdit ? '' : undefined">
          <dt>{{ row.label }}</dt>
          <dd>
            <span class="onr-name" :title="row.value">
              <AgentMark v-if="row.mark" />
              <span class="onr-text">{{ row.value }}</span>
            </span>
          </dd>
          <button v-if="onEdit" type="button" class="onr-edit" :aria-label="`Edit ${row.label.toLowerCase()}`" @click="onEdit(row.step)">
            Edit
          </button>
        </div>
      </dl>
      <button ref="finish" type="button" class="ob-go" @click="emit('finish')">
        Open dashboard<UIcon name="i-hugeicons-arrow-right-02" class="size-3.5" />
      </button>
    </div>
  </OnboardingFrame>
</template>

<style>
.onr {
  display: grid;
  gap: 22px;
}
.onr-list {
  display: grid;
  gap: 4px;
}
.onr-row {
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  height: 36px;
}
.onr-row[data-edit] {
  grid-template-columns: 112px minmax(0, 1fr) auto;
}
.onr-row dt {
  color: var(--ob-faint);
}
.onr-row dd {
  display: flex;
  min-width: 0;
  font-weight: 500;
}
.onr-name {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.onr-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.onr-edit {
  height: 26px;
  padding: 0 8px;
  border-radius: 6px;
  color: var(--ob-faint);
  font-weight: 500;
}
.onr-edit:hover {
  background: var(--ob-line);
  color: var(--ob-ink);
}
</style>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import PricingPlans, { type PlanApp, type PlanFeature, type PricingPlan } from './PricingPlans.vue'

const apps: PlanApp[] = [
  { name: 'Google Analytics', icon: 'i-logos-google-analytics' },
  { name: 'Stripe', icon: 'i-simple-icons-stripe', background: '#635BFF' },
  { name: 'Gmail', icon: 'i-logos-google-gmail' },
  { name: 'Slack', icon: 'i-logos-slack-icon' },
  { name: 'Google Calendar', icon: 'i-logos-google-calendar' },
  { name: 'HubSpot', icon: 'i-simple-icons-hubspot', color: '#FF7A59' },
  { name: 'Notion', icon: 'i-logos-notion-icon' },
]

const FEATURES = ['Unlimited dashboards', 'Custom domains', 'API access', 'Scheduled reports', 'SSO', 'Dedicated onboarding']
function features(on: number[], support: string): PlanFeature[] {
  return [...FEATURES.map((label, i) => ({ label, included: on.includes(i) })), { label: support, included: true }]
}
function limits(visitors: string, seats: string, workspaces: string) {
  return [
    { label: 'Monthly visitors', value: visitors, icon: 'i-lucide-eye' },
    { label: 'Seats', value: seats, icon: 'i-lucide-users' },
    { label: 'Workspaces', value: workspaces, icon: 'i-lucide-folder' },
  ]
}

const plans: PricingPlan[] = [
  {
    name: 'Starter',
    monthly: 29,
    yearly: 24,
    limits: limits('10k', '2', '1'),
    integrations: { sync: 'Hourly', tag: 'Native sync', note: 'Choose 2 of 7', apps },
    features: features([0, 3], 'Email support'),
  },
  {
    name: 'Growth',
    badge: 'Popular',
    monthly: 99,
    yearly: 79,
    limits: limits('100k', '10', '3'),
    integrations: { sync: 'Every 15 min', tag: 'Native sync', note: 'Choose 4 of 7', apps },
    features: features([0, 1, 2, 3], 'Chat + Email support'),
  },
  {
    name: 'Scale',
    monthly: 249,
    yearly: 199,
    limits: limits('1M', 'Unlimited', '10'),
    integrations: { sync: 'Real-time', tag: 'Native sync', note: 'Choose 7 of 7', apps },
    features: features([0, 1, 2, 3, 5], 'Priority support + Slack channel'),
  },
]

// The original lays the block out at 1040px and scales it into the preview
const WIDTH = 1040
const box = ref<HTMLElement>()
const zoom = ref(0.706)
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(([e]) => (zoom.value = Math.min(0.706, (e?.contentRect.width ?? WIDTH) / WIDTH)))
  if (box.value) ro.observe(box.value)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <div ref="box" class="flex w-full justify-center pt-2 pb-6">
    <div :style="{ width: `${WIDTH}px`, zoom }" class="shrink-0">
      <PricingPlans :plans="plans" subtitle="Find the right plan for your team. Start with a 14-day free trial." />
    </div>
  </div>
</template>

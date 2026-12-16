<script setup lang="ts">
import DecisionInbox, { type Decision } from './DecisionInbox.vue'

const decisions: Decision[] = [
  {
    id: 'onboarding',
    title: 'Roll out the new onboarding to everyone?',
    detail: 'Test won with +8% activation · 2 weeks of data',
    primary: 'Roll out',
    secondary: 'Keep testing',
  },
  {
    id: 'renewal',
    title: 'Renew Figma for the design team?',
    detail: '12 seats · $1,800 per year · renews in 5 days',
    primary: 'Renew',
    secondary: 'Change seats',
  },
]
</script>

<template>
  <div class="grid min-h-120 place-items-center px-4 py-8">
    <DecisionInbox :decisions="decisions" />
  </div>
</template>

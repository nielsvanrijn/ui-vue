<script setup lang="ts">
import ThinkingState, { type ThinkingStep } from './ThinkingState.vue'

const steps: ThinkingStep[] = [
  {
    kind: 'search',
    label: 'Searched',
    activeLabel: 'Searching',
    sources: [
      { label: 'Slack – #team-offsite', href: 'https://slack.com', icon: 'i-logos-slack-icon' },
      { label: 'X – @lisbonguide', href: 'https://x.com', icon: 'i-simple-icons-x', dark: true },
      { label: 'Notion – Offsite plan', href: 'https://www.notion.so', icon: 'i-simple-icons-notion' },
      { label: 'Wikipedia – Lisbon', href: 'https://en.wikipedia.org/wiki/Lisbon', icon: 'i-simple-icons-wikipedia' },
    ],
    moreSources: [
      { label: 'Google Drive – Budget', href: 'https://drive.google.com', icon: 'i-logos-google-drive' },
      { label: 'Gmail – Hotel quotes', href: 'https://mail.google.com', icon: 'i-logos-google-gmail' },
      { label: 'visitlisboa.com', href: 'https://www.visitlisboa.com' },
    ],
  },
  { label: 'Reading 7 sources about the trip' },
  { label: 'Comparing flights and hotels' },
  { label: 'Checking dates against the team calendar' },
  { label: 'Drafting the offsite agenda' },
]
</script>

<template>
  <div class="mx-auto min-h-[340px] max-w-[440px]">
    <ThinkingState :steps="steps" loop />
  </div>
</template>

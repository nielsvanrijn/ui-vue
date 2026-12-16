<script setup lang="ts">
import { ref } from 'vue'
import AIAnswer from './AIAnswer.vue'
import type { AnswerSource } from './answer'

const sources: AnswerSource[] = [
  { name: 'Notion', title: 'Offsite plan – shortlist and budget', icon: 'i-logos-notion-icon', href: 'https://notion.so', snippet: 'Budget €4,500 for three nights, 12 people. Shortlist: Alfama, Príncipe Real, Cascais.' },
  { name: 'Slack', title: '#team-offsite – who can make which dates', icon: 'i-logos-slack-icon', href: 'https://slack.com', snippet: '14–16 May works for everyone. Jonas can only join from the second day.' },
  { name: 'Airbnb', title: 'Two linked houses in Alfama, sleeps 12', icon: 'i-logos-airbnb-icon', href: 'https://airbnb.com', snippet: '€960 a night for both houses, rooftop terrace, five minutes from the tram.' },
  { name: 'Google Flights', title: 'Berlin and Munich to Lisbon, 14 May', icon: 'i-logos-google-icon', href: 'https://www.google.com/travel/flights', snippet: 'Direct flights land at 09:40 (BER) and 10:15 (MUC).' },
  { name: 'Hotel Lisboa', title: 'Group rate for 12 rooms, three nights', icon: 'i-lucide-building-2', snippet: '€3,600 for three nights, breakfast included.' },
]

const answer = `**Alfama** is the best fit for the 12-person offsite: walkable, quiet in the mornings and inside the budget you set [1,3].

- **Dates:** 14–16 May works for everyone, Jonas joins on day two [2].
- **Stay:** two linked houses in Alfama come to €2,880 for three nights, about 20% less than the hotel [3,5].
- **Flights:** direct flights from Berlin and Munich land before 10:30, so day one can start after lunch [4].

Book the houses this week – only one May weekend is still free [3].`

const asked = ref<string | null>(null)
</script>

<template>
  <div class="mx-auto grid w-full max-w-[640px] gap-3 py-4">
    <AIAnswer
      question="Where should we hold the team offsite in Lisbon?"
      :sources="sources"
      :answer="answer"
      :follow-ups="['Compare the houses with the hotel', 'Draft a three-day agenda']"
      :on-regenerate="() => {}"
      framed
      @follow-up="q => (asked = q)"
    />
    <p v-if="asked" class="m-0 text-center text-xs text-dimmed">
      Follow-up: {{ asked }}
    </p>
  </div>
</template>

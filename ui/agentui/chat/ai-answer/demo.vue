<script setup lang="ts">
import { ref } from 'vue'
import AIAnswer from './AIAnswer.vue'
import type { AnswerSource } from './answer'

const sources: AnswerSource[] = [
  { name: 'Notion', title: 'Offsite plan – shortlist and budget', icon: 'i-logos-notion-icon', href: 'https://www.notion.so', snippet: 'Budget €4,500 for three nights, 12 people. Shortlist: Alfama, Príncipe Real, Cascais.' },
  { name: 'Slack', title: '#team-offsite – who can make which dates', icon: 'i-logos-slack-icon', href: 'https://slack.com', snippet: '14–16 May works for everyone. Jonas: "I can only fly in on the 15th, will join for day two and three."' },
  { name: 'Wikipedia', title: 'Alfama – the oldest district of Lisbon', icon: 'i-simple-icons-wikipedia', href: 'https://en.wikipedia.org/wiki/Alfama', snippet: 'Narrow lanes on the hill below the castle, between the river and São Jorge. Mostly car-free.' },
  { name: 'Google Flights', title: 'BER and MUC → LIS, Thursday 14 May', icon: 'i-logos-google-icon', href: 'https://www.google.com/travel/flights', snippet: 'Direct: BER 06:55 → LIS 09:40 and MUC 07:30 → LIS 10:15. From €142 return.' },
  { name: 'Airbnb', title: 'Two linked houses in Alfama, sleeps 14', icon: 'i-logos-airbnb-icon', href: 'https://www.airbnb.com', snippet: '€2,880 for 3 nights · 7 bedrooms · rooftop terrace with river view · only 1 weekend left in May.' },
  { name: 'Booking.com', title: 'Hotels in Baixa for 12 guests', icon: 'i-simple-icons-bookingdotcom', href: 'https://www.booking.com', snippet: '12 rooms for 3 nights from €3,600, breakfast included.' },
]

const answer = `**Alfama** is the best fit for the 12-person offsite: walkable, quiet in the mornings and inside the budget you set [1,3].

- **Dates:** 14–16 May works for everyone, Jonas joins on day two [2].
- **Stay:** two linked houses in Alfama come to €2,880 for three nights, about 20% less than the hotel [5,6].
- **Flights:** direct flights from Berlin and Munich land before 10:30, so day one can start after lunch [4].

Book the houses this week – only one May weekend is still free [5].`

const asked = ref<string | null>(null)
</script>

<template>
  <div class="mx-auto grid min-h-[652px] w-full max-w-[640px] content-start gap-3">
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

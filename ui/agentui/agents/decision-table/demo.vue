<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import DecisionTable from './DecisionTable.vue'
import type { DecisionInput, DecisionLogo, DecisionOutput, DecisionRequest, DecisionRule } from './decision-table'
import { man32, man75, woman44, woman65 } from '../../portraits'

const slack: DecisionLogo = { icon: 'i-logos-slack-icon' }
const stripe: DecisionLogo = { icon: 'i-simple-icons-stripe', color: '#635bff' }
const gmail: DecisionLogo = { icon: 'i-logos-google-gmail' }
const linear: DecisionLogo = { icon: 'i-simple-icons-linear', color: '#5e6ad2' }
const intercom: DecisionLogo = { icon: 'i-simple-icons-intercom', color: '#1f8ded' }

const inputs: DecisionInput[] = [
  { id: 'amount', label: 'Amount', type: 'number', format: v => `$${v}`, width: 1.06 },
  { id: 'tier', label: 'Tier', type: 'string', width: 1.48 },
  { id: 'reason', label: 'Reason', type: 'string', width: 1.43 },
  { id: 'days', label: 'Days', type: 'number', format: v => `${v} days`, width: 0.8 },
]
const outputs: DecisionOutput[] = [
  { id: 'decision', label: 'Decision', width: 0.98625 },
  { id: 'next', label: 'Next step', width: 1.18375 },
]

const review = { text: 'Review', tone: 'warn' } as const
const approve = { text: 'Approve', tone: 'ok' } as const
const reject = { text: 'Reject', tone: 'bad' } as const

const rules: DecisionRule[] = [
  { id: 'r1', when: { amount: '> 500' }, then: { decision: review, next: { text: '#refunds', logo: slack } }, note: 'Large refunds need a person' },
  { id: 'r2', when: { amount: '<= 50', days: '<= 30' }, then: { decision: approve, next: { text: 'Refund', logo: stripe } }, note: 'Small and recent' },
  { id: 'r3', when: { amount: '[50..500]', tier: '"Gold", "Platinum"', days: '<= 60' }, then: { decision: approve, next: { text: 'Refund', logo: stripe } }, note: 'Loyal customers get longer' },
  { id: 'r4', when: { reason: '"Damaged", "Lost"', days: '<= 30' }, then: { decision: approve, next: { text: 'Refund', logo: stripe } }, note: 'Our fault' },
  { id: 'r5', when: { reason: '"Changed mind"', days: '> 14' }, then: { decision: reject, next: { text: 'Reply', logo: gmail } }, note: 'Outside the 14-day window' },
  { id: 'r6', when: { days: '> 60' }, then: { decision: reject, next: { text: 'Reply', logo: gmail } }, note: 'Too old' },
  { id: 'r7', when: {}, then: { decision: review, next: { text: 'Ticket', logo: linear } }, note: 'Anything else' },
]

const requests: DecisionRequest[] = [
  { id: 'q1', name: 'Lena Hoffmann', photo: woman44, source: { name: 'Intercom', logo: intercom }, detail: 'Order #4821', values: { amount: 240, tier: 'Gold', reason: 'Damaged', days: 12 } },
  { id: 'q2', name: 'Noah Bennett', photo: man32, source: { name: 'Gmail', logo: gmail }, detail: 'Order #4790', values: { amount: 820, tier: 'Silver', reason: 'Lost', days: 5 } },
  { id: 'q3', name: 'Sofia Marín', photo: woman65, source: { name: 'Intercom', logo: intercom }, detail: 'Order #4655', values: { amount: 120, tier: 'Basic', reason: 'Changed mind', days: 20 } },
  { id: 'q4', name: 'Theo Laurent', photo: man75, source: { name: 'Slack', logo: slack }, detail: 'Order #4702', values: { amount: 300, tier: 'Silver', reason: 'Wrong size', days: 9 } },
]

const current = ref(0)
const request = computed(() => requests[current.value])
let timer: ReturnType<typeof setTimeout> | undefined

// Each decision holds a moment, then the next request comes in
function onDecide() {
  clearTimeout(timer)
  timer = setTimeout(() => (current.value = (current.value + 1) % requests.length), 3200)
}
function pick(id: string) {
  clearTimeout(timer)
  current.value = requests.findIndex(r => r.id === id)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="mx-auto w-full max-w-[756px]">
    <DecisionTable
      name="Refund approval"
      version="v3"
      hit-policy="F"
      :inputs="inputs"
      :outputs="outputs"
      :rules="rules"
      :request="request"
      :history="requests"
      :agent="{ id: 'refunds', name: 'Refund agent' }"
      :on-pick="pick"
      @decide="onDecide"
    />
  </div>
</template>

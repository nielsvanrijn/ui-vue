<script lang="ts">
import type { GateDecision, GateSource } from './ConfidenceGate.vue'

const gmail: GateSource = { name: 'Gmail', logo: 'i-logos-google-gmail' }
const intercom: GateSource = { name: 'Intercom', logo: 'i-simple-icons-intercom' }
const zendesk: GateSource = { name: 'Zendesk', logo: 'i-logos-zendesk-icon' }

// Squares per column of the scale (0.50 … 1.00) and which of them were wrong
const START: [count: number, wrong: number[]][] = [
  [0, []], [4, [0, 2, 3]], [6, [1, 3, 4]], [3, [0]], [5, [1, 3]], [4, []], [6, [4]], [12, []], [11, []], [21, []],
]

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

function history(): GateDecision[] {
  const rnd = seeded(7)
  const list: GateDecision[] = []
  START.forEach(([count, wrong], c) => {
    for (let k = 0; k < count; k++) {
      const score = Math.min(1, 0.5 + c * 0.05 + 0.005 + rnd() * 0.04)
      list.push({ id: `h${c}-${k}`, score: Math.round(score * 100) / 100, correct: !wrong.includes(k) })
    }
  })
  // Oldest first, in the order they came in
  return list.map(d => ({ d, r: rnd() })).sort((a, b) => a.r - b.r).map(x => x.d)
}

const INCOMING: Omit<GateDecision, 'id'>[] = [
  { score: 0.86, correct: true, source: gmail, title: 'Change my address', text: 'We moved last week – please send order #5240 to 14 Elm Street instead.', output: { name: 'intent', value: 'update_address' } },
  { score: 0.97, correct: true, source: intercom, title: 'Charged twice for my order', text: 'I see two payments of $38.00 for order #4821 on my card. Can you refund one of them?', output: { name: 'intent', value: 'refund' } },
  { score: 0.86, correct: true, source: gmail, title: 'Where is my parcel?', text: 'Tracking hasn\'t moved since Monday. The order was #5102 and I need it before Friday.', output: { name: 'intent', value: 'track_order' } },
  { score: 0.71, correct: true, source: zendesk, title: 'Not sure this is for me', text: 'The plan seemed right when I signed up, but we only use it twice a month now. Any options?', output: { name: 'intent', value: 'downgrade' } },
  { score: 0.93, correct: true, source: intercom, title: 'Reset my password', text: 'The reset link in my inbox says it expired. Could you send a new one?', output: { name: 'intent', value: 'account_access' } },
  { score: 0.64, correct: false, source: gmail, title: 'About the invoice', text: 'Your invoice lists 12 seats but we only have 9 people. Also, can we pay yearly?', output: { name: 'intent', value: 'billing_question' } },
  { score: 0.99, correct: true, source: zendesk, title: 'Cancel order #5317', text: 'I ordered the wrong size by mistake. Please cancel it before it ships.', output: { name: 'intent', value: 'cancel_order' } },
  { score: 0.81, correct: true, source: intercom, title: 'Item arrived broken', text: 'The glass lid was cracked when I opened the box. Photos attached.', output: { name: 'intent', value: 'damaged_item' } },
]
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ConfidenceGate from './ConfidenceGate.vue'

const decisions = ref<GateDecision[]>([...history(), { id: 'n0', ...INCOMING[0]! }])
const threshold = ref(0.85)

let n = 1
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    const next = { id: `n${n}`, ...INCOMING[n % INCOMING.length]! }
    n++
    decisions.value = [...decisions.value.slice(-119), next]
  }, 3200)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <ConfidenceGate
    v-model:threshold="threshold"
    :decisions="decisions"
    :model="{ id: 'jev', name: 'Jev', subtitle: 'Reads the intent, typed' }"
    :auto="{ label: 'On its own', via: 'Refund, reply or route' }"
    :review="{ label: 'Human review', via: 'Support team' }"
  >
    <template #source-logo="{ source }">
      <UIcon :name="source.logo!" class="size-4" :class="source.name === 'Intercom' && 'text-[#1f8ded]'" />
    </template>
  </ConfidenceGate>
</template>

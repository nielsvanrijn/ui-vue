<script lang="ts">
import type { GateDecision, GateSource } from './ConfidenceGate.vue'

const gmail: GateSource = { name: 'Gmail', logo: 'i-logos-google-gmail' }
const intercom: GateSource = { name: 'Intercom', logo: 'i-simple-icons-intercom' }

// Squares per column of the scale (0.50 … 1.00) and which of them were wrong
const START: [count: number, wrong: number[]][] = [
  [0, []], [4, [0, 2, 3]], [6, [1, 3, 4]], [3, [0]], [5, [1, 3]], [4, []], [6, [4]], [11, []], [11, []], [21, []],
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

// The messages come in turn; scores and outcomes follow their own longer sequence
const INCOMING: Omit<GateDecision, 'id' | 'score' | 'correct'>[] = [
  { source: gmail, title: 'Change my address', text: 'We moved last week – please send order #5240 to 14 Elm Street instead.', output: { name: 'intent', value: 'update_address' } },
  { source: intercom, title: 'Charged twice for my order', text: 'I see two payments of $38.00 for order #4821 on my card. Can you refund one of them?', output: { name: 'intent', value: 'refund' } },
  { source: gmail, title: 'Where is my parcel?', text: 'Tracking hasn\'t moved since Monday. The order was #5102 and I need it before Friday.', output: { name: 'intent', value: 'track_order' } },
  { source: intercom, title: 'Cancel my subscription', text: 'Please stop the monthly plan from next month on, I\'m switching to the yearly one.', output: { name: 'intent', value: 'cancel' } },
  { source: gmail, title: 'Wrong size arrived', text: 'I ordered the jacket in M and got an L. Can I swap it, or do I return it first?', output: { name: 'intent', value: 'exchange' } },
  { source: intercom, title: 'Is this still on sale?', text: 'The boots were 20% off yesterday. If I order today, do I still get the price?', output: { name: 'intent', value: 'question' } },
]
const SCORES = [0.86, 0.97, 0.86, 0.84, 0.76, 0.89, 0.72, 0.89, 0.61, 0.81, 0.65, 0.78, 0.95, 0.76, 1, 0.83, 0.71, 0.94]
const WRONG = [3, 8, 10]

function incoming(n: number): GateDecision {
  const k = n % SCORES.length
  return { id: `n${n}`, ...INCOMING[n % INCOMING.length]!, score: SCORES[k]!, correct: !WRONG.includes(k) }
}
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ConfidenceGate from './ConfidenceGate.vue'

const decisions = ref<GateDecision[]>([...history(), incoming(0)])
const threshold = ref(0.85)

let n = 1
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    decisions.value = [...decisions.value.slice(-119), incoming(n++)]
  }, 2800)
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

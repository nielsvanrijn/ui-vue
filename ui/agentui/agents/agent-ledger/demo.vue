<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import AgentLedger, { type LedgerEntry } from './AgentLedger.vue'

type Seed = Omit<LedgerEntry, 'at'>
const seeds: Seed[] = [
  { id: 'pr', action: 'Merged PR #482', target: 'Pricing page v2', system: 'GitHub', icon: 'i-simple-icons-github', change: ['pricing-v2', 'main'] },
  { id: 'deploy', action: 'Deployed', target: 'app.example.com', system: 'Vercel', icon: 'i-simple-icons-vercel', change: ['#481', '#483 in production'], dependsOn: ['pr'] },
  { id: 'price', action: 'Changed price', target: 'Pro plan', system: 'Stripe', icon: 'stripe', change: ['$29 / month', '$34 / month'] },
  { id: 'coupon', action: 'Created coupon', target: 'LAUNCH20', system: 'Stripe', icon: 'stripe', detail: '20% off the first year · ends in 7 days' },
  { id: 'faq', action: 'Updated page', target: 'Pricing FAQ', system: 'Notion', icon: 'i-simple-icons-notion', change: ['3 answers', '3 answers rewritten'] },
  { id: 'deals', action: 'Updated 212 deals', target: 'Renewals in Q4', system: 'HubSpot', icon: 'i-simple-icons-hubspot', color: '#ff7a59', change: ['$29 per seat', '$34 per seat'], dependsOn: ['price'] },
  { id: 'slack', action: 'Posted in #launch', target: 'New pricing is live', system: 'Slack', icon: 'i-logos-slack-icon', detail: 'With a link to the pricing page' },
  { id: 'email', action: 'Sent email', target: '3,812 customers', system: 'HubSpot', icon: 'i-simple-icons-hubspot', color: '#ff7a59', detail: 'New price and the code LAUNCH20', dependsOn: ['price', 'coupon'], reversible: false },
]

// The demo runs on its own clock: one 100 ms tick is 2.2 s of agent time
const TICK = 100
const SIM_PER_TICK = 2200
const ADD_AT = [0, 15, 26, 37, 48, 59, 70, 81]
const POINT_AT = 100
const UNDO_AT = 122
const LOOP = 240

const ledger = useTemplateRef('ledger')
const entries = ref<LedgerEntry[]>([])
const undone = ref<string[]>([])
const pointAt = ref<string | null>(null)
const now = ref(0)

let tick = 0
function step() {
  if (tick === LOOP) tick = 0
  if (tick === 0) {
    entries.value = []
    undone.value = []
    pointAt.value = null
  }
  now.value = tick * SIM_PER_TICK
  const i = ADD_AT.indexOf(tick)
  if (i >= 0) entries.value = [...entries.value, { ...seeds[i]!, at: now.value }]
  if (tick === POINT_AT) pointAt.value = 'price'
  if (tick === UNDO_AT) {
    pointAt.value = null
    ledger.value?.undo('price')
  }
  tick++
}

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  step()
  timer = setInterval(step, TICK)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="mx-auto min-h-[490px] w-full max-w-[640px] pt-2">
    <AgentLedger ref="ledger" v-model:undone="undone" :entries="entries" :now="now" :point-at="pointAt" agent="Launch agent">
      <template #icon="{ entry }">
        <!-- Stripe's mark sits on its own rounded tile -->
        <span v-if="entry.icon === 'stripe'" class="grid size-3.5 place-items-center rounded-[3.5px] bg-[#635bff]">
          <UIcon name="i-simple-icons-stripe" class="size-[8.2px] text-white" />
        </span>
        <UIcon v-else :name="entry.icon!" class="size-3.5" :style="entry.color ? { color: entry.color } : undefined" :class="!entry.color && 'text-highlighted'" />
      </template>
    </AgentLedger>
  </div>
</template>

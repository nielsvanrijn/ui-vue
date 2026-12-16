<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ToolCallCard from './ToolCallCard.vue'
import ToolCallGroup from './ToolCallGroup.vue'
import type { ToolCallStatus } from './tool-call'

type Step = { search: ToolCallStatus, fetch?: ToolCallStatus, crm?: ToolCallStatus, open: boolean }

// One agent turn, replayed: search, a fetch that times out and is retried, a CRM lookup, then the group folds
const script: [number, Partial<Step>][] = [
  [1500, { search: 'success', fetch: 'running' }],
  [2700, { fetch: 'error' }],
  [4300, { fetch: 'running' }],
  [5400, { fetch: 'success', crm: 'running' }],
  [6700, { crm: 'success' }],
  [8000, { open: false }],
]
const LOOP = 11400

const step = ref<Step>({ search: 'running', open: false })
const run = ref(0)
let timers: ReturnType<typeof setTimeout>[] = []
let frame = 0

function play() {
  timers = []
  run.value++
  // A fresh group mounts closed and folds open, so each run starts with the opening motion
  step.value = { search: 'running', open: false }
  frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => (step.value = { ...step.value, open: true }))))
  for (const [at, patch] of script) timers.push(setTimeout(() => (step.value = { ...step.value, ...patch }), at))
  timers.push(setTimeout(play, LOOP))
}
onMounted(play)
onBeforeUnmount(() => {
  timers.forEach(clearTimeout)
  cancelAnimationFrame(frame)
})

const groupOpen = computed({ get: () => step.value.open, set: (open: boolean) => (step.value = { ...step.value, open }) })
const done = computed(() => step.value.crm === 'success')
const groupDuration = computed(() => (done.value ? 5000 : step.value.fetch === 'error' ? 2700 : undefined))

const searchResult = {
  results: [
    { title: 'HubSpot Sales Hub pricing', url: 'https://www.hubspot.com/pricing/sales', price_per_seat: 90 },
    { title: 'Pipedrive plans and pricing', url: 'https://www.pipedrive.com/en/pricing', price_per_seat: 49 },
    { title: 'Attio pricing', url: 'https://attio.com/pricing', price_per_seat: 59 },
    { title: 'Salesforce Starter Suite', url: 'https://www.salesforce.com/sales/pricing', price_per_seat: 25 },
    { title: 'Close CRM pricing', url: 'https://www.close.com/pricing', price_per_seat: 49 },
  ],
  total: 5,
  cached: false,
}

function retry() {
  step.value = { ...step.value, fetch: 'running' }
}
</script>

<template>
  <div class="tcd">
    <div class="tcd-chat">
      <p class="tcd-you">
        Compare CRM pricing for our 10-person team and check open deals.
      </p>

      <ToolCallGroup :key="run" v-model:open="groupOpen" class="tcd-group" :duration="groupDuration">
        <ToolCallCard
          name="search_web"
          icon="i-lucide-search"
          :status="step.search"
          :summary="step.search === 'running' ? 'Searching the web for \'CRM pricing 2026\'' : 'Searched the web for \'CRM pricing 2026\''"
          :duration="step.search === 'success' ? 1500 : undefined"
          :args="{ query: 'CRM pricing 2026 small sales team', max_results: 5 }"
          :result="step.search === 'success' ? searchResult : undefined"
        />
        <ToolCallCard
          v-if="step.fetch"
          name="fetch_page"
          icon="i-lucide-file-text"
          :status="step.fetch"
          :summary="step.fetch === 'success' ? 'Read hubspot.com/pricing' : 'Reading hubspot.com/pricing'"
          :duration="step.fetch === 'success' ? 1000 : undefined"
          :args="{ url: 'https://www.hubspot.com/pricing/sales', timeout_ms: 8000 }"
          :result="step.fetch === 'success' ? { status: 200, title: 'Sales Hub Pricing', words: 2140 } : undefined"
          error="Request timed out after 8s – hubspot.com didn't respond."
          :on-retry="retry"
        />
        <ToolCallCard
          v-if="step.crm"
          name="crm.list_deals"
          icon="i-lucide-database"
          :status="step.crm"
          :summary="step.crm === 'success' ? 'Found 4 open deals in negotiation' : 'Looking up open deals'"
          :duration="step.crm === 'success' ? 1200 : undefined"
          :args="{ stage: 'negotiation', owner: 'me', limit: 10 }"
          :result="step.crm === 'success' ? { count: 4, deals: [{ name: 'Northwind', value: 18400 }, { name: 'Globex', value: 9600 }] } : undefined"
        />
      </ToolCallGroup>
    </div>
  </div>
</template>

<style>
.tcd { padding-top: 56px; }
.tcd-chat { display: grid; gap: 18px; width: 460px; max-width: 100%; margin: 0 auto; }
.tcd-you {
  justify-self: end;
  max-width: 88%;
  margin: 0;
  padding: 10px 14px;
  border-radius: 18px 18px 6px 18px;
  background: #f0f0f0;
  color: #171717;
  font-size: 14px;
  line-height: 1.45;
}
.dark .tcd-you { background: #262628; color: #ededed; }
.tcd-group { zoom: 1.08; }
</style>

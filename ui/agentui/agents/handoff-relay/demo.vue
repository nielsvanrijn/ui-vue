<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import HandoffRelay from './HandoffRelay.vue'
import type { RelayAgent, RelayEvent } from './handoff-relay'

const agents: RelayAgent[] = [
  { id: 'triage', name: 'Triage', role: 'Router', model: 'Haiku 5.5', doing: 'classifying the request', mark: '000101111' },
  { id: 'researcher', name: 'Researcher', role: 'Analyst', model: 'Opus 5.5', doing: 'pulling 6 sources', mark: '111111101' },
  { id: 'writer', name: 'Writer', role: 'Author', model: 'GPT-5', doing: 'drafting the summary', mark: '111000111' },
  { id: 'reviewer', name: 'Reviewer', role: 'Approver', model: 'Gemini Pro', doing: 'checking the draft', mark: '101010101' },
]

// Logos are stand-ins in brand colors; pass your own through the logo slot
const intercom = { logo: 'i-simple-icons-intercom', logoColor: '#1f8ded', logoSize: 13.1, logoBg: 'linear-gradient(#fff, #fff) center / 10.4px 10.4px no-repeat #1f8ded' }
const linear = { logo: 'i-simple-icons-linear', logoColor: '#5e6ad2' }
const drive = { logo: 'i-simple-icons-googledrive', logoColor: '#1fa463' }
const notion = { logo: 'i-simple-icons-notion', logoColor: 'var(--ui-text-highlighted)' }
const slack = { logo: 'i-logos-slack-icon' }

const events: RelayEvent[] = [
  { at: 0, agent: 'triage', text: 'Run started', note: 'from Intercom', ...intercom, cost: 0.001 },
  { at: 500, agent: 'triage', text: 'parsing request intent', cost: 0.001 },
  { at: 900, agent: 'triage', text: 'scope: churn analysis', cost: 0.001 },
  { at: 1400, agent: 'triage', text: 'picking research route', ...linear, cost: 0.001 },
  { at: 1800, agent: 'triage', to: 'researcher', text: 'classified as research', cost: 0.002 },
  { at: 3000, agent: 'researcher', text: 'querying Q2 ticket archive', ...intercom, cost: 0.04 },
  { at: 3500, agent: 'researcher', text: '214 tickets matched', ...intercom, cost: 0.04 },
  { at: 4100, agent: 'researcher', text: 'clustering churn themes', cost: 0.04 },
  { at: 4600, agent: 'researcher', text: '6 sources shortlisted', ...drive, cost: 0.03 },
  { at: 5100, agent: 'researcher', to: 'writer', text: '6 sources attached', cost: 0.04 },
  { at: 5900, agent: 'writer', text: 'outlining summary', ...notion, cost: 0.02 },
  { at: 6600, agent: 'writer', text: 'drafting 3 key drivers', ...notion, cost: 0.03 },
  { at: 7100, agent: 'writer', text: 'citing sources', ...drive, cost: 0.02 },
  { at: 7600, agent: 'writer', text: 'attaching draft v1', ...notion, cost: 0.02 },
  { at: 8000, agent: 'writer', to: 'reviewer', text: 'draft v1 attached', cost: 0.02 },
  { at: 9100, agent: 'reviewer', text: 'checking citations', cost: 0.02 },
  { at: 9600, agent: 'reviewer', text: 'policy scan clean', ...linear, cost: 0.01 },
  { at: 10000, agent: 'reviewer', text: 'posting to #cx-insights', ...slack, cost: 0.01 },
  { at: 10500, agent: 'reviewer', text: 'Approved', note: 'Reviewer signed off', end: 'approved', cost: 0.02 },
]

// The demo starts over a few seconds after each run
const run = ref(0)
let timer: ReturnType<typeof setTimeout> | undefined
function again() {
  clearTimeout(timer)
  timer = setTimeout(() => run.value++, 4200)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="hr-stage flex justify-center py-6">
    <HandoffRelay
      :key="run"
      class="w-full max-w-[400px]"
      :agents="agents"
      :events="events"
      task="Summarize churn drivers from Q2 tickets"
      @finish="again"
    />
  </div>
</template>

<style>
.hr-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
</style>

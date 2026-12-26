<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import DecisionTree from './DecisionTree.vue'
import type { Decision, DecisionChoice, TreeLogo } from './decision-tree'

const L = {
  claude: { icon: 'i-simple-icons-claude', color: '#d97757' },
  openai: { icon: 'i-simple-icons-openai' },
  gemini: { icon: 'i-simple-icons-googlegemini', color: '#1c69ff' },
  vercel: { icon: 'i-simple-icons-vercel' },
  github: { icon: 'i-simple-icons-github' },
  posthog: { icon: 'i-simple-icons-posthog' },
  sentry: { icon: 'i-simple-icons-sentry' },
  status: { icon: 'i-simple-icons-statuspage', color: '#0052cc' },
  slack: { icon: 'i-logos-slack-icon' },
  salesforce: { icon: 'i-simple-icons-salesforce', color: '#00a1e0' },
  stripe: { icon: 'i-selfhst-stripe' },
  aws: { icon: 'i-simple-icons-amazonwebservices' },
  datadog: { icon: 'i-simple-icons-datadog', color: '#632ca6' },
  pagerduty: { icon: 'i-simple-icons-pagerduty', color: '#06ac38' },
} satisfies Record<string, TreeLogo>

const script: Decision[] = [
  {
    id: 'incident',
    question: 'Checkout errors jumped to 18% after deploy #482 – what should I do?',
    context: '2,140 errors in 12 minutes · about $3.2k in orders an hour at risk.',
    agent: 'Incident agent',
    model: 'Opus 5.5',
    icon: L.claude,
    risk: 'high',
    options: [
      {
        label: 'Roll back to #481',
        icon: L.vercel,
        pick: true,
        next: {
          question: 'Tell customers about it?',
          options: [
            { label: 'Post on the status page', icon: L.status, pick: true, effects: ['Public · updates every 15 min'], apps: [L.status, L.slack] },
            { label: 'Only tell the team', icon: L.slack, effects: ['#incidents only · nothing public'], apps: [L.slack] },
          ],
        },
      },
      {
        label: 'Ship a hotfix',
        icon: L.github,
        next: {
          question: 'Wait for the test run?',
          options: [
            { label: 'Ship right away', effects: [[{ text: 'Skips 1,284 tests', note: 'The last untested deploy broke search for 20 minutes.', source: 'Incident #311' }]], apps: [L.github, L.vercel] },
            { label: 'After the tests', effects: ['14 min · errors keep coming'], apps: [L.github] },
          ],
        },
      },
      { label: 'Turn the flag off', icon: L.posthog, effects: ['New checkout off for 30%', 'The old one takes over'], apps: [L.posthog, L.sentry] },
    ],
  },
  {
    id: 'renewal',
    question: 'Acme wants 25% off their $84k renewal or they\'ll switch – how should I respond?',
    context: 'Renewal in 9 days · 212 seats · they asked twice on yesterday\'s call.',
    agent: 'Sales agent',
    model: 'GPT-6 Sol',
    icon: L.openai,
    risk: 'medium',
    options: [
      {
        label: 'Offer 15% instead',
        icon: L.salesforce,
        pick: true,
        next: {
          question: 'Tie it to a longer contract?',
          options: [
            { label: 'Only with 2 years', pick: true, effects: ['$71.4k a year until 2028'], apps: [L.salesforce, L.stripe] },
            { label: 'For one year', effects: ['$71.4k · renews at full price'], apps: [L.salesforce] },
          ],
        },
      },
      {
        label: 'Ask the VP',
        icon: L.slack,
        next: {
          question: 'What should I send along?',
          options: [
            { label: 'The call notes', effects: ['Summary of yesterday\'s call'], apps: [L.slack, L.salesforce] },
            { label: 'Usage and margin', effects: [[{ text: 'Margin drops to 41%', note: 'Below the 45% floor finance set for this plan.', source: 'Stripe · revenue report' }]], apps: [L.slack, L.stripe] },
          ],
        },
      },
      { label: 'Accept 25%', icon: L.stripe, effects: [[{ text: '$63k a year · needs sign-off', note: 'Anything above 20% off needs the CRO\'s approval before the quote goes out.', source: 'Salesforce · approval rules' }]], apps: [L.salesforce, L.stripe] },
    ],
  },
  {
    id: 'spend',
    question: 'AWS spend jumped 340% overnight – a stuck export job costs $410 an hour. What should I do?',
    context: 'The job export-nightly has retried 9,800 times since 2:14\u00A0AM.',
    agent: 'Infra agent',
    model: 'Gemini 3.8 Pro',
    icon: L.gemini,
    risk: 'high',
    options: [
      {
        label: 'Stop the job',
        icon: L.aws,
        pick: true,
        next: {
          question: 'What about the half-done export?',
          options: [
            { label: 'Restart from checkpoint', pick: true, effects: ['Re-runs 3 of 8 hours · ~$40'], apps: [L.aws, L.datadog] },
            { label: 'Write it off', effects: [[{ text: 'Yesterday\'s report stays empty', note: 'Finance reads it at 9 AM for the daily close.' }]], apps: [L.aws] },
          ],
        },
      },
      {
        label: 'Set a spend limit',
        icon: L.aws,
        next: {
          question: 'How tight?',
          options: [
            { label: '$50 an hour', effects: [[{ text: 'Throttles 4 other services', note: 'Search and billing share this budget.', source: 'AWS · budget groups' }]], apps: [L.aws] },
            { label: '$200 an hour', effects: ['Only the export slows down'], apps: [L.aws, L.datadog] },
          ],
        },
      },
      { label: 'Page the on-call', icon: L.pagerduty, effects: ['Wakes Maya, on call this week', 'Costs run until she\'s in'], apps: [L.pagerduty, L.slack] },
    ],
  },
]

const ANSWER = 'On it – job stopped, snapshot saved. I\'ll restart it at 11 PM when traffic is low.'
const INSTRUCTION = 'Stop it, keep a snapshot, restart tonight'

let round = 0
const fresh = () => script.map(d => ({ ...d, id: `${d.id}-${round}` }))
const decisions = ref<Decision[]>(fresh())
const tree = ref<InstanceType<typeof DecisionTree>>()
const touched = ref(false)

const timers: ReturnType<typeof setTimeout>[] = []
const at = (ms: number, fn: () => void) => timers.push(setTimeout(() => !touched.value && fn(), ms))

// Each decision plays its own short script, timed from the moment it shows
const plays: Record<string, () => void> = {
  incident: () => {
    at(3000, () => tree.value?.hover(0))
    at(4000, () => tree.value?.choose(0))
    at(5420, () => tree.value?.hover(0))
    at(6220, () => tree.value?.choose(0))
  },
  renewal: () => {
    at(1820, () => tree.value?.peek())
    at(3810, () => (document.activeElement as HTMLElement | null)?.blur())
    at(4530, () => tree.value?.hover(2))
    at(5280, () => tree.value?.hover(0))
    at(5830, () => tree.value?.choose(0))
    at(7250, () => tree.value?.hover(0))
    at(8020, () => tree.value?.choose(0))
  },
  spend: () => {
    at(1570, () => tree.value?.setOther(''))
    for (let n = 1; n <= INSTRUCTION.length; n++) at(1850 + n * 62, () => tree.value?.setOther(INSTRUCTION.slice(0, n)))
    at(4600, () => tree.value?.send())
  },
}
const play = (d?: Decision) => d && plays[d.id.replace(/-\d+$/, '')]?.()

// A decided one leaves after 1.5 s (2.75 s with an answer) and a 0.22 s fade
async function onChoose(d: Decision, choice: DecisionChoice) {
  const i = decisions.value.findIndex(x => x.id === d.id)
  const next = decisions.value[i + 1]
  const leave = ('other' in choice ? 2750 : 1500) + 220 + 40
  if (next) at(leave, () => play(next))
  else {
    timers.push(setTimeout(() => {
      round++
      decisions.value = fresh()
      if (!touched.value) play(decisions.value[0])
    }, leave + 4730))
  }
  if (!('other' in choice)) return
  if (!touched.value) return ANSWER
  return `Okay – I'll ${choice.other.charAt(0).toLowerCase()}${choice.other.slice(1).replace(/\.$/, '')}.`
}

onMounted(() => play(decisions.value[0]))
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="dtd mx-auto flex h-[550px] w-full max-w-[804px] items-center px-6 max-[861px]:h-auto max-[861px]:px-0 max-[861px]:pt-[26px]" @pointerdown="touched = true" @keydown="touched = true">
    <div class="dtd__in w-full">
      <DecisionTree ref="tree" :decisions="decisions" :on-choose="onChoose" />
    </div>
  </div>
</template>

<style>
/* The wide tree needs 756px; from 640px (where the rail layout ends) up to that, zoom it to fit */
.dtd { container-type: inline-size; }
@container (640px <= width < 756px) {
  .dtd__in { width: 756px; flex: none; zoom: tan(atan2(100cqw, 756px)); }
}
</style>

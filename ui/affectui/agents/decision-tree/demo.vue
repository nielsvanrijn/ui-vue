<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import DecisionTree from './DecisionTree.vue'
import type { Decision, DecisionChoice, TreeLogo } from './decision-tree'

const L = {
  claude: { icon: 'i-logos-claude-icon' },
  openai: { icon: 'i-simple-icons-openai' },
  vercel: { icon: 'i-simple-icons-vercel' },
  github: { icon: 'i-simple-icons-github' },
  flags: { icon: 'i-lucide-flag' },
  sentry: { icon: 'i-simple-icons-sentry', color: '#7553ff' },
  status: { icon: 'i-lucide-radio-tower', color: '#1f6feb' },
  slack: { icon: 'i-logos-slack-icon' },
  salesforce: { icon: 'i-logos-salesforce' },
  stripe: { icon: 'i-simple-icons-stripe', color: '#635bff' },
  postgres: { icon: 'i-logos-postgresql' },
  mail: { icon: 'i-logos-google-gmail' },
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
            { label: 'Wait for CI', icon: L.github, pick: true, effects: ['About 9 min · errors keep coming'], apps: [L.github] },
            { label: 'Skip the tests', icon: L.github, effects: [['Deploys now · ', { text: 'untested', note: 'The last skipped run broke search for 20 minutes.', source: 'Incident #311' }]], apps: [L.github, L.vercel] },
          ],
        },
      },
      { label: 'Turn the flag off', icon: L.flags, effects: ['New checkout off for 30%', 'The old one takes over'], apps: [L.flags, L.sentry] },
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
            { label: 'Two years at 15%', icon: L.salesforce, pick: true, effects: ['$143k over two years'], apps: [L.salesforce] },
            { label: 'One year at 15%', icon: L.salesforce, effects: ['$71k · renews next fall'], apps: [L.salesforce] },
          ],
        },
      },
      {
        label: 'Ask the VP',
        icon: L.slack,
        next: {
          question: 'What should I send along?',
          options: [
            { label: 'Usage and margin', icon: L.slack, pick: true, effects: ['One-page summary in Slack'], apps: [L.slack] },
            { label: 'Just the ask', icon: L.slack, effects: ['A two-line DM'], apps: [L.slack] },
          ],
        },
      },
      { label: 'Accept 25%', icon: L.stripe, effects: [[{ text: '$63k a year · needs sign-off', note: 'Above the 20% a rep can give without the VP.', source: 'Discount policy' }]], apps: [L.salesforce, L.stripe] },
    ],
  },
  {
    id: 'dupes',
    question: '3 customers have two active subscriptions – how should I proceed?',
    context: 'All three signed up twice during the checkout outage.',
    agent: 'Billing agent',
    model: 'Sonnet 5.5',
    icon: L.claude,
    risk: 'low',
    options: [
      { label: 'Cancel the newer ones', icon: L.stripe, pick: true, effects: ['Cancels 3 subscriptions · reversible', 'Sends 3 emails'], apps: [L.stripe, L.mail] },
      { label: 'Refund the newer ones', icon: L.stripe, effects: [['Refunds ', { text: '$147 · not reversible', note: 'One charge is two cycles old.' }]], apps: [L.stripe] },
      { label: 'Ask the customers', icon: L.mail, effects: ['Sends 3 emails · waits for answers'], apps: [L.mail] },
    ],
  },
]

let round = 0
const fresh = () => script.map(d => ({ ...d, id: `${d.id}-${round}` }))
const decisions = ref<Decision[]>(fresh())
const tree = ref<InstanceType<typeof DecisionTree>>()
const touched = ref(false)

const timers: ReturnType<typeof setTimeout>[] = []
const at = (ms: number, fn: () => void) => timers.push(setTimeout(() => !touched.value && fn(), ms))

// The demo plays itself – the agent's pick, then its follow-up – until someone takes over
function play() {
  const d = decisions.value[0]
  if (!d) return
  const i = d.options.findIndex(o => o.pick)
  const then = d.options[i]?.next?.options.findIndex(o => o.pick) ?? -1
  at(2600, () => tree.value?.hover(i))
  at(3300, () => tree.value?.choose(i))
  if (then >= 0) at(4600, () => tree.value?.choose(then))
}

async function onChoose(d: Decision, choice: DecisionChoice) {
  await new Promise(r => setTimeout(r, 350))
  setTimeout(() => {
    decisions.value = decisions.value.filter(x => x.id !== d.id)
    if (!decisions.value.length) {
      round++
      decisions.value = fresh()
    }
    if (!touched.value) play()
  }, 2200)
  if ('other' in choice) return `Okay – I'll ${choice.other.charAt(0).toLowerCase()}${choice.other.slice(1).replace(/\.$/, '')}.`
}

onMounted(play)
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="mx-auto w-full max-w-[780px] py-6" @pointerdown="touched = true" @keydown="touched = true">
    <DecisionTree ref="tree" :decisions="decisions" :on-choose="onChoose" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import BeliefTrail, { type BeliefSource } from './BeliefTrail.vue'

const NOTION = { domain: 'Notion', icon: 'i-simple-icons-notion' }
const SLACK = { domain: 'Slack', icon: 'i-logos-slack-icon' }
const DRIVE = { domain: 'Google Drive', icon: 'i-simple-icons-googledrive', color: '#1fa463' }
const GITHUB = { domain: 'GitHub', icon: 'i-simple-icons-github' }
const JIRA = { domain: 'Jira', icon: 'i-simple-icons-jira', color: '#0052cc' }

const stories: { key: string, label: string, question: string, sources: BeliefSource[] }[] = [
  {
    key: 'ai-act',
    label: 'AI Act',
    question: 'Does the AI Act apply to our support chatbot?',
    sources: [
      { id: 'wiki', title: 'AI Act overview', ...NOTION, belief: 68, note: 'Chatbots must tell people they talk to an AI' },
      { id: 'thread', title: '#legal – are support bots minimal risk?', ...SLACK, belief: 55, note: 'Legal thinks support bots are minimal risk' },
      { id: 'qa', title: 'Commission Q&A on the AI Act.pdf', ...DRIVE, belief: 71, note: 'Transparency duties apply to every chatbot' },
      { id: 'repo', title: 'support-bot · model setup', ...GITHUB, belief: 64, note: 'Runs on a third-party model, no fine-tuning' },
      { id: 'memo', title: 'Law firm memo on customer-facing bots', ...DRIVE, belief: 82, note: 'Customer-facing bots are in scope from August' },
      { id: 'ticket', title: 'LEGAL-112 · Chatbot risk review', ...JIRA, belief: 88, note: 'Review concluded: disclosure banner needed' },
    ],
  },
  {
    key: 'soc2',
    label: 'SOC 2 claim',
    question: 'Can our pricing page say we are SOC 2 certified?',
    sources: [
      { id: 'sales', title: '#sales – “we\'re SOC 2, right?”', ...SLACK, belief: 72, note: 'Sales has been saying so on calls' },
      { id: 'security', title: 'Security overview', ...NOTION, belief: 46, note: 'Type I report still in progress' },
      { id: 'letter', title: 'Auditor engagement letter.pdf', ...DRIVE, belief: 24, note: 'Fieldwork starts in March' },
      { id: 'badge', title: 'trust-page · add SOC 2 badge', ...GITHUB, belief: 33, note: 'A badge PR is ready to merge' },
      { id: 'sec', title: 'SEC-41 · Evidence collection', ...JIRA, belief: 18, note: '4 of 11 controls still open' },
      { id: 'export', title: 'Compliance status export.pdf', ...DRIVE, belief: 9, note: 'Audit not started, no report yet' },
    ],
  },
  {
    key: 'launch',
    label: 'Launch date',
    question: 'Should we move the launch to March 12?',
    sources: [
      { id: 'plan', title: 'Launch plan Q1', ...NOTION, belief: 44, note: 'Marketing is booked for March 3' },
      { id: 'blocker', title: '#launch – payments blocker', ...SLACK, belief: 63, note: 'Checkout fails for EU cards' },
      { id: 'pay', title: 'PAY-208 · Checkout regression', ...JIRA, belief: 74, note: 'Fix needs a week of testing' },
      { id: 'calendar', title: 'Release calendar.xlsx', ...DRIVE, belief: 70, note: 'March 12 is free of other releases' },
      { id: 'prs', title: 'release/v3.0 · open PRs', ...GITHUB, belief: 81, note: '9 PRs still waiting for review' },
      { id: 'exec', title: 'Exec sync notes', ...NOTION, belief: 77, note: 'Leadership prefers a safe date' },
    ],
  },
]

const active = ref('ai-act')
const story = computed(() => stories.find(s => s.key === active.value)!)
const sources = ref<BeliefSource[]>([])

let timers: ReturnType<typeof setTimeout>[] = []
function play() {
  timers.forEach(clearTimeout)
  timers = []
  sources.value = []
  const all = story.value.sources
  all.forEach((s, i) => {
    timers.push(setTimeout(() => (sources.value = [...all.slice(0, i), { ...s, belief: undefined }]), 800 + i * 1600))
    timers.push(setTimeout(() => (sources.value = all.slice(0, i + 1)), 1600 + i * 1600))
  })
  timers.push(setTimeout(play, all.length * 1600 + 4800))
}
function pick(key: string) {
  active.value = key
  play()
}
onMounted(play)
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="mx-auto grid w-full max-w-[620px] gap-5 py-6">
    <div class="flex justify-center">
      <div class="btr-tabs inline-flex gap-0.5 rounded-lg p-0.5" role="tablist" aria-label="Question">
        <button
          v-for="s in stories"
          :key="s.key"
          type="button"
          role="tab"
          :aria-selected="active === s.key"
          class="h-6 rounded-md px-3 text-[12px] leading-4 font-medium transition-colors"
          @click="pick(s.key)"
        >
          {{ s.label }}
        </button>
      </div>
    </div>
    <BeliefTrail :sources="sources" :expected="story.sources.length" :question="story.question" />
  </div>
</template>

<style>
.btr-tabs { background: color-mix(in srgb, var(--ui-text-highlighted) 6%, transparent); }
.btr-tabs button { color: color-mix(in srgb, var(--ui-text-highlighted) 50%, transparent); }
.btr-tabs button:hover { color: color-mix(in srgb, var(--ui-text-highlighted) 90%, transparent); }
.btr-tabs button[aria-selected='true'] {
  background: color-mix(in srgb, var(--ui-text-highlighted) 12%, transparent);
  color: color-mix(in srgb, var(--ui-text-highlighted) 90%, transparent);
}
</style>

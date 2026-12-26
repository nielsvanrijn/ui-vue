<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import CollaborationStream from './CollaborationStream.vue'
import type { StreamAgent, StreamMessage, StreamSend } from './stream'

const agents: StreamAgent[] = [
  { id: 'orch', name: 'Orchestrator', model: 'Gemini 3.8', pattern: [0, 0, 0, 1, 1, 1, 1, 1, 1] },
  { id: 'research', name: 'Researcher', model: 'Gemini 3.8 Flash', pattern: [1, 1, 1, 0, 1, 0, 1, 0, 1] },
  { id: 'writer', name: 'Writer', model: 'Sonnet 5.5', pattern: [1, 1, 1, 0, 0, 0, 1, 1, 1] },
  { id: 'coder', name: 'Coder', model: 'Opus 5.5', pattern: [1, 0, 1, 1, 0, 1, 0, 1, 0] },
]

const logos = { Notion: 'i-simple-icons-notion', Figma: 'i-logos-figma', Stripe: 'i-selfhst-stripe' }

const pricing = [
  ['Product', 'Free tier', 'Per seat', 'Annual'],
  ['Linear', '250 issues', '$10', '$8'],
  ['Notion', '10 guests', '$12', '$10'],
  ['Figma', '3 files', '$15', '$12'],
  ['Ours', 'No seat limit', '$12', '$10'],
]
const copy = 'Free – Everything you need to start, no seat limit.\nPro – For growing teams, $12 per seat.\nTeam – Everything, together – for teams of 3 and more.'

const SCRIPT: StreamMessage[] = [
  { id: 'm1', from: 'you', to: 'orch', kind: 'ask', text: 'Launch the new pricing page by Friday – per-seat plans, keep a free tier.', at: '14:02' },
  { id: 'm2', from: 'orch', to: 'research', kind: 'spawn', text: 'Find out what Linear, Notion and Figma charge per seat, and what their free tiers allow.' },
  { id: 'm3', from: 'orch', to: 'writer', kind: 'spawn', text: 'Draft the copy for Free, Pro and Team – short, one line per plan.' },
  {
    id: 'm4', from: 'research', to: 'orch', kind: 'share', at: '14:04', replyTo: 'm2',
    text: 'Linear $10, Notion $12, Figma $15 per seat. All three keep a free tier.',
    attachments: [
      { label: 'web_search ×6', kind: 'tool', meta: '6 searches', preview: ['linear pricing per seat', 'linear free plan limits', 'notion pricing plans', 'notion free plan guests', 'figma pricing professional', 'figma starter plan files'] },
      { label: 'pricing-table.csv', preview: pricing },
    ],
    details: { facts: [{ label: 'Sources', value: '3 pricing pages' }, { label: 'Searches', value: '6' }, { label: 'Took', value: '1 min 48 s' }], items: ['Prices are per seat, billed monthly', 'Annual plans are about 20% cheaper'] },
  },
  { id: 'm5', from: 'writer', to: 'research', kind: 'ask', at: '14:04', replyTo: 'm3', text: 'Do any of them cap seats on the free tier? I\'d like to say ours doesn\'t.' },
  { id: 'm6', from: 'research', to: 'writer', kind: 'reply', at: '14:05', replyTo: 'm5', text: 'None cap seats – Notion limits guests to 10, Linear caps issues at 250.' },
  {
    id: 'm7', from: 'writer', to: 'orch', kind: 'share', at: '14:06', replyTo: 'm3',
    text: 'Copy for the three plans is ready in Notion – Free says “no seat limit”.',
    attachments: [{ label: 'plans-copy.md', preview: copy }],
  },
  { id: 'm8', from: 'orch', to: 'coder', kind: 'spawn', text: 'Build the pricing page from the copy and the table.' },
  {
    id: 'm9', from: 'orch', to: 'coder', kind: 'handoff', at: '14:06',
    text: 'Here\'s everything you need – copy, prices and the Figma frames.',
    attachments: [
      { label: 'src/billing/', preview: ['plans.ts', 'PricingPage.tsx', 'PlanCard.tsx', 'stripe.ts'] },
      { label: 'plans-copy.md', preview: copy },
      { label: 'pricing-table.csv', preview: pricing },
      { label: 'Pricing / Desktop', kind: 'link', meta: 'Figma frame', preview: 'figma.com/design/pricing – frame “Pricing / Desktop”, 1440 × 2200' },
    ],
    details: { facts: [{ label: 'Due', value: 'Friday' }, { label: 'Branch', value: 'pricing-page' }] },
  },
  { id: 'm10', from: 'coder', to: 'writer', kind: 'ask', at: '14:09', text: 'The Team line is two lines too long for its card – can you cut it?' },
  { id: 'm11', from: 'writer', to: 'coder', kind: 'reply', at: '14:09', replyTo: 'm10', text: '“Everything, together – for teams of 3 and more.”' },
  { id: 'm12', from: 'coder', to: 'you', kind: 'question', at: '14:11', replyTo: 'm1', text: 'The brief says Team is $12, the table suggests $15. Which one do I ship? Both prices are ready in Stripe.' },
  {
    id: 'm13', from: 'orch', to: 'all', kind: 'share', at: '14:12',
    text: 'The pricing page is up for review on the preview deploy.',
    attachments: [{ label: 'PR #482', kind: 'link', preview: 'github.com/acme/web/pull/482 – Pricing page with Free, Pro and Team' }],
  },
]

const FIRST = 4
const messages = ref<StreamMessage[]>(SCRIPT.slice(0, FIRST))
let timers: ReturnType<typeof setTimeout>[] = []
let n = FIRST
const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms))

function step() {
  if (n >= SCRIPT.length) {
    later(restart, 5300)
    return
  }
  const m = SCRIPT[n++]!
  if (m.kind === 'spawn') {
    messages.value = [...messages.value, m]
    later(step, 1500)
    return
  }
  messages.value = [...messages.value, { ...m, typing: true }]
  later(() => {
    messages.value = messages.value.map(x => (x.id === m.id ? m : x))
    later(step, 800)
  }, 700)
}
function restart() {
  n = FIRST
  messages.value = SCRIPT.slice(0, FIRST)
  step()
}

let clock = 12
function onSend({ text, to, replyTo }: StreamSend) {
  clearTimeouts()
  const at = `14:${clock++}`
  messages.value = [...messages.value, { id: `you-${Date.now()}`, from: 'you', to: to[0] ?? 'all', kind: replyTo ? 'reply' : 'ask', text, at, replyTo }]
  const who = to[0] && to[0] !== 'all' ? to[0] : 'orch'
  const id = `ack-${Date.now()}`
  later(() => {
    messages.value = [...messages.value, { id, from: who, to: 'you', kind: 'reply', text: '', typing: true }]
    later(() => {
      messages.value = messages.value.map(x => (x.id === id ? { id, from: who, to: 'you', kind: 'reply', at: `14:${clock}`, text: 'Got it – on it now.' } : x))
    }, 1500)
  }, 600)
}

function clearTimeouts() {
  timers.forEach(clearTimeout)
  timers = []
}
onMounted(step)
onBeforeUnmount(clearTimeouts)
</script>

<template>
  <!-- The tablet tier (up to 860px) leaves 84px above the stream, as the original does below 761px -->
  <div class="mx-auto w-full max-w-[804px] px-6 max-[861px]:mt-[84px]">
    <CollaborationStream
      :agents="agents"
      :messages="messages"
      :logos="logos"
      task="Launch the new pricing page"
      live
      :on-send="onSend"
    />
  </div>
</template>

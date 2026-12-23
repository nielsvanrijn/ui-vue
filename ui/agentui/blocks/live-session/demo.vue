<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import LiveSession, { type SessionContext } from './LiveSession.vue'
import type { SessionStep } from './SessionPlan.vue'
import type { StreamAgent, StreamMessage, StreamSend } from '../../agents/collaboration-stream/stream'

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
    details: { facts: [{ label: 'Sources', value: '3 pricing pages' }, { label: 'Searches', value: '6' }, { label: 'Took', value: '1 min 24 s' }] },
  },
  { id: 'm5', from: 'writer', to: 'research', kind: 'ask', at: '14:04', replyTo: 'm3', text: 'Do any of them cap seats on the free tier? I\'d like to say ours doesn\'t.' },
  { id: 'm6', from: 'research', to: 'writer', kind: 'reply', at: '14:05', replyTo: 'm5', text: 'None cap seats – Notion limits guests to 10, Linear caps issues at 250.' },
  {
    id: 'm7', from: 'writer', to: 'orch', kind: 'share', at: '14:06', replyTo: 'm3',
    text: 'Copy for the three plans is ready in Notion – Free says “no seat limit”.',
    attachments: [{ label: 'plans-copy.md', preview: copy }],
  },
  { id: 'm8', from: 'orch', to: 'coder', kind: 'spawn', text: 'Build /pricing from the copy and the table, with the seat picker.' },
  {
    id: 'm9', from: 'orch', to: 'coder', kind: 'handoff', at: '14:06',
    text: 'Here\'s everything you need – copy, prices and the Figma frames.',
    attachments: [
      { label: 'src/billing/', preview: ['plans.ts', 'PricingPage.tsx', 'PlanCard.tsx', 'stripe.ts'] },
      { label: 'plans-copy.md', preview: copy },
      { label: 'pricing-table.csv', preview: pricing },
      { label: 'Pricing / Desktop', kind: 'link', meta: 'Figma frame', preview: 'figma.com/design/pricing – frame “Pricing / Desktop”, 1440 × 2200' },
    ],
  },
  { id: 'm10', from: 'coder', to: 'writer', kind: 'ask', at: '14:09', text: 'The Team line is two lines too long for its card – can you cut it?' },
  { id: 'm11', from: 'writer', to: 'coder', kind: 'reply', at: '14:09', replyTo: 'm10', text: '“Everything, together – for teams of 3 and more.”' },
  { id: 'm12', from: 'coder', to: 'you', kind: 'question', at: '14:11', replyTo: 'm1', text: 'The brief says Team is $12, the table suggests $15. Which one do I ship? Both prices are ready in Stripe.' },
  {
    id: 'm13', from: 'orch', to: 'all', kind: 'share', at: '14:12',
    text: 'The pricing page is up for review on the preview deploy.',
    attachments: [{ label: 'PR #482', kind: 'link', meta: 'GitHub pull request', preview: 'feat/pricing-page – /pricing with the seat picker, ready for review' }],
  },
]

const M = 60_000
const plan = (): SessionStep[] => [
  { id: 'prices', title: 'Compare per-seat prices', agent: 'research', status: 'done', duration: 84_000 },
  { id: 'copy', title: 'Draft the copy for the three plans', agent: 'writer', status: 'active', startedAt: Date.now() - 7 * M - 36_000 },
  { id: 'build', title: 'Build /pricing with the seat picker', agent: 'coder' },
  { id: 'price', title: 'Pick the Team price', agent: 'you' },
  { id: 'review', title: 'Review the preview deploy', agent: 'orch' },
]

// The loop opens on the Writer typing its question, as the original's demo does
const FIRST = 4
const TYPE = 650
const GAP = 790
const SPAWN_GAP = 1540
const HOLD = 5250
const TALK = 18_000
const FILES = 12_800

// The first render is the same on server and client; times start on mount
const opening = () => [...SCRIPT.slice(0, FIRST), { ...SCRIPT[FIRST]!, typing: true }]
const messages = ref<StreamMessage[]>(opening())
const steps = ref<SessionStep[]>(plan())
const startedAt = ref<number>(Date.now() - 9 * M)
const talk = ref(TALK)
const files = ref(FILES)

let timers: ReturnType<typeof setTimeout>[] = []
let n = FIRST
const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms))

function setStep(id: string, patch: Partial<SessionStep>) {
  steps.value = steps.value.map(s => (s.id === id ? { ...s, ...patch } : s))
}

// The context grows as soon as an agent starts writing
function started(m: StreamMessage) {
  talk.value += 3_600
  if (m.id === 'm7') {
    files.value += 6_400
    setStep('copy', { status: 'done', duration: 2 * M + 48_000, startedAt: undefined })
  }
  if (m.id === 'm8') setStep('build', { status: 'active', startedAt: Date.now() - 3 * M })
  if (m.id === 'm9') files.value += 25_600
  if (m.id === 'm12') setStep('price', { status: 'active', startedAt: Date.now() })
  if (m.id === 'm13') {
    files.value += 6_400
    setStep('build', { status: 'done', duration: 3 * M + 30_000, startedAt: undefined })
    setStep('price', { status: 'done', duration: 42_000, startedAt: undefined })
    setStep('review', { status: 'active', startedAt: Date.now() - 48_400 })
  }
}

function arrive(m: StreamMessage) {
  messages.value = messages.value.map(x => (x.id === m.id ? m : x))
  if (n >= SCRIPT.length) later(restart, HOLD)
  else later(step, GAP)
}

function step() {
  const m = SCRIPT[n++]!
  started(m)
  if (m.kind === 'spawn') {
    messages.value = [...messages.value, m]
    later(step, SPAWN_GAP)
    return
  }
  messages.value = [...messages.value, { ...m, typing: true }]
  later(() => arrive(m), TYPE)
}
function begin() {
  n = FIRST + 1
  later(() => arrive(SCRIPT[FIRST]!), TYPE + 170)
}
// A new loop starts fresh, as the original's does: no count-down of the context
const loop = ref(0)
function restart() {
  loop.value++
  messages.value = opening()
  steps.value = plan()
  talk.value = TALK
  files.value = FILES
  startedAt.value = Date.now() - 9 * M
  begin()
}

let clock = 13
function onSend({ text, to, replyTo }: StreamSend) {
  timers.forEach(clearTimeout)
  timers = []
  const at = `14:${clock++}`
  messages.value = [...messages.value, { id: `you-${Date.now()}`, from: 'you', to: to[0] ?? 'all', kind: replyTo ? 'reply' : 'ask', text, at, replyTo }]
  talk.value += 600 + text.length * 12
  if (steps.value.some(s => s.id === 'price' && s.status === 'active')) {
    setStep('price', { status: 'done', duration: Date.now() - (steps.value.find(s => s.id === 'price')?.startedAt as number ?? Date.now()), startedAt: undefined })
    setStep('review', { status: 'active', startedAt: Date.now() })
  }
  const who = to[0] && to[0] !== 'all' ? to[0] : 'orch'
  const id = `ack-${Date.now()}`
  later(() => {
    messages.value = [...messages.value, { id, from: who, to: 'you', kind: 'reply', text: '', typing: true }]
    later(() => {
      messages.value = messages.value.map(x => (x.id === id ? { id, from: who, to: 'you', kind: 'reply', at: `14:${clock}`, text: 'Got it – on it now.' } : x))
    }, 1500)
  }, 600)
}

const context = computed<SessionContext>(() => ({
  limit: 200_000,
  model: 'Opus 5.5',
  modelIcon: 'i-logos-claude-icon',
  parts: [
    { id: 'system', label: 'System prompt', tokens: 4_200 },
    { id: 'tools', label: 'Tools', tokens: 12_800 },
    { id: 'files', label: 'Files', tokens: files.value },
    { id: 'talk', label: 'Conversation', tokens: talk.value },
    { id: 'memory', label: 'Memory', tokens: 3_900, color: 'var(--lsd-memory)' },
  ],
}))

// Laid out at 1016px and zoomed to the preview, like the original; narrow previews keep the stacked layout at full size
const W = 1016
const frame = ref<HTMLElement>()
// Start at the desktop preview's zoom so the server render matches the first frame
const zoom = ref(846 / W)
const fixed = ref(true)
let ro: ResizeObserver | undefined
function fit() {
  const w = frame.value?.clientWidth ?? W
  fixed.value = w >= 640
  zoom.value = fixed.value ? Math.min(1, w / W) : 1
}

onMounted(() => {
  begin()
  ro = new ResizeObserver(fit)
  if (frame.value) ro.observe(frame.value)
  fit()
})
onBeforeUnmount(() => {
  timers.forEach(clearTimeout)
  ro?.disconnect()
})
</script>

<template>
  <div class="px-6 py-10">
    <div ref="frame" class="w-full">
      <div :style="fixed ? { width: `${W}px`, zoom } : undefined" class="pb-1.5">
        <LiveSession
          :key="loop"
          class="lsd"
          :agents="agents"
          :messages="messages"
          task="Launch the new pricing page"
          :steps="steps"
          :started-at="startedAt"
          :context="context"
          :logos="logos"
          live
          :on-send="onSend"
        />
      </div>
    </div>
  </div>
</template>

<style>
.lsd { --lsd-memory: rgb(226 64 140 / 0.72); }
.dark .lsd { --lsd-memory: #f06db5; }
</style>

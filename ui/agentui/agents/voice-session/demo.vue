<script lang="ts">
import type { VoiceLatency, VoiceLevels, VoiceTurn } from './voice-session'

interface Exchange { ask: string, answer: string, ms: number, latency: VoiceLatency, interruptAt?: number }

const HISTORY: VoiceTurn[] = [
  { id: 'h1', speaker: 'person', text: 'Hi, I was billed twice this month.' },
  { id: 'h2', speaker: 'agent', text: 'Sorry about that – let me pull up your account.', responseMs: 700, latency: { endpoint: 190, transcribe: 75, model: 270, voice: 115, network: 50 } },
  { id: 'h3', speaker: 'person', text: 'It\'s the Pro plan.' },
  { id: 'h4', speaker: 'agent', text: 'Found it. You switched to yearly on the 3rd.', responseMs: 760, latency: { endpoint: 190, transcribe: 75, model: 330, voice: 115, network: 50 } },
  { id: 'h5', speaker: 'person', text: 'Right, but the monthly charge still went through.' },
  { id: 'h6', speaker: 'agent', text: 'I see it – both charges are from the same day.', responseMs: 630, latency: { endpoint: 180, transcribe: 70, model: 220, voice: 115, network: 45 } },
  { id: 'h7', speaker: 'person', text: 'Can you check the renewal date?' },
  { id: 'h8', speaker: 'agent', text: 'It renewed an hour before the switch.', responseMs: 450, latency: { endpoint: 150, transcribe: 55, model: 140, voice: 70, network: 35 } },
  { id: 'h9', speaker: 'person', text: 'So why was I charged for the year?' },
  { id: 'h10', speaker: 'agent', text: 'The renewal ran before the switch was applied. I\'ll fix that.', responseMs: 360, latency: { endpoint: 175, transcribe: 70, model: 220, voice: 115, network: 45 } },
]

const SCRIPT: Exchange[] = [
  {
    ask: 'Thanks. I think April was charged twice too.',
    answer: 'I can see both April charges. The second one is a duplicate, so I\'ll refund it right away.',
    ms: 625,
    latency: { endpoint: 180, transcribe: 70, model: 210, voice: 120, network: 45 },
  },
  {
    ask: 'Great. How long does the refund take?',
    answer: 'Refunds usually land in three to five business days, depending on your bank. You\'ll also get an email as soon as it is on its way.',
    ms: 1060,
    latency: { endpoint: 190, transcribe: 80, model: 560, voice: 170, network: 60 },
    interruptAt: 19,
  },
  {
    ask: 'Sorry, could you send that email to my work address instead?',
    answer: 'Of course. I\'ve switched it to your work address and sent the confirmation there.',
    ms: 610,
    latency: { endpoint: 170, transcribe: 60, model: 230, voice: 110, network: 40 },
  },
  {
    ask: 'Perfect, thank you!',
    answer: 'You\'re welcome. Have a great day!',
    ms: 550,
    latency: { endpoint: 160, transcribe: 55, model: 190, voice: 105, network: 40 },
  },
]

// Timing of the call, in ms
const START = 400 // mount to the first word
const RESTART = 750 // reset to the first word
const P_WORD = 381 // the person says a word
const P_TAIL = 420 // last word on screen to silence
const THINK_LAG = 140 // silence to "Thinking"
const A_FIRST = 360 // the agent's second word
const A_WORD = 317 // every agent word after that
const AHEAD = 6 // words shown ahead of the voice
const NEXT = 260 // agent's last word to the next turn
const BARGE = 296 // interruption to the person's first word
const A_TAIL = 350 // agent's last word to silence
const END = 1205 // agent's last word to "Ended"
const HOLD = 3390 // how long the ended call stays

// Deterministic noise so server and client agree
function noise(seed: number) {
  const x = Math.sin(seed * 12.9898) * 43758.5453
  return x - Math.floor(x)
}
// Groups of three bars with a dip after each
function personLevel(i: number) {
  return i % 4 === 3 ? 0.25 : 0.52 + 0.42 * noise(i)
}
function agentLevel(i: number) {
  return i % 4 === 3 ? 0.15 : 0.48 + 0.5 * noise(i + 101)
}

const INITIAL: VoiceLevels[] = Array.from({ length: 84 }, (_, i) => {
  if (i < 18) return { person: personLevel(i) }
  if (i >= 27 && i < 64) return { agent: i % 4 === 3 ? 0.03 : agentLevel(i) }
  return {}
})
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import VoiceSession from './VoiceSession.vue'
import type { VoiceSettingsSection, VoiceStatus } from './voice-session'
import { woman10 } from '../../portraits'

const turns = ref<VoiceTurn[]>([...HISTORY])
const status = ref<VoiceStatus>('listening')
const levels = reactive<VoiceLevels>({ person: 0, agent: 0 })
const paused = ref(false)
const startedAt = ref<number>()
const session = ref(0)
const showTranscript = ref(true)
const opts = reactive({ noise: true, record: false, budget: 800 })

const settings = (): VoiceSettingsSection[] => [
  {
    title: 'Call',
    items: [
      { id: 'transcript', label: 'Show transcript', icon: 'i-lucide-text', checked: showTranscript.value, onSelect: () => (showTranscript.value = !showTranscript.value) },
      { id: 'noise', label: 'Noise reduction', icon: 'i-lucide-audio-waveform', checked: opts.noise, onSelect: () => (opts.noise = !opts.noise) },
      { id: 'record', label: 'Record call', icon: 'i-lucide-circle-dot', checked: opts.record, onSelect: () => (opts.record = !opts.record) },
    ],
  },
  {
    title: 'Latency budget',
    items: [600, 800, 1000].map(b => ({ id: `b${b}`, label: `${b.toLocaleString('en-US')} ms`, icon: 'i-lucide-gauge', checked: opts.budget === b, onSelect: () => (opts.budget = b) })),
  },
  {
    items: [
      { id: 'copy', label: 'Copy transcript', icon: 'i-lucide-copy', onSelect: () => navigator.clipboard?.writeText(turns.value.map(t => `${t.speaker === 'agent' ? 'Atlas' : 'Maya'}: ${t.text}`).join('\n')).catch(() => {}) },
      { id: 'download', label: 'Download recording', icon: 'i-lucide-download' },
    ],
  },
]

// The call as a small state machine on a clock that stops while paused
type Phase = 'wait' | 'person' | 'think' | 'speak' | 'barge' | 'ended'
let phase: Phase = 'wait'
let ex = 0
let t = 0 // ms in this phase
let delay = START
let words: string[] = []

function enter(next: Phase) {
  phase = next
  t = 0
}

function patchLast(patch: Partial<VoiceTurn>) {
  const list = [...turns.value]
  list[list.length - 1] = { ...list[list.length - 1]!, ...patch }
  turns.value = list
}

function startPerson() {
  words = SCRIPT[ex]!.ask.split(' ')
  status.value = 'listening'
  turns.value = [...turns.value, { id: `p${ex}-${session.value}`, speaker: 'person', text: words[0]! }]
  enter('person')
}

function startSpeak() {
  const e = SCRIPT[ex]!
  words = e.answer.split(' ')
  turns.value = [...turns.value, { id: `a${ex}-${session.value}`, speaker: 'agent', text: words.slice(0, AHEAD + 1).join(' '), spoken: 1, responseMs: e.ms, latency: e.latency }]
  status.value = 'speaking'
  enter('speak')
}

// When the agent says word k (0-based), in ms since it started
const sayAt = (k: number) => (k === 0 ? 0 : A_FIRST + (k - 1) * A_WORD)

function interrupt(spoken: number) {
  patchLast({ text: words.slice(0, spoken).join(' '), spoken: undefined, interrupted: true })
  status.value = 'listening'
  ex++
  enter('barge')
}

function restart() {
  ex = 0
  turns.value = [...HISTORY]
  status.value = 'listening'
  startedAt.value = Date.now() - 96_000
  session.value++
  delay = RESTART
  enter('wait')
}

function step(dt: number) {
  t += dt
  levels.person = 0
  levels.agent = 0
  const sample = Math.floor(t / 90)
  if (phase === 'wait') {
    if (t >= delay) startPerson()
  }
  else if (phase === 'person') {
    const end = (words.length - 1) * P_WORD + P_TAIL
    if (t < end) levels.person = personLevel(sample)
    const n = Math.min(words.length, 1 + Math.floor(t / P_WORD))
    if (turns.value[turns.value.length - 1]!.text.split(' ').length !== n) patchLast({ text: words.slice(0, n).join(' ') })
    if (t >= end + THINK_LAG) {
      status.value = 'thinking'
      enter('think')
    }
  }
  else if (phase === 'think') {
    if (t >= SCRIPT[ex]!.ms - THINK_LAG) startSpeak()
  }
  else if (phase === 'speak') {
    const e = SCRIPT[ex]!
    const last = sayAt(words.length - 1)
    const spoken = Math.min(words.length, t < A_FIRST ? 1 : 2 + Math.floor((t - A_FIRST) / A_WORD))
    const shown = Math.min(words.length, spoken + AHEAD)
    const lastEx = ex === SCRIPT.length - 1
    if (!lastEx || t < last + A_TAIL) levels.agent = agentLevel(sample)
    const cur = turns.value[turns.value.length - 1]!
    if (cur.spoken !== spoken || cur.text.split(' ').length !== shown) patchLast({ text: words.slice(0, shown).join(' '), spoken })
    if (e.interruptAt && t >= sayAt(e.interruptAt - 1) + NEXT) interrupt(e.interruptAt)
    else if (lastEx ? t >= last + END : t >= last + NEXT) {
      patchLast({ spoken: undefined })
      if (lastEx) {
        status.value = 'ended'
        enter('ended')
      }
      else {
        ex++
        startPerson()
      }
    }
  }
  else if (phase === 'barge') {
    levels.person = personLevel(sample)
    if (t >= BARGE) startPerson()
  }
  else if (t >= HOLD) {
    restart()
  }
}

function bargeIn() {
  if (phase !== 'speak' || ex === SCRIPT.length - 1) return
  interrupt(turns.value[turns.value.length - 1]!.spoken ?? 0)
}

let timer: ReturnType<typeof setInterval> | undefined
let last = 0
onMounted(() => {
  startedAt.value = Date.now() - 96_000
  last = performance.now()
  timer = setInterval(() => {
    const now = performance.now()
    if (!paused.value) step(now - last)
    last = now
  }, 15)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="flex w-full justify-center py-10">
    <div class="w-full max-w-[480px]">
      <VoiceSession
        :key="session"
        v-model:paused="paused"
        :agent="{ id: 'atlas', name: 'Atlas' }"
        subtitle="Billing support"
        person-name="Maya"
        :person-avatar="woman10"
        :status="status"
        :turns="turns"
        :levels="levels"
        :initial-levels="INITIAL"
        :started-at="startedAt"
        :budget-ms="opts.budget"
        :settings="settings()"
        :show-transcript="showTranscript"
        :on-barge-in="bargeIn"
      />
    </div>
  </div>
</template>

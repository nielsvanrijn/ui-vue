<script lang="ts">
import type { VoiceLatency, VoiceLevels, VoiceTurn } from './voice-session'

interface Exchange { ask: string, answer: string, ms: number, latency: VoiceLatency }

const HISTORY: VoiceTurn[] = [
  { id: 'h1', speaker: 'person', text: 'Hi, I was billed twice this month.' },
  { id: 'h2', speaker: 'agent', text: 'Sorry about that – let me pull up your account.', responseMs: 600, latency: { endpoint: 170, transcribe: 70, model: 200, voice: 115, network: 45 } },
  { id: 'h3', speaker: 'person', text: 'It\'s the Pro plan, monthly.' },
  { id: 'h4', speaker: 'agent', text: 'Found it. You switched plans on the 3rd.', responseMs: 720, latency: { endpoint: 190, transcribe: 75, model: 290, voice: 115, network: 50 } },
  { id: 'h5', speaker: 'person', text: 'Right, I moved to yearly.' },
  { id: 'h6', speaker: 'agent', text: 'Then both charges are for the same month.', responseMs: 630, latency: { endpoint: 180, transcribe: 70, model: 220, voice: 115, network: 45 } },
  { id: 'h7', speaker: 'person', text: 'So why did it charge me again?' },
  { id: 'h8', speaker: 'agent', text: 'Let me check when the renewal ran.', responseMs: 660, latency: { endpoint: 180, transcribe: 75, model: 240, voice: 115, network: 50 } },
  { id: 'h9', speaker: 'person', text: 'Okay, thanks.' },
  { id: 'h10', speaker: 'agent', text: 'The renewal ran before the switch was applied. I\'ll fix that.', responseMs: 625, latency: { endpoint: 175, transcribe: 70, model: 220, voice: 115, network: 45 } },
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
  },
  {
    ask: 'Perfect, that\'s everything. Thanks for the help!',
    answer: 'You\'re welcome, Maya. Have a great rest of your day.',
    ms: 540,
    latency: { endpoint: 160, transcribe: 60, model: 190, voice: 90, network: 40 },
  },
]

// Deterministic noise so server and client agree
function noise(seed: number) {
  const x = Math.sin(seed * 12.9898) * 43758.5453
  return x - Math.floor(x)
}
function talk(i: number) {
  return i % 7 === 6 ? 0.08 : 0.3 + 0.65 * noise(i)
}

const INITIAL: VoiceLevels[] = Array.from({ length: 84 }, (_, i) => (i < 58 ? { agent: i < 3 ? 0 : talk(i) } : {}))
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import VoiceSession from './VoiceSession.vue'
import type { VoiceSettingsSection, VoiceStatus } from './voice-session'

const turns = ref<VoiceTurn[]>([...HISTORY])
const status = ref<VoiceStatus>('listening')
const levels = reactive<VoiceLevels>({ person: 0, agent: 0 })
const paused = ref(false)
const startedAt = ref<number>()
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

// A small state machine that plays the call, one 90ms step at a time
type Phase = 'listen' | 'think' | 'speak' | 'gap'
let phase: Phase = 'listen'
let ex = 0
let t = 0
let step = 0
let words: string[] = []

function begin(next: Phase) {
  phase = next
  t = 0
  const e = SCRIPT[ex]!
  if (next === 'listen') {
    words = e.ask.split(' ')
    status.value = 'listening'
    turns.value = [...turns.value, { id: `p${Date.now()}`, speaker: 'person', text: '' }]
  }
  else if (next === 'think') {
    status.value = 'thinking'
  }
  else if (next === 'speak') {
    words = e.answer.split(' ')
    turns.value = [...turns.value, { id: `a${Date.now()}`, speaker: 'agent', text: e.answer, spoken: 0, responseMs: e.ms, latency: e.latency }]
    status.value = 'speaking'
  }
  else {
    status.value = 'listening'
  }
}

function patchLast(patch: Partial<VoiceTurn>) {
  const list = [...turns.value]
  list[list.length - 1] = { ...list[list.length - 1]!, ...patch }
  turns.value = list
}

function tick() {
  if (paused.value) return
  t += 90
  step++
  const e = SCRIPT[ex]!
  levels.person = 0
  levels.agent = 0
  if (phase === 'listen') {
    const n = Math.min(words.length, Math.floor(t / 300) + 1)
    if (n * 300 + 240 > t) levels.person = talk(step)
    patchLast({ text: words.slice(0, n).join(' ') })
    if (t >= words.length * 300 + 360) begin('think')
  }
  else if (phase === 'think') {
    if (t >= e.ms) begin('speak')
  }
  else if (phase === 'speak') {
    const n = Math.min(words.length, Math.floor(t / 270) + 1)
    if (n < words.length || t < words.length * 270) levels.agent = talk(step + 3)
    patchLast({ spoken: n })
    if (t >= words.length * 270 + 300) {
      patchLast({ spoken: undefined })
      begin('gap')
    }
  }
  else if (t >= 600) {
    ex = (ex + 1) % SCRIPT.length
    if (ex === 0) turns.value = [...HISTORY]
    begin('listen')
  }
}

function bargeIn() {
  if (phase !== 'speak') return
  const last = turns.value[turns.value.length - 1]!
  patchLast({ text: last.text.split(' ').slice(0, last.spoken ?? 0).join(' '), spoken: undefined, interrupted: true })
  begin('gap')
}

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  startedAt.value = Date.now() - 97_000
  begin('listen')
  timer = setInterval(tick, 90)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="flex w-full justify-center py-10">
    <div class="w-full max-w-[480px]">
      <VoiceSession
        v-model:paused="paused"
        :agent="{ id: 'atlas', name: 'Atlas' }"
        subtitle="Billing support"
        person-name="Maya"
        person-avatar="https://randomuser.me/api/portraits/women/44.jpg"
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

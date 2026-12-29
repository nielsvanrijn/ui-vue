<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useTicker } from '../../../motion'
import RunControls from './RunControls.vue'
import type { RunQueued, RunStatus, RunSteer } from './run-controls'

const PLAN_A = 'Day 1 – Alfama and Graça. Start at the Miradouro da Senhora do Monte before the crowds, then walk down through Graça to a late lunch at a tasca near the Feira da Ladra.\n\n'
const PLAN_B = 'Three days it is – the market moves to Day 1\'s afternoon.\n\nDay 2 – Day trip to Setúbal. Grilled cuttlefish by the harbour, a boat out to the dolphins in the Sado estuary, the train back in time for dinner.\n\nDay 3 – Marvila and the river. Breweries in old warehouses, the tile museum on the way, and sunset at Cais do Sodré.'
const PACKING = 'March in Lisbon is mild but changeable – around 17 °C by day, cooler and windy by the river at night.\n\n· A light rain jacket and a warm layer for the evenings\n· Shoes with grip – the calçada gets slippery when it\'s wet\n· A small day bag for the Setúbal trip, sunglasses and sunscreen'
const REPLIES: Record<string, string> = { 'Add a packing list for March weather': PACKING }
const reply = (ask: string) => REPLIES[ask] ?? `On it – a first pass at “${ask}”. I'll keep it short and practical, and check with you before I change anything.`

const prompt = ref<string>()
const answer = ref('')
const status = ref<RunStatus>('idle')
const steers = ref<RunSteer[]>([])
const queue = ref<RunQueued[]>([{ id: 'q1', text: 'Add a packing list for March weather' }])
// Each turn starts from the same base and fills the context as it writes
const BASE = 0.34
const context = ref(BASE)
const took = ref<number>()

// One turn streams its target text; the first one gets steered once it reaches the market
let target = ''
let scripted = false
let elapsed = 0
const host = ref<HTMLElement>()
const writing = ref(false)
useTicker(host, (dt) => {
  elapsed += dt
  tick()
}, { fps: 1000 / 30, active: writing })
let wait: ReturnType<typeof setTimeout> | undefined
let qid = 1

function tick() {
  if (scripted && !steers.value.length && answer.value.length >= PLAN_A.length) {
    steers.value = [{ at: PLAN_A.length, text: 'Keep it to three days' }]
    target = PLAN_A + PLAN_B
  }
  const next = target.slice(0, answer.value.length + 3)
  context.value = Math.min(0.99, BASE + next.length * 0.00042)
  answer.value = next
  if (answer.value.length >= target.length && !(scripted && !steers.value.length)) finish()
}
function stream(delay = 0) {
  writing.value = false
  clearTimeout(wait)
  wait = setTimeout(() => {
    elapsed += delay
    writing.value = true
  }, delay)
}
function startTurn(ask: string) {
  prompt.value = ask
  answer.value = ''
  steers.value = []
  took.value = undefined
  elapsed = 0
  scripted = ask.startsWith('Plan four days')
  target = scripted ? PLAN_A : reply(ask)
  context.value = BASE
  status.value = 'running'
  stream(900)
}
function finish() {
  writing.value = false
  took.value = elapsed / 1000
  status.value = 'done'
  wait = setTimeout(() => {
    const [first, ...rest] = queue.value
    if (!first || status.value !== 'done') return
    queue.value = rest
    startTurn(first.text)
  }, 1100)
}

function send(text: string) {
  startTurn(text)
}
function steer(text: string) {
  steers.value = [...steers.value, { at: answer.value.length, text }]
  scripted = false
  target = `${answer.value}${answer.value.endsWith('\n') || !answer.value ? '' : '\n\n'}Noted – ${text.charAt(0).toLowerCase()}${text.slice(1)}. ${target.slice(answer.value.length)}`
}
function enqueue(text: string) {
  queue.value = [...queue.value, { id: `u${++qid}`, text }]
}
function stop() {
  writing.value = false
  clearTimeout(wait)
  status.value = 'stopped'
}
function resume() {
  status.value = 'running'
  stream()
}
function retry() {
  if (prompt.value) startTurn(prompt.value)
}
function dismiss() {
  writing.value = false
  clearTimeout(wait)
  prompt.value = undefined
  answer.value = ''
  steers.value = []
  status.value = 'idle'
}

onMounted(() => startTurn('Plan four days in Lisbon in March – good food, one day trip, nothing too touristy.'))
onBeforeUnmount(() => clearTimeout(wait))
</script>

<template>
  <div ref="host" class="rcl-stage stage-bleed grid min-h-[600px] place-items-center rounded-lg px-6 py-12 sm:px-[45px]">
    <div class="w-full max-w-[520px]">
      <RunControls
        :agent="{ id: 'travel', name: 'Trip planner' }"
        :prompt="prompt"
        :answer="answer"
        :status="status"
        :steers="steers"
        :queue="queue"
        :context="context"
        :took="took"
        @send="send"
        @steer="steer"
        @queue="enqueue"
        @unqueue="(id) => (queue = queue.filter(q => q.id !== id))"
        @stop="stop"
        @resume="resume"
        @retry="retry"
        @dismiss="dismiss"
      />
    </div>
  </div>
</template>

<style>
.dark .rcl-stage { background: #1f1f21; }
</style>

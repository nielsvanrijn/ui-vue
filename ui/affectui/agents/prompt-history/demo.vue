<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import PromptHistory, { type PromptTurn } from './PromptHistory.vue'

const START: PromptTurn[] = [
  { id: 't1', prompt: 'Draft a launch email for our new pricing', files: ['Pricing launch/', 'launch-email.docx', 'pricing-2027.xlsx'], cost: 0.04 },
  { id: 't2', parent: 't1', prompt: 'Make it shorter', files: ['launch-email.docx'], cost: 0.02 },
  { id: 't3', parent: 't2', prompt: 'Add a line about the free tier', files: ['launch-email.docx', 'pricing-2027.xlsx'], cost: 0.02 },
]

const turns = ref<PromptTurn[]>([...START])
const head = ref<string>()
const draft = ref<{ id: string, text: string } | null>(null)

// Plays two edits back on a loop until someone takes over
const timers: ReturnType<typeof setTimeout>[] = []
let playing = true
const at = (ms: number, fn: () => void) => timers.push(setTimeout(() => playing && fn(), ms))
const patch = (id: string, p: Partial<PromptTurn>) => (turns.value = turns.value.map(t => (t.id === id ? { ...t, ...p } : t)))
const add = (t: PromptTurn) => {
  turns.value = [...turns.value, t]
  head.value = t.id
}

function type(id: string, from: string, keep: number, to: string, start: number, speed: number) {
  let t = start
  for (let n = from.length - 1; n >= keep; n--, t += 28) at(t, () => (draft.value = { id, text: from.slice(0, n) }))
  for (let n = keep + 1; n <= to.length; n++, t += speed) at(t, () => (draft.value = { id, text: to.slice(0, n) }))
  return t
}

function play() {
  turns.value = [...START]
  head.value = undefined
  draft.value = { id: 't2', text: 'Make it shorter' }
  let t = type('t2', 'Make it shorter', 8, 'Make it more playful', 400, 50)
  at(t + 150, () => {
    draft.value = null
    add({ id: 't4', parent: 't1', prompt: 'Make it more playful', files: ['launch-email.docx', 'Email header.fig'], cost: 0.03, status: 'writing' })
  })
  at(t + 950, () => patch('t4', { status: 'done' }))
  at(t + 1450, () => add({ id: 't5', parent: 't4', prompt: 'Keep it under 80 words', files: ['launch-email.docx'], cost: 0.02, status: 'writing' }))
  at(t + 2250, () => patch('t5', { status: 'done' }))
  t = type('t5', '', 0, 'Add a P.S. about annual plans', t + 2650, 36)
  at(t + 150, () => {
    draft.value = null
    add({ id: 't6', parent: 't4', prompt: 'Add a P.S. about annual plans', files: ['annual-plans.pdf', 'launch-email.docx', 'annual-plans.pptx'], cost: 0.02, status: 'writing' })
  })
  at(t + 950, () => patch('t6', { status: 'done' }))
  at(t + 3800, play)
}

function stop() {
  if (!playing) return
  playing = false
  timers.forEach(clearTimeout)
  draft.value = null
  turns.value = turns.value.map(t => (t.status === 'writing' ? { ...t, status: 'done' } : t))
}

let n = 0
function edit(turn: PromptTurn, prompt: string) {
  const id = `e${++n}`
  const writing = turns.value.find(t => t.status === 'writing')
  if (writing) patch(writing.id, { status: 'stopped' })
  add({ id, parent: turn.parent, prompt, files: turn.files?.slice(0, 1), cost: 0.02, status: 'writing' })
  timers.push(setTimeout(() => patch(id, { status: 'done' }), 1200))
}

// Opens a version you left at its newest turn
function open(turn: PromptTurn) {
  let id = turn.id
  for (let next; (next = turns.value.findLast(t => t.parent === id));) id = next.id
  head.value = id
}

onMounted(play)
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="mx-auto flex min-h-[300px] w-full max-w-[580px] items-start py-10" @pointerdown="stop" @keydown="stop">
    <PromptHistory
      :turns="turns"
      :head="head"
      :draft="draft"
      chat="Launch email"
      :agent="{ id: 'writer', name: 'Writer' }"
      :on-edit="edit"
      :on-open="open"
    />
  </div>
</template>

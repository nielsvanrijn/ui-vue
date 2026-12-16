<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import PromptHistory, { type PromptTurn } from './PromptHistory.vue'

// Ids are picked so each answer gets the same pixel mark as the original demo
const START: PromptTurn[] = [
  { id: 't1x2', prompt: 'Draft a launch email for our new pricing', files: ['Pricing launch/', 'launch-email.docx', 'pricing-2027.xlsx'], cost: 0.04 },
  { id: 't2b2', parent: 't1x2', prompt: 'Make it shorter', files: ['launch-email.docx'], cost: 0.02 },
  { id: 't3x', parent: 't2b2', prompt: 'Add a line about the free tier', files: ['launch-email.docx', 'pricing-2027.xlsx'], cost: 0.02 },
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

// Opens the box on a turn, clears it and types the new prompt
function type(id: string, from: string, to: string, start: number) {
  at(start, () => (draft.value = { id, text: from }))
  at(start + 340, () => (draft.value = { id, text: '' }))
  for (let n = 1; n <= to.length; n++) at(start + 340 + n * 32.5, () => (draft.value = { id, text: to.slice(0, n) }))
  return start + 340 + to.length * 32.5
}

function play() {
  turns.value = [...START]
  head.value = undefined
  draft.value = null
  const t = type('t2b2', 'Make it shorter', 'Make it more playful', 40)
  at(t + 185, () => {
    draft.value = null
    add({ id: 't4f1', parent: 't1x2', prompt: 'Make it more playful', files: ['launch-email.docx', 'Email header.fig'], cost: 0.03, status: 'writing' })
  })
  at(t + 1385, () => patch('t4f1', { status: 'done' }))
  at(t + 1975, () => add({ id: 't5o', parent: 't4f1', prompt: 'Keep it under 80 words', files: ['launch-email.docx'], cost: 0.02, status: 'writing' }))
  at(t + 3185, () => patch('t5o', { status: 'done' }))
  const u = type('t5o', 'Keep it under 80 words', 'Add a P.S. about annual plans', t + 3195)
  at(u + 505, () => {
    draft.value = null
    add({ id: 't6w', parent: 't4f1', prompt: 'Add a P.S. about annual plans', files: ['annual-plans.pdf', 'launch-email.docx', 'annual-plans.pptx'], cost: 0.02, status: 'writing' })
  })
  at(u + 1715, () => patch('t6w', { status: 'done' }))
  at(u + 4715, play)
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
  <div class="mx-auto flex min-h-[470px] w-full max-w-[580px] items-start pt-16 pb-10" @pointerdown="stop" @keydown="stop">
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

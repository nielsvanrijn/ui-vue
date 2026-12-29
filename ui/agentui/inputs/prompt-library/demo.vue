<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import PromptLibrary, { type PromptTemplate } from './PromptLibrary.vue'

const templates: PromptTemplate[] = [
  {
    id: 'meeting',
    title: 'Summarize a meeting',
    category: 'Notes',
    body: 'Summarize the meeting below for {audience} in under {length}. Lead with the decisions, then list open questions about {topic}.',
    variables: { audience: { description: 'Who reads the summary' }, length: { description: 'How long it may be', default: '150 words' }, topic: { description: 'What to collect questions on' } },
  },
  {
    id: 'release',
    title: 'Write release notes',
    category: 'Product',
    body: 'Write release notes for {product} {version} for {audience}. Keep the tone {tone} and group the changes into New, Improved and Fixed.',
    variables: { product: { description: 'Name of the product' }, version: { description: 'Version number, e.g. 2.4' }, audience: { description: 'Who reads the notes' }, tone: { description: 'How it should sound', default: 'friendly' } },
  },
  {
    id: 'error',
    title: 'Explain an error',
    category: 'Debug',
    body: 'Explain this {language} error in plain words: {error}. Say what most likely caused it and suggest a fix that works with {framework}.',
    variables: { language: { description: 'Language or runtime' }, error: { description: 'The error message' }, framework: { description: 'Framework you use' } },
  },
  {
    id: 'cold',
    title: 'Draft a cold email',
    category: 'Sales',
    body: 'Write a short cold email to {name} at {company} about {offer}. Keep it under {length} and end with one clear question.',
    variables: { name: { description: 'Who you write to' }, company: { description: 'Their company' }, offer: { description: 'What you offer' }, length: { description: 'How long it may be', default: '120 words' } },
  },
]

const chosen = ref('meeting')
const lib = ref<InstanceType<typeof PromptLibrary>>()
// Bumped to start a template over: the card mounts again, empty
const run = ref(0)

// Fills three templates on a loop until someone takes over
const SCRIPT: { id: string, fill: [string, string][] }[] = [
  { id: 'release', fill: [['product', 'Relay'], ['version', '2.4'], ['audience', 'existing customers']] },
  { id: 'error', fill: [['language', 'TypeScript'], ['error', 'Cannot read properties of undefined'], ['framework', 'Next.js']] },
  { id: 'meeting', fill: [['audience', 'the design team'], ['topic', 'the onboarding flow']] },
]
const timers: ReturnType<typeof setTimeout>[] = []
let playing = true
const root = ref<HTMLElement>()
const onScreen = useOnScreen(root)
const at = (ms: number, fn: () => void) => timers.push(setTimeout(() => playing && fn(), ms))

function play(step: number, start: number, wait: number) {
  const s = SCRIPT[step % SCRIPT.length]!
  at(start, () => (chosen.value = s.id))
  let t = start + wait - 520
  for (const [name, value] of s.fill) {
    t += 520
    for (let n = 1; n <= value.length; n++) {
      at(t, () => lib.value?.fill(name, value.slice(0, n)))
      if (n < value.length) t += 80
    }
  }
  at(t + 3600, () => run.value++)
  // Out of view the next template waits
  at(t + 4500, () => {
    if (onScreen.value) play(step + 1, 0, 520)
    else watch(onScreen, () => playing && play(step + 1, 0, 520), { once: true })
  })
}

function stop() {
  playing = false
  timers.forEach(clearTimeout)
}

onMounted(() => play(0, 400, 2500))
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div ref="root" class="mx-auto flex min-h-[330px] w-full max-w-[620px] items-start py-10" @pointerdown="stop" @keydown="stop">
    <PromptLibrary :key="run" ref="lib" v-model="chosen" :templates="templates" />
  </div>
</template>

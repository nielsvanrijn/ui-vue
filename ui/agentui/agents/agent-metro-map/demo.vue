<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import AgentMetroMap, { type MetroLine, type MetroStation } from './AgentMetroMap.vue'

const BASE: MetroStation[] = [
  { id: 'question', label: 'Question', col: 0, row: 0, labelSide: 'above', detail: 'A customer asks why exports time out.' },
  { id: 'search', label: 'Search', col: 1, row: 0, labelSide: 'above', detail: 'Researcher searches past tickets and the docs.' },
  { id: 'read', label: 'Read docs', col: 2, row: 0, labelSide: 'above', detail: 'Reads the export and queue docs.' },
  { id: 'brief', label: 'Brief', col: 0, row: 2, labelSide: 'below', detail: 'The release brief for v2.4.' },
  { id: 'split', label: 'Split work', col: 1, row: 2, labelSide: 'aboveLeft', detail: 'Planner splits the release into code, notes and checks.' },
  { id: 'branch', label: 'Branch', col: 2, row: 1, labelSide: 'above', tools: [{ name: 'GitHub', logo: 'i-simple-icons-github' }] },
  { id: 'fix', label: 'Write fix', col: 3, row: 1, labelSide: 'below', detail: 'Coder writes the fix for the export timeout.', tools: [{ name: 'GitHub', logo: 'i-simple-icons-github' }] },
  { id: 'tests', label: 'Tests', col: 4, row: 1, labelSide: 'above', duration: '1m 40s' },
  { id: 'track', label: 'Track', col: 3, row: 2, labelSide: 'below', detail: 'Planner watches every line and keeps Linear up to date.', tools: [{ name: 'Linear', logo: 'i-logos-linear-icon' }, { name: 'Slack – #release', logo: 'i-logos-slack-icon' }] },
  { id: 'draft', label: 'Draft notes', col: 2, row: 3, labelSide: 'below', detail: 'Writer drafts the release notes.' },
  { id: 'shots', label: 'Screenshots', col: 3, row: 3, labelSide: 'above' },
  { id: 'proof', label: 'Proofread', col: 4, row: 3, labelSide: 'right' },
  { id: 'help', label: 'Help article', col: 5, row: 4, labelSide: 'below' },
  { id: 'translate', label: 'Translate', col: 6, row: 4, labelSide: 'above' },
  { id: 'publish', label: 'Publish docs', col: 7, row: 4, labelSide: 'below' },
  { id: 'review', label: 'Review', col: 5, row: 2, labelSide: 'aboveRight', detail: 'Code and notes meet for one review.' },
  { id: 'e2e', label: 'E2E tests', col: 7, row: 3, labelSide: 'below' },
  { id: 'load', label: 'Load test', col: 8, row: 3, labelSide: 'below' },
  { id: 'staging', label: 'Staging', col: 6, row: 2, labelSide: 'below', tools: [{ name: 'Vercel', logo: 'i-simple-icons-vercel' }] },
  { id: 'signoff', label: 'Sign-off', col: 8, row: 2, labelSide: 'right' },
  { id: 'prod', label: 'Production', col: 9, row: 1, labelSide: 'above', detail: 'Ship v2.4 to everyone.', tools: [{ name: 'Vercel', logo: 'i-simple-icons-vercel' }] },
]

interface Run { at: string, status: MetroLine['status'] }
const LINES: Omit<MetroLine, 'at' | 'status'>[] = [
  { id: 'planner', name: 'Planner', model: 'Claude Opus 5.5', logo: 'i-logos-claude-icon', stations: ['brief', 'split', 'track', 'review', 'staging', 'signoff', 'prod'] },
  { id: 'coder', name: 'Coder', model: 'GPT-5.5 Codex', logo: 'i-simple-icons-openai', stations: ['split', 'branch', 'fix', 'tests', 'review'] },
  { id: 'writer', name: 'Writer', model: 'Gemini 3 Pro', logo: 'i-selfhst-google-gemini', stations: ['split', 'draft', 'shots', 'proof', 'review'] },
  { id: 'researcher', name: 'Researcher', model: 'Claude Sonnet 4.5', logo: 'i-logos-claude-icon', stations: ['question', 'search', 'read', 'fix'] },
  { id: 'qa', name: 'QA', model: 'GPT-5.5', logo: 'i-simple-icons-openai', stations: ['review', 'e2e', 'load', 'signoff'] },
  { id: 'support', name: 'Support', model: 'Gemini 3 Flash', logo: 'i-selfhst-google-gemini', stations: ['proof', 'help', 'translate', 'publish'] },
]
const START: Record<string, Run> = {
  planner: { at: 'brief', status: 'running' },
  coder: { at: 'split', status: 'idle' },
  writer: { at: 'split', status: 'idle' },
  researcher: { at: 'question', status: 'running' },
  qa: { at: 'review', status: 'idle' },
  support: { at: 'proof', status: 'idle' },
}

const runs = ref<Record<string, Run>>({ ...START })
const waiting = ref(false)

const lines = computed<MetroLine[]>(() => LINES.map(l => ({ ...l, ...runs.value[l.id]! })))
const stations = computed<MetroStation[]>(() => BASE.map(s => (s.id === 'signoff' && waiting.value ? { ...s, status: 'waiting' } : s)))

// The run, tick by tick: [line, station, status?]
type Move = [string, string, MetroLine['status']?]
const SCRIPT: Move[][] = [
  [['planner', 'split'], ['researcher', 'search']],
  [['coder', 'branch', 'running'], ['writer', 'draft', 'running'], ['planner', 'track'], ['researcher', 'read']],
  [['coder', 'fix'], ['writer', 'shots'], ['researcher', 'fix', 'done']],
  [['coder', 'tests'], ['writer', 'proof']],
  [['support', 'help', 'running'], ['coder', 'review', 'done']],
  [['writer', 'review', 'done'], ['support', 'translate']],
  [['qa', 'e2e', 'running'], ['planner', 'review'], ['support', 'publish', 'done']],
  [['planner', 'staging'], ['qa', 'load']],
  [['planner', 'signoff'], ['qa', 'signoff', 'done']],
]
const TICK = 1840

let step = 0
let timer: ReturnType<typeof setTimeout> | undefined
const host = ref<HTMLElement>()
const onScreen = useOnScreen(host)
// A step that comes due out of view waits until the map is back
let held: (() => void) | undefined
function later(run: () => void, ms: number) {
  clearTimeout(timer)
  held = undefined
  timer = setTimeout(() => (onScreen.value ? run() : (held = run)), ms)
}
watch(onScreen, (on) => {
  if (!on || !held) return
  const run = held
  held = undefined
  run()
})
function next() {
  const out = { ...runs.value }
  for (const [id, at, status] of SCRIPT[step++]!) out[id] = { at, status: status ?? out[id]!.status }
  runs.value = out
  // The last tick reaches Sign-off, which waits for a person
  if (step < SCRIPT.length) later(next, TICK)
  else {
    waiting.value = true
    later(approve, 4200)
  }
}
function approve() {
  waiting.value = false
  runs.value = { ...runs.value, planner: { at: 'prod', status: 'done' } }
  later(restart, 4700)
}
function reject() {
  waiting.value = false
  later(restart, 2500)
}
function restart() {
  step = 0
  runs.value = { ...START }
  later(next, TICK)
}

onMounted(() => later(next, 1450))
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div ref="host" class="mx-auto max-w-[804px]">
    <AgentMetroMap title="Ship v2.4" :lines="lines" :stations="stations" @approve="approve" @reject="reject" />
  </div>
</template>

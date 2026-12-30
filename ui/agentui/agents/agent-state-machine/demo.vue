<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import AgentStateMachine from './AgentStateMachine.vue'
import type { MachineState, MachineTransition } from './machine'

const GITHUB = { name: 'GitHub', logo: 'i-simple-icons-github' }
const LINEAR = { name: 'Linear', logo: 'i-simple-icons-linear', color: '#5e6ad2' }
const NOTION = { name: 'Notion', logo: 'i-simple-icons-notion' }
const SLACK = { name: 'Slack', logo: 'i-logos-slack-icon' }

const BASE: MachineState[] = [
  { id: 'plan', label: 'Planning', color: '#8b5cf6', tools: [LINEAR, NOTION], col: 0, row: 0, description: 'Breaks the request into steps and picks the next one.' },
  { id: 'tool', label: 'Calling tool', color: '#0ea5e9', tools: [GITHUB, LINEAR, SLACK], col: 1, row: 0, description: 'Calls one tool and waits for its result.' },
  { id: 'read', label: 'Reading results', color: '#14b8a6', tools: [GITHUB, NOTION], col: 2, row: 0 },
  { id: 'write', label: 'Writing answer', color: '#ec4899', tools: [GITHUB, SLACK], col: 3, row: 0 },
  { id: 'memory', label: 'Recalling memory', color: '#6366f1', tools: [NOTION], col: 0, row: 1, description: 'Looks up what it learned in earlier runs.' },
  { id: 'ask', label: 'Waiting for you', kind: 'waiting', tools: [SLACK], col: 1, row: 1, description: 'Wants to post the fix in #releases – needs your approval.' },
  { id: 'tests', label: 'Running tests', color: '#84cc16', tools: [GITHUB], col: 2, row: 1 },
  { id: 'done', label: 'Done', kind: 'final', col: 3, row: 1 },
  { id: 'delegate', label: 'Delegating', color: '#f97316', tools: [{ name: 'Claude', logo: 'i-logos-claude-icon' }, GITHUB], col: 1, row: 2, description: 'Hands a big piece to a sub-agent.' },
  { id: 'fix', label: 'Fixing error', kind: 'error', tools: [GITHUB, LINEAR], col: 2, row: 2 },
]
const EDGES: MachineTransition[] = [
  { from: 'plan', to: 'tool', label: 'needs data' },
  { from: 'tool', to: 'read', label: 'tool result' },
  { from: 'read', to: 'write', label: 'enough to answer' },
  { from: 'read', to: 'plan', label: 'not enough' },
  { from: 'tool', to: 'tool', label: 'timeout, retry', detail: 'GitHub timed out after 30s – retried with a smaller page size.' },
  { from: 'plan', to: 'memory', label: 'needs context' },
  { from: 'memory', to: 'plan', label: 'recalled' },
  { from: 'plan', to: 'ask', label: 'needs approval' },
  { from: 'ask', to: 'tool', label: 'approved' },
  { from: 'plan', to: 'delegate', label: 'too big' },
  { from: 'delegate', to: 'read', label: 'sub-agent done' },
  { from: 'read', to: 'tests', label: 'code changed' },
  { from: 'tests', to: 'write', label: 'tests pass' },
  { from: 'tests', to: 'fix', label: 'tests fail' },
  { from: 'fix', to: 'tests', label: 'fixed' },
  { from: 'write', to: 'done', label: 'answered' },
]
// [state, time shown for it, ms before the next step]
const SCRIPT: [string, number, number][] = [
  ['plan', 2000, 1980],
  ['memory', 3000, 1650],
  ['plan', 3000, 1410],
  ['tool', 4000, 1570],
  ['read', 2000, 1640],
  ['plan', 5000, 1340],
  ['delegate', 38000, 2065],
  ['read', 5000, 1565],
  ['plan', 6000, 1395],
  ['ask', 41000, 3395],
  ['tool', 8000, 1400],
  ['tool', 12000, 1650],
  ['read', 7000, 1565],
  ['tests', 13000, 1815],
  ['fix', 9000, 1810],
  ['tests', 26000, 1570],
  ['write', 12000, 2230],
  ['done', 0, 4220],
]

const states = ref<MachineState[]>([])
const transitions = ref<MachineTransition[]>([])
const current = ref('plan')
let step = 0
let timer: ReturnType<typeof setTimeout> | undefined

function reset() {
  step = 0
  states.value = BASE.map(s => ({ ...s, visits: s.id === 'plan' ? 1 : 0, time: s.id === 'plan' ? SCRIPT[0]![1] : 0 }))
  transitions.value = EDGES.map(e => ({ ...e, count: 0 }))
  current.value = 'plan'
}
reset()

const host = ref<HTMLElement>()
const onScreen = useOnScreen(host)
function schedule() {
  clearTimeout(timer)
  if (!onScreen.value) return
  timer = setTimeout(advance, SCRIPT[step]![2])
}

function advance() {
  const next = SCRIPT[step + 1]
  if (!next) {
    reset()
    return schedule()
  }
  const from = SCRIPT[step]![0]
  const [to, time] = next
  step++
  transitions.value = transitions.value.map(t => (t.from === from && t.to === to ? { ...t, count: (t.count ?? 0) + 1 } : t))
  states.value = states.value.map(s => (s.id === to ? { ...s, visits: (s.visits ?? 0) + 1, time } : s))
  current.value = to
  schedule()
}

onMounted(schedule)
watch(onScreen, schedule)
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div ref="host" class="mx-auto max-w-[56rem]">
    <AgentStateMachine
      :agent="{ id: 'atlas', name: 'Atlas', model: 'Claude Opus 5.5', logo: 'i-logos-claude-icon' }"
      :states="states"
      :transitions="transitions"
      :current="current"
      @approve="advance"
      @reject="advance"
    />
  </div>
</template>

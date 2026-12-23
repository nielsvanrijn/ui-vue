<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentTrail, { type TrailStep, type TrailSubstep } from './AgentTrail.vue'

const FOUND: TrailSubstep = { title: 'Found the empty-cart case', detail: 'cart.ts:142' }
const GUARD: TrailSubstep = { title: 'Added a guard and 2 tests', detail: '+18 −3' }
const SUITE: TrailSubstep = { title: 'Running the test suite', detail: '182/214' }
const PASS: TrailSubstep = { title: 'All tests pass', detail: '214/214' }
const ENTRY: TrailSubstep = { title: 'Added a 2.4.1 entry', detail: 'CHANGELOG.md' }
const ISSUE: TrailSubstep = { title: 'Linked issue #318' }
const run = (s: TrailSubstep): TrailSubstep => ({ ...s, state: 'running' })

const GITHUB = { logo: 'i-simple-icons-github', name: 'GitHub' }

function initial(startedAt?: number): TrailStep[] {
  return [
    { id: 'read', title: 'Read the bug report', state: 'done', duration: 8000, tool: { logo: 'i-simple-icons-linear', name: 'Linear', color: '#5e6ad2' } },
    { id: 'repro', title: 'Reproduce the crash', state: 'done', duration: 34000, tool: { logo: 'i-simple-icons-vercel', name: 'Vercel' } },
    { id: 'patch', title: 'Patch the checkout form', state: 'running', status: 'Editing', startedAt, tool: GITHUB, substeps: [FOUND, run(GUARD)] },
    { id: 'notes', title: 'Write the release note', state: 'pending', tool: { logo: 'i-simple-icons-notion', name: 'Notion' } },
    { id: 'pr', title: 'Open a pull request', state: 'pending', gate: true, ask: 'Open PR #482 “Fix crash on empty cart” against main – 3 files, 214 tests passing', tool: GITHUB },
  ]
}

const steps = ref<TrailStep[]>(initial())
let timers: ReturnType<typeof setTimeout>[] = []
const at = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))
const patch = (id: string, change: Partial<TrailStep>) => (steps.value = steps.value.map(s => (s.id === id ? { ...s, ...change } : s)))

function play() {
  timers.forEach(clearTimeout)
  timers = []
  steps.value = initial(Date.now() - 21_000)
  at(5150, () => patch('patch', { status: 'Testing', substeps: [FOUND, GUARD, run(SUITE)] }))
  at(12_650, () => patch('patch', { status: 'Editing', substeps: [FOUND, GUARD, SUITE, run(PASS)] }))
  at(15_250, () => {
    patch('patch', { state: 'done', duration: 52_000, substeps: [FOUND, GUARD, SUITE, PASS] })
    patch('notes', { state: 'running', status: 'Writing', startedAt: Date.now(), substeps: [run(ENTRY)] })
  })
  at(20_250, () => patch('notes', { substeps: [ENTRY, run(ISSUE)] }))
  at(25_250, () => {
    patch('notes', { state: 'done', duration: 11_000, substeps: [ENTRY, ISSUE] })
    patch('pr', { state: 'waiting' })
  })
  at(39_250, play)
}

function approve() {
  timers.forEach(clearTimeout)
  timers = []
  patch('pr', { state: 'running', status: 'Opening', startedAt: Date.now() })
  at(2200, () => patch('pr', { state: 'done', duration: 2000 }))
  at(6000, play)
}
function decline() {
  timers.forEach(clearTimeout)
  timers = []
  patch('pr', { state: 'declined' })
  at(4000, play)
}

onMounted(play)
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <!-- Reserved height, top-aligned, so the card keeps its place as steps fold (as in the original) -->
  <div class="flex min-h-[270px] items-start justify-center">
    <AgentTrail
      title="Fix the checkout crash"
      :agent="{ name: 'Claude Code', logo: 'i-logos-claude-icon' }"
      :steps="steps"
      @approve="approve"
      @decline="decline"
    />
  </div>
</template>

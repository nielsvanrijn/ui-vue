<script setup lang="ts">
import { computed, ref } from 'vue'
import { useTicker } from '../../../motion'
import AgentTiming, { type TimingHandoff, type TimingParticipant, type TimingSegment } from './AgentTiming.vue'

const participants: TimingParticipant[] = [
  { id: 'you', name: 'You', kind: 'person' },
  { id: 'lead', name: 'Lead', mark: '000111101' },
  { id: 'coder', name: 'Coder', mark: '101101010' },
  { id: 'tester', name: 'Tester', mark: '111111111' },
  { id: 'reviewer', name: 'Reviewer', mark: '101010101' },
  { id: 'docs', name: 'Docs', mark: '111010111' },
]

// The whole run as a script – the demo plays it back by moving now
const script: TimingSegment[] = [
  { who: 'lead', state: 'thinking', start: 0.6, end: 4, label: 'Planning the fix' },
  { who: 'lead', state: 'tool', start: 4, end: 8, label: 'search_code' },
  { who: 'lead', state: 'thinking', start: 9, end: 10.5, label: 'Splitting the work' },
  { who: 'coder', state: 'thinking', start: 9, end: 11.5, label: 'Reading the cart code' },
  { who: 'coder', state: 'tool', start: 11.5, end: 15, label: 'read_file' },
  { who: 'coder', state: 'thinking', start: 15, end: 17, label: 'Finding the rounding error' },
  { who: 'coder', state: 'tool', start: 17, end: 22.5, label: 'edit_file' },
  { who: 'tester', state: 'tool', start: 23.5, end: 29, label: 'run_tests' },
  { who: 'reviewer', state: 'thinking', start: 25, end: 26.5, label: 'Reading the diff' },
  { who: 'reviewer', state: 'tool', start: 26.5, end: 29.5, label: 'review_diff' },
  { who: 'tester', state: 'thinking', start: 29, end: 30, label: 'Reading the results' },
  { who: 'reviewer', state: 'thinking', start: 29.5, end: 31.2, label: 'Writing notes' },
  { who: 'lead', state: 'thinking', start: 30.5, end: 33, label: 'Checking the change' },
  { who: 'lead', state: 'waiting', start: 33.5, end: 39.5, label: 'Approve the fix?' },
  { who: 'lead', state: 'tool', start: 40, end: 44, label: 'open_pull_request' },
  { who: 'docs', state: 'thinking', start: 40.6, end: 41.6, label: 'Reading the change' },
  { who: 'docs', state: 'tool', start: 41.6, end: 43.6, label: 'update_changelog' },
]
const flow: TimingHandoff[] = [
  { from: 'you', to: 'lead', at: 0.2, label: 'Fix the cart total bug' },
  { from: 'lead', to: 'coder', at: 8.6, label: 'Fix rounding in cart.ts' },
  { from: 'coder', to: 'tester', at: 23, label: 'Run the cart tests' },
  { from: 'coder', to: 'reviewer', at: 24.6, label: 'Review the rounding fix' },
  { from: 'tester', to: 'lead', at: 30.2, label: 'All 48 tests pass' },
  { from: 'reviewer', to: 'lead', at: 31.5, label: 'Looks good, one nit' },
  { from: 'lead', to: 'you', at: 33.2, label: 'Approve the fix?' },
  { from: 'you', to: 'lead', at: 39.6, label: 'Approved' },
  { from: 'lead', to: 'docs', at: 40.2, label: 'Add it to the changelog' },
  { from: 'docs', to: 'lead', at: 43.9, label: 'Changelog updated' },
  { from: 'lead', to: 'you', at: 44.4, label: 'Pull request #482 is ready' },
]
const SPAN = 46
// The run plays at about three times real speed, then rests on the finished view
const PLAY = 15
const REST = 3.2

const now = ref(0)
const playing = ref(true)
const host = ref<HTMLElement>()
let t = 0
useTicker(host, (dt) => {
  t += dt / 1000
  if (t > PLAY + REST) t = 0
  now.value = Math.min(SPAN, (t / PLAY) * SPAN)
  playing.value = t < PLAY + 0.25
}, { fps: 30 })

// Your run would pass what happened so far: started steps, open ones without an end
const stage = computed(() => script.map(s => (s.start > now.value ? 0 : s.end! > now.value ? 1 : 2)).join(''))
const segments = computed(() => script.filter((_, i) => stage.value[i] !== '0').map(s => (stage.value[script.indexOf(s)] === '1' ? { ...s, end: undefined } : s)))
const passed = computed(() => flow.filter(h => h.at <= now.value).length)
const handoffs = computed(() => flow.slice(0, passed.value))
</script>

<template>
  <div ref="host" class="mx-auto w-full max-w-180">
    <AgentTiming title="Fix the cart total" :participants="participants" :segments="segments" :handoffs="handoffs" :now="playing ? now : undefined" :duration="SPAN" />
  </div>
</template>

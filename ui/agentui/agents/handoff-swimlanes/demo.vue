<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import HandoffSwimlanes from './HandoffSwimlanes.vue'
import type { SwimLane, SwimStatus, SwimTask } from './handoff-swimlanes'

const lanes: SwimLane[] = [
  { id: 'you', name: 'You', kind: 'person', role: 'Owner' },
  { id: 'planner', name: 'Planner', role: 'Splits the work', mark: [0, 0, 0, 1, 1, 1, 1, 1, 1] },
  { id: 'coder', name: 'Coder', role: 'Writes code', mark: [1, 0, 1, 1, 0, 1, 0, 1, 0] },
  { id: 'writer', name: 'Writer', role: 'Docs & changelog', mark: [1, 1, 1, 0, 0, 0, 1, 1, 1] },
  { id: 'reviewer', name: 'Reviewer', role: 'Reviews PRs', mark: [1, 0, 1, 0, 1, 0, 1, 0, 1] },
  { id: 'vercel', name: 'Vercel', kind: 'tool', role: 'Deploys', logo: 'i-simple-icons-vercel' },
]

const base: SwimTask[] = [
  { id: 'start', lane: 'you', title: 'Ship the billing fix', kind: 'start', after: [] },
  { id: 'plan', lane: 'planner', title: 'Split into tasks', duration: '14s', detail: 'Two tasks: the rounding fix and the changelog.' },
  { id: 'fix', lane: 'coder', title: 'Fix invoice rounding', after: ['plan'], duration: '1m 52s', detail: 'Rounds line items before tax, not after.' },
  { id: 'docs', lane: 'writer', title: 'Draft the changelog', after: ['plan'], duration: '38s' },
  { id: 'review', lane: 'reviewer', title: 'Review PR #482', after: ['fix'], duration: '46s' },
  { id: 'approve', lane: 'you', title: 'Approve deploy', kind: 'gate', after: ['docs', 'review'], detail: 'Ships PR #482 to production.' },
  { id: 'deploy', lane: 'vercel', title: 'Deploy to production', after: ['approve'], duration: '31s' },
  { id: 'end', lane: 'you', title: 'Shipped', kind: 'end', after: ['deploy'] },
]

// The run the demo plays: a state and how long it lasts, in ms
const BEATS: [Record<string, SwimStatus>, number][] = [
  [{ plan: 'active' }, 2200],
  [{ plan: 'done', fix: 'active', docs: 'active' }, 2000],
  [{ plan: 'done', fix: 'active', docs: 'done' }, 2400],
  [{ plan: 'done', fix: 'done', docs: 'done', review: 'active' }, 2600],
  [{ plan: 'done', fix: 'done', docs: 'done', review: 'done', approve: 'waiting' }, 4200],
  [{ plan: 'done', fix: 'done', docs: 'done', review: 'done', approve: 'done', deploy: 'active' }, 2600],
  [{ plan: 'done', fix: 'done', docs: 'done', review: 'done', approve: 'done', deploy: 'done', end: 'done' }, 4000],
]
const GATE = 4

const beat = ref(0)
const tasks = computed(() => base.map(t => ({ ...t, status: t.id === 'start' ? 'done' : BEATS[beat.value]![0][t.id] ?? 'queued' })))

let timer: ReturnType<typeof setTimeout> | undefined
function go(i: number) {
  clearTimeout(timer)
  beat.value = i
  timer = setTimeout(() => go((i + 1) % BEATS.length), BEATS[i]![1])
}
onMounted(() => go(0))
onBeforeUnmount(() => clearTimeout(timer))

// Approving in place moves the run on right away
function approve() {
  if (beat.value === GATE) go(GATE + 1)
}
function reject() {
  go(0)
}
</script>

<template>
  <div class="hs-stage mx-auto max-w-[804px] py-1.5">
    <HandoffSwimlanes
      title="Ship the billing fix"
      :lanes="lanes"
      :tasks="tasks"
      :on-approve="approve"
      :on-reject="reject"
    />
  </div>
</template>

<style>
.hs-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
</style>

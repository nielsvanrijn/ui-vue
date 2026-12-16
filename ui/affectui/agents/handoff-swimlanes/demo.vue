<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import HandoffSwimlanes from './HandoffSwimlanes.vue'
import type { SwimLane, SwimStatus, SwimTask } from './handoff-swimlanes'

const lanes: SwimLane[] = [
  { id: 'you', name: 'You', kind: 'person', role: 'Owner' },
  { id: 'planner', name: 'Planner', role: 'Splits the work' },
  { id: 'coder', name: 'Coder', role: 'Writes code' },
  { id: 'writer', name: 'Writer', role: 'Docs & changelog' },
  { id: 'reviewer', name: 'Reviewer', role: 'Reviews PRs' },
  // A lucide-free stand-in for Vercel's mark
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

// The run the demo plays, one state per beat
const BEATS: Record<string, SwimStatus>[] = [
  { start: 'done', plan: 'active' },
  { start: 'done', plan: 'done', fix: 'active', docs: 'active' },
  { start: 'done', plan: 'done', fix: 'active', docs: 'done' },
  { start: 'done', plan: 'done', fix: 'done', docs: 'done', review: 'active' },
  { start: 'done', plan: 'done', fix: 'done', docs: 'done', review: 'active' },
  { start: 'done', plan: 'done', fix: 'done', docs: 'done', review: 'done', approve: 'waiting' },
  { start: 'done', plan: 'done', fix: 'done', docs: 'done', review: 'done', approve: 'waiting' },
  { start: 'done', plan: 'done', fix: 'done', docs: 'done', review: 'done', approve: 'done', deploy: 'active' },
  { start: 'done', plan: 'done', fix: 'done', docs: 'done', review: 'done', approve: 'done', deploy: 'active' },
  { start: 'done', plan: 'done', fix: 'done', docs: 'done', review: 'done', approve: 'done', deploy: 'done', end: 'done' },
  { start: 'done', plan: 'done', fix: 'done', docs: 'done', review: 'done', approve: 'done', deploy: 'done', end: 'done' },
  { start: 'done', plan: 'done', fix: 'done', docs: 'done', review: 'done', approve: 'done', deploy: 'done', end: 'done' },
]
const GATE = 5

const beat = ref(0)
const tasks = computed(() => base.map(t => ({ ...t, status: BEATS[beat.value]![t.id] ?? 'queued' })))

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => (beat.value = (beat.value + 1) % BEATS.length), 1500)
})
onBeforeUnmount(() => clearInterval(timer))

// Approving in place moves the run on right away
function approve() {
  if (beat.value >= GATE && beat.value < GATE + 2) beat.value = GATE + 2
}
function reject() {
  beat.value = 0
}
</script>

<template>
  <div class="hs-stage py-6">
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

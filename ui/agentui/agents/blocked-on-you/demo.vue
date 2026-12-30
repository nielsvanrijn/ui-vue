<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useLater } from '../_shared/later'
import BlockedOnYou, { type BlockedAgent, type BlockedSpan } from './BlockedOnYou.vue'

const agents: BlockedAgent[] = [
  { id: 'research', name: 'Research agent' },
  { id: 'code', name: 'Code agent' },
  { id: 'deploy', name: 'Deploy agent' },
  { id: 'support', name: 'Support agent' },
]

type Plan = Omit<BlockedSpan, 'start' | 'end'> & { start: number, end?: number }

// Minutes after 9:00 – the demo clock runs from 11:04 to 11:54, then starts over
const plan: Plan[] = [
  { id: 'r1', agent: 'research', kind: 'work', title: 'Market scan', start: 0, end: 38 },
  { id: 'r2', agent: 'research', kind: 'wait', title: 'Pick sources', ask: 'Which three of the eight sources should the brief rely on?', start: 38, end: 61 },
  { id: 'r3', agent: 'research', kind: 'work', title: 'Draft brief', start: 61, end: 118 },
  { id: 'r4', agent: 'research', kind: 'wait', title: 'Review the draft', ask: 'The brief is drafted – send it to the team, or do you want changes first?', start: 118, end: 141 },
  { id: 'r5', agent: 'research', kind: 'work', title: 'Final brief', start: 141 },
  { id: 'c1', agent: 'code', kind: 'work', title: 'Fix checkout bug', start: 4, end: 70 },
  { id: 'c2', agent: 'code', kind: 'wait', title: 'Merge the fix', ask: 'Tests pass – merge the checkout fix into main?', start: 70, end: 79 },
  { id: 'c3', agent: 'code', kind: 'work', title: 'Refactor billing', start: 79, end: 148 },
  { id: 'c4', agent: 'code', kind: 'wait', title: 'Run migration', ask: 'The refactor needs a migration on the invoices table – run it now?', start: 148, end: 166 },
  { id: 'c5', agent: 'code', kind: 'work', title: 'Migrate invoices', start: 166 },
  { id: 'd1', agent: 'deploy', kind: 'work', title: 'Build v2.4', start: 18, end: 45 },
  { id: 'd2', agent: 'deploy', kind: 'wait', title: 'Approve prod deploy', ask: 'Deploy v2.4 to production?', start: 45, end: 112 },
  { id: 'd3', agent: 'deploy', kind: 'work', title: 'Deploy v2.4', start: 112, end: 127 },
  { id: 'd4', agent: 'deploy', kind: 'wait', title: 'Keep or roll back', ask: 'Error rate is up 0.4% since the deploy – keep v2.4, or roll back to v2.3?', start: 132, end: 158 },
  { id: 'd5', agent: 'deploy', kind: 'work', title: 'Watch error rate', start: 158 },
  { id: 's1', agent: 'support', kind: 'work', title: 'Triage inbox', start: 0, end: 24 },
  { id: 's2', agent: 'support', kind: 'work', title: 'Answer 14 tickets', start: 28, end: 90 },
  { id: 's3', agent: 'support', kind: 'wait', title: 'Refund over $500', ask: 'A customer asks for a $620 refund – over your $500 limit. Approve it?', start: 90, end: 104 },
  { id: 's4', agent: 'support', kind: 'work', title: 'Inbox sweep', start: 104 },
]

const START = 124
const STOP = 174
const day = new Date()
day.setHours(9, 0, 0, 0)
const base = day.getTime()
const at = (m: number) => base + m * 60_000

const minute = ref(START)
// Waits you approved yourself, and when
const answered = ref<Record<string, number>>({})

const spans = computed<BlockedSpan[]>(() => {
  const t = minute.value
  const out: BlockedSpan[] = []
  for (const p of plan) {
    if (p.start > t) continue
    const end = answered.value[p.id] ?? p.end
    out.push({ ...p, start: at(p.start), end: end != null && end <= t ? at(end) : undefined })
  }
  return out
})

function resolve(s: BlockedSpan) {
  answered.value = { ...answered.value, [s.id]: minute.value }
}

const host = ref<HTMLElement>()
const { later } = useLater(host)
function tick() {
  later(400, tick)
  if (minute.value < STOP) {
    minute.value++
    return
  }
  answered.value = {}
  minute.value = START
}
onMounted(() => later(400, tick))
</script>

<template>
  <div ref="host" class="mx-auto w-full max-w-[760px] py-8">
    <BlockedOnYou :agents="agents" :spans="spans" :now="at(minute)" :from="at(0)" :to="at(180)" @resolve="resolve" />
  </div>
</template>

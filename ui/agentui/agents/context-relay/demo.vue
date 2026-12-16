<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ContextRelay from './ContextRelay.vue'
import type { RelayHandoff, RelayInstance, RelayStatus, RelayTask, RelayTaskStatus } from './relay'

const CLAUDE = { model: 'Claude Sonnet', modelLogo: 'i-logos-claude-icon', limit: 200_000 }
const PRICING = 'Pricing'
const REVIEWS = { label: 'Reviews', color: '#e0457b' }
const MIA = { label: 'For Mia', color: '#0d9488' }

const base: Omit<RelayTask, 'owner' | 'status'>[] = [
  { id: 't1', title: 'Read Notion\'s pricing page', source: 'notion.com/pricing', icon: 'i-simple-icons-notion', iconClass: 'text-(--crl-hi)', tokens: 18_000, tags: [PRICING] },
  { id: 't2', title: 'Read Linear\'s changelog', source: 'linear.app/changelog', icon: 'i-simple-icons-linear', iconClass: 'text-[#5e6ad2]', tokens: 26_000, tags: [PRICING] },
  { id: 't3', title: 'Summarize 14 G2 reviews', source: 'g2.com · 14 pages', kind: 'reviews', tokens: 31_000, tags: [REVIEWS] },
  { id: 't4', title: 'Compare seat prices', source: 'From the notes', kind: 'table', tokens: 22_000, tags: [PRICING] },
  { id: 't5', title: 'Write the summary for Mia', source: 'report.md', kind: 'file', tokens: 12_000, tags: [MIA] },
]
const note: RelayHandoff = { from: 'r1', to: 'r2', tokens: 3_100, summary: 'Notion $10–15/seat, Linear $8–14/seat, G2: pricing clear, SSO only on top plans. Next: compare seats, then the summary for Mia.' }

interface Frame {
  r1: [RelayStatus, string, number]
  r2?: [RelayStatus, string, number]
  tasks: RelayTaskStatus[]
  moved?: boolean
  note?: boolean
  ms: number
}

// One run of the relay: three tasks fill the first window, the rest go on in a fresh one
const frames: Frame[] = [
  { r1: ['working', 'Reading Notion\'s pricing page', 96_000], tasks: ['working', 'queued', 'queued', 'queued', 'queued'], ms: 1300 },
  { r1: ['working', 'Reading Linear\'s changelog', 114_000], tasks: ['done', 'working', 'queued', 'queued', 'queued'], ms: 1300 },
  { r1: ['working', 'Summarizing 14 G2 reviews', 140_000], tasks: ['done', 'done', 'working', 'queued', 'queued'], ms: 1300 },
  { r1: ['handing-off', 'Writing a handoff note', 171_000], tasks: ['done', 'done', 'done', 'queued', 'queued'], ms: 1500 },
  { r1: ['handing-off', 'Writing a handoff note', 174_000], r2: ['idle', 'Reading the handoff note', 9_000], tasks: ['done', 'done', 'done', 'queued', 'queued'], note: true, ms: 1300 },
  { r1: ['retired', 'Context full – handed off', 174_000], r2: ['working', 'Reading the handoff note', 9_000], tasks: ['done', 'done', 'done', 'queued', 'queued'], note: true, moved: true, ms: 1400 },
  { r1: ['retired', 'Context full – handed off', 174_000], r2: ['working', 'Comparing seat prices', 9_000], tasks: ['done', 'done', 'done', 'working', 'queued'], note: true, moved: true, ms: 1300 },
  { r1: ['retired', 'Context full – handed off', 174_000], r2: ['working', 'Writing the summary for Mia', 31_000], tasks: ['done', 'done', 'done', 'done', 'working'], note: true, moved: true, ms: 1300 },
  { r1: ['retired', 'Context full – handed off', 174_000], r2: ['done', 'All done', 43_000], tasks: ['done', 'done', 'done', 'done', 'done'], note: true, moved: true, ms: 4200 },
]

const instances = ref<RelayInstance[]>([])
const tasks = ref<RelayTask[]>([])
const handoffs = ref<RelayHandoff[]>([])

function show(f: Frame) {
  const inst = (id: string, name: string, [status, activity, used]: [RelayStatus, string, number]): RelayInstance =>
    ({ id, name, ...CLAUDE, status, activity, used, pattern: id === 'r1' ? [1, 1, 1, 1, 1, 1, 1, 1, 1] : [0, 0, 0, 1, 1, 1, 1, 0, 1] })
  instances.value = [inst('r1', 'Researcher #1', f.r1), ...(f.r2 ? [inst('r2', 'Researcher #2', f.r2)] : [])]
  tasks.value = base.map((t, i) => ({ ...t, status: f.tasks[i]!, owner: f.moved && i >= 3 ? 'r2' : 'r1' }))
  handoffs.value = f.note ? [note] : []
}

let timer: ReturnType<typeof setTimeout> | undefined
function play(i: number) {
  show(frames[i]!)
  timer = setTimeout(() => play((i + 1) % frames.length), frames[i]!.ms)
}
show(frames[0]!)
onMounted(() => (timer = setTimeout(() => play(1), frames[0]!.ms)))
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="mx-auto w-full max-w-[720px] py-8">
    <ContextRelay title="Competitor report" :instances="instances" :tasks="tasks" :handoffs="handoffs" :slots="2" />
  </div>
</template>

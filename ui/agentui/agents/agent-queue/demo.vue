<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import AgentQueue from './AgentQueue.vue'
import { queueOrder, type QueueJob, type QueueJobKind, type QueueRateLimit, type QueueWorker } from './queue'

const ALL_WORKERS: QueueWorker[] = [
  { id: 'w1', name: 'Sonnet 5.5', icon: 'i-logos-claude-icon' },
  { id: 'w2', name: 'GPT-6 Sol', icon: 'i-simple-icons-openai', iconClass: 'text-highlighted' },
  { id: 'w3', name: 'Gemini 3.8 Flash', icon: 'i-simple-icons-googlegemini', iconClass: 'text-[#3c7bf8]' },
  { id: 'w4', name: 'Haiku 5', icon: 'i-logos-claude-icon' },
  { id: 'w5', name: 'Mistral Large', icon: 'i-logos-mistral-ai-icon' },
  { id: 'w6', name: 'Llama 5', icon: 'i-logos-meta-icon' },
  { id: 'w7', name: 'Grok 5', icon: 'i-selfhst-grok', iconClass: 'dark:invert' },
  { id: 'w8', name: 'DeepSeek V4', icon: 'i-logos-deepseek-icon' },
]

interface Task { name: string, kind: QueueJobKind, icon?: string, iconClass?: string, high?: boolean, weight?: number }
const GITHUB = { icon: 'i-simple-icons-github', iconClass: 'text-highlighted' }
const TASKS: Task[] = [
  { name: 'Summarize ticket #', kind: 'llm', weight: 2 },
  { name: 'Score lead – Tailspin', kind: 'llm' },
  { name: 'Score lead – Northwind', kind: 'llm' },
  { name: 'Score lead – Fabrikam', kind: 'llm' },
  { name: 'Draft reply – Hooli', kind: 'llm' },
  { name: 'Draft reply – Acme', kind: 'llm' },
  { name: 'Draft reply – Acme VIP', kind: 'llm', high: true },
  { name: 'Classify 12 support emails', kind: 'llm', weight: 2 },
  { name: 'Extract invoice fields #', kind: 'llm', weight: 2 },
  { name: 'Translate release notes', kind: 'llm' },
  { name: 'Write PR description', kind: 'llm' },
  { name: 'Embed 240 docs', kind: 'tool', icon: 'i-lucide-database', iconClass: 'text-[#0070d6]', weight: 2 },
  { name: 'Search docs: refunds', kind: 'tool', icon: 'i-lucide-search', iconClass: 'agq-demo-search text-[#13b3a0]', weight: 2 },
  { name: 'Scrape pricing page', kind: 'tool', icon: 'i-lucide-globe', iconClass: 'text-[#4fb0fe]', weight: 2 },
  { name: 'Post digest to #support', kind: 'tool', icon: 'i-logos-slack-icon' },
  { name: 'Update roadmap page', kind: 'tool', icon: 'i-logos-notion-icon' },
  { name: 'Open PR #', kind: 'tool', ...GITHUB },
  { name: 'Refund order', kind: 'tool', icon: 'i-simple-icons-stripe', iconClass: 'text-[#635bff]' },
  { name: 'Sync HubSpot deals', kind: 'tool', icon: 'i-simple-icons-hubspot', iconClass: 'text-[#ff7a59]' },
  { name: 'Triage new GitHub issues', kind: 'agent', ...GITHUB, weight: 2 },
  { name: 'Run eval suite', kind: 'agent', icon: 'i-hugeicons-bot', iconClass: 'text-(--agq-agent-fg)' },
]
const BAG = TASKS.flatMap(t => Array.from({ length: t.weight ?? 1 }, () => t))

// Seeded, so the first render on the server and the client is the same
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = rng(11)
const WINDOW = 96_000
const HISTORY = 100_000
// The provider rate-limits for 9 s every 34 s; the first one after mount starts 3 s in
const PERIOD = 34_000
const LIMIT = 9_000
const rateLimits: QueueRateLimit[] = Array.from({ length: 200 }, (_, i) => {
  const from = HISTORY + 3_000 + (i - 3) * PERIOD
  return { from, until: from + LIMIT, label: 'the model provider' }
})

const clock = ref(0)
const concurrency = ref(4)
const paused = ref(false)
const totals = ref({ done: 0, failed: 0 })
const jobs = shallowRef<QueueJob[]>([])
const durations = new Map<string, number>()
const bursts = new Set<number>()
let nextId = 1
let ticket = 4931
let invoice = 2190
let pr = 488

function make(at: number, t: Task, name = t.name): QueueJob {
  const id = `j${nextId++}`
  durations.set(id, t.kind === 'agent' ? 2400 + rand() * 1200 : 1400 + rand() * 1400)
  if (name.endsWith('#')) name += name.startsWith('Summarize') ? ticket++ : name.startsWith('Open') ? pr++ : invoice++
  return { id, name, kind: t.kind, icon: t.icon, iconClass: t.iconClass, status: 'queued', enqueuedAt: at, priority: t.high ? 'high' : 'normal' }
}

function step(dt: number) {
  const now = clock.value + dt
  clock.value = now
  const limit = rateLimits.find(r => now >= r.from && now < r.until)
  const list = jobs.value.filter(j => j.status === 'queued' || j.status === 'running' || (j.endedAt ?? now) > now - WINDOW).map(j => ({ ...j }))
  if (rand() < (1.0 * dt) / 1000) list.push(make(now, BAG[Math.floor(rand() * BAG.length)]!))
  // A batch lands a few seconds into every rate limit, so the backlog visibly piles up
  if (limit && now - limit.from >= 3_500 && !bursts.has(limit.from)) {
    bursts.add(limit.from)
    for (let k = 1; k <= 6; k++) list.push(make(now, TASKS[7]!, `Classify support emails · ${k}/6`))
  }
  const workers = ALL_WORKERS.slice(0, concurrency.value).map(w => w.id)

  for (const j of list) {
    if (j.status !== 'running') continue
    if (!workers.includes(j.worker!)) {
      Object.assign(j, { status: 'queued', worker: undefined, startedAt: undefined, progress: undefined })
      continue
    }
    if (paused.value || limit) continue
    j.progress = (j.progress ?? 0) + dt / durations.get(j.id)!
    if (j.progress < 1) continue
    Object.assign(j, { status: 'done', endedAt: now, progress: 1 })
    totals.value.done++
  }
  if (!paused.value && !limit) {
    const busy = new Set(list.filter(j => j.status === 'running').map(j => j.worker))
    const waiting = list.filter(j => j.status === 'queued').sort(queueOrder)
    for (const w of workers) {
      if (busy.has(w)) continue
      const j = waiting.shift()
      if (!j) break
      Object.assign(j, { status: 'running', worker: w, startedAt: now, progress: 0 })
    }
  }
  jobs.value = list
}

// A history to look at from the first frame
for (let t = 0; t < HISTORY; t += 250) step(250)
totals.value = { done: 133, failed: 3 }

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => step(200), 200)
})
onBeforeUnmount(() => clearInterval(timer))

const workers = computed(() => ALL_WORKERS.slice(0, concurrency.value))

function promote(job: QueueJob) {
  jobs.value = jobs.value.map(j => (j.id === job.id ? { ...j, priority: 'high' } : j))
}
function cancel(job: QueueJob) {
  jobs.value = jobs.value.filter(j => j.id !== job.id)
}
</script>

<template>
  <div class="mx-auto max-w-[756px]">
    <AgentQueue
      v-model:paused="paused"
      name="agent-jobs"
      :jobs="jobs"
      :workers="workers"
      :now="clock"
      :rate-limits="rateLimits"
      :backpressure="12"
      :totals="totals"
      :window="WINDOW"
      @concurrency-change="n => (concurrency = n)"
      @promote="promote"
      @cancel="cancel"
    />
  </div>
</template>

<style>
.agq-demo-search { --icon-stroke: 2.2; }
</style>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import RunningNow, { type RunningTask } from './RunningNow.vue'

const START: RunningTask[] = [
  { id: 'ingest', title: 'Ingest pipeline', step: 'Embedding chunks', done: 2, total: 4, state: 'running' },
  { id: 'refund', title: 'Refund review', step: 'Approve a $240 refund to Acme', done: 1, total: 3, state: 'needs-you' },
  { id: 'report', title: 'Weekly report', step: 'Drafting the summary', done: 1, total: 5, state: 'running' },
  { id: 'deps', title: 'Dependency upgrade', step: 'Running 212 tests', done: 1, total: 4, state: 'paused' },
  { id: 'leads', title: 'Lead enrichment', step: 'Loading 420 leads', done: 0, total: 6, state: 'running' },
]

// What the agents do next, in ms from the start; the loop starts over after LOOP
const SCRIPT: [number, string, Partial<RunningTask>][] = [
  [1500, 'report', { step: 'Building 4 charts', done: 2 }],
  [3500, 'leads', { step: 'Matching companies', done: 1 }],
  [5500, 'ingest', { step: 'Writing the index', done: 3 }],
  [7500, 'report', { step: 'Checking numbers', done: 3 }],
  [9200, 'leads', { step: 'Finding titles', done: 2 }],
  [11300, 'ingest', { done: 4, state: 'done' }],
  [13000, 'leads', { step: 'Which CRM field gets the score?', done: 3, state: 'needs-you' }],
  [15000, 'report', { step: 'Formatting the PDF', done: 4 }],
  [16800, 'report', { done: 5, state: 'done' }],
]
const LOOP = 26500

const tasks = ref<RunningTask[]>(START.map(t => ({ ...t })))
// Tasks you paused or answered leave the script
const touched = new Set<string>()
const update = (id: string, patch: Partial<RunningTask>) => {
  tasks.value = tasks.value.map(t => (t.id === id ? { ...t, ...patch } : t))
}

let timers: ReturnType<typeof setTimeout>[] = []
function play() {
  touched.clear()
  tasks.value = START.map(t => ({ ...t }))
  timers = SCRIPT.map(([at, id, patch]) => setTimeout(() => !touched.has(id) && update(id, patch), at))
  timers.push(setTimeout(play, LOOP))
}
onMounted(play)
onBeforeUnmount(() => timers.forEach(clearTimeout))

function pause(id: string) {
  touched.add(id)
  update(id, { state: 'paused' })
}
function resume(id: string) {
  touched.add(id)
  update(id, { state: 'running' })
}
function open(id: string) {
  const t = tasks.value.find(x => x.id === id)
  if (t?.state !== 'needs-you') return
  touched.add(id)
  update(id, { state: 'running', step: id === 'refund' ? 'Issuing the refund' : 'Writing scores to the CRM', done: t.done + 1 })
}
</script>

<template>
  <div class="rnw-stage -m-6 flex min-h-[558px] justify-center rounded-lg px-6 pt-[71px] pb-12 sm:-m-[45px] sm:px-[45px]">
    <header class="rnw-bar flex h-12 w-full max-w-[720px] items-center justify-between gap-3 rounded-[10px] ps-3.5 pe-2.5">
      <span class="flex min-w-0 items-center gap-2 text-[13px] leading-5">
        <svg class="size-4 shrink-0" viewBox="0 0 16 16" aria-hidden="true">
          <rect width="16" height="16" rx="4" fill="currentColor" />
          <path d="M6.85 3.75h5.05a.35.35 0 0 1 .35.35V9.1a.35.35 0 0 1-.35.35H6.85a.35.35 0 0 1-.35-.35V4.1a.35.35 0 0 1 .35-.35zM4.1 6.5h5.05a.35.35 0 0 1 .35.35v5.05a.35.35 0 0 1-.35.35H4.1a.35.35 0 0 1-.35-.35V6.85a.35.35 0 0 1 .35-.35z" fill="var(--rnw-bar-bg)" fill-rule="evenodd" />
        </svg>
        <span class="rnw-bar-dim truncate">Acme <span class="rnw-bar-faint">/</span> <span class="rnw-bar-strong font-medium">Agents</span></span>
      </span>
      <RunningNow
        :tasks="tasks"
        default-open
        :on-pause="pause"
        :on-resume="resume"
        :on-open="open"
        :on-open-all="() => {}"
      />
    </header>
  </div>
</template>

<style>
.rnw-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
.rnw-bar {
  --rnw-bar-bg: #fff;
  background: var(--rnw-bar-bg);
  color: #171717;
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
}
.rnw-bar-dim { color: #8a8a8a; }
.rnw-bar-faint { color: #c8c8c8; }
.rnw-bar-strong { color: #171717; }
.dark .rnw-stage { background: #1f1f21; }
.dark .rnw-bar { --rnw-bar-bg: #19191b; color: #ededed; box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4); }
.dark .rnw-bar-dim { color: #7c7c82; }
.dark .rnw-bar-faint { color: #4a4a50; }
.dark .rnw-bar-strong { color: #ededed; }
</style>

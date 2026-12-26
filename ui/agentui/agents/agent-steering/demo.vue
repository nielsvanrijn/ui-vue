<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentSteering, { type SteerNote, type SteerStep } from './AgentSteering.vue'

const TITLES = ['Read schema and 14 migrations', 'Plan the split into accounts and profiles', 'Write migration 0042_split_users', 'Dry run on staging', 'Open a pull request for review']
const FIRST = 'Use Postgres 16 syntax – prod isn\'t on 17 yet'
const SECOND = 'Keep the old users view for a week'

const steps = ref<SteerStep[]>([])
const queue = ref<SteerNote[]>([])
const status = ref<'running' | 'paused' | 'done'>('running')
const startedAt = ref<number>()
const draft = ref('')
let seq = 0
let timers: ReturnType<typeof setTimeout>[] = []
// Scripted moments are ms into the loop; pausing shifts the loop's start
let loopStart = 0
let pausedAt = 0

function clear() {
  timers.forEach(clearTimeout)
  timers = []
}

function interruptQueued() {
  const note = queue.value[0]
  if (note) onInterrupt(note.text, note.id)
}

function typing(text: string, from: number): [number, () => void][] {
  return [...text].map((_, i) => [from + (i + 1) * 38, () => (draft.value = text.slice(0, i + 1))])
}

// Schedules the loop's moments that are still ahead of `from`
function script(from = 0) {
  const plan: [number, () => void][] = [
    ...typing(FIRST, 550), [2850, () => submit(FIRST)], [4600, advance],
    ...typing(SECOND, 5350), [7100, () => submit(SECOND)], [8150, interruptQueued],
    [13380, advance], [15990, advance], [17800, advance], [21800, restart],
  ]
  for (const [ms, fn] of plan) {
    if (ms > from) timers.push(setTimeout(fn, Math.max(0, loopStart + ms - Date.now())))
  }
}

function advance() {
  const i = steps.value.findIndex(s => s.status === 'active')
  if (i < 0) return
  const picked = queue.value.map(n => ({ ...n, picked: 'next' as const }))
  queue.value = []
  steps.value = steps.value.map((s, j) => {
    if (j === i) return { ...s, status: 'done', duration: Date.now() - (s.startedAt as number) }
    if (j === i + 1) return { ...s, title: j === 2 && picked.length ? 'Write migration 0042 for Postgres 16' : s.title, status: 'active', startedAt: Date.now(), notes: picked }
    return s
  })
  if (i + 1 >= steps.value.length) status.value = 'done'
}

function submit(text: string) {
  draft.value = ''
  onQueue(text)
}

function restart() {
  clear()
  draft.value = ''
  steps.value = TITLES.map((title, i) => ({ id: `s${i}`, title, status: i === 0 ? 'done' : i === 1 ? 'active' : 'pending', duration: i === 0 ? 1400 : undefined, startedAt: i === 1 ? Date.now() : undefined }))
  queue.value = []
  status.value = 'running'
  startedAt.value = Date.now() - 126_500
  loopStart = Date.now()
  script()
}

function onQueue(text: string) {
  queue.value = [...queue.value, { id: `n${seq++}`, text }]
}

// Interrupting restarts the active step with the note
function onInterrupt(text: string, queuedId?: string) {
  const id = queuedId ?? `n${seq++}`
  if (queuedId) queue.value = queue.value.filter(n => n.id !== queuedId)
  steps.value = steps.value.map(s => (s.status === 'active' ? { ...s, startedAt: Date.now(), notes: [...(s.notes ?? []), { id, text, picked: 'now' }] } : s))
}

function onPause() {
  clear()
  pausedAt = Date.now()
  status.value = 'paused'
}
function onResume() {
  const shift = Date.now() - pausedAt
  loopStart += shift
  startedAt.value = (startedAt.value ?? 0) + shift
  steps.value = steps.value.map(s => (s.status === 'active' && s.startedAt ? { ...s, startedAt: (s.startedAt as number) + shift } : s))
  status.value = 'running'
  script(pausedAt - loopStart + shift)
}

onMounted(restart)
onBeforeUnmount(clear)
</script>

<template>
  <div class="@container flex justify-center">
    <!-- The original's preview shows the card at 110%; where that no longer fits, at 100% -->
    <div class="w-full max-w-115">
      <AgentSteering
        class="@min-[506px]:[zoom:1.1]"
        title="Migrate users table"
        agent="Opus 5.5"
        :steps="steps"
        :queue="queue"
        :status="status"
        v-model:draft="draft"
        :started-at="startedAt"
        @queue="onQueue"
        @interrupt="onInterrupt"
        @remove="(id) => (queue = queue.filter((n) => n.id !== id))"
        @pause="onPause"
        @resume="onResume"
      />
    </div>
  </div>
</template>

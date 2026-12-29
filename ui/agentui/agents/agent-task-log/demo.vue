<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AgentTaskLog from './AgentTaskLog.vue'
import type { LogMenuItem, LogTask } from './task-log'

const LINES: Record<string, string[]> = {
  search: ['Reading search-index.ts', 'Found a slow query', 'Editing search-index.ts', 'Running 31 tests'],
  help: ['Collecting old articles', 'Rewriting the headings', 'Checking 48 links', 'Building a preview'],
}
const NEW_LINES = ['Reading the task', 'Looking through the repo', 'Writing a plan', 'Making the first edit']

const tasks = ref<LogTask[]>([
  { id: 'search', code: 'WEB-208', title: 'Speed up the search page', priority: 'high', log: LINES.search![0], agents: [{ id: 'builder', name: 'Builder' }], time: 252, unread: 2 },
  {
    id: 'help',
    code: 'WEB-207',
    title: 'Rewrite the help centre',
    log: LINES.help![0],
    agents: [{ id: 'writer', name: 'Writer' }, { id: 'researcher', name: 'Researcher' }, { id: 'editor', name: 'Editor' }, { id: 'ops', name: 'Ops' }],
    time: 1094,
  },
])

let next = 209
function add(title: string) {
  tasks.value.push({ id: `new-${next}`, code: `WEB-${next}`, title, log: NEW_LINES[0], agents: [{ id: 'builder', name: 'Builder' }], time: 0 })
  next++
}
function chat(task: LogTask) {
  tasks.value = tasks.value.map(t => (t.id === task.id ? { ...t, unread: 0 } : t))
}

const allPaused = computed(() => tasks.value.every(t => t.paused))
const menu = computed<LogMenuItem[]>(() => [
  {
    id: 'pause',
    label: allPaused.value ? 'Resume all' : 'Pause all',
    icon: allPaused.value ? 'play' : 'pause',
    onSelect: () => {
      const paused = !allPaused.value
      tasks.value = tasks.value.map(t => ({ ...t, paused }))
    },
  },
  { id: 'read', label: 'Mark chats as read', icon: 'read', onSelect: () => (tasks.value = tasks.value.map(t => ({ ...t, unread: 0 }))) },
])

// The tasks take turns with a new line
let beat = 0
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    const i = beat++ % tasks.value.length
    tasks.value = tasks.value.map((t, k) => {
      if (k !== i || t.paused) return t
      const lines = LINES[t.id] ?? NEW_LINES
      return { ...t, log: lines[(lines.indexOf(t.log ?? '') + 1) % lines.length] }
    })
  }, 1700)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="mx-auto min-h-[432px] w-full max-w-[352px] px-4 pt-8">
    <AgentTaskLog title="In Progress" :tasks="tasks" :menu="menu" @add="add" @chat="chat" />
  </div>
</template>

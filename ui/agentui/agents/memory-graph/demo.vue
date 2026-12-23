<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import MemoryGraph, { type Memory, type MemoryKind, type MemoryTool } from './MemoryGraph.vue'

// A fixed "now", so server and browser render the same times
const NOW = new Date(2026, 10, 14, 15, 0).getTime()
const H = 3600_000
const day = (d: number) => new Date(2026, 8, d).getTime()

const BASE: Memory[] = [
  { id: 'short', text: 'Prefers short answers', source: 'You asked for it twice', tag: 'Preference', artifact: { name: 'Feedback', kind: 'chat' }, learned: day(5), uses: 63, related: ['dark'] },
  { id: 'role', text: 'Product designer at Lumen', source: 'From your profile', tag: 'Work', artifact: { name: 'maya-cv.pdf' }, learned: day(2), uses: 41 },
  { id: 'dec4', text: 'Redesign ships Dec 4', source: 'From the kickoff notes', tag: 'Project', artifact: { name: 'kickoff-notes.docx' }, learned: day(18), uses: 12, related: ['budget'] },
  { id: 'budget', text: 'Q4 design budget €48k', source: 'From the budget sheet', tag: 'Project', artifact: { name: 'budget-q4.xlsx' }, learned: day(22), uses: 9, related: ['dec4'] },
]

const tools = ref<MemoryTool[]>([
  { id: 'github', name: 'GitHub', logo: 'i-simple-icons-github', color: 'currentColor', access: 'Read & write', scope: 'lumen/web', note: 'Opened PR #482', used: NOW - 42 * 60_000, calls: 318 },
  { id: 'linear', name: 'Linear', logo: 'i-simple-icons-linear', color: '#5e6ad2', access: 'Read', scope: 'Redesign', note: 'Listed the redesign issues', used: NOW - 3 * H, calls: 96 },
  { id: 'notion', name: 'Notion', logo: 'i-simple-icons-notion', color: 'currentColor', access: 'Read', scope: 'Design wiki', note: 'Read the standup notes', used: NOW - 24 * H, calls: 54 },
  { id: 'figma', name: 'Figma', logo: 'i-logos-figma', access: 'Read', scope: 'Lumen files', note: 'Looked at the latest drafts', used: NOW - 5 * H, calls: 77 },
  { id: 'vercel', name: 'Vercel', logo: 'i-simple-icons-vercel', color: 'currentColor', access: 'Deploy', scope: 'Previews', note: 'Deployed a preview', used: NOW - 48 * H, calls: 23 },
])
const catalog: MemoryTool[] = [
  { id: 'slack', name: 'Slack', logo: 'i-logos-slack-icon', access: 'Read', scope: '#design' },
  { id: 'drive', name: 'Google Drive', logo: 'i-logos-google-drive', access: 'Read', scope: 'Lumen shared' },
]

const memories = ref<Memory[]>([...BASE])
const using = ref<string[]>([])
const recalling = ref<string[]>([])

// Recalls, uses tools and learns on a loop until someone takes over
let round = 0
let timer: ReturnType<typeof setTimeout> | undefined
let stopped = false
const wait = (ms: number) => new Promise<void>((r) => { timer = setTimeout(r, ms) })
async function play() {
  await wait(580)
  while (!stopped) {
    round++
    const dark = `dark-${round}`
    const dec11 = `dec11-${round}`
    using.value = ['linear']; recalling.value = ['short']
    await wait(2120); if (stopped) return
    using.value = []; recalling.value = []
    await wait(620); if (stopped) return
    using.value = ['figma']
    await wait(1100); if (stopped) return
    memories.value = [...memories.value, { id: dark, text: 'Likes dark mockups', source: 'Picked in the last three drafts', tag: 'Preference', artifact: { name: 'redesign-drafts.fig' }, via: 'figma', learned: NOW, uses: 1, related: ['short'] }]
    await wait(860); if (stopped) return
    using.value = []
    await wait(1610); if (stopped) return
    using.value = ['notion']
    await wait(1090); if (stopped) return
    memories.value = [...memories.value, { id: dec11, text: 'Redesign ships Dec 11', source: "Lea moved it in today's standup", tag: 'Project', artifact: { name: 'standup-nov-14.md' }, via: 'notion', replaces: 'dec4', learned: NOW, uses: 0 }]
    await wait(930); if (stopped) return
    using.value = []
    await wait(2190); if (stopped) return
    using.value = ['github']; recalling.value = ['budget', dec11]
    await wait(2800); if (stopped) return
    using.value = []; recalling.value = []
    await wait(3700); if (stopped) return
    memories.value = [...BASE]
    await wait(890)
  }
}
function stop() {
  if (stopped) return
  stopped = true
  clearTimeout(timer)
  using.value = []
  recalling.value = []
}
onMounted(play)
onBeforeUnmount(stop)

function onToggle(kind: MemoryKind, id: string, enabled: boolean) {
  if (kind === 'memory') memories.value = memories.value.map(m => (m.id === id ? { ...m, disabled: !enabled } : m))
  else tools.value = tools.value.map(t => (t.id === id ? { ...t, disabled: !enabled } : t))
}
const onForget = (m: Memory) => (memories.value = memories.value.filter(x => x.id !== m.id))
const onAddTool = (t: MemoryTool) => (tools.value = [...tools.value, { ...t, note: 'Just connected', used: NOW, calls: 0 }])
function onAddFiles(files: File[]) {
  memories.value = [...memories.value, ...files.map((f, i) => ({ id: `file-${Date.now()}-${i}`, text: `Read ${f.name}`, source: 'You added it', artifact: { name: f.name }, learned: NOW, uses: 0 }))]
}
</script>

<template>
  <div class="mgr-stage -m-6 rounded-lg px-6 py-10 sm:-m-[45px] sm:px-[45px]" @pointerdown="stop" @keydown="stop">
    <div class="mx-auto max-w-[760px] pb-4">
      <MemoryGraph
        :agent="{ id: 'assistant', name: 'Assistant', subtitle: 'Personal assistant' }"
        :memories="memories"
        :tools="tools"
        :using="using"
        :recalling="recalling"
        :catalog="catalog"
        :now="NOW"
        :on-toggle="onToggle"
        :on-forget="onForget"
        :on-add-tool="onAddTool"
        :on-add-files="onAddFiles"
      />
    </div>
  </div>
</template>

<style>
.dark .mgr-stage { background: #1f1f21; }
</style>

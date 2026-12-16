<script setup lang="ts">
import { computed, h, onBeforeUnmount, onMounted, ref } from 'vue'
import BrandMark from './BrandMark.vue'
import AgentWorkbench, { type WorkbenchFile, type WorkbenchStep, type WorkbenchTool } from './AgentWorkbench.vue'

const SCRIPT: { text: string, at: string, ms: number, reading?: string, after?: { tool: string, last: string } }[] = [
  { text: 'Reading Ryan\'s request', at: 'user', ms: 1600 },
  { text: 'Reading budget-q4.xlsx', at: 'files', ms: 2000, reading: 'budget' },
  { text: 'Checking Marc\'s calendar next week', at: 'calendar', ms: 2200 },
  { text: 'Booking Tue 10:30 – 11:00', at: 'calendar', ms: 1600, after: { tool: 'calendar', last: 'Booked Tue 10:30 – 11:00' } },
  { text: 'Sharing budget-q4.xlsx with Marc', at: 'drive', ms: 1900, after: { tool: 'drive', last: 'Shared budget-q4.xlsx with Marc' } },
  { text: 'Sending the invite to Marc', at: 'gmail', ms: 2000, after: { tool: 'gmail', last: 'Sent the invite to Marc' } },
]

const BASE_TOOLS: WorkbenchTool[] = [
  { id: 'gmail', name: 'Gmail', logo: 'i-logos-google-gmail', scope: 'Read & send · ryan@lumen.co', last: 'Sent the weekly digest', when: '2h ago', details: [{ label: 'Access', value: 'Read & send' }, { label: 'Account', value: 'ryan@lumen.co' }] },
  { id: 'calendar', name: 'Google Calendar', logo: 'i-logos-google-calendar-2020', scope: 'Read & book · Work', last: 'Moved the design review', when: 'Yesterday', details: [{ label: 'Access', value: 'Read & book' }, { label: 'Calendar', value: 'Work' }] },
  { id: 'drive', name: 'Google Drive', logo: () => h(BrandMark, { icon: 'i-simple-icons-googledrive', color: '#1fa463' }), scope: 'Read & share · Finance', last: 'Found the Q3 report', when: 'Mon', details: [{ label: 'Access', value: 'Read & share' }, { label: 'Folder', value: 'Finance' }] },
]

const files: WorkbenchFile[] = [
  { id: 'budget', name: 'budget-q4.xlsx', logo: 'i-selfhst-microsoft-excel-2018', meta: '48 KB', details: [{ label: 'Size', value: '48 KB' }, { label: 'Sheets', value: 'Summary, Teams, Vendors' }] },
  { id: 'brief', name: 'kickoff-brief.docx', logo: 'i-selfhst-microsoft-word-2018', meta: '6 pages' },
  { id: 'contract', name: 'vendor-contract.pdf', logo: () => h(BrandMark, { icon: 'i-simple-icons-adobeacrobatreader', tile: '#b30b00' }), meta: '12 pages' },
]

// -1 waits for a request; SCRIPT.length is done
const step = ref(-1)
const hidden = ref(false)
const done = computed(() => step.value >= SCRIPT.length)

const steps = computed<WorkbenchStep[]>(() => SCRIPT.slice(0, step.value + 1).map((s, i) => ({ id: `s${i}`, text: s.text, at: s.at, running: i === step.value })))
const reading = computed(() => SCRIPT[step.value]?.reading)
const tools = computed(() => BASE_TOOLS.map((t) => {
  const last = SCRIPT.slice(0, Math.max(step.value, 0)).findLast(s => s.after?.tool === t.id)?.after?.last
  return last ? { ...t, last, when: 'Just now' } : t
}))

let timer: ReturnType<typeof setTimeout> | undefined
function next() {
  if (step.value === -1) {
    step.value = 0
    timer = setTimeout(next, SCRIPT[0]!.ms)
  }
  else if (step.value < SCRIPT.length) {
    step.value++
    timer = setTimeout(next, done.value ? 3550 : SCRIPT[step.value]!.ms)
  }
  else if (!hidden.value) {
    hidden.value = true
    timer = setTimeout(next, 400)
  }
  else {
    hidden.value = false
    step.value = -1
    timer = setTimeout(next, 600)
  }
}
onMounted(() => (timer = setTimeout(next, 300)))
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="transition-opacity duration-400 ease-[ease]" :class="hidden && 'opacity-0'">
    <AgentWorkbench
      :user="{ name: 'Ryan Brooks', photo: 'https://randomuser.me/api/portraits/men/32.jpg', message: 'Find 30 minutes with Marc next week and send him the Q4 budget before we meet.' }"
      :agent="{ id: 'assistant', name: 'Assistant', subtitle: 'Works in your Google account', details: [{ label: 'Model', value: 'Opus 5.5' }, { label: 'Runs as', value: 'ryan@lumen.co' }] }"
      :tools="tools"
      :files="files"
      :steps="steps"
      :reading="reading"
      :done="done"
    />
  </div>
</template>

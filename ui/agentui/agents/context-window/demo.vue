<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ContextWindow, { type ContextPart } from './ContextWindow.vue'

const parts: ContextPart[] = [
  { id: 'system', label: 'System prompt', tokens: 4200, locked: true },
  { id: 'tools', label: 'Tools', tokens: 12800 },
  {
    id: 'files',
    label: 'Files',
    items: [
      { id: 'schema', label: 'schema.prisma', tokens: 9400 },
      { id: 'billing', label: 'billing.ts', tokens: 21300 },
      { id: 'notes', label: 'meeting-notes.md', tokens: 15400 },
    ],
  },
  { id: 'chat', label: 'Conversation', tokens: 108600, compact: true },
  { id: 'memory', label: 'Memory', tokens: 3900 },
]

const card = ref<InstanceType<typeof ContextWindow>>()
const run = ref(0)
const touched = ref(false)
let timers: ReturnType<typeof setTimeout>[] = []

// Opens the files, drops one and compacts the conversation – then starts over, until someone takes over
function play() {
  timers.forEach(clearTimeout)
  const at = (ms: number, fn: () => void) => timers.push(setTimeout(() => !touched.value && fn(), ms))
  at(3230, () => card.value?.toggle('files'))
  at(4770, () => card.value?.remove('files', 'schema'))
  at(6020, () => card.value?.compact('chat'))
  at(10220, () => card.value?.toggle('files'))
  at(11860, () => {
    run.value++
    play()
  })
}

function newChat() {
  touched.value = true
  run.value++
}

onMounted(play)
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="flex justify-center py-10" @pointerdown="touched = true" @keydown="touched = true">
    <ContextWindow
      :key="run"
      ref="card"
      :limit="200_000"
      model="claude-sonnet-5-5"
      model-icon="i-logos-claude-icon"
      :parts="parts"
      :action="{ label: 'New chat', onClick: newChat }"
    />
  </div>
</template>

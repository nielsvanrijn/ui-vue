<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ProjectCard, { type ProjectTask } from './ProjectCard.vue'

const tasks = ref<ProjectTask[]>([
  { id: 'welcome', label: 'Welcome screen', done: true, assignee: 'Mara' },
  { id: 'workspace', label: 'Workspace setup', done: true, assignee: 'Jonas' },
  { id: 'invite', label: 'Invite teammates', done: true, assignee: 'Mara' },
  { id: 'checklist', label: 'First-run checklist', assignee: 'Priya' },
  { id: 'emails', label: 'Lifecycle emails', assignee: 'Jonas' },
])
const status = ref('progress')
const open = ref(true)

// Closes and opens on its own until someone points at it
let timer: ReturnType<typeof setTimeout> | undefined
let touched = false
function loop(next: boolean, wait: number) {
  timer = setTimeout(() => {
    if (touched) return
    open.value = next
    loop(!next, next ? 3450 : 3350)
  }, wait)
}
function stop() {
  touched = true
  clearTimeout(timer)
}
onMounted(() => loop(false, 3200))
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="flex min-h-[300px] w-full justify-center pt-11" @pointerenter="stop" @focusin="stop">
    <ProjectCard
      v-model:tasks="tasks"
      v-model:status="status"
      v-model:open="open"
      title="Onboarding flow"
      due="Oct 24"
      :members="[{ name: 'Mara' }, { name: 'Jonas' }, { name: 'Priya' }]"
      :action="{ label: 'Open', onClick: () => {} }"
    />
  </div>
</template>

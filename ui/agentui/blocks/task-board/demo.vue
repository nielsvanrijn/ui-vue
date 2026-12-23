<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { man32, man46, woman26, woman44, woman6 } from '../../portraits'
import TaskBoard, { type Task, type TaskLabel, type TaskPerson, type TaskStatus } from './TaskBoard.vue'

const statuses: TaskStatus[] = [
  { id: 'todo', label: 'Todo', icon: 'i-lucide-square' },
  { id: 'review', label: 'In review', icon: 'i-lucide-eye' },
  { id: 'progress', label: 'In progress', icon: 'i-lucide-clock' },
  { id: 'done', label: 'Done', icon: 'i-lucide-square-check' },
]

const labels: TaskLabel[] = [
  { id: 'website', label: 'Website', color: '#4fb0fe' },
  { id: 'billing', label: 'Billing', color: '#a651f0' },
  { id: 'mobile', label: 'Mobile', color: '#13b3a0' },
  { id: 'bug', label: 'Bug', color: '#ee3e9e' },
  { id: 'feature', label: 'Feature', color: '#a9d9ff' },
]

const people: TaskPerson[] = [
  { id: 'mara', name: 'Mara Lindqvist', avatar: woman6 },
  { id: 'jonas', name: 'Jonas Weber', avatar: man32 },
  { id: 'lena', name: 'Lena Hart', avatar: woman26 },
  { id: 'theo', name: 'Theo Brandt', avatar: man46 },
  { id: 'sofia', name: 'Sofia Marino', avatar: woman44 },
]

const tasks = ref<Task[]>([
  { key: 'NW-214', title: 'Add the launch banner to the marketing site', status: 'todo', priority: 2, estimate: 'M', created: 'Oct 2', labels: ['website', 'feature'], assignee: 'mara' },
  { key: 'NW-209', title: 'Currency rounding in annual invoices', status: 'todo', priority: 3, created: 'Sep 28', labels: ['billing', 'bug'], assignee: 'theo', dueIn: 2 },
  { key: 'NW-197', title: 'Follow up with the beta customers about pricing', status: 'todo', priority: 1, created: 'Sep 24', assignee: 'sofia', subtasks: { done: 2, total: 4 } },
  { key: 'NW-221', title: 'Review the onboarding copy for the new plans', status: 'review', priority: 2, created: 'Oct 2', labels: ['website'], assignee: 'lena', dueIn: 1 },
  { key: 'NW-205', title: 'Add usage limits to the plan comparison table', status: 'review', priority: 3, estimate: 'L', created: 'Sep 27', labels: ['website', 'feature'], assignee: 'jonas' },
  { key: 'NW-188', title: 'Push notification opt-in on iOS', status: 'review', priority: 2, created: 'Sep 21', labels: ['mobile'], assignee: 'mara', pullRequest: 412 },
  { key: 'NW-230', title: 'Export guide for the help center', status: 'progress', priority: 2, created: 'Sep 30', labels: ['website'], assignee: 'jonas' },
  { key: 'NW-201', title: 'Proration when teams add seats mid-month', status: 'progress', priority: 3, created: 'Sep 23', labels: ['billing'], assignee: 'theo', dueIn: 4 },
  { key: 'NW-176', title: 'Offline mode for the task list', status: 'progress', priority: 2, estimate: 'XL', created: 'Sep 16', labels: ['mobile', 'feature'], assignee: 'mara', pullRequest: 398 },
  { key: 'NW-160', title: 'Dark mode for the dashboard', status: 'done', priority: 2, created: 'Sep 12', labels: ['website', 'feature'], assignee: 'lena' },
  { key: 'NW-171', title: 'Fix crash when uploading large avatars', status: 'done', priority: 3, created: 'Sep 15', labels: ['mobile', 'bug'], assignee: 'jonas' },
])

// The original lays the board out at 1240px and scales it into the preview
const WIDTH = 1240
const box = ref<HTMLElement>()
const zoom = ref(0.624)
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(([e]) => (zoom.value = Math.min(0.624, (e?.contentRect.width ?? WIDTH) / WIDTH)))
  if (box.value) ro.observe(box.value)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <!-- A fixed height with the board at the top, so filtering doesn't move it -->
  <div ref="box" class="flex h-[520px] w-full items-start justify-center py-8">
    <div :style="{ width: `${WIDTH}px`, zoom }" class="shrink-0">
      <TaskBoard v-model:tasks="tasks" :statuses="statuses" :labels="labels" :people="people" :path="['Northwind', 'Launch', 'Sprint 12']" />
    </div>
  </div>
</template>

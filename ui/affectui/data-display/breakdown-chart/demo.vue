<script setup lang="ts">
import BreakdownChart, { type BreakdownRecord, type Dimension, type Measure } from './BreakdownChart.vue'

const STATUS = ['Backlog', 'Todo', 'In progress', 'In review', 'Done', 'Canceled']
const PRIORITY = ['Urgent', 'High', 'Medium', 'Low', 'None']
const TEAMS = ['Web', 'Mobile', 'Platform', 'Design']
const TYPES = ['Feature', 'Bug', 'Chore']

// Tasks per status and priority, in the order above
const COUNTS = [
  [3, 6, 6, 8, 3],
  [1, 7, 12, 11, 5],
  [1, 9, 12, 7, 5],
  [0, 1, 6, 4, 2],
  [7, 14, 23, 25, 27],
  [0, 1, 3, 1, 2],
]
const POINTS = [1, 2, 3, 5, 8, 3, 2, 1, 5, 3]

const records: BreakdownRecord[] = []
COUNTS.forEach((row, s) => row.forEach((n, p) => {
  for (let i = 0; i < n; i++) {
    const k = records.length
    records.push({
      status: STATUS[s],
      priority: PRIORITY[p],
      team: TEAMS[(k * 7 + s) % TEAMS.length],
      type: TYPES[(k * 5 + p) % TYPES.length],
      points: POINTS[(k * 3 + s + p) % POINTS.length],
    })
  }
}))

const dimensions: Dimension[] = [
  {
    key: 'status',
    label: 'Status',
    values: STATUS,
    icons: { 'Backlog': 'i-lucide-inbox', 'Todo': 'i-lucide-square', 'In progress': 'i-lucide-clock-3', 'In review': 'i-lucide-eye', 'Done': 'i-lucide-square-check', 'Canceled': 'i-lucide-ban' },
    colors: { 'Backlog': '#a3a3a3', 'Todo': 'var(--ui-text-muted)', 'In progress': '#3b8ef0', 'In review': '#a855f7', 'Done': '#0b84f3', 'Canceled': '#c4c4c4' },
  },
  {
    key: 'priority',
    label: 'Priority',
    values: PRIORITY,
    colors: { Urgent: '#e5484d', High: '#e8a80c', Medium: '#0b84f3', Low: '#a9d3fa', None: 'var(--ui-bkc-neutral)' },
  },
  { key: 'team', label: 'Team', values: TEAMS, colors: { Web: '#0b84f3', Mobile: '#8b5cf6', Platform: '#14b8a6', Design: '#f97316' } },
  { key: 'type', label: 'Type', values: TYPES, colors: { Feature: '#0b84f3', Bug: '#e5484d', Chore: 'var(--ui-bkc-neutral)' } },
]

const measures: Measure[] = [
  { key: 'count', label: 'Task count', unit: 'tasks' },
  { key: 'points', label: 'Story points', unit: 'points', field: 'points' },
]
</script>

<template>
  <div class="mx-auto w-full max-w-[560px] py-6">
    <BreakdownChart title="Sprint 24" :records="records" :dimensions="dimensions" :measures="measures" default-slice="status" default-segment="priority">
      <template #slice-icon="{ value, icon, color }">
        <span v-if="value === 'Done'" class="grid size-3.5 shrink-0 place-items-center rounded-[3.5px]" :style="{ background: color }" aria-hidden="true">
          <UIcon name="i-lucide-check" class="size-2.5 text-white" />
        </span>
        <UIcon v-else :name="icon" class="size-3.5 shrink-0" :style="{ color }" aria-hidden="true" />
      </template>
    </BreakdownChart>
  </div>
</template>

<script setup lang="ts">
import BreakdownChart, { type BreakdownRecord, type Dimension, type Measure } from './BreakdownChart.vue'

const STATUS = ['Backlog', 'Todo', 'In progress', 'In review', 'Done', 'Canceled']
const PRIORITY = ['Urgent', 'High', 'Medium', 'Low', 'None']
const TEAMS = ['Design', 'Web', 'Mobile', 'Platform']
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
// Three characters per task, in COUNTS order: team index, type index, story points (base 36)
const TASKS = '101001303303001112312305305005223215111118121111202205313105'
  + '121201312111215112102121108002023315002022203202201102202103'
  + '305013103005101002128113305102303103113112313203202013303111'
  + '205303115021103012102201208213001213211001313103102303012203'
  + '201302111302303213313122128203301318323005011201312215211315'
  + '105121101211002302113115303301111222105108321103111105003103'
  + '212101202303211321003302305225201001205102328001302113205301'
  + '00d203012125325222213301103211213312011318222302001101225105'
  + '322225005008311203122001213222305305002001302202315003111023'
  + '30131502810d20320111132331232220202201212d31d003003202001101'
  + '308218002003201101222128215211113312'

const records: BreakdownRecord[] = []
COUNTS.forEach((row, s) => row.forEach((n, p) => {
  for (let i = 0; i < n; i++) {
    const k = records.length * 3
    records.push({
      status: STATUS[s],
      priority: PRIORITY[p],
      team: TEAMS[+TASKS[k]!],
      type: TYPES[+TASKS[k + 1]!],
      points: Number.parseInt(TASKS[k + 2]!, 36),
    })
  }
}))

const dimensions: Dimension[] = [
  {
    key: 'status',
    label: 'Status',
    values: STATUS,
    icons: { 'Backlog': 'i-lucide-inbox', 'Todo': 'i-lucide-square', 'In progress': 'i-lucide-clock', 'In review': 'i-lucide-eye', 'Done': 'i-lucide-square-check', 'Canceled': 'i-lucide-ban' },
  },
  {
    key: 'priority',
    label: 'Priority',
    values: PRIORITY,
    colors: { Urgent: '#f04438', High: '#e8b000', Medium: '#0190fe', Low: '#b3d8f6', None: '#dcdcdc' },
  },
  { key: 'team', label: 'Team', values: TEAMS, colors: { Design: '#a651f0', Web: '#0190fe', Mobile: '#4fb0fe', Platform: '#b3d8f6' } },
  { key: 'type', label: 'Type', values: TYPES, colors: { Feature: '#0190fe', Bug: '#f04438', Chore: '#d4d4d4' } },
]

// Icon colours only – as a segment, Status takes the chart's own palette
const STATUS_TINT: Record<string, string> = { 'Backlog': '#bdbdbd', 'Todo': '#8c8c8c', 'In progress': '#4fb0fe', 'In review': '#a651f0', 'Done': '#0190fe', 'Canceled': '#d4d4d4' }

const measures: Measure[] = [
  { key: 'count', label: 'Task count', unit: 'tasks' },
  { key: 'points', label: 'Story points', unit: 'points', field: 'points' },
]
</script>

<template>
  <div class="mx-auto w-full max-w-[560px] py-6">
    <BreakdownChart title="Sprint 24" :records="records" :dimensions="dimensions" :measures="measures" default-slice="status" default-segment="priority">
      <template #slice-icon="{ value, icon }">
        <span v-if="value === 'Done'" class="grid size-[11px] place-items-center rounded-[3px]" :style="{ background: STATUS_TINT[value] }">
          <!-- A drawn tick: lucide's check is too thin at this size -->
          <span class="mb-px block h-[6px] w-[3.4px] rotate-45 border-r-[1.3px] border-b-[1.3px] border-white" />
        </span>
        <!-- The original's cancel stroke runs bottom-left to top-right -->
        <UIcon v-else-if="value === 'Canceled'" :name="icon" class="size-3.5 -scale-x-100" :style="{ color: STATUS_TINT[value] }" />
        <UIcon v-else :name="icon" class="size-3.5" :style="{ color: STATUS_TINT[value] }" />
      </template>
    </BreakdownChart>
  </div>
</template>

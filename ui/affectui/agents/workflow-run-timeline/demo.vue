<script lang="ts">
import type { PhaseKind, PhaseStatus, WorkflowRun } from './workflow-run-timeline'

interface Step { id: string, kind: PhaseKind, title: string, s: number, e: number, note?: string, open?: string, status?: PhaseStatus }
interface Plan { id: string, label: string, subject?: string, until?: number, scheduled?: boolean, steps: Step[] }

// Hours from Monday 00:00
const PLANS: Plan[] = [
  {
    id: '1281',
    label: '#1281',
    subject: 'Northwind',
    steps: [
      { id: 'a', kind: 'agent', title: 'Draft', s: 2, e: 3.1, note: '82 words' },
      { id: 'b', kind: 'approval', title: 'Approval', s: 3.1, e: 9, note: 'Approved by Mara', open: 'Waiting on Mara' },
      { id: 'c', kind: 'action', title: 'Send', s: 9, e: 9.5, note: 'Sent to 1 contact' },
      { id: 'd', kind: 'wait', title: 'Waiting for reply', s: 9.6, e: 38, note: 'Replied: “Let\'s talk Thursday”' },
      { id: 'e', kind: 'record', title: 'Update CRM', s: 38, e: 39.5, note: 'Deal moved to Meeting' },
    ],
  },
  {
    id: '1282',
    label: '#1282',
    subject: 'Helix Labs',
    steps: [
      { id: 'a', kind: 'agent', title: 'Draft', s: 14, e: 15.4, note: '64 words' },
      { id: 'b', kind: 'approval', title: 'Approval', s: 15.4, e: 21, note: 'Approved by Mara', open: 'Waiting on Mara' },
      { id: 'c', kind: 'action', title: 'Send', s: 21, e: 22.2, note: 'Rate limited · 429', status: 'failed' },
      { id: 'd', kind: 'action', title: 'Retry', s: 22.2, e: 23, note: 'Sent on retry' },
      { id: 'e', kind: 'wait', title: 'Waiting for reply', s: 23, e: 62 },
      { id: 'f', kind: 'record', title: 'Update CRM', s: 62, e: 63, note: 'Deal moved to Meeting' },
    ],
  },
  {
    id: '1283',
    label: '#1283',
    subject: 'Vela Freight',
    until: 84,
    steps: [
      { id: 'a', kind: 'lookup', title: 'Enrich lead', s: 29.5, e: 30.3, note: 'Clearbit · 212 employees' },
      { id: 'b', kind: 'agent', title: 'Draft', s: 30.3, e: 31.7, note: '71 words' },
      { id: 'c', kind: 'approval', title: 'Approval', s: 31.7, e: 66, note: 'Approved by Jonas', open: 'Waiting on Jonas' },
      { id: 'd', kind: 'action', title: 'Send', s: 66, e: 66.5, note: 'Sent to 2 contacts' },
      { id: 'e', kind: 'wait', title: 'Waiting for reply', s: 66.6, e: 200 },
    ],
  },
  {
    id: '1284',
    label: '#1284',
    subject: 'Orbit Supply',
    steps: [
      { id: 'a', kind: 'lookup', title: 'Enrich lead', s: 47.5, e: 48.2, note: 'Clearbit · 48 employees' },
      { id: 'b', kind: 'agent', title: 'Draft', s: 48.2, e: 49.6, note: '58 words' },
      { id: 'c', kind: 'approval', title: 'Approval', s: 49.6, e: 53, note: 'Approved by Mara', open: 'Waiting on Mara' },
      { id: 'd', kind: 'action', title: 'Send', s: 53, e: 53.4, note: 'Sent to 1 contact' },
      { id: 'e', kind: 'wait', title: 'Waiting for reply', s: 53.5, e: 200 },
    ],
  },
  {
    id: 'next',
    label: 'Upcoming',
    subject: '12 leads',
    scheduled: true,
    steps: [
      { id: 'a', kind: 'lookup', title: 'Enrich leads', s: 82, e: 82.6 },
      { id: 'b', kind: 'agent', title: 'Draft', s: 82.6, e: 83.4 },
      { id: 'c', kind: 'approval', title: 'Approval', s: 83.4, e: 86 },
      { id: 'd', kind: 'action', title: 'Send', s: 86, e: 90 },
    ],
  },
]

const START = 29
const END = 70
const SPEED = 2 // hours per second
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import WorkflowRunTimeline from './WorkflowRunTimeline.vue'
import { HOUR } from './workflow-run-timeline'

const monday = new Date(2026, 11, 14).getTime()
const at = (h: number) => monday + h * HOUR
const hours = ref(START + 2.4)
const now = computed(() => at(hours.value))

const runs = computed<WorkflowRun[]>(() => PLANS
  .map(p => ({
    id: p.id,
    label: p.label,
    subject: p.subject,
    scheduled: p.scheduled,
    until: p.until != null ? at(p.until) : undefined,
    phases: p.steps
      .filter(s => p.scheduled || s.s <= hours.value)
      .map((s) => {
        const done = p.scheduled || s.e <= hours.value
        return {
          id: s.id,
          kind: s.kind,
          title: s.title,
          start: at(s.s),
          end: done ? at(s.e) : undefined,
          status: done ? s.status : undefined,
          note: done ? s.note : s.open,
        }
      }),
  }))
  .filter(r => r.phases.length))

// The clock runs fast through two days, then starts over
let timer: ReturnType<typeof setInterval> | undefined
let hold = 0
onMounted(() => {
  timer = setInterval(() => {
    if (hours.value >= END) {
      hold += 50
      if (hold > 1500) {
        hold = 0
        hours.value = START
      }
      return
    }
    hours.value = Math.min(END, hours.value + (SPEED * 50) / 1000)
  }, 50)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="flex w-full justify-center py-12">
    <div class="w-full max-w-[756px]">
      <WorkflowRunTimeline
        :runs="runs"
        :from="monday"
        :to="at(96)"
        :now="now"
        :labels="{ action: 'Send', wait: 'Waiting for reply', record: 'CRM' }"
      />
    </div>
  </div>
</template>

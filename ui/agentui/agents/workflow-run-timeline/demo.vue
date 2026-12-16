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
      { id: 'a', kind: 'agent', title: 'Draft', s: 2, e: 3.2, note: '58 words · personalized' },
      { id: 'b', kind: 'approval', title: 'Approval', s: 3.2, e: 9, note: 'Approved by Mara', open: 'Waiting for Mara' },
      { id: 'c', kind: 'action', title: 'Sent', s: 9, e: 9.6, note: 'Gmail' },
      { id: 'd', kind: 'wait', title: 'Waiting for reply', s: 9.6, e: 38, note: 'Lena replied' },
      { id: 'e', kind: 'record', title: 'Deal', s: 38, e: 39.5, note: 'Stage: Call booked' },
    ],
  },
  {
    id: '1282',
    label: '#1282',
    subject: 'Helix Labs',
    steps: [
      { id: 'a', kind: 'agent', title: 'Draft', s: 14, e: 15.4, note: '64 words' },
      { id: 'b', kind: 'approval', title: 'Approval', s: 15.4, e: 21, note: 'Approved by Mara', open: 'Waiting for Mara' },
      { id: 'c', kind: 'action', title: 'Send', s: 21, e: 22.2, note: 'Rate limited · 429', status: 'failed' },
      { id: 'd', kind: 'action', title: 'Retry', s: 22.2, e: 23, note: 'Sent on retry' },
      { id: 'e', kind: 'wait', title: 'Waiting for reply', s: 23, e: 70, note: 'Jonas replied' },
      { id: 'f', kind: 'record', title: 'Deal', s: 70, e: 71.5, note: 'Stage: Contacted' },
    ],
  },
  {
    id: '1283',
    label: '#1283',
    subject: 'Vela Freight',
    until: 88,
    steps: [
      { id: 'a', kind: 'lookup', title: 'Enrich', s: 29.5, e: 30.4, note: '4 new fields' },
      { id: 'b', kind: 'agent', title: 'Draft', s: 30.4, e: 31.8, note: '71 words' },
      { id: 'c', kind: 'approval', title: 'Approval', s: 31.8, e: 60, note: 'Approved by Mara', open: 'Waiting for Mara' },
      { id: 'd', kind: 'action', title: 'Sent', s: 60, e: 60.6, note: 'Gmail' },
      { id: 'e', kind: 'wait', title: 'Waiting for reply', s: 60.6, e: 200 },
    ],
  },
  {
    id: '1284',
    label: '#1284',
    subject: 'Orbit Supply',
    until: 92,
    steps: [
      { id: 'a', kind: 'agent', title: 'Draft', s: 46, e: 47.2, note: '52 words' },
      { id: 'b', kind: 'approval', title: 'Approval', s: 47.2, e: 51, note: 'Approved by Mara', open: 'Waiting for Mara' },
      { id: 'c', kind: 'action', title: 'Sent', s: 51, e: 51.6, note: 'Gmail' },
      { id: 'd', kind: 'wait', title: 'Waiting for reply', s: 51.6, e: 75, note: '3 days, no reply' },
      { id: 'e', kind: 'agent', title: 'Follow-up', s: 75, e: 76, note: 'Shorter, one question' },
      { id: 'f', kind: 'wait', title: 'Waiting for reply', s: 76, e: 200 },
    ],
  },
  {
    id: 'next',
    label: 'Upcoming',
    subject: '12 leads',
    scheduled: true,
    steps: [
      { id: 'a', kind: 'lookup', title: 'Enrich', s: 82, e: 83 },
      { id: 'b', kind: 'agent', title: 'Draft', s: 83, e: 85 },
      { id: 'c', kind: 'approval', title: 'Approval', s: 85, e: 90 },
    ],
  },
]

const START = 30
const END = 80
const SPEED = 1.92 // hours per second
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import WorkflowRunTimeline from './WorkflowRunTimeline.vue'
import { HOUR } from './workflow-run-timeline'

const monday = new Date(2026, 11, 14).getTime()
const at = (h: number) => monday + h * HOUR
const hours = ref(START)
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
      if (hold > 3500) {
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
  <div class="flex h-[430px] w-full items-center-safe justify-center">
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

<script setup lang="ts">
import { defineComponent, h, ref } from 'vue'
import Calendar from './Calendar.vue'
import { type CalendarEvent, type CalendarLink, type CalendarTone, addDays, dayKey } from './calendar'
import { man32, man46, man75, woman44, woman65, woman68 } from '../../portraits'

type Slot = [title: string, from: string, to: string, tone: CalendarTone, people?: string[], link?: 'meet' | 'zoom']

// A blue tile with a camera, like the meeting app's icon
const ZoomTile = defineComponent(() => () => h('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, [
  h('rect', { width: 16, height: 16, rx: 4, fill: '#0b5cff' }),
  h('rect', { x: 3.5, y: 5.2, width: 5.9, height: 5.6, rx: 1.3, fill: '#fff' }),
  h('path', { d: 'M10 7.3l2.6-1.8v5l-2.6-1.8z', fill: '#fff' }),
]))

const MEET: CalendarLink = { label: 'Join on Google Meet', href: 'https://meet.google.com/abc-defg-hij', icon: 'i-logos-google-meet-2020' }
const ZOOM: CalendarLink = { label: 'Join on Zoom', href: 'https://zoom.us/j/123456789', icon: ZoomTile }

const AVATARS: Record<string, string> = {
  'Lena Lindqvist': woman44,
  'Noah Becker': man32,
  'Jonas Hartmann': man75,
  'Sofia Marin': woman68,
  'Theo Laurent': man46,
  'Mara Okafor': woman65,
}

// Three weeks that take turns through the year
const WEEKS: Slot[][][] = [
  [
    [['Standup', '09:00', '09:15', 'blue'], ['Kick-off – Atlas', '10:30', '11:30', 'violet', ['Lena Lindqvist', 'Noah Becker', 'Mara Okafor'], 'meet'], ['Interview – Engineering lead', '14:00', '15:00', 'orange', ['Jonas Hartmann', 'Priya Raman'], 'zoom']],
    [['Customer check-in', '10:00', '11:00', 'teal', ['Sofia Marin', 'Noah Becker'], 'meet'], ['Lunch and learn', '12:00', '13:00', 'gray'], ['Design critique', '14:30', '16:00', 'red', ['Lena Lindqvist', 'Mara Okafor', 'Noah Becker'], 'meet']],
    [['Standup', '09:00', '09:15', 'blue'], ['Focus time', '09:30', '11:00', 'gray'], ['1:1 Noah and Lena', '13:00', '14:00', 'teal', ['Noah Becker', 'Lena Lindqvist'], 'meet'], ['Bug triage', '15:00', '16:00', 'red', ['Jonas Hartmann', 'Theo Laurent'], 'meet']],
    [['Analytics review', '10:00', '11:00', 'violet', ['Priya Raman', 'Noah Becker'], 'meet'], ['Vendor call', '11:30', '12:30', 'orange', ['Mara Okafor'], 'zoom'], ['Usability tests', '14:00', '15:30', 'teal', ['Sofia Marin', 'Lena Lindqvist'], 'meet']],
    [['All hands', '10:00', '11:00', 'violet', ['Lena Lindqvist', 'Noah Becker', 'Mara Okafor', 'Jonas Hartmann', 'Priya Raman'], 'meet'], ['Team retro', '13:00', '14:00', 'teal', ['Noah Becker', 'Lena Lindqvist', 'Sofia Marin', 'Theo Laurent'], 'meet']],
  ],
  [
    [['Standup', '09:00', '09:15', 'blue'], ['Sprint planning', '10:00', '11:30', 'violet', ['Lena Lindqvist', 'Noah Becker', 'Jonas Hartmann', 'Sofia Marin', 'Theo Laurent'], 'meet'], ['Lunch with Mara', '13:00', '14:00', 'gray', ['Mara Okafor']], ['Interview – Senior engineer', '15:00', '16:00', 'orange', ['Jonas Hartmann', 'Priya Raman'], 'zoom']],
    [['Focus time', '09:30', '11:00', 'gray'], ['Customer call – Northwind', '11:30', '12:30', 'teal', ['Sofia Marin', 'Theo Laurent'], 'meet'], ['Design critique', '14:00', '15:30', 'red', ['Lena Lindqvist', 'Mara Okafor', 'Sofia Marin'], 'meet']],
    [['1:1 Lena and Jonas', '10:00', '11:00', 'teal', ['Lena Lindqvist', 'Jonas Hartmann'], 'meet'], ['Onboarding – Theo', '11:30', '12:30', 'violet', ['Theo Laurent', 'Noah Becker'], 'meet'], ['Release go / no-go', '13:30', '14:00', 'red'], ['Roadmap review', '15:00', '16:30', 'orange', ['Lena Lindqvist', 'Sofia Marin', 'Mara Okafor', 'Noah Becker', 'Theo Laurent', 'Jonas Hartmann'], 'zoom']],
    [['Standup', '09:00', '09:15', 'blue'], ['Interview – Product designer', '11:00', '12:30', 'orange', ['Mara Okafor', 'Priya Raman'], 'zoom'], ['Pricing workshop', '14:00', '15:00', 'violet', ['Sofia Marin', 'Lena Lindqvist', 'Theo Laurent'], 'meet']],
    [['Investor update', '10:00', '11:00', 'red', ['Lena Lindqvist', 'Priya Raman'], 'zoom'], ['Team retro', '13:00', '14:00', 'teal', ['Noah Becker', 'Jonas Hartmann', 'Mara Okafor', 'Sofia Marin'], 'meet'], ['Weekly wins', '15:30', '16:00', 'gray']],
  ],
  [
    [['Standup', '09:00', '09:15', 'blue'], ['Inbox zero', '09:30', '10:30', 'gray'], ['Customer call – Acme', '11:00', '12:00', 'teal', ['Sofia Marin', 'Noah Becker'], 'meet'], ['Hiring sync', '14:00', '15:00', 'orange', ['Priya Raman', 'Jonas Hartmann'], 'zoom']],
    [['Workshop – Onboarding flow', '10:00', '11:30', 'violet', ['Lena Lindqvist', 'Theo Laurent', 'Mara Okafor'], 'meet'], ['Coffee with Priya', '13:00', '13:30', 'gray', ['Priya Raman']], ['Interview – Data engineer', '15:00', '16:00', 'orange', ['Jonas Hartmann', 'Noah Becker'], 'zoom']],
    [['Standup', '09:00', '09:15', 'blue'], ['Focus time', '09:30', '11:00', 'gray'], ['1:1 Sofia and Noah', '11:30', '12:00', 'teal', ['Sofia Marin', 'Noah Becker'], 'meet'], ['Bug bash', '14:00', '15:00', 'red', ['Theo Laurent', 'Jonas Hartmann'], 'meet'], ['Design sync', '16:00', '17:00', 'violet', ['Lena Lindqvist', 'Mara Okafor'], 'meet']],
    [['Quarterly planning', '10:00', '12:00', 'red', ['Lena Lindqvist', 'Noah Becker', 'Priya Raman', 'Jonas Hartmann'], 'zoom'], ['Partner call', '13:30', '14:30', 'teal', ['Sofia Marin'], 'meet']],
    [['Demo day', '11:00', '12:30', 'orange', ['Lena Lindqvist', 'Noah Becker', 'Theo Laurent', 'Mara Okafor'], 'zoom'], ['Docs cleanup', '14:00', '15:00', 'gray']],
  ],
]

const events: CalendarEvent[] = []
let monday = new Date(2025, 11, 29)
for (let w = 0; w < 53; w++) {
  const week = WEEKS[(w + 2) % 3]!
  week.forEach((day, di) => {
    const k = dayKey(addDays(monday, di))
    day.forEach(([title, from, to, tone, people, link], i) => {
      events.push({
        id: `${k}-${i}`,
        title,
        start: `${k}T${from}`,
        end: `${k}T${to}`,
        tone,
        people: people && [...new Set(people)].map(name => ({ name, avatar: AVATARS[name] })),
        link: link === 'meet' ? MEET : link === 'zoom' ? ZOOM : undefined,
      })
    })
  })
  monday = addDays(monday, 7)
}

const date = ref('2026-02-04')
const view = ref<'day' | 'week' | 'month' | 'year'>('week')
</script>

<template>
  <div class="w-full py-4">
    <!-- The original demo shows the calendar at 85%, and at full size on viewports of 640px and less -->
    <div class="min-[641px]:[zoom:0.85]">
      <Calendar v-model:date="date" v-model:view="view" :events="events" today="2026-02-04T11:20" />
    </div>
  </div>
</template>

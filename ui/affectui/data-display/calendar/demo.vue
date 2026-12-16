<script setup lang="ts">
import { ref } from 'vue'
import Calendar from './Calendar.vue'
import { type CalendarEvent, type CalendarLink, type CalendarTone, addDays, dayKey } from './calendar'

type Slot = [title: string, from: string, to: string, tone: CalendarTone, people?: string[], link?: 'meet' | 'zoom']

const MEET: CalendarLink = { label: 'Join on Google Meet', href: 'https://meet.google.com/abc-defg-hij', icon: 'i-logos-google-meet' }
const ZOOM: CalendarLink = { label: 'Join on Zoom', href: 'https://zoom.us/j/123456789', icon: 'i-logos-zoom-icon' }

// Three weeks that take turns through the year
const WEEKS: Slot[][][] = [
  [
    [['Standup', '09:00', '09:15', 'blue'], ['Kick-off – Atlas', '10:30', '11:30', 'violet', ['Lena Brooks', 'Noah Kim', 'Mara Lindqvist'], 'meet'], ['Interview – Engineering lead', '14:00', '15:00', 'orange', ['Jonas Weber', 'Priya Raman'], 'zoom']],
    [['Customer check-in', '10:00', '11:00', 'teal', ['Sofia Moreno', 'Noah Kim'], 'meet'], ['Lunch and learn', '12:00', '13:00', 'gray'], ['Design critique', '14:30', '16:00', 'red', ['Lena Brooks', 'Mara Lindqvist', 'Noah Kim'], 'meet']],
    [['Standup', '09:00', '09:15', 'blue'], ['Focus time', '09:30', '11:00', 'gray'], ['1:1 Noah and Lena', '13:00', '14:00', 'teal', ['Noah Kim', 'Lena Brooks'], 'meet'], ['Bug triage', '15:00', '16:00', 'red', ['Jonas Weber', 'Theo Laurent'], 'meet']],
    [['Analytics review', '10:00', '11:00', 'violet', ['Priya Raman', 'Noah Becker'], 'meet'], ['Vendor call', '11:30', '12:30', 'orange', ['Mara Lindqvist'], 'zoom'], ['Usability tests', '14:00', '15:30', 'teal', ['Sofia Moreno', 'Lena Brooks'], 'meet']],
    [['All hands', '10:00', '11:00', 'violet', ['Lena Brooks', 'Noah Kim', 'Mara Lindqvist', 'Jonas Weber', 'Priya Raman'], 'meet'], ['Team retro', '13:00', '14:00', 'teal', ['Noah Becker', 'Lena Brooks', 'Sofia Moreno', 'Theo Laurent'], 'meet']],
  ],
  [
    [['Standup', '09:00', '09:15', 'blue'], ['Sprint planning', '10:00', '11:30', 'violet', ['Lena Brooks', 'Noah Becker', 'Jonas Weber', 'Mara Lindqvist', 'Sofia Moreno'], 'meet'], ['Lunch with Mara', '13:00', '14:00', 'gray', ['Mara Lindqvist']], ['Interview – Senior engineer', '15:00', '16:00', 'orange', ['Jonas Weber', 'Priya Raman'], 'zoom']],
    [['Focus time', '09:30', '11:00', 'gray'], ['Customer call – Northwind', '11:30', '12:30', 'teal', ['Sofia Moreno', 'Theo Laurent'], 'meet'], ['Design critique', '14:00', '15:30', 'red', ['Lena Brooks', 'Mara Lindqvist', 'Noah Kim'], 'meet']],
    [['1:1 Lena and Jonas', '10:00', '11:00', 'teal', ['Lena Brooks', 'Jonas Weber'], 'meet'], ['Onboarding – Theo', '11:30', '12:30', 'violet', ['Theo Laurent', 'Noah Becker'], 'meet'], ['Release go / no-go', '13:30', '14:00', 'red'], ['Roadmap review', '15:00', '16:30', 'orange', ['Lena Brooks', 'Noah Kim', 'Mara Lindqvist', 'Jonas Weber', 'Sofia Moreno', 'Priya Raman'], 'zoom']],
    [['Standup', '09:00', '09:15', 'blue'], ['Interview – Product designer', '11:00', '12:30', 'orange', ['Mara Lindqvist', 'Priya Raman'], 'zoom'], ['Pricing workshop', '14:00', '15:00', 'violet', ['Noah Kim', 'Lena Brooks', 'Theo Laurent'], 'meet']],
    [['Investor update', '10:00', '11:00', 'red', ['Lena Brooks', 'Priya Raman'], 'zoom'], ['Team retro', '13:00', '14:00', 'teal', ['Noah Becker', 'Jonas Weber', 'Mara Lindqvist', 'Noah Kim'], 'meet'], ['Weekly wins', '15:30', '16:00', 'gray']],
  ],
  [
    [['Standup', '09:00', '09:15', 'blue'], ['Inbox zero', '09:30', '10:30', 'gray'], ['Customer call – Acme', '11:00', '12:00', 'teal', ['Sofia Moreno', 'Noah Kim'], 'meet'], ['Hiring sync', '14:00', '15:00', 'orange', ['Priya Raman', 'Jonas Weber'], 'zoom']],
    [['Workshop – Onboarding flow', '10:00', '11:30', 'violet', ['Lena Brooks', 'Theo Laurent', 'Mara Lindqvist'], 'meet'], ['Coffee with Priya', '13:00', '13:30', 'gray', ['Priya Raman']], ['Interview – Data engineer', '15:00', '16:00', 'orange', ['Jonas Weber', 'Noah Becker'], 'zoom']],
    [['Standup', '09:00', '09:15', 'blue'], ['Focus time', '09:30', '11:00', 'gray'], ['1:1 Sofia and Noah', '11:30', '12:00', 'teal', ['Sofia Moreno', 'Noah Kim'], 'meet'], ['Bug bash', '14:00', '15:00', 'red', ['Theo Laurent', 'Jonas Weber'], 'meet'], ['Design sync', '16:00', '17:00', 'violet', ['Lena Brooks', 'Mara Lindqvist'], 'meet']],
    [['Quarterly planning', '10:00', '12:00', 'red', ['Lena Brooks', 'Noah Kim', 'Priya Raman', 'Jonas Weber'], 'zoom'], ['Partner call', '13:30', '14:30', 'teal', ['Sofia Moreno'], 'meet']],
    [['Demo day', '11:00', '12:30', 'orange', ['Lena Brooks', 'Noah Becker', 'Theo Laurent', 'Mara Lindqvist'], 'zoom'], ['Docs cleanup', '14:00', '15:00', 'gray']],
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
        people: people?.map(name => ({ name })),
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
    <!-- The original demo shows the calendar at 85% -->
    <div class="[zoom:0.85]">
      <Calendar v-model:date="date" v-model:view="view" :events="events" today="2026-02-04T11:20" />
    </div>
  </div>
</template>

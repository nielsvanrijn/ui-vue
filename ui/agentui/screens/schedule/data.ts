import { defineComponent, h } from 'vue'
import type { CalendarLink, CalendarTone } from '../../data-display/calendar/calendar'
import { addDays, dayKey, weekStart } from '../../data-display/calendar/calendar'
import { man32, man46, man75, woman44, woman65, woman68 } from '../../portraits'

export type Reply = 'yes' | 'no' | 'maybe' | 'waiting'

export interface ScheduleMember {
  name: string
  avatar?: string
  /** E.g. Organizer, Candidate */
  role?: string
  reply?: Reply
}

export interface ScheduleEvent {
  id: string
  title: string
  /** Wall time, "2026-12-09T10:00" */
  start: string
  end: string
  tone?: CalendarTone
  people?: ScheduleMember[]
  link?: CalendarLink
  agenda?: string[]
  notes?: string
}

export interface ScheduleCalendar {
  tone: CalendarTone
  name: string
}

export const DEFAULT_CALENDARS: ScheduleCalendar[] = [
  { tone: 'blue', name: 'Team' },
  { tone: 'violet', name: 'Projects' },
  { tone: 'orange', name: 'Interviews' },
  { tone: 'teal', name: 'Customers' },
  { tone: 'red', name: 'Reviews' },
  { tone: 'gray', name: 'Focus' },
]

// A blue tile with a camera, like the meeting app's icon
export const ZoomTile = defineComponent(() => () => h('svg', { 'viewBox': '0 0 16 16', 'aria-hidden': 'true' }, [
  h('rect', { width: 16, height: 16, rx: 4, fill: '#0b5cff' }),
  h('rect', { x: 3.5, y: 5.2, width: 5.9, height: 5.6, rx: 1.3, fill: '#fff' }),
  h('path', { d: 'M10 7.3l2.6-1.8v5l-2.6-1.8z', fill: '#fff' }),
]))

const MEET: CalendarLink = { label: 'Join on Google Meet', href: 'https://meet.google.com', icon: 'i-logos-google-meet-2020' }
const ZOOM: CalendarLink = { label: 'Join on Zoom', href: 'https://zoom.us', icon: ZoomTile }

const AVATARS: Record<string, string> = {
  'Lena Lindqvist': woman44,
  'Noah Becker': man32,
  'Jonas Hartmann': man75,
  'Sofia Marin': woman68,
  'Theo Laurent': man46,
  'Mara Okafor': woman65,
}

const REPLY: Record<string, Reply> = { '+': 'yes', '-': 'no', '?': 'maybe', '…': 'waiting' }

/** "Mara Okafor:Organizer+" → name, role and reply */
function member(s: string): ScheduleMember {
  const m = /^([^:+\-?…]+)(?::([^+\-?…]+))?([+\-?…])?$/.exec(s)!
  const name = m[1]!.trim()
  return { name, avatar: AVATARS[name], role: m[2], reply: m[3] ? REPLY[m[3]] : undefined }
}

type Row = [day: number, title: string, from: string, to: string, tone: CalendarTone, people?: string[], link?: 'meet' | 'zoom', agenda?: string[], notes?: string]

const STANDUP = ['Lena Lindqvist', 'Noah Becker', 'Jonas Hartmann', 'Sofia Marin']
const WEEK: Row[] = [
  [0, 'Standup', '09:00', '09:15', 'blue', STANDUP, 'meet'],
  [0, 'Sprint planning', '10:00', '11:30', 'violet', ['Lena Lindqvist:Organizer+', 'Noah Becker+', 'Jonas Hartmann+', 'Sofia Marin?', 'Theo Laurent+'], 'meet', ['What we didn\'t finish last sprint', 'Pick the sprint goal', 'Size the top ten tickets']],
  [0, 'Lunch with Mara', '13:00', '14:00', 'gray', ['Mara Okafor']],
  [0, 'Interview – Senior engineer', '15:00', '16:00', 'orange', ['Jonas Hartmann:Hiring manager+', 'Priya Raman:Candidate+'], 'zoom', ['Intro – 5 min', 'System design – 35 min', 'Questions – 15 min']],
  [1, 'Standup', '09:00', '09:15', 'blue', STANDUP, 'meet'],
  [1, 'Focus time', '09:30', '11:00', 'gray'],
  [1, 'Customer call – Northwind', '11:30', '12:30', 'teal', ['Sofia Marin:Organizer+', 'Theo Laurent+'], 'meet', undefined, 'They want SSO before they roll out to the next 200 seats.'],
  [1, 'Design critique', '14:00', '15:30', 'red', ['Lena Lindqvist+', 'Mara Okafor:Organizer+', 'Sofia Marin-'], 'meet'],
  [2, 'Daily check-in', '09:00', '10:00', 'blue', ['Lena Lindqvist:Organizer+', 'Noah Becker+', 'Jonas Hartmann+', 'Sofia Marin?'], 'meet'],
  [2, 'Call with Satya – UX design', '10:00', '11:30', 'orange', ['Mara Okafor:Organizer+', 'Priya Raman:Candidate…'], 'zoom', ['Walk through the portfolio', 'The onboarding case study', 'Next steps'], 'Strong on research, ask about shipping under deadlines.'],
  [2, '1:1 Lena and Jonas', '12:00', '13:00', 'teal', ['Lena Lindqvist:Organizer+', 'Jonas Hartmann+'], 'meet', ['How the move to the platform team went', 'Goals for next quarter']],
  [2, 'Release go / no-go', '13:30', '14:00', 'red', ['Noah Becker:Organizer+', 'Sofia Marin+', 'Jonas Hartmann?'], 'meet', ['Open bugs', 'Rollback plan', 'Go or no-go']],
  [2, 'Roadmap review', '14:30', '16:00', 'violet', ['Lena Lindqvist:Organizer+', 'Sofia Marin+', 'Mara Okafor+', 'Noah Becker…', 'Theo Laurent+', 'Jonas Hartmann-'], 'zoom', ['Q1 bets', 'What we drop', 'Hiring needs']],
  [2, 'Weekly recruiter sync', '16:30', '17:00', 'orange', ['Jonas Hartmann:Organizer+', 'Priya Raman+'], 'meet'],
  [3, 'Standup', '09:00', '09:15', 'blue', STANDUP, 'meet'],
  [3, 'Call with Jay – Website', '10:00', '11:00', 'orange', ['Theo Laurent:Organizer+', 'Priya Raman+'], 'meet'],
  [3, 'Call with Marcel – Design system', '12:00', '13:30', 'teal', ['Sofia Marin+', 'Mara Okafor:Organizer+'], 'meet'],
  [3, 'Pricing workshop', '14:00', '15:00', 'violet', ['Sofia Marin:Organizer+', 'Lena Lindqvist+', 'Theo Laurent?'], 'meet'],
  [4, 'Standup', '09:00', '09:15', 'blue', STANDUP, 'meet'],
  [4, 'Investor update', '10:00', '11:00', 'red', ['Lena Lindqvist:Organizer+', 'Priya Raman+'], 'zoom'],
  [4, 'Team retro', '13:00', '14:00', 'teal', ['Noah Becker:Organizer+', 'Jonas Hartmann+', 'Mara Okafor+', 'Sofia Marin?'], 'meet'],
  [4, 'Weekly wins', '15:30', '16:00', 'gray'],
]

/** Wednesday of the current week, so the sample week is always full */
export function sampleToday(now = new Date()) {
  return dayKey(addDays(weekStart(now), 2))
}

/** The sample week around a Wednesday (YYYY-MM-DD) */
export function sampleEvents(today: string): ScheduleEvent[] {
  const [y, m, d] = today.split('-').map(Number)
  const monday = weekStart(new Date(y!, m! - 1, d!))
  return WEEK.map(([day, title, from, to, tone, people, link, agenda, notes], i) => {
    const k = dayKey(addDays(monday, day))
    return {
      id: `s${i}`,
      title,
      start: `${k}T${from}`,
      end: `${k}T${to}`,
      tone,
      people: people?.map(member),
      link: link === 'meet' ? MEET : link === 'zoom' ? ZOOM : undefined,
      agenda,
      notes,
    }
  })
}

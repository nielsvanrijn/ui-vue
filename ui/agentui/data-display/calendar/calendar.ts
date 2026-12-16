import type { Component } from 'vue'

export type CalendarTone = 'blue' | 'orange' | 'teal' | 'red' | 'violet' | 'gray'
export type CalendarView = 'day' | 'week' | 'month' | 'year'

export interface CalendarPerson { name: string, avatar?: string }
export interface CalendarLink {
  label?: string
  href: string
  /** Iconify name or a component, e.g. the meeting tool's logo */
  icon?: string | Component
}
export interface CalendarEvent {
  id: string
  title: string
  /** YYYY-MM-DDTHH:mm */
  start: string
  end: string
  tone?: CalendarTone
  people?: CalendarPerson[]
  link?: CalendarLink
}

/** An event placed on one day, in minutes since midnight */
export interface Placed {
  ev: CalendarEvent
  day: string
  from: number
  to: number
}

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const pad = (n: number) => String(n).padStart(2, '0')

export function parseDay(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  return new Date(y!, (m ?? 1) - 1, d ?? 1)
}
export function dayKey(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
export function addDays(d: Date, n: number) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
}
export function addMonths(d: Date, n: number) {
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate()
  return new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last))
}
/** Monday of the week */
export function weekStart(d: Date) {
  return addDays(d, -((d.getDay() + 6) % 7))
}
/** Six rows of weeks around a month, Monday first */
export function monthGrid(y: number, m: number) {
  const first = weekStart(new Date(y, m, 1))
  const last = new Date(y, m + 1, 0)
  const rows = Math.ceil((((new Date(y, m, 1).getDay() + 6) % 7) + last.getDate()) / 7)
  return Array.from({ length: rows * 7 }, (_, i) => addDays(first, i))
}
export function minutes(s: string) {
  const [h, m] = (s.slice(11, 16) || '00:00').split(':').map(Number)
  return h! * 60 + (m ?? 0)
}

function parts(min: number) {
  const h = Math.floor(min / 60) % 24
  return { h12: h % 12 || 12, m: min % 60, pm: h >= 12 }
}
export function clock(min: number) {
  const { h12, m, pm } = parts(min)
  return `${h12}${m ? `:${pad(m)}` : ''} ${pm ? 'PM' : 'AM'}`
}
/** "10 – 11:30 AM", "11:30 AM – 12:30 PM" */
export function span(from: number, to: number) {
  const a = parts(from)
  const b = parts(to)
  const left = `${a.h12}${a.m ? `:${pad(a.m)}` : ''}`
  return a.pm === b.pm ? `${left} – ${clock(to)}` : `${clock(from)} – ${clock(to)}`
}
export function hourLabel(h: number) {
  const { h12, pm } = parts(h * 60)
  return `${pad(h12)}:00 ${pm ? 'PM' : 'AM'}`
}

/** Splits events into per-day pieces, clipped to midnight */
export function placeAll(events: CalendarEvent[]) {
  const map = new Map<string, Placed[]>()
  for (const ev of events) {
    let d = parseDay(ev.start)
    const endDay = parseDay(ev.end)
    const from = minutes(ev.start)
    const to = minutes(ev.end)
    for (let guard = 0; guard < 62 && d <= endDay; guard++) {
      const k = dayKey(d)
      const f = k === ev.start.slice(0, 10) ? from : 0
      const t = k === ev.end.slice(0, 10) ? to : 24 * 60
      if (t > f) {
        const list = map.get(k) ?? []
        list.push({ ev, day: k, from: f, to: t })
        map.set(k, list)
      }
      d = addDays(d, 1)
    }
  }
  for (const list of map.values()) list.sort((a, b) => a.from - b.from || b.to - a.to)
  return map
}

/** Lays out one day's events: lane index and size of the overlapping cluster */
export function layout(list: Placed[]) {
  const out: { p: Placed, i: number, n: number }[] = []
  let cluster: { p: Placed, i: number, n: number }[] = []
  let end = -1
  const flush = () => {
    cluster.forEach(c => (c.n = cluster.length))
    out.push(...cluster)
    cluster = []
  }
  for (const p of list) {
    if (p.from >= end) flush()
    cluster.push({ p, i: cluster.length, n: 0 })
    end = Math.max(end, p.to)
  }
  flush()
  return out
}

export function initials(name: string) {
  const w = name.trim().split(/\s+/)
  return ((w[0]?.[0] ?? '') + (w.length > 1 ? w.at(-1)![0] : '')).toUpperCase()
}

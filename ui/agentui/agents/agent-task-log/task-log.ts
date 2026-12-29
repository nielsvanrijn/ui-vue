import type { Component } from 'vue'

export type LogPriority = 'urgent' | 'high' | 'normal' | 'low'

export interface LogAgent {
  /** Seeds the pixel mark; the same id keeps its colour across tasks */
  id: string
  name: string
  /** Any CSS colour – from the palette by default */
  color?: string
}

export interface LogTask {
  id: string
  title: string
  /** Short reference before the priority, e.g. "TASK-194" */
  code?: string
  priority?: LogPriority
  /** The latest line of the log */
  log?: string
  agents?: LogAgent[]
  /** Seconds worked so far – the card counts on by itself */
  time?: number
  /** Holds the clock, the light and the marks still */
  paused?: boolean
  /** Unread messages in its chat */
  unread?: number
}

export interface LogMenuItem {
  id: string
  label: string
  /** "pause", "play", "read" or an Iconify name */
  icon?: string
  onSelect?: () => void
}

export type LogColumnIcon = string | Component

export const PRIORITIES: Record<LogPriority, { label: string, mark: string }> = {
  urgent: { label: 'Urgent', mark: 'M7 4.3v3.2M7 9.6v.1' },
  high: { label: 'High', mark: 'M4.9 8 7 5.9 9.1 8' },
  normal: { label: 'Normal', mark: 'M4.8 7h4.4' },
  low: { label: 'Low', mark: 'M4.9 6 7 8.1 9.1 6' },
}

export const MENU_ICONS: Record<string, string> = {
  pause: 'i-lucide-pause',
  play: 'i-lucide-play',
  read: 'i-lucide-check-check',
}

export const PALETTE = ['var(--atl-blue)', 'var(--atl-violet)', 'var(--atl-teal)', 'var(--atl-pink)', 'var(--atl-amber)', 'var(--atl-green)']

/** Seconds as 9 s, 18 min or 2 h 5 min */
export function formatWorked(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  if (s < 60) return `${s} s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} min`
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 60)} h`
}

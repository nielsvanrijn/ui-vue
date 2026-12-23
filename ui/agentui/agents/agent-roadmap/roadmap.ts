import { hashId } from '../_shared/pixel-patterns'

/** Colours an agent's mark gets when it brings none of its own */
export const MARK_PALETTE = ['#3b82f6', '#8b5cf6', '#14b8a6', '#ec4899', '#f97316', '#22c55e', '#0ea5e9', '#eab308']

/** A stable colour from the palette for an id */
export function colorFor(id: string) {
  return MARK_PALETTE[hashId(id) % MARK_PALETTE.length]!
}

export type RoadmapHealth = 'on-track' | 'at-risk' | 'off-track' | 'waiting' | 'done'

export interface RoadmapAgent {
  id: string
  name: string
  color?: string
}

export interface RoadmapMilestone {
  /** YYYY-MM-DD */
  date: string
  label: string
  done?: boolean
}

export interface RoadmapLane {
  id: string
  name: string
  agent: RoadmapAgent
  /** YYYY-MM-DD */
  start: string
  /** YYYY-MM-DD */
  target: string
  /** YYYY-MM-DD – after the target it draws the dashed tail */
  projected?: string
  /** 0–1 */
  progress: number
  progressLabel?: string
  /** Done at the end of each week since start, 0–1 */
  history?: number[]
  health?: RoadmapHealth
  status?: string
  working?: boolean
  /** Something a person has to do – turns the badge to Needs you */
  needs?: string
  /** The lane or lanes this one waits on */
  after?: string | string[]
  milestones?: RoadmapMilestone[]
  /** Iconify name before the name */
  icon?: string
  /** Tints a one-colour icon, e.g. a brand logo */
  iconColor?: string
}

const DAY = 86_400_000

/** "2026-03-02" → whole days since 1970 (UTC), or null */
export function dayOf(s: string | undefined): number | null {
  if (!s) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s)
  if (!m) return null
  return Math.round(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!) / DAY)
}

export function dateOf(day: number) {
  return new Date(day * DAY)
}

export function todayDay() {
  const d = new Date()
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY)
}

export function fmtDay(day: number, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) {
  return dateOf(day).toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' })
}

export function healthOf(lane: RoadmapLane, today: number): RoadmapHealth {
  if (lane.health) return lane.health
  if (lane.progress >= 1) return 'done'
  if (lane.needs) return 'waiting'
  const target = dayOf(lane.target)
  const projected = dayOf(lane.projected)
  if (target != null && projected != null) {
    if (projected > target + 14) return 'off-track'
    if (projected > target) return 'at-risk'
    return 'on-track'
  }
  const start = dayOf(lane.start)
  if (start != null && target != null && target > start && today > start) {
    const expected = Math.min(1, (today - start) / (target - start))
    if (lane.progress < expected - 0.25) return 'off-track'
    if (lane.progress < expected - 0.1) return 'at-risk'
  }
  return 'on-track'
}

export const HEALTH: Record<RoadmapHealth, { label: string, icon: string, color: string }> = {
  'on-track': { label: 'On track', icon: 'i-lucide-activity', color: 'var(--rmp-on-track)' },
  'at-risk': { label: 'At risk', icon: 'i-lucide-activity', color: 'var(--rmp-at-risk)' },
  'off-track': { label: 'Off track', icon: 'i-lucide-activity', color: 'var(--rmp-off-track)' },
  'waiting': { label: 'Needs you', icon: 'i-lucide-pause', color: 'var(--rmp-waiting)' },
  'done': { label: 'Done', icon: 'i-lucide-check', color: 'var(--rmp-done)' },
}

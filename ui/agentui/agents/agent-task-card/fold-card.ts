/** An Iconify name, optionally with a colour for single-colour brand marks */
export type CardIcon = string | { icon: string, color?: string }

export type CardPriority = 'urgent' | 'high' | 'medium' | 'low'

export interface CardMenuItem {
  id: string
  label: string
  /** Iconify name before the label */
  icon?: string
  danger?: boolean
  onSelect?: () => void
}

export const PRIORITY: Record<CardPriority, { label: string, bars: number }> = {
  urgent: { label: 'Urgent', bars: 4 },
  high: { label: 'High', bars: 3 },
  medium: { label: 'Medium', bars: 2 },
  low: { label: 'Low', bars: 1 },
}

export function iconOf(icon: CardIcon) {
  return typeof icon === 'string' ? { icon, color: undefined } : icon
}

export function clamp01(n: number) {
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0
}

/** Rounded, but 100% only once everything is done */
export function percent(p: number) {
  const n = clamp01(p) * 100
  return n >= 100 ? 100 : Math.min(99, Math.round(n))
}

/** Seconds as 9 s, 36 min 47 s or 2 h 5 min */
export function formatRuntime(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  if (s < 60) return `${s} s`
  const m = Math.floor(s / 60)
  if (m < 60) return s % 60 ? `${m} min ${s % 60} s` : `${m} min`
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 60)} h`
}

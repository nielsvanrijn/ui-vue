export type RecapKind = 'needs' | 'failed' | 'done'

export interface RecapEvent {
  id: string
  at: Date | string | number
  kind: RecapKind
  title: string
  detail?: string
  /** Iconify name for the logo tile */
  logo?: string
  /** Colour for a single-colour logo */
  logoColor?: string
  /** Merged done events – "38 tickets"; also makes the peak taller */
  count?: number
  /** The main action's label – "Approve", "Merge"; failed events default to "Retry" */
  action?: string
  /** Past tense of the action – "Approved" */
  doneLabel?: string
}

export type RecapAction = 'primary' | 'review'

export function toTime(v: Date | string | number | undefined): number | null {
  if (v == null) return null
  const t = v instanceof Date ? v.getTime() : typeof v === 'number' ? v : Date.parse(v)
  return Number.isFinite(t) ? t : null
}

// 48_600_000 → "13h 30m"
export function span(ms: number) {
  const m = Math.max(0, Math.round(ms / 60_000))
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 48) return `${h}h${m % 60 ? ` ${m % 60}m` : ''}`
  return `${Math.floor(h / 24)}d ${h % 24}h`
}

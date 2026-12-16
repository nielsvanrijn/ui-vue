export type MachineStateKind = 'normal' | 'waiting' | 'error' | 'final'

export interface MachineTool {
  name: string
  /** Iconify name */
  logo?: string
  /** Color of a one-color logo */
  color?: string
}

export interface MachineState {
  id: string
  label: string
  kind?: MachineStateKind
  description?: string
  /** Color of the state's icon */
  color?: string
  tools?: MachineTool[]
  /** Ms spent in the state so far */
  time?: number
  /** How often the run entered it */
  visits?: number
  /** Pin the state to a column and row */
  col?: number
  row?: number
}

export interface MachineTransition {
  id?: string
  from: string
  to: string
  label: string
  count?: number
  detail?: string
}

export interface MachineAgent {
  id?: string
  name: string
  model?: string
  /** Iconify name of the model maker's logo */
  logo?: string
  logoClass?: string
}

export type MachineSelection = { state: MachineState } | { transition: MachineTransition } | null

// 12_000 → "12s", 125_000 → "2m 05s"
export function defaultFormatTime(ms: number) {
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
}

// 1284 → "1,284×", 12_400 → "12K×"
export function formatCount(n: number) {
  if (n >= 10_000) return `${new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n)}×`
  return `${n.toLocaleString('en')}×`
}

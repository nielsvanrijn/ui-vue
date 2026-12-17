export type ReasonEffort = 'low' | 'medium' | 'high' | 'max'

export interface ReasonStep {
  id: string
  /** Picks its color and icon – a key of `kinds` */
  kind: string
  /** What it did – past tense; the running one in the present */
  label?: string
  /** Id of the model that did it */
  model?: string
  /** How long it took; leave it out on a running step and it counts on its own */
  ms?: number
  running?: boolean
}

export interface ReasonModel {
  id: string
  name: string
  /** Iconify name of its logo; without it the first letter shows */
  logo?: string
  /** Extra class on the logo, e.g. `dark:invert` */
  logoClass?: string
  effort?: ReasonEffort
  /** What it did in this answer – "Researching" */
  role?: string
  provider?: string
  tokens?: { input?: number, output?: number }
  /** In dollars */
  cost?: number
  /** Why it was picked */
  note?: string
}

export interface ReasonSource {
  id?: string
  name: string
  /** Iconify name of its logo; without it the first letter shows */
  logo?: string
  logoClass?: string
  detail?: string
  href?: string
}

export interface ReasonKind {
  label: string
  /** Any CSS color */
  color: string
  /** Iconify name */
  icon?: string
}

export interface ReasonAgent {
  /** Picks its pixel mark */
  id: string
  /** Tints the mark; blue by default */
  color?: string
}

export const DEFAULT_KINDS: Record<string, ReasonKind> = {
  search: { label: 'Search', color: '#f04438', icon: 'i-hugeicons-search-01' },
  analyze: { label: 'Analyze', color: '#e8b000', icon: 'i-lucide-chart-column' },
  code: { label: 'Code', color: '#5fc88a', icon: 'i-lucide-code-xml' },
  test: { label: 'Test', color: '#0190fe', icon: 'i-lucide-flask-conical' },
  read: { label: 'Read', color: '#8b5cf6', icon: 'i-lucide-book-open' },
  write: { label: 'Write', color: '#ec4899', icon: 'i-lucide-pen-line' },
  plan: { label: 'Plan', color: '#14b8a6', icon: 'i-lucide-list-checks' },
}

export const EFFORT_LEVEL: Record<ReasonEffort, number> = { low: 1, medium: 2, high: 3, max: 4 }

/** 6.2s, 11s, 2m 05s, 2h 00m */
export function formatMs(ms: number) {
  const v = Number.isFinite(ms) && ms > 0 ? ms : 0
  if (v < 10000) return `${(v / 1000).toFixed(1)}s`
  const s = Math.round(v / 1000)
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
  return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`
}

/** 950, 20.5k, 1.9M */
export function formatCount(n: number) {
  if (n < 1000) return n.toLocaleString('en-US')
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 100_000 ? 1 : 0).replace(/\.0$/, '')}k`
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
}

export function formatCost(dollars: number) {
  return dollars < 0.01 && dollars > 0 ? '<$0.01' : `$${dollars.toFixed(2)}`
}

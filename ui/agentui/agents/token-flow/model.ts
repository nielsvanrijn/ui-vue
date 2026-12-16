export type SourceKind = 'system' | 'user' | 'agent' | 'tool' | 'file' | 'memory'
export type OutcomeTone = 'delivered' | 'retried' | 'wasted'
export type TokenUnit = 'tokens' | 'cost'

export interface TokenApp {
  name: string
  /** A Simple Icons path (24×24) */
  path?: string
  /** Iconify name, used when there's no path */
  icon?: string
  color?: string
  /** Tile background */
  tile?: string
}

export interface TokenSource {
  id: string
  label: string
  kind?: SourceKind
  color?: string
  /** A photo, e.g. for "You" */
  avatar?: string
  apps?: TokenApp[]
  /** How many apps in all – the rest shows as +N */
  total?: number
  /** Extension printed on the page, e.g. "pdf" */
  file?: string
}

export interface TokenModel {
  id: string
  label: string
  /** Iconify name of the logo, on a white tile */
  logo?: string
  /** Tint for a one-colour logo */
  logoColor?: string
  /** Blended $ per million tokens */
  price?: number
  color?: string
}

export interface TokenOutcome {
  id: string
  label: string
  tone?: OutcomeTone
  color?: string
}

export interface TokenLink {
  from: string
  to: string
  tokens: number
  cost?: number
}

export function fmtTokens(n: number) {
  const v = Math.max(0, n)
  if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`
  if (v >= 1e5) return `${Math.round(v / 1e3)}K`
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`
  return String(Math.round(v))
}

/** The head's big number – whole thousands */
export function fmtTokensShort(n: number) {
  const v = Math.max(0, n)
  if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`
  if (v >= 1e3) return `${Math.round(v / 1e3)}K`
  return String(Math.round(v))
}

export function fmtCost(n: number, zero = '$0.00') {
  if (n <= 0) return zero
  if (n < 0.01) return `$${n.toFixed(3)}`
  return `$${n.toFixed(2)}`
}

export function fmtShare(part: number, all: number) {
  if (!all || part <= 0) return '0%'
  const p = (part / all) * 100
  return p < 1 ? '<1%' : `${Math.round(p)}%`
}

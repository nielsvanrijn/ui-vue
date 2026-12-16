export type FallbackStatus = 'waiting' | 'trying' | 'failed' | 'answered' | 'skipped'

export interface FallbackDetail {
  label: string
  value: string
}

export interface FallbackAttempt {
  id: string
  model: string
  provider?: string
  /** Iconify name of the provider's logo, shown in the hover card */
  providerLogo?: string
  providerLogoColor?: string
  region?: string
  /** Iconify name of the model's logo */
  logo?: string
  logoColor?: string
  status: FallbackStatus
  /** ms, on the same clock as `now` */
  startedAt?: number
  /** ms – while it's trying, the timer runs from startedAt instead */
  duration?: number
  /** ms the router waits before it moves on */
  timeout?: number
  /** USD */
  cost?: number
  /** Why it failed – "Rate limited · 429" */
  reason?: string
  /** Short note after the state once it answered – "412 tokens" */
  note?: string
  details?: FallbackDetail[]
}

export interface ChainEnd {
  name: string
  /** Iconify name */
  logo?: string
  logoColor?: string
  text?: string
  details?: FallbackDetail[]
}

export function formatDuration(ms: number) {
  if (ms < 1000) return `${Math.max(0, Math.round(ms / 10) * 10)}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

export function formatCost(usd: number) {
  if (usd <= 0) return '$0'
  if (usd < 0.0001) return '<$0.0001'
  if (usd >= 1) return `$${usd.toFixed(2)}`
  return `$${usd.toFixed(4)}`
}

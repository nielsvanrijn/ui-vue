export type SpanKind = 'agent' | 'subagent' | 'llm' | 'tool'
export type SpanStatus = 'running' | 'done' | 'failed'

export interface TraceSpan {
  id: string
  name: string
  kind: SpanKind
  status: SpanStatus
  /** ms from the start of the run */
  start: number
  /** ms from the start of the run – leave out while it runs */
  end?: number
  /** A few muted words after the name, e.g. the model or the query */
  detail?: string
  /** Iconify name of a small mark – defaults to a swatch in the kind's color */
  icon?: string
  model?: string
  /** The span's own tokens and cost – agents add up their children */
  tokensIn?: number
  tokensOut?: number
  cost?: number
  input?: string
  output?: string
  error?: string
  children?: TraceSpan[]
}

export const KIND_LABEL: Record<SpanKind, string> = { agent: 'Agent', subagent: 'Sub-agent', llm: 'LLM call', tool: 'Tool call' }
export const STATUS_LABEL: Record<SpanStatus, string> = { running: 'Running', done: 'Done', failed: 'Failed' }

export function formatDuration(ms: number) {
  if (ms < 1000) return `${Math.max(0, Math.round(ms))}ms`
  if (ms < 9950) return `${(ms / 1000).toFixed(1)}s`
  const total = Math.round(ms / 1000)
  if (total < 60) return `${total}s`
  return `${Math.floor(total / 60)}m ${String(total % 60).padStart(2, '0')}s`
}

export function formatTick(ms: number) {
  if (ms < 60_000) return `${Math.round(ms / 1000)}s`
  const m = Math.floor(ms / 60_000)
  const s = Math.round((ms % 60_000) / 1000)
  return s ? `${m}m ${s}s` : `${m}m`
}

export function formatDollars(amount: number) {
  if (amount > 0 && amount < 0.01) return `$${amount.toFixed(3)}`
  return `$${amount.toFixed(2)}`
}

export function formatTokens(n: number) {
  if (n < 1000) return String(Math.round(n))
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)}k`
  return `${(n / 1_000_000).toFixed(1)}M`
}

const RANGES = [10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 450, 600, 900, 1200, 1800, 2400, 3600].map(s => s * 1000)
const STEPS = [1, 2, 3, 5, 10, 15, 20, 30, 60, 90, 120, 300, 600, 900, 1800, 3600].map(s => s * 1000)

/** The axis keeps some room ahead of the run and grows in round steps */
export function niceRange(last: number, min: number) {
  const want = Math.max(min, last * 1.2)
  return RANGES.find(r => r >= want) ?? Math.ceil(want / 1_800_000) * 1_800_000
}

export function tickStep(range: number) {
  return STEPS.find(s => s >= range / 5) ?? Math.ceil(range / 5 / 3_600_000) * 3_600_000
}

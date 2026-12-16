export type CostKind = 'agent' | 'llm' | 'tool'
export type CostStatus = 'running' | 'done' | 'failed'
export type CostMode = 'cost' | 'tokens'

export interface CostStep {
  id: string
  name: string
  kind: CostKind
  status: CostStatus
  model?: string
  /** Muted after the name, e.g. a tool's query */
  detail?: string
  /** Iconify name for the 20px tile – the kind's icon when left out */
  icon?: string
  iconClass?: string
  /** The step's own – sub-agents add up their children */
  tokensIn?: number
  tokensOut?: number
  /** The step's own; negative is a credit */
  cost?: number
  /** In ms */
  duration?: number
  input?: string
  output?: string
  error?: string
  children?: CostStep[]
}

export interface CostRow {
  step: CostStep
  depth: number
  parent: string | null
  /** Ids of every ancestor, outermost first */
  path: string[]
  /** The step and everything under it */
  cost: number | null
  tokensIn: number | null
  tokensOut: number | null
  duration: number | null
  /** Where its bar starts on the waterfall, per measure */
  at: { cost: number, tokens: number }
  descendants: number
}

/** NaN, Infinity and missing numbers count as zero; null keeps "nothing to show" apart */
export function num(v: number | undefined) {
  return v != null && Number.isFinite(v) ? v : null
}

export function flatten(steps: CostStep[]) {
  const rows: CostRow[] = []
  const cum = { cost: 0, tokens: 0 }
  const walk = (list: CostStep[], depth: number, path: string[]) => {
    for (const step of list) {
      const at = { ...cum }
      const row: CostRow = { step, depth, parent: path.at(-1) ?? null, path, cost: null, tokensIn: null, tokensOut: null, duration: null, at, descendants: 0 }
      rows.push(row)
      const own = { cost: num(step.cost), tin: num(step.tokensIn), tout: num(step.tokensOut) }
      cum.cost += own.cost ?? 0
      cum.tokens += (own.tin ?? 0) + (own.tout ?? 0)
      const first = rows.length
      if (step.children?.length) walk(step.children, depth + 1, [...path, step.id])
      const kids = rows.slice(first).filter(r => r.parent === step.id)
      const add = (a: number | null, b: number | null) => (a == null && b == null ? null : (a ?? 0) + (b ?? 0))
      row.cost = kids.reduce((s, k) => add(s, k.cost), own.cost)
      row.tokensIn = kids.reduce((s, k) => add(s, k.tokensIn), own.tin)
      row.tokensOut = kids.reduce((s, k) => add(s, k.tokensOut), own.tout)
      row.duration = num(step.duration) ?? kids.reduce<number | null>((s, k) => add(s, k.duration), null)
      row.descendants = rows.length - first
    }
  }
  walk(steps, 0, [])
  return rows
}

/** A round axis end at least 10% past the total: 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8 × 10ⁿ */
export function niceMax(total: number) {
  const v = Math.max(total * 1.1, 1e-9)
  const p = 10 ** Math.floor(Math.log10(v))
  const m = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(k => k * p >= v - 1e-12) ?? 10
  return m * p
}
export function niceStep(max: number) {
  const raw = max / 2.5
  const p = 10 ** Math.floor(Math.log10(raw))
  const best = [1, 2, 5, 10].reduce((a, b) => (Math.abs(Math.log(b * p / raw)) < Math.abs(Math.log(a * p / raw)) ? b : a))
  return best * p
}

export function formatDollars(v: number) {
  if (v === 0) return '$0'
  const a = Math.abs(v)
  const s = a < 0.005 ? a.toFixed(3) : a.toFixed(2)
  return `${v < 0 ? '−' : ''}$${s}`
}
export function formatTokens(n: number) {
  if (Math.abs(n) < 1000) return String(Math.round(n))
  const k = n / 1000
  return Math.abs(k) >= 100 ? `${Math.round(k)}k` : `${k.toFixed(1)}k`
}
export function formatMs(ms: number) {
  if (ms < 1000) return `${Math.round(ms)}ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}m ${s % 60}s`
}

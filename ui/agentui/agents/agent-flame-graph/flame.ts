export type FlameKind = 'agent' | 'llm' | 'tool'
export type FlameMetric = 'time' | 'tokens' | 'cost'

export interface FlameNode {
  id: string
  name: string
  kind: FlameKind
  /** ms from the start of the run */
  start: number
  /** Leave out while it runs; with status "running" an end is how far it reaches for now */
  end?: number
  status?: 'running' | 'done' | 'failed'
  /** The block's own – an agent's children are added on top */
  tokens?: number
  cost?: number
  model?: string
  /** Tool or service name, e.g. "GitHub" */
  tool?: string
  detail?: string
  error?: string
  /** Iconify name – the model maker's or the tool's logo */
  icon?: string
  /** Any CSS color for the block's tint, instead of the kind's */
  color?: string
  /** An agent's 3×3 mark as nine 0/1 cells, row by row – derived from its id when left out */
  mark?: string
  children?: FlameNode[]
}

export interface FlameBlock {
  node: FlameNode
  depth: number
  /** 0–1 across the graph */
  x0: number
  x1: number
  parent: string | null
  end: number
  total: { time: number, tokens: number, cost: number }
  self: number
}

const num = (v: number | undefined) => (Number.isFinite(v) && (v ?? 0) > 0 ? v! : 0)

export function endOf(n: FlameNode, clock: number | null): number {
  const kids = (n.children ?? []).map(c => endOf(c, clock))
  const own = n.end ?? clock ?? Math.max(n.start, ...kids)
  return Math.max(own, n.start, ...kids)
}

export function sum(n: FlameNode, key: 'tokens' | 'cost'): number {
  return num(n[key]) + (n.children ?? []).reduce((t, c) => t + sum(c, key), 0)
}

export function isRunning(n: FlameNode): boolean {
  return n.status === 'running' || (n.children ?? []).some(isRunning)
}

export function find(n: FlameNode, id: string | null | undefined, path: FlameNode[] = []): FlameNode[] | null {
  if (!id) return null
  const here = [...path, n]
  if (n.id === id) return here
  for (const c of n.children ?? []) {
    const hit = find(c, id, here)
    if (hit) return hit
  }
  return null
}

/** Time spent in the block itself – its span minus the union of its children's */
function selfTime(n: FlameNode, end: number, clock: number | null) {
  const spans = (n.children ?? []).map(c => [Math.max(c.start, n.start), Math.min(endOf(c, clock), end)] as const).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0])
  let covered = 0
  let cur: [number, number] | null = null
  for (const [a, b] of spans) {
    if (!cur || a > cur[1]) {
      if (cur) covered += cur[1] - cur[0]
      cur = [a, b]
    }
    else cur[1] = Math.max(cur[1], b)
  }
  if (cur) covered += cur[1] - cur[0]
  return Math.max(0, end - n.start - covered)
}

export function layout(zoom: FlameNode, metric: FlameMetric, clock: number | null, domainEnd: number): FlameBlock[] {
  const out: FlameBlock[] = []
  const d0 = zoom.start
  const span = Math.max(1, domainEnd - d0)
  const visit = (n: FlameNode, depth: number, parent: string | null, x0: number, x1: number) => {
    const end = endOf(n, clock)
    out.push({
      node: n,
      depth,
      x0,
      x1,
      parent,
      end,
      total: { time: end - n.start, tokens: sum(n, 'tokens'), cost: sum(n, 'cost') },
      self: selfTime(n, end, clock),
    })
    const kids = [...(n.children ?? [])].sort((a, b) => a.start - b.start)
    if (metric === 'time') {
      for (const c of kids) {
        const a = Math.max(0, (c.start - d0) / span)
        const b = Math.min(1, (endOf(c, clock) - d0) / span)
        if (b > a) visit(c, depth + 1, n.id, a, Math.max(b, a + 0.0005))
      }
      return
    }
    // Tokens or cost: every child as wide as its share of the parent, side by side
    const total = sum(n, metric)
    if (!total) return
    let at = x0
    for (const c of kids) {
      const w = ((x1 - x0) * sum(c, metric)) / total
      if (w > 0) visit(c, depth + 1, n.id, at, at + w)
      at += w
    }
  }
  if (metric === 'time') visit(zoom, 0, null, 0, Math.min(1, (endOf(zoom, clock) - d0) / span))
  else visit(zoom, 0, null, 0, sum(zoom, metric) > 0 ? 1 : 0)
  return out
}

/** Whether two blocks look and read the same, whatever happens below them */
export function sameBlock(a: FlameBlock, b: FlameBlock) {
  const keys = Object.keys(a.node) as (keyof FlameNode)[]
  return a.depth === b.depth && a.x0 === b.x0 && a.x1 === b.x1 && a.parent === b.parent && a.end === b.end && a.self === b.self
    && a.total.time === b.total.time && a.total.tokens === b.total.tokens && a.total.cost === b.total.cost
    && keys.length === Object.keys(b.node).length && keys.every(k => k === 'children' || a.node[k] === b.node[k])
}

export function fmtTime(ms: number) {
  if (ms < 1000) return `${Math.round(ms)}ms`
  const s = Math.round(ms / 100) / 10
  if (s < 10) return `${s.toFixed(1)}s`
  const r = Math.round(ms / 1000)
  if (r < 60) return `${r}s`
  const m = Math.floor(r / 60)
  if (m < 60) return `${m}m ${String(r % 60).padStart(2, '0')}s`
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
}

/** Axis labels: round values, no padding */
export function fmtTick(ms: number) {
  if (ms < 1000) return `${Math.round(ms)}ms`
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return s % 60 ? `${m}m ${s % 60}s` : `${m}m`
  return m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 60)}h`
}

/** The next round number at or above v (1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8 × 10ⁿ) */
export function niceCeil(v: number) {
  if (v <= 0) return 1
  const p = 10 ** Math.floor(Math.log10(v))
  const m = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(x => x * p >= v - 1e-9) ?? 10
  return m * p
}

export function fmtTokens(n: number) {
  if (n < 1000) return `${Math.round(n)}`
  if (n < 1_000_000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
}

export function dollars(n: number) {
  return n > 0 && n < 0.01 ? `$${n.toFixed(3)}` : `$${n.toFixed(2)}`
}

/** Up to seven round ticks across the span */
export function ticks(span: number, metric: FlameMetric) {
  const steps = metric === 'time'
    ? [100, 250, 500, 1000, 2000, 5000, 10_000, 15_000, 30_000, 60_000, 120_000, 300_000, 600_000, 1_800_000, 3_600_000]
    : [0.01, 0.02, 0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000, 100_000, 200_000, 500_000, 1_000_000]
  const step = steps.find(s => span / s <= 7) ?? steps[steps.length - 1]!
  const out: number[] = []
  for (let v = 0; v <= span + 1e-9; v += step) out.push(v)
  return out
}

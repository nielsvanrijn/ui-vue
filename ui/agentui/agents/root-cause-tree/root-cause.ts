export type CauseStatus = 'open' | 'checking' | 'ruled-out' | 'confirmed'
export type CauseGate = 'or' | 'and'
export type CauseAction = 'fix' | 'retry'

export interface CauseEvidence {
  /** Label of the proof, e.g. "Log", "Diff", "Tool call". */
  kind: string
  source?: string
  content: string
}

export interface Cause {
  id: string
  title: string
  /** Iconify name, or use the `icon` slot. */
  icon?: string
  files?: string[]
  gate?: CauseGate
  status?: CauseStatus
  verdict?: string
  evidence?: CauseEvidence
  /** When it was checked, in ms. */
  at?: number
  children?: Cause[]
}

export type Failure = Cause & { detail?: string }

/** How a cause stands once gates are applied. */
export type Standing = 'open' | 'checking' | 'ruled-out' | 'confirmed' | 'root'

export interface CauseNode {
  cause: Cause
  depth: number
  parent: CauseNode | null
  kids: CauseNode[]
  /** Order in a depth-first walk. */
  order: number
  standing: Standing
  /** On the way up from a root cause. */
  lit: boolean
  /** Steps from the nearest root cause below, for the draw delay. */
  reach: number
}

export function formatClock(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function basename(path: string) {
  return path.slice(path.lastIndexOf('/') + 1)
}

export function build(failure: Failure): CauseNode[] {
  const list: CauseNode[] = []
  const walk = (cause: Cause, depth: number, parent: CauseNode | null): CauseNode => {
    const node: CauseNode = { cause, depth, parent, kids: [], order: list.length, standing: 'open', lit: false, reach: Infinity }
    list.push(node)
    node.kids = (cause.children ?? []).map(c => walk(c, depth + 1, node))
    const status = cause.status ?? 'open'
    if (!node.kids.length) {
      node.standing = status === 'confirmed' ? 'root' : status
      if (node.standing === 'root') { node.lit = true; node.reach = 0 }
    }
    else {
      const sure = node.kids.filter(k => k.standing === 'confirmed' || k.standing === 'root').length
      const met = cause.gate === 'and' ? sure === node.kids.length : sure > 0
      // A parent only counts as confirmed once its gate is met.
      node.standing = status === 'confirmed' && !met ? 'checking' : status
      const lit = node.kids.filter(k => k.lit)
      node.lit = lit.length > 0
      if (node.lit) node.reach = Math.min(...lit.map(k => k.reach)) + 1
    }
    return node
  }
  walk(failure, 0, null)
  return list
}

export function gateMet(node: CauseNode) {
  const sure = node.kids.filter(k => k.standing === 'confirmed' || k.standing === 'root').length
  return node.cause.gate === 'and' ? sure === node.kids.length && sure > 0 : sure > 0
}

export function leafCount(node: CauseNode): number {
  return node.kids.length ? node.kids.reduce((n, k) => n + leafCount(k), 0) : 1
}

/** Connector from a child's top up to its parent's bottom, with rounded corners. */
export function connector(cx: number, top: number, px: number, bottom: number) {
  const bus = top - 16.75
  const dx = px - cx
  if (Math.abs(dx) < 0.5) return `M${cx} ${top}V${bottom}`
  const r = Math.min(8, Math.abs(dx) / 2, (top - bottom) / 4)
  const s = Math.sign(dx)
  return `M${cx} ${top}V${bus + r}Q${cx} ${bus} ${cx + s * r} ${bus}H${px - s * r}Q${px} ${bus} ${px} ${bus - r}V${bottom}`
}

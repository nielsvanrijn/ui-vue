export type CrewStatus = 'active' | 'idle' | 'paused' | 'waiting' | 'done' | 'failed'
export type CrewSteerAction = 'message' | 'pause' | 'stop' | 'resume' | 'approve' | 'decline' | 'retry'

export interface CrewTool {
  name: string
  /** Iconify name */
  icon?: string
  /** Icon color, e.g. a brand color; the text color when left out */
  color?: string
}

export interface CrewAgent {
  id: string
  name: string
  status: CrewStatus
  /** One line – what it's doing, or resting, what it did last */
  activity?: string
  /** How full its context window is, 0–1 */
  context?: number
  /** Its context window in tokens */
  contextLimit?: number
  model?: string
  /** Iconify name of the model maker's logo, in the details */
  modelIcon?: string
  tools?: CrewTool[]
  /** The last thing it was handed */
  last?: { from: string, text: string }
  /** What it was asked, in the details */
  task?: string
  /** Ms since epoch */
  started?: number
  ended?: number
  /** In dollars */
  cost?: number
  /** Iconify name shown instead of its pixel mark */
  icon?: string
  children?: CrewAgent[]
}

export interface CrewHandoff {
  id: string
  from: string
  to: string
  label?: string
}

export interface CrewProject {
  id: string
  name: string
  working?: number
  needsYou?: number
}

// The lead's color follows light and dark mode, set in AgentCrew's style block
export const LEAD_COLOR = 'var(--acr-lead)'
export const PALETTE = ['rgb(166 81 240 / 0.85)', 'rgb(20 179 240 / 0.85)', 'rgb(95 200 138 / 0.9)', 'rgb(245 158 11 / 0.85)', 'rgb(236 72 153 / 0.85)', 'rgb(20 184 166 / 0.85)']

export const STATUS = {
  active: { label: 'Working' },
  idle: { label: 'Idle' },
  paused: { label: 'Paused' },
  waiting: { label: 'Needs you' },
  done: { label: 'Done' },
  failed: { label: 'Failed' },
} as const

/** 2k, 119k, 1.3M */
export function tokens(n: number) {
  if (!Number.isFinite(n) || n <= 0) return '0'
  if (n < 1000) return String(Math.round(n))
  if (n < 1_000_000) return `${Math.round(n / 1000)}k`
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
}

/** 42s, 3m 05s, 2h 10m, 3d 0h – a start in the future reads 0s */
export function elapsed(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
  const h = Math.floor(s / 3600)
  if (h < 24) return `${h}h ${String(Math.floor(s / 60) % 60).padStart(2, '0')}m`
  return `${Math.floor(h / 24)}d ${h % 24}h`
}

export const clamp01 = (n: number | undefined) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n!)) : 0)

export type Node = {
  agent: CrewAgent
  depth: number
  parent: Node | null
  color: string
  index: number
}

/** The tree flattened depth-first, each node with its color: sub-agents take the palette in turn, helpers keep theirs */
export function flatten(root: CrewAgent) {
  const out: Node[] = []
  const walk = (agent: CrewAgent, depth: number, parent: Node | null, color: string) => {
    const node: Node = { agent, depth, parent, color, index: out.length }
    out.push(node)
    agent.children?.forEach((child, i) => walk(child, depth + 1, node, depth === 0 ? PALETTE[i % PALETTE.length]! : color))
  }
  walk(root, 0, null, LEAD_COLOR)
  return out
}

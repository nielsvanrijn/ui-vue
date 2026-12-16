export type FleetStatus = 'queued' | 'running' | 'waiting' | 'done' | 'failed' | 'stopped'
export type FleetResolveAction = 'approve' | 'reject' | 'retry' | 'dismiss'

export interface FleetStep {
  title: string
  status?: 'queued' | 'running' | 'waiting' | 'failed' | 'skipped' | 'done'
  /** Iconify name of the tool the step used */
  tool?: string
  /** How long it took, e.g. "42s" – shown on done steps */
  took?: string
}

export interface FleetAgent {
  id: string
  name: string
  task: string
  model?: string
  /** Iconify name for the agent's tile */
  avatar?: string
  /** Iconify names, shown as overlapping tiles before the task */
  tools?: string[]
  status: FleetStatus
  steps?: FleetStep[]
  /** The agent's own spend – sub-agents are added up by the component */
  cost?: number
  /** Epoch ms */
  started?: number
  ended?: number
  /** What a waiting sub-agent needs you to decide */
  ask?: string
  /** What went wrong for a failed sub-agent */
  error?: string
  children?: FleetAgent[]
}

export const STATUS_LABEL: Record<FleetStatus, string> = {
  queued: 'Queued',
  running: 'Running',
  waiting: 'Needs you',
  done: 'Done',
  failed: 'Failed',
  stopped: 'Stopped',
}

export function descendants(agent: FleetAgent): FleetAgent[] {
  return (agent.children ?? []).flatMap(c => [c, ...descendants(c)])
}

export function branchCost(agent: FleetAgent): number {
  const own = Number.isFinite(agent.cost) && (agent.cost ?? 0) > 0 ? agent.cost! : 0
  return own + (agent.children ?? []).reduce((t, c) => t + branchCost(c), 0)
}

export function dollars(amount: number) {
  return `$${amount.toFixed(2)}`
}

/** 5m 00s, 42m 00s, 1h 04m */
export function elapsed(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
}

/** The phrase under a main agent – the most urgent thing first */
export function phrase(agent: FleetAgent) {
  const subs = descendants(agent)
  if (!subs.length) return { text: STATUS_LABEL[agent.status], through: agent.status === 'done' ? 1 : 0 }
  const count = (s: FleetStatus) => subs.filter(c => c.status === s).length
  const through = subs.filter(c => c.status === 'done' || c.status === 'failed' || c.status === 'stopped').length / subs.length
  if (count('waiting')) return { text: `${count('waiting')} needs you`, through, tone: 'waiting' as const }
  if (count('failed')) return { text: `${count('failed')} failed`, through, tone: 'failed' as const }
  if (count('running')) return { text: `${count('running')}/${subs.length} running`, through }
  if (count('done') === subs.length) return { text: `All ${subs.length} done`, through }
  return { text: `${count('done')}/${subs.length} done`, through }
}

export type CoordinationStage = 'planned' | 'building' | 'review' | 'done'

export interface CoordinationStep {
  label: string
  /** An agent's id: whose mark stands before it */
  agent?: string
  /** Epoch ms */
  at?: number
}

export interface CoordinationTask {
  id: string
  title: string
  description?: string
  stage: CoordinationStage
  /** The agent's id picks the column; without it the task is unassigned */
  agent?: string
  /** Agents that had it before, the last one most recent: its mark stands beside a review's clock */
  by?: string[]
  /** Ids that have to be done first */
  waitsFor?: string[]
  /** What the agent is doing now, or its question when needsYou is set */
  note?: string
  /** Stops until you approve it or send it back */
  needsYou?: boolean
  /** Epoch ms; the clock ticks while it is built or reviewed */
  startedAt?: number
  /** Seconds it took, once done */
  elapsed?: number
  steps?: CoordinationStep[]
}

export interface CoordinationAgent {
  id: string
  name: string
  /** Any CSS colour */
  color?: string
}

export const STAGE_WORD: Record<CoordinationStage, string> = { planned: 'Planned', building: 'Building', review: 'Review', done: 'Done' }

export const DEFAULT_AGENTS: CoordinationAgent[] = [
  { id: 'builder', name: 'Builder', color: '#0190fe' },
  { id: 'designer', name: 'Designer', color: '#f28a2e' },
  { id: 'writer', name: 'Writer', color: '#ee3e9e' },
  { id: 'reviewer', name: 'Reviewer', color: '#a651f0' },
]
export const DEFAULT_LEAD: CoordinationAgent = { id: 'planner', name: 'Lead' }

/** The tasks that still hold this one up */
export function blockers(task: CoordinationTask, tasks: CoordinationTask[]) {
  if (task.stage !== 'planned' || !task.waitsFor?.length) return []
  return task.waitsFor.flatMap(id => tasks.find(t => t.id === id && t.stage !== 'done') ?? [])
}

/** "39s", "2m 05s", "1h 04m" */
export function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  const pad = (n: number) => String(n).padStart(2, '0')
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${pad(s % 60)}s`
  return `${Math.floor(s / 3600)}h ${pad(Math.floor((s % 3600) / 60))}m`
}

export function ago(ms: number) {
  const m = Math.floor(ms / 60000)
  if (m < 1) return 'now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  return h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`
}

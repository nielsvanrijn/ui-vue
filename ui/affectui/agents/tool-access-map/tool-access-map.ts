export type CallStatus = 'running' | 'done' | 'failed'
export type AgentStatus = 'queued' | 'running' | 'waiting' | 'done' | 'failed'

export interface ToolCall {
  id: string
  status: CallStatus
  input: unknown
  output?: unknown
  /** A short human sentence for a failed call */
  error?: string
  /** When it was made, ms from the start of the run */
  at?: number
  /** How long it took, ms */
  duration?: number
  /** A replayed call */
  replay?: boolean
}

export interface AccessTool {
  id: string
  name: string
  /** Iconify name – or use the `tool-icon` slot */
  icon?: string
  description?: string
}

export interface AgentTool {
  id: string
  /** Oldest first */
  calls?: ToolCall[]
}

export interface MapAgent {
  id: string
  name: string
  model?: string
  /** Iconify name – or use the `avatar` slot */
  avatar?: string
  status: AgentStatus
  task?: string
  /** Every tool it has access to */
  tools: AgentTool[]
}

export type ToolState = 'none' | 'idle' | 'used' | 'running' | 'failed'

export const STATE_WORDS: Record<ToolState, string> = {
  none: 'no access',
  idle: 'not used yet',
  used: 'used',
  running: 'running',
  failed: 'failed',
}

export const AGENT_STATUS: Record<AgentStatus, string> = {
  queued: 'Queued',
  running: 'Running',
  waiting: 'Needs you',
  done: 'Done',
  failed: 'Failed',
}

export function toolState(t: AgentTool | undefined): ToolState {
  if (!t) return 'none'
  const calls = t.calls ?? []
  if (!calls.length) return 'idle'
  if (calls.some(c => c.status === 'running')) return 'running'
  return calls.at(-1)!.status === 'failed' ? 'failed' : 'used'
}

export function formatDuration(ms: number) {
  if (ms < 1000) return `${Math.round(ms)}ms`
  if (ms < 60_000) return `${Number((ms / 1000).toFixed(ms < 10_000 ? 1 : 0))}s`
  const m = Math.floor(ms / 60_000)
  return `${m}m ${Math.round((ms % 60_000) / 1000)}s`
}

export function formatClock(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** One line for the list: the first field of the input */
export function summarize(input: unknown) {
  if (input == null) return '—'
  if (typeof input !== 'object') return String(input)
  const [k, v] = Object.entries(input as Record<string, unknown>)[0] ?? []
  return k == null ? '{}' : `${k}: ${JSON.stringify(v)}`
}

export function pretty(v: unknown) {
  if (typeof v === 'string') {
    try { return JSON.stringify(JSON.parse(v), null, 2) }
    catch { return v }
  }
  return JSON.stringify(v, null, 2)
}

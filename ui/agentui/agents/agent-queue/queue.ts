export type QueueJobKind = 'llm' | 'tool' | 'agent' | 'human'
export type QueueJobStatus = 'queued' | 'running' | 'done' | 'failed'

export interface QueueJob {
  id: string
  name: string
  kind: QueueJobKind
  status: QueueJobStatus
  /** On the same clock as `now` */
  enqueuedAt: number
  priority?: 'high' | 'normal' | 'low'
  startedAt?: number
  endedAt?: number
  /** Id of the worker that runs it */
  worker?: string
  /** 0–1 while it runs */
  progress?: number
  /** Expected run time in ms, used when progress is missing */
  estimate?: number
  attempt?: number
  maxAttempts?: number
  detail?: string
  /** Iconify name instead of the kind's icon, shown on a raised tile */
  icon?: string
  /** Extra class on that icon, e.g. a brand color */
  iconClass?: string
  error?: string
}

export interface QueueWorker {
  id: string
  name: string
  detail?: string
  /** Iconify name */
  icon?: string
  /** Extra class on the icon, e.g. a brand color */
  iconClass?: string
}

export interface QueueRateLimit {
  from: number
  until: number
  label?: string
}

export const KIND_ICON: Record<QueueJobKind, string> = {
  llm: 'i-hugeicons-sparkles',
  tool: 'i-lucide-wrench',
  agent: 'i-hugeicons-bot',
  human: 'i-lucide-user-round',
}

export const KIND_LABEL: Record<QueueJobKind, string> = {
  llm: 'LLM call',
  tool: 'Tool call',
  agent: 'Sub-agent',
  human: 'Human review',
}

// 120 → "0.1s", 13400 → "13s", 75000 → "1m 15s"
export function formatDuration(ms: number) {
  const v = Math.max(0, ms)
  if (v < 10_000) return `${(v / 1000).toFixed(1)}s`
  const s = Math.round(v / 1000)
  if (s < 60) return `${s}s`
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
}

/** The order jobs leave the queue in: high first, low last, then by arrival */
export function queueOrder(a: QueueJob, b: QueueJob) {
  const rank = { high: 0, normal: 1, low: 2 }
  return rank[a.priority ?? 'normal'] - rank[b.priority ?? 'normal'] || a.enqueuedAt - b.enqueuedAt
}

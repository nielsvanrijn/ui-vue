export type FanoutStatus = 'queued' | 'running' | 'retrying' | 'done' | 'failed'

export interface FanoutTask {
  id: string
  label: string
  status: FanoutStatus
  /** Who works on it – "Researcher 3" */
  worker?: string
  /** ms from the start of the job */
  start?: number
  /** ms from the start of the job */
  end?: number
  /** USD */
  cost?: number
  attempts?: number
  /** One line of what came back */
  result?: string
  error?: string
}

export const STATUS_LABEL: Record<FanoutStatus, string> = {
  queued: 'Queued',
  running: 'Running',
  retrying: 'Retrying',
  done: 'Done',
  failed: 'Failed',
}

export const dollars = (amount: number) => {
  if (amount === 0) return '$0'
  if (amount < 0.01) return `$${amount.toFixed(3)}`
  return `$${amount.toFixed(2)}`
}

export function formatSpan(ms: number) {
  if (ms < 1000) return `${Math.max(0, Math.round(ms))}ms`
  if (ms < 10_000) return `${(ms / 1000).toFixed(1)}s`
  if (ms < 60_000) return `${Math.round(ms / 1000)}s`
  const m = Math.floor(ms / 60_000)
  const s = Math.round((ms % 60_000) / 1000)
  return s ? `${m}m ${s}s` : `${m}m`
}

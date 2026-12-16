export type PhaseKind = 'trigger' | 'lookup' | 'agent' | 'approval' | 'action' | 'wait' | 'record'
export type PhaseStatus = 'done' | 'running' | 'waiting' | 'failed'
export type RunStatus = 'running' | 'needs-you' | 'failed' | 'done' | 'scheduled'

export interface WorkflowPhase {
  id: string
  kind: PhaseKind
  title: string
  start: number | Date
  /** Leave out while the phase is still going */
  end?: number | Date
  /** Derived when left out: done with an end, waiting for an open approval, running otherwise */
  status?: PhaseStatus
  note?: string
}

export interface WorkflowRun {
  id: string
  label: string
  subject?: string
  /** Drawn faded at its planned time */
  scheduled?: boolean
  /** When the run is planned to be finished – its track runs on to it past now */
  until?: number | Date
  phases: WorkflowPhase[]
}

export const KINDS: PhaseKind[] = ['trigger', 'lookup', 'agent', 'approval', 'action', 'wait', 'record']

export const KIND_LABELS: Record<PhaseKind, string> = {
  trigger: 'Trigger',
  lookup: 'Lookup',
  agent: 'Agent',
  approval: 'Approval',
  action: 'Action',
  wait: 'Wait',
  record: 'Record',
}

export const RUN_STATUS: Record<RunStatus, string> = {
  'running': 'Running',
  'needs-you': 'Needs you',
  'failed': 'Failed',
  'done': 'Done',
  'scheduled': 'Scheduled',
}

export const HOUR = 3_600_000
export const ms = (t: number | Date) => (typeof t === 'number' ? t : t.getTime())

export function phaseStatus(p: WorkflowPhase): PhaseStatus {
  if (p.status) return p.status
  if (p.end != null) return 'done'
  return p.kind === 'approval' ? 'waiting' : 'running'
}

export function runStatus(r: WorkflowRun): RunStatus {
  if (r.scheduled) return 'scheduled'
  const st = r.phases.map(phaseStatus)
  if (st.includes('waiting')) return 'needs-you'
  const last = st[st.length - 1]
  if (last === 'failed') return 'failed'
  if (last === 'running') return 'running'
  return 'done'
}

export function duration(d: number) {
  const sec = Math.max(0, Math.round(d / 1000))
  if (sec < 3600) return sec % 60 ? `${Math.floor(sec / 60)}m ${sec % 60}s` : `${sec / 60}m`
  const m = Math.round(sec / 60)
  const h = Math.floor(m / 60)
  if (h < 24) return m % 60 ? `${h}h ${m % 60}m` : `${h}h`
  const days = Math.floor(h / 24)
  return h % 24 ? `${days}d ${h % 24}h` : `${days}d`
}

export function hhmm(t: number) {
  const d = new Date(t)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const dayLabel = (t: number) => `${DAYS[new Date(t).getDay()]} ${new Date(t).getDate()}`
export const dateLabel = (t: number) => `${MONTHS[new Date(t).getMonth()]} ${new Date(t).getDate()}`

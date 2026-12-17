export type TaskStatus = 'waiting' | 'failed' | 'running' | 'done' | 'stopped'
export type TaskColumn = 'needs' | 'running' | 'done'

export interface BoardTask {
  id: string
  title: string
  description?: string
  /** An agent's id */
  agent: string
  status: TaskStatus
  /** When it started, epoch ms – the clock ticks while it runs or waits */
  startedAt?: number
  /** How long it took, in seconds – shown once it is done */
  elapsed?: number
  /** Sources it read */
  sources?: number
  /** Tool calls it made */
  tools?: number
  /** What it did; `time` is epoch ms */
  steps?: { label: string, time?: number }[]
}

export interface BoardTaskAgent {
  id: string
  name: string
  /** Any CSS colour for its pixel mark */
  color?: string
}

export const COLUMNS: { id: TaskColumn, label: string }[] = [
  { id: 'needs', label: 'Needs you' },
  { id: 'running', label: 'Running' },
  { id: 'done', label: 'Done' },
]

export function columnOf(status: TaskStatus): TaskColumn {
  if (status === 'waiting' || status === 'failed') return 'needs'
  if (status === 'running') return 'running'
  return 'done'
}

export const STATUS_WORD: Record<TaskStatus, string> = {
  waiting: 'Waiting for you',
  failed: 'Failed',
  running: 'Running',
  done: 'Done',
  stopped: 'Stopped',
}

export const SAMPLE_AGENTS: BoardTaskAgent[] = [
  { id: 'builder', name: 'Builder', color: '#0190fe' },
  { id: 'ops', name: 'Ops', color: '#13b3a0' },
  { id: 'reviewer', name: 'Reviewer', color: '#a651f0' },
  { id: 'scribe', name: 'Scribe', color: '#c454d8' },
  { id: 'auditor', name: 'Auditor', color: '#22b5a6' },
  { id: 'analyst', name: 'Analyst', color: '#ee3e9e' },
  { id: 'writer', name: 'Writer', color: '#f0508f' },
]

/** The sample, timed against now */
export function sampleTasks(now: number): BoardTask[] {
  const s = (n: number) => now - n * 1000
  return [
    {
      id: 'migrate', title: 'Migrate users table', agent: 'builder', status: 'waiting', startedAt: s(375), sources: 9, tools: 14,
      description: 'Split users into accounts and profiles on Postgres 17. The dry run on staging passed.',
      steps: [
        { label: 'Read the schema and 14 migrations', time: s(360) },
        { label: 'Wrote migration 0042_split_users', time: s(240) },
        { label: 'Dry run on staging – no errors', time: s(120) },
        { label: 'Wants to run it on production', time: s(60) },
      ],
    },
    {
      id: 'crm', title: 'Clean up CRM contacts', agent: 'ops', status: 'failed', sources: 2, tools: 6, elapsed: 142,
      description: 'Matched 1,312 likely duplicates, then the merge hit the API rate limit.',
      steps: [
        { label: 'Pulled 18,204 contacts from the CRM', time: s(900) },
        { label: 'Matched 1,312 likely duplicates', time: s(820) },
        { label: 'Merge stopped – API rate limit (429)', time: s(760) },
      ],
    },
    {
      id: 'review', title: 'Review PR #482', agent: 'reviewer', status: 'running', startedAt: s(223), sources: 12, tools: 21,
      description: 'Billing webhooks: reading the diff and the test run, writing comments.',
      steps: [
        { label: 'Read the diff – 4 files, +128 −12', time: s(200) },
        { label: 'Read the test run – 212 passed', time: s(130) },
        { label: 'Writing comments', time: s(40) },
      ],
    },
    {
      id: 'notes', title: 'Release notes v2.4', agent: 'scribe', status: 'running', startedAt: s(81), sources: 23, tools: 5,
      description: 'Grouping 23 merged pull requests into features and fixes.',
      steps: [{ label: 'Read 23 merged pull requests', time: s(60) }, { label: 'Grouping them', time: s(20) }],
    },
    {
      id: 'audit', title: 'Dependency audit', agent: 'auditor', status: 'running', startedAt: s(45), sources: 3, tools: 4,
      description: 'Checking 214 packages for known vulnerabilities and outdated majors.',
      steps: [{ label: 'Read the lockfile – 214 packages', time: s(30) }],
    },
    {
      id: 'digest', title: 'Weekly metrics digest', agent: 'analyst', status: 'done', elapsed: 252, sources: 3, tools: 8,
      description: 'Pulled numbers from three dashboards and posted the summary to #metrics.',
      steps: [
        { label: 'Pulled numbers from 3 dashboards', time: s(3000) },
        { label: 'Wrote the summary', time: s(2880) },
        { label: 'Posted it to #metrics', time: s(2820) },
      ],
    },
    {
      id: 'emails', title: 'Onboarding emails', agent: 'writer', status: 'done', elapsed: 423, sources: 5, tools: 11,
      description: 'Rewrote the three welcome emails in the brand voice and scheduled them.',
      steps: [
        { label: 'Read the brand voice guide', time: s(5400) },
        { label: 'Rewrote 3 welcome emails', time: s(5100) },
        { label: 'Scheduled them in the email tool', time: s(4980) },
      ],
    },
  ]
}

/** "6m 15s", "45s" */
export function duration(sec: number) {
  const t = Math.max(0, Math.floor(sec))
  const m = Math.floor(t / 60)
  return m ? `${m}m ${String(t % 60).padStart(2, '0')}s` : `${t}s`
}

/** "6m ago" */
export function agoShort(ms: number) {
  const m = Math.floor(ms / 60_000)
  if (m < 1) return 'now'
  if (m < 60) return `${m}m ago`
  return `${Math.floor(m / 60)}h ago`
}

import type { ShellArtifact } from '../app-shell/shell'
import type { InboxWireframe } from '../inbox/inbox'
import { SAMPLE_ARTIFACTS } from '../inbox/inbox'

export type ToolStatus = 'running' | 'done' | 'failed' | 'stopped'

export interface ThreadTool {
  id: string
  label: string
  /** Iconify name */
  icon?: string
  status: ToolStatus
  /** ms timestamp; a running tool counts up from it */
  startedAt?: number
  /** How long it took */
  ms?: number
  error?: string
}

export interface ThreadTaskRef {
  id: string
  title: string
  /** Where it is in words, e.g. "Picking a queue" */
  status: string
  steps?: { done: number, total: number }
  done?: boolean
}

export interface ThreadAsk {
  /** Id of the decision in `decisions` */
  id: string
  question: string
  task: string
  kind?: ThreadDecisionKind
}

export type ThreadPart =
  | { kind: 'text', text: string }
  | { kind: 'tools', id: string, tools: ThreadTool[] }
  | { kind: 'task', task: ThreadTaskRef }
  | { kind: 'decision', ask: ThreadAsk }
  | { kind: 'artifacts', names: string[] }
  | { kind: 'error', text: string, retry?: boolean }

export interface ThreadAttachment {
  id: string
  name: string
  /** Bytes */
  size?: number
  /** A voice note: its length in seconds */
  duration?: number
  file?: File
}

export type ThreadUserStatus = 'sent' | 'queued' | 'sending' | 'failed'

export interface ThreadUserMessage {
  id: string
  role: 'user'
  text: string
  at: number
  attachments?: ThreadAttachment[]
  status?: ThreadUserStatus
  /** Set when the message answers a decision: the line above it */
  answered?: string
}

export interface ThreadAgentMessage {
  id: string
  role: 'agent'
  at: number
  parts: ThreadPart[]
  streaming?: boolean
  stopped?: boolean
}

export type ThreadMessage = ThreadUserMessage | ThreadAgentMessage

export type ThreadDecisionKind = 'decision' | 'pick' | 'approval'

export interface ThreadOption {
  id: string
  title: string
  summary?: string
  recommended?: boolean
  wireframe?: InboxWireframe
}

export interface ThreadDecision {
  id: string
  kind?: ThreadDecisionKind
  question: string
  /** Name of the task */
  task: string
  taskId?: string
  options?: ThreadOption[]
  facts?: { label: string, value: string }[]
}

export type ThreadAnswer = { option?: string, text?: string } | 'approve' | 'decline'

export interface ThreadTaskDetail {
  goal?: string
  project?: string
  started?: string
  steps?: { label: string, done?: boolean }[]
  /** What happened so far, oldest first */
  history?: string[]
  artifacts?: string[]
  /** What you decided before, as short lines */
  decided?: string[]
}

export type ThreadConnection = 'online' | 'offline' | 'reconnecting'

export type ThreadSimulate = 'live' | 'decision' | 'scrolled' | 'offline' | 'uploading' | 'dictating' | 'away' | 'error'

export interface ThreadLabels {
  title: string
  orchestrator: string
  you: string
  placeholder: string
  offline: string
  reconnecting: string
  retryIn: (s: number) => string
  retryNow: string
  backOnline: string
  waiting: string
  away: string
  markRead: string
  newSince: (time: string) => string
  jump: string
  needsYou: string
  needYou: string
  running: string
  decide: string
  open: string
  retry: string
  later: string
  show: string
  stop: string
  stopped: string
  asked: string
  answered: string
  answeredBelow: string
  waitingAsk: string
  somethingElse: string
  recommended: string
  approve: string
  decline: string
  couldntSend: string
  uploadFailed: string
  voiceNote: string
  voiceSaved: string
  openTasks: string
  openInbox: string
  showInTasks: string
  decisionsWaiting: (n: number) => string
  awayCount: (done: number, needs: number) => string
  ranTools: (n: number, time: string) => string
  runningTools: (n: number) => string
  failedTools: (n: number, failed: number) => string
  stoppedTools: (n: number) => string
  emptyTitle: string
  emptyText: string
  emptyAction: string
  noTask: string
  noTaskText: string
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export const DEFAULT_LABELS: ThreadLabels = {
  title: 'Today',
  orchestrator: 'Orchestrator',
  you: 'You',
  placeholder: 'Ask for anything…',
  offline: 'Connection lost – reconnecting…',
  reconnecting: 'Reconnecting…',
  retryIn: s => `Retrying in ${s}s`,
  retryNow: 'Retry now',
  backOnline: 'Back online',
  waiting: 'Waiting to send',
  away: 'While you were away',
  markRead: 'Mark as read',
  newSince: t => `New since ${t}`,
  jump: 'Jump to latest',
  needsYou: 'Needs you',
  needYou: 'need you',
  running: 'running',
  decide: 'Decide',
  open: 'Open',
  retry: 'Retry',
  later: 'Later',
  show: 'Show',
  stop: 'Stop',
  stopped: 'Stopped',
  asked: 'Asked:',
  answered: 'Answered:',
  answeredBelow: 'answered below',
  waitingAsk: 'waiting',
  somethingElse: 'Something else…',
  recommended: 'Recommended',
  approve: 'Approve',
  decline: 'Decline',
  couldntSend: 'Couldn\'t send',
  uploadFailed: 'Upload failed',
  voiceNote: 'Voice note',
  voiceSaved: 'Saved – will transcribe when you\'re back online',
  openTasks: 'Open Tasks',
  openInbox: 'Open Inbox',
  showInTasks: 'Show in Tasks',
  decisionsWaiting: n => `${plural(n, 'decision')} waiting`,
  awayCount: (d, n) => `${d} done · ${n} need you`,
  ranTools: (n, t) => `Ran ${plural(n, 'tool')} · ${t}`,
  runningTools: n => (n === 1 ? 'Running 1 tool' : `Running ${n} tools in parallel`),
  failedTools: (n, f) => `Ran ${plural(n, 'tool')} · ${f} failed`,
  stoppedTools: n => `Stopped ${plural(n, 'tool')}`,
  emptyTitle: 'No chats yet',
  emptyText: 'Your conversation with the orchestrator shows up here – what you ask, what it does and what it needs from you.',
  emptyAction: 'Start a chat',
  noTask: 'No task open',
  noTaskText: 'Open a task from the thread to see its steps and artifacts here.',
}

/** "4.2s" */
export function secs(ms: number) {
  return `${(ms / 1000).toFixed(1)}s`
}

/** "7:21 PM", the same on server and client */
export function clock(at: number) {
  return new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

/** "48 MB" */
export function bytes(n: number) {
  if (n >= 1e6) return `${Math.round(n / 1e6)} MB`
  if (n >= 1e3) return `${Math.round(n / 1e3)} KB`
  return `${n} B`
}

/* ---------- Sample ---------- */

const MIN = 60_000

const tool = (id: string, label: string, icon: string, ms: number, status: ToolStatus = 'done'): ThreadTool => ({ id, label, icon, ms, status })

export const SAMPLE_DECISIONS: Record<string, ThreadDecision> = {
  queue: {
    id: 'queue',
    kind: 'decision',
    question: 'Which queue should the ingest service use?',
    task: 'Ingest pipeline',
    taskId: 'ingest',
    options: [
      { id: 'kafka', title: 'Kafka', summary: 'A durable log – a day of events to replay after a bad deploy', recommended: true },
      { id: 'sqs', title: 'SQS', summary: 'Managed, nothing to run – but no replay' },
      { id: 'postgres', title: 'Postgres queue', summary: 'The database you already have – won\'t keep up with the bursts' },
      { id: 'nats', title: 'NATS JetStream', summary: 'Light, with replay – a smaller community' },
    ],
  },
  empty: {
    id: 'empty',
    kind: 'pick',
    question: 'Which empty state for the dashboard?',
    task: 'Client dashboard',
    taskId: 'dashboard',
    options: [
      { id: 'illustration', title: 'Illustration', wireframe: 'illustration' },
      { id: 'checklist', title: 'Setup checklist', wireframe: 'checklist', recommended: true },
      { id: 'sample', title: 'Sample data', wireframe: 'chart' },
    ],
  },
  weekly: {
    id: 'weekly',
    kind: 'approval',
    question: 'Send the weekly update to Northwind?',
    task: 'Weekly update',
    taskId: 'weekly',
    facts: [
      { label: 'To', value: 'Dana Reyes, Northwind' },
      { label: 'Subject', value: 'Week 45: ingest is live, dashboard in review' },
    ],
  },
}

export const SAMPLE_TASKS: Record<string, ThreadTaskDetail> = {
  ingest: {
    goal: 'Take in Northwind\'s order events and keep a day of them to replay after a bad deploy.',
    project: 'Northwind',
    started: 'Mon, Nov 3',
    steps: [{ label: 'Draft the event schema', done: true }, { label: 'Load test at 20k a minute', done: true }, { label: 'Pick a queue' }, { label: 'Deploy to staging' }],
    history: ['Drafted the event schema', 'Load test passed at 20k events a minute', 'Compared Kafka, SQS and a Postgres queue'],
    artifacts: ['ingest-design.md', 'load-test-results.csv', 'deploy.yaml'],
  },
  dashboard: {
    goal: 'A usage dashboard Northwind\'s team opens every morning.',
    project: 'Northwind',
    started: 'Tue, Oct 28',
    steps: [{ label: 'Usage page', done: true }, { label: 'Empty states' }, { label: 'Alerts page' }],
    history: ['Shipped the usage page', 'Drew three empty states'],
    artifacts: ['dashboard-spec.md', 'usage-sample.csv'],
    decided: ['Bars for the usage chart'],
  },
  migration: {
    goal: 'Move every client from v1 to v2 of the API.',
    project: 'Platform',
    started: 'Mon, Oct 20',
    steps: [{ label: 'Ship v2', done: true }, { label: 'Move our own apps' }, { label: 'Write to the clients' }, { label: 'Turn v1 off' }],
    history: ['Shipped v2', 'Moved the admin app'],
    artifacts: ['migration-plan.md', 'v1-traffic.csv'],
  },
  auth: { goal: 'One sign-in for the web app and the API.', project: 'Platform', started: 'Wed, Oct 29', steps: [{ label: 'Refactor', done: true }, { label: 'Merge and deploy', done: true }], history: ['Merged', 'On staging, no new errors'], decided: ['Merge before the demo'] },
  usage: { goal: 'Show Northwind their usage by day.', project: 'Northwind', started: 'Fri, Oct 24', steps: [{ label: 'Design', done: true }, { label: 'Build', done: true }, { label: 'Ship', done: true }], artifacts: ['usage-sample.csv'] },
  docs: { goal: 'Publish the Evalkit docs.', project: 'Evalkit', started: 'Thu, Oct 30', steps: [{ label: 'Outline', done: true }, { label: 'Write four guides', done: true }, { label: 'Publish', done: true }], artifacts: ['launch-outline.md'] },
}

export const SAMPLE_THREAD_ARTIFACTS: Record<string, ShellArtifact> = {
  ...SAMPLE_ARTIFACTS,
  'deploy.yaml': {
    updated: 'Just now',
    code: 'service: ingest\nenv: staging\nqueue: kafka\nreplicas: 3\nretention: 24h\nsmoke_test: true',
  },
}

const ingestTask: ThreadTaskRef = { id: 'ingest', title: 'Ingest pipeline', status: 'Picking a queue', steps: { done: 2, total: 4 } }

/** The parts of the latest answer, the one the live story plays */
export function latestParts(): ThreadPart[] {
  return [
    { kind: 'tools', id: 't3', tools: [tool('t3a', 'Read ingest-design.md', 'i-hugeicons-file-02', 1200), tool('t3b', 'Checked the staging cluster', 'i-hugeicons-database', 2600), tool('t3c', 'Compared Kafka, SQS and a Postgres queue', 'i-hugeicons-search-01', 4200)] },
    { kind: 'text', text: 'Staging is ready and the load test holds. One thing I can\'t decide for you: which queue the service runs on. Kafka keeps a day of events to replay after a bad deploy; SQS is less to run but can\'t replay. I\'d pick Kafka.' },
    { kind: 'task', task: { ...ingestTask } },
    { kind: 'decision', ask: { id: 'queue', question: SAMPLE_DECISIONS.queue!.question, task: 'Ingest pipeline' } },
    { kind: 'text', text: 'Once you\'ve picked, I\'ll deploy to staging and run the smoke test. The deploy plan is ready:' },
    { kind: 'artifacts', names: ['deploy.yaml', 'ingest-design.md'] },
  ]
}

/** The conversation up to (and with) your last message; times relative to now */
export function sampleHistory(now: number): ThreadMessage[] {
  return [
    { id: 'm1', role: 'user', at: now - 230 * MIN, text: 'Morning. Northwind first this week – the ingest pipeline, the client dashboard and the weekly update. Keep the API migration moving on the side.' },
    {
      id: 'm2',
      role: 'agent',
      at: now - 229 * MIN,
      parts: [
        { kind: 'tools', id: 't1', tools: [tool('t1a', 'Read the Northwind brief', 'i-hugeicons-file-02', 800), tool('t1b', 'Looked through the open tasks', 'i-hugeicons-task-01', 1400), tool('t1c', 'Read last week\'s thread', 'i-hugeicons-bubble-chat', 2100)] },
        { kind: 'text', text: 'On it. I split it into four tasks and started them side by side – you\'ll only hear from me when something needs a decision.' },
        { kind: 'task', task: { id: 'dashboard', title: 'Client dashboard', status: 'Drawing the empty states', steps: { done: 1, total: 3 } } },
        { kind: 'task', task: { id: 'migration', title: 'API migration', status: 'Moving our own apps', steps: { done: 1, total: 4 } } },
      ],
    },
    { id: 'm3', role: 'user', at: now - 70 * MIN, text: 'How did the ingest load test go?' },
    {
      id: 'm4',
      role: 'agent',
      at: now - 70 * MIN,
      parts: [
        { kind: 'tools', id: 't2', tools: [tool('t2a', 'Read load-test-results.csv', 'i-hugeicons-file-02', 600), tool('t2b', 'Compared it with last week\'s run', 'i-hugeicons-chart-line-data-01', 1100)] },
        { kind: 'text', text: 'It passed at 20k events a minute: p95 stayed under 100 ms and errors at 0.02%. Past 30k it starts to fall behind – well above Northwind\'s bursts.' },
        { kind: 'artifacts', names: ['load-test-results.csv', 'ingest-design.md'] },
      ],
    },
  ]
}

export const ASK_TEXT = 'Good. Get ingest onto staging today – and tell me what you need from me.'

/** What came in while you were away: three done tasks and two questions */
export function awayMessages(now: number): ThreadMessage[] {
  return [
    {
      id: 'm7',
      role: 'agent',
      at: now - 42 * MIN,
      parts: [
        { kind: 'text', text: 'While you were out: the auth refactor is merged and on staging, the usage page shipped to Northwind, and the Evalkit docs are published.' },
        { kind: 'task', task: { id: 'auth', title: 'Auth refactor', status: 'Merged and on staging', steps: { done: 2, total: 2 }, done: true } },
        { kind: 'task', task: { id: 'usage', title: 'Usage page', status: 'Shipped to Northwind', steps: { done: 3, total: 3 }, done: true } },
        { kind: 'task', task: { id: 'docs', title: 'Docs site', status: 'Published with four guides', steps: { done: 3, total: 3 }, done: true } },
      ],
    },
    {
      id: 'm8',
      role: 'agent',
      at: now - 41 * MIN,
      parts: [
        { kind: 'text', text: 'Two things need you before I can go on.' },
        { kind: 'decision', ask: { id: 'empty', question: SAMPLE_DECISIONS.empty!.question, task: 'Client dashboard', kind: 'pick' } },
        { kind: 'decision', ask: { id: 'weekly', question: SAMPLE_DECISIONS.weekly!.question, task: 'Weekly update', kind: 'approval' } },
      ],
    },
  ]
}

/** A reply to whatever you send in the sample */
export function sampleReply(text: string): ThreadPart[] {
  const short = text.length > 48 ? `${text.slice(0, 46)}…` : text
  return [
    { kind: 'tools', id: '', tools: [tool('', 'Read your message', 'i-hugeicons-bubble-chat', 700), tool('', 'Checked the open tasks', 'i-hugeicons-task-01', 1600)] },
    { kind: 'text', text: `Got it – “${short}”. I added it to the plan and I'll keep going in the background; you'll hear from me when something needs a decision.` },
  ]
}

/** The reply after a decision in the sample */
export function decidedReply(d: ThreadDecision, answer: string): ThreadPart[] {
  if (d.id === 'queue') {
    return [
      { kind: 'tools', id: '', tools: [tool('', 'Deployed ingest to staging', 'i-hugeicons-rocket-01', 2200), tool('', 'Ran the smoke test', 'i-hugeicons-test-tube-01', 3100)] },
      { kind: 'text', text: `${answer} it is. Ingest runs on staging and the smoke test passed – a day of events is kept for replay.` },
      { kind: 'task', task: { ...ingestTask, status: 'Deploying to staging', steps: { done: 3, total: 4 } } },
    ]
  }
  return [{ kind: 'text', text: `Thanks – going with “${answer}”. I'll pick ${d.task.toLowerCase()} back up now.` }]
}

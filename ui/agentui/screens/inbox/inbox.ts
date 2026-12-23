import type { Component } from 'vue'
import type { ShellArtifact } from '../app-shell/shell'

export type InboxKind = 'decision' | 'pick' | 'approval' | 'question'

/** Drawn in a variant's tile when it has no `preview` */
export type InboxWireframe = 'illustration' | 'checklist' | 'chart' | 'list' | 'table'

export interface InboxOption {
  id: string
  title: string
  summary?: string
  /** Chosen when the item opens */
  recommended?: boolean
  pros?: string[]
  cons?: string[]
  wireframe?: InboxWireframe
  /** Your own tile content for a variant */
  preview?: Component
}

export interface InboxDone {
  /** What was decided, e.g. the option's title or "Approved" */
  answer: string
  /** Timestamp in ms */
  at: number
  /** Line under the answer, e.g. what you wrote with it */
  label?: string
  /** What happened since, as short lines */
  since?: string[]
  /** Artifacts that came out of it */
  artifacts?: string[]
}

export interface InboxItem {
  id: string
  kind: InboxKind
  question: string
  context?: string
  /** Name of the task it belongs to – a key of `tasks` */
  task: string
  /** When it came in, in ms */
  at: number
  unread?: boolean
  /** For decision and pick */
  options?: InboxOption[]
  /** For approval */
  facts?: { label: string, value: string }[]
  /** For question */
  suggestions?: string[]
  /** Set: the item is listed under Done */
  done?: InboxDone
}

export type InboxTaskStatus = 'waiting' | 'running' | 'done' | 'paused'
export type InboxStepState = 'done' | 'waiting' | 'running' | 'todo'

export interface InboxTask {
  goal?: string
  project?: string
  status?: InboxTaskStatus
  /** A date or a word like "Today" */
  started?: string
  steps?: { label: string, state?: InboxStepState }[]
  artifacts?: string[]
}

export type InboxAnswer = { option?: string, text?: string } | 'approve' | 'decline'

export interface InboxLabels {
  inbox: string
  open: string
  done: string
  send: string
  later: string
  /** The toast after Later */
  moved: string
  approve: string
  decline: string
  reopen: string
  recommended: string
  reply: string
  answer: string
  sent: string
  caughtUp: string
  tasks: string
  running: (n: number) => string
  nothing: string
  emptyTitle: string
  emptyText: string
  emptyAction: string
  noTask: string
  noTaskText: string
}

export const DEFAULT_LABELS: InboxLabels = {
  inbox: 'Inbox',
  open: 'Open',
  done: 'Done',
  send: 'Send',
  later: 'Later',
  moved: 'Moved to the end of the list',
  approve: 'Approve',
  decline: 'Decline',
  reopen: 'Reopen',
  recommended: 'Recommended',
  reply: 'Or tell it something else…',
  answer: 'Write your answer…',
  sent: 'Sent – it\'ll take it from here',
  caughtUp: 'You\'re all caught up',
  tasks: 'Go to Tasks',
  running: n => (n === 1 ? '1 task keeps running – it\'ll ask when it needs you.' : `${n} tasks keep running – they'll ask when they need you.`),
  nothing: 'Nothing waiting on you',
  emptyTitle: 'Nothing in your inbox yet',
  emptyText: 'When the orchestrator needs a decision, an approval or an answer from you, it lands here.',
  emptyAction: 'Go to Thread',
  noTask: 'No task open',
  noTaskText: 'The task behind the item you pick shows up here.',
}

export const KIND: Record<InboxKind, { icon: string, word: string }> = {
  decision: { icon: 'i-hugeicons-git-fork', word: 'Decision' },
  pick: { icon: 'i-hugeicons-dashboard-circle', word: 'Pick one' },
  approval: { icon: 'i-hugeicons-checkmark-circle-02', word: 'Approval' },
  question: { icon: 'i-hugeicons-help-circle', word: 'Question' },
}

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

/** "4m", "1h", "Yesterday", "2d" */
export function agoShort(ms: number) {
  if (ms < MIN) return 'now'
  if (ms < HOUR) return `${Math.floor(ms / MIN)}m`
  if (ms < DAY) return `${Math.floor(ms / HOUR)}h`
  if (ms < 2 * DAY) return 'Yesterday'
  return `${Math.floor(ms / DAY)}d`
}

/** "4 minutes ago", "1 hour ago", "yesterday" */
export function agoLong(ms: number) {
  const n = (v: number, w: string) => `${v} ${w}${v === 1 ? '' : 's'} ago`
  if (ms < MIN) return 'just now'
  if (ms < HOUR) return n(Math.floor(ms / MIN), 'minute')
  if (ms < DAY) return n(Math.floor(ms / HOUR), 'hour')
  if (ms < 2 * DAY) return 'yesterday'
  return n(Math.floor(ms / DAY), 'day')
}

export function sampleItems(now: number): InboxItem[] {
  return [
    {
      id: 'queue',
      kind: 'decision',
      question: 'Which queue should the ingest service use?',
      context: 'Events arrive in bursts of up to 20k a minute. The service needs retries, and a way to replay a day of events after a bad deploy.',
      task: 'Ingest pipeline',
      at: now - 4 * MIN,
      options: [
        { id: 'kafka', title: 'Kafka', summary: 'A durable log – replay is built in', recommended: true, pros: ['Replays any day after a bad deploy', 'Takes the bursts with room to spare'], cons: ['One more cluster to run', 'Overkill below a thousand events a minute'] },
        { id: 'sqs', title: 'SQS', summary: 'Managed, nothing to operate', pros: ['No servers, pay per message', 'Retries and dead letters built in'], cons: ['No replay – a message is gone once read', 'Ordering only in FIFO queues'] },
        { id: 'postgres', title: 'Postgres queue', summary: 'Use the database you already have', pros: ['Nothing new to deploy', 'Jobs and data in one transaction'], cons: ['Won\'t keep up with the bursts', 'Replay means writing it yourself'] },
      ],
    },
    {
      id: 'empty-state',
      kind: 'pick',
      question: 'Which empty state for the dashboard?',
      context: 'New accounts land on an empty dashboard until their first sync finishes, about ten minutes.',
      task: 'Client dashboard',
      at: now - 18 * MIN,
      unread: true,
      options: [
        { id: 'illustration', title: 'Illustration', wireframe: 'illustration' },
        { id: 'checklist', title: 'Setup checklist', wireframe: 'checklist' },
        { id: 'sample', title: 'Sample data', wireframe: 'chart' },
      ],
    },
    {
      id: 'weekly',
      kind: 'approval',
      question: 'Send the weekly update to Northwind?',
      context: 'Drafted from this week\'s merged work and the two open questions. It goes out from your address.',
      task: 'Weekly update',
      at: now - 42 * MIN,
      unread: true,
      facts: [
        { label: 'To', value: 'Dana Reyes, Northwind' },
        { label: 'Subject', value: 'Week 45: ingest is live, dashboard in review' },
        { label: 'Body', value: 'Ingest runs on staging and took Tuesday\'s spike without losing an event…' },
      ],
    },
    {
      id: 'tone',
      kind: 'question',
      question: 'What tone should the launch post have?',
      context: 'The post announces the client portal on Thursday. The draft is ready apart from its voice.',
      task: 'Launch post',
      at: now - 1 * HOUR - 5 * MIN,
      suggestions: ['Calm and factual', 'Warm, a little playful', 'Short, for developers'],
    },
    {
      id: 'v1',
      kind: 'decision',
      question: 'Keep the old API until March or drop it now?',
      context: 'Two clients still call v1, about 4% of traffic. Keeping it means every fix lands twice.',
      task: 'API migration',
      at: now - 3 * HOUR - 10 * MIN,
      options: [
        { id: 'keep', title: 'Keep it until March', summary: 'Clients move at their own pace', pros: ['No rushed migrations for the two clients', 'Time to ship a migration guide'], cons: ['Every fix lands in two versions', 'Three more months of v1 tests'] },
        { id: 'drop', title: 'Drop it now', summary: 'One codebase from next week', pros: ['Half the surface to maintain', 'The new auth applies everywhere'], cons: ['Two clients have to move this week'] },
      ],
    },
    {
      id: 'model',
      kind: 'decision',
      question: 'Which model should summarise support tickets?',
      task: 'Support triage',
      at: now - 26 * HOUR,
      options: [
        { id: 'small', title: 'The small model', pros: ['A tenth of the cost per ticket', 'Fast enough to run on every ticket'] },
        { id: 'large', title: 'The large model', pros: ['Catches more of the tone'], cons: ['Ten times the cost'] },
      ],
      done: { answer: 'The small model', label: 'With a weekly eval', at: now - 25 * HOUR, since: ['Runs on 2 of 5 support queues', 'First weekly eval: 94% match a human summary'], artifacts: ['triage-eval.csv'] },
    },
    {
      id: 'auth',
      kind: 'approval',
      question: 'Merge the auth refactor before the demo?',
      task: 'Auth refactor',
      at: now - 30 * HOUR,
      facts: [{ label: 'Branch', value: 'auth-refactor → main' }, { label: 'Checks', value: '148 passed' }],
      done: { answer: 'Approved', at: now - 29 * HOUR, since: ['Merged and deployed to staging', 'No new errors in 24 hours'] },
    },
    {
      id: 'chart',
      kind: 'pick',
      question: 'Which chart for the usage page?',
      task: 'Client dashboard',
      at: now - 2 * DAY - 2 * HOUR,
      options: [
        { id: 'bars', title: 'Bars', wireframe: 'chart' },
        { id: 'list', title: 'Ranked list', wireframe: 'list' },
        { id: 'table', title: 'Table', wireframe: 'table' },
      ],
      done: { answer: 'Bars', at: now - 2 * DAY, since: ['The usage page shipped with weekly bars'], artifacts: ['usage-sample.csv'] },
    },
  ]
}

export const SAMPLE_TASKS: Record<string, InboxTask> = {
  'Ingest pipeline': {
    goal: 'Take in Northwind\'s order events and keep a day of them to replay after a bad deploy.',
    project: 'Northwind',
    status: 'waiting',
    started: 'Mon, Nov 3',
    steps: [{ label: 'Draft the event schema', state: 'done' }, { label: 'Load test at 20k a minute', state: 'done' }, { label: 'Pick a queue', state: 'waiting' }, { label: 'Deploy to staging' }],
    artifacts: ['ingest-design.md', 'load-test-results.csv', 'event-schema.json', 'staging'],
  },
  'Client dashboard': {
    goal: 'A usage dashboard Northwind\'s team opens every morning.',
    project: 'Northwind',
    status: 'waiting',
    started: 'Tue, Oct 28',
    steps: [{ label: 'Usage page', state: 'done' }, { label: 'Empty state', state: 'waiting' }, { label: 'Alerts page' }],
    artifacts: ['dashboard-spec.md', 'usage-sample.csv', 'screens'],
  },
  'Weekly update': {
    goal: 'Tell Northwind what shipped this week and what needs their answer.',
    project: 'Northwind',
    status: 'waiting',
    started: 'Today',
    steps: [{ label: 'Collect merged work', state: 'done' }, { label: 'Draft the email', state: 'done' }, { label: 'Send it', state: 'waiting' }],
    artifacts: ['weekly-update-week-45.md'],
  },
  'Launch post': {
    goal: 'Announce the open-source release of the eval kit.',
    project: 'Evalkit',
    status: 'waiting',
    started: 'Wed, Nov 5',
    steps: [{ label: 'Outline', state: 'done' }, { label: 'Pick the tone', state: 'waiting' }, { label: 'First draft' }, { label: 'Schedule' }],
    artifacts: ['launch-outline.md', 'benchmarks.csv'],
  },
  'API migration': {
    goal: 'Move every client from the v1 API to v2 without breaking a running integration.',
    project: 'Platform',
    status: 'waiting',
    started: 'Mon, Oct 20',
    steps: [{ label: 'Ship v2', state: 'done' }, { label: 'Move our own apps', state: 'done' }, { label: 'Decide on the v1 end date', state: 'waiting' }, { label: 'Write to the clients' }],
    artifacts: ['migration-plan.md', 'v1-traffic.csv'],
  },
  'Support triage': {
    goal: 'Sort and summarise incoming support tickets before anyone reads them.',
    project: 'Platform',
    status: 'running',
    started: 'Thu, Oct 30',
    steps: [{ label: 'Pick a model', state: 'done' }, { label: 'Weekly eval', state: 'done' }, { label: 'Roll out to all queues', state: 'running' }],
    artifacts: ['triage-eval.csv', 'prompts'],
  },
  'Auth refactor': {
    goal: 'One session model for the web app and the API.',
    project: 'Platform',
    status: 'done',
    started: 'Mon, Oct 27',
    steps: [{ label: 'Refactor', state: 'done' }, { label: 'Review', state: 'done' }, { label: 'Merge', state: 'done' }],
  },
}

export const SAMPLE_ARTIFACTS: Record<string, ShellArtifact> = {
  'ingest-design.md': {
    updated: 'Edited 2 days ago',
    doc: {
      title: 'Ingest service',
      paragraphs: ['Northwind sends order events in bursts of up to 20k a minute. The service takes them in, retries failed writes and keeps a day of events to replay after a bad deploy.'],
      bullets: ['[x] Event schema', '[x] Load test at 20k a minute', '[ ] Pick a queue', '[ ] Deploy to staging'],
    },
  },
  'load-test-results.csv': {
    updated: 'Yesterday',
    table: [['Rate / min', 'p50 ms', 'p99 ms', 'Errors'], ['5,000', '12', '48', '0'], ['10,000', '14', '61', '0'], ['20,000', '19', '112', '3'], ['30,000', '41', '380', '57']],
  },
  'event-schema.json': {
    code: '{\n  "type": "order.created",\n  "id": "evt_01H…",\n  "at": "2026-11-03T09:12:44Z",\n  "order": { "id": "ord_4471", "total": 129.5, "currency": "EUR" }\n}',
  },
  'staging': { files: ['docker-compose.yml', 'ingest.env', 'README.md'] },
  'dashboard-spec.md': { doc: { title: 'Usage dashboard', paragraphs: ['What Northwind\'s team checks every morning: yesterday\'s usage, the trend over four weeks and anything unusual.'], bullets: ['[x] Usage page', '[ ] Empty state', '[ ] Alerts page'] } },
  'usage-sample.csv': { table: [['Day', 'Sessions', 'Users'], ['Mon', '1,204', '311'], ['Tue', '1,318', '326'], ['Wed', '1,290', '320'], ['Thu', '1,402', '344']] },
  'screens': { files: ['usage.png', 'empty-illustration.png', 'empty-checklist.png', 'empty-sample.png'] },
  'weekly-update-week-45.md': { doc: { title: 'Week 45', paragraphs: ['Hi Dana,', 'Ingest runs on staging and took Tuesday\'s spike without losing an event. The dashboard is in review – two questions for you below.'], bullets: ['Can we drop v1 in March?', 'Who should get the morning alerts?'] } },
  'launch-outline.md': { doc: { title: 'Launch post', bullets: ['What the eval kit does', 'Benchmarks against three baselines', 'How to run it in five minutes', 'What\'s next'] } },
  'benchmarks.csv': { table: [['Suite', 'Baseline', 'Evalkit'], ['Summaries', '71%', '89%'], ['Extraction', '64%', '83%'], ['Routing', '80%', '92%']] },
  'migration-plan.md': { doc: { title: 'v1 → v2', paragraphs: ['Every client moves to v2. Two still call v1, about 4% of traffic.'], bullets: ['[x] Ship v2', '[x] Move our own apps', '[ ] Decide on the v1 end date', '[ ] Write to the clients'] } },
  'v1-traffic.csv': { table: [['Client', 'Calls / day', 'Share'], ['Harbor Freight', '18,200', '2.6%'], ['Lumen Labs', '9,700', '1.4%']] },
  'triage-eval.csv': { table: [['Week', 'Tickets', 'Match'], ['45', '1,812', '94%']] },
  'prompts': { files: ['summarise.md', 'classify.md'] },
}

export const SAMPLE_OPEN_ARTIFACTS = [
  { task: 'Ingest pipeline', name: 'ingest-design.md' },
  { task: 'Ingest pipeline', name: 'load-test-results.csv' },
]

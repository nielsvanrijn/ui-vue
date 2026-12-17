import type { ShellArtifact } from '../app-shell/shell'

export interface TaskAsk {
  /** The Inbox item's id */
  id: string
  question: string
  kind?: 'decision' | 'pick' | 'approval' | 'question'
}

export interface TaskStep {
  label: string
  done?: boolean
}

export interface AgentTask {
  id: string
  title: string
  project: string
  status?: 'planning' | 'running' | 'paused'
  /** Where it is in words, e.g. "Writing the draft" */
  statusText?: string
  steps?: TaskStep[]
  /** File names; their content comes from `artifacts` */
  artifacts?: string[]
  /** What waits on you in the Inbox */
  asks?: TaskAsk[]
  /** How many things wait on you, for a task without asks listed */
  needs?: number
  /** Last moved, epoch ms */
  updatedAt: number
  /** Lists it under Done: "Done · Tue" */
  done?: boolean
  /** What it is for, in a sentence */
  goal?: string
  /** Epoch ms */
  started?: number
  /** What happened so far, newest first */
  history?: string[]
  decided?: { question: string, answer: string, at: number }[]
}

export interface TaskLabels {
  tasks: string
  active: string
  done: string
  newTask: string
  create: string
  placeholder: string
  needsYou: string
  decide: string
  decisionOne: string
  decisionMany: string
  showAgents: string
  happened: string
  steps: string
  artifacts: string
  decided: string
}

export const DEFAULT_LABELS: TaskLabels = {
  tasks: 'Tasks',
  active: 'Active',
  done: 'Done',
  newTask: 'New task',
  create: 'Create',
  placeholder: 'What should get done?',
  needsYou: 'Needs you',
  decide: 'Decide',
  decisionOne: '1 decision waiting',
  decisionMany: '{n} decisions waiting',
  showAgents: 'Show agents',
  happened: 'What happened so far',
  steps: 'Steps',
  artifacts: 'Artifacts',
  decided: 'Decided',
}

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "4m", "3h", "2d" */
export function ago(ms: number) {
  if (ms < HOUR) return `${Math.max(1, Math.round(ms / MIN))}m`
  if (ms < DAY) return `${Math.round(ms / HOUR)}h`
  return `${Math.round(ms / DAY)}d`
}
/** "3 days ago" */
export function agoWords(ms: number) {
  if (ms < HOUR) return `${Math.max(1, Math.round(ms / MIN))} min ago`
  if (ms < DAY) return `${Math.round(ms / HOUR)} h ago`
  const d = Math.round(ms / DAY)
  return d === 1 ? 'yesterday' : `${d} days ago`
}
/** "Mon, Nov 3" */
export const dayDate = (t: number) => { const d = new Date(t); return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}` }
/** "Tue" */
export const weekday = (t: number) => WEEKDAYS[new Date(t).getDay()]!

/** Times are relative to `now` */
export function sampleTasks(now: number): AgentTask[] {
  const m = (n: number) => now - n * MIN
  return [
    {
      id: 'ingest',
      title: 'Ingest pipeline',
      project: 'Northwind',
      status: 'running',
      statusText: 'Picking a queue',
      goal: 'Take in Northwind\'s order events and keep a day of them to replay after a bad deploy.',
      steps: [{ label: 'Draft the event schema', done: true }, { label: 'Load test at 20k a minute', done: true }, { label: 'Pick a queue' }, { label: 'Deploy to staging' }],
      artifacts: ['ingest-design.md', 'load-test-results.csv', 'event-schema.json', 'staging'],
      asks: [{ id: 'inbox-queue', question: 'Which queue should the ingest service use?', kind: 'decision' }],
      updatedAt: m(4),
      started: now - 44 * DAY,
      history: ['Asked you which queue to use', 'Load test passed at 20k events a minute', 'Wrote the design doc and the event schema'],
      decided: [{ question: 'Which format for the events?', answer: 'JSON with a version field', at: now - 3 * DAY }],
    },
    {
      id: 'dashboard',
      title: 'Client dashboard',
      project: 'Northwind',
      status: 'running',
      statusText: 'Choosing an empty state',
      goal: 'A dashboard Northwind\'s clients see when they log in: orders, returns and what\'s on its way.',
      steps: [{ label: 'Sketch the layout', done: true }, { label: 'Pick an empty state' }, { label: 'Build it' }],
      artifacts: ['dashboard-sketch.png', 'dashboard-copy.md', 'metrics.csv'],
      asks: [{ id: 'inbox-empty', question: 'Which empty state should new clients see?', kind: 'pick' }],
      updatedAt: m(18),
      started: now - 9 * DAY,
      history: ['Asked you to pick an empty state', 'Sketched three layouts'],
    },
    {
      id: 'weekly',
      title: 'Weekly update',
      project: 'Northwind',
      status: 'running',
      statusText: 'Ready to send',
      goal: 'This week\'s update for the Northwind team, from the tasks and the numbers.',
      steps: [{ label: 'Collect the numbers', done: true }, { label: 'Write the update', done: true }, { label: 'Send it' }],
      artifacts: ['weekly-update.md'],
      asks: [{ id: 'inbox-weekly', question: 'Send the weekly update to the team?', kind: 'approval' }],
      updatedAt: m(42),
      started: now - DAY,
      history: ['Asked you before sending', 'Wrote the update', 'Collected this week\'s numbers'],
    },
    {
      id: 'onboarding',
      title: 'Onboarding emails',
      project: 'Northwind',
      status: 'running',
      statusText: 'Writing the draft',
      goal: 'Three emails that walk a new client through their first week.',
      steps: [{ label: 'Outline the three mails', done: true }, { label: 'Write the drafts' }, { label: 'Set up the sequence' }],
      artifacts: ['onboarding-drafts.md'],
      updatedAt: m(12),
      started: now - 2 * DAY,
      history: ['Started on the first draft', 'Outlined the three mails'],
    },
    {
      id: 'webhooks',
      title: 'Billing webhooks',
      project: 'Platform',
      status: 'running',
      statusText: 'Deploying to staging',
      goal: 'Handle the payment provider\'s webhooks so invoices update on their own.',
      steps: [{ label: 'Map the events', done: true }, { label: 'Write the handlers', done: true }, { label: 'Test with replays', done: true }, { label: 'Deploy to staging' }],
      artifacts: ['webhooks.ts', 'replay-results.csv'],
      updatedAt: m(6),
      started: now - 6 * DAY,
      history: ['Started the staging deploy', 'All 214 replayed events passed', 'Wrote the handlers'],
    },
    {
      id: 'api',
      title: 'API migration',
      project: 'Platform',
      status: 'running',
      statusText: 'Deciding the v1 end date',
      goal: 'Move every client from API v1 to v2 and switch v1 off.',
      steps: [{ label: 'List the v1 clients', done: true }, { label: 'Write the migration guide', done: true }, { label: 'Pick the v1 end date' }, { label: 'Tell the clients' }],
      artifacts: ['migration-guide.md', 'v1-clients.csv'],
      asks: [{ id: 'inbox-v1', question: 'When should v1 stop working?', kind: 'decision' }],
      updatedAt: m(180),
      started: now - 20 * DAY,
      history: ['Asked you for the v1 end date', 'Wrote the migration guide'],
    },
    {
      id: 'support',
      title: 'Support triage',
      project: 'Platform',
      status: 'running',
      statusText: 'Rolling out to all queues',
      goal: 'Label and route every support ticket within five minutes.',
      steps: [{ label: 'Train on last month\'s tickets', done: true }, { label: 'Try it on one queue', done: true }, { label: 'Roll out to all queues' }],
      artifacts: ['triage-rules.md', 'pilot-results.csv'],
      updatedAt: m(25),
      started: now - 12 * DAY,
      history: ['Started on the other queues', 'The pilot routed 96% right'],
    },
    {
      id: 'launch',
      title: 'Launch post',
      project: 'Evalkit',
      status: 'running',
      statusText: 'Picking the tone',
      goal: 'The blog post for Evalkit\'s launch, with two charts from the benchmarks.',
      steps: [{ label: 'Outline the post', done: true }, { label: 'Pick the tone' }, { label: 'Write the post' }, { label: 'Review' }],
      artifacts: ['launch-outline.md', 'tone-options.md'],
      asks: [{ id: 'inbox-tone', question: 'Which tone fits the launch post?', kind: 'pick' }],
      updatedAt: m(60),
      started: now - 3 * DAY,
      history: ['Asked you to pick a tone', 'Wrote an outline'],
    },
    {
      id: 'bench',
      title: 'Benchmark suite',
      project: 'Evalkit',
      status: 'running',
      statusText: 'Running the evals',
      goal: 'A benchmark suite that runs every night against the three latest models.',
      steps: [{ label: 'Collect the cases', done: true }, { label: 'Write the graders', done: true }, { label: 'Dry run', done: true }, { label: 'Run the evals' }, { label: 'Write up' }],
      artifacts: ['bench-results.csv'],
      updatedAt: m(2),
      started: now - 15 * DAY,
      history: ['Started the full run', 'Dry run passed on 40 cases'],
    },
    {
      id: 'pricing',
      title: 'Pricing page copy',
      project: 'Northwind',
      done: true,
      statusText: 'Shipped',
      steps: [{ label: 'Draft', done: true }, { label: 'Review', done: true }],
      artifacts: ['pricing-copy.md'],
      updatedAt: now - 2 * DAY,
      started: now - 8 * DAY,
      history: ['Shipped the new copy', 'You approved the second draft'],
    },
    {
      id: 'flaky',
      title: 'Flaky test sweep',
      project: 'Platform',
      done: true,
      statusText: 'Fixed 11 tests',
      steps: [{ label: 'Find the flaky tests', done: true }, { label: 'Fix them', done: true }],
      artifacts: ['flaky-tests.csv'],
      updatedAt: now - 4 * DAY,
      started: now - 7 * DAY,
      history: ['Fixed the last two', 'Found 11 flaky tests'],
    },
  ]
}

/** What each artifact shows in its tab, by file name */
export function sampleArtifacts(): Record<string, ShellArtifact> {
  return {
    'ingest-design.md': {
      updated: 'Edited 2 days ago',
      doc: {
        title: 'Ingest pipeline',
        paragraphs: ['Northwind\'s order events arrive at up to 20k a minute. We keep 24 hours of them so a bad deploy can be replayed.'],
        bullets: ['[x] Event schema with a version field', '[x] Load test at 20k a minute', '[ ] Pick a queue', '[ ] Deploy to staging'],
      },
    },
    'load-test-results.csv': {
      updated: 'Ran 2 days ago',
      table: [['Rate / min', 'p50 ms', 'p99 ms', 'Errors'], ['5,000', '12', '41', '0'], ['10,000', '14', '58', '0'], ['20,000', '19', '96', '0'], ['Average', '=AVERAGE(B2:B4)', '=AVERAGE(C2:C4)', '=SUM(D2:D4)']],
    },
    'event-schema.json': {
      updated: 'Edited 3 days ago',
      code: '{\n  "version": 2,\n  "type": "order.created",\n  "orderId": "string",\n  "total": "number",\n  "currency": "string",\n  "at": "iso-8601"\n}',
    },
    'staging': { files: ['docker-compose.yml', 'ingest.env', 'replay.sh', 'README.md'] },
    'dashboard-sketch.png': { image: [{ x: 6, y: 6, w: 108, h: 10, tone: 0.2 }, { x: 6, y: 22, w: 34, h: 24, tone: 0.5 }, { x: 43, y: 22, w: 34, h: 24, tone: 0.35 }, { x: 80, y: 22, w: 34, h: 24, tone: 0.25 }, { x: 6, y: 52, w: 108, h: 22, tone: 0.15 }] },
    'dashboard-copy.md': { doc: { title: 'Dashboard copy', paragraphs: ['Welcome back – here\'s what happened since you last looked.'] } },
    'metrics.csv': { table: [['Metric', 'Today', 'This week'], ['Orders', '418', '2,904'], ['Returns', '12', '88']] },
    'weekly-update.md': { updated: 'Ready to send', doc: { title: 'Northwind – week 46', bullets: ['Orders up 8% on last week', 'Returns back under 3%', 'Client dashboard: layout picked'] } },
    'onboarding-drafts.md': { doc: { title: 'Onboarding emails', paragraphs: ['1. Welcome – what to expect this week', '2. Your first order, step by step', '3. Where to get help'] } },
    'webhooks.ts': { code: 'export async function onInvoicePaid(event: InvoiceEvent) {\n  await invoices.markPaid(event.invoiceId, event.paidAt)\n}' },
    'replay-results.csv': { table: [['Event', 'Replayed', 'Passed'], ['invoice.paid', '128', '128'], ['invoice.failed', '86', '86']] },
    'migration-guide.md': { doc: { title: 'Moving to API v2', paragraphs: ['Every v1 endpoint has a v2 twin. Most clients only change the base URL.'] } },
    'v1-clients.csv': { table: [['Client', 'Calls / day'], ['Acme', '12,400'], ['Fieldwork', '3,100'], ['Globex', '880']] },
    'triage-rules.md': { doc: { title: 'Triage rules', bullets: ['Billing → Finance queue', 'Outage words → page on-call', 'Everything else → General'] } },
    'pilot-results.csv': { table: [['Queue', 'Tickets', 'Routed right'], ['General', '412', '96%']] },
    'launch-outline.md': { doc: { title: 'Launch post', bullets: ['Why we built Evalkit', 'What it measures', 'Two charts', 'How to start'] } },
    'tone-options.md': { doc: { title: 'Three tones', paragraphs: ['Plain and calm', 'Playful', 'Technical, numbers first'] } },
    'bench-results.csv': { table: [['Model', 'Score'], ['A', '81.2'], ['B', '79.4'], ['C', '84.0']] },
    'pricing-copy.md': { doc: { title: 'Pricing', paragraphs: ['Simple plans that grow with you.'] } },
    'flaky-tests.csv': { table: [['Test', 'Fails / 100'], ['checkout.spec', '7'], ['login.spec', '4']] },
  }
}

export type UsageTone = 'orange' | 'purple' | 'teal' | 'blue' | 'yellow' | 'gray'

export interface UsageGroup {
  id: string
  name: string
  /** Spent this month */
  amount: number
  /** Spent last month, for the change */
  last?: number
  /** A palette name or any CSS colour */
  tone?: UsageTone | string
  /** What it cost each day so far */
  days?: number[]
  /** What cost the most */
  tasks?: { title: string, runs: number, cost: number }[]
}

export interface UsageNote {
  id: string
  kind: 'spike' | 'jump' | 'budget'
  text: string
  detail?: string
  badge?: string
}

export interface UsageStats {
  tasks?: number
  runs?: number
  /** Tokens used this month */
  tokens?: number
}

/** The run that just finished; project and model let their amounts tick too */
export interface UsageRun {
  id: string
  task: string
  cost: number
  project?: string
  model?: string
  /** Tokens it used; they add to the month's tokens */
  tokens?: number
}

export interface UsageLabels {
  usage: string
  month: string
  monthShort: string
  spent: string
  onTrack: string
  over: string
  budget: string
  whereItWent: string
  projects: string
  models: string
  worthALook: string
  open: string
  dayByDay: string
  costMost: string
  vsLast: string
  tasks: string
  runs: string
  perTask: string
  tokens: string
}

export const DEFAULT_LABELS: UsageLabels = {
  usage: 'Usage',
  month: 'November',
  monthShort: 'Nov',
  spent: 'Spent in',
  onTrack: 'On track for {amount} by {date}',
  over: 'At this pace it passes {budget} on {date}',
  budget: 'Budget',
  whereItWent: 'Where it went',
  projects: 'Projects',
  models: 'Models',
  worthALook: 'Worth a look',
  open: 'Open',
  dayByDay: 'Day by day',
  costMost: 'What cost the most',
  vsLast: 'vs last month',
  tasks: 'Tasks',
  runs: 'Runs',
  perTask: 'Per task',
  tokens: 'Tokens',
}

/** Amounts in the currency's own decimals; compact (€1.28M) from 100,000 */
export function money(n: number, currency: string, compact = false) {
  const opts: Intl.NumberFormatOptions = { style: 'currency', currency }
  if (compact && Math.abs(n) >= 100_000) Object.assign(opts, { notation: 'compact', maximumFractionDigits: 2 })
  return new Intl.NumberFormat('en-US', opts).format(n)
}
/** €428 */
export const moneyWhole = (n: number, currency: string) => new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n)
/** 1,285 · 48.3M */
export const count = (n: number) => (n >= 1_000_000 ? new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n) : n.toLocaleString('en-US'))
/** ↑24% · ↓7% · ↑12× */
export function change(now: number, last?: number) {
  if (!last) return null
  const r = now / last
  const up = r >= 1
  if (r >= 10) return { up, text: `↑${Math.round(r)}×`, words: `up ${Math.round(r)} times` }
  const pct = Math.round(Math.abs(r - 1) * 100)
  return { up, text: `${up ? '↑' : '↓'}${pct}%`, words: `${up ? 'up' : 'down'} ${pct}%` }
}

/** A month's days, spread around an amount with a fixed rhythm so it doesn't change between renders */
function spread(amount: number, n: number, seed: number) {
  const raw = Array.from({ length: n }, (_, i) => 0.35 + Math.abs(Math.sin((i + 1) * 1.7 + seed) * Math.cos(i * 0.6 + seed * 2)))
  const sum = raw.reduce((a, b) => a + b, 0)
  return raw.map(v => Math.round((v / sum) * amount * 100) / 100)
}
const scaleTo = (shape: number[], amount: number) => {
  const sum = shape.reduce((a, b) => a + b, 0)
  return shape.map(v => Math.round((v / sum) * amount * 100) / 100)
}

/** 19 days of November so far – the last is today; the run that plays on load adds its €0.42 */
export const SAMPLE_DAYS = [18.14, 12.66, 10.55, 16.87, 18.14, 4.64, 5.48, 19.83, 16.87, 10.97, 14.34, 18.14, 5.06, 2.11, 16.87, 18.98, 13.08, 28.26, 19.41]

export const SAMPLE_PROJECTS: UsageGroup[] = [
  {
    id: 'northwind',
    name: 'Northwind',
    amount: 118.4,
    last: 96,
    tone: 'orange',
    days: scaleTo([29, 22, 7, 16, 31, 11, 5, 32, 37, 19, 14, 26, 10, 2, 16, 33, 27, 72, 30], 118.4),
    tasks: [
      { title: 'Competitor scan', runs: 6, cost: 31.2 },
      { title: 'Ingest pipeline', runs: 41, cost: 27.8 },
      { title: 'Client dashboard', runs: 18, cost: 22.6 },
      { title: 'Weekly update', runs: 3, cost: 4.1 },
    ],
  },
  {
    id: 'platform',
    name: 'Platform',
    amount: 82.1,
    last: 88.3,
    tone: 'purple',
    days: spread(82.1, 19, 1),
    tasks: [
      { title: 'Billing webhooks', runs: 64, cost: 28.4 },
      { title: 'Support triage', runs: 212, cost: 24.9 },
      { title: 'API migration', runs: 22, cost: 17.2 },
    ],
  },
  {
    id: 'evalkit',
    name: 'Evalkit',
    amount: 46.3,
    last: 22.9,
    tone: 'teal',
    days: spread(46.3, 19, 2),
    tasks: [
      { title: 'Nightly evals', runs: 12, cost: 30.6 },
      { title: 'Benchmark suite', runs: 9, cost: 11.4 },
      { title: 'Launch post', runs: 5, cost: 4.3 },
    ],
  },
  {
    id: 'internal',
    name: 'Internal',
    amount: 23.6,
    last: 30.3,
    tone: 'gray',
    days: spread(23.6, 19, 3),
    tasks: [
      { title: 'Inbox triage', runs: 118, cost: 14.2 },
      { title: 'Invoice reminders', runs: 1, cost: 0.3 },
    ],
  },
]

export const SAMPLE_MODELS: UsageGroup[] = [
  { id: 'opus', name: 'Claude Opus 5.5', amount: 141.2, last: 112.1, tone: 'purple', days: spread(141.2, 19, 4), tasks: [{ title: 'Nightly evals', runs: 12, cost: 30.6 }, { title: 'Competitor scan', runs: 6, cost: 31.2 }] },
  { id: 'sonnet', name: 'Claude Sonnet 5.5', amount: 96.8, last: 98.8, tone: 'blue', days: spread(96.8, 19, 5), tasks: [{ title: 'Ingest pipeline', runs: 41, cost: 27.8 }, { title: 'Billing webhooks', runs: 64, cost: 28.4 }] },
  { id: 'haiku', name: 'Claude Haiku 5.5', amount: 18.9, last: 17.2, tone: 'teal', days: spread(18.9, 19, 6), tasks: [{ title: 'Support triage', runs: 212, cost: 14.7 }, { title: 'Inbox triage', runs: 118, cost: 4.2 }] },
  { id: 'embed', name: 'Embeddings', amount: 13.5, last: 8.9, tone: 'yellow', days: spread(13.5, 19, 7), tasks: [{ title: 'Memory index', runs: 420, cost: 13.5 }] },
]

export const SAMPLE_NOTES: UsageNote[] = [
  { id: 'n1', kind: 'spike', text: 'Competitor scan cost €18.40 yesterday', detail: '4× what it usually costs – it read 212 pages instead of 40', badge: '4×' },
  { id: 'n2', kind: 'jump', text: 'Evalkit is up 102% on October', detail: 'Its evals moved to Claude Opus 5.5 on Nov 12', badge: '+102%' },
  { id: 'n3', kind: 'budget', text: 'Northwind has used 85% of its €140', detail: 'At this pace it reaches it around Nov 23', badge: '85%' },
]

export const SAMPLE_STATS: UsageStats = { tasks: 186, runs: 1284, tokens: 48_240_000 }

export const SAMPLE_RUN: UsageRun = { id: 'run-1', task: 'Ingest pipeline', cost: 0.42, project: 'northwind', model: 'sonnet', tokens: 69_000 }

/** Runs the demo plays in turn, one every few seconds */
export const SAMPLE_RUNS: Omit<UsageRun, 'id'>[] = [
  { task: 'Ingest pipeline', cost: 0.42, project: 'northwind', model: 'sonnet', tokens: 69_000 },
  { task: 'Support triage', cost: 0.06, project: 'platform', model: 'haiku', tokens: 10_000 },
  { task: 'Benchmark suite', cost: 1.84, project: 'evalkit', model: 'opus', tokens: 304_000 },
  { task: 'Client dashboard', cost: 0.67, project: 'northwind', model: 'opus', tokens: 111_000 },
  { task: 'Billing webhooks', cost: 0.35, project: 'platform', model: 'sonnet', tokens: 58_000 },
]

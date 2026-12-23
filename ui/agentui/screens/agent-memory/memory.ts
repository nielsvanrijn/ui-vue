export type MemorySourceKind = 'thread' | 'decision' | 'told' | 'file'

export interface MemorySource {
  kind: MemorySourceKind
  /** Epoch ms */
  at: number
  /** Your words */
  quote?: string
  /** A decision's question */
  question?: string
  /** A file's name */
  file?: string
}

export interface MemoryUse {
  task: string
  how: string
  /** Epoch ms */
  at: number
}

export interface AgentMemory {
  id: string
  text: string
  /** Without a project it applies everywhere and lists under About you */
  project?: string
  source: MemorySource
  uses?: number
  /** Epoch ms – a newer value plays the recall sheen on its row */
  usedAt?: number
  /** Newest first */
  usedIn?: MemoryUse[]
  /** Listed under To review until Keep */
  review?: boolean
}

export interface MemoryLabels {
  memory: string
  saved: string
  review: string
  reviewShort: string
  aboutYou: string
  everywhere: string
  remember: string
  keep: string
  dontKeep: string
  forget: string
  undo: string
  search: string
  appliesTo: string
  learned: string
  used: string
  cameFrom: string
  wasUsed: string
  open: string
}

export const DEFAULT_LABELS: MemoryLabels = {
  memory: 'Memory',
  saved: 'Saved',
  review: 'To review',
  reviewShort: 'Review',
  aboutYou: 'About you',
  everywhere: 'Everywhere',
  remember: 'Remember',
  keep: 'Keep',
  dontKeep: 'Don\'t keep',
  forget: 'Forget',
  undo: 'Undo',
  search: 'Search memory',
  appliesTo: 'Applies to',
  learned: 'Learned',
  used: 'Used',
  cameFrom: 'Where it came from',
  wasUsed: 'Where it was used',
  open: 'Open',
}

export const SOURCE_ICON: Record<MemorySourceKind, string> = {
  thread: 'i-hugeicons-bubble-chat',
  decision: 'i-hugeicons-inbox',
  told: 'i-hugeicons-user',
  file: 'i-hugeicons-file-02',
}

export function sourceLabel(m: AgentMemory) {
  const s = m.source
  return s.kind === 'file' ? s.file ?? 'File' : ({ thread: 'Thread', decision: 'Decision', told: 'You' } as const)[s.kind]
}
export function learnedLabel(m: AgentMemory) {
  const s = m.source
  return s.kind === 'file' ? `From ${s.file ?? 'a file'}` : ({ thread: 'From the Thread', decision: 'From a decision', told: 'You told it' } as const)[s.kind]
}

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

/** "26m", "5h", "2d", "3 Mar" – the year when it isn't this one */
export function short(ms: number, now: number) {
  const d = Math.max(0, now - ms)
  if (d < MIN) return 'now'
  if (d < HOUR) return `${Math.floor(d / MIN)}m`
  if (d < DAY) return `${Math.floor(d / HOUR)}h`
  if (d < 30 * DAY) return `${Math.floor(d / DAY)}d`
  const a = new Date(ms)
  const b = new Date(now)
  return a.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(a.getFullYear() !== b.getFullYear() && { year: 'numeric' }) })
}
export function long(ms: number, now: number) {
  const d = Math.max(0, now - ms)
  if (d < MIN) return 'just now'
  const unit = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'} ago`
  if (d < HOUR) return unit(Math.floor(d / MIN), 'minute')
  if (d < DAY) return unit(Math.floor(d / HOUR), 'hour')
  if (d < 60 * DAY) return unit(Math.floor(d / DAY), 'day')
  return `on ${new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`
}
/** "12.5K" – the whole number in the panel */
export function compact(n: number) {
  if (n < 1000) return String(n)
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0).replace(/\.0$/, '')}K`
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
}

export function sampleMemories(now: number): AgentMemory[] {
  const ago = (ms: number) => now - ms
  return [
    { id: 'short', text: 'Lead with the decision, then the reasons – three lines or fewer', source: { kind: 'thread', at: ago(41 * DAY), quote: 'Too long. Give me the decision first, then why – three lines max.' }, uses: 34, usedAt: ago(26 * MIN), usedIn: [{ task: 'Weekly update', how: 'Cut the summary to three lines', at: ago(26 * MIN) }, { task: 'Board memo', how: 'Put the decision in the first line', at: ago(3 * DAY) }] },
    { id: 'vienna', text: 'Works from Vienna – times in CET, nothing booked before 9:00', source: { kind: 'told', at: ago(60 * DAY), quote: 'I\'m in Vienna. Nothing before nine, please.' }, uses: 12, usedAt: ago(5 * HOUR), usedIn: [{ task: 'Call with Priya', how: 'Moved it from 8:30 to 9:30 CET', at: ago(5 * HOUR) }] },
    { id: 'friday', text: 'Nothing goes out to clients on a Friday afternoon', source: { kind: 'decision', at: ago(16 * DAY), question: 'Send the weekly update to Northwind now?', quote: 'Not on a Friday afternoon – Monday at 9:00.' }, uses: 6, usedAt: ago(2 * DAY), usedIn: [{ task: 'Weekly update', how: 'Held it until Monday 9:00', at: ago(2 * DAY) }, { task: 'Client dashboard', how: 'Moved the launch email to Monday', at: ago(9 * DAY) }] },
    { id: 'euro', text: 'Prices in euros with the sign after the number: 1 240 €', source: { kind: 'file', at: ago(30 * DAY), file: 'writing-style.md' }, uses: 9, usedAt: ago(1 * DAY), usedIn: [{ task: 'Quote for Northwind', how: 'Wrote 18 400 € instead of €18,400', at: ago(1 * DAY) }] },
    { id: 'british', text: 'Writes in British English – colour, organise, analyse', source: { kind: 'told', at: ago(72 * DAY), quote: 'British spelling, please.' }, uses: 21, usedAt: ago(1 * HOUR), usedIn: [{ task: 'Release notes', how: 'Spelled it "organise"', at: ago(1 * HOUR) }] },
    { id: 'priya', text: 'Priya Shah signs off on anything that reaches Northwind\'s customers', project: 'Northwind', source: { kind: 'thread', at: ago(22 * DAY), quote: 'Anything customer-facing goes past Priya first.' }, uses: 8, usedAt: ago(42 * MIN), usedIn: [{ task: 'Help center article', how: 'Sent the draft to Priya first', at: ago(42 * MIN) }] },
    { id: 'events', text: 'Order events are JSON with a version field', project: 'Northwind', source: { kind: 'decision', at: ago(19 * DAY), question: 'Which format for the order events?', quote: 'JSON, with a version field so we can change it later.' }, uses: 5, usedAt: ago(4 * HOUR), usedIn: [{ task: 'Webhook spec', how: 'Added "version": 2 to the payload', at: ago(4 * HOUR) }] },
    { id: 'dashboard', text: 'Their team opens the dashboard at 8:30 – the numbers are ready by 8:00', project: 'Northwind', source: { kind: 'thread', at: ago(12 * DAY), quote: 'They look at it at half eight, so it has to be fresh by eight.' }, uses: 3, usedAt: ago(3 * DAY), usedIn: [{ task: 'Nightly sync', how: 'Scheduled it for 6:00', at: ago(3 * DAY) }] },
    { id: 'staging', text: 'Staging gets a deploy only once every test passes – no skipping, not even for a hotfix', project: 'Platform', source: { kind: 'told', at: ago(35 * DAY), quote: 'Never skip the tests for staging. Not even for a hotfix.' }, uses: 14, usedAt: ago(6 * MIN), usedIn: [{ task: 'Hotfix 2.14.1', how: 'Waited for the last test before deploying', at: ago(6 * MIN) }] },
    { id: 'v1', text: 'Two clients still call API v1 – write to them before anything changes', project: 'Platform', source: { kind: 'file', at: ago(8 * DAY), file: 'v1-traffic.csv' }, uses: 2, usedAt: ago(3 * HOUR), usedIn: [{ task: 'Deprecation plan', how: 'Added a heads-up email to both clients', at: ago(3 * HOUR) }] },
    { id: 'decimal', text: 'Scores show one decimal – 87.4, never 87.38', project: 'Evalkit', source: { kind: 'decision', at: ago(27 * DAY), question: 'How many decimals on the score cards?', quote: 'One. 87.4, not 87.38.' }, uses: 4, usedAt: ago(2 * DAY), usedIn: [{ task: 'Leaderboard', how: 'Rounded every score to one decimal', at: ago(2 * DAY) }] },
    { id: 'tom', text: 'Priya is away until Nov 17 – her questions go to Tom Becker meanwhile', project: 'Northwind', source: { kind: 'thread', at: ago(3 * HOUR), quote: 'Priya\'s out for two weeks, Tom covers for her.' }, uses: 0, review: true },
    { id: 'ping', text: 'Wants a line in the Thread whenever staging is up', project: 'Platform', source: { kind: 'thread', at: ago(35 * MIN), quote: 'Can you ping me here when staging is up?' }, uses: 0, review: true },
  ]
}

/** What the sample's agent works on when it recalls a memory */
export const SAMPLE_TASKS = ['Weekly update', 'Reply to Priya', 'Release notes', 'Standup summary', 'Quote for Northwind', 'Deploy plan']

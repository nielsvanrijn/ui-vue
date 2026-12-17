export interface ActivityApp {
  id: string
  name: string
  /** The account it acts as, e.g. an email address */
  account?: string
  /** Iconify name of the brand logo – on a white tile, or on `tile` */
  logo?: string
  /** Brand colour behind a one-colour logo */
  tile?: string
  /** Iconify name used without a logo */
  icon?: string
}

export interface ActivityItem {
  id: string
  /** When it happened, epoch ms */
  at: number
  /** An app's id */
  app: string
  /** The step as a sentence */
  text: string
  task?: string
  /** Who let it: on its own under a rule, or you approved it */
  by: 'auto' | 'approved'
  /** The Permissions rule it acted under */
  rule?: string
  /** When you approved it, epoch ms */
  approvedAt?: number
  details?: { label: string, value: string }[]
  /** What it wrote or sent */
  preview?: string
  /** Undo is possible until then and does this */
  undo?: { until: number, how: string }
  /** Why it can't be taken back */
  final?: string
  undone?: boolean
  /** "€0.04" */
  cost?: string
}

export interface ActivityLabels {
  activity: string
  all: string
  auto: string
  approved: string
  undone: string
  undo: string
  final: string
  search: string
}

export const DEFAULT_LABELS: ActivityLabels = {
  activity: 'Activity',
  all: 'All',
  auto: 'On its own',
  approved: 'You approved',
  undone: 'Undone',
  undo: 'Undo',
  final: 'Final',
  search: 'Search activity',
}

export const SAMPLE_APPS: ActivityApp[] = [
  { id: 'gmail', name: 'Gmail', account: 'alex@fieldwork.co', logo: 'i-logos-google-gmail' },
  { id: 'stripe', name: 'Stripe', account: 'Fieldwork GmbH', logo: 'i-simple-icons-stripe', tile: '#635bff' },
  { id: 'slack', name: 'Slack', account: 'fieldwork.slack.com', logo: 'i-logos-slack-icon' },
  { id: 'github', name: 'GitHub', account: 'fieldwork/billing', logo: 'i-simple-icons-github', tile: '#171717' },
  { id: 'calendar', name: 'Google Calendar', account: 'alex@fieldwork.co', logo: 'i-logos-google-calendar' },
  { id: 'drive', name: 'Google Drive', account: 'Fieldwork shared drive', logo: 'i-logos-google-drive' },
  { id: 'notion', name: 'Notion', account: 'Fieldwork', logo: 'i-simple-icons-notion', tile: '#000' },
]

const MIN = 60_000
const DAY = 24 * 60 * MIN

/** The sample, timed against now: six steps today, three yesterday */
export function sampleActivity(now: number): ActivityItem[] {
  const ago = (m: number) => now - m * MIN
  return [
    {
      id: 'a1', at: ago(12), app: 'gmail', text: 'Sent the weekly update to Priya Shah', task: 'Weekly update', by: 'approved', approvedAt: ago(14),
      rule: 'Send email to clients', cost: '€0.04',
      details: [{ label: 'To', value: 'priya.shah@northwind.com' }, { label: 'Subject', value: 'Northwind – week 46' }],
      preview: 'Hi Priya – three things shipped this week, and one needs your answer: the v1 end date. Details below.',
      undo: { until: now + 18 * MIN, how: 'Recalls the email – it\'s still unread' },
    },
    {
      id: 'a2', at: ago(38), app: 'stripe', text: 'Refunded 38 € to Hannah Kim', task: 'Billing webhooks', by: 'auto', rule: 'Refund up to 50 €', cost: '€0.01',
      details: [{ label: 'Amount', value: '38,00 €' }, { label: 'Customer', value: 'Hannah Kim' }, { label: 'Reason', value: 'Charged twice for March' }],
      final: 'Refunds can\'t be taken back – the money is on its way',
    },
    {
      id: 'a3', at: ago(64), app: 'slack', text: 'Posted the staging link in #platform', task: 'Billing webhooks', by: 'auto', rule: 'Post in team channels', cost: '€0.01',
      details: [{ label: 'Channel', value: '#platform' }],
      preview: 'Staging is up with the webhook retries: https://staging.fieldwork.co – shout if anything looks off.',
      undo: { until: now + 6 * 60 * MIN, how: 'Deletes the message from #platform' },
    },
    {
      id: 'a4', at: ago(95), app: 'github', text: 'Opened pull request #482 – Retry failed billing webhooks', task: 'Billing webhooks', by: 'auto', rule: 'Open pull requests', cost: '€0.21',
      details: [{ label: 'Repository', value: 'fieldwork/billing' }, { label: 'Branch', value: 'retry-webhooks' }, { label: 'Changes', value: '4 files, +128 −12' }],
      undo: { until: now + 3 * DAY, how: 'Closes the pull request' },
    },
    {
      id: 'a5', at: ago(180), app: 'calendar', text: 'Booked a review call with Tom Becker for Thursday 10:30', task: 'Onboarding emails', by: 'approved', approvedAt: ago(184), rule: 'Book meetings', cost: '€0.02',
      details: [{ label: 'With', value: 'Tom Becker' }, { label: 'When', value: 'Thursday, 10:30 – 11:00' }],
      undo: { until: now + 2 * DAY, how: 'Cancels the meeting and tells Tom' },
    },
    {
      id: 'a6', at: ago(240), app: 'drive', text: 'Created “Northwind – ingest design” in Clients', task: 'Ingest pipeline', by: 'auto', rule: 'Create documents', cost: '€0.09',
      details: [{ label: 'Folder', value: 'Clients / Northwind' }],
      undo: { until: now + 7 * DAY, how: 'Moves the document to the trash' },
    },
    {
      id: 'b1', at: ago(1560), app: 'github', text: 'Merged #479 – Move our apps to API v2', task: 'API migration', by: 'approved', approvedAt: ago(1565), rule: 'Merge pull requests', cost: '€0.03',
      details: [{ label: 'Repository', value: 'fieldwork/apps' }],
      final: 'A merge can\'t be taken back here – revert it in a new pull request',
    },
    {
      id: 'b2', at: ago(1740), app: 'gmail', text: 'Sent an invoice reminder to Lumen Studio', task: 'Billing webhooks', by: 'approved', approvedAt: ago(1742), rule: 'Send email to clients', cost: '€0.03',
      details: [{ label: 'To', value: 'billing@lumen.studio' }, { label: 'Subject', value: 'Invoice 2024-118 is due' }],
      undo: { until: ago(1700), how: 'Recalls the email' }, undone: true,
    },
    {
      id: 'b3', at: ago(1860), app: 'slack', text: 'Asked Tom Becker for the staging keys', task: 'Billing webhooks', by: 'approved', approvedAt: ago(1861), rule: 'Message people', cost: '€0.01',
      preview: 'Hi Tom – could you share the staging keys for the billing service? I need them to test the webhook retries.',
      final: 'Tom has read it – a read message stays',
    },
  ]
}

export function dayLabel(at: number, now: number) {
  const d = new Date(at)
  const t = new Date(now)
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((start(t) - start(d)) / DAY)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
}

export function clockTime(at: number) {
  const d = new Date(at)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** "12 minutes ago", "3 hours ago" */
export function since(ms: number) {
  const m = Math.max(0, Math.round(ms / MIN))
  if (m < 1) return 'just now'
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`
  const d = Math.round(h / 24)
  return `${d} day${d === 1 ? '' : 's'} ago`
}

/** "18 more minutes", "3 more days" */
export function left(ms: number) {
  const m = Math.max(1, Math.round(ms / MIN))
  if (m < 60) return `${m} more minute${m === 1 ? '' : 's'}`
  const h = Math.round(m / 60)
  if (h < 48) return `${h} more hour${h === 1 ? '' : 's'}`
  return `${Math.round(h / 24)} more days`
}

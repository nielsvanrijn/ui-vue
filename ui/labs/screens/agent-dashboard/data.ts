import type { ApprovalDetail, ApprovalRisk } from '../../../agentui/agents/approval-card/ApprovalCard.vue'

export type Scenario = 'runaway' | 'frozen' | 'calm'
export type AgentPhase = 'running' | 'waiting' | 'frozen'

export interface FleetAgent {
  id: string
  name: string
  task: string
  /** The tools it calls; a bar in its trace is as tall as the tool's place in this list */
  tools: string[]
  /** Dollars an hour on a normal day */
  usual: number
  rate: number
  phase: AgentPhase
  /** Stuck on one call */
  loop: boolean
  /** The same call this many times in a row */
  repeats: number
  step: number
  release: number
  calls: { id: number, tool: number }[]
}

export interface Approval {
  id: string
  agent: string
  title: string
  description: string
  risk: ApprovalRisk
  icon: string
  details: ApprovalDetail[]
  approved: string
  denied: string
}

export interface LogEntry {
  id: number
  /** Seconds on the dashboard's clock; negative is before it opened */
  at: number
  who: string
  text: string
}

export const LOOP_TOOL = 4
export const LOOP_RATE = 38.4
export const BUDGET = 600
export const TRACE = 90
export const SAMPLES = 60
export const SAMPLE_SECONDS = 2
export const RELEASE = 42

export const AGENTS: Pick<FleetAgent, 'id' | 'name' | 'task' | 'tools' | 'usual' | 'step'>[] = [
  { id: 'refunds', name: 'Refund resolver', task: 'Order 58213, damaged on arrival', tools: ['read ticket', 'check policy', 'draft reply', 'issue refund', 'look up order', 'search orders'], usual: 2.7, step: 212 },
  { id: 'triage', name: 'Inbox triage', task: 'Sorting 38 new tickets', tools: ['read ticket', 'set label', 'find customer', 'route ticket', 'search help docs', 'draft reply'], usual: 4.1, step: 1840 },
  { id: 'review', name: 'Code reviewer', task: 'Reading pull request 618', tools: ['open file', 'comment', 'run linter', 'read diff', 'run tests', 'search code'], usual: 7.8, step: 96 },
  { id: 'outreach', name: 'Renewal writer', task: 'Renewal email for January', tools: ['read account', 'check tone', 'draft email', 'pick segment', 'preview', 'schedule'], usual: 3.2, step: 57 },
  { id: 'ledger', name: 'CRM cleaner', task: 'Merging duplicate accounts', tools: ['read record', 'compare', 'find match', 'merge record', 'write note', 'search records'], usual: 6.3, step: 731 },
]

export const APPROVALS: Approval[] = [
  {
    id: 'email', agent: 'outreach', title: 'Send the January renewal email', description: 'Goes out as soon as you approve', risk: 'medium', icon: 'i-lucide-mail',
    details: [{ label: 'To', value: '1,204 customers' }, { label: 'From', value: 'renewals@fernhill.example' }, { label: 'Discount', value: '10% for yearly plans' }],
    approved: 'is sending the renewal email to 1,204 customers', denied: 'kept the renewal email as a draft',
  },
  {
    id: 'merge', agent: 'ledger', title: 'Merge 312 duplicate accounts', description: 'Can’t be undone after 30 days', risk: 'high', icon: 'i-lucide-combine',
    details: [{ label: 'Matched on', value: 'Email and tax number' }, { label: 'Unsure', value: '4, left out' }, { label: 'Backup', value: 'Made 6 minutes ago' }],
    approved: 'is merging 312 accounts', denied: 'skipped the merge and exported a list',
  },
]

/** What running agents report now and then */
export const REPORTS: Record<string, string[]> = {
  refunds: ['refunded order 58213, €64.00', 'closed ticket 9127'],
  triage: ['routed 6 tickets to Billing', 'marked 2 tickets as urgent', 'answered a question about invoices'],
  review: ['left 3 comments on pull request 618', 'finished the tests for pull request 615'],
  outreach: ['sent 200 more emails', 'got 14 replies, 9 of them renewals'],
  ledger: ['merged 40 accounts', 'flagged 1 account for a second look'],
}

export const LOG: Omit<LogEntry, 'id'>[] = [
  { at: -14, who: 'Inbox triage', text: 'routed 4 tickets to Shipping' },
  { at: -75, who: 'CRM cleaner', text: 'asks to merge 312 accounts' },
  { at: -190, who: 'Code reviewer', text: 'approved pull request 612' },
  { at: -340, who: 'Renewal writer', text: 'asks to send the renewal email' },
  { at: -560, who: 'Inbox triage', text: 'answered 11 tickets by itself' },
  { at: -840, who: 'Code reviewer', text: 'left 5 comments on pull request 617' },
  { at: -1500, who: 'CRM cleaner', text: 'made a backup of 18,420 accounts' },
]

/** Repeatable numbers, so server and client render the same */
export function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

export const money = (n: number) => `$${n.toFixed(2)}`

export function ago(seconds: number) {
  if (seconds < 5) return 'now'
  if (seconds < 60) return `${Math.floor(seconds)}s`
  const m = Math.floor(seconds / 60)
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h`
}

export function duration(hours: number) {
  const m = Math.round(hours * 60)
  return `${Math.floor(m / 60)} h ${m % 60} min`
}

import type { ApprovalDetail, ApprovalRisk } from '../../agents/approval-card/ApprovalCard.vue'
import type { ShellArtifact, ShellGroup, ShellNavItem } from '../app-shell/shell'

export interface RunToolCall {
  name: string
  summary: string
  /** Iconify name; brand logos sit on a white tile */
  icon?: string
  args?: unknown
  result?: unknown
  /** ms */
  duration: number
}

export interface RunApproval {
  title: string
  description?: string
  risk?: ApprovalRisk
  /** Iconify name for the card's tile */
  icon?: string
  details?: ApprovalDetail[]
}

export interface RunStep {
  id: string
  title: string
  detail?: string
  tool?: string
  calls: RunToolCall[]
  /** The run waits here until someone approves */
  approval?: RunApproval
}

export interface RunDraft {
  original: string
  suggested: string
  label?: string
}

export const RUN_NAV: ShellNavItem[] = [
  { label: 'Home', icon: 'i-hugeicons-home-01' },
  { label: 'Chat', icon: 'i-hugeicons-bubble-chat' },
  { label: 'Runs', icon: 'i-hugeicons-play-circle', count: 3 },
  { label: 'Analytics', icon: 'i-hugeicons-analytics-01' },
  { label: 'Deliverables', icon: 'i-hugeicons-folder-01' },
]

export const RUN_GROUPS: ShellGroup[] = [{
  label: 'Agents',
  items: [
    { label: 'Board prep', icon: 'i-hugeicons-presentation-bar-chart-01' },
    { label: 'Revenue ops', icon: 'i-hugeicons-dollar-01' },
    { label: 'Inbox triage', icon: 'i-hugeicons-mail-01' },
    { label: 'Workflows', icon: 'i-hugeicons-flow' },
  ],
}]

export const LOGO = {
  stripe: 'i-selfhst-stripe',
  drive: 'i-logos-google-drive',
  docs: 'i-selfhst-google-docs',
  gmail: 'i-logos-google-gmail',
  calendar: 'i-logos-google-calendar',
}

export const RUN_APPS = [
  { name: 'Stripe', icon: LOGO.stripe },
  { name: 'Drive', icon: LOGO.drive },
  { name: 'Docs', icon: LOGO.docs },
  { name: 'Gmail', icon: LOGO.gmail },
  { name: 'Calendar', icon: LOGO.calendar },
]

export const defaultRunSteps: RunStep[] = [
  {
    id: 'pull',
    title: 'Pull Q3 revenue and churn',
    detail: 'From Stripe, July to September',
    tool: 'stripe.query',
    calls: [
      { name: 'stripe.query', summary: 'Revenue by month, Q3', icon: LOGO.stripe, duration: 700, args: { metric: 'revenue', from: '2026-07-01', to: '2026-09-30', group: 'month' }, result: { jul: 1.38, aug: 1.44, sep: 1.48, unit: '$M' } },
      { name: 'stripe.query', summary: 'Customer churn, Q3', icon: LOGO.stripe, duration: 500, args: { metric: 'logo_churn', quarter: 'Q3' }, result: { churn: 0.018 } },
    ],
  },
  {
    id: 'read',
    title: 'Read last quarter\'s board memo',
    detail: 'Keeps the structure the board knows',
    tool: 'search',
    calls: [
      { name: 'drive.search', summary: '“Board memo Q2”', icon: LOGO.drive, duration: 900, args: { query: 'Board memo Q2', type: 'document' }, result: { hits: 3, top: 'Board memo – Q2 2026' } },
      { name: 'docs.read', summary: 'Board memo – Q2 2026', icon: LOGO.docs, duration: 700, args: { doc: 'Board memo – Q2 2026' }, result: 'Revenue, churn, pipeline, asks – 4 sections, 612 words' },
    ],
  },
  {
    id: 'write',
    title: 'Update the memo draft',
    detail: 'Revenue, churn and the Q4 outlook',
    tool: 'docs.write',
    calls: [
      { name: 'docs.write', summary: 'Board memo – Q3 2026', icon: LOGO.docs, duration: 1100, args: { doc: 'Board memo – Q3 2026', sections: ['Revenue', 'Churn', 'Outlook'] }, result: { changes: 9 } },
      { name: 'drive.upload', summary: 'churn-chart.png', icon: LOGO.drive, duration: 600, args: { file: 'churn-chart.png', folder: 'Board / Q3' }, result: { ok: true } },
    ],
  },
  {
    id: 'send',
    title: 'Send the draft to Maya',
    detail: 'Needs your approval first',
    tool: 'gmail.send',
    calls: [
      { name: 'gmail.send', summary: 'To Maya Chen (CFO)', icon: LOGO.gmail, duration: 600, args: { to: 'maya.chen@acme.com', subject: 'Q3 board update – draft', attach: ['Board memo – Q3 2026'] }, result: { sent: true } },
    ],
    approval: {
      title: 'Send the draft to Maya',
      description: 'Emails the Q3 board memo draft for review',
      risk: 'medium',
      icon: LOGO.gmail,
      details: [
        { label: 'To', value: 'Maya Chen (CFO)' },
        { label: 'Subject', value: 'Q3 board update – draft' },
        { label: 'Attachment', value: 'Board memo – Q3 2026' },
      ],
    },
  },
  {
    id: 'book',
    title: 'Book a review with Maya',
    detail: '30 minutes before the board meeting',
    tool: 'calendar.create',
    calls: [
      { name: 'calendar.create', summary: 'Review with Maya, Thu 2:30 PM', icon: LOGO.calendar, duration: 500, args: { title: 'Board memo review', with: ['Maya Chen'], start: 'Thu 14:30', minutes: 30 }, result: { booked: true } },
    ],
  },
]

export const defaultRunDraft: RunDraft = {
  label: 'Board memo – Q3 · Revenue',
  original: 'Revenue grew 18% in Q3 to $4.2M, mostly driven by new enterprise customers. Churn stayed flat at 2.1%, and we expect the pipeline to carry into Q4 without changes to the plan.',
  suggested: 'Revenue grew 21% in Q3 to $4.3M, driven by six new enterprise customers. Churn fell to 1.8%, and the pipeline supports raising the Q4 target by 5%.',
}

export const defaultRunFiles: Record<string, ShellArtifact> = {
  'board-memo-q3.md': {
    updated: 'Edited by Board prep',
    doc: {
      title: 'Board memo – Q3 2026',
      paragraphs: [
        'Revenue grew 21% in Q3 to $4.3M, driven by six new enterprise customers. Churn fell to 1.8%, and the pipeline supports raising the Q4 target by 5%.',
        'The full numbers are in q3-revenue.csv; the churn trend is in churn-chart.png.',
      ],
      bullets: ['Revenue: $4.3M (+21%)', 'Churn: 1.8% (from 2.1%)', 'Ask: raise the Q4 target by 5%'],
    },
  },
  'q3-revenue.csv': {
    updated: 'From Stripe',
    table: [['Month', 'Revenue ($M)', 'New customers'], ['July', '1.38', '2'], ['August', '1.44', '1'], ['September', '1.48', '3'], ['Q3', '=SUM(B2:B4)', '=SUM(C2:C4)']],
  },
  'churn-chart.png': {
    updated: 'Made by Board prep',
    image: [
      { x: 10, y: 52, w: 12, h: 18, tone: 0.3 },
      { x: 30, y: 46, w: 12, h: 24, tone: 0.3 },
      { x: 50, y: 50, w: 12, h: 20, tone: 0.3 },
      { x: 70, y: 56, w: 12, h: 14, tone: 0.8 },
      { x: 90, y: 60, w: 12, h: 10, tone: 0.8 },
    ],
  },
}

export type KanbanTone = 'low' | 'medium' | 'high' | 'done'
export type KanbanStatus = 'review' | 'attention' | 'progress' | 'fixed'

export interface KanbanColumn {
  id: string
  label: string
  /** Picks the priority mark */
  tone: KanbanTone
}

export interface KanbanCard {
  id: string
  /** Id of the column it sits in */
  column: string
  title: string
  description?: string
  status?: KanbanStatus
  comments?: number
  attachments?: number
}

export interface KanbanActivity {
  who: string
  /** "created the issue", or the comment's text when `comment` */
  text: string
  when: string
  comment?: boolean
}

/** A card with what the open issue shows */
export interface KanbanIssue extends KanbanCard {
  number: number
  assignee?: string
  labels: string[]
  project?: string
  subs: { title: string, done: boolean }[]
  activity: KanbanActivity[]
}

export const STATUS_LABEL: Record<KanbanStatus, string> = {
  review: 'Ready for review',
  attention: 'Needs attention',
  progress: 'In progress',
  fixed: 'Fixed',
}

export const PEOPLE = ['Jonas Weber', 'Lea Braun', 'Tom Fischer', 'Mara Klein']
export const LABELS = ['Auth', 'Billing', 'Performance', 'Mobile', 'Web', 'Bug']
export const PROJECTS = ['Checkout revamp', 'Onboarding', 'Q3 Reliability']

export const DEFAULT_COLUMNS: KanbanColumn[] = [
  { id: 'low', label: 'Low priority', tone: 'low' },
  { id: 'medium', label: 'Medium priority', tone: 'medium' },
  { id: 'high', label: 'High priority', tone: 'high' },
  { id: 'done', label: 'Completed', tone: 'done' },
]

const c = (id: string, column: string, title: string, description: string, status: KanbanStatus, comments: number, attachments?: number): KanbanCard =>
  ({ id, column, title, description, status, comments, attachments })

export const DEFAULT_CARDS: KanbanCard[] = [
  c('k1', 'low', 'Reset password flow issue', 'Users who signed up with Google but later added a password can\'t reset it.', 'review', 32, 1),
  c('k2', 'low', 'Avatar upload ignores crop', 'The cropped area is shown in the editor, but the full image is saved.', 'progress', 8, 2),
  c('k3', 'low', 'Export settings to CSV', 'Admins want to download the workspace settings as a CSV for their audits.', 'progress', 6, 1),
  c('k4', 'medium', 'Session tokens expire too early', 'Sessions end after 20 minutes instead of the expected 24 hours, so people sign in again and again.', 'attention', 32, 1),
  c('k5', 'medium', 'Broken password reset link', 'Reset emails go out, but the magic link opens a 404 page.', 'review', 32, 1),
  c('k6', 'medium', 'Slow dashboard load', 'The analytics dashboard takes 6–8 seconds to render.', 'review', 14, 1),
  c('k7', 'high', 'Checkout fails on Safari', 'Customers on Safari 17 can\'t complete a purchase in the checkout flow.', 'attention', 32, 1),
  c('k8', 'high', 'Video calls drop after 10 minutes', 'Calls with more than four people end without a warning after about ten minutes.', 'attention', 18, 2),
  c('k9', 'high', 'Webhook retries pile up', 'Failed deliveries retry every second instead of backing off, and the queue keeps growing.', 'review', 9, 1),
  c('k10', 'done', 'WebSocket disconnects', 'Live updates stopped after the connection idled for a minute.', 'fixed', 32),
  c('k11', 'done', 'Mobile app crash on login', 'Order creation failed now and then, leaving people with lost carts.', 'fixed', 32),
]

/** Fills in what an open issue shows, for cards that only carry the board's fields */
export function toIssue(card: KanbanCard, i: number, columnLabel: string): KanbanIssue {
  const who = PEOPLE[i % PEOPLE.length]!
  return {
    ...card,
    number: 101 + i,
    assignee: who,
    labels: [LABELS[i % LABELS.length]!],
    project: PROJECTS[i % PROJECTS.length],
    subs: [{ title: 'Reproduce it on staging', done: true }, { title: 'Write a fix and a test', done: false }],
    activity: [
      { who, text: 'created the issue', when: '3 days ago' },
      { who: 'Tom Fischer', text: `set the priority to ${columnLabel.toLowerCase()}`, when: '2 days ago' },
      { who: 'Lea Braun', text: 'I can reproduce it on staging – the logs are attached.', when: 'Yesterday', comment: true },
    ],
  }
}

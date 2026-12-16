export type ActivityKind = 'read' | 'edit' | 'tool' | 'message' | 'test' | 'ask' | 'done' | 'error'
export type ActivityAnswer = 'approved' | 'denied'

export interface ActivityChip {
  label: string
  /** Iconify name before the label */
  icon?: string
  /** CSS color for the icon */
  color?: string
  /** Opens in a new tab */
  href?: string
}

export interface ActivityBadge {
  label: string
  tone?: 'neutral' | 'success' | 'error' | 'warning'
}

export interface ActivityEntry {
  id: string
  kind: ActivityKind
  /** Id from `agents` */
  agent?: string
  /** The sentence after the agent's name – "read the brief in" */
  action: string
  chip?: ActivityChip
  /** Short text after the chip – "+62 −8" */
  after?: string
  /** A message shown as a quote under the sentence; @names are highlighted */
  quote?: string
  badge?: string | ActivityBadge
  status?: 'running' | 'done' | 'failed'
  /** How a question was answered */
  answer?: ActivityAnswer
  /** When it happened, ms since epoch or a Date */
  at?: number | Date
  /** Heading shown above the first entry of each group */
  group?: string
  /** The sub-agent's thread it belongs to; left out for the main run */
  thread?: string
  /** Per main entry: the threads it merges back in */
  merges?: string[]
}

export interface ActivityAgent {
  id: string
  name: string
  color?: string
  /** A person – drawn as the full mark in ink */
  person?: boolean
}

export const KIND_LABEL: Record<ActivityKind, string> = {
  read: 'Read',
  edit: 'Edit',
  tool: 'Tool',
  message: 'Message',
  test: 'Test',
  ask: 'Question',
  done: 'Done',
  error: 'Error',
}

export const PALETTE = ['#3b82f6', '#8b5cf6', '#ec4899', '#f59e0b', '#14b8a6']

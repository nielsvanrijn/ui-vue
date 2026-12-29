import type { CardIcon } from './fold-card'

export type { CardIcon, CardMenuItem, CardPriority } from './fold-card'

export type TaskStatus = 'todo' | 'in-progress' | 'in-review' | 'done'

/** A line about what the agent does right now, optionally with an icon before it */
export type TaskActivity = string | { text: string, icon?: CardIcon }

export interface TaskAgent {
  id: string
  name: string
  /** Iconify name of the maker's logo, optionally with a colour; without it the agent's pixel mark */
  logo?: CardIcon
  /** Colour of the pixel mark */
  color?: string
}

export interface TaskSubtask {
  id: string
  label: string
  done?: boolean
  /** Id of the agent on it – its logo ends the row */
  agent?: string
  /** The agent is on it right now */
  working?: boolean
  /** How far the working subtask is, 0 to 1 */
  progress?: number
  /** Short lines that take turns in the row while the agent works */
  activity?: TaskActivity[]
  /** Why a try failed – the line forks into the next lane there */
  retry?: string
  /** How many times it was tried again */
  retries?: number
}

export const STATUS: Record<TaskStatus, string> = {
  'todo': 'To do',
  'in-progress': 'In progress',
  'in-review': 'In review',
  'done': 'Done',
}

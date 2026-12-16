export type BoardTone = 'orange' | 'blue' | 'purple' | 'pink' | 'red' | 'green' | 'teal' | 'amber'

export interface BoardAgent {
  id: string
  name: string
  /** Iconify name; without it the agent gets its pixel mark */
  logo?: string
  tone?: BoardTone
  status?: 'working' | 'idle'
}

export interface BoardProject {
  id: string
  name: string
  /** `color` tints a one-colour logo */
  source?: { name: string, logo?: string, color?: string }
  /** Turns the project red with Needs you and Review */
  needs?: { agent?: string, text: string }
}

export interface BoardOutput {
  id: string
  name: string
  /** Iconify name – a blue folder by default */
  icon?: string
}

export interface BoardLead {
  id: string
  name: string
  logo?: string
  tone?: BoardTone
  /** Agent ids it hands work to */
  agents: string[]
}

export interface BoardDestination {
  id: string
  name: string
  icon?: string
  /** Output ids that end up here */
  from: string[]
}

export interface BoardUpdate {
  id: string
  agent: string
  project: string
  text: string
  output?: string
  /** A short ref – "#603", "ENG-212" */
  ref?: string
}

export type BoardCardKind = 'agent' | 'project' | 'output'

export const TONES: Record<BoardTone, string> = {
  orange: '#f28a2e',
  blue: '#0190fe',
  purple: '#a651f0',
  pink: '#ee3e9e',
  red: '#f04c5c',
  green: '#3cbf7a',
  teal: '#22b5a6',
  amber: '#e6a93a',
}
export const TONE_ORDER: BoardTone[] = ['orange', 'purple', 'blue', 'pink', 'teal', 'green', 'amber', 'red']

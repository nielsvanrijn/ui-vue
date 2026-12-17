export type CrewState = 'idle' | 'queued' | 'running' | 'waiting' | 'failed' | 'done'
export type CrewStepState = 'running' | 'done' | 'waiting' | 'failed' | 'skipped'

export interface CrewStep {
  id: string
  label: string
  state: CrewStepState
}

export interface CrewAction {
  id: string
  /** On the card, e.g. "Connect" */
  short: string
  /** In the chat, e.g. "Connect HubSpot" */
  long: string
  icon?: string
}

/** What an agent is stuck on: "wait" waits for you in amber, "error" is a failure in red */
export interface CrewBlock {
  id: string
  tone: 'wait' | 'error'
  title: string
  detail: string
  actions: CrewAction[]
  /** Long label of the action taken */
  resolved?: string
}

export interface CrewAgent {
  id: string
  name: string
  role: string
  model: string
  /** The agent's colour: its mark, its line and the light on it */
  color: string
  /** 3 × 3 mark, row by row */
  dots: number[]
  state: CrewState
  steps: CrewStep[]
  /** Steps it will take, for "1/2"; defaults to the steps so far */
  total?: number
  block?: CrewBlock
}

export const ORCHESTRATOR_ID = 'orch'

export function crewAgents(): CrewAgent[] {
  return [
    { id: ORCHESTRATOR_ID, name: 'Orchestrator', role: 'Plans and hands out', model: 'Opus 5.5', color: 'rgba(77, 141, 255, 0.85)', dots: [1, 1, 1, 1, 1, 1, 1, 1, 1], state: 'idle', steps: [], total: 3 },
    { id: 'research', name: 'Research', role: 'Pulls the numbers', model: 'Sonnet 5.5', color: '#0190fe', dots: [1, 1, 1, 0, 1, 0, 1, 0, 1], state: 'idle', steps: [], total: 2 },
    { id: 'analyst', name: 'Analyst', role: 'Builds the charts', model: 'Sonnet 5.5', color: '#8b5cf6', dots: [0, 1, 0, 0, 1, 0, 1, 1, 1], state: 'idle', steps: [], total: 1 },
    { id: 'writer', name: 'Writer', role: 'Drafts the slides', model: 'Sonnet 5.5', color: '#10a37f', dots: [1, 1, 1, 0, 0, 0, 1, 1, 1], state: 'idle', steps: [], total: 2 },
    { id: 'publisher', name: 'Publisher', role: 'Checks and sends', model: 'Haiku 5.5', color: '#e8458b', dots: [0, 0, 0, 1, 1, 1, 1, 1, 1], state: 'idle', steps: [], total: 2 },
  ]
}

export const CREW_PROMPT = 'Prepare the Q4 board report and send it to the board'

export const CREW_SUGGESTIONS = [CREW_PROMPT, 'Summarize this week\'s churn']

export const BLOCKS = {
  hubspot: {
    id: 'hubspot',
    tone: 'wait',
    title: 'HubSpot isn\'t connected',
    detail: 'Needed for the forecast slide',
    actions: [
      { id: 'connect', short: 'Connect', long: 'Connect HubSpot', icon: 'i-hugeicons-plug-01' },
      { id: 'skip', short: 'Skip', long: 'Skip the pipeline' },
    ],
  },
  limit: {
    id: 'limit',
    tone: 'error',
    title: 'Stripe rate-limited the export',
    detail: '429 – too many requests, try in 20s',
    actions: [
      { id: 'retry', short: 'Retry', long: 'Retry now', icon: 'i-hugeicons-reload' },
      { id: 'skip', short: 'Skip', long: 'Skip the monthly chart' },
    ],
  },
  send: {
    id: 'send',
    tone: 'wait',
    title: 'Send the deck to the board?',
    detail: '12 slides · 6 board members',
    actions: [
      { id: 'send', short: 'Send', long: 'Send to the board', icon: 'i-hugeicons-sent' },
      { id: 'hold', short: 'Hold', long: 'Hold it for now' },
    ],
  },
} satisfies Record<string, CrewBlock>

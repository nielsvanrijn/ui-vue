export interface MemorySource {
  label: string
  /** Iconify name of the source's logo, about 14px */
  icon?: string
  /** CSS colour for the icon */
  color?: string
}

export interface MemoryFeedback {
  id: string
  text: string
  author?: string
  source?: MemorySource
  /** Short time – "Mon", "2h", "now" */
  at?: string
  /** Id of the rule it became – left out while the agent is still learning from it */
  rule?: string
}

export type MemoryRuleState = 'new' | 'kept'

export interface MemoryRule {
  id: string
  text: string
  topic?: string
  /** Any CSS colour – one from the palette when left out */
  color?: string
  /** How often the agent applied it since */
  used?: number
  state?: MemoryRuleState
}

export interface MemoryAgent {
  id: string
  name: string
  color?: string
}

export const PALETTE = ['#2f7ff0', '#8b5cf6', '#e5488e', '#e8890c', '#14a38b', '#0ea5e9']

export const formatUses = (n: number) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n)

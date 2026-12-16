export type AutonomyLevel = 0 | 1 | 2

export type AgentActionRisk = 'safe' | 'risky' | 'destructive'

export interface AgentAction {
  id: string
  label: string
  detail?: string
  risk: AgentActionRisk
  /** Iconify name, e.g. "i-lucide-mail" */
  icon?: string
  /** Colour for a one-colour brand icon */
  iconColor?: string
}

export const LEVELS = [
  { value: 0, label: 'Always ask', means: 'Every action asks you first.' },
  { value: 1, label: 'If risky', means: 'Safe actions run on their own, risky and destructive ones ask you first.' },
  { value: 2, label: 'Full auto', means: 'Every action runs on its own, except the ones you locked.' },
] as const

/** The same rule the agent should use at run time, so the setting and the behaviour never drift apart */
export function asksFirst(action: Pick<AgentAction, 'id' | 'risk'>, level: AutonomyLevel, pinned: readonly string[] = []) {
  if (pinned.includes(action.id)) return true
  if (level === 0) return true
  if (level === 1) return action.risk !== 'safe'
  return false
}

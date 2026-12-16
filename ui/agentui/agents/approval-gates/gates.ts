export type GateKind = 'tool' | 'file' | 'agent' | 'message'
export type GateStatus = 'open' | 'approved' | 'edited' | 'rejected'
export type GateDecision = Exclude<GateStatus, 'open'>

export interface GateDiffLine {
  type: 'add' | 'del' | 'ctx'
  text: string
}

export interface GateDiff {
  file: string
  lines: GateDiffLine[]
}

export interface ApprovalGate {
  id: string
  agent: string
  /** Image URL for the agent */
  avatar?: string
  /** Iconify name for the agent's mark, e.g. a brand logo; initials otherwise */
  icon?: string
  kind: GateKind
  /** What exactly happens, e.g. "Email 1,284 trial users" */
  action: string
  /** Why it needs a person, in one line */
  reason: string
  status: GateStatus
  /** "1m ago" */
  at?: string
  /** The arguments, prompt or message */
  input?: string
  diff?: GateDiff[]
  /** Files it touches */
  files?: string[]
  /** The steps before it */
  context?: string[]
  /** The steps that wait for it */
  holds?: string[]
  /** What the person changed or said */
  note?: string
}

export const KIND_LABEL: Record<GateKind, string> = {
  tool: 'Tool call',
  file: 'File change',
  agent: 'Sub-agent',
  message: 'Message',
}

export const INPUT_LABEL: Record<GateKind, string> = {
  tool: 'Arguments',
  file: 'Changes',
  agent: 'Prompt',
  message: 'Message',
}

/** In the decided list */
export const DECISION_LABEL: Record<GateDecision, string> = {
  approved: 'Approved',
  edited: 'Approved with changes',
  rejected: 'Stopped the run',
}

/** On the card as it leaves the stack */
export const STAMP_LABEL: Record<GateDecision, string> = {
  approved: 'Approved',
  edited: 'Approved with changes',
  rejected: 'Rejected',
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('')
}

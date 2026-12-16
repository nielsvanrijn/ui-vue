/** A logo: an Iconify icon on a small tile, in the brand colour */
export interface TreeLogo {
  icon: string
  color?: string
}

/** A marked part of a consequence – it explains itself on hover, focus or F */
export interface DecisionFlag {
  text: string
  note: string
  source?: string
}

/** One consequence line: plain text, or parts with flags in between */
export type DecisionText = string | (string | DecisionFlag)[]

export interface DecisionFollowUp {
  question: string
  options: DecisionOption[]
}

export interface DecisionOption {
  label: string
  /** Logo of the tool the branch runs with */
  icon?: TreeLogo
  /** What the branch leads to, one line each */
  effects?: DecisionText[]
  /** Logos of the systems it touches */
  apps?: TreeLogo[]
  /** The agent's own preference */
  pick?: boolean
  /** A follow-up question this branch leads to (one level deep) */
  next?: DecisionFollowUp
}

export interface Decision {
  id: string
  question: string
  context?: string
  agent: string
  model?: string
  icon?: TreeLogo
  risk?: 'high' | 'medium' | 'low'
  options: DecisionOption[]
}

export type DecisionChoice =
  | { index: number, option: DecisionOption, then?: { index: number, option: DecisionOption } }
  | { other: string }

export interface DecisionTreeHandle {
  /** Lights a branch as if pointed at; null clears it */
  hover: (index: number | null) => void
  /** Picks a branch – or, once a branch with a follow-up is picked, a follow-up option */
  choose: (index: number) => void
  setOther: (text: string) => void
  send: () => void
  next: () => void
  previous: () => void
  /** Shows the note of the next flagged consequence */
  peek: () => void
}

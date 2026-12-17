export type GuardrailIcon = 'requests' | 'input' | 'pii' | 'tool' | 'output' | 'delivered'
export type GuardrailTone = 'blue' | 'pink' | 'purple' | 'orange' | 'yellow' | 'green' | 'gray'

export interface GuardrailExample {
  id: string
  /** What came through – keep secrets out of it, `match` marks the part that was caught */
  text: string
  /** The caught part of `text`; highlighted in the stage's color */
  match?: string
  /** Shown instead of `match` – a masked value */
  replace?: string
  /** Why it was caught – "Over the €500 limit" */
  rule?: string
  /** When – "40s ago" */
  at?: string
  /** Show `text` in a monospace font, e.g. a tool call */
  code?: boolean
  /** Iconify name for the logo tile – the tool a blocked call wanted */
  logo?: string
  /** CSS color for the logo */
  logoColor?: string
  /** Label of the card's button – "Allow once", "Override" */
  action?: string
  /** The action was taken */
  resolved?: boolean
}

export interface GuardrailPart {
  id: string
  label: string
  value: number
  note?: string
}

export interface GuardrailStage {
  id: string
  label: string
  /** What the stage checks – "Prompt injection, jailbreak" */
  hint?: string
  passed: number
  blocked?: number
  changed?: number
  /** Word for blocked – "denied", "rejected"; default "blocked" */
  verb?: string
  /** Word for changed – default "redacted" */
  changedVerb?: string
  tone?: GuardrailTone
  icon?: GuardrailIcon
  examples?: GuardrailExample[]
  parts?: GuardrailPart[]
}

export const ICONS: Record<GuardrailIcon, string> = {
  requests: 'i-hugeicons-inbox-download',
  input: 'i-hugeicons-security-check',
  pii: 'i-hugeicons-view-off-slash',
  tool: 'i-hugeicons-wrench-01',
  output: 'i-hugeicons-comment-block-01',
  delivered: 'i-hugeicons-checkmark-circle-02',
}

const ORDER: GuardrailIcon[] = ['requests', 'input', 'pii', 'tool', 'output', 'delivered']
const TONE_OF: Record<GuardrailIcon, GuardrailTone> = { requests: 'blue', input: 'pink', pii: 'purple', tool: 'orange', output: 'yellow', delivered: 'green' }

/** The glyph by position: the first is requests, the last delivered, the middle ones in order */
export function iconAt(i: number, count: number): GuardrailIcon {
  if (i === 0) return 'requests'
  if (i === count - 1) return 'delivered'
  return ORDER[Math.min(i, 4)]!
}

export function toneOf(stage: GuardrailStage, i: number, count: number): GuardrailTone {
  return stage.tone ?? TONE_OF[stage.icon ?? iconAt(i, count)]
}

export const fmt = (n: number) => Math.round(n).toLocaleString('en-US')

/** One decimal, without a trailing .0 */
export function pct(part: number, whole: number) {
  if (!whole) return '0%'
  return `${(Math.round((part / whole) * 1000) / 10).toString()}%`
}

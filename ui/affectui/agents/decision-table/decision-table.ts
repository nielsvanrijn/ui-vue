export type DecisionValue = string | number | boolean | null | undefined
export type DecisionTone = 'ok' | 'warn' | 'bad' | 'info'
export type HitPolicy = 'U' | 'F' | 'P' | 'A' | 'C'

/** A logo: an Iconify icon in the brand colour */
export interface DecisionLogo {
  icon: string
  color?: string
}

export interface DecisionInput {
  id: string
  label: string
  type?: 'number' | 'string' | 'boolean' | (string & {})
  /** Turns a request's value into its chip text */
  format?: (value: DecisionValue) => string
  /** Weight of the column against the others – default 1 */
  width?: number
}

export interface DecisionOutput {
  id: string
  label: string
  width?: number
}

export type DecisionCell = string | { text: string, tone?: DecisionTone, logo?: DecisionLogo }

export interface DecisionRule {
  id: string
  /** Input id → DMN condition; a missing one is "-", anything */
  when: Record<string, string>
  then: Record<string, DecisionCell>
  note?: string
}

export interface DecisionRequest {
  id: string
  name: string
  photo?: string
  /** Shown when there is no photo */
  initials?: string
  color?: string
  source?: { name: string, logo?: DecisionLogo }
  detail?: string
  values: Record<string, DecisionValue>
}

export const HIT_POLICY: Record<HitPolicy, string> = { U: 'Unique', F: 'First', P: 'Priority', A: 'Any', C: 'Collect' }

/** Splits on commas outside quotes and brackets */
function splitList(s: string) {
  const out: string[] = []
  let depth = 0
  let quote = false
  let cur = ''
  for (const ch of s) {
    if (ch === '"') quote = !quote
    if (!quote && (ch === '(' || ch === '[')) depth++
    if (!quote && (ch === ')' || ch === ']')) depth--
    if (ch === ',' && !quote && depth <= 0) {
      out.push(cur.trim())
      cur = ''
    }
    else {
      cur += ch
    }
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

function literal(s: string): DecisionValue {
  const t = s.trim()
  if (/^".*"$/.test(t)) return t.slice(1, -1)
  if (t === 'true' || t === 'false') return t === 'true'
  if (t !== '' && !Number.isNaN(Number(t))) return Number(t)
  return t
}

function test(part: string, v: DecisionValue): boolean {
  const p = part.trim()
  const range = p.match(/^([[\]()])\s*(.+?)\s*\.\.\s*(.+?)\s*([[\]()])$/)
  if (range) {
    const n = Number(v)
    const lo = Number(literal(range[2]!))
    const hi = Number(literal(range[3]!))
    const loOk = range[1] === '[' ? n >= lo : n > lo
    const hiOk = range[4] === ']' ? n <= hi : n < hi
    return loOk && hiOk
  }
  const cmp = p.match(/^(<=|>=|<|>|=|!=)\s*(.+)$/)
  if (cmp) {
    const target = literal(cmp[2]!)
    const a = typeof target === 'number' ? Number(v) : v
    switch (cmp[1]) {
      case '<': return (a as number) < (target as number)
      case '<=': return (a as number) <= (target as number)
      case '>': return (a as number) > (target as number)
      case '>=': return (a as number) >= (target as number)
      case '!=': return a !== target
      default: return a === target
    }
  }
  const target = literal(p)
  return typeof target === 'number' ? Number(v) === target : v === target
}

/** Evaluates a DMN unary test against a value – null when the value is unknown */
export function evaluate(condition: string | undefined, v: DecisionValue): boolean | null {
  const c = (condition ?? '-').trim()
  if (c === '' || c === '-') return true
  if (v === undefined || v === null || v === '') return null
  const not = c.match(/^not\s*\((.*)\)$/)
  if (not) return !splitList(not[1]!).some(p => test(p, v))
  return splitList(c).some(p => test(p, v))
}

/** How a condition reads in a cell: string lists become chips, operators get their symbols */
export function describe(condition: string | undefined): { chips?: string[], text: string, not?: boolean } {
  const c = (condition ?? '-').trim()
  if (c === '' || c === '-') return { text: '–' }
  const not = c.match(/^not\s*\((.*)\)$/)
  const body = not ? not[1]! : c
  const parts = splitList(body)
  if (parts.every(p => /^".*"$/.test(p))) return { chips: parts.map(p => p.slice(1, -1)), text: parts.join(', '), not: !!not }
  const text = body.replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/!=/g, '≠')
  return { text: not ? `not ${text}` : text }
}

export function cellText(cell: DecisionCell | undefined) {
  if (cell == null) return ''
  return typeof cell === 'string' ? cell : cell.text
}

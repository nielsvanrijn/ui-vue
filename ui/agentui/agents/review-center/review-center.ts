import type { InjectionKey, Ref } from 'vue'


export type ReviewRisk = 'high' | 'medium' | 'low'
export type ReviewFilter = 'all' | 'high' | 'unsure'
export type ReviewOrder = 'risk' | 'oldest' | 'given'
export type ReviewDecision = 'approved' | 'rejected'

/** A span the agent is unsure about – marked in the proposal, its note shows on hover, focus or F */
export interface ReviewFlag { text: string, note: string, source?: string }
/** Plain text, or text with flagged spans */
export type ReviewText = string | (string | ReviewFlag)[]

export interface ReviewField { label: string, value: ReviewText }
export interface ReviewSource {
  label: string
  /** Iconify name; a paperclip when left out */
  icon?: string
  /** CSS color for a mono icon */
  color?: string
  href?: string
}
export interface ReviewFile {
  path: string
  added?: number
  removed?: number
  /** A unified diff of this file – lines start with " ", "+", "-" or "@@" */
  diff?: ReviewText
  /** The first line number when the diff has no @@ header */
  start?: number
}
export interface ReviewStep {
  title: ReviewText
  tool?: string
  /** Iconify name before the tool */
  icon?: string
  /** CSS color for a mono icon */
  color?: string
  detail?: string
}

export interface ReviewItem {
  id: string
  title: string
  agent: string
  model?: string
  /** Iconify name for the agent's tile */
  icon?: string
  type: string
  risk: ReviewRisk
  /** 0–1 */
  confidence: number
  /** Epoch ms when it started waiting */
  createdAt: number
  reasoning?: string
  fields?: ReviewField[]
  body?: ReviewText
  bodyLabel?: string
  format?: 'text' | 'code'
  files?: ReviewFile[]
  steps?: ReviewStep[]
  sources?: ReviewSource[]
}

export interface ReviewResult {
  decision: ReviewDecision
  reason?: string
  /** The edited body – only when the reviewer changed it */
  text?: string
  /** The edited fields by label – only when the reviewer changed them */
  fields?: Record<string, string>
}

export const RISK_RANK: Record<ReviewRisk, number> = { high: 0, medium: 1, low: 2 }

export function plain(t: ReviewText | undefined): string {
  if (t == null) return ''
  return typeof t === 'string' ? t : t.map(p => (typeof p === 'string' ? p : p.text)).join('')
}

export function flagsOf(t: ReviewText | undefined): ReviewFlag[] {
  return t == null || typeof t === 'string' ? [] : t.filter((p): p is ReviewFlag => typeof p !== 'string')
}

export function waited(ms: number) {
  const m = Math.floor(ms / 60_000)
  if (m < 1) return { short: 'now', long: 'just in' }
  if (m < 60) return { short: `${m}m`, long: `waiting ${m}m` }
  const h = Math.floor(m / 60)
  if (h < 24) return { short: `${h}h`, long: `waiting ${h}h` }
  return { short: `${Math.floor(h / 24)}d`, long: `waiting ${Math.floor(h / 24)}d` }
}

/** "late" past the SLA, "warn" from 75% of it */
export function urgency(ms: number, sla: number): 'late' | 'warn' | undefined {
  if (ms >= sla) return 'late'
  if (ms >= sla * 0.75) return 'warn'
}

/* ---------- Diffs ---------- */

/** A run of text inside a line: plain, a syntax token, or a flagged span (its index among the text's flags) */
export interface Seg { text: string, tone?: 'kw' | 'fn' | 'str' | 'com', flag?: number }
export interface DiffLine { kind: 'ctx' | 'add' | 'del' | 'hunk', num?: number, segs: Seg[] }

const KEYWORDS = new Set([
  'const', 'let', 'var', 'await', 'async', 'return', 'if', 'else', 'for', 'while', 'function', 'new', 'import', 'from',
  'export', 'default', 'class', 'true', 'false', 'null', 'undefined', 'throw', 'try', 'catch', 'JSON', 'typeof', 'in', 'of',
  'SELECT', 'ALTER', 'TABLE', 'ADD', 'COLUMN', 'UPDATE', 'SET', 'DROP', 'INSERT', 'INTO', 'VALUES', 'WHERE', 'CREATE',
  'INDEX', 'FROM', 'NOT', 'NULL', 'DEFAULT', 'AND', 'OR',
])

/** A light tint: keywords, called names, strings and comments */
export function tint(text: string): Seg[] {
  const out: Seg[] = []
  const re = /(\/\/.*$|--\s.*$|#\s.*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`)|([A-Za-z_$][\w$]*)(?=\s*\()|([A-Za-z_$][\w$]*)/g
  let last = 0
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const tone: Seg['tone'] = m[1] ? 'com' : m[2] ? 'str' : m[3] ? (KEYWORDS.has(m[3]) ? 'kw' : 'fn') : m[4] && KEYWORDS.has(m[4]) ? 'kw' : undefined
    if (!tone) continue
    if (m.index > last) out.push({ text: text.slice(last, m.index) })
    out.push({ text: m[0], tone })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out
}

/** Splits text with flags into lines of segments, keeping each flag's index */
export function linesOf(t: ReviewText | undefined): Seg[][] {
  const lines: Seg[][] = [[]]
  let f = 0
  for (const part of t == null ? [] : typeof t === 'string' ? [t] : t) {
    const isFlag = typeof part !== 'string'
    const text = isFlag ? part.text : part
    const flag = isFlag ? f++ : undefined
    text.split('\n').forEach((chunk, i) => {
      if (i > 0) lines.push([])
      if (chunk) lines[lines.length - 1]!.push({ text: chunk, flag })
    })
  }
  return lines
}

function stripFirst(segs: Seg[], n: number): Seg[] {
  const out = segs.map(s => ({ ...s }))
  while (n > 0 && out.length) {
    const s = out[0]!
    const cut = Math.min(n, s.text.length)
    s.text = s.text.slice(cut)
    n -= cut
    if (!s.text) out.shift()
  }
  return out
}

/** A unified diff with old and new line numbers: deleted lines carry the old number, the rest the new one */
export function parseDiff(t: ReviewText | undefined, start = 1): DiffLine[] {
  let oldN = start
  let newN = start
  const out: DiffLine[] = []
  for (const segs of linesOf(t)) {
    const raw = segs.map(s => s.text).join('')
    if (raw.startsWith('@@')) {
      const m = /-(\d+)(?:,\d+)?\s+\+(\d+)/.exec(raw)
      if (m) {
        oldN = +m[1]! || 1
        newN = +m[2]! || 1
      }
      out.push({ kind: 'hunk', segs: [{ text: raw }] })
      continue
    }
    const sign = raw[0]
    const kind = sign === '+' ? 'add' : sign === '-' ? 'del' : 'ctx'
    const body = stripFirst(segs, sign === '+' || sign === '-' || sign === ' ' ? 1 : 0)
    const tinted = body.flatMap(s => (s.flag == null ? tint(s.text) : [s]))
    out.push({ kind, num: kind === 'del' ? oldN++ : (kind === 'add' ? newN++ : (oldN++, newN++)), segs: tinted })
  }
  while (out.length && out[out.length - 1]!.kind === 'ctx' && !out[out.length - 1]!.segs.length) out.pop()
  return out
}

/* ---------- Edits ---------- */

/** Word-level diff of an edit, for showing what the reviewer changed */
export function changes(before: string, after: string): { text: string, ins?: boolean }[] {
  const a = before.split(/(\s+)/)
  const b = after.split(/(\s+)/)
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!)
  }
  const out: { text: string, ins?: boolean }[] = []
  let i = 0
  let j = 0
  const push = (text: string, ins?: boolean) => {
    const last = out[out.length - 1]
    if (last && !!last.ins === !!ins) last.text += text
    else out.push({ text, ins })
  }
  while (j < b.length) {
    if (i < a.length && a[i] === b[j]) {
      push(b[j]!)
      i++
      j++
    }
    else if (i < a.length && dp[i + 1]![j]! >= dp[i]![j + 1]!) i++
    else push(b[j++]!, !/^\s*$/.test(b[j - 1]!))
  }
  return out
}

/* ---------- Flag context ---------- */

export interface FlagContext {
  /** Key of the flag whose note is open */
  active: Ref<string | null>
  noteId: string
  register: (key: string, el: Element | null) => void
  show: (key: string) => void
  hide: (key: string) => void
}
export const FLAGS: InjectionKey<FlagContext> = Symbol('review-center-flags')

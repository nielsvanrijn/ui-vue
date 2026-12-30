export type CallKind = 'llm' | 'tool'
export type NetworkStatus = 'queued' | 'running' | 'done' | 'failed'

export interface NetworkAttempt {
  /** ms from the start of the run */
  start: number
  duration: number
  code?: number | string
  error?: string
}

export interface NetworkCall {
  id: string
  /** The model for LLM calls, the tool's full name for tool calls */
  name: string
  /** What it was for */
  detail?: string
  kind: CallKind
  status: NetworkStatus
  /** Agent id */
  agent: string
  /** ms from the start of the run */
  start: number
  /** Leave out while it runs */
  end?: number
  /** Queued ms and the wait for the first token – the rest is streaming or tool exec */
  phases?: { queued?: number, waiting?: number }
  tokensIn?: number
  tokensOut?: number
  bytes?: number
  /** HTTP status or exit code */
  code?: number | string
  /** Iconify name – or use the `icon` slot */
  icon?: string
  request?: unknown
  response?: unknown
  error?: string
  /** Earlier attempts, oldest first */
  retries?: NetworkAttempt[]
}

export interface NetworkAgent {
  id: string
  name: string
  color?: string
}

export type Filter = 'all' | 'llm' | 'tool' | 'errors' | 'retries'
export type SortKey = 'name' | 'size' | 'time' | 'start'

export const AGENT_PALETTE = ['var(--ui-tcnc-a0)', 'var(--ui-tcnc-a1)', 'var(--ui-tcnc-a2)', 'var(--ui-tcnc-a3)', 'var(--ui-tcnc-a4)', 'var(--ui-tcnc-a5)']
// Which cells of the 3×3 pixel mark are lit (reading order, top-left first), per agent in order
export const MARKS = [0b000111111, 0b111111101, 0b101101010, 0b101111010, 0b111000111, 0b010111111]

/** 182.4K, 2.4B */
export function shortCount(n: number) {
  const trim = (x: number) => String(Number(x.toFixed(1)))
  if (n >= 1e9) return `${trim(n / 1e9)}B`
  if (n >= 1e6) return `${trim(n / 1e6)}M`
  if (n >= 1e3) return `${trim(n / 1e3)}K`
  return String(Math.round(n))
}

/** 312 B, 24.8 KB, 990 TB */
export function shortBytes(n: number) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  let v = n
  while (v >= 1000 && i < units.length - 1) { v /= 1000; i++ }
  return `${i === 0 ? Math.round(v) : v >= 100 ? Math.round(v) : Number(v.toFixed(1))} ${units[i]}`
}

/** 600ms, 7.4s, 12s, 1m 08s */
export function shortTime(ms: number) {
  if (ms < 1000) return `${Math.max(0, Math.round(ms))}ms`
  if (ms < 10_000) return `${(ms / 1000).toFixed(1)}s`
  if (ms < 60_000) return `${Math.round(ms / 1000)}s`
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
}

/** Clock for the footer: 1m 08s */
export function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
}

/** Tick label on the overview: 15s, 1m, 1m 15s */
export function tickLabel(ms: number) {
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}s`
  return s % 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s / 60}m`
}

export function body(v: unknown) {
  if (v === undefined) return ''
  if (typeof v === 'string') {
    try { return JSON.stringify(JSON.parse(v), null, 2) }
    catch { return v }
  }
  return JSON.stringify(v, null, 2)
}

/** Splits pretty JSON into tokens so keys can be tinted */
export function jsonTokens(text: string) {
  const out: { t: string, k?: 'key' | 'str' | 'num' | 'lit' }[] = []
  const re = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)|(true|false|null)/gi
  let last = 0
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ t: text.slice(last, m.index) })
    if (m[1]) {
      out.push({ t: m[1], k: m[2] ? 'key' : 'str' })
      if (m[2]) out.push({ t: m[2] })
    }
    else if (m[3]) out.push({ t: m[3], k: 'num' })
    else out.push({ t: m[4]!, k: 'lit' })
    last = re.lastIndex
  }
  if (last < text.length) out.push({ t: text.slice(last) })
  return out
}

export interface ToolCallsNetworkProps {
  calls: NetworkCall[]
  agents?: NetworkAgent[]
  /** The clock in ms from the start of the run */
  now?: number
  /** Epoch ms – without `now` the component keeps its own clock */
  startedAt?: number
  /** Defaults to true while a call is queued or running */
  live?: boolean
  /** The call whose details are open (v-model:open-id) */
  openId?: string | null
  defaultOpenId?: string | null
  /** Rows before the list scrolls */
  rows?: number
  /** Names the list for screen readers */
  title?: string
}

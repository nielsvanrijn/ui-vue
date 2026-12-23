import { h, type Component } from 'vue'

export type ToolMode = 'auto' | 'ask' | 'off'
export type CallStatus = 'running' | 'waiting' | 'done' | 'failed' | 'rejected'
export type CallRange = 'today' | '7d' | '30d'

export interface ToolCallsAgent {
  id: string
  name: string
  /** What it does, one line */
  task: string
  model: string
  /** Picks the model's mark */
  maker?: 'anthropic' | 'openai' | 'google'
}

export interface ToolCallsTool {
  id: string
  name: string
  /** The function the model calls */
  fn: string
  /** The app's own mark: an Iconify name or a component */
  logo?: string | Component
  /** Colour for a one-colour logo */
  color?: string
  /** Hugeicons glyph for tools without a logo */
  icon?: string
  /** The small tag, e.g. "Built-in · Browser" or "MCP · Notion" */
  source: string
  description: string
  mode?: ToolMode
  params?: { name: string, type: string, required?: boolean }[]
}

export interface ToolCall {
  id: string
  /** Tool id */
  tool: string
  /** Timestamp in ms */
  at: number
  ms?: number
  status: CallStatus
  input: Record<string, unknown>
  output?: string
  error?: string
  /** What the result added to the agent's context */
  tokens?: number
  run?: string
}

export type ToolCallsSelection = { kind: 'agent' | 'tool' | 'call', id: string }

/** A tool that is not connected yet, for the Connect tool picker */
export interface AvailableTool {
  id: string
  name: string
  logo?: string | Component
  color?: string
  icon?: string
  source: string
  description: string
  features: string[]
}

/* ---------- Logos without an Iconify match ---------- */

export const FolderLogo: Component = () => h('svg', { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true' }, [
  h('path', { d: 'M1.5 4.2c0-.94.76-1.7 1.7-1.7h2.9c.45 0 .88.18 1.2.5l.9.9h4.6c.94 0 1.7.76 1.7 1.7v.4h-13z', fill: '#3b9df0' }),
  h('path', { d: 'M1.5 5.6h13v6.7c0 .94-.76 1.7-1.7 1.7H3.2c-.94 0-1.7-.76-1.7-1.7z', fill: '#5cb8fa' }),
])

export const StripeLogo: Component = () => h('svg', { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true' }, [
  h('rect', { width: 16, height: 16, rx: 3.5, fill: '#635bff' }),
  h('path', { fill: '#fff', transform: 'translate(3.6 3.4) scale(0.38)', d: 'M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409c0-.831.683-1.305 1.901-1.305c2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0C9.667 0 7.589.654 6.104 1.872C4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219c2.585.92 3.445 1.574 3.445 2.583c0 .98-.84 1.545-2.354 1.545c-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813c1.664-1.305 2.525-3.236 2.525-5.732c0-4.128-2.524-5.851-6.594-7.305z' }),
])

export const MAKER_MARK: Record<string, { icon: string, color?: string }> = {
  anthropic: { icon: 'i-simple-icons-claude', color: '#d97757' },
  openai: { icon: 'i-simple-icons-openai' },
  google: { icon: 'i-logos-google-gemini-icon' },
}

/* ---------- Formatting ---------- */

export function fmtMs(ms: number) {
  if (ms < 1000) return `${Math.round(ms)}ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0).replace(/\.0$/, '')}s`
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`
}
/** Counting up: one decimal, so it visibly runs */
export function fmtRunning(ms: number) {
  return ms < 1000 ? '0s' : `${(ms / 1000).toFixed(1)}s`
}
export function fmtTokens(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K` : String(n)
}
export function fmtClock(at: number) {
  const d = new Date(at)
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map(n => String(n).padStart(2, '0')).join(':')
}
export function ago(at: number, now: number) {
  const s = Math.max(0, Math.round((now - at) / 1000))
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86_400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86_400)}d ago`
}
/** key="value" pairs, as in the table */
export function inputLine(input: Record<string, unknown>) {
  return Object.entries(input).map(([k, v]) => `${k}=${typeof v === 'string' ? `"${v}"` : JSON.stringify(v)}`).join(' ')
}
/** The input's main value, for short lists */
export function inputGist(input: Record<string, unknown>) {
  const v = input.text ?? input.query ?? input.url ?? input.title ?? input.path ?? Object.values(input)[0]
  return typeof v === 'string' ? v : JSON.stringify(v)
}
export function rangeStart(range: CallRange, now: number) {
  if (range === 'today') {
    const d = new Date(now)
    d.setHours(0, 0, 0, 0)
    return d.getTime()
  }
  return now - (range === '7d' ? 7 : 30) * 86_400_000
}

export const RANGES: { value: CallRange, label: string, short: string }[] = [
  { value: 'today', label: 'Today', short: 'today' },
  { value: '7d', label: 'Last 7 days', short: 'in the last 7 days' },
  { value: '30d', label: 'Last 30 days', short: 'in the last 30 days' },
]

/* ---------- Sample ---------- */

const day = (d: number, hh: number, mm: number, ss = 0) => new Date(2026, 10, 19 - d, hh, mm, ss).getTime()

/** Today, 09:41 */
export const SAMPLE_NOW = day(0, 9, 41)

export const SAMPLE_AGENT: ToolCallsAgent = {
  id: 'ops',
  name: 'Ops agent',
  task: 'Watches failed payments, finds out why and keeps #ops posted',
  model: 'Sonnet 5.5',
  maker: 'anthropic',
}

export const SAMPLE_OTHER_AGENTS = [
  { id: 'research', name: 'Research agent', note: '5 tools · idle' },
  { id: 'support', name: 'Support agent', note: '7 tools · idle' },
]

export const SAMPLE_TOOLS: ToolCallsTool[] = [
  { id: 'web', name: 'Web', fn: 'web_search', logo: 'i-logos-chrome', source: 'Built-in · Browser', description: 'Searches the web and reads the pages it finds', params: [{ name: 'query', type: 'string' }, { name: 'url', type: 'string' }] },
  { id: 'files', name: 'Files', fn: 'read_file', logo: FolderLogo, source: 'Workspace', description: 'Reads and lists the files in the team\'s workspace', params: [{ name: 'path', type: 'string', required: true }] },
  { id: 'notion', name: 'Notion', fn: 'search_pages', logo: 'i-logos-notion-icon', source: 'MCP · Notion', description: 'Finds answers in the help center\'s articles', params: [{ name: 'query', type: 'string', required: true }, { name: 'top_k', type: 'number' }] },
  { id: 'stripe', name: 'Stripe', fn: 'get_payment', logo: StripeLogo, source: 'API · Stripe', description: 'Looks up a payment, its customer and why it failed', params: [{ name: 'payment_id', type: 'string', required: true }] },
  { id: 'linear', name: 'Linear', fn: 'create_issue', logo: 'i-simple-icons-linear', color: '#5e6ad2', source: 'API · Linear', description: 'Opens an issue for the team that owns the problem', params: [{ name: 'title', type: 'string', required: true }, { name: 'team', type: 'string', required: true }, { name: 'priority', type: 'string' }] },
  { id: 'slack', name: 'Slack', fn: 'post_message', logo: 'i-logos-slack-icon', source: 'API · Slack', description: 'Posts a message to a channel', mode: 'ask', params: [{ name: 'channel', type: 'string', required: true }, { name: 'text', type: 'string', required: true }] },
  { id: 'gmail', name: 'Gmail', fn: 'send_email', logo: 'i-logos-google-gmail', source: 'API · Gmail', description: 'Emails a customer about their payment', mode: 'off', params: [{ name: 'to', type: 'string', required: true }, { name: 'subject', type: 'string', required: true }, { name: 'body', type: 'string', required: true }] },
]

export const SAMPLE_AVAILABLE: AvailableTool[] = [
  { id: 'github', name: 'GitHub', logo: 'i-simple-icons-github', source: 'API · GitHub', description: 'Searches code and reads pull requests and issues', features: ['Search code across repos', 'Read pull requests', 'Comment on issues'] },
  { id: 'drive', name: 'Google Drive', logo: 'i-logos-google-drive', source: 'API · Google Drive', description: 'Finds and reads the team\'s docs and sheets', features: ['Search docs and sheets', 'Read a file', 'List a folder'] },
  { id: 'postgres', name: 'Postgres', logo: 'i-logos-postgresql', source: 'Database', description: 'Runs read-only queries against the payments database', features: ['Read-only SQL', 'List tables', 'Explain a query'] },
]

const RUN = 'run_8f3a2c'
const OLD = 'run_7d10e4'

export function sampleCalls(running: boolean): ToolCall[] {
  return [
    running
      ? { id: 'c15', tool: 'web', at: day(0, 9, 40, 58), status: 'running', input: { query: 'commerzbank card payments declined today' }, run: RUN }
      : { id: 'c15', tool: 'web', at: day(0, 9, 40, 58), ms: 4420, status: 'done', input: { query: 'commerzbank card payments declined today' }, output: WEB_RESULT, tokens: 1840, run: RUN },
    { id: 'c14', tool: 'slack', at: day(0, 9, 40, 22), status: 'waiting', input: { channel: '#ops', text: 'Card payments from DE fail since 09:12 – 41 so far, almost all do_not_honor from one issuer. LIN-482 is open.' }, run: RUN },
    { id: 'c13', tool: 'files', at: day(0, 9, 40, 8), ms: 420, status: 'done', input: { path: 'exports/failed-payments-2026-11-19.csv' }, output: '41 rows · 39 with decline_code do_not_honor · 38 from issuer BIN 4155 51', tokens: 2100, run: RUN },
    { id: 'c12', tool: 'linear', at: day(0, 9, 39, 50), ms: 820, status: 'done', input: { title: 'Card payments from DE failing since 09:12', team: 'Payments', priority: 'High' }, output: 'LIN-482 created and assigned to Payments', tokens: 140, run: RUN },
    { id: 'c11', tool: 'stripe', at: day(0, 9, 39, 20), ms: 640, status: 'done', input: { payment_id: 'pi_3QK8xL2eZvKYlo2C1' }, output: 'requires_payment_method · card_declined (do_not_honor) · Visa ending 4417, issued by Commerzbank', tokens: 410, run: RUN },
    { id: 'c10', tool: 'stripe', at: day(0, 9, 38, 55), ms: 380, status: 'failed', input: { payment_id: 'pi_3QK8xL2eZvKYl' }, error: 'resource_missing: No such payment_intent: \'pi_3QK8xL2eZvKYl\'. The id looks cut off.', tokens: 60, run: RUN },
    { id: 'c9', tool: 'notion', at: day(0, 9, 38, 20), ms: 920, status: 'done', input: { query: 'card declined do_not_honor', top_k: 3 }, output: '3 articles · "Issuer declines (do_not_honor)", "When a bank is down", "Talking to customers about declines"', tokens: 1200, run: RUN },
    { id: 'c8', tool: 'files', at: day(0, 9, 36, 50), ms: 180, status: 'done', input: { path: 'runbooks/issuer-outage.md' }, output: 'Runbook: check the issuer\'s status page, open an issue for Payments, post in #ops, don\'t email customers yet.', tokens: 860, run: RUN },
    { id: 'c7', tool: 'web', at: day(0, 9, 36, 0), ms: 1900, status: 'done', input: { url: 'https://status.stripe.com' }, output: 'All systems operational', tokens: 940, run: RUN },
    { id: 'c6', tool: 'web', at: day(0, 9, 35, 20), ms: 2300, status: 'done', input: { query: 'commerzbank card outage today' }, output: '5 results · no official statement yet; two forum threads about declined cards this morning', tokens: 1800, run: RUN },
    { id: 'c5', tool: 'web', at: day(0, 9, 34, 40), ms: 15_000, status: 'failed', input: { url: 'https://www.commerzbank.de/status' }, error: 'Timed out after 15s – the page didn\'t answer.', tokens: 0, run: RUN },
    { id: 'c4', tool: 'slack', at: day(0, 9, 19), status: 'rejected', input: { channel: '#general', text: 'Heads up: payments are down' }, run: OLD },
    { id: 'c3', tool: 'linear', at: day(0, 8, 53), ms: 760, status: 'done', input: { title: 'Refund for order 10482 failed twice', team: 'Support', priority: 'Medium' }, output: 'LIN-477 created and assigned to Support', tokens: 130, run: OLD },
    { id: 'c2', tool: 'notion', at: day(0, 8, 29), ms: 880, status: 'done', input: { query: 'refund failed insufficient funds', top_k: 3 }, output: '2 articles · "Refunds that bounce", "Balance and payouts"', tokens: 980, run: OLD },
    { id: 'c1', tool: 'stripe', at: day(0, 8, 11), ms: 640, status: 'done', input: { payment_id: 're_3QK2bA2eZvKYlo2R7' }, output: 'refund failed · insufficient_funds on the platform balance', tokens: 310, run: OLD },
    // Older days, for the 7 and 30 day ranges
    { id: 'o4', tool: 'web', at: day(2, 15, 12), ms: 2100, status: 'done', input: { query: 'sepa direct debit returns spike' }, output: '6 results', tokens: 1500, run: 'run_5be019' },
    { id: 'o3', tool: 'stripe', at: day(2, 15, 10), ms: 590, status: 'done', input: { payment_id: 'pi_3QJ1uK2eZvKYlo0A2' }, output: 'succeeded', tokens: 300, run: 'run_5be019' },
    { id: 'o2', tool: 'slack', at: day(5, 11, 4), ms: 450, status: 'done', input: { channel: '#ops', text: 'SEPA returns are back to normal.' }, output: 'Posted to #ops', tokens: 40, run: 'run_41ac7d' },
    { id: 'o1', tool: 'gmail', at: day(12, 10, 30), ms: 980, status: 'failed', input: { to: 'customer@example.com', subject: 'Your payment', body: '…' }, error: 'Gmail was paused for this agent.', tokens: 0, run: 'run_2f9e60' },
  ]
}

const WEB_RESULT = '5 results – Downdetector shows a spike since 09:05, a post from Commerzbank support'

/** What the sample agent does next: each starts a call that finishes after `ms` */
export const SAMPLE_STEPS: Omit<ToolCall, 'id' | 'at' | 'run'>[] = [
  { tool: 'web', ms: 2700, status: 'done', input: { url: 'https://allestoerungen.de/stoerung/commerzbank/' }, output: 'Reports since 09:05 – mostly card payments and the app', tokens: 1100 },
  { tool: 'files', ms: 1300, status: 'done', input: { path: 'exports/failed-payments-last-15-min.csv' }, output: '10 rows – Commerzbank 9, ING 1', tokens: 410 },
  { tool: 'notion', ms: 1800, status: 'done', input: { query: 'reply template issuer outage', top_k: 2 }, output: '1 article – When the customer\'s bank is down', tokens: 760 },
  { tool: 'stripe', ms: 1300, status: 'failed', input: { payment_id: 'pi_3QK9a7L2eZvKYlo2D4' }, error: '429 – Rate limited, try again in 20s', tokens: 50 },
  { tool: 'stripe', ms: 1700, status: 'done', input: { payment_id: 'pi_3QK9a7L2eZvKYlo2D4' }, output: 'Declined by the issuer – do_not_honor · Commerzbank', tokens: 400 },
  { tool: 'linear', ms: 1900, status: 'done', input: { title: 'Pause card retries for Commerzbank until they recover', team: 'Payments', priority: 'High' }, output: 'LIN-483 created and assigned to Payments', tokens: 140 },
  { tool: 'slack', status: 'done', input: { channel: '#ops', text: 'Update: still only Commerzbank (93% of failures). Their status page is down too – watching.' } },
  { tool: 'web', ms: 3100, status: 'done', input: { query: 'commerzbank störung kartenzahlung' }, output: '5 results – Commerzbank confirms a fault with card payments', tokens: 1600 },
]
export const SAMPLE_FIRST_DONE = { ms: 4420, output: WEB_RESULT, tokens: 1840 }

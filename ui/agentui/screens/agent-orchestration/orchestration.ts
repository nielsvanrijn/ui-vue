import type { ContextBlock } from '../../agents/context-map/ContextMap.vue'

export type AoStatus = 'queued' | 'running' | 'waiting' | 'done' | 'failed' | 'stopped'
export type AoMaker = 'anthropic' | 'openai' | 'google'
export type AoTab = 'Trace' | 'Tokens & cost' | 'Events'
export type AoRunAction = 'start' | 'pause' | 'resume' | 'stop' | 'restart'
export type AoAnswer = 'approve' | 'reject'

export interface AoTask {
  title: string
  /** Id of the tool the task calls */
  tool?: string
  /** What came back, e.g. "5 parts, 1 owner each" */
  result?: string
  /** Tokens of the LLM call before the tool */
  tokens?: number
  /** Length of the LLM call in ms */
  llm?: number
  /** Length of the tool call in ms */
  ms?: number
  status?: 'queued' | 'running' | 'done' | 'failed'
}

export interface AoAgent {
  id: string
  /** The agent that started it – the one without a parent is the orchestrator */
  parent?: string
  name: string
  role: string
  task: string
  model: string
  maker?: AoMaker
  /** Iconify name that replaces the maker's logo */
  mark?: string
  /** Tool ids, shown as tiles on the card */
  tools?: string[]
  status: AoStatus
  /** ms from the start of the run */
  start?: number
  end?: number
  tokensIn?: number
  tokensOut?: number
  tokensCached?: number
  /** Its own cost in $ – the branch is summed up */
  cost?: number
  /** Per second, while it runs */
  rate?: { tokens: number, cost: number }
  /** What a waiting agent asks you */
  ask?: string
  /** What failed */
  error?: string
  /** The agent it retries */
  retryOf?: string
  tasks?: AoTask[]
  /** Its context window; made up from the tasks when left out */
  context?: { limit?: number, blocks: ContextBlock[] }
}

export interface AoTool { id: string, label: string, icon: string }

/** An agent's figures at the clock's moment */
export interface AoFigures {
  /** Time it took or takes so far; null while queued */
  ms: number | null
  tokensIn?: number
  tokensOut?: number
  tokensCached?: number
  cost?: number
  /** Its own cost plus everything it started */
  branch?: number
}

export interface AoSpan {
  id: string
  agent: string
  name: string
  kind: 'agent' | 'llm' | 'tool'
  start: number
  end?: number
  status: 'running' | 'done' | 'failed' | 'waiting'
  detail?: string
}

export interface AoEvent {
  id: string
  /** ms from the start of the run – it shows once the clock gets there */
  at: number
  agent: string
  type: 'start' | 'handoff' | 'tool' | 'approval' | 'error' | 'retry' | 'done'
  text: string
}

export interface AoLabels { start?: string, pause?: string, resume?: string, stop?: string, restart?: string }

export const STATUS_LABEL: Record<AoStatus, string> = {
  queued: 'Queued',
  running: 'Running',
  waiting: 'Needs you',
  done: 'Done',
  failed: 'Failed',
  stopped: 'Stopped',
}

export const STATUS_ICON: Record<AoStatus, string> = {
  queued: 'i-hugeicons-dashed-line-circle',
  running: '',
  waiting: 'i-hugeicons-clock-01',
  done: 'i-hugeicons-tick-02',
  failed: 'i-hugeicons-alert-02',
  stopped: 'i-hugeicons-stop',
}

export const EVENT_LABEL: Record<AoEvent['type'], string> = {
  start: 'Start',
  handoff: 'Handoff',
  tool: 'Tool call',
  approval: 'Approval',
  error: 'Error',
  retry: 'Retry',
  done: 'Done',
}

export const EVENT_ICON: Record<AoEvent['type'], string> = {
  start: 'i-hugeicons-play-circle',
  handoff: 'i-hugeicons-user-switch',
  tool: 'i-hugeicons-note-01',
  approval: 'i-hugeicons-clock-01',
  error: 'i-hugeicons-alert-02',
  retry: 'i-hugeicons-refresh',
  done: 'i-hugeicons-tick-02',
}

export const MAKER_ICON: Record<AoMaker, string> = {
  anthropic: 'i-logos-claude-icon',
  google: 'i-logos-google-gemini-icon',
  openai: 'i-simple-icons-openai',
}
/** Gemini's logo is a stack of blurs: as a picture the browser draws them once, not in every copy */
export const iconMode = (icon: string) => (icon === MAKER_ICON.google ? 'css' as const : undefined)

// --- Formatting

/** 900, 4.1K, 1.2M – a figure that was left out shows "–" */
export function tok(n: number | undefined | null) {
  if (n == null || Number.isNaN(n)) return '–'
  const v = Math.round(n)
  if (v < 1000) return String(v)
  if (v < 1_000_000) return `${(v / 1000).toFixed(1)}K`
  return `${(v / 1_000_000).toFixed(1)}M`
}

export const money = (n: number | undefined | null) => (n == null ? '–' : `$${n.toFixed(2)}`)
const pad = (n: number) => String(n).padStart(2, '0')

/** 140ms, 7.1s, 41s, 1m 05s, 2h 03m, 1d 3h */
export function dur(ms: number | undefined | null) {
  if (ms == null) return '–'
  if (ms < 1000) return `${Math.round(ms)}ms`
  if (ms < 9950) return `${(ms / 1000).toFixed(1)}s`
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${pad(s % 60)}s`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ${pad(m % 60)}m`
  return `${Math.floor(h / 24)}d ${h % 24}h`
}

/** 01:37 – the run's clock */
export function clock(ms: number) {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  return h ? `${h}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${pad(Math.floor(s / 60))}:${pad(s % 60)}`
}

/** Axis labels: 0s, 15s, 1m, 1m 15s, 1h */
export function axisLabel(s: number) {
  if (s < 60) return `${+s.toFixed(1)}s`
  if (s < 3600) return s % 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${s / 60}m`
  if (s < 86400) return s % 3600 ? `${Math.floor(s / 3600)}h ${Math.round((s % 3600) / 60)}m` : `${s / 3600}h`
  return `${Math.floor(s / 86400)}d${s % 86400 ? ` ${Math.round((s % 86400) / 3600)}h` : ''}`
}

const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400]
/** A round axis in seconds that fits the run, at most `room` steps */
export function niceAxis(sec: number, room = 8) {
  const want = Math.max(sec, 1) * 1.15
  const step = STEPS.find(s => want / s <= room) ?? 86400 * Math.ceil(want / 86400 / room)
  return { step, max: Math.ceil(want / step) * step }
}

// --- Tree

export interface AoNode {
  agent: AoAgent
  depth: number
  parent?: AoNode
  children: AoNode[]
  /** Place among the agents with the same parent, from 1 */
  pos: number
  x: number
  y: number
}

export const CARD_W = 240
export const CARD_H = 110
const INDENT = 28
const ROW = 150
const LEVEL2 = 183
const COL_GAP = 20

/** The orchestrator on top, its agents in columns below, every column a branch that steps right per level */
export function layoutTree(agents: AoAgent[]) {
  const byId = new Map(agents.map(a => [a.id, a]))
  const nodes = new Map<string, AoNode>()
  for (const a of agents) nodes.set(a.id, { agent: a, depth: 0, children: [], pos: 1, x: 0, y: 0 })
  const roots: AoNode[] = []
  for (const a of agents) {
    const n = nodes.get(a.id)!
    const p = a.parent && byId.has(a.parent) ? nodes.get(a.parent) : undefined
    if (p) {
      n.parent = p
      p.children.push(n)
      n.pos = p.children.length
    }
    else roots.push(n)
  }
  const root = roots[0]
  const order: AoNode[] = []
  if (!root) return { root: undefined, nodes, order, width: 0, height: 0 }
  const height = (n: AoNode): number => n.children.reduce((m, c) => Math.max(m, 1 + height(c)), 0)
  let x = 0
  let bottom = CARD_H
  order.push(root)
  for (const col of root.children) {
    let row = 0
    const walk = (n: AoNode, d: number) => {
      n.depth = d + 1
      n.x = x + INDENT * d
      n.y = LEVEL2 + ROW * row++
      bottom = Math.max(bottom, n.y + CARD_H)
      order.push(n)
      n.children.forEach(c => walk(c, d + 1))
    }
    walk(col, 0)
    x += CARD_W + INDENT * height(col) + COL_GAP
  }
  const width = Math.max(CARD_W, x - COL_GAP)
  root.x = (width - CARD_W) / 2
  root.y = 0
  // Orphans beyond the first root sit in a last column
  for (const extra of roots.slice(1)) {
    extra.x = width + COL_GAP
    extra.y = 0
    order.push(extra)
  }
  return { root, nodes, order, width, height: bottom }
}

/** SVG path from a parent's card to a child's */
export function linkPath(p: AoNode, c: AoNode) {
  if (!p.parent) {
    const sx = p.x + CARD_W / 2
    const sy = p.y + CARD_H
    const ex = c.x + CARD_W / 2
    const by = sy + 21
    const dx = ex - sx
    const r = Math.min(10, Math.abs(dx) / 2)
    const s = Math.sign(dx)
    if (!dx) return `M${sx} ${sy}V${c.y - 1}`
    return `M${sx} ${sy}V${by - r}Q${sx} ${by} ${sx + s * r} ${by}H${ex - s * r}Q${ex} ${by} ${ex} ${by + r}V${c.y - 1}`
  }
  const lx = p.x + 18
  const sy = p.y + CARD_H - 1
  const cy = c.y + 23
  return `M${lx} ${sy}V${cy - 10}Q${lx} ${cy} ${lx + 10} ${cy}H${c.x}`
}
export function dotOf(n: AoNode) {
  return n.parent ? { x: n.x + 18, y: n.y + CARD_H - 1 } : { x: n.x + CARD_W / 2, y: n.y + CARD_H }
}

// --- Spans

/** The trace's calls, made up from an agent's tasks: an LLM call, then the tool call, per task */
export function spansFromTasks(a: AoAgent, now: number, tools: Map<string, AoTool>): AoSpan[] {
  if (a.start == null || a.status === 'queued' || !a.tasks?.length) return []
  const end = a.end ?? now
  const parts: { name: string, kind: 'llm' | 'tool', len: number, detail?: string, task: AoTask }[] = []
  for (const t of a.tasks) {
    if (t.status === 'queued') continue
    if (t.llm) parts.push({ name: a.model, kind: 'llm', len: t.llm, detail: t.tokens != null ? `${tok(t.tokens)} tokens` : undefined, task: t })
    if (t.tool && t.ms != null) parts.push({ name: tools.get(t.tool)?.label ?? t.tool, kind: 'tool', len: t.ms, detail: t.title, task: t })
  }
  const sum = parts.reduce((s, p) => s + p.len, 0)
  // Finished agents fill their bar; live ones lay their calls out as they come
  const k = a.end != null && sum > 0 && (a.status === 'done' || a.status === 'failed') ? (a.end - a.start) / sum : 1
  const out: AoSpan[] = []
  let t = a.start
  parts.forEach((p, i) => {
    if (t >= end) return
    const s = t
    let e = Math.min(end, t + p.len * k)
    const last = i === parts.length - 1
    const live = a.end == null && (e >= end || (last && a.status === 'running'))
    if (live && a.status === 'running') e = end
    t = s + p.len * k
    out.push({
      id: `${a.id}-${i}`,
      agent: a.id,
      name: p.name,
      kind: p.kind,
      start: s,
      end: live && a.status === 'running' ? undefined : e,
      status: live && a.status === 'running' ? 'running' : p.task.status === 'failed' && (last || p.kind === 'tool') ? 'failed' : 'done',
      detail: p.detail,
    })
  })
  return out
}

// --- Context

const CONTEXT_LIMIT: Record<AoMaker, number> = { anthropic: 128_000, openai: 128_000, google: 1_000_000 }

/** A plausible context window from the agent's tasks */
export function contextOf(a: AoAgent): { limit: number, blocks: ContextBlock[] } {
  if (a.context) return { limit: a.context.limit ?? CONTEXT_LIMIT[a.maker ?? 'anthropic'], blocks: a.context.blocks }
  const blocks: ContextBlock[] = [
    { id: 'system', label: 'System prompt', kind: 'system', tokens: 2400 },
    { id: 'tools', label: 'Tools', kind: 'tools', tokens: 700 + 700 * (a.tools?.length ?? 0) },
    { id: 'brief', label: 'Brief', kind: 'memory', tokens: 3200 },
  ]
  if (a.status !== 'queued') {
    a.tasks?.forEach((t, i) => {
      if (t.status === 'queued' || !t.tokens) return
      blocks.push({ id: `t${i}`, label: t.result ?? t.title, kind: 'result', tokens: Math.round(t.tokens * 0.94), detail: t.title })
    })
    blocks.push({ id: 'chat', label: 'Conversation', kind: 'chat', tokens: Math.round((a.tokensOut ?? 1000) * 1.1) })
  }
  return { limit: CONTEXT_LIMIT[a.maker ?? 'anthropic'], blocks }
}

// --- Sample: a market report run, 94 s in

export const SAMPLE_TOOLS: AoTool[] = [
  { id: 'handoff', label: 'Handoff', icon: 'i-hugeicons-user-switch' },
  { id: 'docs', label: 'Docs', icon: 'i-hugeicons-note-01' },
  { id: 'slack', label: 'Slack', icon: 'i-hugeicons-message-01' },
  { id: 'web', label: 'Web search', icon: 'i-hugeicons-globe-02' },
  { id: 'browser', label: 'Browser', icon: 'i-hugeicons-link-01' },
  { id: 'python', label: 'Python', icon: 'i-hugeicons-source-code' },
  { id: 'sql', label: 'SQL', icon: 'i-hugeicons-database-01' },
  { id: 'filings', label: 'Filings API', icon: 'i-hugeicons-file-01' },
  { id: 'charts', label: 'Charts', icon: 'i-hugeicons-chart-01' },
  { id: 'citations', label: 'Citations', icon: 'i-hugeicons-quote-down' },
]

const S = 1000
export const SAMPLE_AGENTS: AoAgent[] = [
  {
    id: 'orch', name: 'Orchestrator', role: 'Orchestrator', task: 'Write the Q4 market report on European e-bike makers',
    model: 'Opus 5.5', maker: 'anthropic', tools: ['handoff', 'docs', 'slack'], status: 'running', start: 0,
    tokensIn: 38_681, tokensOut: 6279, tokensCached: 22_100, cost: 0.62, rate: { tokens: 46, cost: 0.0004 },
    tasks: [
      { title: 'Split the brief into five parts', tool: 'docs', result: '5 parts, 1 owner each', tokens: 4100, llm: 18 * S, ms: 900 },
      { title: 'Start the Researcher', tool: 'handoff', result: 'Brief handed over', tokens: 1200, llm: 10 * S, ms: 140 },
      { title: 'Start the Data analyst', tool: 'handoff', result: 'Brief handed over', tokens: 1100, llm: 9.8 * S, ms: 160 },
      { title: 'Start the Writer with the findings', tool: 'handoff', result: 'Brief handed over', tokens: 6800, llm: 25 * S, ms: 180 },
      { title: 'Start the Fact-checker', tool: 'handoff', result: '58 claims to check', tokens: 3900, llm: 17 * S, ms: 150 },
      { title: 'Post progress to #market-research', tool: 'slack', tokens: 900, llm: 9.3 * S, ms: 60 * S, status: 'running' },
    ],
  },
  {
    id: 'research', parent: 'orch', name: 'Researcher', role: 'Research', task: 'Find what each maker sold, at what price, and why',
    model: 'Sonnet 5.5', maker: 'anthropic', tools: ['docs', 'web'], status: 'done', start: 1.2 * S, end: 41.8 * S,
    tokensIn: 52_300, tokensOut: 7900, tokensCached: 18_400, cost: 0.27,
    tasks: [
      { title: 'Find the twelve largest makers', tool: 'web', result: '12 makers', tokens: 6200, llm: 7 * S, ms: 700 },
      { title: 'Merge what both scouts found', tool: 'docs', result: '41 sources', tokens: 21_400, llm: 23 * S, ms: 1800 },
      { title: 'Write the findings doc', tool: 'docs', result: 'Findings doc ready', tokens: 4200, llm: 7.5 * S, ms: 600 },
    ],
  },
  {
    id: 'search', parent: 'research', name: 'Web search', role: 'Research', task: 'Find 2025 sales figures for the twelve largest makers',
    model: 'Gemini 3.8 Flash', maker: 'google', tools: ['web'], status: 'done', start: 2.4 * S, end: 14.6 * S,
    tokensIn: 21_800, tokensOut: 2100, tokensCached: 4000, cost: 0.02,
    tasks: [
      { title: 'Search 2025 sales per maker', tool: 'web', result: '48 results', tokens: 2100, llm: 2.8 * S, ms: 1400 },
      { title: 'Search price lists and press', tool: 'web', result: '36 results', tokens: 1800, llm: 2.6 * S, ms: 1200 },
      { title: 'Pick the 18 best sources', result: '18 sources', tokens: 1500, llm: 3.5 * S },
    ],
  },
  {
    id: 'reader', parent: 'search', name: 'Page reader', role: 'Research', task: 'Read the 18 best sources in full and pull the numbers',
    model: 'Gemini 3.8 Flash', maker: 'google', tools: ['browser'], status: 'done', start: 6.1 * S, end: 13.2 * S,
    tokensIn: 64_200, tokensOut: 3300, tokensCached: 0, cost: 0.04,
    tasks: [
      { title: 'Read the 18 sources', tool: 'browser', result: '18 pages read', tokens: 1600, llm: 1.3 * S, ms: 1200 },
      { title: 'Pull the numbers', tool: 'browser', result: '212 figures', tokens: 1300, llm: 1.4 * S, ms: 1200 },
    ],
  },
  {
    id: 'competitors', parent: 'research', name: 'Competitor scan', role: 'Research', task: 'Compare price, range and channels across nine makers',
    model: 'GPT-6 Mini', maker: 'openai', tools: ['web', 'browser'], status: 'done', start: 3 * S, end: 39 * S,
    tokensIn: 33_600, tokensOut: 5400, tokensCached: 9200, cost: 0.05,
    tasks: [
      { title: 'Search each maker\'s range', tool: 'web', result: '9 makers', tokens: 3800, llm: 9.2 * S, ms: 2100 },
      { title: 'Open the makers\' shops', tool: 'browser', result: '9 shops read', tokens: 4400, llm: 12 * S, ms: 3400 },
      { title: 'Compare price, range and channels', result: 'Comparison table', tokens: 3100, llm: 8 * S },
    ],
  },
  {
    id: 'pricing', parent: 'competitors', name: 'Pricing scraper', role: 'Research', task: 'Collect list prices for 64 models from the makers\' shops',
    model: 'Gemini 3.8 Flash', maker: 'google', tools: ['browser', 'python'], status: 'done', start: 5.2 * S, end: 21.7 * S,
    tokensIn: 41_900, tokensOut: 2600, tokensCached: 0, cost: 0.03,
    tasks: [
      { title: 'List the 64 models', tool: 'browser', result: '64 product pages', tokens: 900, llm: 1.5 * S, ms: 3000 },
      { title: 'Read the list prices', tool: 'python', result: '61 prices parsed', tokens: 1300, llm: 3.7 * S, ms: 6200 },
      { title: 'Note what is missing', tool: 'python', result: '3 missing', tokens: 400, llm: 0.5 * S, ms: 600 },
    ],
  },
  {
    id: 'analyst', parent: 'orch', name: 'Data analyst', role: 'Analysis', task: 'Size the market and model its growth up to 2028',
    model: 'GPT-6 Sol', maker: 'openai', tools: ['sql', 'python', 'docs'], status: 'done', start: 12.8 * S, end: 71.6 * S,
    tokensIn: 47_100, tokensOut: 8600, tokensCached: 20_300, cost: 0.31,
    tasks: [
      { title: 'Load the sales table', tool: 'sql', result: '1,240 rows', tokens: 6200, llm: 14.5 * S, ms: 1400 },
      { title: 'Model growth up to 2028', tool: 'python', result: '3 scenarios', tokens: 9800, llm: 23 * S, ms: 4700 },
      { title: 'Write up the numbers', tool: 'docs', result: 'Numbers doc', tokens: 4100, llm: 12.8 * S, ms: 800 },
    ],
  },
  {
    id: 'filings', parent: 'analyst', name: 'Filings reader', role: 'Analysis', task: 'Pull revenue and margins from seven annual reports',
    model: 'Sonnet 5.5', maker: 'anthropic', tools: ['filings', 'python'], status: 'done', start: 13.4 * S, end: 33.4 * S,
    tokensIn: 88_400, tokensOut: 4100, tokensCached: 12_000, cost: 0.19,
    tasks: [
      { title: 'Fetch seven annual reports', tool: 'filings', result: '7 reports', tokens: 2200, llm: 4 * S, ms: 3500 },
      { title: 'Pull revenue and margins', tool: 'python', result: '7 makers', tokens: 3100, llm: 9 * S, ms: 2400 },
    ],
  },
  {
    id: 'sizing', parent: 'analyst', name: 'Market sizing', role: 'Analysis', task: 'Estimate the 2025 market size for each country',
    model: 'GPT-6 Mini', maker: 'openai', tools: ['sql', 'python'], status: 'done', start: 33 * S, end: 58 * S,
    tokensIn: 26_700, tokensOut: 3800, tokensCached: 8800, cost: 0.04,
    tasks: [
      { title: 'Query sales by country', tool: 'sql', result: '14 countries', tokens: 1800, llm: 6 * S, ms: 1500 },
      { title: 'Estimate each market', tool: 'python', result: '€11.8B in 2025', tokens: 2600, llm: 12 * S, ms: 4500 },
    ],
  },
  {
    id: 'charts', parent: 'analyst', name: 'Chart builder', role: 'Analysis', task: 'Draw the six charts for the report',
    model: 'Sonnet 5.5', maker: 'anthropic', tools: ['charts', 'python'], status: 'done', start: 59 * S, end: 70 * S,
    tokensIn: 14_300, tokensOut: 5200, tokensCached: 6100, cost: 0.08,
    tasks: [
      { title: 'Draw the six charts', tool: 'charts', result: '6 charts', tokens: 2900, llm: 5.5 * S, ms: 3000 },
      { title: 'Export them for the report', tool: 'python', result: 'PNG and SVG', tokens: 900, llm: 1.6 * S, ms: 900 },
    ],
  },
  {
    id: 'writer', parent: 'orch', name: 'Writer', role: 'Writing', task: 'Draft the report from the findings and the charts',
    model: 'Opus 5.5', maker: 'anthropic', tools: ['docs', 'handoff', 'citations'], status: 'waiting', start: 44 * S,
    tokensIn: 29_800, tokensOut: 3900, tokensCached: 15_600, cost: 0.34,
    ask: 'Quote two paywalled analyst reports in section 3? Both are licensed for internal use only.',
    tasks: [
      { title: 'Read the findings doc', tool: 'docs', result: 'Findings read', tokens: 16_400, llm: 37 * S, ms: 900 },
      { title: 'Agree the outline', tool: 'handoff', result: 'Outline agreed', tokens: 2800, llm: 11 * S, ms: 300 },
    ],
  },
  {
    id: 'outline', parent: 'writer', name: 'Outline', role: 'Writing', task: 'Outline six sections and the executive summary',
    model: 'Sonnet 5.5', maker: 'anthropic', tools: ['docs'], status: 'done', start: 45 * S, end: 52.7 * S,
    tokensIn: 12_100, tokensOut: 2400, tokensCached: 6000, cost: 0.05,
    tasks: [
      { title: 'Outline six sections', tool: 'docs', result: '6 sections', tokens: 1600, llm: 4.8 * S, ms: 400 },
      { title: 'Plan the executive summary', result: '5 key points', tokens: 900, llm: 2.5 * S },
    ],
  },
  {
    id: 'drafter', parent: 'writer', name: 'Section drafter', role: 'Writing', task: 'Write sections 1–6 with a citation for every number',
    model: 'Sonnet 5.5', maker: 'anthropic', tools: ['docs', 'citations'], status: 'queued',
    tasks: [
      { title: 'Write sections 1–6', tool: 'docs', status: 'queued' },
      { title: 'Add a citation for every number', tool: 'citations', status: 'queued' },
    ],
  },
  {
    id: 'checker', parent: 'orch', name: 'Fact-checker', role: 'Review', task: 'Check every number and quote in the findings',
    model: 'Sonnet 5.5', maker: 'anthropic', tools: ['docs', 'handoff', 'citations'], status: 'running', start: 72 * S,
    tokensIn: 18_400, tokensOut: 2000, tokensCached: 9700, cost: 0.09, rate: { tokens: 120, cost: 0.0008 },
    tasks: [
      { title: 'Collect the claims', tool: 'docs', result: '58 claims', tokens: 3100, llm: 4 * S, ms: 600 },
      { title: 'Hand the claims to Claim check', tool: 'handoff', result: 'Claim check started', tokens: 1100, llm: 1.2 * S, ms: 200 },
      { title: 'Retry the claims that are left', tool: 'handoff', result: '17 claims retried', tokens: 1300, llm: 5 * S, ms: 200 },
      { title: 'Check the quotes', tool: 'citations', tokens: 1600, llm: 6 * S, ms: 30 * S, status: 'running' },
    ],
  },
  {
    id: 'claims', parent: 'checker', name: 'Claim check', role: 'Review', task: 'Check 58 claims against their sources',
    model: 'GPT-6 Mini', maker: 'openai', tools: ['web', 'filings'], status: 'failed', start: 73 * S, end: 81.5 * S,
    tokensIn: 22_400, tokensOut: 2600, tokensCached: 0, cost: 0.03,
    error: 'HTTP 429 – rate limited after 41 of 58 claims',
    tasks: [
      { title: 'Check claims 1–41', tool: 'filings', result: '41 checked, 2 off', tokens: 1700, llm: 2.1 * S, ms: 4300 },
      { title: 'Check claims 42–58', tool: 'web', result: 'HTTP 429', tokens: 600, llm: 0.4 * S, ms: 1000, status: 'failed' },
    ],
  },
  {
    id: 'retry', parent: 'checker', name: 'Claim check · retry', role: 'Review · Retry', task: 'Check the 17 claims that are left, with backoff',
    model: 'GPT-6 Mini', maker: 'openai', tools: ['web', 'filings', 'citations'], status: 'running', start: 83 * S, retryOf: 'claims',
    tokensIn: 7300, tokensOut: 923, tokensCached: 4100, cost: 0.01, rate: { tokens: 110, cost: 0.0006 },
    tasks: [
      { title: 'Check claims 42–50', tool: 'filings', result: '9 confirmed', tokens: 900, llm: 1.5 * S, ms: 3000 },
      { title: 'Check claims 51–54', tool: 'filings', result: '4 confirmed', tokens: 600, llm: 1 * S, ms: 2600 },
      { title: 'Check claims 55–58', tool: 'filings', tokens: 400, llm: 1.2 * S, ms: 30 * S, status: 'running' },
    ],
  },
  {
    id: 'reviewer', parent: 'orch', name: 'Reviewer', role: 'Review', task: 'Read the draft end to end and sign it off',
    model: 'Opus 5.5', maker: 'anthropic', tools: ['docs'], status: 'queued',
    tasks: [
      { title: 'Read the draft end to end', tool: 'docs', status: 'queued' },
      { title: 'Sign the report off', status: 'queued' },
    ],
  },
]

const ev = (id: number, sec: number, agent: string, type: AoEvent['type'], text: string): AoEvent => ({ id: `e${id}`, at: sec * S, agent, type, text })
export const SAMPLE_EVENTS: AoEvent[] = [
  ev(1, 0, 'orch', 'start', 'Run started from the brief “Q4 market report”'),
  ev(2, 1, 'orch', 'handoff', 'Handed research to Researcher'),
  ev(3, 2, 'research', 'handoff', 'Started Web search and Competitor scan'),
  ev(4, 5, 'competitors', 'handoff', 'Started Pricing scraper for 64 models'),
  ev(5, 6, 'search', 'handoff', 'Started Page reader on 18 sources'),
  ev(6, 12, 'orch', 'handoff', 'Handed the numbers to Data analyst'),
  ev(7, 13, 'filings', 'tool', 'Filings API · fetched 7 annual reports'),
  ev(8, 21, 'pricing', 'done', '64 prices collected, 3 missing'),
  ev(9, 33, 'filings', 'done', 'Revenue and margins for 7 makers'),
  ev(10, 41, 'research', 'done', 'Findings doc ready – 41 sources'),
  ev(11, 44, 'orch', 'handoff', 'Handed the findings to Writer'),
  ev(12, 52, 'outline', 'done', 'Outline with 6 sections'),
  ev(13, 58, 'sizing', 'done', 'Market size €11.8B in 2025'),
  ev(14, 61, 'writer', 'approval', 'Asks to quote two paywalled reports'),
  ev(15, 70, 'charts', 'done', '6 charts drawn'),
  ev(16, 72, 'orch', 'handoff', 'Handed 58 claims to Fact-checker'),
  ev(17, 78, 'claims', 'tool', 'Filings API · 2 claims are off by more than 5%'),
  ev(18, 81, 'claims', 'error', 'HTTP 429 – rate limited after 41 of 58 claims'),
  ev(19, 83, 'checker', 'retry', 'Retrying the 17 claims that are left, with backoff'),
  ev(20, 90, 'retry', 'tool', 'Filings API · claims 42–50 confirmed'),
  ev(21, 99, 'retry', 'tool', 'Filings API · claims 51–54 confirmed'),
  ev(22, 108, 'checker', 'tool', 'Citations · 12 quotes matched to their sources'),
  ev(23, 117, 'retry', 'tool', 'Filings API · claims 55–58 confirmed'),
  ev(24, 129, 'orch', 'tool', 'Slack · progress posted to #market-research'),
]

/** The first is the open run: its note follows the run's state ("Live · started 09:41") */
export const SAMPLE_RUNS = [
  { id: 'run_8f3a2c', when: 'started 09:41', live: true },
  { id: 'run_7d10e4', when: 'Yesterday · Done in 4m 12s' },
  { id: 'run_6b92a1', when: 'Nov 3 · Failed' },
]
export const SAMPLE_PROJECTS = ['Market research', 'Support triage', 'Code review']

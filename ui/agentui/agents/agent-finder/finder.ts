export type FinderStatus = 'running' | 'waiting' | 'failed' | 'done' | 'idle'
export type FinderView = 'icons' | 'list'
export type FinderAction = 'open' | 'info' | 'quick-look' | 'pause' | 'start' | 'restart' | 'duplicate' | 'copy-id' | 'retry' | 'copy-request' | 'copy-response' | 'remove'

export interface FinderFile {
  id: string
  name: string
  /** Defaults to the name's extension */
  type?: string
  /** Iconify name of the tool's logo */
  logo?: string
  /** e.g. "github.search_code" */
  tool?: string
  detail?: string
  size?: string
  duration?: string
  updated?: string
  failed?: boolean
  request?: string
  response?: string
}

export interface FinderAgent {
  id: string
  name: string
  status?: FinderStatus
  model?: string
  /** Iconify name of the model maker's logo */
  logo?: string
  task?: string
  tokens?: number
  cost?: number
  updated?: string
  /** 0–1 – the bar under a running agent's folder; without it the bar shimmers */
  progress?: number
  children?: FinderAgent[]
  files?: FinderFile[]
}

export type FinderItem =
  | { kind: 'agent', id: string, name: string, agent: FinderAgent, parent: FinderAgent | null }
  | { kind: 'file', id: string, name: string, file: FinderFile, agent: FinderAgent }

export const STATUS_LABEL: Record<FinderStatus, string> = { running: 'Running', waiting: 'Waiting', failed: 'Failed', done: 'Done', idle: 'Idle' }
export const STATUS_DOT: Record<FinderStatus, string> = {
  running: 'bg-[#0a84ff]',
  waiting: 'bg-[#ff9f0a]',
  failed: 'bg-[#ff453a]',
  done: 'bg-[#30d158]',
  idle: '',
}

const TYPE_NAME: Record<string, string> = {
  json: 'JSON file', log: 'Log file', pdf: 'PDF document', md: 'Markdown file', txt: 'Text file', csv: 'CSV file', html: 'HTML page', diff: 'Diff', png: 'PNG image', ts: 'TypeScript file', yml: 'YAML file',
}

export function extOf(file: FinderFile) {
  return (file.type ?? file.name.split('.').pop() ?? '').toLowerCase()
}
export function typeName(file: FinderFile) {
  const ext = extOf(file)
  return TYPE_NAME[ext] ?? `${ext.toUpperCase()} file`
}

export function contentsOf(agent: FinderAgent | null, roots: FinderAgent[]): FinderItem[] {
  if (!agent) return roots.map(a => ({ kind: 'agent', id: a.id, name: a.name, agent: a, parent: null }))
  return [
    ...(agent.children ?? []).map(a => ({ kind: 'agent' as const, id: a.id, name: a.name, agent: a, parent: agent })),
    ...(agent.files ?? []).map(f => ({ kind: 'file' as const, id: f.id, name: f.name, file: f, agent })),
  ]
}

export function walk(roots: FinderAgent[], parent: FinderAgent | null = null): FinderItem[] {
  return roots.flatMap(a => [
    { kind: 'agent' as const, id: a.id, name: a.name, agent: a, parent },
    ...walk(a.children ?? [], a),
    ...(a.files ?? []).map(f => ({ kind: 'file' as const, id: f.id, name: f.name, file: f, agent: a })),
  ])
}

export function findAgent(roots: FinderAgent[], id: string | null): FinderAgent | null {
  if (!id) return null
  for (const a of roots) {
    if (a.id === id) return a
    const hit = findAgent(a.children ?? [], id)
    if (hit) return hit
  }
  return null
}

export function pathTo(roots: FinderAgent[], id: string | null, trail: FinderAgent[] = []): FinderAgent[] {
  if (!id) return []
  for (const a of roots) {
    if (a.id === id) return [...trail, a]
    const hit = pathTo(a.children ?? [], id, [...trail, a])
    if (hit.length) return hit
  }
  return []
}

export function summary(agent: FinderAgent) {
  const subs = agent.children?.length ?? 0
  const docs = agent.files?.length ?? 0
  const parts = []
  if (subs) parts.push(`${subs} ${subs === 1 ? 'subagent' : 'subagents'}`)
  if (docs) parts.push(`${docs} ${docs === 1 ? 'document' : 'documents'}`)
  return parts.join(', ') || 'Empty'
}

export function countAll(roots: FinderAgent[]) {
  const items = walk(roots)
  const agents = items.filter(i => i.kind === 'agent') as Extract<FinderItem, { kind: 'agent' }>[]
  const files = items.filter(i => i.kind === 'file') as Extract<FinderItem, { kind: 'file' }>[]
  return {
    agents: agents.length,
    running: agents.filter(a => a.agent.status === 'running').length,
    calls: files.length,
    failed: files.filter(f => f.file.failed).length,
    tokens: agents.reduce((t, a) => t + (a.agent.tokens ?? 0), 0),
    cost: agents.reduce((t, a) => t + (a.agent.cost ?? 0), 0),
  }
}

/** 2.4B in tight columns, the full number elsewhere */
export function shortNumber(n: number) {
  if (n < 100_000) return n.toLocaleString('en-US')
  if (n < 1e6) return `${Math.round(n / 1000)}K`
  if (n < 1e9) return `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M`
  return `${(n / 1e9).toFixed(1).replace(/\.0$/, '')}B`
}

export function seedCells(seed: string) {
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  const on = Array.from({ length: 9 }, (_, i) => ((h >>> i) & 1) === 1)
  for (let i = 0; on.filter(Boolean).length < 5; i += 2) on[i % 9] = true
  return on
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  }
  catch {
    // Not allowed here – nothing to copy to
  }
}

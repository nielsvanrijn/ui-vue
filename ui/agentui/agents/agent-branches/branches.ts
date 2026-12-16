export interface BranchAgent {
  id: string
  name: string
  /** The agent that started it – the one without a parent is the lead */
  parent?: string
  /** Seconds into the run it forks off */
  start?: number
  /** When it is back – the end of its last task by default */
  end?: number
  /** Any CSS color; the palette in turn when left out */
  tone?: string
  /** Tokens it starts with */
  base?: number
  /** Tokens of the summary it hands back to its parent */
  summary?: number
  /** Its 3×3 mark row by row, e.g. '000111101' – from the id by default */
  mark?: string
}

export interface BranchTask {
  id: string
  agent: string
  label: string
  /** Seconds into the run */
  start: number
  end: number
  failed?: boolean
  /** Iconify name of the tool it used */
  tool?: string
  /** Tokens it reads into the agent's context */
  tokens?: number
}

export const LEAD_TONE = '#0190fe'
export const PALETTE = ['#a651f0', '#13b3a0', '#f28a2e', '#ee3e9e', '#5fc88a', '#0ea5e9']

/** 2k, 119k, 1.3M */
export function tokens(n: number) {
  if (!Number.isFinite(n) || n <= 0) return '0'
  if (n < 1000) return String(Math.round(n))
  if (n < 1_000_000) return `${Math.round(n / 1000)}k`
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
}

export function clock(s: number) {
  const t = Math.max(0, Math.floor(s))
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

export type Fork = { parent: string, at: number, join: number, agents: string[] }

/** Agents grouped into forks – same parent and start – with when each fork joins back */
export function forksOf(agents: BranchAgent[], endOf: (id: string) => number): Fork[] {
  const map = new Map<string, Fork>()
  for (const a of agents) {
    if (!a.parent) continue
    const at = a.start ?? 0
    const key = `${a.parent}@${at}`
    const f = map.get(key) ?? { parent: a.parent, at, join: at, agents: [] }
    f.agents.push(a.id)
    f.join = Math.max(f.join, endOf(a.id) + 0.8)
    map.set(key, f)
  }
  return [...map.values()].sort((a, b) => a.at - b.at)
}

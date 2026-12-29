import type { BadgeTone } from '../../data-display/badge/Badge.vue'

export interface PrPerson {
  /** "you" is the person looking */
  id: string
  name: string
  /** Picture; the initials when left out */
  avatar?: string
  /** Shows a pixel mark in place of a picture */
  agent?: boolean
  /** The colour of an agent's mark */
  color?: string
}

export interface PrChecks {
  passed: number
  total: number
  failed?: number
}

export interface PrReviewer {
  id: string
  /** Left out: still to come */
  verdict?: 'approved' | 'changes'
}

export interface PullRequest {
  id: string
  number: number
  title: string
  state: 'open' | 'draft' | 'merged' | 'closed'
  /** The id of who opened it */
  author: string
  branch: string
  /** The branch it goes into; the branch of another pull request makes a stack. Main when left out */
  base?: string
  label?: string
  checks?: PrChecks
  /** Ids, or ids with what they said */
  reviewers?: (string | PrReviewer)[]
  additions?: number
  deletions?: number
  /** As it shows, e.g. "12m" */
  updated: string
}

export const reviewersOf = (pr: PullRequest): PrReviewer[] => (pr.reviewers ?? []).map(r => (typeof r === 'string' ? { id: r } : r))

export type CheckState = 'passing' | 'failing' | 'running'
export function checkState(pr: PullRequest): CheckState | undefined {
  const c = pr.checks
  if (!c || !c.total) return undefined
  if (c.failed) return 'failing'
  return c.passed < c.total ? 'running' : 'passing'
}
export function checkText(pr: PullRequest) {
  const c = pr.checks
  const s = checkState(pr)
  if (!c || !s) return 'No checks yet'
  return s === 'failing' ? `${c.failed} failing` : s === 'running' ? `${c.passed}/${c.total}` : `${c.passed}/${c.total} passed`
}

export interface PrReview { label: string, tone: BadgeTone, icon: string, needsYou?: boolean }
/** Where the review stands: what you still have to do goes before what others said */
export function reviewOf(pr: PullRequest): PrReview {
  if (pr.state === 'draft') return { label: 'Draft', tone: 'neutral', icon: 'i-hugeicons-git-pull-request-draft' }
  if (pr.state === 'merged') return { label: 'Merged', tone: 'purple', icon: 'i-hugeicons-git-merge' }
  if (pr.state === 'closed') return { label: 'Closed', tone: 'neutral', icon: 'i-hugeicons-git-pull-request-closed' }
  const all = reviewersOf(pr)
  if (all.some(r => r.verdict === 'changes')) return { label: 'Changes requested', tone: 'danger', icon: 'i-hugeicons-pencil-edit-01' }
  if (all.some(r => r.id === 'you' && !r.verdict)) return { label: 'Needs you', tone: 'warning', icon: 'i-hugeicons-view', needsYou: true }
  if (all.some(r => r.verdict === 'approved')) return { label: 'Approved', tone: 'success', icon: 'i-hugeicons-tick-02' }
  return { label: 'Review required', tone: 'neutral', icon: 'i-hugeicons-clock-01' }
}

const LABEL_TONE: Record<string, BadgeTone> = { feature: 'info', refactor: 'purple', bug: 'danger' }
export const labelTone = (label: string) => LABEL_TONE[label] ?? 'neutral'

/* ---------- The graph ---------- */

export const ROW = 44
export const laneX = (lane: number) => 14 + lane * 16
export const MAIN_COLOR = '#0190fe'
const BRANCH_COLORS = ['#ee3e9e', '#a651f0', '#f28a2e', '#13b3a0']

export interface GraphNode {
  pr: PullRequest
  row: number
  /** 0 is main, 1 and 2 the branches beside it */
  lane: 0 | 1 | 2
  color: string
  /** Everything that starts from the same pull request on main */
  stack: string
  /** The row it joins; none for what sits on main */
  baseRow?: number
  baseLane?: number
  /** Shares the outer line with another branch, so its row names its base */
  crowded?: PullRequest
}

/** Puts every pull request above the one it builds on, and gives each its lane, from the bottom up */
export function layoutGraph(list: PullRequest[]): GraphNode[] {
  const byBranch = new Map(list.map(p => [p.branch, p]))
  const baseOf = (p: PullRequest) => {
    const b = p.base === undefined ? undefined : byBranch.get(p.base)
    return b === p ? undefined : b
  }
  const rows: PullRequest[] = []
  const placed = new Set<string>()
  const place = (p: PullRequest) => {
    if (placed.has(p.id)) return
    placed.add(p.id)
    for (const child of list) if (baseOf(child) === p) place(child)
    rows.push(p)
  }
  list.forEach(place)

  const nodes = new Map<string, GraphNode>()
  const taken: { lane: number, from: number, to: number }[] = []
  let hue = 0
  for (let row = rows.length - 1; row >= 0; row--) {
    const pr = rows[row]!
    const base = baseOf(pr)
    const under = base && nodes.get(base.id)
    if (!under) {
      nodes.set(pr.id, { pr, row, lane: 0, color: MAIN_COLOR, stack: pr.id })
      continue
    }
    const free = (lane: number) => !taken.some(t => t.lane === lane && t.from < under.row && t.to > row)
    const goesOn = under.lane > 0 && free(under.lane)
    const lane = goesOn ? under.lane : under.lane === 0 && free(1) ? 1 : 2
    const beside = goesOn ? [] : taken.filter(t => t.lane === lane && t.from < under.row && t.to > row)
    const crowded = beside.length > 0
    for (const t of beside) {
      const other = nodes.get(rows[t.from]!.id)!
      other.crowded ??= baseOf(other.pr)
    }
    taken.push({ lane, from: row, to: under.row })
    nodes.set(pr.id, {
      pr,
      row,
      lane,
      color: goesOn ? under.color : BRANCH_COLORS[hue++ % BRANCH_COLORS.length]!,
      stack: under.stack,
      baseRow: under.row,
      baseLane: under.lane,
      ...(crowded && { crowded: base }),
    })
  }
  return rows.map(p => nodes.get(p.id)!)
}

/** From the dot of the base up to its own dot, with this row's middle as y = 0 */
export function lanePath(n: GraphNode) {
  if (n.baseRow === undefined) return ''
  const x = laneX(n.lane)
  const to = laneX(n.baseLane ?? 0)
  const end = (n.baseRow - n.row) * ROW
  if (x === to) return `M${x} ${end}V0`
  const y = end - ROW / 2 + 7
  return `M${to} ${end}V${y + 6}Q${to} ${y} ${to + 6} ${y}H${x - 6}Q${x} ${y} ${x} ${y - 6}V0`
}

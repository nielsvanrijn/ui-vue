export type SwimLaneKind = 'person' | 'agent' | 'tool'
export type SwimStatus = 'queued' | 'active' | 'waiting' | 'done' | 'failed' | 'skipped'
export type SwimTaskKind = 'task' | 'gate' | 'start' | 'end'

export interface SwimLane {
  id: string
  name: string
  kind?: SwimLaneKind
  role?: string
  /** Iconify name of a tool's logo */
  logo?: string
  /** Any CSS color; defaults by position */
  color?: string
  description?: string
}

export interface SwimTask {
  id: string
  /** Id of the lane it sits in */
  lane: string
  title: string
  status?: SwimStatus
  kind?: SwimTaskKind
  /** The tasks that hand over to this one – by default the one before it; [] starts a new branch */
  after?: string[]
  duration?: string
  detail?: string
}

export const PALETTE = ['rgb(0 96 226 / 0.78)', '#a651f0', '#14b3f0', '#3fb872', '#f28a2e', '#ee3e9e', '#e8b000', '#8e8e93']

export const STATUS_LABEL: Record<SwimStatus, string> = {
  queued: 'Queued',
  active: 'Running',
  waiting: 'Waiting for you',
  done: 'Done',
  failed: 'Failed',
  skipped: 'Skipped',
}

export interface Placed {
  task: SwimTask
  kind: SwimTaskKind
  status: SwimStatus
  lane: number
  col: number
  after: string[]
}

/**
 * Cleans the tasks (unknown lanes, repeated ids and unknown handovers go) and gives each a column:
 * one past the furthest task that hands over to it. A loop is cut where it closes.
 */
export function place(lanes: SwimLane[], tasks: SwimTask[]): Placed[] {
  const laneIndex = new Map(lanes.map((l, i) => [l.id, i]))
  const seen = new Set<string>()
  const kept = tasks.filter((t) => {
    if (!laneIndex.has(t.lane) || seen.has(t.id)) return false
    seen.add(t.id)
    return true
  })
  const ids = new Set(kept.map(t => t.id))
  const after = new Map<string, string[]>()
  kept.forEach((t, i) => {
    const raw = t.after ?? (i > 0 ? [kept[i - 1]!.id] : [])
    after.set(t.id, raw.filter(a => ids.has(a) && a !== t.id))
  })
  const col = new Map<string, number>()
  const visiting = new Set<string>()
  const depth = (id: string): number => {
    if (col.has(id)) return col.get(id)!
    if (visiting.has(id)) return -1
    visiting.add(id)
    const prev = after.get(id) ?? []
    let d = 0
    const keep: string[] = []
    for (const p of prev) {
      const pd = depth(p)
      if (pd < 0) continue
      keep.push(p)
      d = Math.max(d, pd + 1)
    }
    after.set(id, keep)
    visiting.delete(id)
    col.set(id, d)
    return d
  }
  kept.forEach(t => depth(t.id))
  return kept.map(t => ({
    task: t,
    kind: t.kind ?? 'task',
    status: t.status ?? 'queued',
    lane: laneIndex.get(t.lane)!,
    col: col.get(t.id)!,
    after: after.get(t.id)!,
  }))
}

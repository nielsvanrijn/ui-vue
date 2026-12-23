import type { FleetAgent, FleetStatus } from '../../agents/agent-fleet/fleet'
import type { RecapKind } from '../../agents/agent-recap/recap'

export type MissionStatus = FleetStatus
export type MissionFilter = 'all' | 'running' | 'waiting' | 'failed'

export interface MissionAgent extends Omit<FleetAgent, 'children' | 'status'> {
  status: MissionStatus
  /** When it started waiting on you (epoch ms); the inbox counts from here, else from `started` */
  asked?: number
  children?: MissionAgent[]
}

export interface MissionEvent {
  id: string
  /** Id of the agent it belongs to */
  agent: string
  /** Epoch ms */
  at: number
  kind: RecapKind
  title: string
  detail?: string
  /** Iconify name */
  logo?: string
  /** Merged events – makes the peak taller */
  count?: number
}

export const FILTERS: { id: MissionFilter, label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'running', label: 'Running' },
  { id: 'waiting', label: 'Needs you' },
  { id: 'failed', label: 'Failed' },
]

export function matches(a: MissionAgent, f: MissionFilter) {
  if (f === 'all') return true
  if (f === 'waiting') return a.status === 'waiting' || a.status === 'failed'
  return a.status === f
}

/** Leads that match or hold a match; sub-agents pruned the same way */
export function prune(list: MissionAgent[], f: MissionFilter): MissionAgent[] {
  if (f === 'all') return list
  return list.flatMap((a) => {
    const children = prune(a.children ?? [], f)
    return matches(a, f) || children.length ? [{ ...a, children }] : []
  })
}

export function flatten(list: MissionAgent[], lead?: MissionAgent): { agent: MissionAgent, lead: MissionAgent }[] {
  return list.flatMap(a => [{ agent: a, lead: lead ?? a }, ...flatten(a.children ?? [], lead ?? a)])
}
